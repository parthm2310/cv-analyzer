import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema({
  question: {
    type: String,
    required: true
  },
  options: {
    type: [String],
    required: true,
    validate: {
      validator: function(v) {
        return v.length >= 2 && v.length <= 5;
      },
      message: 'Questions must have between 2 and 5 options'
    }
  },
  correctAnswer: {
    type: Number,
    required: true,
    min: 0
  },
  explanation: {
    type: String,
    default: ''
  }
}, { _id: false });

const proctoringEventSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['tab_switch', 'window_blur', 'fullscreen_exit', 'copy_paste', 'right_click', 'timeout', 'other'],
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  details: {
    type: String,
    default: ''
  }
}, { _id: false });

const testSchema = new mongoose.Schema({
  applicationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Application',
    required: true,
    unique: true,
    index: true
  },
  jobId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Job',
    required: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  questions: {
    type: [questionSchema],
    required: true,
    validate: {
      validator: function(v) {
        return v.length >= 5 && v.length <= 20;
      },
      message: 'Test must have between 5 and 20 questions'
    }
  },
  answers: [{
    questionIndex: Number,
    selectedAnswer: Number,
    answeredAt: Date
  }],
  timeLimit: {
    type: Number, // in minutes
    default: 30,
    min: 10,
    max: 120
  },
  startedAt: {
    type: Date,
    default: null
  },
  submittedAt: {
    type: Date,
    default: null
  },
  completedAt: {
    type: Date,
    default: null
  },
  status: {
    type: String,
    enum: ['not_started', 'in_progress', 'completed', 'failed', 'timeout'],
    default: 'not_started',
    index: true
  },
  score: {
    type: Number,
    min: 0,
    max: 100,
    default: null
  },
  proctoringData: {
    events: [proctoringEventSchema],
    screenRecordingUrl: {
      type: String,
      default: null
    },
    violations: {
      type: Number,
      default: 0
    },
    maxViolations: {
      type: Number,
      default: 3
    }
  },
  metadata: {
    jobTitle: String,
    jobDescription: String,
    resumeText: String
  }
}, { timestamps: true });

// Indexes
testSchema.index({ userId: 1, status: 1 });
// Note: applicationId already has an index from unique: true and index: true in field definition

const Test = mongoose.model('Test', testSchema);

export default Test;

