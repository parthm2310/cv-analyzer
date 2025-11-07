import Job from '../models/Job.js';
import TrainedModel from '../models/TrainedModel.js';
import User from '../models/User.js';
import { trainModelWithML } from '../services/mlService.js';
import { parseResume } from '../services/parserService.js';
import fs from 'fs/promises';

/**
 * Get jobs for HR's company
 */
export const getCompanyJobs = async (req, res) => {
  try {
    const hrCompany = req.user.company;
    
    if (!hrCompany) {
      return res.status(400).json({ 
        error: 'Company not assigned. Please contact administrator to assign a company.' 
      });
    }

    const jobs = await Job.find({ company: { $regex: hrCompany, $options: 'i' } })
      .sort({ createdAt: -1 });

    // Group by job role
    const jobsByRole = {};
    jobs.forEach(job => {
      const role = job.role || job.title;
      if (!jobsByRole[role]) {
        jobsByRole[role] = [];
      }
      jobsByRole[role].push(job);
    });

    res.json({
      company: hrCompany,
      totalJobs: jobs.length,
      jobs,
      jobsByRole
    });
  } catch (error) {
    console.error('Error fetching company jobs:', error);
    res.status(500).json({ error: 'Failed to fetch jobs' });
  }
};

/**
 * Get trained models for HR's company
 */
export const getTrainedModels = async (req, res) => {
  try {
    const hrCompany = req.user.company;
    
    if (!hrCompany) {
      return res.status(400).json({ 
        error: 'Company not assigned. Please contact administrator.' 
      });
    }

    const models = await TrainedModel.find({ company: hrCompany })
      .populate('trainedBy', 'name email')
      .sort({ trainedAt: -1 });

    res.json({ models });
  } catch (error) {
    console.error('Error fetching trained models:', error);
    res.status(500).json({ error: 'Failed to fetch trained models' });
  }
};

/**
 * Train model for a specific job role
 */
