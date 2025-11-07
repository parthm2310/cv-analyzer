import Application from '../models/Application.js';
import Test from '../models/Test.js';
import Job from '../models/Job.js';
import Resume from '../models/Resume.js';
import Analysis from '../models/Analysis.js';
import Interview from '../models/Interview.js';
import { generateTestQuestions } from '../services/testQuestionService.js';

/**
 * Apply for a job (create application)
 * Requires CV score >= 60%
 */
export const applyForJob = async (req, res) => {
  try {
    const { jobId, resumeId, analysisId } = req.body;
    const userId = req.user._id;

    if (!jobId || !resumeId || !analysisId) {
      return res.status(400).json({ error: 'Job ID, Resume ID, and Analysis ID are required' });
    }

    // Get the analysis to check score
    const analysis = await Analysis.findById(analysisId);
    if (!analysis) {
      return res.status(404).json({ error: 'Analysis not found' });
    }

    // Check if user owns the analysis
    if (analysis.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Check if score meets threshold
    if (analysis.matchScore < 60) {
      return res.status(400).json({ 
        error: 'CV score must be at least 60% to apply for this job',
        currentScore: analysis.matchScore 
      });
    }

    // Check if job exists
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Check if resume exists and belongs to user
    const resume = await Resume.findById(resumeId);
    if (!resume || resume.userId.toString() !== userId.toString()) {
      return res.status(404).json({ error: 'Resume not found or access denied' });
    }

    // TODO: Enable duplicate check for production
    // For testing purposes, allow re-applying to the same job
    // Set ALLOW_REAPPLY to false to prevent duplicate applications
    const ALLOW_REAPPLY = true; // Change to false to disable re-applying

    if (!ALLOW_REAPPLY) {
      // Check if application already exists
      const existingApplication = await Application.findOne({ userId, jobId });
      if (existingApplication) {
        return res.status(400).json({ 
          error: 'You have already applied for this job',
          applicationId: existingApplication._id
        });
      }
    }

    // Create application
    const application = new Application({
      userId,
      jobId,
      resumeId,
      analysisId,
      matchScore: analysis.matchScore,
      status: 'pending'
    });

    await application.save();

    // Generate test questions and create test
    try {
      const jobDescription = job.normalizedDescription || job.description;
      const resumeText = resume.extractedText || '';
      const jobTitle = job.title || job.role || '';
      const jobSkills = job.skills || [];
      
      const questions = await generateTestQuestions(jobDescription, resumeText, 10, jobTitle, jobSkills);
      
      const test = new Test({
        applicationId: application._id,
        jobId,
        userId,
        questions,
        timeLimit: 30, // 30 minutes
        metadata: {
          jobTitle: job.title,
          jobDescription: jobDescription.substring(0, 1000),
          resumeText: resumeText.substring(0, 500)
        }
      });

      await test.save();

      // Link test to application
      application.testId = test._id;
      application.status = 'test_scheduled';
      await application.save();

      res.status(201).json({
        message: 'Application submitted successfully. Test is ready.',
        application: {
          _id: application._id,
          status: application.status,
          matchScore: application.matchScore,
          appliedAt: application.appliedAt
        },
        test: {
          _id: test._id,
          questionCount: questions.length,
          timeLimit: test.timeLimit
        }
      });
    } catch (error) {
      console.error('Error generating test:', error);
      // Application created but test generation failed
      res.status(201).json({
        message: 'Application submitted, but test generation failed. Please contact support.',
        application: {
          _id: application._id,
          status: application.status
        },
        error: 'Test generation failed'
      });
    }

  } catch (error) {
    console.error('Error applying for job:', error);
    res.status(500).json({ error: error.message || 'Failed to apply for job' });
  }
};

/**
 * Get user's applications
 */
export const getMyApplications = async (req, res) => {
  try {
    const userId = req.user._id;
    const applications = await Application.find({ userId })
      .populate('jobId', 'title company location description normalizedDescription role')
      .populate('resumeId', 'originalName')
      .populate('userId', 'name email')
      .populate('testId', 'score status')
      .populate('interviewId', 'scheduledAt status interviewType meetingId')
      .sort({ appliedAt: -1 });

    res.json({ applications });
  } catch (error) {
    console.error('Error fetching applications:', error);
    res.status(500).json({ error: 'Failed to fetch applications' });
  }
};

/**
 * Get all applications (HR only) - filtered by HR's assigned company
 */
export const getAllApplications = async (req, res) => {
  try {
    const hrCompany = req.user.company;
    
    if (!hrCompany) {
      return res.status(400).json({ 
        error: 'Company not assigned. Please contact administrator to assign a company.' 
      });
    }

    // First, find all jobs belonging to the HR's company
    const companyJobs = await Job.find({ 
      company: { $regex: hrCompany, $options: 'i' } 
    }).select('_id');

    const companyJobIds = companyJobs.map(job => job._id);

    if (companyJobIds.length === 0) {
      return res.json({ 
        applications: [],
        message: `No applications found for company "${hrCompany}"` 
      });
    }

    // Get applications only for jobs belonging to HR's company
    const applications = await Application.find({
      jobId: { $in: companyJobIds }
    })
      .populate('jobId', 'title company location role')
      .populate('resumeId', 'originalName')
      .populate('userId', 'name email')
      .populate('testId', 'score status')
      .populate('interviewId', 'scheduledAt status interviewType meetingId interviewerId')
      .populate('offerLetter.sentBy', 'name email')
      .sort({ appliedAt: -1 });

    res.json({ 
      applications,
      company: hrCompany,
      count: applications.length
    });
  } catch (error) {
    console.error('Error fetching all applications:', error);
    res.status(500).json({ error: 'Failed to fetch applications' });
  }
};

/**
 * Update application status (HR only) - only for HR's company
 */
export const updateApplicationStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const hrCompany = req.user.company;

    if (!hrCompany) {
      return res.status(400).json({ 
        error: 'Company not assigned. Please contact administrator.' 
      });
    }

    const validStatuses = ['pending', 'test_scheduled', 'test_completed', 'accepted', 'rejected'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    // Get application and verify it belongs to HR's company
    const application = await Application.findById(id)
      .populate('jobId', 'company title')
      .populate('userId', 'name email')
      .populate('testId');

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

    // Update status
    application.status = status;
    await application.save();

    res.json({ 
      message: 'Application status updated successfully',
      application 
    });
  } catch (error) {
    console.error('Error updating application status:', error);
    res.status(500).json({ error: 'Failed to update application status' });
  }
};

