import mongoose from 'mongoose';

const interviewSchema = new mongoose.Schema({
  applicationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Application',
    required: true,
    index: true
  },
  jobId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Job',
    required: true
  },
  candidateId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  interviewerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  interviewType: {
    type: String,
    enum: ['technical', 'behavioral', 'hr', 'final', 'screening'],
    default: 'technical'
  },
  scheduledAt: {
    type: Date,
    required: true,
    index: true
  },
  duration: {
    type: Number, // in minutes
    default: 60,
    min: 15,
    max: 180
  },
  status: {
    type: String,
    enum: ['scheduled', 'in_progress', 'completed', 'cancelled', 'no_show', 'rescheduled'],
    default: 'scheduled',
    index: true
  },
  meetingLink: {
    type: String,
    default: null
  },
  meetingId: {
    type: String,
    unique: true,
    sparse: true,
    index: true
  },
  meetingPassword: {
    type: String,
    default: null
  },
  location: {
    type: String,
    enum: ['online', 'onsite', 'phone'],
    default: 'online'
  },
  interviewNotes: {
    type: String,
    default: ''
  },
  feedback: {
    rating: {
      type: Number,
      min: 1,
      max: 5,
      default: null
    },
    strengths: {
      type: String,
      default: ''
    },
    weaknesses: {
      type: String,
      default: ''
    },
    recommendation: {
      type: String,
      enum: ['strong_hire', 'hire', 'maybe', 'no_hire', null],
      default: null
    },
    comments: {
      type: String,
      default: ''
    },
    submittedAt: {
      type: Date,
      default: null
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  recordingUrl: {
    type: String,
    default: null
  },
  startedAt: {
    type: Date,
    default: null
  },
  endedAt: {
    type: Date,
    default: null
  },
  remindersSent: {
    type: [Date],
    default: []
  },
  cancelledAt: {
    type: Date,
    default: null
  },
  cancelledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  cancellationReason: {
    type: String,
    default: ''
  }
}, { timestamps: true });

// Indexes for efficient queries
interviewSchema.index({ candidateId: 1, scheduledAt: 1 });
interviewSchema.index({ interviewerId: 1, scheduledAt: 1 });
interviewSchema.index({ status: 1, scheduledAt: 1 });
interviewSchema.index({ applicationId: 1 });

// Generate unique meeting ID before saving
interviewSchema.pre('save', async function(next) {
  if (!this.meetingId && this.location === 'online') {
    // Generate unique meeting ID (e.g., using timestamp + random string)
    const timestamp = Date.now().toString(36);
    const randomStr = Math.random().toString(36).substring(2, 8);
    this.meetingId = `${timestamp}-${randomStr}`.toUpperCase();
    
    // Generate simple password
    if (!this.meetingPassword) {
      this.meetingPassword = Math.random().toString(36).substring(2, 6).toUpperCase();
    }
  }
  next();
});

// Virtual for interview duration in hours
interviewSchema.virtual('durationHours').get(function() {
  return this.duration / 60;
});

// Method to check if interview is upcoming
interviewSchema.methods.isUpcoming = function() {
  return this.status === 'scheduled' && new Date(this.scheduledAt) > new Date();
};

// Method to check if interview is in progress
interviewSchema.methods.isInProgress = function() {
  const now = new Date();
  const start = new Date(this.scheduledAt);
  const end = new Date(start.getTime() + this.duration * 60000);
  return this.status === 'in_progress' || (now >= start && now <= end && this.status === 'scheduled');
};

const Interview = mongoose.model('Interview', interviewSchema);

export default Interview;




