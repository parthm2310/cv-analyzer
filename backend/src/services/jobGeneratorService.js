import { faker } from '@faker-js/faker';
import { generateWithOllama, extractSkills } from './ollamaService.js';

const techCompanies = [
  'TechCorp Inc',
  'CloudWave Systems',
  'DataFlow Labs',
  'Innovation Hub',
  'Digital Solutions',
  'Code Masters Inc',
  'AI Innovations',
  'Web Dynamics',
  'App Factory',
  'Tech Ventures',
  'Smart Systems',
  'DevOps Pro',
  'NextGen Tech',
  'Digital Minds',
  'Code Academy',
];

const categories = ['Frontend', 'Backend', 'Full-Stack', 'Data Science', 'DevOps', 'Mobile', 'AI/ML'];
const levels = ['Junior', 'Mid', 'Senior'];
const jobTypes = ['Full-Time', 'Remote', 'Contract'];

const skillsByCategory = {
  Frontend: ['React', 'Vue.js', 'Angular', 'TypeScript', 'CSS', 'Tailwind CSS', 'Next.js'],
  Backend: ['Node.js', 'Python', 'Java', 'PostgreSQL', 'MongoDB', 'Docker', 'Express'],
  'Full-Stack': ['React', 'Node.js', 'MongoDB', 'PostgreSQL', 'Docker', 'AWS', 'Git'],
  'Data Science': ['Python', 'TensorFlow', 'Pandas', 'Scikit-learn', 'SQL', 'Jupyter', 'Matplotlib'],
  DevOps: ['Docker', 'Kubernetes', 'Jenkins', 'AWS', 'Azure', 'Terraform', 'Linux'],
  Mobile: ['React Native', 'Flutter', 'Swift', 'Kotlin', 'Firebase', 'iOS', 'Android'],
  'AI/ML': ['Python', 'TensorFlow', 'PyTorch', 'NLP', 'Deep Learning', 'OpenAI', 'LLM'],
};

/**
 * Generate a realistic job description using Ollama
 */
export const generateJobDescription = async (title, category, skills) => {
  const skillsText = skills.slice(0, 5).join(', ');

  const prompt = `Create a realistic and professional job description for a "${title}" position in the "${category}" field.
The job should require these technologies: ${skillsText}.
Make it 150-250 words, include responsibilities, required skills, and nice-to-have skills.
Format it as a clean, readable job description without headers.`;

  try {
    const description = await generateWithOllama(prompt, { numPredict: 500 });
    return description.trim();
  } catch (error) {
    console.error('Failed to generate job description:', error.message);
    // Return a basic template if Ollama fails
    return `
We are looking for a talented ${title} to join our team.

Required Skills:
${skills.slice(0, 5).join('\n')}

Responsibilities:
- Develop and maintain software applications
- Collaborate with team members
- Write clean, maintainable code
- Participate in code reviews
- Troubleshoot and debug applications

We offer competitive salary, health benefits, and professional development opportunities.
    `.trim();
  }
};

/**
 * Generate a single realistic job
 */
export const generateSingleJob = async () => {
  const category = categories[Math.floor(Math.random() * categories.length)];
  const level = levels[Math.floor(Math.random() * levels.length)];
  const baseSkills = skillsByCategory[category] || [];

  console.log(`\n📋 Generating job: ${level} position in ${category}`);

  // Randomly select 4-6 skills
  const selectedSkills = baseSkills
    .sort(() => Math.random() - 0.5)
    .slice(0, Math.floor(Math.random() * 3) + 4);

  // Generate title based on category
  const titleTemplates = {
    Frontend: ['React Developer', 'Frontend Engineer', 'UI Developer', 'Vue.js Developer'],
    Backend: ['Backend Developer', 'Node.js Developer', 'Server Engineer', 'API Developer'],
    'Full-Stack': ['Full-Stack Developer', 'Full-Stack Engineer', 'Fullstack Developer'],
    'Data Science': ['Data Scientist', 'ML Engineer', 'Data Engineer', 'AI Specialist'],
    DevOps: ['DevOps Engineer', 'Infrastructure Engineer', 'Cloud Engineer'],
    Mobile: ['Mobile Developer', 'iOS Developer', 'Android Developer', 'React Native Developer'],
    'AI/ML': ['ML Engineer', 'AI Engineer', 'NLP Engineer', 'LLM Specialist'],
  };

  const categoryTitles = titleTemplates[category] || titleTemplates['Full-Stack'];
  const baseTitle = categoryTitles[Math.floor(Math.random() * categoryTitles.length)];
  const title = `${level} ${baseTitle}`;

  // Generate salary based on level
  const salaryRanges = {
    Junior: { min: 50000, max: 80000 },
    Mid: { min: 80000, max: 120000 },
    Senior: { min: 120000, max: 180000 },
  };

  const salaryRange = salaryRanges[level];

  // Generate job description
  const description = await generateJobDescription(title, category, selectedSkills);

  // Extract skills from generated description
  let extractedSkills = selectedSkills;
  try {
    extractedSkills = await extractSkills(description);
    if (extractedSkills.length === 0) {
      extractedSkills = selectedSkills;
    }
  } catch (error) {
    console.error('Skill extraction failed, using default skills:', error.message);
    extractedSkills = selectedSkills;
  }

  return {
    title,
    company: techCompanies[Math.floor(Math.random() * techCompanies.length)],
    description,
    requirements: extractedSkills.slice(0, 6),
    skills: extractedSkills.slice(0, 8),
    category,
    level,
    salary: {
      min: salaryRange.min,
      max: salaryRange.max,
      currency: 'USD',
    },
    location: faker.location.city() + ', ' + faker.location.state({ abbreviated: true }),
    jobType: jobTypes[Math.floor(Math.random() * jobTypes.length)],
    isAiGenerated: true,
    source: 'ollama-generated',
  };
};

/**
 * Generate multiple jobs
 */
export const generateMultipleJobs = async (count = 10) => {
  const jobs = [];

  console.log(`🚀 Generating ${count} jobs with Ollama...`);

  for (let i = 0; i < count; i++) {
    try {
      console.log(`Generating job ${i + 1}/${count}...`);
      const job = await generateSingleJob();
      jobs.push(job);
      // Small delay to avoid overwhelming Ollama
      await new Promise((resolve) => setTimeout(resolve, 1000));
    } catch (error) {
      console.error(`Failed to generate job ${i + 1}:`, error.message);
      // Continue with next job
    }
  }

  console.log(`✅ Generated ${jobs.length} jobs`);
  return jobs;
};

export default {
  generateSingleJob,
  generateMultipleJobs,
  generateJobDescription,
};
