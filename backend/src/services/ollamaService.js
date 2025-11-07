import axios from 'axios';

const OLLAMA_URL = process.env.OLLAMA_HOST || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'mistral';
const TIMEOUT = parseInt(process.env.OLLAMA_TIMEOUT || '60000');

const ollamaClient = axios.create({
  baseURL: OLLAMA_URL,
  timeout: TIMEOUT,
});

/**
 * Check if Ollama service is healthy and model is available
 * Uses a shorter timeout for faster failure detection
 */
export const checkOllamaHealth = async () => {
  try {
    // Use a shorter timeout for health checks (5 seconds)
    const healthClient = axios.create({
      baseURL: OLLAMA_URL,
      timeout: 5000, // 5 second timeout for health checks
    });
    
    // Check if Ollama is running
    const tagsResponse = await healthClient.get('/api/tags');
    const models = tagsResponse.data?.models || [];
    
    // Check if the specified model exists
    const exactModelMatch = models.find((m) => m.name === OLLAMA_MODEL);
    const partialModelMatch = models.find((m) => m.name.includes(OLLAMA_MODEL));
    const modelExists = !!exactModelMatch || !!partialModelMatch;
    
    if (!modelExists) {
      console.warn(`⚠️ Model "${OLLAMA_MODEL}" not found. Available models: ${models.map(m => m.name).join(', ') || 'none'}`);
      console.warn(`💡 To install the model, run: ollama pull ${OLLAMA_MODEL}`);
    }

    return {
      status: 'healthy',
      available: true,
      model: OLLAMA_MODEL,
      modelLoaded: modelExists,
      models: models.map((m) => m.name),
      exactMatch: !!exactModelMatch,
    };
  } catch (error) {
    console.error(`❌ Ollama health check failed: ${error.message}`);
    console.error(`   URL: ${OLLAMA_URL}`);
    console.error(`   Error code: ${error.code || 'unknown'}`);
    
    if (error.code === 'ECONNREFUSED') {
      console.error('   💡 Make sure Ollama is running. Start it with: ollama serve');
    } else if (error.code === 'ETIMEDOUT') {
      console.error('   💡 Ollama is not responding. Check if it\'s running and accessible.');
    }
    
    return {
      status: 'unhealthy',
      available: false,
      error: error.message,
      code: error.code,
    };
  }
};

/**
 * Ensure model is loaded/available before use
 */
const ensureModelLoaded = async () => {
  try {
    const health = await checkOllamaHealth();
    if (!health.available) {
      throw new Error(`Ollama service is not available: ${health.error}`);
    }
    if (!health.modelLoaded) {
      throw new Error(`Model "${OLLAMA_MODEL}" is not installed. Run: ollama pull ${OLLAMA_MODEL}`);
    }
    return true;
  } catch (error) {
    throw new Error(`Model check failed: ${error.message}`);
  }
};

/**
 * Generate text using Ollama with retry logic
 * @param {string} prompt - The prompt to send to Ollama
 * @param {object} options - Optional parameters
 * @param {number} retries - Number of retry attempts (default: 1)
 * @returns {Promise<string>} - The generated text
 */
export const generateWithOllama = async (prompt, options = {}, retries = 1) => {
  if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
    throw new Error('Prompt must be a non-empty string');
  }

  const maxRetries = retries || 1;
  let lastError;
  
  // Ensure model is loaded on first attempt
  let modelChecked = false;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      // Check model availability on first attempt
      if (attempt === 0 && !modelChecked) {
        await ensureModelLoaded();
        modelChecked = true;
      }
      
      if (attempt > 0) {
        console.log(`🔄 Retry attempt ${attempt}/${maxRetries}...`);
        // Wait a bit before retrying (exponential backoff)
        await new Promise(resolve => setTimeout(resolve, Math.min(1000 * Math.pow(2, attempt - 1), 5000)));
      }
      
      console.log(`🚀 Calling Ollama at ${OLLAMA_URL} with model: ${OLLAMA_MODEL}`);
      if (attempt === 0) {
        console.log(`📝 Prompt: ${prompt.substring(0, 100)}...`);
      }

      // Ollama API format: POST /api/generate
      // Options should be at the top level, not nested
      const requestBody = {
        model: OLLAMA_MODEL,
        prompt: prompt.trim(),
        stream: false,
        temperature: options.temperature || 0.7,
        num_predict: options.numPredict || 500,
        top_p: options.topP || 0.95,
        top_k: options.topK || 40,
      };

      const response = await ollamaClient.post('/api/generate', requestBody, {
        timeout: TIMEOUT,
      });

      // Check if response is valid
      if (!response || !response.data) {
        throw new Error('Invalid response from Ollama: missing data');
      }

      // Ollama returns response in response.data.response
      const responseText = response.data.response;
      if (!responseText || typeof responseText !== 'string' || responseText.trim().length === 0) {
        throw new Error('Empty response from Ollama');
      }

      console.log(`✅ Ollama response received (${responseText.length} chars)`);
      return responseText.trim();
    } catch (error) {
      lastError = error;
      
      // Don't retry on connection errors - these won't be fixed by retrying
      if (error.code === 'ECONNREFUSED') {
        console.error(`❌ Ollama connection refused. Is Ollama running?`);
        console.error(`   URL: ${OLLAMA_URL}`);
        console.error(`   💡 Start Ollama with: ollama serve`);
        throw new Error(`Ollama service unavailable: Connection refused. Make sure Ollama is running.`);
      }
      
      if (error.code === 'ETIMEDOUT' || error.code === 'ENOTFOUND') {
        console.error(`❌ Ollama connection error (${error.code}): ${error.message}`);
        console.error(`   URL: ${OLLAMA_URL}`);
        throw new Error(`Ollama service unavailable: ${error.message}`);
      }
      
      // Don't retry on 4xx errors (client errors like model not found)
      if (error.response && error.response.status >= 400 && error.response.status < 500) {
        const errorData = error.response.data;
        console.error(`❌ Ollama client error (${error.response.status}):`, errorData || error.message);
        
        if (error.response.status === 404) {
          throw new Error(`Model "${OLLAMA_MODEL}" not found. Run: ollama pull ${OLLAMA_MODEL}`);
        }
        
        throw new Error(`Ollama request failed: ${errorData?.error || error.message}`);
      }
      
      // Log error but continue to retry for other errors
      if (attempt < maxRetries) {
        console.warn(`⚠️ Ollama generation attempt ${attempt + 1} failed: ${error.message}`);
        if (error.response?.data) {
          console.warn('Error details:', error.response.data);
        }
      } else {
        console.error('❌ Ollama generation failed after all retries:', error.message);
        console.error('   URL:', OLLAMA_URL);
        console.error('   Model:', OLLAMA_MODEL);
        if (error.response?.data) {
          console.error('   Error details:', error.response.data);
        }
      }
    }
  }
  
  // If we get here, all retries failed
  throw new Error(`Ollama generation failed after ${maxRetries + 1} attempts: ${lastError.message}`);
};

