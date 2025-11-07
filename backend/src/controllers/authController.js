import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

// Generate JWT token
const generateToken = (userId) => {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
};

// Register with email/password
export const register = async (req, res) => {
  try {
    const { email, password, name, firstName, lastName, role, company } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({ 
        error: 'Please provide email, password, and name' 
      });
    }

    // Validate role if provided
    const userRole = role && ['user', 'hr'].includes(role) ? role : 'user';
    
    // Validate company: only allow company for HR role, and it's optional
    if (company && userRole !== 'hr') {
      return res.status(400).json({ 
        error: 'Company name can only be set for HR users' 
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ 
        error: 'User with this email already exists' 
      });
    }

    // Check if company already has an HR assigned (only one HR per company)
    if (userRole === 'hr' && company && company.trim()) {
      const existingHR = await User.findOne({ 
        role: 'hr', 
        company: { $regex: new RegExp(`^${company.trim()}$`, 'i') },
        _id: { $ne: null } // This will match any existing HR with this company
      });
      if (existingHR) {
        return res.status(400).json({ 
          error: `Company "${company.trim()}" already has an HR assigned. Only one HR user is allowed per company.` 
        });
      }
    }

    // Prepare user data
    const userData = {
      email: email.toLowerCase(),
      password,
      name,
      firstName: firstName || name.split(' ')[0],
      lastName: lastName || name.split(' ').slice(1).join(' ') || '',
      role: userRole
    };

    // Add company only if provided and user is HR
    if (userRole === 'hr' && company && company.trim()) {
      userData.company = company.trim();
    }

    // Create new user
    const user = await User.create(userData);

    const token = generateToken(user._id);

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: user.toPublicJSON()
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ 
      error: error.message || 'Registration failed' 
    });
  }
};

// Login with email/password
export const login = async (req, res) => {
  try {
    const { email, password, role } = req.body;

    if (!email || !password) {
      return res.status(400).json({ 
        error: 'Please provide email and password' 
      });
    }

    // Find user by email
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Check if user has password (not just Google OAuth)
    if (!user.password) {
      return res.status(401).json({ 
        error: 'This account is linked to Google. Please sign in with Google.' 
      });
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // If role is provided, check if user has that role or can switch to it
    if (role) {
      // Admin users can only login as admin
      if (role === 'admin') {
        if (user.role !== 'admin') {
          return res.status(403).json({ 
            error: 'You do not have permission to login as Admin. Please contact administrator.' 
          });
        }
      }
      // HR users can login as HR or user (but not as admin)
      else if (role === 'hr') {
        if (user.role === 'admin') {
          return res.status(403).json({ 
            error: 'Admin users must login as Admin.' 
          });
        }
        if (user.role !== 'hr') {
          return res.status(403).json({ 
            error: 'You do not have permission to login as HR. Please contact administrator.' 
          });
        }
      }
      // Regular user login
      else if (role === 'user') {
        if (user.role === 'admin') {
          return res.status(403).json({ 
            error: 'Admin users must login as Admin.' 
          });
        }
        // HR users can login as regular users, regular users can login as regular users
        // No additional check needed
      }
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user._id);

    res.json({
      message: 'Login successful',
      token,
      user: user.toPublicJSON()
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      error: error.message || 'Login failed' 
    });
  }
};

// Get current user
export const getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    res.json({ user: user.toPublicJSON() });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get user' });
  }
};

// Google OAuth callback handler
export const googleCallback = async (req, res) => {
  try {
    const user = req.user;
    const token = generateToken(user._id);

    // Redirect to frontend with token
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    res.redirect(`${frontendUrl}/auth/callback?token=${token}`);
  } catch (error) {
    console.error('Google callback error:', error);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    res.redirect(`${frontendUrl}/auth/callback?error=authentication_failed`);
  }
};

