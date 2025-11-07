import express from 'express';
import {
  applyForJob,
  getMyApplications,
  getApplication,
  checkEligibility,
  getAllApplications,
  updateApplicationStatus,
  sendOfferLetter,
  getOfferLetter
} from '../controllers/applicationController.js';
import { authenticate, requireUser, isHR } from '../middleware/auth.js';

const router = express.Router();

// HR-only routes (must come first to avoid conflicts with :id routes)
router.get('/all', authenticate, isHR, getAllApplications);
router.put('/:id/status', authenticate, isHR, updateApplicationStatus);
router.post('/:id/send-offer-letter', authenticate, isHR, sendOfferLetter);
router.get('/hr/:id', authenticate, isHR, getApplication);

// User-only routes
router.post('/', authenticate, requireUser, applyForJob);
router.get('/my', authenticate, requireUser, getMyApplications);
router.get('/eligibility/:analysisId', authenticate, requireUser, checkEligibility);
router.get('/my/:id', authenticate, requireUser, getApplication);
// Offer letter route (must come before /:id routes to avoid conflicts)
router.get('/:id/offer-letter', authenticate, requireUser, getOfferLetter);

export default router;

