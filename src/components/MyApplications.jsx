import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMyApplications, getApplication, getAnalysis, getOfferLetter, getInterviewById } from '../services/api';
import { toast } from 'react-toastify';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';

const MyApplications = () => {
  const navigate = useNavigate();
  const [applications, setApplications] = useState([]);
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [analysisData, setAnalysisData] = useState(null);
  const [interviewData, setInterviewData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [activeSection, setActiveSection] = useState('jobDescription'); // jobDescription, analysisResults, hiringFlow, offerLetter

  const loadApplications = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) {
        setLoading(true);
      }
      const response = await getMyApplications();
      setApplications(response.applications || []);
      
      // If we have a selected application open, refresh its data too
      setSelectedApplication(prevSelected => {
        if (prevSelected) {
          const updatedApp = response.applications.find(app => app._id === prevSelected._id);
          return updatedApp || prevSelected;
        }
        return prevSelected;
      });
    } catch (error) {
      console.error('Error loading applications:', error);
      if (showLoading) {
        toast.error('Failed to load applications');
      }
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadApplications();
    
    // Set up polling to refresh applications every 10 seconds
    const intervalId = setInterval(() => {
      loadApplications(false); // Don't show loading spinner for background refresh
    }, 10000); // Refresh every 10 seconds
    
    // Refresh when page becomes visible (user switches back to tab/window)
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        loadApplications(false);
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadApplications]);

  const handleSelectApplication = async (applicationId) => {
    try {
      setLoadingAnalysis(true);
      // Always fetch fresh data when opening an application
      const response = await getApplication(applicationId);
      setSelectedApplication(response.application);
      
      // Also update the application in the list to ensure consistency
      setApplications(prevApps => 
        prevApps.map(app => 
          app._id === applicationId ? response.application : app
        )
      );
      
      setActiveSection('jobDescription');
      setShowModal(true);
      
      // Load analysis data if analysisId exists
      if (response.application.analysisId) {
        try {
          const analysisResponse = await getAnalysis(response.application.analysisId._id || response.application.analysisId);
          setAnalysisData(analysisResponse);
        } catch (analysisError) {
          console.error('Error loading analysis:', analysisError);
          // Don't show error toast, just continue without analysis data
        }
      }

      // Load interview data if interviewId exists
      if (response.application.interviewId) {
        try {
          const interviewResponse = await getInterviewById(
            response.application.interviewId._id || response.application.interviewId
          );
          setInterviewData(interviewResponse.interview);
        } catch (interviewError) {
          console.error('Error loading interview:', interviewError);
          // Don't show error toast, just continue without interview data
        }
      } else {
        setInterviewData(null);
      }
    } catch (error) {
      console.error('Error loading application:', error);
      toast.error('Failed to load application details');
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setSelectedApplication(null);
    setAnalysisData(null);
    setActiveSection('jobDescription');
    // Refresh applications list when modal closes to get latest status
    loadApplications(false);
  };

  const getStatusColor = (status) => {
    const colors = {
      pending: 'bg-yellow-100 text-yellow-800',
      test_scheduled: 'bg-blue-100 text-blue-800',
      test_in_progress: 'bg-purple-100 text-purple-800',
      test_completed: 'bg-green-100 text-green-800',
      test_failed: 'bg-red-100 text-red-800',
      reviewed: 'bg-indigo-100 text-indigo-800',
      accepted: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800'
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const getStatusLabel = (status) => {
    const labels = {
      pending: 'Pending Review',
      test_scheduled: 'Test Scheduled',
      test_in_progress: 'Test In Progress',
      test_completed: 'Test Completed',
      test_failed: 'Test Failed',
      reviewed: 'Under Review',
      accepted: 'Accepted',
      rejected: 'Rejected'
    };
    return labels[status] || status;
  };

  const getHiringFlowSteps = () => {
    if (!selectedApplication) return [];
    
    const status = selectedApplication.status;
    const hasTest = selectedApplication.testId !== null && selectedApplication.testId !== undefined;
    const testCompleted = hasTest && (selectedApplication.testId?.status === 'completed' || selectedApplication.testStatus === 'completed');
    const testScore = selectedApplication.testId?.score;
    const hasInterview = interviewData !== null && interviewData !== undefined;
    const interviewCompleted = hasInterview && (interviewData.status === 'completed');
    const interviewScheduled = hasInterview && (interviewData.status === 'scheduled' || interviewData.status === 'in_progress');
    
    // Determine step statuses based on application status
    const steps = [
      { 
        id: 'applied', 
        label: 'Application Submitted', 
        status: 'completed', // Always completed once application exists
        date: selectedApplication.appliedAt 
      },
      { 
        id: 'test', 
        label: 'Test Completed', 
        status: testCompleted ? 'completed' : (hasTest && (status === 'test_scheduled' || status === 'test_in_progress') ? 'in_progress' : 'pending'),
        score: testScore,
        testStatus: selectedApplication.testId?.status || selectedApplication.testStatus
      },
      { 
        id: 'review', 
        label: 'Under Review', 
        status: ['reviewed', 'interview_scheduled', 'interview_in_progress', 'interview_completed', 'accepted', 'rejected'].includes(status) 
          ? 'completed' 
          : (testCompleted ? 'in_progress' : 'pending')
      },
      { 
        id: 'interview', 
        label: 'Interview', 
        status: interviewCompleted 
          ? 'completed' 
          : (interviewScheduled || ['interview_scheduled', 'interview_in_progress'].includes(status) 
            ? 'in_progress' 
            : (testCompleted && ['reviewed', 'interview_scheduled'].includes(status) ? 'pending' : 'pending')),
        date: interviewData?.scheduledAt,
        interviewType: interviewData?.interviewType,
        meetingId: interviewData?.meetingId,
        interviewStatus: interviewData?.status
      },
      { 
        id: 'decision', 
        label: 'Decision', 
        status: ['accepted', 'rejected'].includes(status) ? 'completed' : 'pending',
        result: status === 'accepted' ? 'accepted' : status === 'rejected' ? 'rejected' : null
      }
    ];

    return steps;
  };

  const handleJoinInterview = () => {
    if (interviewData && interviewData._id) {
      navigate(`/interview/${interviewData._id}`);
    } else {
      toast.error('Interview link not available');
    }
  };

  const formatDate = (date) => {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const handleDownloadOfferLetter = async () => {
    if (!selectedApplication || selectedApplication.status !== 'accepted') {
      toast.error('Offer letter is only available for accepted applications');
      return;
    }

    if (!selectedApplication.offerLetter?.sentAt) {
      toast.error('Offer letter has not been sent by HR yet');
      return;
    }

    try {
      // Get offer letter using API service
      const htmlContent = await getOfferLetter(selectedApplication._id);
      
      // Create a new window with the HTML content for printing/downloading
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        toast.error('Please allow pop-ups to download the offer letter');
        return;
      }
      
      printWindow.document.write(htmlContent);
      printWindow.document.close();
      
      // Wait for content to load, then trigger print dialog (which allows saving as PDF)
      setTimeout(() => {
        printWindow.print();
        toast.success('Offer letter opened for printing/download');
      }, 250);
    } catch (error) {
      console.error('Error downloading offer letter:', error);
      const errorMessage = error.response?.data?.error || error.message || 'Failed to download offer letter';
      toast.error(errorMessage);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-lg p-6">
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-2xl shadow-xl p-6 border border-gray-100">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 tracking-tight">My Applications</h2>
              <p className="text-sm text-gray-500 mt-1">View and manage all your job applications</p>
            </div>
            {applications.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 ring-1 ring-blue-200">
                  {applications.length} {applications.length === 1 ? 'Application' : 'Applications'}
                </span>
              </div>
            )}
          </div>
          
          {applications.length === 0 ? (
            <div className="text-center py-16">
              <div className="w-20 h-20 bg-gradient-to-br from-blue-100 to-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-10 h-10 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No Applications Yet</h3>
              <p className="text-gray-500 mb-4">You haven't applied for any jobs yet.</p>
              <p className="text-gray-400 text-sm">Browse jobs and apply to get started!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {applications.map((app) => (
                <div
                  key={app._id}
                  onClick={() => handleSelectApplication(app._id)}
                  className="group border border-gray-200 rounded-xl p-5 cursor-pointer transition-all hover:shadow-lg hover:border-blue-300 bg-gradient-to-br from-white to-gray-50"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-start gap-3">
                        <div className="flex-1">
                          <h3 className="text-lg font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">
                            {app.jobId?.title || 'Job Title'}
                          </h3>
                          <p className="text-gray-600 mt-1 flex items-center gap-2">
                            <span>{app.jobId?.company || 'Company'}</span>
                            <span className="text-gray-400">•</span>
                            <span>{app.jobId?.location || 'Location'}</span>
                          </p>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold ring-1 ${getStatusColor(app.status)}`}>
                          {getStatusLabel(app.status)}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 mt-3 text-sm">
                        <div className="flex items-center gap-1.5 text-gray-600">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          <span>{formatDate(app.appliedAt)}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-gray-600">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                          </svg>
                          <span className="font-medium">Match: {app.matchScore}%</span>
                        </div>
                        {app.testId?.score !== null && app.testId?.score !== undefined && (
                          <div className="flex items-center gap-1.5 text-gray-600">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span className="font-medium">Test: {app.testId.score}%</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal for Application Details */}
      {showModal && selectedApplication && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-gray-500 bg-opacity-20 transition-opacity backdrop-blur-sm"
            onClick={handleCloseModal}
          ></div>
          
          {/* Modal */}
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden border border-gray-200">
              {/* Modal Header */}
              <div className="sticky top-0 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200 px-6 py-5 flex items-center justify-between z-10">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Application Details</h2>
                  <p className="text-sm text-gray-600 mt-1">
                    {selectedApplication.jobId?.title || 'Job Title'} • {selectedApplication.jobId?.company || 'Company'}
                  </p>
                </div>
                <button
                  onClick={handleCloseModal}
                  className="text-gray-400 hover:text-gray-600 hover:bg-white rounded-full p-2 transition-colors"
                  aria-label="Close"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Modal Content */}
              <div className="overflow-y-auto max-h-[calc(90vh-80px)]">
                <div className="p-6">

                  {/* Section Tabs */}
                  <div className="flex space-x-1 border-b border-gray-200 mb-6 overflow-x-auto bg-gray-50">
                    <button
                      onClick={() => setActiveSection('jobDescription')}
                      className={`px-4 py-3 font-medium text-sm transition-all whitespace-nowrap relative ${
                        activeSection === 'jobDescription'
                          ? 'text-blue-600 bg-white'
                          : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                      }`}
                    >
                      {activeSection === 'jobDescription' && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></span>
                      )}
                      Job Description
                    </button>
                    <button
                      onClick={() => setActiveSection('analysisResults')}
                      className={`px-4 py-3 font-medium text-sm transition-all whitespace-nowrap relative ${
                        activeSection === 'analysisResults'
                          ? 'text-blue-600 bg-white'
                          : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                      }`}
                    >
                      {activeSection === 'analysisResults' && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></span>
                      )}
                      Analysis Results
                    </button>
                    <button
                      onClick={() => setActiveSection('hiringFlow')}
                      className={`px-4 py-3 font-medium text-sm transition-all whitespace-nowrap relative ${
                        activeSection === 'hiringFlow'
                          ? 'text-blue-600 bg-white'
                          : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                      }`}
                    >
                      {activeSection === 'hiringFlow' && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></span>
                      )}
                      Hiring Flow
                    </button>
                    <button
                      onClick={() => setActiveSection('offerLetter')}
                      className={`px-4 py-3 font-medium text-sm transition-all whitespace-nowrap relative ${
                        activeSection === 'offerLetter'
                          ? 'text-blue-600 bg-white'
                          : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                      }`}
                    >
                      {activeSection === 'offerLetter' && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></span>
                      )}
                      Offer Letter
                    </button>
                  </div>

                  {/* Job Description Section */}
                  {activeSection === 'jobDescription' && (
                    <div className="space-y-4">
                      <div>
                        <h3 className="text-xl font-semibold text-gray-900 mb-2">
                          {selectedApplication.jobId?.title || 'Job Title'}
                        </h3>
                        <p className="text-gray-600 mb-4">
                          {selectedApplication.jobId?.company || 'Company'} • {selectedApplication.jobId?.location || 'Location'}
                        </p>
                      </div>
                      
                      <div className="prose max-w-none">
                        <h4 className="text-lg font-semibold text-gray-900 mb-2">Job Description</h4>
                        <div 
                          className="text-gray-700 whitespace-pre-wrap"
                          dangerouslySetInnerHTML={{ 
                            __html: selectedApplication.jobId?.description?.replace(/\n/g, '<br />') || 'No description available' 
                          }}
                        />
                      </div>

                      <div className="mt-6 pt-6 border-t border-gray-200">
                        <h4 className="text-lg font-semibold text-gray-900 mb-4">Application Summary</h4>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <span className="text-sm text-gray-500">Match Score</span>
                            <p className="text-lg font-semibold text-gray-900">{selectedApplication.matchScore}%</p>
                          </div>
                          <div>
                            <span className="text-sm text-gray-500">Applied Date</span>
                            <p className="text-lg font-semibold text-gray-900">{formatDate(selectedApplication.appliedAt)}</p>
                          </div>
                          {selectedApplication.testId?.score !== null && selectedApplication.testId?.score !== undefined && (
                            <div>
                              <span className="text-sm text-gray-500">Test Score</span>
                              <p className="text-lg font-semibold text-gray-900">{selectedApplication.testId.score}%</p>
                            </div>
                          )}
                          <div>
                            <span className="text-sm text-gray-500">Status</span>
                            <p className={`text-lg font-semibold ${getStatusColor(selectedApplication.status)} px-2 py-1 rounded inline-block`}>
                              {getStatusLabel(selectedApplication.status)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Analysis Results Section */}
                  {activeSection === 'analysisResults' && (
                    <div className="space-y-6">
                      {loadingAnalysis ? (
                        <div className="flex items-center justify-center py-12">
                          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
                        </div>
                      ) : analysisData ? (
                        <>
                          <div className="mb-6">
                            <div className="mb-6">
                              <h3 className="text-xl font-semibold text-gray-900 mb-2">CV Analysis Results</h3>
                              <p className="text-sm text-gray-500">Detailed insights into your resume match for this position</p>
                            </div>
                            
                            {/* Match Score Display */}
                            <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-6 mb-6 border border-blue-100">
                              <div className="flex items-center justify-between mb-4">
                                <h4 className="text-lg font-semibold text-gray-900">Match Score</h4>
                                <span className={`text-3xl font-bold ${
                                  analysisData.matchScore >= 80 ? 'text-green-600' :
                                  analysisData.matchScore >= 60 ? 'text-blue-600' :
                                  'text-orange-600'
                                }`}>
                                  {analysisData.matchScore}%
                                </span>
                              </div>
                              
                              {/* Score Chart */}
                              <div className="w-full h-64">
                                <ResponsiveContainer>
                                  <PieChart>
                                    <Pie
                                      data={[
                                        { name: 'Match', value: analysisData.matchScore, color: '#10b981' },
                                        { name: 'Gap', value: 100 - analysisData.matchScore, color: '#ef4444' }
                                      ]}
                                      cx="50%"
                                      cy="50%"
                                      labelLine={false}
                                      label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                                      outerRadius={80}
                                      fill="#8884d8"
                                      dataKey="value"
                                    >
                                      <Cell fill="#10b981" />
                                      <Cell fill="#ef4444" />
                                    </Pie>
                                    <Tooltip />
                                    <Legend />
                                  </PieChart>
                                </ResponsiveContainer>
                              </div>
                            </div>

                            {/* Skills Match */}
                            {(analysisData.skillsMatch?.matched?.length > 0 || analysisData.skillsMatch?.missing?.length > 0) && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                                <div className="bg-green-50 rounded-xl p-5 border border-green-200">
                                  <h4 className="font-semibold text-green-900 mb-3 flex items-center gap-2">
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    Matched Skills ({analysisData.skillsMatch.matched?.length || 0})
                                  </h4>
                                  <div className="flex flex-wrap gap-2">
                                    {(analysisData.skillsMatch.matched || []).map((skill, idx) => (
                                      <span key={idx} className="bg-green-200 text-green-800 px-3 py-1 rounded-full text-sm font-medium ring-1 ring-green-300">
                                        {skill}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                                <div className="bg-red-50 rounded-xl p-5 border border-red-200">
                                  <h4 className="font-semibold text-red-900 mb-3 flex items-center gap-2">
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    Missing Skills ({analysisData.skillsMatch.missing?.length || 0})
                                  </h4>
                                  <div className="flex flex-wrap gap-2">
                                    {(analysisData.skillsMatch.missing || []).map((skill, idx) => (
                                      <span key={idx} className="bg-red-200 text-red-800 px-3 py-1 rounded-full text-sm font-medium ring-1 ring-red-300">
                                        {skill}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Keywords Match */}
                            {(analysisData.matchedKeywords?.length > 0 || analysisData.missingKeywords?.length > 0) && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                                <div className="bg-blue-50 rounded-lg p-4">
                                  <h4 className="font-semibold text-blue-900 mb-2">
                                    Matched Keywords ({analysisData.matchedKeywords?.length || 0})
                                  </h4>
                                  <div className="flex flex-wrap gap-2">
                                    {(analysisData.matchedKeywords || []).slice(0, 15).map((keyword, idx) => (
                                      <span key={idx} className="bg-blue-200 text-blue-800 px-2 py-1 rounded text-xs">
                                        {keyword}
                                      </span>
                                    ))}
                                    {analysisData.matchedKeywords?.length > 15 && (
                                      <span className="text-blue-600 text-xs">+{analysisData.matchedKeywords.length - 15} more</span>
                                    )}
                                  </div>
                                </div>
                                <div className="bg-orange-50 rounded-lg p-4">
                                  <h4 className="font-semibold text-orange-900 mb-2">
                                    Missing Keywords ({analysisData.missingKeywords?.length || 0})
                                  </h4>
                                  <div className="flex flex-wrap gap-2">
                                    {(analysisData.missingKeywords || []).slice(0, 15).map((keyword, idx) => (
                                      <span key={idx} className="bg-orange-200 text-orange-800 px-2 py-1 rounded text-xs">
                                        {keyword}
                                      </span>
                                    ))}
                                    {analysisData.missingKeywords?.length > 15 && (
                                      <span className="text-orange-600 text-xs">+{analysisData.missingKeywords.length - 15} more</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Breakdown */}
                            {analysisData.breakdown && (
                              <div className="bg-gradient-to-br from-gray-50 to-white rounded-xl p-5 mb-6 border border-gray-200">
                                <h4 className="font-semibold text-gray-900 mb-4">Score Breakdown</h4>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                  {analysisData.breakdown.semantic !== null && analysisData.breakdown.semantic !== undefined && (
                                    <div className="bg-white rounded-lg p-3 border border-gray-200">
                                      <span className="text-xs text-gray-600 block mb-1">Semantic Similarity</span>
                                      <p className="text-xl font-bold text-gray-900">{analysisData.breakdown.semantic}%</p>
                                    </div>
                                  )}
                                  {analysisData.breakdown.skills !== null && analysisData.breakdown.skills !== undefined && (
                                    <div className="bg-white rounded-lg p-3 border border-gray-200">
                                      <span className="text-xs text-gray-600 block mb-1">Skills Match</span>
                                      <p className="text-xl font-bold text-gray-900">{analysisData.breakdown.skills}%</p>
                                    </div>
                                  )}
                                  {analysisData.breakdown.keywords !== null && analysisData.breakdown.keywords !== undefined && (
                                    <div className="bg-white rounded-lg p-3 border border-gray-200">
                                      <span className="text-xs text-gray-600 block mb-1">Keywords</span>
                                      <p className="text-xl font-bold text-gray-900">{analysisData.breakdown.keywords}%</p>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Recommendations */}
                            {analysisData.recommendations && analysisData.recommendations.length > 0 && (
                              <div className="bg-yellow-50 border-l-4 border-yellow-400 rounded-lg p-4">
                                <h4 className="font-semibold text-yellow-900 mb-3">Recommendations</h4>
                                <ul className="space-y-2">
                                  {analysisData.recommendations.map((rec, idx) => (
                                    <li key={idx} className="text-yellow-800 flex items-start">
                                      <span className="mr-2">•</span>
                                      <span>{rec}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="text-center py-12">
                          <p className="text-gray-500">Analysis results not available for this application.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Hiring Flow Section */}
                  {activeSection === 'hiringFlow' && (
                    <div className="space-y-6">
                      <h3 className="text-xl font-semibold text-gray-900 mb-4">Hiring Process</h3>
                      
                      <div className="relative">
                        {(() => {
                          const steps = getHiringFlowSteps();
                          return steps.map((step, index) => {
                            const prevStep = index > 0 ? steps[index - 1] : null;
                            const isPrevCompleted = prevStep?.status === 'completed';
                            const isCurrentCompleted = step.status === 'completed';
                            const isCurrentInProgress = step.status === 'in_progress';
                            
                            // Line should be green if previous step is completed OR if current step is completed/in_progress
                            const lineColor = (isPrevCompleted || isCurrentCompleted || isCurrentInProgress) ? 'bg-green-500' : 'bg-gray-200';
                            
                            return (
                            <div key={step.id} className="flex items-start mb-8">
                              <div className="flex flex-col items-center mr-4">
                                <div className={`w-12 h-12 rounded-full flex items-center justify-center font-semibold transition-all ${
                                  isCurrentCompleted
                                    ? 'bg-green-500 text-white shadow-lg'
                                    : isCurrentInProgress
                                    ? 'bg-blue-500 text-white shadow-lg animate-pulse'
                                    : 'bg-gray-200 text-gray-600'
                                }`}>
                                  {isCurrentCompleted ? (
                                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                    </svg>
                                  ) : isCurrentInProgress ? (
                                    <svg className="w-6 h-6 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                    </svg>
                                  ) : (
                                    index + 1
                                  )}
                                </div>
                                {index < steps.length - 1 && (
                                  <div className={`w-1 h-16 transition-colors ${lineColor}`}></div>
                                )}
                              </div>
                              <div className="flex-1 pt-2">
                                <h4 className={`font-semibold text-lg ${
                                  isCurrentCompleted
                                    ? 'text-green-700'
                                    : isCurrentInProgress
                                    ? 'text-blue-700'
                                    : 'text-gray-600'
                                }`}>
                                  {step.label}
                                </h4>
                                
                                {/* Step-specific content */}
                                {step.id === 'applied' && step.date && (
                                  <p className="text-sm text-gray-500 mt-2 flex items-center gap-1">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                    </svg>
                                    Applied on {formatDate(step.date)}
                                  </p>
                                )}
                                
                                {step.id === 'test' && (
                                  <div className="mt-2">
                                    {step.status === 'completed' && step.score !== null && step.score !== undefined ? (
                                      <div className="flex items-center gap-2">
                                        <span className="text-sm text-gray-600">Test Score:</span>
                                        <span className="text-sm font-semibold text-green-600">{step.score}%</span>
                                      </div>
                                    ) : step.status === 'in_progress' ? (
                                      <p className="text-sm text-blue-600 font-medium">Test in progress...</p>
                                    ) : (
                                      <p className="text-sm text-gray-500">Test pending</p>
                                    )}
                                  </div>
                                )}
                                
                                {step.id === 'review' && step.status === 'completed' && (
                                  <p className="text-sm text-gray-500 mt-2">Application is being reviewed by the hiring team</p>
                                )}
                                
                                {step.id === 'interview' && (
                                  <div className="mt-3 space-y-2">
                                    {step.status === 'completed' ? (
                                      <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                                        <p className="text-sm text-green-700 font-medium">Interview completed successfully</p>
                                      </div>
                                    ) : step.status === 'in_progress' ? (
                                      <div className="space-y-2">
                                        {step.date && (
                                          <p className="text-sm text-gray-600">
                                            <span className="font-medium">Scheduled:</span>{' '}
                                            {new Date(step.date).toLocaleString('en-US', {
                                              month: 'short',
                                              day: 'numeric',
                                              year: 'numeric',
                                              hour: 'numeric',
                                              minute: '2-digit',
                                              hour12: true
                                            })}
                                          </p>
                                        )}
                                        {step.interviewType && (
                                          <p className="text-sm text-gray-600">
                                            <span className="font-medium">Type:</span> {step.interviewType.charAt(0).toUpperCase() + step.interviewType.slice(1)}
                                          </p>
                                        )}
                                        {step.meetingId && (
                                          <p className="text-sm text-gray-600">
                                            <span className="font-medium">Meeting ID:</span> {step.meetingId}
                                          </p>
                                        )}
                                        <button
                                          onClick={handleJoinInterview}
                                          className="mt-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors flex items-center gap-2"
                                        >
                                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                          </svg>
                                          Join Interview
                                        </button>
                                      </div>
                                    ) : (
                                      <p className="text-sm text-gray-500">Interview pending</p>
                                    )}
                                  </div>
                                )}
                                
                                {step.id === 'decision' && step.result === 'accepted' && (
                                  <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded-lg">
                                    <p className="text-sm text-green-700 font-medium flex items-center gap-2">
                                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                      </svg>
                                      Congratulations! Your application has been accepted.
                                    </p>
                                  </div>
                                )}
                                
                                {step.id === 'decision' && step.result === 'rejected' && (
                                  <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                                    <p className="text-sm text-red-700 font-medium flex items-center gap-2">
                                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                      </svg>
                                      Unfortunately, your application was not selected.
                                    </p>
                                  </div>
                                )}
                              </div>
                            </div>
                            );
                          });
                        })()}
                      </div>

                      {selectedApplication.notes && (
                        <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                          <h4 className="font-semibold text-gray-900 mb-2">Notes</h4>
                          <p className="text-gray-700">{selectedApplication.notes}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Offer Letter Section */}
                  {activeSection === 'offerLetter' && (
                    <div className="space-y-5">
                      <div className="mb-4 flex items-center justify-between">
                        <div>
                          <h3 className="text-xl font-semibold text-gray-900 mb-1">Offer Letter</h3>
                          <p className="text-sm text-gray-500">Download your official offer letter</p>
                        </div>
                        {selectedApplication.offerLetter?.sentAt && (
                          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700 ring-1 ring-green-200">
                            <svg className="w-3 h-3 inline mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            Sent by HR
                          </span>
                        )}
                      </div>
                      
                      {selectedApplication.status === 'accepted' ? (
                        <div className="space-y-5">
                          <div className="p-6 bg-gradient-to-br from-green-50 to-emerald-50 border border-green-200 rounded-xl">
                            <div className="flex items-center">
                              <div className="w-14 h-14 bg-green-500 rounded-full flex items-center justify-center mr-4 shadow-lg">
                                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                              </div>
                              <div className="flex-1">
                                <h4 className="text-xl font-semibold text-green-900">Congratulations!</h4>
                                <p className="text-green-700 mt-1">Your application has been accepted.</p>
                                {selectedApplication.offerLetter?.sentAt && (
                                  <p className="text-sm text-green-600 mt-2 flex items-center gap-1">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    Offer letter sent on {formatDate(selectedApplication.offerLetter.sentAt)}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="bg-gradient-to-br from-gray-50 to-white border border-gray-200 rounded-xl p-6">
                            <h4 className="font-semibold text-gray-900 mb-4">Offer Details</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <span className="text-xs text-gray-500 block mb-1">Position</span>
                                <span className="font-semibold text-gray-900">
                                  {selectedApplication.jobId?.title || 'N/A'}
                                </span>
                              </div>
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <span className="text-xs text-gray-500 block mb-1">Company</span>
                                <span className="font-semibold text-gray-900">
                                  {selectedApplication.jobId?.company || 'N/A'}
                                </span>
                              </div>
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <span className="text-xs text-gray-500 block mb-1">Location</span>
                                <span className="font-semibold text-gray-900">
                                  {selectedApplication.jobId?.location || 'N/A'}
                                </span>
                              </div>
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <span className="text-xs text-gray-500 block mb-1">Match Score</span>
                                <span className="font-bold text-gray-900 text-lg">
                                  {selectedApplication.matchScore}%
                                </span>
                              </div>
                              {selectedApplication.testId?.score !== null && selectedApplication.testId?.score !== undefined && (
                                <div className="bg-white rounded-lg p-3 border border-gray-200">
                                  <span className="text-xs text-gray-500 block mb-1">Test Score</span>
                                  <span className="font-bold text-gray-900 text-lg">
                                    {selectedApplication.testId.score}%
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {selectedApplication.offerLetter?.sentAt ? (
                            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-4">
                              <p className="text-sm text-blue-800 flex items-center gap-2">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <span className="font-medium">Offer letter has been sent by HR</span>
                              </p>
                              <p className="text-xs text-blue-600 mt-1">
                                Sent on {formatDate(selectedApplication.offerLetter.sentAt)}
                                {selectedApplication.offerLetter?.sentBy?.name && (
                                  <span> by {selectedApplication.offerLetter.sentBy.name}</span>
                                )}
                              </p>
                            </div>
                          ) : (
                            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 mb-4">
                              <p className="text-sm text-yellow-800 flex items-center gap-2">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                                <span>Waiting for HR to send offer letter</span>
                              </p>
                              <p className="text-xs text-yellow-600 mt-1">
                                The offer letter will be available for download once HR sends it.
                              </p>
                            </div>
                          )}

                          <button
                            onClick={handleDownloadOfferLetter}
                            disabled={!selectedApplication.offerLetter?.sentAt}
                            className={`w-full font-semibold py-3 px-6 rounded-xl transition-all shadow-lg flex items-center justify-center ${
                              selectedApplication.offerLetter?.sentAt
                                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white hover:shadow-xl'
                                : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                            }`}
                          >
                            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            {selectedApplication.offerLetter?.sentAt ? 'Download Offer Letter (PDF)' : 'Offer Letter Not Sent Yet'}
                          </button>
                        </div>
                      ) : (
                        <div className="text-center py-16">
                          <div className="w-20 h-20 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center mx-auto mb-4">
                            <svg className="w-10 h-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                          </div>
                          <h4 className="text-xl font-semibold text-gray-900 mb-2">Offer Letter Not Available</h4>
                          <p className="text-gray-600 mb-2">
                            {selectedApplication.status === 'rejected'
                              ? 'This application was not selected.'
                              : 'Offer letter will be available once your application is accepted and HR sends it.'}
                          </p>
                          <p className="text-sm text-gray-500">
                            Current Status: <span className="font-medium">{getStatusLabel(selectedApplication.status)}</span>
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyApplications;
