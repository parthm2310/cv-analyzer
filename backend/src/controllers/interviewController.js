import Interview from '../models/Interview.js';
import Application from '../models/Application.js';
import Job from '../models/Job.js';
import User from '../models/User.js';

/**
 * Schedule a new interview
 * HR only
 */
export const scheduleInterview = async (req, res) => {
  try {
    const { applicationId, interviewType, scheduledAt, duration, location, notes } = req.body;
    const interviewerId = req.user._id;
    const hrCompany = req.user.company;

    if (!applicationId || !scheduledAt) {
      return res.status(400).json({ 
        error: 'Application ID and scheduled time are required' 
      });
    }

    // Validate scheduled time is provided (allow scheduling at any time, even immediately)
    const scheduledDate = new Date(scheduledAt);
    if (isNaN(scheduledDate.getTime())) {
      return res.status(400).json({ 
        error: 'Invalid scheduled time format' 
      });
    }

    // Get application and verify it belongs to HR's company
    const application = await Application.findById(applicationId)
      .populate('jobId', 'company title')
      .populate('userId', 'name email');

    if (!application) {
      return res.status(404).json({ error: 'Application not found' });
    }

    // Verify the job belongs to HR's company
    if (!application.jobId || 
        !application.jobId.company || 
        application.jobId.company.toLowerCase() !== hrCompany.toLowerCase()) {
      return res.status(403).json({ 
        error: 'Access denied. This application belongs to a different company.' 
      });
    }

    // Check if interview already exists for this application
    const existingInterview = await Interview.findOne({
      applicationId,
      status: { $in: ['scheduled', 'in_progress'] }
    });

    if (existingInterview) {
      return res.status(400).json({ 
        error: 'An interview is already scheduled for this application',
        interview: existingInterview 
      });
    }

    // Create interview
    const interview = new Interview({
      applicationId,
      jobId: application.jobId._id,
      candidateId: application.userId._id,
      interviewerId,
      interviewType: interviewType || 'technical',
      scheduledAt: scheduledDate,
      duration: duration || 60,
      location: location || 'online',
      interviewNotes: notes || ''
    });

    await interview.save();

    // Update application status and link interview
    application.status = 'interview_scheduled';
    application.interviewId = interview._id;
    await application.save();

    // Populate interview with related data
    await interview.populate([
      { path: 'candidateId', select: 'name email' },
      { path: 'interviewerId', select: 'name email' },
      { path: 'jobId', select: 'title company' }
    ]);

    res.status(201).json({
      message: 'Interview scheduled successfully',
      interview
    });
  } catch (error) {
    console.error('Error scheduling interview:', error);
    res.status(500).json({ error: 'Failed to schedule interview' });
  }
};

/**
 * Get all interviews
 * HR: gets interviews for their company
 * Candidates: get their own interviews
 */
export const getInterviews = async (req, res) => {
  try {
    const { status, upcoming, past } = req.query;
    const userId = req.user._id;
    const userRole = req.user.role;

    let query = {};

    if (userRole === 'hr') {
      // HR sees interviews they're conducting
      query.interviewerId = userId;
      
      // Optionally filter by company
      if (req.user.company) {
        const jobs = await Job.find({ 
          company: { $regex: new RegExp(req.user.company, 'i') }
        }).select('_id');
        query.jobId = { $in: jobs.map(j => j._id) };
      }
    } else {
      // Candidates see their own interviews
      query.candidateId = userId;
    }

    if (status) {
      query.status = status;
    }

    if (upcoming === 'true') {
      query.scheduledAt = { $gte: new Date() };
      query.status = 'scheduled';
    }

    if (past === 'true') {
      query.scheduledAt = { $lt: new Date() };
      query.status = { $in: ['completed', 'cancelled', 'no_show'] };
    }

    const interviews = await Interview.find(query)
      .populate('candidateId', 'name email')
      .populate('interviewerId', 'name email')
      .populate('jobId', 'title company')
      .populate('applicationId', 'status matchScore')
      .sort({ scheduledAt: -1 });

    res.json({ interviews });
  } catch (error) {
    console.error('Error fetching interviews:', error);
    res.status(500).json({ error: 'Failed to fetch interviews' });
  }
};

