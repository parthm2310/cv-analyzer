import Resume from '../models/Resume.js';
import { parseResume } from '../services/parserService.js';
import { extractKeywords, extractSkills } from '../services/nlpService.js';
import fs from 'fs/promises';

// Upload and parse resume
export const uploadResume = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Parse the resume
    const extractedText = await parseResume(req.file.path, req.file.mimetype);

    // Extract keywords and skills
    const keywords = extractKeywords(extractedText);
    const skills = extractSkills(extractedText);

    // Save to database
    const resume = new Resume({
      userId: req.user._id,
      filename: req.file.filename,
      originalName: req.file.originalname,
      extractedText,
      keywords,
      skills
    });

    await resume.save();

    res.status(201).json({
      message: 'Resume uploaded successfully',
      resumeId: resume._id,
      keywords: keywords.slice(0, 10),
      skills
    });
  } catch (error) {
    console.error('Error uploading resume:', error);
    res.status(500).json({ error: 'Failed to upload resume' });
  }
};

// Get all resumes (user's own resumes, or all if admin)
export const getAllResumes = async (req, res) => {
  try {
    const query = req.user.role === 'admin' 
      ? {} 
      : { userId: req.user._id };
    
    const resumes = await Resume.find(query)
      .select('originalName uploadedAt keywords skills')
      .sort({ uploadedAt: -1 });

    res.json(resumes);
  } catch (error) {
    console.error('Error fetching resumes:', error);
    res.status(500).json({ error: 'Failed to fetch resumes' });
  }
};

// Get single resume (only if owner or admin)
export const getResume = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({ error: 'Resume not found' });
    }

    // Check if user owns the resume or is admin
    if (req.user.role !== 'admin' && resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(resume);
  } catch (error) {
    console.error('Error fetching resume:', error);
    res.status(500).json({ error: 'Failed to fetch resume' });
  }
};

// Delete resume (only if owner or admin)
export const deleteResume = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({ error: 'Resume not found' });
    }

    // Check if user owns the resume or is admin
    if (req.user.role !== 'admin' && resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Delete file from disk
    try {
      await fs.unlink(`uploads/${resume.filename}`);
    } catch (err) {
      console.error('Error deleting file:', err);
    }

    await Resume.findByIdAndDelete(req.params.id);

    res.json({ message: 'Resume deleted successfully' });
  } catch (error) {
    console.error('Error deleting resume:', error);
    res.status(500).json({ error: 'Failed to delete resume' });
  }
};
