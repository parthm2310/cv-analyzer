import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import UploadResume from './UploadResume';
import BrowseJobs from './BrowseJobs';
import AnalyzeJob from './AnalyzeJob';
import Results from './Results';
import MyApplications from './MyApplications';

const Dashboard = () => {
  const { user, isAdmin, isHR } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    // Redirect admins and HR to their respective dashboards - they should not access user features
    if (user) {
      if (isAdmin()) {
        navigate('/admin', { replace: true });
      } else if (isHR()) {
        navigate('/hr', { replace: true });
      }
    }
  }, [user, isAdmin, isHR, navigate]);

  const [uploadedResumeId, setUploadedResumeId] = useState(null);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [activeTab, setActiveTab] = useState('upload');
  const [selectedJobDescription, setSelectedJobDescription] = useState('');
  const [selectedJobRole, setSelectedJobRole] = useState('');
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [selectedJobCompany, setSelectedJobCompany] = useState(null);

  const handleUploadSuccess = (result) => {
    setUploadedResumeId(result.resumeId);
    setActiveTab('analyze');
  };

  const handleAnalysisComplete = (result) => {
    setAnalysisResult(result);
    setActiveTab('results');
  };

  const handleJobSelect = (payload) => {
    const desc = typeof payload === 'string' ? payload : payload?.description;
    const role = typeof payload === 'object' ? (payload.role || '') : '';
    const jobId = typeof payload === 'object' ? (payload.jobId || null) : null;
    const company = typeof payload === 'object' ? (payload.company || null) : null;
    setSelectedJobDescription(desc || '');
    setSelectedJobRole(role || '');
    setSelectedJobId(jobId);
    setSelectedJobCompany(company);
    setActiveTab('analyze');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Tabs */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="flex space-x-4 border-b border-gray-200 overflow-x-auto">
          <button
            onClick={() => setActiveTab('upload')}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'upload'
                ? 'border-b-2 border-blue-600 text-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Upload Resume
          </button>
          <button
            onClick={() => setActiveTab('jobs')}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'jobs'
                ? 'border-b-2 border-blue-600 text-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Browse Jobs
          </button>
          <button
            onClick={() => setActiveTab('analyze')}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'analyze'
                ? 'border-b-2 border-blue-600 text-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Analyze Job Match
          </button>
          <button
            onClick={() => setActiveTab('results')}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'results'
                ? 'border-b-2 border-blue-600 text-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Results
          </button>
          <button
            onClick={() => setActiveTab('applications')}
            className={`px-4 py-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'applications'
                ? 'border-b-2 border-blue-600 text-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Applications
          </button>
        </div>
      </div>

      {/* Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className={`grid grid-cols-1 ${activeTab !== 'jobs' && activeTab !== 'applications' && activeTab !== 'results' ? 'lg:grid-cols-2' : ''} gap-8`}>
          {/* Left Column */}
          <div className={activeTab === 'jobs' || activeTab === 'applications' ? 'w-full' : ''}>
            {activeTab === 'upload' && (
              <UploadResume onUploadSuccess={handleUploadSuccess} />
            )}
            {activeTab === 'jobs' && (
              <BrowseJobs onJobSelect={handleJobSelect} />
            )}
            {activeTab === 'analyze' && (
              <AnalyzeJob
                resumeId={uploadedResumeId}
                initialJobDescription={selectedJobDescription}
                initialRole={selectedJobRole}
                jobId={selectedJobId}
                company={selectedJobCompany}
                onAnalysisComplete={handleAnalysisComplete}
              />
            )}
            {activeTab === 'results' && (
              <Results analysis={analysisResult} jobId={selectedJobId} />
            )}
            {activeTab === 'applications' && (
              <MyApplications />
            )}
          </div>

          {/* Right Column - Info/Tips */}
          {activeTab !== 'jobs' && activeTab !== 'applications' && activeTab !== 'results' && (
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-xl font-bold mb-4 text-gray-800">How It Works</h3>

              <div className="space-y-4">
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center h-8 w-8 rounded-full bg-blue-100 text-blue-600 font-bold">
                      1
                    </div>
                  </div>
                  <div className="ml-4">
                    <h4 className="text-lg font-semibold text-gray-700">Upload Your Resume</h4>
                    <p className="text-gray-600">
                      Upload your resume in PDF or DOCX format. Our AI will extract and analyze all relevant information.
                    </p>
                  </div>
                </div>

                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center h-8 w-8 rounded-full bg-green-100 text-green-600 font-bold">
                      2
                    </div>
                  </div>
                  <div className="ml-4">
                    <h4 className="text-lg font-semibold text-gray-700">Paste Job Description</h4>
                    <p className="text-gray-600">
                      Copy and paste the job description you're interested in. Be sure to include all requirements and qualifications.
                    </p>
                  </div>
                </div>

                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center h-8 w-8 rounded-full bg-purple-100 text-purple-600 font-bold">
                      3
                    </div>
                  </div>
                  <div className="ml-4">
                    <h4 className="text-lg font-semibold text-gray-700">Get Instant Analysis</h4>
                    <p className="text-gray-600">
                      Receive a detailed match score, keyword analysis, skills comparison, and personalized recommendations.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 p-4 bg-yellow-50 border-l-4 border-yellow-400 rounded">
                <h4 className="text-sm font-semibold text-yellow-800 mb-2">Pro Tips</h4>
                <ul className="text-sm text-yellow-700 space-y-1">
                  <li>• Ensure your resume is up-to-date and well-formatted</li>
                  <li>• Include the complete job description for best results</li>
                  <li>• Use our recommendations to tailor your resume</li>
                  <li>• A match score above 75% is excellent!</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;

