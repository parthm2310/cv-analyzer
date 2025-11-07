import express from 'express';
import passport from '../config/passport.js';
import {
  register,
  login,
  getCurrentUser,
  googleCallback,
  updateProfile,
  uploadProfilePicture,
  getAllUsers,
  updateUserRole,
  updateUserCompany
} from '../controllers/authController.js';
import { authenticate, isAdmin } from '../middleware/auth.js';
import * as uploadMiddleware from '../middleware/uploadProfilePicture.js';

const router = express.Router();

// Public routes
router.post('/register', register);
router.post('/login', login);

// Google OAuth routes
router.get(
  '/google',
  passport.authenticate('google', {
    scope: ['profile', 'email']
  })
);

router.get(
  '/google/callback',
  passport.authenticate('google', { session: false }),
  googleCallback
);

// Protected routes
router.get('/me', authenticate, getCurrentUser);
router.post('/profile/picture', authenticate, uploadMiddleware.uploadProfilePicture.single('profilePicture'), uploadProfilePicture);
router.put('/profile', authenticate, updateProfile);

// Admin routes
router.get('/users', authenticate, isAdmin, getAllUsers);
router.put('/users/:userId/role', authenticate, isAdmin, updateUserRole);
router.put('/users/:userId/company', authenticate, isAdmin, updateUserCompany);

export default router;