/**
 * Get application by ID
 * For regular users: returns their own applications
 * For HR: returns applications only if they belong to HR's company
 */
export const getApplication = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const userRole = req.user.role;

    const application = await Application.findById(id)
      .populate('jobId', 'title company location description normalizedDescription role category level jobType salary')
      .populate('resumeId')
      .populate('analysisId')
      .populate('testId', 'score status questions answers')
      .populate('interviewId')
      .populate('offerLetter.sentBy', 'name email');

    if (!application) {
      return res.status(404).json({ error: 'Application not found' });
    }

    // For HR users: verify application belongs to their company
    if (userRole === 'hr') {
      const hrCompany = req.user.company;
      
      if (!hrCompany) {
        return res.status(400).json({ 
          error: 'Company not assigned. Please contact administrator.' 
        });
      }

      // Verify the job belongs to HR's company
      if (!application.jobId || 
          !application.jobId.company || 
          application.jobId.company.toLowerCase() !== hrCompany.toLowerCase()) {
        return res.status(403).json({ 
          error: 'Access denied. This application belongs to a different company.' 
        });
      }
    } 
    // For regular users: verify they own the application
    else if (userRole === 'user') {
      if (application.userId.toString() !== userId.toString()) {
        return res.status(403).json({ error: 'Access denied' });
      }
    }
    // For admins: allow access to all applications
    else if (userRole !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json({ application });
  } catch (error) {
    console.error('Error fetching application:', error);
    res.status(500).json({ error: 'Failed to fetch application' });
  }
};

/**
 * Check if user can apply (score >= 60%)
 */
