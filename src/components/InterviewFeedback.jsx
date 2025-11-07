import { useState } from 'react';
import { submitInterviewFeedback } from '../services/api';
import { toast } from 'react-toastify';

const InterviewFeedback = ({ interview, onClose, onSuccess }) => {
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState({
    rating: interview.feedback?.rating || null,
    strengths: interview.feedback?.strengths || '',
    weaknesses: interview.feedback?.weaknesses || '',
    recommendation: interview.feedback?.recommendation || null,
    comments: interview.feedback?.comments || ''
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!feedback.rating || !feedback.recommendation) {
      toast.error('Please provide rating and recommendation');
      return;
    }

    setLoading(true);
    try {
      await submitInterviewFeedback(interview._id, feedback);
      toast.success('Feedback submitted successfully!');
      if (onSuccess) onSuccess();
      if (onClose) onClose();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to submit feedback');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFeedback(prev => ({
      ...prev,
      [name]: value
    }));
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">Interview Feedback</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Candidate Info */}
          <div className="bg-blue-50 border-l-4 border-blue-400 p-4 rounded">
            <h3 className="font-semibold text-blue-800 mb-2">Interview Details</h3>
            <div className="text-blue-700">
              <p><strong>Candidate:</strong> {interview.candidateId?.name || 'N/A'}</p>
              <p><strong>Job:</strong> {interview.jobId?.title || 'N/A'}</p>
              <p><strong>Type:</strong> {interview.interviewType}</p>
            </div>
          </div>

          {/* Rating */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Overall Rating <span className="text-red-500">*</span>
            </label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((rating) => (
                <button
                  key={rating}
                  type="button"
                  onClick={() => setFeedback(prev => ({ ...prev, rating }))}
                  className={`w-12 h-12 rounded-lg border-2 transition-all ${
                    feedback.rating === rating
                      ? 'bg-yellow-400 border-yellow-500 text-white'
                      : 'bg-gray-100 border-gray-300 text-gray-600 hover:border-yellow-400'
                  }`}
                >
                  <svg className="w-6 h-6 mx-auto" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              1 = Poor, 5 = Excellent
            </p>
          </div>

          {/* Recommendation */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Recommendation <span className="text-red-500">*</span>
            </label>
            <select
              name="recommendation"
              value={feedback.recommendation || ''}
              onChange={handleChange}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            >
              <option value="">Select recommendation</option>
              <option value="strong_hire">Strong Hire</option>
              <option value="hire">Hire</option>
              <option value="maybe">Maybe</option>
              <option value="no_hire">No Hire</option>
            </select>
          </div>

          {/* Strengths */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Strengths
            </label>
            <textarea
              name="strengths"
              value={feedback.strengths}
              onChange={handleChange}
              rows={4}
              placeholder="What were the candidate's strengths? (e.g., technical skills, communication, problem-solving)..."
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
            />
          </div>

          {/* Weaknesses */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Areas for Improvement
            </label>
            <textarea
              name="weaknesses"
              value={feedback.weaknesses}
              onChange={handleChange}
              rows={4}
              placeholder="What areas could be improved? (e.g., experience gaps, skills to develop)..."
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
            />
          </div>

          {/* Comments */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Additional Comments
            </label>
            <textarea
              name="comments"
              value={feedback.comments}
              onChange={handleChange}
              rows={4}
              placeholder="Any additional comments or observations..."
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-4 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-6 py-3 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {loading ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default InterviewFeedback;




