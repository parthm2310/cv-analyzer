import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { getAllJobs, scrapeJobs, sendOfferLetter, scheduleInterview, getInterviews, getInterviewById } from '../services/api';
import { toast } from 'react-toastify';
import { useAuth } from '../contexts/AuthContext';
import ScheduleInterview from './ScheduleInterview';
import InterviewFeedback from './InterviewFeedback';
import { stripHTML, createPasteHandler } from '../utils/htmlUtils';

const HRDashboard = () => {
  const navigate = useNavigate();
  const { user, loadUser } = useAuth();
  const [applications, setApplications] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [companyJobs, setCompanyJobs] = useState([]);
  const [jobsByRole, setJobsByRole] = useState({});
  const [trainedModels, setTrainedModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generatingJobs, setGeneratingJobs] = useState(false);
  const [activeTab, setActiveTab] = useState('applications'); // Start with applications tab
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const searchTimeoutRef = useRef(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [selectedInterview, setSelectedInterview] = useState(null);
  
  // Training state
  const [trainingRole, setTrainingRole] = useState('');
  const [trainingJobDescription, setTrainingJobDescription] = useState('');
  const [trainingFiles, setTrainingFiles] = useState([]);
  const [trainingLabels, setTrainingLabels] = useState([]);
  const [training, setTraining] = useState(false);

  // Debounce search term - wait 500ms after user stops typing
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    searchTimeoutRef.current = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 500);

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [searchTerm]);

  // Load data on initial mount
  useEffect(() => {
    loadData();
  }, []);

  // Load jobs when debounced search term changes or user company changes (only if on jobs tab)
  useEffect(() => {
    if (activeTab === 'jobs') {
      loadJobs(false); // Don't show full loading spinner for search
    }
  }, [debouncedSearchTerm, activeTab, user?.company]);

  const loadData = async () => {
    setLoading(true);
    try {
      // Load applications
      const appsResponse = await api.get('/applications/all');
      setApplications(appsResponse.data.applications || []);

      // Load interviews
      try {
        const interviewsResponse = await getInterviews({ upcoming: 'true' });
        setInterviews(interviewsResponse.interviews || []);
      } catch (interviewsError) {
        console.warn('Could not load interviews:', interviewsError);
        setInterviews([]);
      }

      // Load jobs - filter by company if HR has one assigned
      // Use current debouncedSearchTerm (which will be empty on initial load)
      try {
        const filters = debouncedSearchTerm ? { search: debouncedSearchTerm } : {};
        const result = await getAllJobs(1, 100, filters);
        const scrapedJobs = (result.data || []).filter(job => !job.isAiGenerated);
        
        // Filter jobs by company if HR has a company assigned
        if (user?.company) {
          const filteredJobs = scrapedJobs.filter(job => 
            job.company && job.company.toLowerCase() === user.company.toLowerCase()
          );
          setCompanyJobs(filteredJobs);
        } else {
          // If no company assigned, show no jobs
          setCompanyJobs([]);
        }
      } catch (jobsError) {
        console.warn('Could not load jobs:', jobsError);
        setCompanyJobs([]);
      }

      // Load trained models
      try {
        const modelsResponse = await api.get('/hr/models');
        setTrainedModels(modelsResponse.data.models || []);
      } catch (modelsError) {
        console.warn('Could not load trained models:', modelsError);
      }
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error(error.response?.data?.error || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const loadJobs = async (showLoading = false) => {
    if (showLoading) {
      setLoading(true);
    }
    try {
      const filters = debouncedSearchTerm ? { search: debouncedSearchTerm } : {};
      const result = await getAllJobs(1, 100, filters);
      // Filter out AI-generated jobs, only show scraped jobs
      const scrapedJobs = (result.data || []).filter(job => !job.isAiGenerated);
      
      // Filter jobs by company if HR has a company assigned
      if (user?.company) {
        const filteredJobs = scrapedJobs.filter(job => 
          job.company && job.company.toLowerCase() === user.company.toLowerCase()
        );
        setCompanyJobs(filteredJobs);
      } else {
        // If no company assigned, show no jobs
        setCompanyJobs([]);
      }
    } catch (jobsError) {
      console.warn('Could not load jobs:', jobsError);
      setCompanyJobs([]);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const handleScrapeJobs = async () => {
    setGeneratingJobs(true);
    try {
      const skills = searchTerm
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const result = await scrapeJobs(skills.length > 0 ? skills : ['software engineer', 'developer'], true);
      const added = result?.count ?? (result?.data?.length || 0);
      const newCount = result?.newCount ?? 0;
      const updatedCount = result?.updatedCount ?? 0;
      
      if (result?.message) {
        if (added > 0) {
          toast.success(result.message);
        } else {
          toast.info(result.message);
        }
      }
      
      if (added > 0) {
        loadJobs(true); // Reload jobs after scraping
      } else if (newCount === 0 && updatedCount === 0) {
        toast.warning('No new jobs were scraped. Try different search terms.');
      }
    } catch (error) {
      console.error('Error scraping jobs:', error);
      const errorMessage = error.response?.data?.error || error.message || 'Failed to scrape jobs. Check backend Python setup.';
      toast.error(errorMessage);
    } finally {
      setGeneratingJobs(false);
    }
  };

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files);
    if (files.length < 5) {
      toast.error('Please upload at least 5 resume files for training');
      return;
    }
    setTrainingFiles(files);
    // Initialize labels array with empty values
    setTrainingLabels(new Array(files.length).fill(''));
  };

  const handleLabelChange = (index, value) => {
    const newLabels = [...trainingLabels];
    newLabels[index] = value;
    setTrainingLabels(newLabels);
  };

  const handleTrainModel = async () => {
    if (!trainingRole.trim()) {
      toast.error('Please enter a job role');
      return;
    }

    if (trainingFiles.length < 5) {
      toast.error('Please upload at least 5 resume files');
      return;
    }

    if (trainingLabels.some(label => !label || label === '')) {
      toast.error('Please provide match scores (0-100) for all resume files');
      return;
    }

    // Find the company from the selected job role
    const selectedJob = companyJobs.find(job => (job.role || job.title) === trainingRole);
    const jobCompany = selectedJob?.company || null;

    if (!jobCompany) {
      toast.error('Could not determine company. Please select a job from the "Company Jobs" tab first.');
      return;
    }

    setTraining(true);
    try {
      const formData = new FormData();
      formData.append('jobRole', trainingRole);
      formData.append('jobDescription', trainingJobDescription);
      formData.append('company', jobCompany);
      formData.append('labels', JSON.stringify(trainingLabels.map(label => parseFloat(label) || 0)));
      
      trainingFiles.forEach((file) => {
        formData.append('resumes', file);
      });

      const result = await api.post('/hr/train', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      toast.success(`Model training started successfully! Company "${jobCompany}" has been assigned to you.`);
      
      // Reset form
      setTrainingRole('');
      setTrainingJobDescription('');
      setTrainingFiles([]);
      setTrainingLabels([]);
      
      // Reload models and refresh user data to get updated company
      await loadData();
      await loadUser(); // Refresh user data to get newly assigned company
    } catch (error) {
      console.error('Training error:', error);
      toast.error(error.response?.data?.error || 'Failed to train model');
    } finally {
      setTraining(false);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      pending: 'bg-yellow-100 text-yellow-800',
      test_scheduled: 'bg-blue-100 text-blue-800',
      test_completed: 'bg-green-100 text-green-800',
      test_failed: 'bg-red-100 text-red-800',
      rejected: 'bg-red-100 text-red-800',
      accepted: 'bg-green-100 text-green-800',
      training: 'bg-blue-100 text-blue-800',
      completed: 'bg-green-100 text-green-800',
      failed: 'bg-red-100 text-red-800'
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="bg-white rounded-lg shadow-lg p-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-6">HR Dashboard</h2>

        {/* Tabs */}
        <div className="flex space-x-4 border-b border-gray-200 mb-6 overflow-x-auto">
          <button
            onClick={() => setActiveTab('jobs')}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'jobs'
                ? 'border-b-2 border-blue-600 text-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Company Jobs ({companyJobs.length})
          </button>
          <button
            onClick={() => setActiveTab('train')}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'train'
                ? 'border-b-2 border-blue-600 text-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Train Models
          </button>
          <button
            onClick={() => setActiveTab('models')}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'models'
                ? 'border-b-2 border-blue-600 text-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Trained Models ({trainedModels.length})
          </button>
          <button
            onClick={() => setActiveTab('applications')}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'applications'
                ? 'border-b-2 border-blue-600 text-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Applications ({applications.length})
          </button>
          <button
            onClick={() => setActiveTab('statistics')}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'statistics'
                ? 'border-b-2 border-blue-600 text-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Statistics
          </button>
        </div>

        {/* Company Jobs Tab */}
        {activeTab === 'jobs' && (
          <div>
            <div className="mb-4">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-xl font-semibold text-gray-800">Scraped Jobs</h3>
                <button
                  onClick={handleScrapeJobs}
                  disabled={generatingJobs || !user?.company}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-sm font-medium"
                  title={!user?.company ? 'Company must be assigned to scrape jobs' : ''}
                >
                  {generatingJobs ? 'Scraping...' : '🔎 Scrape Jobs'}
                </button>
              </div>
              
              {/* Search Bar */}
              <div className="mb-3">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={user?.company ? "Search jobs by keywords, skills, or company name..." : "Company must be assigned to search jobs"}
                  disabled={!user?.company}
                  className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                />
              </div>

              {user?.company ? (
                <div className="bg-green-50 border-l-4 border-green-400 p-3 mb-3">
                  <p className="text-sm text-green-700">
                    <span className="font-semibold">Your Company:</span> {user.company}
                  </p>
                  <p className="text-xs text-green-600 mt-1">You can only see and train models for roles at {user.company}</p>
                </div>
              ) : (
                <div className="bg-yellow-50 border-l-4 border-yellow-400 p-3 mb-3">
                  <p className="text-sm text-yellow-700">
                    <span className="font-semibold">No Company Assigned:</span> Please contact an administrator to assign a company name, or enter your company name during registration. You will not be able to see job postings until a company is assigned.
                  </p>
                </div>
              )}
              {user?.company && (
                <p className="text-gray-600">Click on a job to train a model for that role.</p>
              )}
            </div>
            
            {!user?.company ? (
              <div className="text-center py-8 text-gray-500">
                <p className="mb-2 text-lg font-semibold text-yellow-700">No Company Assigned</p>
                <p className="text-sm">Please contact an administrator to assign a company name to your account, or enter your company name during registration.</p>
                <p className="text-xs mt-2 text-gray-400">You will not be able to see job postings until a company is assigned.</p>
              </div>
            ) : companyJobs.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p className="mb-2">No jobs found for {user.company}.</p>
                <p className="text-sm">Click "🔎 Scrape Jobs" to scrape jobs from the web.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {companyJobs.map((job) => {
                  const jobRole = job.role || job.title;
                  
                  return (
                    <div 
                      key={job._id} 
                      className="border border-gray-200 rounded-lg p-3 transition-colors hover:bg-gray-50 cursor-pointer"
                      onClick={() => {
                        setTrainingRole(jobRole);
                        // Strip HTML from job description when selecting
                        const jobDesc = job.normalizedDescription || job.description || '';
                        setTrainingJobDescription(stripHTML(jobDesc));
                        setActiveTab('train');
                        toast.info(`Selected: ${jobRole}. Ready to train model.`);
                      }}
                    >
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-6">
                          <div>
                            <span className="text-xs font-semibold text-gray-500 uppercase">Job Role:</span>
                            <span className="ml-2 text-base font-medium text-blue-600">{jobRole}</span>
                          </div>
                          <div>
                            <span className="text-xs font-semibold text-gray-500 uppercase">Company:</span>
                            <span className="ml-2 text-base font-medium text-green-600">
                              {job.company}
                            </span>
                          </div>
                        </div>
                        <div>
                          <span className="px-3 py-1 text-xs rounded-full bg-blue-100 text-blue-800 font-medium">
                            Click to Train
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Train Models Tab */}
        {activeTab === 'train' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-semibold text-gray-800 mb-2">Train Custom Model</h3>
              <p className="text-gray-600 mb-4">
                Upload resume samples with match scores to train a company-specific model for a job role.
                This model will be used for CV analysis when users apply to this role at your company.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Job Role *
                </label>
                <input
                  type="text"
                  value={trainingRole}
                  onChange={(e) => setTrainingRole(e.target.value)}
                  placeholder="e.g., Software Engineer, Data Analyst"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Job Description (Optional)
                </label>
                <textarea
                  value={trainingJobDescription}
                  onChange={(e) => setTrainingJobDescription(e.target.value)}
                  onPaste={createPasteHandler(setTrainingJobDescription, trainingJobDescription)}
                  placeholder="Paste the job description for this role..."
                  rows="4"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Upload Resume Files (Minimum 5) *
                </label>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.docx"
                  onChange={handleFileUpload}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Upload PDF or DOCX files. Each file should be a resume sample.
                </p>
              </div>

              {trainingFiles.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Match Scores (0-100) for each resume *
                  </label>
                  <div className="space-y-2 max-h-60 overflow-y-auto border border-gray-200 rounded-md p-3">
                    {trainingFiles.map((file, index) => (
                      <div key={index} className="flex items-center gap-3">
                        <span className="text-sm text-gray-600 flex-1 truncate">
                          {file.name}
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={trainingLabels[index] || ''}
                          onChange={(e) => handleLabelChange(index, e.target.value)}
                          placeholder="Score (0-100)"
                          className="w-24 px-2 py-1 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Provide match scores (0-100) indicating how well each resume matches the job role.
                  </p>
                  {trainingRole && companyJobs.find(job => (job.role || job.title) === trainingRole) && (
                    <div className="mt-2 p-2 bg-blue-50 rounded-md">
                      <p className="text-xs text-blue-700">
                        <span className="font-semibold">Company:</span> {companyJobs.find(job => (job.role || job.title) === trainingRole)?.company}
                        {!user?.company && ' (Will be assigned to you when training completes)'}
                        {user?.company && user.company.toLowerCase() === companyJobs.find(job => (job.role || job.title) === trainingRole)?.company.toLowerCase() && ' ✓ (Your assigned company)'}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <button
                onClick={handleTrainModel}
                disabled={training || !trainingRole || trainingFiles.length < 5}
                className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {training ? 'Training Model...' : 'Train Model'}
              </button>
            </div>
          </div>
        )}

        {/* Trained Models Tab */}
        {activeTab === 'models' && (
          <div>
            <div className="mb-4">
              <h3 className="text-xl font-semibold text-gray-800 mb-2">Trained Models</h3>
              <p className="text-gray-600">Models trained for specific job roles in your company</p>
            </div>

            {trainedModels.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                No trained models yet. Train a model to get started.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Job Role</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Samples</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Accuracy</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Trained At</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Usage</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {trainedModels.map((model) => (
                      <tr key={model._id}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {model.jobRole}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(model.status)}`}>
                            {model.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {model.trainingSamples}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {model.accuracy > 0 ? `${model.accuracy}%` : 'N/A'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {formatDate(model.trainedAt)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {model.usageCount || 0} times
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Applications Tab */}
        {activeTab === 'applications' && (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Applicant
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Job
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Match Score
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Test Score
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Applied At
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {applications.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-6 py-4 text-center text-gray-500">
                      No applications found
                    </td>
                  </tr>
                ) : (
                  applications.map((application) => (
                    <tr key={application._id}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          {application.userId?.name || 'N/A'}
                        </div>
                        <div className="text-sm text-gray-500">
                          {application.userId?.email || 'N/A'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          {application.jobId?.title || 'Job Title N/A'}
                        </div>
                        <div className="text-sm text-gray-500">
                          {application.jobId?.company || 'Company N/A'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          {application.matchScore || 0}%
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          {application.testId?.score !== undefined
                            ? `${application.testId.score}%`
                            : 'N/A'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <span
                            className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(
                              application.status
                            )}`}
                          >
                            {application.status || 'pending'}
                          </span>
                          {application.offerLetter?.sentAt && (
                            <span className="px-2 text-xs text-green-700 bg-green-100 rounded-full inline-block">
                              Offer sent
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {formatDate(application.appliedAt)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex flex-col gap-2">
                          <select
                            className="px-2 py-1 border border-gray-300 rounded-md text-sm"
                            value={application.status}
                            onChange={async (e) => {
                              try {
                                await api.put(`/applications/${application._id}/status`, {
                                  status: e.target.value
                                });
                                toast.success('Application status updated');
                                loadData();
                              } catch (error) {
                                toast.error(error.response?.data?.error || 'Failed to update status');
                              }
                            }}
                          >
                            <option value="pending">Pending</option>
                            <option value="test_scheduled">Test Scheduled</option>
                            <option value="test_completed">Test Completed</option>
                            <option value="reviewed">Reviewed</option>
                            <option value="interview_scheduled">Interview Scheduled</option>
                            <option value="interview_in_progress">Interview In Progress</option>
                            <option value="interview_completed">Interview Completed</option>
                            <option value="accepted">Accepted</option>
                            <option value="rejected">Rejected</option>
                          </select>
                          {['reviewed', 'test_completed'].includes(application.status) && !application.interviewId && (
                            <button
                              onClick={() => {
                                setSelectedApplication(application);
                                setShowScheduleModal(true);
                              }}
                              className="px-3 py-1 bg-purple-600 text-white text-xs rounded-md hover:bg-purple-700 transition-colors flex items-center gap-1"
                            >
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                              Schedule Interview
                            </button>
                          )}
                          {application.interviewId && (
                            <button
                              onClick={async () => {
                                try {
                                  const interview = await getInterviewById(
                                    application.interviewId._id || application.interviewId
                                  );
                                  if (interview.interview.status === 'completed' && !interview.interview.feedback?.submittedAt) {
                                    setSelectedInterview(interview.interview);
                                    setShowFeedbackModal(true);
                                  } else if (['scheduled', 'in_progress'].includes(interview.interview.status)) {
                                    navigate(`/interview/${interview.interview._id}`);
                                  } else {
                                    toast.info('Interview feedback already submitted');
                                  }
                                } catch (error) {
                                  toast.error('Failed to load interview');
                                }
                              }}
                              className="px-3 py-1 bg-blue-600 text-white text-xs rounded-md hover:bg-blue-700 transition-colors flex items-center gap-1"
                            >
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                              </svg>
                              {(() => {
                                const interviewStatus = application.interviewId?.status;
                                if (!interviewStatus) return 'View Interview';
                                return interviewStatus === 'completed' ? 'View Feedback' : 'Join Interview';
                              })()}
                            </button>
                          )}
                          {application.status === 'accepted' && (
                            <button
                              onClick={async () => {
                                try {
                                  await sendOfferLetter(application._id);
                                  toast.success('Offer letter sent successfully');
                                  loadData();
                                } catch (error) {
                                  toast.error(error.response?.data?.error || 'Failed to send offer letter');
                                }
                              }}
                              className={`px-3 py-1 text-white text-xs rounded-md transition-colors flex items-center gap-1 ${
                                application.offerLetter?.sentAt
                                  ? 'bg-blue-600 hover:bg-blue-700'
                                  : 'bg-green-600 hover:bg-green-700'
                              }`}
                              title={application.offerLetter?.sentAt ? 'Resend offer letter' : 'Send offer letter'}
                            >
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                              {application.offerLetter?.sentAt ? 'Resend' : 'Send'} Offer Letter
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Statistics Tab */}
        {activeTab === 'statistics' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-blue-50 rounded-lg p-6">
              <h3 className="text-lg font-semibold text-blue-900 mb-2">Total Applications</h3>
              <p className="text-3xl font-bold text-blue-600">{applications.length}</p>
            </div>
            <div className="bg-green-50 rounded-lg p-6">
              <h3 className="text-lg font-semibold text-green-900 mb-2">Trained Models</h3>
              <p className="text-3xl font-bold text-green-600">{trainedModels.length}</p>
            </div>
            <div className="bg-purple-50 rounded-lg p-6">
              <h3 className="text-lg font-semibold text-purple-900 mb-2">Average Match Score</h3>
              <p className="text-3xl font-bold text-purple-600">
                {applications.length > 0
                  ? Math.round(
                      applications.reduce((sum, app) => sum + (app.matchScore || 0), 0) /
                        applications.length
                    )
                  : 0}
                %
              </p>
            </div>
          </div>
        )}

        {/* Interview Scheduling Modal */}
        {showScheduleModal && selectedApplication && (
          <ScheduleInterview
            application={selectedApplication}
            onClose={() => {
              setShowScheduleModal(false);
              setSelectedApplication(null);
            }}
            onSuccess={() => {
              setShowScheduleModal(false);
              setSelectedApplication(null);
              loadData();
            }}
          />
        )}

        {/* Interview Feedback Modal */}
        {showFeedbackModal && selectedInterview && (
          <InterviewFeedback
            interview={selectedInterview}
            onClose={() => {
              setShowFeedbackModal(false);
              setSelectedInterview(null);
            }}
            onSuccess={() => {
              setShowFeedbackModal(false);
              setSelectedInterview(null);
              loadData();
            }}
          />
        )}
      </div>
    </div>
  );
};

export default HRDashboard;
