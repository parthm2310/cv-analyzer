import { generateWithGemini } from './geminiService.js';
import { extractSkills } from './geminiService.js';

/**
 * Extract technology keywords from job description
 */
const extractTechKeywords = (jobDescription, skills = []) => {
  const description = (jobDescription || '').toLowerCase();
  const commonTech = [
    'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'go', 'rust', 'php', 'ruby',
    'react', 'angular', 'vue', 'node.js', 'express', 'django', 'flask', 'spring', 'laravel',
    'mongodb', 'postgresql', 'mysql', 'redis', 'elasticsearch',
    'aws', 'azure', 'gcp', 'docker', 'kubernetes', 'terraform', 'jenkins', 'gitlab',
    'rest', 'graphql', 'microservices', 'api', 'sql', 'nosql',
    'machine learning', 'ai', 'data science', 'tensorflow', 'pytorch',
    'frontend', 'backend', 'fullstack', 'devops', 'cloud'
  ];
  
  const found = commonTech.filter(tech => description.includes(tech));
  
  // Also check skills array
  if (skills && skills.length > 0) {
    skills.forEach(skill => {
      const skillLower = skill.toLowerCase();
      if (!found.includes(skillLower) && commonTech.some(tech => skillLower.includes(tech) || tech.includes(skillLower))) {
        found.push(skillLower);
      }
    });
  }
  
  return found.length > 0 ? found.slice(0, 10) : ['programming', 'software development', 'technical skills'];
};

/**
 * Extract job title from description if not provided
 */
const extractJobTitleFromDescription = (jobDescription) => {
  if (!jobDescription) return 'Technical Role';
  
  const titlePatterns = [
    /(?:looking for|seeking|hiring|position|role)[:\s]+(?:a|an|the)?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/i,
    /(?:position|role|job)[:\s]+(?:of|as)?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/i,
    /^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s*(?:developer|engineer|specialist|analyst)/i
  ];
  
  for (const pattern of titlePatterns) {
    const match = jobDescription.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  
  return 'Technical Role';
};

/**
 * Generate EASY TO MEDIUM difficulty MCQ questions for a job application test using Gemini API
 * @param {string} jobDescription - The full job description
 * @param {string} resumeText - The resume text (optional, for context)
 * @param {number} numQuestions - Number of questions to generate (default: 10)
 * @param {string} jobTitle - The job title/role (optional)
 * @param {Array} jobSkills - Array of required skills (optional)
 * @returns {Promise<Array>} Array of question objects
 */
export const generateTestQuestions = async (jobDescription, resumeText = '', numQuestions = 10, jobTitle = '', jobSkills = []) => {
  // Extract skills if not provided
  let skills = jobSkills;
  if (!skills || skills.length === 0) {
    try {
      skills = await extractSkills(jobDescription);
    } catch (error) {
      console.warn('⚠️ Skill extraction failed, using keyword extraction:', error.message);
      skills = extractTechKeywords(jobDescription, []);
    }
  }

  // Extract key technologies and frameworks from job description
  const techKeywords = extractTechKeywords(jobDescription, skills);
  
  // Ensure we have meaningful job context
  const jobTitleText = jobTitle || extractJobTitleFromDescription(jobDescription);
  const skillsList = skills.length > 0 ? skills.join(', ') : techKeywords.join(', ');
  
  // Use the ENTIRE job description (no truncation)
  const fullJobDescription = jobDescription || '';
  
  const prompt = `Generate ${numQuestions} EASY TO MEDIUM difficulty technical multiple-choice questions that are SPECIFICALLY and DIRECTLY related to this exact job position. Every question MUST reference or test knowledge about technologies, tools, or concepts mentioned in the job description.

JOB POSITION: ${jobTitleText}

FULL JOB DESCRIPTION:
${fullJobDescription}

KEY TECHNOLOGIES/SKILLS FOR THIS POSITION: ${skillsList || 'Extract from job description above'}

REQUIREMENTS:
1. Difficulty level: EASY TO MEDIUM - test fundamental to intermediate knowledge, suitable for candidates with some experience
2. EVERY question MUST mention or test a specific technology/tool/framework/concept from the FULL job description above
3. NO generic questions (e.g., "What is programming?", "What is a database?") - make them role-specific
4. Questions should test practical, applicable knowledge that relates directly to the job requirements
5. Mix of easy (fundamental concepts) and medium (intermediate application) difficulty questions
6. Each question must be UNIQUE - test different concepts, cover different aspects from the job description
7. Focus on REAL-WORLD scenarios that someone in this role would encounter
8. Questions should be fair and assess relevant knowledge for the position
9. Use the ENTIRE job description to create contextually relevant questions

QUESTION FORMAT:
Each question must be a JSON object:
{
  "question": "Question text that explicitly references something from the job description",
  "options": ["Option A", "Option B", "Option C", "Option D"],
  "correctAnswer": 0,
  "explanation": "Why this answer is correct"
}

Return ONLY a JSON array of ${numQuestions} UNIQUE, EASY TO MEDIUM difficulty questions. No markdown, no code blocks.`;

  console.log(`📝 Generating ${numQuestions} EASY TO MEDIUM difficulty test questions with Gemini API...`);
  console.log(`📄 Using full job description (${fullJobDescription.length} characters)`);
  
  try {
    const response = await generateWithGemini(prompt, {
      maxOutputTokens: 16384, // Increased for longer prompts with full job description
      temperature: 0.8 // Slightly lower for more consistent, focused questions
    });

    // Try to extract JSON from response
    let jsonStr = response.trim();
    
    // Remove markdown code blocks if present
    jsonStr = jsonStr.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    
    // Try to find JSON array in the response
    const jsonMatch = jsonStr.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      jsonStr = jsonMatch[0];
    }

    const questions = JSON.parse(jsonStr);
    
    if (!Array.isArray(questions) || questions.length === 0) {
      throw new Error('Invalid response format: not an array or empty');
    }

    // Validate and normalize questions
    const validatedQuestions = [];
    
    for (const q of questions) {
      if (!q.question || !q.options || !Array.isArray(q.options) || q.options.length < 2) {
        continue;
      }
      
      // Ensure correctAnswer is a valid index
      const correctAnswer = typeof q.correctAnswer === 'number' 
        ? Math.max(0, Math.min(q.correctAnswer, q.options.length - 1))
        : 0;
      
      // Ensure exactly 4 options (pad or trim if needed)
      const options = q.options.slice(0, 4);
      while (options.length < 4) {
        options.push(`Option ${String.fromCharCode(68 + options.length)}`);
      }

      validatedQuestions.push({
        question: q.question.trim(),
        options: options.map(opt => opt.trim()),
        correctAnswer: correctAnswer,
        explanation: (q.explanation || '').trim()
      });
    }
    
    console.log(`✅ Generated ${validatedQuestions.length} questions from Gemini API`);
    return validatedQuestions.slice(0, numQuestions);

  } catch (error) {
    console.error('❌ Failed to generate test questions:', error.message);
    throw error;
  }
};

export default {
  generateTestQuestions
};