/**
 * Get interview by ID
 */
export const getInterviewById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const userRole = req.user.role;

    const interview = await Interview.findById(id)
      .populate('candidateId', 'name email phone')
      .populate('interviewerId', 'name email phone')
      .populate('jobId', 'title company description')
      .populate('applicationId', 'status matchScore testScore');

    if (!interview) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    // Verify access
    if (userRole === 'hr') {
      if (interview.interviewerId._id.toString() !== userId.toString()) {
        return res.status(403).json({ error: 'Access denied' });
      }
    } else {
      if (interview.candidateId._id.toString() !== userId.toString()) {
        return res.status(403).json({ error: 'Access denied' });
      }
    }

    res.json({ interview });
  } catch (error) {
    console.error('Error fetching interview:', error);
    res.status(500).json({ error: 'Failed to fetch interview' });
  }
};

/**
 * Start interview
 */
export const startInterview = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const interview = await Interview.findById(id);

    if (!interview) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    // Verify user is interviewer or candidate
    if (interview.interviewerId.toString() !== userId.toString() && 
        interview.candidateId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Check if interview is scheduled and time has arrived
    const now = new Date();
    const scheduledTime = new Date(interview.scheduledAt);
    const timeDiff = scheduledTime.getTime() - now.getTime();
    const minutesDiff = timeDiff / (1000 * 60);

    // Allow starting 5 minutes before scheduled time
    if (minutesDiff > 5) {
      return res.status(400).json({ 
        error: 'Interview cannot be started yet. Please wait until the scheduled time.' 
      });
    }

    if (interview.status !== 'scheduled') {
      return res.status(400).json({ 
        error: `Interview cannot be started. Current status: ${interview.status}` 
      });
    }

    // Update interview status
    interview.status = 'in_progress';
    interview.startedAt = now;
    
    // Update application status
    const application = await Application.findById(interview.applicationId);
    if (application) {
      application.status = 'interview_in_progress';
      await application.save();
    }

    await interview.save();

    res.json({
      message: 'Interview started successfully',
      interview,
      meetingId: interview.meetingId,
      meetingPassword: interview.meetingPassword
    });
  } catch (error) {
    console.error('Error starting interview:', error);
    res.status(500).json({ error: 'Failed to start interview' });
  }
};

/**
 * End interview
 */
export const endInterview = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const interview = await Interview.findById(id);

    if (!interview) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    // Verify user is interviewer
    if (interview.interviewerId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Only interviewer can end the interview' });
    }

    if (interview.status !== 'in_progress') {
      return res.status(400).json({ 
        error: `Interview is not in progress. Current status: ${interview.status}` 
      });
    }

    // Update interview status
    interview.status = 'completed';
    interview.endedAt = new Date();
    
    // Update application status
    const application = await Application.findById(interview.applicationId);
    if (application) {
      application.status = 'interview_completed';
      await application.save();
    }

    await interview.save();

    res.json({
      message: 'Interview ended successfully',
      interview
    });
  } catch (error) {
    console.error('Error ending interview:', error);
    res.status(500).json({ error: 'Failed to end interview' });
  }
};

/**
 * Submit interview feedback
 * HR/Interviewer only
 */
export const submitFeedback = async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, strengths, weaknesses, recommendation, comments } = req.body;
    const userId = req.user._id;

    const interview = await Interview.findById(id);

    if (!interview) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    // Verify user is interviewer
    if (interview.interviewerId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Only interviewer can submit feedback' });
    }

    // Update feedback
    interview.feedback = {
      rating: rating || null,
      strengths: strengths || '',
      weaknesses: weaknesses || '',
      recommendation: recommendation || null,
      comments: comments || '',
      submittedAt: new Date(),
      submittedBy: userId
    };

    await interview.save();

    res.json({
      message: 'Feedback submitted successfully',
      interview
    });
  } catch (error) {
    console.error('Error submitting feedback:', error);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
};

