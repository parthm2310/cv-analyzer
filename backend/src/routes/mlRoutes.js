import express from 'express';
import { analyzeResumeML } from '../controllers/mlAnalysisController.js';
import { checkMLServiceHealth } from '../services/mlService.js';
import { authenticate, requireUser } from '../middleware/auth.js';

const router = express.Router();

// ML analysis is user-only (not for admins)
router.post('/analyze-ml', authenticate, requireUser, analyzeResumeML);

router.get('/ml-health', async (req, res) => {
  const health = await checkMLServiceHealth();
  res.json(health);
});

export default router;
