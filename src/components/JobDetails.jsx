import DOMPurify from 'dompurify';

const JobDetails = ({ job, onAnalyze, onClose }) => {
  const formatSalary = (min, max) => {
    if (!min || !max) return 'Not specified';
    return `$${min.toLocaleString()} - $${max.toLocaleString()}`;
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-6 flex justify-between items-start">
          <div>
            <h2 className="text-2xl font-bold mb-1">{job.title}</h2>
            {job.role && (
              <div className="text-xs inline-flex items-center gap-2">
                <span className="bg-white/15 px-2 py-0.5 rounded-full">Identified role</span>
                <span className="bg-white text-blue-700 px-2 py-0.5 rounded-full font-semibold">{job.role}</span>
              </div>
            )}
            <p className="text-blue-100 mt-1">{job.company}</p>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:bg-white hover:bg-opacity-20 rounded-full p-2 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Quick Info */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-blue-50 p-4 rounded-lg">
              <p className="text-gray-600 text-sm mb-1">Category</p>
              <p className="text-lg font-semibold text-gray-800">{job.category}</p>
            </div>
            <div className="bg-green-50 p-4 rounded-lg">
              <p className="text-gray-600 text-sm mb-1">Level</p>
              <p className="text-lg font-semibold text-gray-800">{job.level}</p>
            </div>
            <div className="bg-purple-50 p-4 rounded-lg">
              <p className="text-gray-600 text-sm mb-1">Type</p>
              <p className="text-lg font-semibold text-gray-800">{job.jobType}</p>
            </div>
            <div className="bg-orange-50 p-4 rounded-lg">
              <p className="text-gray-600 text-sm mb-1">Salary</p>
              <p className="text-lg font-semibold text-gray-800 text-sm">
                {formatSalary(job.salary?.min, job.salary?.max)}
              </p>
            </div>
          </div>

          {/* Location */}
          {job.location && (
            <div>
              <h3 className="text-lg font-semibold text-gray-800 mb-2">📍 Location</h3>
              <p className="text-gray-700">{job.location}</p>
            </div>
          )}

          {/* Description */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-3">📝 Job Description</h3>
            {job.normalizedDescription ? (
              <pre className="whitespace-pre-wrap bg-gray-50 p-4 rounded-lg text-gray-700 leading-relaxed text-sm">{job.normalizedDescription}</pre>
            ) : (
              <div
                className="prose prose-sm max-w-none bg-gray-50 p-4 rounded-lg text-gray-700 leading-relaxed"
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(job.description || '') }}
              />
            )}
          </div>

          {/* Requirements */}
          {job.requirements && job.requirements.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-gray-800 mb-3">✓ Requirements</h3>
              <ul className="space-y-2">
                {job.requirements.map((req, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-green-600 font-bold mt-1">✓</span>
                    <span className="text-gray-700">{req}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Skills */}
          {job.skills && job.skills.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-gray-800 mb-3">🛠️ Required Skills</h3>
              <div className="flex flex-wrap gap-2">
                {job.skills.map((skill) => (
                  <span
                    key={skill}
                    className="bg-blue-100 text-blue-800 text-sm font-medium px-3 py-1 rounded-full"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Meta Info */}
          <div className="pt-4 border-t border-gray-200 flex justify-between text-sm text-gray-500">
            <span>Posted: {formatDate(job.createdAt)}</span>
            <span>Views: {job.views}</span>
            {job.isAiGenerated && <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded">AI Generated</span>}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-50 p-6 border-t border-gray-200 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors font-medium"
          >
            Close
          </button>
          <button
            onClick={() => onAnalyze({ jobId: job._id, role: job.role || job.title, description: job.normalizedDescription || job.description, company: job.company })}
            className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium"
          >
            Analyze with Resume
          </button>
        </div>
      </div>
    </div>
  );
};

export default JobDetails;
