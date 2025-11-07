import mongoose from 'mongoose';

const resumeSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  filename: {
    type: String,
    required: true
  },
  originalName: {
    type: String,
    required: true
  },
  extractedText: {
    type: String,
    required: true
  },
  keywords: [{
    type: String
  }],
  skills: [{
    type: String
  }],
  experience: [{
    company: String,
    position: String,
    duration: String
  }],
  education: [{
    institution: String,
    degree: String,
    year: String
  }],
  uploadedAt: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('Resume', resumeSchema);
