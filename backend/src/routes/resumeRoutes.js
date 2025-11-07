import express from 'express';
import {
  uploadResume,
  getAllResumes,
  getResume,
  deleteResume
} from '../controllers/resumeController.js';
import { upload } from '../middleware/upload.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// All resume routes require authentication (all roles can access their own resumes)
router.use(authenticate);

router.post('/upload', upload.single('resume'), uploadResume);
router.get('/', getAllResumes);
router.get('/:id', getResume);
router.delete('/:id', deleteResume);

export default router;
