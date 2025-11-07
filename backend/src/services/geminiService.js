import { GoogleGenerativeAI } from '@google/generative-ai';

// Use environment variable or fallback to provided API key
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || 'AIzaSyBko80gMRAqRezs8kVFX5W55EjcU78GvP4';

// Use versioned model name for stability (recommended: gemini-2.0-flash-001)
// Alternatives: gemini-flash-latest, gemini-2.5-flash, gemini-2.0-flash
// Note: gemini-1.5-flash-001 is no longer available
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash-001';

let genAI = null;

if (GEMINI_API_KEY) {
  try {
    genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    console.log(`✅ Gemini AI initialized with model: ${GEMINI_MODEL}`);
  } catch (error) {
    console.error('Failed to initialize Gemini AI:', error.message);
  }
} else {
  console.warn('⚠️ GEMINI_API_KEY not set - Gemini features will not work');
}

/**
 * List available models for debugging
 * Uses the SDK's getGenerativeModelFactory method to list models
 */
export const listAvailableModels = async () => {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY environment variable not set');
  }

  if (!genAI) {
    throw new Error('Gemini AI client not initialized');
  }
  
  try {
    // Try using the SDK's getGenerativeModelFactory method
    if (genAI.getGenerativeModelFactory && typeof genAI.getGenerativeModelFactory === 'function') {
      const modelFactory = genAI.getGenerativeModelFactory();
      if (modelFactory && typeof modelFactory.listModels === 'function') {
        const modelResponse = await modelFactory.listModels();
        const availableModels = [];

        if (modelResponse.models && Array.isArray(modelResponse.models)) {
          for (const model of modelResponse.models) {
            if (
              model.supportedGenerationMethods &&
              model.supportedGenerationMethods.includes('generateContent')
            ) {
              availableModels.push({
                name: model.name,
                displayName: model.displayName || model.name,
                supportedMethods: model.supportedGenerationMethods,
              });
            }
          }
        }

        console.log('Available models with generateContent support:');
        availableModels.forEach((model) => {
          console.log(`- ${model.name} (${model.displayName})`);
        });

        return availableModels;
      }
    }
    
    // Fallback to REST API if SDK method is not available
    throw new Error('SDK method not available, trying REST API');
  } catch (error) {
    console.log('SDK method not available, trying REST API fallback...');
    
    try {
      // Use REST API to fetch available models
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${GEMINI_API_KEY}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const availableModels = [];

      if (data.models && Array.isArray(data.models)) {
        for (const model of data.models) {
          // Filter models that support generateContent
          if (
            model.supportedGenerationMethods &&
            model.supportedGenerationMethods.includes('generateContent')
          ) {
            availableModels.push({
              name: model.name,
              displayName: model.displayName || model.name,
              supportedMethods: model.supportedGenerationMethods,
            });
          }
        }
      }

      console.log('Available models with generateContent support:');
      availableModels.forEach((model) => {
        console.log(`- ${model.name} (${model.displayName})`);
      });

      return availableModels;
    } catch (restError) {
      console.error('Error listing models via REST API:', restError.message);
      
      // Final fallback: Try common model names
      console.log('Attempting fallback: testing common model names...');
      const commonModels = [
        'gemini-2.0-flash-001',
        'gemini-flash-latest',
        'gemini-2.5-flash',
        'gemini-2.0-flash',
        'gemini-2.5-pro',
      ];
      const available = [];
      
      for (const modelName of commonModels) {
        try {
          const model = genAI.getGenerativeModel({ model: modelName });
          await model.generateContent('test');
          available.push(modelName);
          console.log(`✅ ${modelName} is available`);
        } catch (error) {
          // Model not available - skip silently
        }
      }
      
      return available.map((name) => ({ name, displayName: name, supportedMethods: ['generateContent'] }));
    }
  }
};

/**
 * Check if Gemini service is available
 */
