import axios from 'axios';

// Force backend API to 5000 to avoid env overrides
const API_BASE_URL = 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Request interceptor to add token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle 401 errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Resume APIs
export const uploadResume = async (file) => {
  const formData = new FormData();
  formData.append('resume', file);

  const response = await api.post('/resumes/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

export const getAllResumes = async () => {
  const response = await api.get('/resumes');
  return response.data;
};

export const getResume = async (id) => {
  const response = await api.get(`/resumes/${id}`);
  return response.data;
};

export const deleteResume = async (id) => {
  const response = await api.delete(`/resumes/${id}`);
  return response.data;
};

// Analysis APIs (Basic NLP)
export const analyzeResume = async (resumeId, jobDescription) => {
  const response = await api.post('/analysis', {
    resumeId,
    jobDescription,
  });
  return response.data;
};

// ML-Powered Analysis (Recommended)
export const analyzeResumeML = async (resumeId, jobDescription, role, company = null, jobId = null) => {
  const response = await api.post('/ml/analyze-ml', {
    resumeId,
    jobDescription,
    role,
    company,
    jobId
  });
  return response.data;
};

// Check ML service health
export const checkMLHealth = async () => {
  try {
    const response = await api.get('/ml/ml-health');
    return response.data;
  } catch (error) {
    return { status: 'offline' };
  }
};

export const getAllAnalyses = async () => {
  const response = await api.get('/analysis');
  return response.data;
};

export const getAnalysis = async (id) => {
  const response = await api.get(`/analysis/${id}`);
  return response.data;
};

export const getResumeAnalyses = async (resumeId) => {
  const response = await api.get(`/analysis/resume/${resumeId}`);
  return response.data;
};

// Job APIs
export const getAllJobs = async (page = 1, limit = 10, filters = {}) => {
  const params = new URLSearchParams({
    page,
    limit,
    ...(filters.category && { category: filters.category }),
    ...(filters.level && { level: filters.level }),
    ...(filters.search && { search: filters.search }),
    ...(filters.location && { location: filters.location }),
    ...(filters.jobType && { jobType: filters.jobType }),
  });

  const response = await api.get(`/jobs?${params.toString()}`);
  return response.data;
};

export const getJobById = async (id) => {
  const response = await api.get(`/jobs/${id}`);
  return response.data;
};

export const generateJobs = async (count = 10) => {
  const response = await api.post('/jobs/generate/batch', { count });
  return response.data;
};

export const generateSingleJob = async () => {
  const response = await api.post('/jobs/generate/single');
  return response.data;
};

export const createJob = async (jobData) => {
  const response = await api.post('/jobs', jobData);
  return response.data;
};

export const deleteJob = async (id) => {
  const response = await api.delete(`/jobs/${id}`);
  return response.data;
};

export const getJobStats = async () => {
  const response = await api.get('/jobs/stats');
  return response.data;
};

export const scrapeJobs = async (skills = [], save = true) => {
  const response = await api.post('/jobs/scrape', { skills, save });
  return response.data;
};

// Profile APIs
export const uploadProfilePicture = async (file) => {
  const formData = new FormData();
  formData.append('profilePicture', file);

  const response = await api.post('/auth/profile/picture', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

// Application APIs
export const applyForJob = async (jobId, resumeId, analysisId) => {
  const response = await api.post('/applications', {
    jobId,
    resumeId,
    analysisId
  });
  return response.data;
};

export const getMyApplications = async () => {
  const response = await api.get('/applications/my');
  return response.data;
};

export const getApplication = async (id) => {
  const response = await api.get(`/applications/my/${id}`);
  return response.data;
};

// HR-specific API functions
export const sendOfferLetter = async (applicationId) => {
  const response = await api.post(`/applications/${applicationId}/send-offer-letter`);
  return response.data;
};

export const getOfferLetter = async (applicationId) => {
  // Get offer letter as HTML text
  try {
    const response = await api.get(`/applications/${applicationId}/offer-letter`, {
      responseType: 'text' // Important: expect HTML text, not JSON
    });
    return response.data;
  } catch (error) {
    // If error response is text/html, we need to handle it differently
    if (error.response && error.response.data) {
      // If it's HTML error page, try to parse it
      if (typeof error.response.data === 'string' && error.response.data.includes('<!DOCTYPE')) {
        throw new Error('Received HTML error page instead of offer letter');
      }
      // If it's JSON error, use the error message
      if (error.response.data.error) {
        throw new Error(error.response.data.error);
      }
    }
    throw error;
  }
};

export const checkEligibility = async (analysisId) => {
  const response = await api.get(`/applications/eligibility/${analysisId}`);
  return response.data;
};

// Test APIs
export const getTest = async (testId) => {
  const response = await api.get(`/tests/${testId}`);
  return response.data;
};

export const startTest = async (testId) => {
  const response = await api.post(`/tests/${testId}/start`);
  return response.data;
};

export const submitAnswer = async (testId, questionIndex, selectedAnswer) => {
  const response = await api.post(`/tests/${testId}/answer`, {
    questionIndex,
    selectedAnswer
  });
  return response.data;
};

export const submitTest = async (testId) => {
  const response = await api.post(`/tests/${testId}/submit`);
  return response.data;
};

export const recordProctoringEvent = async (testId, type, details = '') => {
  const response = await api.post(`/tests/${testId}/proctoring`, {
    type,
    details
  });
  return response.data;
};

// Get proctoring data for a test (HR/Admin only)
export const getProctoringData = async (testId) => {
  const response = await api.get(`/tests/${testId}/proctoring`);
  return response.data;
};

// Get all tests with proctoring data (HR/Admin only)
export const getAllTestsWithProctoring = async () => {
  const response = await api.get('/tests/proctoring/all');
  return response.data;
};

// HR APIs
export const getCompanyJobs = async () => {
  const response = await api.get('/hr/jobs');
  return response.data;
};

export const getTrainedModels = async () => {
  const response = await api.get('/hr/models');
  return response.data;
};

export const trainModel = async (formData) => {
  const response = await api.post('/hr/train', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

// Interview APIs
export const scheduleInterview = async (applicationId, interviewData) => {
  const response = await api.post('/interviews', {
    applicationId,
    ...interviewData
  });
  return response.data;
};

export const getInterviews = async (params = {}) => {
  const queryParams = new URLSearchParams(params);
  const response = await api.get(`/interviews?${queryParams.toString()}`);
  return response.data;
};

export const getInterviewById = async (interviewId) => {
  const response = await api.get(`/interviews/${interviewId}`);
  return response.data;
};

export const startInterview = async (interviewId) => {
  const response = await api.post(`/interviews/${interviewId}/start`);
  return response.data;
};

export const endInterview = async (interviewId) => {
  const response = await api.post(`/interviews/${interviewId}/end`);
  return response.data;
};

export const submitInterviewFeedback = async (interviewId, feedback) => {
  const response = await api.post(`/interviews/${interviewId}/feedback`, feedback);
  return response.data;
};

export const cancelInterview = async (interviewId, reason) => {
  const response = await api.post(`/interviews/${interviewId}/cancel`, { reason });
  return response.data;
};

export const rescheduleInterview = async (interviewId, newSchedule) => {
  const response = await api.put(`/interviews/${interviewId}/reschedule`, newSchedule);
  return response.data;
};

export const getInterviewStats = async () => {
  const response = await api.get('/interviews/stats');
  return response.data;
};

export default api;
