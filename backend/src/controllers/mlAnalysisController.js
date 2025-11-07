import Analysis from '../models/Analysis.js';
import Resume from '../models/Resume.js';
import { analyzeWithML } from '../services/mlService.js';
import {
  calculateMatchScore,
  extractKeywords,
  extractSkills,
  matchKeywords,
  matchEntities,
  generateRecommendations
} from '../services/nlpService.js';

// ML-powered analysis
export const analyzeResumeML = async (req, res) => {
  try {
    const { resumeId, jobDescription, role, company, jobId } = req.body;

    if (!resumeId || !jobDescription) {
      return res.status(400).json({ error: 'Resume ID and job description are required' });
    }

    // Get resume
    const resume = await Resume.findById(resumeId);
    if (!resume) {
      return res.status(404).json({ error: 'Resume not found' });
    }

    // Check if user owns the resume or is admin
    if (req.user.role !== 'admin' && resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get company from jobId if provided and company not directly provided
    let jobCompany = company;
    if (!jobCompany && jobId) {
      try {
        const Job = (await import('../models/Job.js')).default;
        const job = await Job.findById(jobId);
        if (job) {
          jobCompany = job.company;
        }
      } catch (jobError) {
        console.warn('Could not fetch job for company:', jobError.message);
      }
    }

    // Try ML analysis first
    try {
      const mlResult = await analyzeWithML(resume.extractedText, jobDescription, role || 'general', jobCompany);
      
      // Track model usage if company-specific model was used
      if (jobCompany) {
        try {
          const TrainedModel = (await import('../models/TrainedModel.js')).default;
          // Format: company_job_role (all lowercase, separated by underscores)
          const normalizedCompany = jobCompany.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
          const normalizedRole = (role || 'general').toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
          const modelIdentifier = `${normalizedCompany}_${normalizedRole}`;
          const trainedModel = await TrainedModel.findOne({ company: jobCompany, jobRole: role || 'general' });
          if (trainedModel) {
            trainedModel.usageCount = (trainedModel.usageCount || 0) + 1;
            trainedModel.lastUsed = new Date();
            await trainedModel.save();
          }
        } catch (trackError) {
          console.warn('Could not track model usage:', trackError.message);
        }
      }

      // Save enhanced analysis
      const analysis = new Analysis({
        userId: req.user._id,
        resumeId,
        jobDescription,
        jdKeywords: (mlResult.missing_keywords || []).concat(mlResult.matched_keywords || []),
        matchScore: mlResult.match_score,
        matchedKeywords: mlResult.matched_keywords || mlResult.matched_skills || [],
        missingKeywords: mlResult.missing_keywords || mlResult.missing_skills || [],
        recommendations: mlResult.recommendations,
        skillsMatch: {
          matched: mlResult.matched_skills || [],
          missing: mlResult.missing_skills || []
        }
      });

      await analysis.save();

      return res.status(201).json({
        analysisId: analysis._id,
        _id: analysis._id, // Also include _id for compatibility
        resumeId: resumeId, // Include resumeId for application
        matchScore: mlResult.match_score,
        semanticSimilarity: mlResult.semantic_similarity,
        matchedSkills: mlResult.matched_skills,
        missingSkills: mlResult.missing_skills,
        matchedKeywords: mlResult.matched_keywords || mlResult.matched_skills,
        missingKeywords: mlResult.missing_keywords || mlResult.missing_skills,
        experienceLevel: mlResult.experience_level,
        matchedEntities: mlResult.matched_entities || {},
        breakdown: mlResult.breakdown || {},
        recommendations: mlResult.recommendations,
        confidence: mlResult.confidence,
        skillsMatch: {
          matched: mlResult.matched_skills,
          missing: mlResult.missing_skills
        },
        method: 'ml' // Indicates ML-based analysis
      });
    } catch (mlError) {
      console.warn('ML analysis failed, falling back to basic NLP:', mlError.message);

      // Fallback to basic NLP analysis
      const jdKeywords = extractKeywords(jobDescription);
      const jdSkills = extractSkills(jobDescription);
      const keywordMatch = matchKeywords(resume.extractedText, jobDescription);
      const resumeSkills = new Set(resume.skills);
      const matchedSkills = jdSkills.filter(skill => resumeSkills.has(skill));
      const missingSkills = jdSkills.filter(skill => !resumeSkills.has(skill));
      const { matchedEntities, entityMatchPercentage } = matchEntities(resume.extractedText, jobDescription);
      const matchScore = calculateMatchScore(resume.extractedText, jobDescription);
      const recommendations = generateRecommendations(
        keywordMatch.matched,
        keywordMatch.missing,
        missingSkills
      );

      const analysis = new Analysis({
        userId: req.user._id,
        resumeId,
        jobDescription,
        jdKeywords,
        matchScore,
        matchedKeywords: keywordMatch.matched,
        missingKeywords: keywordMatch.missing,
        recommendations,
        skillsMatch: {
          matched: matchedSkills,
          missing: missingSkills
        }
      });

      await analysis.save();

      return res.status(201).json({
        analysisId: analysis._id,
        _id: analysis._id, // Also include _id for compatibility
        resumeId: resumeId, // Include resumeId for application
        matchScore,
        matchedSkills,
        missingSkills,
        matchedEntities,
        breakdown: {
          keywords: Math.round(keywordMatch.matchPercentage),
          skills: (jdSkills.length > 0 ? Math.round((matchedSkills.length / jdSkills.length) * 100) : null),
          semantic: undefined,
          entities: Math.round(entityMatchPercentage)
        },
        recommendations,
        method: 'basic', // Indicates fallback method
        warning: 'ML service unavailable. Using basic analysis.'
      });
    }
  } catch (error) {
    console.error('Error analyzing resume:', error);
    res.status(500).json({ error: 'Failed to analyze resume' });
  }
};
