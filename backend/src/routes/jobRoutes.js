import express from 'express';
import * as jobController from '../controllers/jobController.js';
import { authenticate, requireUser, isAdmin } from '../middleware/auth.js';

const router = express.Router();

// User and HR routes (browsing jobs for application/training)
// Allow both regular users and HR to browse jobs
router.get('/', authenticate, (req, res, next) => {
  if (req.user.role === 'admin') {
    return res.status(403).json({ error: 'Access denied. This route is for users and HR only.' });
  }
  // Allow 'user' and 'hr' roles
  next();
}, jobController.getAllJobs);

router.get('/:id', authenticate, requireUser, jobController.getJobById);

// Admin-only routes (managing jobs)
router.get('/stats', authenticate, isAdmin, jobController.getJobStats);
router.post('/', authenticate, isAdmin, jobController.createJob);
router.post('/generate/batch', authenticate, isAdmin, jobController.generateJobs);
router.post('/generate/single', authenticate, isAdmin, jobController.generateSingleJobEndpoint);
// Scrape jobs - allow all authenticated users (user, hr, admin)
router.post('/scrape', authenticate, jobController.scrapeJobs);
router.delete('/:id', authenticate, isAdmin, jobController.deleteJob);

export default router;
