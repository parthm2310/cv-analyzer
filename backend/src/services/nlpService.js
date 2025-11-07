import { createRequire } from 'module';
import { removeStopwords } from 'stopword';
import compromise from 'compromise';

const require = createRequire(import.meta.url);
const natural = require('natural');

const tokenizer = new natural.WordTokenizer();
const TfIdf = natural.TfIdf;

// Extract keywords from text using TF-IDF
export const extractKeywords = (text, topN = 20) => {
  try {
    const tfidf = new TfIdf();
    tfidf.addDocument(text.toLowerCase());

    const keywords = [];
    tfidf.listTerms(0).slice(0, topN).forEach(item => {
      if (item.term.length > 2) {
        keywords.push(item.term);
      }
    });

    return keywords;
  } catch (error) {
    console.error('Error extracting keywords:', error);
    return [];
  }
};

// Extract skills from text
export const extractSkills = (text) => {
  const commonSkills = [
    'javascript', 'python', 'java', 'react', 'node.js', 'angular', 'vue',
    'html', 'css', 'sql', 'mongodb', 'postgresql', 'mysql', 'aws', 'azure',
    'docker', 'kubernetes', 'git', 'agile', 'scrum', 'machine learning',
    'data science', 'tensorflow', 'pytorch', 'spring boot', 'express',
    'restful', 'api', 'microservices', 'ci/cd', 'jenkins', 'typescript',
    'c++', 'c#', 'php', 'ruby', 'go', 'rust', 'swift', 'kotlin', 'flutter',
    'django', 'flask', 'laravel', 'redux', 'graphql', 'elasticsearch',
    'redis', 'nginx', 'apache', 'linux', 'bash', 'powershell'
  ];

  const textLower = text.toLowerCase();
  const foundSkills = commonSkills.filter(skill =>
    textLower.includes(skill.toLowerCase())
  );

  return [...new Set(foundSkills)];
};

// Extract entities (organizations, dates, etc.)
export const extractEntities = (text) => {
  const doc = compromise(text);

  const organizations = (doc.organizations && typeof doc.organizations === 'function')
    ? doc.organizations().out('array')
    : [];
  const locations = (doc.places && typeof doc.places === 'function')
    ? doc.places().out('array')
    : [];
  const dates = (doc.dates && typeof doc.dates === 'function')
    ? doc.dates().out('array')
    : [];
  const people = (doc.people && typeof doc.people === 'function')
    ? doc.people().out('array')
    : [];

  return {
    organizations,
    locations,
    dates,
    people
  };
};

// Match entities between resume and job description and compute percentage
export const matchEntities = (resumeText, jobDescText) => {
  const r = extractEntities(resumeText);
  const j = extractEntities(jobDescText);

  const toSet = (arr) => new Set((arr || []).map(x => String(x).toLowerCase()));

  const rOrg = toSet(r.organizations);
  const jOrg = toSet(j.organizations);
  const matchedOrg = [...rOrg].filter(x => jOrg.has(x));
  const orgPct = jOrg.size > 0 ? (matchedOrg.length / jOrg.size) * 100 : 0;

  const rLoc = toSet(r.locations);
  const jLoc = toSet(j.locations);
  const matchedLoc = [...rLoc].filter(x => jLoc.has(x));
  const locPct = jLoc.size > 0 ? (matchedLoc.length / jLoc.size) * 100 : 0;

  // Dates: intersect normalized years found in texts
  const yearRegex = /(19|20)\d{2}/g;
  const rYears = new Set((String(resumeText).match(yearRegex) || []).map(String));
  const jYears = new Set((String(jobDescText).match(yearRegex) || []).map(String));
  const matchedYears = [...rYears].filter(x => jYears.has(x));
  const datePct = jYears.size > 0 ? (matchedYears.length / jYears.size) * 100 : 0;

  const matchedEntities = {
    organizations: matchedOrg,
    locations: matchedLoc,
    dates: matchedYears
  };

  // Aggregate entity match percentage as average of available components
  const parts = [];
  if (jOrg.size > 0) parts.push(orgPct);
  if (jLoc.size > 0) parts.push(locPct);
  if (jYears.size > 0) parts.push(datePct);
  const entityMatchPercentage = parts.length > 0 ? parts.reduce((a, b) => a + b, 0) / parts.length : 0;

  return { matchedEntities, entityMatchPercentage };
};

// Calculate text similarity using Jaccard similarity
export const calculateSimilarity = (text1, text2) => {
  const tokens1 = new Set(tokenizer.tokenize(text1.toLowerCase()));
  const tokens2 = new Set(tokenizer.tokenize(text2.toLowerCase()));

  const intersection = new Set([...tokens1].filter(x => tokens2.has(x)));
  const union = new Set([...tokens1, ...tokens2]);

  return (intersection.size / union.size) * 100;
};

// Match keywords between resume and job description
export const matchKeywords = (resumeText, jobDescText) => {
  const resumeKeywords = new Set(extractKeywords(resumeText, 30));
  const jdKeywords = new Set(extractKeywords(jobDescText, 30));

  const matched = [...resumeKeywords].filter(kw => jdKeywords.has(kw));
  const missing = [...jdKeywords].filter(kw => !resumeKeywords.has(kw));

  return {
    matched,
    missing,
    matchPercentage: (matched.length / jdKeywords.size) * 100
  };
};

// Calculate match score
export const calculateMatchScore = (resumeText, jobDescText) => {
  try {
    // Get keyword match
    const keywordMatch = matchKeywords(resumeText, jobDescText);

    // Get skills match
    const resumeSkills = new Set(extractSkills(resumeText));
    const jdSkills = new Set(extractSkills(jobDescText));
    const matchedSkills = [...resumeSkills].filter(skill => jdSkills.has(skill));
    const skillMatchPercentage = jdSkills.size > 0
      ? (matchedSkills.length / jdSkills.size) * 100
      : 0;

    // Calculate text similarity
    const textSimilarity = calculateSimilarity(resumeText, jobDescText);

    // Entities overlap
    const { entityMatchPercentage } = matchEntities(resumeText, jobDescText);

    // Weighted average score
    // Basic NLP weights (Semantics 20%, Skills 35%, Keywords 30%, Entities 15%)
    const finalScore = (
      keywordMatch.matchPercentage * 0.30 +
      skillMatchPercentage * 0.35 +
      textSimilarity * 0.20 +
      entityMatchPercentage * 0.15
    );

    return Math.min(Math.round(finalScore), 100);
  } catch (error) {
    console.error('Error calculating match score:', error);
    return 0;
  }
};

// Generate recommendations
export const generateRecommendations = (matched, missing, missingSkills) => {
  const recommendations = [];

  if (missing.length > 0) {
    recommendations.push(`Add these keywords to your resume: ${missing.slice(0, 5).join(', ')}`);
  }

  if (missingSkills.length > 0) {
    recommendations.push(`Consider highlighting these skills: ${missingSkills.slice(0, 5).join(', ')}`);
  }

  if (matched.length < 5) {
    recommendations.push('Tailor your resume more closely to the job description');
  }

  recommendations.push('Use action verbs and quantify your achievements');
  recommendations.push('Ensure your resume format is ATS-friendly');

  return recommendations;
};
