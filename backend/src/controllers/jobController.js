import Job from '../models/Job.js';
import { generateMultipleJobs, generateSingleJob } from '../services/jobGeneratorService.js';
import { scrapeJobsWithSkills } from '../services/scrapeService.js';
import { identifyJobRole, extractCleanDescription, checkOllamaHealth } from '../services/ollamaService.js';

/**
 * Extract words from a string (normalize and split)
 */
const extractWords = (text) => {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ') // Replace punctuation with spaces
    .split(/\s+/)
    .filter(word => word.length > 0);
};

/**
 * Count how many words from filterWords match in targetText
 */
const countWordMatches = (filterWords, targetText) => {
  if (!targetText) return 0;
  const targetWords = extractWords(targetText);
  const targetSet = new Set(targetWords);
  
  return filterWords.filter(word => targetSet.has(word)).length;
};

/**
 * Combine all filter words into a single list for comprehensive matching
 */
const getAllFilterWords = (filters) => {
  const allWords = [];
  
  if (filters.search) {
    allWords.push(...extractWords(filters.search));
  }
  if (filters.category) {
    allWords.push(...extractWords(filters.category));
  }
  if (filters.level) {
    allWords.push(...extractWords(filters.level));
  }
  if (filters.location) {
    allWords.push(...extractWords(filters.location));
  }
  if (filters.jobType) {
    allWords.push(...extractWords(filters.jobType));
  }
  
  // Remove duplicates while preserving order
  return [...new Set(allWords)];
};

/**
 * Calculate total word matches across ALL scraped content fields
 * Returns both the total match count and the score
 */
const calculateMatchScore = (job, filters) => {
  const allFilterWords = getAllFilterWords(filters);
  
  if (allFilterWords.length === 0) {
    return { matchCount: 0, score: 0 };
  }

  let totalMatchCount = 0;

  // Match against ALL fields from scraped content
  const fieldsToCheck = [
    job.title,
    job.role,
    job.company,
    job.description,
    job.normalizedDescription,
    job.category,
    job.level,
    job.location,
    job.jobType,
    job.url,
  ];

  // Check each field
  fieldsToCheck.forEach(field => {
    if (field) {
      totalMatchCount += countWordMatches(allFilterWords, String(field));
    }
  });

  // Check array fields (requirements, skills)
  if (job.requirements && Array.isArray(job.requirements)) {
    job.requirements.forEach(req => {
      if (req) {
        totalMatchCount += countWordMatches(allFilterWords, String(req));
      }
    });
  }

  if (job.skills && Array.isArray(job.skills)) {
    job.skills.forEach(skill => {
      if (skill) {
        totalMatchCount += countWordMatches(allFilterWords, String(skill));
      }
    });
  }

  // Return both match count (for sorting) and score (for compatibility)
  // Match count is the primary sorting criteria
  return {
    matchCount: totalMatchCount,
    score: totalMatchCount // Use match count as score for sorting
  };
};

/**
 * Check if a filter value should be ignored (contains "all" or is empty)
 * Only ignores if "all" is the entire value or part of common "all X" phrases
 */
const shouldIgnoreFilter = (value) => {
  if (!value || value.trim().length === 0) return true;
  
  const normalized = value.toLowerCase().trim();
  
  // Check if it matches common "all" filter phrases (exact matches only)
  // This prevents ignoring valid searches like "install all packages" or "all developers"
  const allFilterPatterns = [
    /^all$/,
    /^all\s+types?$/,
    /^all\s+categories?$/,
    /^all\s+levels?$/,
    /^all\s+locations?$/,
    /^all\s+jobs?$/,
    /^all\s+categories\s+and\s+types?$/,
  ];
  
  // Only ignore if it's an exact match to one of these patterns
  return allFilterPatterns.some(pattern => pattern.test(normalized));
};

/**
 * Get all jobs with pagination and flexible filtering
 */
