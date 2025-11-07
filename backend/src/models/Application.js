import mongoose from 'mongoose';

const applicationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  jobId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Job',
    required: true,
    index: true
  },
  resumeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Resume',
    required: true
  },
  analysisId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Analysis',
    required: true
  },
  matchScore: {
    type: Number,
    required: true,
    min: 0,
    max: 100
  },
  status: {
    type: String,
    enum: ['pending', 'test_scheduled', 'test_in_progress', 'test_completed', 'test_failed', 'reviewed', 'interview_scheduled', 'interview_in_progress', 'interview_completed', 'accepted', 'rejected'],
    default: 'pending',
    index: true
  },
  testStatus: {
    type: String,
    enum: ['not_started', 'in_progress', 'completed', 'failed', 'timeout'],
    default: 'not_started'
  },
  testId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Test',
    default: null
  },
  interviewId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Interview',
    default: null
  },
  appliedAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  testScore: {
    type: Number,
    min: 0,
    max: 100,
    default: null
  },
  notes: {
    type: String,
    default: ''
  },
  offerLetter: {
    content: {
      type: String,
      default: null
    },
    sentAt: {
      type: Date,
      default: null
    },
    sentBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  }
}, { timestamps: true });

// Index for efficient queries
applicationSchema.index({ userId: 1, jobId: 1 });
applicationSchema.index({ status: 1, appliedAt: -1 });

const Application = mongoose.model('Application', applicationSchema);

export default Application;