export const checkGeminiHealth = async () => {
  if (!GEMINI_API_KEY) {
    return {
      status: 'unhealthy',
      available: false,
      error: 'GEMINI_API_KEY environment variable not set'
    };
  }

  if (!genAI) {
    return {
      status: 'unhealthy',
      available: false,
      error: 'Failed to initialize Gemini AI client'
    };
  }

  try {
    const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });
    const result = await model.generateContent('test');
    return {
      status: 'healthy',
      available: true,
      model: GEMINI_MODEL,
      apiKeySet: true
    };
  } catch (error) {
    console.error('Gemini health check failed:', error.message);
    return {
      status: 'unhealthy',
      available: false,
      error: error.message,
      model: GEMINI_MODEL
    };
  }
};

/**
 * Generate text using Gemini API with retry logic
 * @param {string} prompt - The prompt to send to Gemini
 * @param {object} options - Optional parameters
 * @param {number} retries - Number of retry attempts (default: 2)
 * @returns {Promise<string>} - The generated text
 */
export const generateWithGemini = async (prompt, options = {}, retries = 2) => {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY environment variable not set');
  }

  if (!genAI) {
    throw new Error('Gemini AI client not initialized');
  }

  const maxRetries = retries || 2;
  let lastError;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      if (attempt > 0) {
        console.log(`🔄 Gemini retry attempt ${attempt}/${maxRetries}...`);
        // Wait a bit before retrying (exponential backoff)
        await new Promise(resolve => setTimeout(resolve, Math.min(1000 * Math.pow(2, attempt - 1), 5000)));
      }

      console.log(`🚀 Calling Gemini API with model: ${GEMINI_MODEL}`);
      if (attempt === 0) {
        console.log(`📝 Prompt: ${prompt.substring(0, 100)}...`);
      }

      const model = genAI.getGenerativeModel({ 
        model: GEMINI_MODEL,
        generationConfig: {
          temperature: options.temperature || 0.8,
          topP: options.topP || 0.95,
          topK: options.topK || 40,
          maxOutputTokens: options.maxOutputTokens || 8192,
        }
      });

      const result = await model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      if (!text || text.trim().length === 0) {
        throw new Error('Empty response from Gemini');
      }

      console.log(`✅ Gemini response received (${text.length} chars)`);
      return text;
    } catch (error) {
      lastError = error;
      
      // Don't retry on certain errors
      if (error.message?.includes('API_KEY') || error.message?.includes('API key')) {
        console.error(`❌ Gemini API key error: ${error.message}`);
        throw new Error(`Gemini API key invalid: ${error.message}`);
      }

      // Don't retry on rate limit immediately (429)
      if (error.status === 429 || error.message?.includes('429')) {
        console.error(`❌ Gemini rate limit error: ${error.message}`);
        throw new Error(`Gemini rate limit exceeded: ${error.message}`);
      }

      // Log error but continue to retry
      if (attempt < maxRetries) {
        console.warn(`⚠️ Gemini generation attempt ${attempt + 1} failed: ${error.message}`);
      } else {
        console.error('❌ Gemini generation failed after all retries:', error.message);
        console.error('Model:', GEMINI_MODEL);
        console.error('Error details:', error);
      }
    }
  }

  // If we get here, all retries failed
  throw new Error(`Gemini generation failed after ${maxRetries + 1} attempts: ${lastError?.message || 'Unknown error'}`);
};

/**
 * Extract skills from job description using Gemini
 */
export const extractSkills = async (text) => {
  const prompt = `Extract all technical skills and technologies mentioned in this job description. Return only the skills separated by commas, no numbering or extra text.

Job Description:
${text}

Skills:`;

  try {
    const response = await generateWithGemini(prompt, { 
      maxOutputTokens: 500,
      temperature: 0.3 
    }, 1);
    const skills = response
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return skills;
  } catch (error) {
    console.error('Skill extraction failed:', error.message);
    return [];
  }
};

export default {
  checkGeminiHealth,
  generateWithGemini,
  extractSkills,
  listAvailableModels,
};

