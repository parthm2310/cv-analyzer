import express from 'express';
import {
  analyzeResume,
  getAllAnalyses,
  getAnalysis,
  getResumeAnalyses
} from '../controllers/analysisController.js';
import { authenticate, requireUser } from '../middleware/auth.js';

const router = express.Router();

// All analysis routes require authentication and are user-only (not for admins)
router.use(authenticate);
router.use(requireUser);

router.post('/', analyzeResume);
router.get('/', getAllAnalyses);
router.get('/:id', getAnalysis);
router.get('/resume/:resumeId', getResumeAnalyses);

export default router;
