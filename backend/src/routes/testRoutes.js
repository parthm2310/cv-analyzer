import express from 'express';
import {
  startTest,
  submitAnswer,
  submitTest,
  recordProctoringEvent,
  getTest,
  getProctoringData,
  getAllTestsWithProctoring
} from '../controllers/testController.js';
import { authenticate, requireUser, isHR } from '../middleware/auth.js';

const router = express.Router();

// All routes require authentication and are user-only (not for admins)
router.use(authenticate);
router.use(requireUser);

router.get('/:testId', getTest);
router.post('/:testId/start', startTest);
router.post('/:testId/answer', submitAnswer);
router.post('/:testId/submit', submitTest);
router.post('/:testId/proctoring', recordProctoringEvent);

// HR/Admin routes for proctoring data (before requireUser middleware)
router.get('/proctoring/all', authenticate, (req, res, next) => {
  if (req.user.role === 'hr' || req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ error: 'HR or Admin access required' });
}, getAllTestsWithProctoring);

router.get('/:testId/proctoring', authenticate, (req, res, next) => {
  if (req.user.role === 'hr' || req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ error: 'HR or Admin access required' });
}, getProctoringData);

export default router;