export const trainModelForRole = async (req, res) => {
  try {
    const { jobRole, jobDescription, labels: labelsStr, company: providedCompany } = req.body;
    let hrCompany = req.user.company;
    const hrUserId = req.user._id;

    // If company is provided and HR doesn't have one, assign it automatically
    if (providedCompany && !hrCompany) {
      const companyName = providedCompany.trim();
      
      // Check if another HR user already has this company assigned
      const existingHR = await User.findOne({ 
        role: 'hr', 
        company: { $regex: new RegExp(`^${companyName}$`, 'i') },
        _id: { $ne: hrUserId } // Exclude the current user
      });
      
      if (existingHR) {
        return res.status(400).json({ 
          error: `Company "${companyName}" already has an HR assigned. Only one HR user is allowed per company. Please contact an administrator.` 
        });
      }
      
      hrCompany = companyName;
      req.user.company = hrCompany;
      await req.user.save();
    } else if (providedCompany && hrCompany && providedCompany.trim().toLowerCase() !== hrCompany.toLowerCase()) {
      // If HR already has a company assigned, verify it matches
      return res.status(400).json({ 
        error: `Company mismatch. You are assigned to "${hrCompany}" but trying to train for "${providedCompany}". You can only train models for your assigned company.` 
      });
    }

    // If no company is assigned yet, require it to be provided
    if (!hrCompany) {
      return res.status(400).json({ 
        error: 'Company not assigned. Please select a job from the jobs list to automatically assign company, or contact administrator.' 
      });
    }

    if (!jobRole) {
      return res.status(400).json({ 
        error: 'Job role is required' 
      });
    }

    // Files should be in req.files from upload middleware
    const files = req.files || [];
    if (files.length < 5) {
      return res.status(400).json({ 
        error: 'At least 5 resume files are required for training' 
      });
    }

    // Parse labels from JSON string (multipart form data sends as string)
    let labels = [];
    try {
      labels = typeof labelsStr === 'string' ? JSON.parse(labelsStr) : labelsStr;
      if (!Array.isArray(labels)) {
        throw new Error('Labels must be an array');
      }
    } catch (parseError) {
      return res.status(400).json({ 
        error: 'Invalid labels format. Must be a JSON array of numbers (0-100).' 
      });
    }

    if (labels.length !== files.length) {
      return res.status(400).json({ 
        error: `Labels count (${labels.length}) must match files count (${files.length})` 
      });
    }

    // Check if model already exists for this company+role
    const existingModel = await TrainedModel.findOne({ 
      company: hrCompany, 
      jobRole 
    });

    if (existingModel && existingModel.status === 'training') {
      return res.status(400).json({ 
        error: 'Model training already in progress for this role' 
      });
    }

    // Verify that HR is trying to train for their assigned company
    // Check if there are other models for this HR and verify company consistency
    const hrModels = await TrainedModel.find({ trainedBy: hrUserId });
    if (hrModels.length > 0) {
      const firstModelCompany = hrModels[0].company;
      if (firstModelCompany.toLowerCase() !== hrCompany.toLowerCase()) {
        return res.status(400).json({ 
          error: `Company mismatch. You have already trained models for "${firstModelCompany}". You can only train models for "${firstModelCompany}".` 
        });
      }
    }
    
    // Final check: ensure the company matches before training
    if (providedCompany && providedCompany.trim().toLowerCase() !== hrCompany.toLowerCase()) {
      return res.status(400).json({ 
        error: `Company mismatch. You are assigned to "${hrCompany}" but the job is from "${providedCompany}". You can only train models for "${hrCompany}".` 
      });
    }

    // Create companyRole identifier (format: company_role)
    // Format: company_job_role (all lowercase, separated by underscores)
    // Example: "SlideSpeak AI" + "Software Engineer" -> "slidespeak_ai_software_engineer"
    const normalizedCompany = hrCompany.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
    const normalizedRole = jobRole.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
    const companyRoleValue = `${normalizedCompany}_${normalizedRole}`;
    
    // Create or update model record
    let model = existingModel;
    if (!model) {
      model = new TrainedModel({
        company: hrCompany,
        jobRole,
        companyRole: companyRoleValue,
        trainedBy: hrUserId,
        status: 'training'
      });
    } else {
      model.company = hrCompany;
      model.jobRole = jobRole;
      model.companyRole = companyRoleValue;
      model.status = 'training';
      model.trainedBy = hrUserId;
    }
    await model.save();

    try {
      // Parse resume files and extract text
      const samples = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        
        // Determine file type from mimetype or extension
        const mimetype = file.mimetype || 
          (file.path.endsWith('.pdf') ? 'application/pdf' :
           file.path.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' :
           'application/pdf');
        
        const extractedText = await parseResume(file.path, mimetype);
        
        samples.push({
          resume_text: extractedText,
          job_description: jobDescription || '',
          label: parseFloat(labels[i])
        });
      }

      // Train model using ML service
      // Use company_role format for model identifier (all lowercase, separated by underscores)
      // Example: "SlideSpeak AI" + "Software Engineer" -> "slidespeak_ai_software_engineer"
      const normalizedCompany = hrCompany.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
      const normalizedRole = jobRole.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
      const modelIdentifier = `${normalizedCompany}_${normalizedRole}`;
      
      console.log(`📦 Training model: ${modelIdentifier}.pkl (Company: "${hrCompany}", Role: "${jobRole}")`);
      const trainingResult = await trainModelWithML(modelIdentifier, samples);

      // Update model record
      model.status = 'completed';
      model.trainingSamples = samples.length;
      model.modelPath = modelIdentifier;
      model.accuracy = trainingResult.accuracy || 0;
      await model.save();

      // Clean up uploaded files
      for (const file of files) {
        try {
          await fs.unlink(file.path);
        } catch (unlinkError) {
          console.warn('Failed to delete file:', file.path);
        }
      }

      res.json({
        message: 'Model trained successfully',
        model: {
          _id: model._id,
          company: model.company,
          jobRole: model.jobRole,
          trainingSamples: model.trainingSamples,
          accuracy: model.accuracy,
          trainedAt: model.trainedAt
        }
      });
    } catch (trainingError) {
      console.error('Training error:', trainingError);
      model.status = 'failed';
      await model.save();
      
      // Clean up files on error
      for (const file of files) {
        try {
          await fs.unlink(file.path);
        } catch (unlinkError) {
          console.warn('Failed to delete file:', file.path);
        }
      }
      
      return res.status(500).json({ 
        error: 'Model training failed: ' + trainingError.message 
      });
    }
  } catch (error) {
    console.error('Error training model:', error);
    res.status(500).json({ error: 'Failed to train model' });
  }
};

/**
 * Upload training resumes
 */
export const uploadTrainingResumes = async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const filePaths = [];
    for (const file of req.files) {
      filePaths.push(file.path);
    }

    res.json({
      message: 'Files uploaded successfully',
      filePaths,
      count: filePaths.length
    });
  } catch (error) {
    console.error('Error uploading training resumes:', error);
    res.status(500).json({ error: 'Failed to upload files' });
  }
};

