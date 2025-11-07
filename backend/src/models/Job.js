import mongoose from 'mongoose';

const jobSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      index: true,
    },
    role: {
      type: String,
      index: true,
      default: '',
    },
    company: {
      type: String,
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
    },
    normalizedDescription: {
      type: String,
      default: '',
    },
    requirements: {
      type: [String],
      default: [],
    },
    skills: {
      type: [String],
      default: [],
    },
    category: {
      type: String,
      enum: ['Frontend', 'Backend', 'Full-Stack', 'Data Science', 'DevOps', 'Mobile', 'AI/ML', 'Other'],
      default: 'Other',
      index: true,
    },
    level: {
      type: String,
      enum: ['Junior', 'Mid', 'Senior', 'Lead'],
      default: 'Mid',
      index: true,
    },
    salary: {
      min: Number,
      max: Number,
      currency: {
        type: String,
        default: 'USD',
      },
    },
    location: String,
    jobType: {
      type: String,
      enum: ['Full-Time', 'Part-Time', 'Contract', 'Remote'],
      default: 'Full-Time',
    },
    isAiGenerated: {
      type: Boolean,
      default: false,
      index: true,
    },
    source: {
      type: String,
      enum: ['ollama-generated', 'manual', 'api', 'scraped'],
      default: 'ollama-generated',
    },
    url: String,
    views: {
      type: Number,
      default: 0,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Index for search
jobSchema.index({ title: 'text', company: 'text', description: 'text' });

const Job = mongoose.model('Job', jobSchema);

export default Job;
