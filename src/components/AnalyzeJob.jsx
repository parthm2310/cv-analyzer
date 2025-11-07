import { useState, useEffect } from 'react';
import { analyzeResumeML, getAllResumes, checkMLHealth } from '../services/api';
import { toast } from 'react-toastify';
import { stripHTML, createPasteHandler } from '../utils/htmlUtils';

const AnalyzeJob = ({ resumeId, initialJobDescription = '', initialRole = '', jobId = null, company = null, onAnalysisComplete }) => {
  const [jobDescription, setJobDescription] = useState(initialJobDescription || '');
  const [selectedResumeId, setSelectedResumeId] = useState(resumeId || '');
  const [role, setRole] = useState(initialRole || 'general');
  const [currentJobId, setCurrentJobId] = useState(jobId);
  const [currentCompany, setCurrentCompany] = useState(company);
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [mlStatus, setMlStatus] = useState('checking');

  useEffect(() => {
    fetchResumes();
    checkMLStatus();
  }, []);

  useEffect(() => {
    if (resumeId) {
      setSelectedResumeId(resumeId);
    }
  }, [resumeId]);

  useEffect(() => {
    if (initialJobDescription) {
      setJobDescription(stripHTML(initialJobDescription));
    }
  }, [initialJobDescription]);

  useEffect(() => {
    if (initialRole) {
      setRole(initialRole);
    }
  }, [initialRole]);

  useEffect(() => {
    setCurrentJobId(jobId);
  }, [jobId]);

  useEffect(() => {
    setCurrentCompany(company);
  }, [company]);

  const fetchResumes = async () => {
    try {
      const data = await getAllResumes();
      setResumes(data);
    } catch (error) {
      console.error('Error fetching resumes:', error);
    }
  };

  const checkMLStatus = async () => {
    const health = await checkMLHealth();
    setMlStatus(health.status === 'healthy' ? 'online' : 'offline');
  };

  const handleAnalyze = async () => {
    if (!selectedResumeId || !jobDescription.trim()) {
      toast.error('Please select a resume and enter a job description');
      return;
    }

    setLoading(true);
    try {
      const plainDescription = stripHTML(jobDescription);
      console.log('🔍 Analyzing with:', { company: currentCompany, role, jobId: currentJobId });
      const result = await analyzeResumeML(selectedResumeId, plainDescription, role, currentCompany, currentJobId);

      if (result.method === 'ml') {
        toast.success('🤖 ML-Powered Analysis completed!');
      } else {
        toast.success('Analysis completed (Basic NLP)');
        toast.info('💡 Start ML service for 85%+ accuracy');
      }

      if (onAnalysisComplete) {
        onAnalysisComplete(result);
      }
    } catch (error) {
      toast.error('Failed to analyze resume');
      console.error('Analysis error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-lg p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-2xl font-bold text-gray-800">Analyze Resume</h2>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">ML Service:</span>
          <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
            mlStatus === 'online'
              ? 'bg-green-100 text-green-700'
              : mlStatus === 'offline'
              ? 'bg-yellow-100 text-yellow-700'
              : 'bg-gray-100 text-gray-700'
          }`}>
            {mlStatus === 'online' ? '🤖 Online (85%+)' : mlStatus === 'offline' ? '⚠️ Offline (60%)' : '⏳ Checking...'}
          </span>
        </div>
      </div>

      <div className="mb-4">
        <label className="block text-gray-700 font-medium mb-2">
          Select Resume
        </label>
        <select
          value={selectedResumeId}
          onChange={(e) => setSelectedResumeId(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        >
          <option value="">Choose a resume...</option>
          {resumes.map((resume) => (
            <option key={resume._id} value={resume._id}>
              {resume.originalName} - {new Date(resume.uploadedAt).toLocaleDateString()}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-4">
        <label className="block text-gray-700 font-medium mb-2">
          Role (model name)
        </label>
        <input
          type="text"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          placeholder="e.g., frontend, backend, data-scientist"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
      </div>

      <div className="mb-4">
        <label className="block text-gray-700 font-medium mb-2">
          Job Description
        </label>
        <textarea
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          onPaste={createPasteHandler(setJobDescription, jobDescription)}
          placeholder="Paste the job description here..."
          rows={10}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
        />
      </div>

      <button
        onClick={handleAnalyze}
        disabled={!selectedResumeId || !jobDescription.trim() || loading}
        className="w-full bg-green-600 text-white py-2 px-4 rounded-lg hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
      >
        {loading ? 'Analyzing...' : 'Analyze Match'}
      </button>
    </div>
  );
};

export default AnalyzeJob;
