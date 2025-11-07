import express from 'express';
import {
  getCompanyJobs,
  getTrainedModels,
  trainModelForRole,
  uploadTrainingResumes
} from '../controllers/hrController.js';
import { authenticate, isHR } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

// All routes require HR authentication
router.use(authenticate);
router.use(isHR);

router.get('/jobs', getCompanyJobs);
router.get('/models', getTrainedModels);
router.post('/train', upload.array('resumes', 20), trainModelForRole);

export default router;