/**
 * Cancel interview
 */
export const cancelInterview = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const userId = req.user._id;

    const interview = await Interview.findById(id);

    if (!interview) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    // Verify user is interviewer or candidate
    if (interview.interviewerId.toString() !== userId.toString() && 
        interview.candidateId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (interview.status !== 'scheduled') {
      return res.status(400).json({ 
        error: `Cannot cancel interview. Current status: ${interview.status}` 
      });
    }

    // Update interview status
    interview.status = 'cancelled';
    interview.cancelledAt = new Date();
    interview.cancelledBy = userId;
    interview.cancellationReason = reason || '';

    // Update application status
    const application = await Application.findById(interview.applicationId);
    if (application && application.status === 'interview_scheduled') {
      application.status = 'reviewed'; // Revert to reviewed status
      await application.save();
    }

    await interview.save();

    res.json({
      message: 'Interview cancelled successfully',
      interview
    });
  } catch (error) {
    console.error('Error cancelling interview:', error);
    res.status(500).json({ error: 'Failed to cancel interview' });
  }
};

/**
 * Reschedule interview
 * HR only
 */
export const rescheduleInterview = async (req, res) => {
  try {
    const { id } = req.params;
    const { scheduledAt, duration } = req.body;
    const userId = req.user._id;

    const interview = await Interview.findById(id);

    if (!interview) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    // Verify user is interviewer
    if (interview.interviewerId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Only interviewer can reschedule interview' });
    }

    if (interview.status !== 'scheduled') {
      return res.status(400).json({ 
        error: `Cannot reschedule interview. Current status: ${interview.status}` 
      });
    }

    if (scheduledAt) {
      const scheduledDate = new Date(scheduledAt);
      if (isNaN(scheduledDate.getTime())) {
        return res.status(400).json({ 
          error: 'Invalid scheduled time format' 
        });
      }
      interview.scheduledAt = scheduledDate;
    }

    if (duration) {
      interview.duration = duration;
    }

    // Mark as rescheduled
    interview.status = 'rescheduled';
    await interview.save();

    // Create new scheduled interview
    const newInterview = new Interview({
      applicationId: interview.applicationId,
      jobId: interview.jobId,
      candidateId: interview.candidateId,
      interviewerId: interview.interviewerId,
      interviewType: interview.interviewType,
      scheduledAt: interview.scheduledAt,
      duration: interview.duration,
      location: interview.location,
      interviewNotes: interview.interviewNotes
    });

    await newInterview.save();

    res.json({
      message: 'Interview rescheduled successfully',
      interview: newInterview
    });
  } catch (error) {
    console.error('Error rescheduling interview:', error);
    res.status(500).json({ error: 'Failed to reschedule interview' });
  }
};

/**
 * Get interview statistics
 * HR only
 */
export const getInterviewStats = async (req, res) => {
  try {
    const userId = req.user._id;

    const total = await Interview.countDocuments({ interviewerId: userId });
    const scheduled = await Interview.countDocuments({ 
      interviewerId: userId, 
      status: 'scheduled' 
    });
    const completed = await Interview.countDocuments({ 
      interviewerId: userId, 
      status: 'completed' 
    });
    const upcoming = await Interview.countDocuments({ 
      interviewerId: userId, 
      status: 'scheduled',
      scheduledAt: { $gte: new Date() }
    });

    res.json({
      total,
      scheduled,
      completed,
      upcoming,
      cancelled: total - scheduled - completed
    });
  } catch (error) {
    console.error('Error fetching interview stats:', error);
    res.status(500).json({ error: 'Failed to fetch interview statistics' });
  }
};

