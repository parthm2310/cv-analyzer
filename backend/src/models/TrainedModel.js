import mongoose from 'mongoose';

const trainedModelSchema = new mongoose.Schema({
  company: {
    type: String,
    required: true,
    index: true,
    trim: true
  },
  jobRole: {
    type: String,
    required: true,
    index: true,
    trim: true
  },
  // Combined index for company+role uniqueness
  companyRole: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  trainedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  modelPath: {
    type: String,
    default: ''
  },
  trainingSamples: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['training', 'completed', 'failed'],
    default: 'training'
  },
  accuracy: {
    type: Number,
    default: 0
  },
  trainedAt: {
    type: Date,
    default: Date.now
  },
  lastUsed: {
    type: Date
  },
  usageCount: {
    type: Number,
    default: 0
  }
});

// Create compound index
trainedModelSchema.index({ company: 1, jobRole: 1 }, { unique: true });

// Pre-save hook to create companyRole string
trainedModelSchema.pre('save', function(next) {
  if (this.company && this.jobRole) {
    this.companyRole = `${this.company.toLowerCase().trim()}_${this.jobRole.toLowerCase().trim()}`;
  }
  next();
});

export default mongoose.model('TrainedModel', trainedModelSchema);

