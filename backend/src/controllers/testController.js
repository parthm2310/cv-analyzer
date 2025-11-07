import Test from '../models/Test.js';
import Application from '../models/Application.js';

/**
 * Start a test
 */
export const startTest = async (req, res) => {
  try {
    const { testId } = req.params;
    const userId = req.user._id;

    const test = await Test.findById(testId);
    if (!test) {
      return res.status(404).json({ error: 'Test not found' });
    }

    // Check if user owns the test
    if (test.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Check if test is already started
    if (test.status === 'in_progress' && test.startedAt) {
      // Check if test has exceeded time limit
      const elapsedMinutes = (Date.now() - test.startedAt.getTime()) / (1000 * 60);
      if (elapsedMinutes >= test.timeLimit) {
        test.status = 'timeout';
        test.completedAt = new Date();
        await test.save();

        // Update application
        const application = await Application.findById(test.applicationId);
        if (application) {
          application.status = 'test_failed';
          application.testStatus = 'timeout';
          await application.save();
        }

        return res.status(400).json({ error: 'Test time limit exceeded' });
      }

      // Return existing test
      return res.json({
        test: {
          _id: test._id,
          questions: test.questions.map((q, idx) => ({
            questionIndex: idx,
            question: q.question,
            options: q.options
          })),
          answers: test.answers,
          timeLimit: test.timeLimit,
          startedAt: test.startedAt,
          elapsedMinutes: Math.floor(elapsedMinutes),
          remainingMinutes: Math.max(0, test.timeLimit - elapsedMinutes)
        }
      });
    }

    // Check if test is already completed
    if (test.status === 'completed' || test.status === 'failed' || test.status === 'timeout') {
      return res.status(400).json({ error: 'Test has already been completed' });
    }

    // Start the test
    test.status = 'in_progress';
    test.startedAt = new Date();
    await test.save();

    // Update application status
    const application = await Application.findById(test.applicationId);
    if (application) {
      application.status = 'test_in_progress';
      application.testStatus = 'in_progress';
      await application.save();
    }

    // Return questions without correct answers
    res.json({
      test: {
        _id: test._id,
        questions: test.questions.map((q, idx) => ({
          questionIndex: idx,
          question: q.question,
          options: q.options
        })),
        answers: test.answers || [],
        timeLimit: test.timeLimit,
        startedAt: test.startedAt,
        elapsedMinutes: 0,
        remainingMinutes: test.timeLimit
      }
    });

  } catch (error) {
    console.error('Error starting test:', error);
    res.status(500).json({ error: 'Failed to start test' });
  }
};

/**
 * Submit answer for a question
 */
export const submitAnswer = async (req, res) => {
  try {
    const { testId } = req.params;
    const { questionIndex, selectedAnswer } = req.body;
    const userId = req.user._id;

    if (typeof questionIndex !== 'number' || typeof selectedAnswer !== 'number') {
      return res.status(400).json({ error: 'Invalid question index or answer' });
    }

    const test = await Test.findById(testId);
    if (!test) {
      return res.status(404).json({ error: 'Test not found' });
    }

    if (test.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (test.status !== 'in_progress') {
      return res.status(400).json({ error: 'Test is not in progress' });
    }

    // Check time limit
    if (test.startedAt) {
      const elapsedMinutes = (Date.now() - test.startedAt.getTime()) / (1000 * 60);
      if (elapsedMinutes >= test.timeLimit) {
        test.status = 'timeout';
        test.completedAt = new Date();
        await test.save();
        return res.status(400).json({ error: 'Test time limit exceeded' });
      }
    }

    // Update or add answer
    const existingAnswerIndex = test.answers.findIndex(a => a.questionIndex === questionIndex);
    if (existingAnswerIndex >= 0) {
      test.answers[existingAnswerIndex].selectedAnswer = selectedAnswer;
      test.answers[existingAnswerIndex].answeredAt = new Date();
    } else {
      test.answers.push({
        questionIndex,
        selectedAnswer,
        answeredAt: new Date()
      });
    }

    await test.save();

    res.json({
      message: 'Answer submitted successfully',
      totalAnswered: test.answers.length,
      totalQuestions: test.questions.length
    });

  } catch (error) {
    console.error('Error submitting answer:', error);
    res.status(500).json({ error: 'Failed to submit answer' });
  }
};

/**
 * Submit test (final submission)
 */
export const submitTest = async (req, res) => {
  try {
    const { testId } = req.params;
    const userId = req.user._id;

    const test = await Test.findById(testId);
    if (!test) {
      return res.status(404).json({ error: 'Test not found' });
    }

    if (test.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (test.status !== 'in_progress') {
      return res.status(400).json({ error: 'Test is not in progress' });
    }

    // Check time limit
    if (test.startedAt) {
      const elapsedMinutes = (Date.now() - test.startedAt.getTime()) / (1000 * 60);
      if (elapsedMinutes > test.timeLimit) {
        test.status = 'timeout';
        test.completedAt = new Date();
        await test.save();
        return res.status(400).json({ error: 'Test time limit exceeded' });
      }
    }

    // Calculate score
    let correctAnswers = 0;
    test.questions.forEach((question, index) => {
      const answer = test.answers.find(a => a.questionIndex === index);
      if (answer && answer.selectedAnswer === question.correctAnswer) {
        correctAnswers++;
      }
    });

    const score = Math.round((correctAnswers / test.questions.length) * 100);

    // Check if proctoring violations exceed threshold
    const violations = test.proctoringData?.violations || 0;
    const maxViolations = test.proctoringData?.maxViolations || 3;

    // Update test
    test.status = violations > maxViolations ? 'failed' : 'completed';
    test.submittedAt = new Date();
    test.completedAt = new Date();
    test.score = score;

    await test.save();

    // Update application
    const application = await Application.findById(test.applicationId);
    if (application) {
      if (test.status === 'failed') {
        application.status = 'test_failed';
        application.testStatus = 'failed';
      } else {
        application.status = 'test_completed';
        application.testStatus = 'completed';
      }
      application.testScore = score;
      await application.save();
    }

    res.json({
      message: 'Test submitted successfully',
      score,
      correctAnswers,
      totalQuestions: test.questions.length,
      status: test.status,
      violations,
      passed: test.status === 'completed'
    });

  } catch (error) {
    console.error('Error submitting test:', error);
    res.status(500).json({ error: 'Failed to submit test' });
  }
};

/**
 * Record proctoring event
 */
export const recordProctoringEvent = async (req, res) => {
  try {
    const { testId } = req.params;
    const { type, details } = req.body;
    const userId = req.user._id;

    const test = await Test.findById(testId);
    if (!test) {
      return res.status(404).json({ error: 'Test not found' });
    }

    if (test.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!test.proctoringData) {
      test.proctoringData = {
        events: [],
        violations: 0,
        maxViolations: 3
      };
    }

    // Add event
    test.proctoringData.events.push({
      type,
      timestamp: new Date(),
      details: details || ''
    });

    // Increment violations for certain event types
    const violationTypes = ['tab_switch', 'window_blur', 'fullscreen_exit', 'copy_paste', 'right_click'];
    if (violationTypes.includes(type)) {
      test.proctoringData.violations = (test.proctoringData.violations || 0) + 1;
    }

    await test.save();

    res.json({
      message: 'Proctoring event recorded',
      violations: test.proctoringData.violations,
      maxViolations: test.proctoringData.maxViolations
    });

  } catch (error) {
    console.error('Error recording proctoring event:', error);
    res.status(500).json({ error: 'Failed to record proctoring event' });
  }
};

/**
 * Get test details (without answers)
 */
export const getTest = async (req, res) => {
  try {
    const { testId } = req.params;
    const userId = req.user._id;

    const test = await Test.findById(testId);
    if (!test) {
      return res.status(404).json({ error: 'Test not found' });
    }

    if (test.userId.toString() !== userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Calculate elapsed time if in progress
    let elapsedMinutes = 0;
    let remainingMinutes = test.timeLimit;
    if (test.startedAt && test.status === 'in_progress') {
      elapsedMinutes = (Date.now() - test.startedAt.getTime()) / (1000 * 60);
      remainingMinutes = Math.max(0, test.timeLimit - elapsedMinutes);
    }

    res.json({
      test: {
        _id: test._id,
        applicationId: test.applicationId,
        status: test.status,
        questions: test.questions.map((q, idx) => ({
          questionIndex: idx,
          question: q.question,
          options: q.options,
          // Only show correct answer if test is completed or user is admin
          ...(test.status === 'completed' || req.user.role === 'admin' ? {
            correctAnswer: q.correctAnswer,
            explanation: q.explanation
          } : {})
        })),
        answers: test.answers,
        timeLimit: test.timeLimit,
        startedAt: test.startedAt,
        submittedAt: test.submittedAt,
        completedAt: test.completedAt,
        score: test.score,
        elapsedMinutes: Math.floor(elapsedMinutes),
        remainingMinutes: Math.floor(remainingMinutes),
        proctoringData: {
          violations: test.proctoringData?.violations || 0,
          maxViolations: test.proctoringData?.maxViolations || 3,
          eventCount: test.proctoringData?.events?.length || 0
        }
      }
    });

  } catch (error) {
    console.error('Error fetching test:', error);
    res.status(500).json({ error: 'Failed to fetch test' });
  }
};

/**
 * Get proctoring data for a test (HR/Admin only)
 */
export const getProctoringData = async (req, res) => {
  try {
    const { testId } = req.params;
    const user = req.user;

    // Only HR and Admin can access proctoring data
    if (user.role !== 'hr' && user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied. Only HR and Admin can view proctoring data.' });
    }

    const test = await Test.findById(testId)
      .populate('userId', 'name email')
      .populate('applicationId', 'status')
      .populate('jobId', 'title company');

    if (!test) {
      return res.status(404).json({ error: 'Test not found' });
    }

    // HR can only see tests for their company
    if (user.role === 'hr' && user.company) {
      if (!test.jobId || test.jobId.company?.toLowerCase() !== user.company.toLowerCase()) {
        return res.status(403).json({ error: 'Access denied. This test belongs to a different company.' });
      }
    }

    res.json({
      test: {
        _id: test._id,
        userId: test.userId,
        applicationId: test.applicationId,
        jobId: test.jobId,
        status: test.status,
        score: test.score,
        startedAt: test.startedAt,
        submittedAt: test.submittedAt,
        completedAt: test.completedAt,
        timeLimit: test.timeLimit,
        proctoringData: {
          events: test.proctoringData?.events || [],
          violations: test.proctoringData?.violations || 0,
          maxViolations: test.proctoringData?.maxViolations || 3,
          screenRecordingUrl: test.proctoringData?.screenRecordingUrl || null,
          eventCount: test.proctoringData?.events?.length || 0
        }
      }
    });
  } catch (error) {
    console.error('Error fetching proctoring data:', error);
    res.status(500).json({ error: 'Failed to fetch proctoring data' });
  }
};

/**
 * Get all tests with proctoring data (HR/Admin only)
 */
export const getAllTestsWithProctoring = async (req, res) => {
  try {
    const user = req.user;

    if (user.role !== 'hr' && user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    let query = {};

    // HR can only see tests for their company
    if (user.role === 'hr' && user.company) {
      const Job = (await import('../models/Job.js')).default;
      const companyJobs = await Job.find({ 
        company: { $regex: new RegExp(`^${user.company}$`, 'i') }
      }).select('_id');
      
      query.jobId = { $in: companyJobs.map(j => j._id) };
    }

    const tests = await Test.find(query)
      .populate('userId', 'name email')
      .populate('applicationId', 'status')
      .populate('jobId', 'title company')
      .sort({ createdAt: -1 })
      .limit(100);

    const testsWithProctoring = tests.map(test => ({
      _id: test._id,
      userId: test.userId,
      applicationId: test.applicationId,
      jobId: test.jobId,
      status: test.status,
      score: test.score,
      startedAt: test.startedAt,
      submittedAt: test.submittedAt,
      completedAt: test.completedAt,
      proctoringData: {
        violations: test.proctoringData?.violations || 0,
        maxViolations: test.proctoringData?.maxViolations || 3,
        eventCount: test.proctoringData?.events?.length || 0,
        hasViolations: (test.proctoringData?.violations || 0) > 0
      }
    }));

    res.json({ tests: testsWithProctoring });
  } catch (error) {
    console.error('Error fetching tests with proctoring:', error);
    res.status(500).json({ error: 'Failed to fetch tests' });
  }
};

