import express from 'express';
import {
  scheduleInterview,
  getInterviews,
  getInterviewById,
  startInterview,
  endInterview,
  submitFeedback,
  cancelInterview,
  rescheduleInterview,
  getInterviewStats
} from '../controllers/interviewController.js';
import { authenticate, requireUser, isHR } from '../middleware/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Stats route (HR only)
router.get('/stats', isHR, getInterviewStats);

// Get all interviews
router.get('/', getInterviews);

// Schedule interview (HR only)
router.post('/', isHR, scheduleInterview);

// Get interview by ID
router.get('/:id', getInterviewById);

// Start interview (both HR and candidate)
router.post('/:id/start', startInterview);

// End interview (HR only)
router.post('/:id/end', isHR, endInterview);

// Submit feedback (HR only)
router.post('/:id/feedback', isHR, submitFeedback);

// Cancel interview (both HR and candidate)
router.post('/:id/cancel', cancelInterview);

// Reschedule interview (HR only)
router.put('/:id/reschedule', isHR, rescheduleInterview);

export default router;




