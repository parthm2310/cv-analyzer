import { useState, useEffect } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';
import { applyForJob, checkEligibility } from '../services/api';
import { toast } from 'react-toastify';
import TestPortal from './TestPortal';

const Results = ({ analysis, jobId }) => {
  const [showTestPortal, setShowTestPortal] = useState(false);
  const [testData, setTestData] = useState(null);
  const [applying, setApplying] = useState(false);
  const [canApply, setCanApply] = useState(analysis?.matchScore >= 60);

  if (!analysis) {
    return (
      <div className="bg-white rounded-lg shadow-lg p-6">
        <p className="text-gray-500 text-center">No analysis results yet. Upload a resume and analyze it against a job description.</p>
      </div>
    );
  }

  const matchScore = analysis.matchScore || 0;

  useEffect(() => {
    const score = analysis?.matchScore || 0;
    setCanApply(score >= 60);
    
    const analysisId = analysis?._id || analysis?.analysisId;
    if (analysisId && matchScore >= 60) {
      checkApplicationEligibility(analysisId);
    }
  }, [analysis?._id, analysis?.analysisId, analysis?.matchScore, matchScore]);

  const checkApplicationEligibility = async (analysisId) => {
    if (!analysisId) return;
    try {
      const result = await checkEligibility(analysisId);
      if (!result.canApply) {
        setCanApply(false);
      }
    } catch (error) {
      console.error('Error checking eligibility:', error);
    }
  };

  const handleApplyForJob = async () => {
    const analysisId = analysis?._id || analysis?.analysisId;
    if (!jobId || !analysis?.resumeId || !analysisId) {
      toast.error('Missing required information to apply');
      return;
    }

    if (matchScore < 60) {
      toast.error(`Your CV score is ${matchScore}%. You need at least 60% to apply.`);
      return;
    }

    setApplying(true);
    try {
      const analysisId = analysis?._id || analysis?.analysisId;
      const result = await applyForJob(jobId, analysis.resumeId, analysisId);
      toast.success('Application submitted successfully!');
      
      if (result.test) {
        setTestData({
          testId: result.test._id,
          applicationId: result.application._id
        });
        setShowTestPortal(true);
      } else {
        toast.info('Test generation is in progress. You will be notified when it\'s ready.');
      }
    } catch (error) {
      const errorMsg = error.response?.data?.error || 'Failed to apply for job';
      toast.error(errorMsg);
    } finally {
      setApplying(false);
    }
  };

  if (showTestPortal && testData) {
    return (
      <TestPortal
        testId={testData.testId}
        applicationId={testData.applicationId}
        onClose={() => setShowTestPortal(false)}
      />
    );
  }

  const scoreData = [
    { name: 'Match', value: matchScore, color: '#10b981' },
    { name: 'Gap', value: 100 - matchScore, color: '#ef4444' }
  ];

  const getScoreColor = (score) => {
    if (score >= 75) return 'text-green-600';
    if (score >= 50) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getScoreLabel = (score) => {
    if (score >= 90) return 'Outstanding Fit';
    if (score >= 75) return 'Excellent Match';
    if (score >= 60) return 'Good Match';
    return 'Needs Improvement';
  };

  const getChipStyles = (score) => {
    if (score >= 90) return 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200';
    if (score >= 75) return 'bg-green-100 text-green-700 ring-1 ring-green-200';
    if (score >= 60) return 'bg-yellow-100 text-yellow-700 ring-1 ring-yellow-200';
    return 'bg-red-100 text-red-700 ring-1 ring-red-200';
  };

  const getScoreBgColor = (score) => {
    if (score >= 75) return 'from-emerald-500 to-green-600';
    if (score >= 60) return 'from-amber-400 to-yellow-500';
    return 'from-rose-400 to-red-600';
  };

  // Derived metrics
  const matchedSkillsArr = analysis.skillsMatch?.matched || analysis.matchedSkills || [];
  const missingSkillsArr = analysis.skillsMatch?.missing || analysis.missingSkills || [];
  const totalSkills = matchedSkillsArr.length + missingSkillsArr.length;
  const skillsPct = totalSkills > 0
    ? Math.round((matchedSkillsArr.length / totalSkills) * 100)
    : null;

  const totalKeywords = (analysis.matchedKeywords?.length || 0) + (analysis.missingKeywords?.length || 0);
  const keywordsPct = totalKeywords > 0
    ? Math.round((analysis.matchedKeywords.length / totalKeywords) * 100)
    : null;

  const semanticPct = typeof analysis.semanticSimilarity === 'number'
    ? Math.round(analysis.semanticSimilarity)
    : (typeof analysis.breakdown?.semantic === 'number' ? Math.round(analysis.breakdown.semantic) : null);

  const weights = analysis.method === 'ml'
    ? { semantic: 0.45, skills: 0.35, keywords: 0.10, entities: 0.10 }
    : { semantic: 0.20, skills: 0.35, keywords: 0.30, entities: 0.15 };

  const breakdown = {
    semantic: typeof analysis.breakdown?.semantic === 'number' ? Math.round(analysis.breakdown.semantic) : semanticPct,
    skills: typeof analysis.breakdown?.skills === 'number' ? Math.round(analysis.breakdown.skills) : skillsPct,
    keywords: typeof analysis.breakdown?.keywords === 'number' ? Math.round(analysis.breakdown.keywords) : keywordsPct,
    entities: typeof analysis.breakdown?.entities === 'number' ? Math.round(analysis.breakdown.entities) : (analysis.matchedEntities ? 0 : null),
  };

  // Qualitative insights
  const strengths = [];
  const improvements = [];
  if (typeof breakdown.semantic === 'number') {
    if (breakdown.semantic >= 80) strengths.push('Strong semantic alignment with the job');
    if (breakdown.semantic < 70) improvements.push('Improve wording to better match JD language');
  }
  if (typeof breakdown.skills === 'number') {
    if (breakdown.skills >= 75) strengths.push('High coverage of required skills');
    if (breakdown.skills < 70) improvements.push('Add or emphasize missing critical skills');
  }
  if (typeof breakdown.keywords === 'number') {
    if (breakdown.keywords >= 70) strengths.push('Good keyword presence for ATS');
    if (breakdown.keywords < 60) improvements.push('Include more domain-specific keywords');
  }
  if (typeof analysis.breakdown?.experience === 'number') {
    if (analysis.breakdown.experience >= 80) strengths.push('Experience level aligns well with the role');
    if (analysis.breakdown.experience < 60) improvements.push('Adjust positioning to fit target seniority');
  }

  return (
    <div className="space-y-6">
      {/* Top Section: Donut Chart + Apply Button */}
      <div className="bg-white rounded-2xl shadow-xl p-8 border border-gray-100">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-center">
          {/* Donut Chart - Left Side */}
          <div className="lg:col-span-1">
            <div className="flex flex-col items-center">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Overall Match Score</h3>
              <div className="relative w-64 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={scoreData}
                      cx="50%"
                      cy="50%"
                      innerRadius={70}
                      outerRadius={100}
                      startAngle={90}
                      endAngle={-270}
                      dataKey="value"
                    >
                      {scoreData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="text-center">
                    <div className={`text-5xl font-bold ${getScoreColor(matchScore)}`}>
                      {matchScore.toFixed(1)}%
                    </div>
                    <div className="text-sm text-gray-500 mt-1">Overall</div>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4 mt-4">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-green-500 rounded-full"></div>
                  <span className="text-sm text-gray-700">Match: {matchScore.toFixed(1)}%</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-red-500 rounded-full"></div>
                  <span className="text-sm text-gray-700">Gap: {(100 - matchScore).toFixed(1)}%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Center: Score Details */}
          <div className="lg:col-span-1">
            <div className="space-y-4">
              <div className="text-center lg:text-left">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 mb-3">
                  <span className={`text-sm font-semibold ${getChipStyles(matchScore)} px-3 py-1 rounded-full`}>
                    {getScoreLabel(matchScore)}
                  </span>
                  {analysis.method && (
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full ${
                      analysis.method === 'ml' ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-700'
                    }`}>
                      {analysis.method === 'ml' ? '🤖 ML' : '📊 NLP'}
                    </span>
                  )}
                </div>
                <p className="text-gray-600 text-sm">
                  Your resume matches <strong className="text-gray-900">{matchScore.toFixed(1)}%</strong> of the job requirements
                </p>
              </div>

              {/* Key Metrics Cards */}
              <div className="grid grid-cols-2 gap-3">
                {typeof breakdown.semantic === 'number' && (
                  <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                    <p className="text-xs text-gray-600 mb-1">Semantic</p>
                    <p className="text-2xl font-bold text-blue-600">{breakdown.semantic}%</p>
                  </div>
                )}
                {typeof breakdown.skills === 'number' && (
                  <div className="p-3 bg-green-50 rounded-lg border border-green-200">
                    <p className="text-xs text-gray-600 mb-1">Skills</p>
                    <p className="text-2xl font-bold text-green-600">{breakdown.skills}%</p>
                  </div>
                )}
                {typeof breakdown.keywords === 'number' && (
                  <div className="p-3 bg-cyan-50 rounded-lg border border-cyan-200">
                    <p className="text-xs text-gray-600 mb-1">Keywords</p>
                    <p className="text-2xl font-bold text-cyan-600">{breakdown.keywords}%</p>
                  </div>
                )}
                {typeof analysis.breakdown?.experience === 'number' && (
                  <div className="p-3 bg-indigo-50 rounded-lg border border-indigo-200">
                    <p className="text-xs text-gray-600 mb-1">Experience</p>
                    <p className="text-2xl font-bold text-indigo-600">{Math.round(analysis.breakdown.experience)}%</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Apply Button Section */}
          <div className="lg:col-span-1">
            {jobId && matchScore >= 60 ? (
              <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl p-6 border-2 border-green-200 shadow-lg">
                <div className="text-center">
                  <div className="text-4xl mb-2">🎉</div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">Great Match!</h3>
                  <p className="text-sm text-gray-700 mb-4">
                    You're eligible to apply and take the assessment test
                  </p>
                  <button
                    onClick={handleApplyForJob}
                    disabled={applying || !canApply}
                    className="w-full px-6 py-4 bg-gradient-to-r from-green-600 to-green-700 text-white font-bold rounded-lg hover:from-green-700 hover:to-green-800 disabled:bg-gray-400 disabled:cursor-not-allowed transition-all transform hover:scale-105 shadow-lg"
                  >
                    {applying ? (
                      <span className="flex items-center justify-center gap-2">
                        <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Applying...
                      </span>
                    ) : (
                      'Apply & Take Test'
                    )}
                  </button>
                  <p className="text-xs text-gray-500 mt-3">
                    Your score: <strong>{matchScore.toFixed(1)}%</strong> • Minimum required: 60%
                  </p>
                </div>
              </div>
            ) : jobId && matchScore < 60 ? (
              <div className="bg-gradient-to-br from-yellow-50 to-amber-50 rounded-xl p-6 border-2 border-yellow-200 shadow-lg">
                <div className="text-center">
                  <div className="text-4xl mb-2">⚠️</div>
                  <h3 className="text-xl font-bold text-yellow-800 mb-2">Not Eligible Yet</h3>
                  <p className="text-sm text-yellow-700 mb-4">
                    You need at least <strong>60%</strong> to apply. Your current score is <strong>{matchScore.toFixed(1)}%</strong>
                  </p>
                  <div className="bg-white rounded-lg p-3 border border-yellow-200">
                    <p className="text-xs text-gray-600">
                      Improve your resume using the recommendations below to increase your match score.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Detailed Breakdown Section */}
      <div className="bg-white rounded-2xl shadow-xl p-8 border border-gray-100">
        <h3 className="text-2xl font-bold text-gray-900 mb-6">Detailed Analysis</h3>
        
        {/* Progress Bars for Each Metric */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {typeof breakdown.semantic === 'number' && (
            <div className="p-5 rounded-xl border-2 border-blue-100 bg-gradient-to-br from-blue-50 to-white">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-blue-500 rounded-full"></div>
                  <p className="text-base font-semibold text-gray-800">Semantic Similarity</p>
                </div>
                <span className="text-2xl font-bold text-blue-600">{breakdown.semantic}%</span>
              </div>
              <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden mb-2">
                <div className="h-3 bg-gradient-to-r from-blue-400 to-blue-600 transition-all duration-500" style={{ width: `${breakdown.semantic}%` }} />
              </div>
              <p className="text-xs text-gray-600">How closely your resume language matches the job description</p>
            </div>
          )}

          {typeof breakdown.skills === 'number' && (
            <div className="p-5 rounded-xl border-2 border-green-100 bg-gradient-to-br from-green-50 to-white">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                  <p className="text-base font-semibold text-gray-800">Skills Match</p>
                </div>
                <span className="text-2xl font-bold text-green-600">{breakdown.skills}%</span>
              </div>
              <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden mb-2">
                <div className="h-3 bg-gradient-to-r from-green-400 to-green-600 transition-all duration-500" style={{ width: `${breakdown.skills}%` }} />
              </div>
              <p className="text-xs text-gray-600">
                {totalSkills > 0 ? `${matchedSkillsArr.length}/${totalSkills} required skills covered` : 'No required skills detected'}
              </p>
            </div>
          )}

          {typeof breakdown.keywords === 'number' && (
            <div className="p-5 rounded-xl border-2 border-cyan-100 bg-gradient-to-br from-cyan-50 to-white">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-cyan-500 rounded-full"></div>
                  <p className="text-base font-semibold text-gray-800">Keyword Density</p>
                </div>
                <span className="text-2xl font-bold text-cyan-600">{breakdown.keywords}%</span>
              </div>
              <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden mb-2">
                <div className="h-3 bg-gradient-to-r from-cyan-400 to-teal-600 transition-all duration-500" style={{ width: `${breakdown.keywords}%` }} />
              </div>
              <p className="text-xs text-gray-600">
                {totalKeywords > 0 ? `${analysis.matchedKeywords?.length || 0}/${totalKeywords} target keywords present` : 'No target keywords detected'}
              </p>
            </div>
          )}

          {typeof analysis.breakdown?.experience === 'number' && (
            <div className="p-5 rounded-xl border-2 border-indigo-100 bg-gradient-to-br from-indigo-50 to-white">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-indigo-500 rounded-full"></div>
                  <p className="text-base font-semibold text-gray-800">Experience Alignment</p>
                </div>
                <span className="text-2xl font-bold text-indigo-600">{Math.round(analysis.breakdown.experience)}%</span>
              </div>
              <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden mb-2">
                <div className="h-3 bg-gradient-to-r from-indigo-400 to-indigo-600 transition-all duration-500" style={{ width: `${Math.round(analysis.breakdown.experience)}%` }} />
              </div>
              <p className="text-xs text-gray-600">
                {analysis.experienceLevel ? `Detected level: ${analysis.experienceLevel}` : 'Seniority alignment'}
              </p>
            </div>
          )}
        </div>

        {/* Skills Analysis */}
        {(matchedSkillsArr.length > 0 || missingSkillsArr.length > 0) && (
          <div className="mb-8">
            <h4 className="text-xl font-bold text-gray-900 mb-4">Skills Analysis</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {matchedSkillsArr.length > 0 && (
                <div className="p-5 rounded-xl border-2 border-green-200 bg-green-50">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    <h5 className="text-base font-semibold text-green-800">Matched Skills ({matchedSkillsArr.length})</h5>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {matchedSkillsArr.map((skill, index) => (
                      <span
                        key={index}
                        className="px-3 py-1.5 bg-white text-green-700 rounded-lg text-sm font-medium border border-green-300 shadow-sm"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {missingSkillsArr.length > 0 && (
                <div className="p-5 rounded-xl border-2 border-red-200 bg-red-50">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                    <h5 className="text-base font-semibold text-red-800">Missing Skills ({missingSkillsArr.length})</h5>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {missingSkillsArr.map((skill, index) => (
                      <span
                        key={index}
                        className="px-3 py-1.5 bg-white text-red-700 rounded-lg text-sm font-medium border border-red-300 shadow-sm"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Keywords Analysis */}
        <div className="mb-8">
          <h4 className="text-xl font-bold text-gray-900 mb-4">Keywords Analysis</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {analysis.matchedKeywords && analysis.matchedKeywords.length > 0 && (
              <div className="p-5 rounded-xl border-2 border-blue-200 bg-blue-50">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                  <h5 className="text-base font-semibold text-blue-800">Matched Keywords ({analysis.matchedKeywords.length})</h5>
                </div>
                <div className="flex flex-wrap gap-2">
                  {analysis.matchedKeywords.slice(0, 15).map((keyword, index) => (
                    <span
                      key={index}
                      className="px-3 py-1.5 bg-white text-blue-700 rounded-lg text-sm font-medium border border-blue-300 shadow-sm"
                    >
                      {keyword}
                    </span>
                  ))}
                  {analysis.matchedKeywords.length > 15 && (
                    <span className="px-3 py-1.5 bg-white text-blue-600 rounded-lg text-sm font-medium border border-blue-300">
                      +{analysis.matchedKeywords.length - 15} more
                    </span>
                  )}
                </div>
              </div>
            )}

            {analysis.missingKeywords && analysis.missingKeywords.length > 0 && (
              <div className="p-5 rounded-xl border-2 border-orange-200 bg-orange-50">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-2 h-2 bg-orange-500 rounded-full"></div>
                  <h5 className="text-base font-semibold text-orange-800">Missing Keywords ({analysis.missingKeywords.length})</h5>
                </div>
                <div className="flex flex-wrap gap-2">
                  {analysis.missingKeywords.slice(0, 15).map((keyword, index) => (
                    <span
                      key={index}
                      className="px-3 py-1.5 bg-white text-orange-700 rounded-lg text-sm font-medium border border-orange-300 shadow-sm"
                    >
                      {keyword}
                    </span>
                  ))}
                  {analysis.missingKeywords.length > 15 && (
                    <span className="px-3 py-1.5 bg-white text-orange-600 rounded-lg text-sm font-medium border border-orange-300">
                      +{analysis.missingKeywords.length - 15} more
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Strengths & Areas to Improve */}
        {(strengths.length > 0 || improvements.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            {strengths.length > 0 && (
              <div className="p-6 rounded-xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-white">
                <div className="flex items-center gap-2 mb-4">
                  <span className="text-2xl">✅</span>
                  <h4 className="text-xl font-bold text-emerald-800">Strengths</h4>
                </div>
                <ul className="space-y-2">
                  {strengths.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-emerald-900">
                      <span className="text-emerald-600 mt-1">•</span>
                      <span className="text-sm">{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {improvements.length > 0 && (
              <div className="p-6 rounded-xl border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-white">
                <div className="flex items-center gap-2 mb-4">
                  <span className="text-2xl">💡</span>
                  <h4 className="text-xl font-bold text-amber-800">Areas to Improve</h4>
                </div>
                <ul className="space-y-2">
                  {improvements.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-amber-900">
                      <span className="text-amber-600 mt-1">•</span>
                      <span className="text-sm">{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Recommendations */}
        {analysis.recommendations && analysis.recommendations.length > 0 && (
          <div className="p-6 rounded-xl border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-white">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-2xl">📝</span>
              <h4 className="text-xl font-bold text-blue-800">Recommendations</h4>
            </div>
            <ul className="space-y-3">
              {analysis.recommendations.map((recommendation, index) => (
                <li key={index} className="flex items-start gap-3">
                  <span className="text-blue-600 font-bold mt-1">{index + 1}.</span>
                  <span className="text-gray-700 text-sm leading-relaxed">{recommendation}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default Results;