/**
 * Extract keywords from text using Ollama
 */
export const extractKeywords = async (text) => {
  const prompt = `Extract the top 10 most important keywords from this job description. Return only the keywords separated by commas, no numbering or extra text.

Job Description:
${text}

Keywords:`;

  try {
    const response = await generateWithOllama(prompt, { numPredict: 100 });
    const keywords = response
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 0);
    return keywords;
  } catch (error) {
    console.error('Keyword extraction failed:', error.message);
    return [];
  }
};

/**
 * Extract skills from job description
 */
export const extractSkills = async (text) => {
  const prompt = `Extract all technical skills and technologies mentioned in this job description. Return only the skills separated by commas, no numbering or extra text.

Job Description:
${text}

Skills:`;

  try {
    const response = await generateWithOllama(prompt, { numPredict: 150 });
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

/**
 * Identify the primary job role/title from arbitrary job text
 */
export const identifyJobRole = async (text) => {
  const prompt = `You are an expert recruiter. From the following job posting text, identify the primary role title in 3 words or fewer (e.g., "Frontend Developer", "Data Scientist"). Return ONLY the role title without quotes or extra text.

Job Posting:
${text}

Role:`;

  try {
    const response = await generateWithOllama(prompt, { numPredict: 40, temperature: 0.2 });
    return (response || '').split('\n')[0].trim();
  } catch (error) {
    console.error('Role identification failed:', error.message);
    return '';
  }
};

/**
 * Extract a clean, concise job description summary (plain text)
 */
export const extractCleanDescription = async (text) => {
  const prompt = `Summarize the following job posting into a clean, concise job description of 5-7 bullet points in plain text (no markdown, no numbering). Each line should start with a hyphen and space. Avoid company marketing fluff.

Job Posting:
${text}

Summary:`;

  try {
    const response = await generateWithOllama(prompt, { numPredict: 220, temperature: 0.4 });
    // Keep hyphenated lines; strip extra whitespace
    const lines = (response || '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => (l.startsWith('-') ? l : `- ${l}`));
    return lines.join('\n');
  } catch (error) {
    console.error('Description extraction failed:', error.message);
    return text;
  }
};

/**
 * Test Ollama connection with a simple prompt
 * Useful for debugging and verification
 */
export const testOllamaConnection = async () => {
  try {
    console.log('🧪 Testing Ollama connection...');
    const health = await checkOllamaHealth();
    
    if (!health.available) {
      return {
        success: false,
        error: `Ollama service is not available: ${health.error}`,
        health,
      };
    }
    
    if (!health.modelLoaded) {
      return {
        success: false,
        error: `Model "${health.model}" is not installed`,
        health,
        suggestion: `Run: ollama pull ${health.model}`,
      };
    }
    
    // Try a simple generation
    const testPrompt = 'Say "Hello" in one word.';
    const response = await generateWithOllama(testPrompt, { numPredict: 10 }, 0);
    
    return {
      success: true,
      health,
      testResponse: response,
      message: 'Ollama is working correctly!',
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      details: error,
    };
  }
};

export default {
  checkOllamaHealth,
  generateWithOllama,
  extractKeywords,
  extractSkills,
  identifyJobRole,
  extractCleanDescription,
  testOllamaConnection,
};