// Upload profile picture
export const uploadProfilePicture = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const userId = req.user._id;
    const user = await User.findById(userId);

    if (!user) {
      // Delete uploaded file if user not found
      await fs.unlink(req.file.path).catch(() => {});
      return res.status(404).json({ error: 'User not found' });
    }

    // Delete old profile picture if it exists and is a local file
    if (user.profilePicture && user.profilePicture.startsWith('/uploads/profile-pictures/')) {
      const oldFilePath = path.join(__dirname, '../../', user.profilePicture);
      await fs.unlink(oldFilePath).catch(() => {
        // Ignore errors if file doesn't exist
      });
    }

    // Update user with new profile picture path
    const profilePicturePath = `/uploads/profile-pictures/${req.file.filename}`;
    user.profilePicture = profilePicturePath;
    await user.save();

    res.json({
      message: 'Profile picture uploaded successfully',
      user: user.toPublicJSON()
    });
  } catch (error) {
    console.error('Upload profile picture error:', error);
    // Delete uploaded file on error
    if (req.file) {
      await fs.unlink(req.file.path).catch(() => {});
    }
    res.status(500).json({ error: error.message || 'Failed to upload profile picture' });
  }
};

// Update user profile
export const updateProfile = async (req, res) => {
  try {
    const { name, firstName, lastName, profilePicture } = req.body;
    const userId = req.user._id;

    const updateData = {};
    if (name) updateData.name = name;
    if (firstName !== undefined) updateData.firstName = firstName;
    if (lastName !== undefined) updateData.lastName = lastName;
    if (profilePicture !== undefined) updateData.profilePicture = profilePicture;

    const user = await User.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      message: 'Profile updated successfully',
      user: user.toPublicJSON()
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: error.message || 'Failed to update profile' });
  }
};

// Get all users (Admin only)
export const getAllUsers = async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json({ users });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get users' });
  }
};

// Update user role (Admin only)
export const updateUserRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role } = req.body;

    if (!['user', 'admin', 'hr'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    // Prevent admin from removing their own admin role
    if (userId === req.user._id.toString() && role === 'user') {
      return res.status(400).json({ error: 'Cannot remove your own admin role' });
    }

    // Get the user first to check existing company
    const existingUser = await User.findById(userId);
    if (!existingUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // If changing to HR role and user already has a company, check if that company already has an HR
    if (role === 'hr' && existingUser.company && existingUser.company.trim()) {
      const existingHR = await User.findOne({ 
        role: 'hr', 
        company: { $regex: new RegExp(`^${existingUser.company.trim()}$`, 'i') },
        _id: { $ne: userId } // Exclude the current user
      });
      
      if (existingHR) {
        return res.status(400).json({ 
          error: `Cannot change role to HR. Company "${existingUser.company.trim()}" already has an HR assigned (${existingHR.email}). Only one HR user is allowed per company.` 
        });
      }
    }

    // If changing from HR to another role, clear the company field
    const updateData = { role };
    if (existingUser.role === 'hr' && role !== 'hr') {
      updateData.company = '';
    }

    const user = await User.findByIdAndUpdate(
      userId,
      updateData,
      { new: true }
    ).select('-password');

    res.json({
      message: 'User role updated successfully',
      user: user.toPublicJSON()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update user role' });
  }
};

// Update user company (Admin only, for HR users)
export const updateUserCompany = async (req, res) => {
  try {
    const { userId } = req.params;
    const { company } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.role !== 'hr') {
      return res.status(400).json({ error: 'Company can only be assigned to HR users' });
    }

    if (!company || company.trim().length === 0) {
      return res.status(400).json({ error: 'Company name is required' });
    }

    const companyName = company.trim();
    
    // Check if another HR user already has this company assigned
    const existingHR = await User.findOne({ 
      role: 'hr', 
      company: { $regex: new RegExp(`^${companyName}$`, 'i') },
      _id: { $ne: userId } // Exclude the current user
    });
    
    if (existingHR) {
      return res.status(400).json({ 
        error: `Company "${companyName}" already has an HR assigned (${existingHR.email}). Only one HR user is allowed per company.` 
      });
    }

    user.company = companyName;
    await user.save();

    res.json({
      message: 'Company updated successfully',
      user: user.toPublicJSON()
    });
  } catch (error) {
    console.error('Update company error:', error);
    res.status(500).json({ error: 'Failed to update company' });
  }
};

