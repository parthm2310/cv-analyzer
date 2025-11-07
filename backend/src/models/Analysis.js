import mongoose from 'mongoose';

const analysisSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  resumeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Resume',
    required: true
  },
  jobDescription: {
    type: String,
    required: true
  },
  jdKeywords: [{
    type: String
  }],
  matchScore: {
    type: Number,
    required: true,
    min: 0,
    max: 100
  },
  matchedKeywords: [{
    type: String
  }],
  missingKeywords: [{
    type: String
  }],
  recommendations: [{
    type: String
  }],
  skillsMatch: {
    matched: [String],
    missing: [String]
  },
  analyzedAt: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('Analysis', analysisSchema);
