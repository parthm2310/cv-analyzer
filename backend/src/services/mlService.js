import axios from 'axios';

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

export const analyzeWithML = async (resumeText, jobDescription, role, company = null) => {
  try {
    // If company is provided, use company_role format for model identifier
    // Format: company_job_role (all lowercase, separated by underscores)
    // Example: "SlideSpeak AI" + "Software Engineer" -> "slidespeak_ai_software_engineer"
    let modelRole = role ? role.toLowerCase().trim().replace(/[^a-z0-9]/g, '_') : 'general';
    if (company) {
      const normalizedCompany = company.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
      const normalizedRole = role ? role.toLowerCase().trim().replace(/[^a-z0-9]/g, '_') : 'general';
      modelRole = `${normalizedCompany}_${normalizedRole}`;
      console.log(`🔍 Searching for model: ${modelRole}.pkl (Company: "${company}", Role: "${role}")`);
    } else {
      console.log(`🔍 Searching for general model: ${modelRole}.pkl (No company specified)`);
    }
    
    const response = await axios.post(`${ML_SERVICE_URL}/analyze`, {
      role: modelRole,
      resume_text: resumeText,
      job_description: jobDescription
    }, {
      timeout: 30000 // 30 second timeout for ML processing
    });

    return response.data;
  } catch (error) {
    console.error('ML Service Error:', error.message);
    // Fallback to basic analysis if ML service is unavailable
    throw new Error('ML service unavailable. Please ensure Python ML service is running.');
  }
};

export const trainModelWithML = async (modelIdentifier, samples) => {
  try {
    const response = await axios.post(`${ML_SERVICE_URL}/train`, {
      role: modelIdentifier,
      samples: samples
    }, {
      timeout: 120000 // 2 minute timeout for training
    });

    return response.data;
  } catch (error) {
    console.error('ML Training Error:', error.message);
    throw new Error('ML training service error: ' + (error.response?.data?.message || error.message));
  }
};

export const checkMLServiceHealth = async () => {
  try {
    const response = await axios.get(`${ML_SERVICE_URL}/health`, { timeout: 5000 });
    return response.data;
  } catch (error) {
    return { status: 'offline', error: error.message };
  }
};