export const checkEligibility = async (req, res) => {
  try {
    const { analysisId } = req.params;
    const userId = req.user._id;

    const analysis = await Analysis.findById(analysisId);
    if (!analysis) {
      return res.status(404).json({ error: 'Analysis not found' });
    }

    if (analysis.userId.toString() !== userId.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const canApply = analysis.matchScore >= 60;
    
    res.json({
      canApply,
      matchScore: analysis.matchScore,
      threshold: 60,
      message: canApply 
        ? 'You are eligible to apply for this job' 
        : `Your CV score is ${analysis.matchScore}%. You need at least 60% to apply.`
    });
  } catch (error) {
    console.error('Error checking eligibility:', error);
    res.status(500).json({ error: 'Failed to check eligibility' });
  }
};

/**
 * Generate offer letter HTML content
 */
const generateOfferLetterHTML = (application) => {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Offer Letter - ${application.jobId.company}</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      max-width: 800px;
      margin: 0 auto;
      padding: 40px;
      line-height: 1.6;
    }
    .header {
      text-align: center;
      margin-bottom: 40px;
      border-bottom: 2px solid #2563eb;
      padding-bottom: 20px;
    }
    .company-name {
      font-size: 24px;
      font-weight: bold;
      color: #2563eb;
      margin-bottom: 10px;
    }
    .date {
      text-align: right;
      margin-bottom: 20px;
      color: #666;
    }
    .recipient {
      margin-bottom: 30px;
    }
    .content {
      margin-bottom: 30px;
    }
    .signature {
      margin-top: 50px;
      border-top: 1px solid #ddd;
      padding-top: 20px;
    }
    .footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #eee;
      text-align: center;
      color: #666;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="company-name">${application.jobId.company}</div>
    <div>OFFER OF EMPLOYMENT</div>
  </div>

  <div class="date">
    Date: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
  </div>

  <div class="recipient">
    <p><strong>${application.userId.name}</strong><br>
    ${application.userId.email}</p>
  </div>

  <div class="content">
    <p>Dear ${application.userId.name.split(' ')[0]},</p>

    <p>We are pleased to extend to you an offer of employment for the position of <strong>${application.jobId.title}</strong> at ${application.jobId.company}.</p>

    <p>Based on your outstanding qualifications and performance in our evaluation process, we believe you will be an excellent addition to our team.</p>

    <h3>Position Details:</h3>
    <ul>
      <li><strong>Position:</strong> ${application.jobId.title}</li>
      <li><strong>Company:</strong> ${application.jobId.company}</li>
      <li><strong>Location:</strong> ${application.jobId.location || 'To be discussed'}</li>
      ${application.jobId.salary?.min || application.jobId.salary?.max ? `
      <li><strong>Salary:</strong> ${application.jobId.salary?.min ? `$${application.jobId.salary.min}` : ''}${application.jobId.salary?.min && application.jobId.salary?.max ? ' - ' : ''}${application.jobId.salary?.max ? `$${application.jobId.salary.max}` : ''} ${application.jobId.salary?.currency || 'USD'}</li>
      ` : ''}
    </ul>

    <h3>Your Performance:</h3>
    <ul>
      <li><strong>CV Match Score:</strong> ${application.matchScore}%</li>
      ${application.testId && application.testId.score !== null && application.testId.score !== undefined ? `
      <li><strong>Assessment Score:</strong> ${application.testId.score}%</li>
      ` : ''}
    </ul>

    <p>We are excited about the possibility of you joining our team and contributing to our mission. Please review this offer and let us know if you have any questions.</p>

    <p>We look forward to welcoming you to ${application.jobId.company}.</p>
  </div>

  <div class="signature">
    <p>Sincerely,</p>
    <p><strong>Human Resources</strong><br>
    ${application.jobId.company}</p>
  </div>

  <div class="footer">
    <p>This is an automated offer letter generated by CV Analyzer System.</p>
    <p>Application ID: ${application._id}</p>
  </div>
</body>
</html>
  `;
};

/**
 * Send offer letter (HR only) - generates and stores offer letter
 */
export const sendOfferLetter = async (req, res) => {
  try {
    const { id } = req.params;
    const hrCompany = req.user.company;
    const hrId = req.user._id;

    if (!hrCompany) {
      return res.status(400).json({ 
        error: 'Company not assigned. Please contact administrator.' 
      });
    }

    const application = await Application.findById(id)
      .populate('jobId', 'title company location description salary')
      .populate('userId', 'name email')
      .populate('testId', 'score');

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

    // Only send offer letter for accepted applications
    if (application.status !== 'accepted') {
      return res.status(400).json({ 
        error: 'Offer letter can only be sent for accepted applications' 
      });
    }

    // Generate offer letter HTML
    const offerLetterHTML = generateOfferLetterHTML(application);

    // Store offer letter in application
    application.offerLetter = {
      content: offerLetterHTML,
      sentAt: new Date(),
      sentBy: hrId
    };
    
    await application.save();

    res.json({ 
      message: 'Offer letter sent successfully',
      application 
    });
  } catch (error) {
    console.error('Error sending offer letter:', error);
    res.status(500).json({ error: 'Failed to send offer letter' });
  }
};

/**
 * Get offer letter (for users) - returns stored offer letter or generates on-demand
 */
export const getOfferLetter = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    if (!id) {
      return res.status(400).json({ error: 'Application ID is required' });
    }

    const application = await Application.findById(id)
      .populate('jobId', 'title company location description salary')
      .populate('userId', 'name email')
      .populate('testId', 'score');

    if (!application) {
      return res.status(404).json({ error: 'Application not found' });
    }

    // Check if user owns the application - handle both populated and non-populated userId
    // When populated, userId is a User object with _id property
    // When not populated, userId is just the ObjectId
    const applicationUserId = application.userId?._id 
      ? application.userId._id 
      : application.userId;
    
    if (!applicationUserId) {
      console.error('Application userId is missing:', application._id);
      return res.status(500).json({ error: 'Application data error' });
    }

    // Convert both to strings for comparison
    const appUserIdStr = applicationUserId.toString();
    const reqUserIdStr = userId.toString();

    if (appUserIdStr !== reqUserIdStr) {
      console.error('Access denied:', {
        applicationUserId: appUserIdStr,
        requestUserId: reqUserIdStr,
        applicationId: id,
        isPopulated: !!application.userId?._id
      });
      return res.status(403).json({ error: 'Access denied. You can only access your own offer letters.' });
    }

    // Only generate offer letter for accepted applications
    if (application.status !== 'accepted') {
      return res.status(400).json({ 
        error: 'Offer letter is only available for accepted applications' 
      });
    }

    // Use stored offer letter if available, otherwise generate on-demand
    const offerLetterHTML = application.offerLetter?.content 
      ? application.offerLetter.content
      : generateOfferLetterHTML(application);

    // Return HTML (frontend can convert to PDF using browser print or jsPDF)
    res.setHeader('Content-Type', 'text/html');
    res.send(offerLetterHTML);
  } catch (error) {
    console.error('Error getting offer letter:', error);
    res.status(500).json({ error: 'Failed to get offer letter' });
  }
};