export const getAllJobs = async (req, res) => {
  try {
    const { page = 1, limit = 10, category, level, search, location, jobType } = req.query;

    // Normalize filters and ignore "all" values
    const filters = {
      search: shouldIgnoreFilter(search) ? '' : (search || ''),
      category: shouldIgnoreFilter(category) ? '' : (category || ''),
      level: shouldIgnoreFilter(level) ? '' : (level || ''),
      location: shouldIgnoreFilter(location) ? '' : (location || ''),
      jobType: shouldIgnoreFilter(jobType) ? '' : (jobType || ''),
    };

    // Build base filter for fields that need exact/exact-like matching
    // For flexible matching, we'll fetch all and then filter/sort
    const baseFilter = {};

    // If no filters at all, just return all jobs sorted by date
    const hasFilters = Object.values(filters).some(f => f && f.trim().length > 0);

    let jobs;
    let total;

    if (!hasFilters) {
      // No filters - return all jobs sorted by date
    const skip = (page - 1) * limit;
      jobs = await Job.find(baseFilter)
        .skip(skip)
        .limit(parseInt(limit))
        .sort({ createdAt: -1 });
      total = await Job.countDocuments(baseFilter);
    } else {
      // Fetch all jobs (or a larger set if needed) to calculate match scores
      // For performance, we could limit this, but for flexibility we'll check all
      const allJobs = await Job.find(baseFilter);

      // Calculate match scores and filter jobs
      const jobsWithScores = allJobs.map(job => {
        const { matchCount, score } = calculateMatchScore(job, filters);
        return { job, matchCount, score };
      });

      // Filter out jobs with 0 match count (no matches at all)
      const filteredJobs = jobsWithScores.filter(item => item.matchCount > 0);

      // Sort by match count (descending - most words matched first), then by creation date (descending)
      filteredJobs.sort((a, b) => {
        if (b.matchCount !== a.matchCount) {
          return b.matchCount - a.matchCount; // Higher match count first
        }
        return new Date(b.job.createdAt) - new Date(a.job.createdAt); // Newer first
      });

      // Pagination
      const skip = (page - 1) * limit;
      const paginatedJobs = filteredJobs.slice(skip, skip + parseInt(limit));

      // Extract just the job objects
      jobs = paginatedJobs.map(item => item.job);
      total = filteredJobs.length;
    }

    res.json({
      success: true,
      data: jobs,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get jobs error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Get single job by ID
 */
export const getJobById = async (req, res) => {
  try {
    const { id } = req.params;

    const job = await Job.findByIdAndUpdate(
      id,
      { $inc: { views: 1 } }, // Increment view count
      { new: true }
    );

    if (!job) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }

    res.json({ success: true, data: job });
  } catch (error) {
    console.error('Get job error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Create a job manually
 */
export const createJob = async (req, res) => {
  try {
    const { title, company, description, requirements, category, level, salary, location, jobType } =
      req.body;

    if (!title || !company || !description) {
      return res.status(400).json({ success: false, error: 'Title, company, and description are required' });
    }

    const job = new Job({
      title,
      company,
      description,
      requirements: requirements || [],
      category: category || 'Other',
      level: level || 'Mid',
      salary: salary || {},
      location,
      jobType: jobType || 'Full-Time',
      isAiGenerated: false,
      source: 'manual',
    });

    await job.save();

    res.status(201).json({ success: true, data: job });
  } catch (error) {
    console.error('Create job error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Generate jobs using Ollama
 */
export const generateJobs = async (req, res) => {
  try {
    const { count = 1 } = req.body;

    console.log(`\n🎯 Job generation request received: ${count} jobs`);

    if (count > 20) {
      return res.status(400).json({ success: false, error: 'Cannot generate more than 20 jobs at once' });
    }

    // Generate jobs
    console.log(`⏳ Starting job generation...`);
    const generatedJobs = await generateMultipleJobs(count);

    if (generatedJobs.length === 0) {
      return res.status(500).json({ success: false, error: 'Failed to generate jobs' });
    }

    // Save to database
    const savedJobs = await Job.insertMany(generatedJobs);

    res.status(201).json({
      success: true,
      message: `Generated and saved ${savedJobs.length} jobs`,
      data: savedJobs,
    });
  } catch (error) {
    console.error('Generate jobs error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Generate a single job using Ollama
 */
export const generateSingleJobEndpoint = async (req, res) => {
  try {
    const job = await generateSingleJob();

    const savedJob = await Job.create(job);

    res.status(201).json({ success: true, data: savedJob });
  } catch (error) {
    console.error('Generate single job error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Scrape jobs from external sources (QuickHire scrapers)
 */
export const scrapeJobs = async (req, res) => {
  try {
    const { skills = [], save = true } = req.body || {};

    // Normalize skills from possible search string
    let normalizedSkills = Array.isArray(skills) ? skills : [];
    if (!normalizedSkills.length && typeof req.body.search === 'string') {
      normalizedSkills = req.body.search
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }

    console.log(`🔍 Starting job scraping with skills: ${normalizedSkills.join(', ') || 'none'}`);
    const scraped = await scrapeJobsWithSkills(normalizedSkills);
    console.log(`✅ Scraped ${scraped.length} jobs from external sources`);

    if (!save) {
      return res.json({ success: true, data: scraped });
    }

    if (scraped.length === 0) {
      return res.status(200).json({ 
        success: true, 
        count: 0, 
        data: [],
        message: 'No jobs found from external sources. Try different search terms or check if the job boards are accessible.'
      });
    }

    // Check if Ollama is available once (to avoid repeated failed calls)
    let ollamaAvailable = false;
    let ollamaHealth = null;
    try {
      ollamaHealth = await checkOllamaHealth();
      ollamaAvailable = ollamaHealth.available === true && ollamaHealth.modelLoaded === true;
      
      if (ollamaAvailable) {
        console.log(`✅ Ollama is available with model: ${ollamaHealth.model}`);
      } else {
        if (!ollamaHealth.available) {
          console.warn('⚠️ Ollama service is not running or not accessible');
          console.warn('   💡 Start Ollama with: ollama serve');
        } else if (!ollamaHealth.modelLoaded) {
          console.warn(`⚠️ Model "${ollamaHealth.model}" is not installed`);
          console.warn(`   💡 Install model with: ollama pull ${ollamaHealth.model}`);
        }
        console.warn('   Skipping AI enhancements (role identification and description extraction)');
      }
    } catch (error) {
      console.error('⚠️ Ollama health check failed:', error.message);
      console.error('   Skipping AI enhancements');
    }

    // Map and upsert/save to DB (avoid duplicates by title+company+url)
    const saved = [];
    let newCount = 0;
    let updatedCount = 0;
    
    for (const j of scraped) {
      const rawDesc = j.description || '';
      let role = '';
      let normalized = '';
      
      // Only try to use Ollama if it's available
      if (ollamaAvailable) {
        try {
          role = await identifyJobRole([j.title, rawDesc].filter(Boolean).join('\n'));
        } catch (error) {
          // Silently fail - use title as fallback
        }
        try {
          normalized = await extractCleanDescription(rawDesc);
        } catch (error) {
          normalized = rawDesc;
        }
      } else {
        // Use scraped data directly when Ollama is not available
        role = '';
        normalized = rawDesc;
      }

      const jobData = {
        title: j.title || role || 'Untitled',
        role: role || '',
        company: j.company || 'Unknown',
        description: rawDesc,
        normalizedDescription: normalized || '',
        location: j.location || '',
        category: 'Other',
        level: 'Mid',
        jobType: 'Full-Time',
        skills: [],
        isAiGenerated: false,
        source: 'scraped',
        url: j.url || '',
        updatedAt: new Date(),
      };

      // Use upsert to handle duplicates (match on title + company + url)
      try {
        const query = {
          title: jobData.title,
          company: jobData.company,
          ...(jobData.url ? { url: jobData.url } : {})
        };
        
        const existing = await Job.findOne(query);
        if (existing) {
          // Update existing job
          Object.assign(existing, jobData);
          await existing.save();
          saved.push(existing);
          updatedCount++;
        } else {
          // Create new job
          const newJob = new Job(jobData);
          await newJob.save();
          saved.push(newJob);
          newCount++;
        }
      } catch (error) {
        console.warn(`Failed to save job "${jobData.title}" at ${jobData.company}:`, error.message);
        // Continue with next job
      }
    }

    const message = saved.length > 0
      ? `Successfully processed ${saved.length} job${saved.length === 1 ? '' : 's'}: ${newCount} new, ${updatedCount} updated`
      : 'No new jobs were scraped or saved.';

    res.status(201).json({ 
      success: true, 
      count: saved.length,
      newCount,
      updatedCount,
      data: saved,
      message
    });
  } catch (error) {
    console.error('Scrape jobs error:', error);
    // Provide more helpful error messages
    let errorMessage = error.message;
    if (error.message.includes('Python executable not found')) {
      errorMessage = 'Python is not installed or not in PATH. Please install Python or set PYTHON_EXECUTABLE environment variable.';
    } else if (error.message.includes('not found at')) {
      errorMessage = `Configuration error: ${error.message}`;
    } else if (error.message.includes('Scraper error')) {
      errorMessage = error.message;
    }
    res.status(500).json({ success: false, error: errorMessage });
  }
};

/**
 * Delete a job
 */
export const deleteJob = async (req, res) => {
  try {
    const { id } = req.params;

    const job = await Job.findByIdAndDelete(id);

    if (!job) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }

    res.json({ success: true, message: 'Job deleted successfully', data: job });
  } catch (error) {
    console.error('Delete job error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Get job statistics
 */
export const getJobStats = async (req, res) => {
  try {
    const stats = {
      total: await Job.countDocuments(),
      byCategory: await Job.aggregate([
        {
          $group: {
            _id: '$category',
            count: { $sum: 1 },
          },
        },
      ]),
      byLevel: await Job.aggregate([
        {
          $group: {
            _id: '$level',
            count: { $sum: 1 },
          },
        },
      ]),
      aiGenerated: await Job.countDocuments({ isAiGenerated: true }),
      manual: await Job.countDocuments({ isAiGenerated: false }),
    };

    res.json({ success: true, data: stats });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

export default {
  getAllJobs,
  getJobById,
  createJob,
  generateJobs,
  generateSingleJobEndpoint,
  scrapeJobs,
  deleteJob,
  getJobStats,
};
