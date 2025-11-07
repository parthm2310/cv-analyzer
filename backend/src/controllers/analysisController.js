import Analysis from '../models/Analysis.js';
import Resume from '../models/Resume.js';
import {
  extractKeywords,
  extractSkills,
  matchKeywords,
  calculateMatchScore,
  calculateSimilarity,
  matchEntities,
  generateRecommendations
} from '../services/nlpService.js';

// Analyze resume against job description
export const analyzeResume = async (req, res) => {
  try {
    const { resumeId, jobDescription } = req.body;

    if (!resumeId || !jobDescription) {
      return res.status(400).json({ error: 'Resume ID and job description are required' });
    }

    // Get resume
    const resume = await Resume.findById(resumeId);
    if (!resume) {
      return res.status(404).json({ error: 'Resume not found' });
    }

    // Extract JD keywords and skills
    const jdKeywords = extractKeywords(jobDescription);
    const jdSkills = extractSkills(jobDescription);

    // Match keywords
    const keywordMatch = matchKeywords(resume.extractedText, jobDescription);

    // Match skills
    const resumeSkills = new Set(resume.skills);
    const matchedSkills = jdSkills.filter(skill => resumeSkills.has(skill));
    const missingSkills = jdSkills.filter(skill => !resumeSkills.has(skill));

    // Entities match & score
    const { matchedEntities, entityMatchPercentage } = matchEntities(resume.extractedText, jobDescription);

    // Calculate match score (includes entities internally)
    const matchScore = calculateMatchScore(resume.extractedText, jobDescription);

    // Generate recommendations
    const recommendations = generateRecommendations(
      keywordMatch.matched,
      keywordMatch.missing,
      missingSkills
    );

    // Check if user owns the resume or is admin
    if (req.user.role !== 'admin' && resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Save analysis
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

    // Derive semantic similarity percentage
    const semanticPct = Math.round(calculateSimilarity(resume.extractedText, jobDescription));

    res.status(201).json({
      analysisId: analysis._id,
      _id: analysis._id, // Also include _id for compatibility
      resumeId: resumeId, // Include resumeId for application
      matchScore,
      matchedKeywords: keywordMatch.matched,
      missingKeywords: keywordMatch.missing.slice(0, 10),
      matchedEntities,
      breakdown: {
        keywords: Math.round(keywordMatch.matchPercentage),
        skills: (jdSkills.length > 0 ? Math.round((matchedSkills.length / jdSkills.length) * 100) : null),
        semantic: semanticPct,
        entities: Math.round(entityMatchPercentage)
      },
      skillsMatch: {
        matched: matchedSkills,
        missing: missingSkills
      },
      recommendations
    });
  } catch (error) {
    console.error('Error analyzing resume:', error);
    res.status(500).json({ error: 'Failed to analyze resume' });
  }
};

// Get all analyses (user's own analyses, or all if admin)
export const getAllAnalyses = async (req, res) => {
  try {
    const query = req.user.role === 'admin' 
      ? {} 
      : { userId: req.user._id };
    
    const analyses = await Analysis.find(query)
      .populate('resumeId', 'originalName')
      .sort({ analyzedAt: -1 });

    res.json(analyses);
  } catch (error) {
    console.error('Error fetching analyses:', error);
    res.status(500).json({ error: 'Failed to fetch analyses' });
  }
};

// Get single analysis (only if owner or admin)
export const getAnalysis = async (req, res) => {
  try {
    const analysis = await Analysis.findById(req.params.id)
      .populate('resumeId');

    if (!analysis) {
      return res.status(404).json({ error: 'Analysis not found' });
    }

    // Check if user owns the analysis or is admin
    if (req.user.role !== 'admin' && analysis.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(analysis);
  } catch (error) {
    console.error('Error fetching analysis:', error);
    res.status(500).json({ error: 'Failed to fetch analysis' });
  }
};

// Get analyses for a specific resume (only if user owns the resume or is admin)
export const getResumeAnalyses = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.resumeId);
    if (!resume) {
      return res.status(404).json({ error: 'Resume not found' });
    }

    // Check if user owns the resume or is admin
    if (req.user.role !== 'admin' && resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const analyses = await Analysis.find({ resumeId: req.params.resumeId })
      .sort({ analyzedAt: -1 });

    res.json(analyses);
  } catch (error) {
    console.error('Error fetching resume analyses:', error);
    res.status(500).json({ error: 'Failed to fetch resume analyses' });
  }
};
