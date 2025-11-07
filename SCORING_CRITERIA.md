# CV Analysis Scoring Criteria

This document describes each scoring criterion used in the CV Analyzer system to calculate the match score between a resume and a job description.

## Overview

The final match score is calculated using a weighted combination of four main criteria:
1. **Semantic Similarity** (60-70% weight)
2. **Skills Match** (15-20% weight)
3. **Keywords Match** (10% weight)
4. **Entities Match** (5-10% weight)

The system uses different scoring methods depending on whether a trained model exists for the specific job role:
- **Trained Model Mode**: Uses HR-trained Ridge regression model for semantic similarity
- **Fallback Mode**: Uses TF-IDF + Cosine Similarity for semantic similarity (more lenient)

---

## 1. Semantic Similarity (Primary Criterion)

**Weight**: 
- **Fallback Mode**: 70% of final score
- **Trained Model Mode**: 60% of final score

### Purpose
Measures the overall thematic and contextual alignment between the resume and job description, not just keyword matching.

### Calculation Methods

#### A. Trained Model Mode (When HR has trained a model)
- Uses a **Ridge Regression** model trained on HR-labeled examples
- Input: Combined resume and job description text
- Output: Direct prediction score (0-100)
- More accurate as it learns from company-specific HR feedback

#### B. Fallback Mode (When no trained model exists)
Uses **TF-IDF Vectorization + Cosine Similarity**:

1. **Text Vectorization**:
   - Converts resume and job description into numerical vectors
   - Uses TF-IDF (Term Frequency-Inverse Document Frequency)
   - Configuration:
     - N-gram range: (1, 2) - captures single words and phrases
     - Max features: 50,000
     - Token pattern: Words with 2+ characters

2. **Similarity Calculation**:
   - Calculates cosine similarity between vectors (0.0 to 1.0)
   - Applies **power scaling** (`similarity ** 0.7`) to boost lower similarities
   - Converts to percentage (0-100)

3. **Lenient Adjustments**:
   - **Minimum Floor**: If similarity > 0.1, ensures at least 40% score
   - **Progressive Boosts**:
     - Similarity > 0.3: +20% boost
     - Similarity > 0.2: +10% boost
   - **Default Score**: 60% if calculation fails

### Example
- Resume mentions "software development" and job requires "application programming"
- Even without exact keyword match, semantic similarity recognizes the relationship
- Score: 65-75% (depending on overall context match)

---

## 2. Skills Match

**Weight**: 
- **Fallback Mode**: 15% of final score
- **Trained Model Mode**: 20% of final score

### Purpose
Evaluates how many required technical skills from the job description are present in the resume.

### Skill Extraction
The system recognizes 50+ technical skills including:
- **Programming Languages**: Python, Java, JavaScript, TypeScript, C++, C#, Go, Rust, etc.
- **Frameworks**: React, Angular, Vue, Django, Flask, Spring Boot, Express, etc.
- **Databases**: MongoDB, PostgreSQL, MySQL, Redis, etc.
- **Cloud/DevOps**: AWS, Azure, Docker, Kubernetes, CI/CD, etc.
- **Data/ML**: TensorFlow, PyTorch, Machine Learning, etc.

### Calculation

#### A. Fallback Mode (More Lenient)
1. **Ratio Calculation**: `matched_skills / required_skills`
2. **Cube Root Scaling**: `(ratio ** 0.33) * 100`
   - Example: 12.5% match ratio → 50% score
   - Makes partial matches much more generous
3. **Minimum Floor**: 50% if any skills match
4. **Bonus Boost**: 
   - If 50%+ of required skills match: +30% boost

#### B. Trained Model Mode
1. **Ratio Calculation**: `matched_skills / required_skills`
2. **Square Root Scaling**: `(ratio ** 0.5) * 100`
   - Example: 25% match ratio → 50% score
3. **Minimum Floor**: 30% if any skills match

### Special Cases
- **No Skills Required**: Full credit (100%) if job description has no specific skills

### Example
- Job requires: [Python, React, AWS, Docker]
- Resume has: [Python, React]
- Match ratio: 2/4 = 50%
- **Fallback**: (0.5^0.33) * 100 = ~79% → with 30% boost = ~100%
- **Trained**: (0.5^0.5) * 100 = ~71% → with 30% minimum = 71%

---

## 3. Keywords Match

**Weight**: 10% of final score (both modes)

### Purpose
Measures overlap of important domain-specific keywords between resume and job description.

### Keyword Extraction
1. Extracts top 30 most frequent words from each text
2. Filters out common stop words (the, and, for, with, etc.)
3. Focuses on meaningful terms (2+ characters)
4. Case-insensitive matching

### Calculation

#### A. Fallback Mode (More Lenient)
1. **Ratio Calculation**: `matched_keywords / job_keywords`
2. **Square Root Scaling**: `(ratio ** 0.5) * 100`
   - Example: 25% match ratio → 50% score
3. **Minimum Floor**: 40% if any keywords match

#### B. Trained Model Mode
1. **Ratio Calculation**: `matched_keywords / job_keywords`
2. **Logarithmic Scaling**: `ln(1 + ratio*e) / ln(1+e) * 100`
   - More gradual curve, less generous than square root
3. **Minimum Floor**: 25% if any keywords match

### Special Cases
- **No Keywords**: Full credit (100%) if job description has no extractable keywords

### Example
- Job keywords: [agile, scrum, microservices, api, restful]
- Resume keywords: [agile, api, restful]
- Match ratio: 3/5 = 60%
- **Fallback**: (0.6^0.5) * 100 = ~77% → with 40% minimum = 77%
- **Trained**: Logarithmic calculation ≈ 70% → with 25% minimum = 70%

---

## 4. Entities Match

**Weight**: 
- **Fallback Mode**: 5% of final score
- **Trained Model Mode**: 10% of final score

### Purpose
Evaluates overlap of named entities: organizations, locations, and dates.

### Entity Extraction

#### Organizations
Recognizes major tech companies:
- Google, Microsoft, Amazon, Meta, Facebook, Apple, Netflix, Uber, Airbnb, LinkedIn, Intel, IBM, Oracle, Salesforce, Adobe

#### Locations
Recognizes countries and major cities:
- USA, United States, India, Canada, UK, United Kingdom, Germany, France, Australia
- New York, San Francisco, London, Berlin, Paris, Sydney

#### Dates
Extracts years (1900-2099) mentioned in the text

### Calculation
1. **Individual Percentages**:
   - Organization match % = `matched_orgs / job_orgs * 100`
   - Location match % = `matched_locations / job_locations * 100`
   - Date match % = `matched_dates / job_dates * 100`

2. **Aggregate Score**:
   - Average of all available entity types
   - Only includes entity types that exist in job description
   - If no entities in job description: 0% (no penalty)

### Example
- Job mentions: "Google", "San Francisco", "2020-2023"
- Resume mentions: "Google", "San Francisco"
- Organization: 1/1 = 100%
- Location: 1/1 = 100%
- Date: 0/1 = 0%
- Average: (100 + 100 + 0) / 3 = 66.7%

---

## Final Score Calculation

### Step 1: Weighted Combination

#### Fallback Mode:
```
score = (semantic * 0.70) + (skills * 0.15) + (keywords * 0.10) + (entities * 0.05)
```

#### Trained Model Mode:
```
score = (semantic * 0.60) + (skills * 0.20) + (keywords * 0.10) + (entities * 0.10)
```

### Step 2: Bonus Boosts

#### Base Boost (if any matches exist):
- **Fallback**: +15% boost
- **Trained**: +5% boost

#### Ideal Resume Boost (Fallback only):
- **60%+ skill match**: +10% additional boost
- **40%+ skill match**: +5% additional boost

### Step 3: Final Normalization
- Ensures score is between 0 and 100
- `min(100.0, max(0.0, final_score))`

---

## Example Calculation

### Scenario: Fallback Mode
- **Semantic Similarity**: 65%
- **Skills Match**: 3 out of 5 required (60% match)
  - Cube root: (0.6^0.33) * 100 = 84%
  - With 30% boost for 50%+ match: 84% * 1.3 = 100%
- **Keywords Match**: 4 out of 8 (50% match)
  - Square root: (0.5^0.5) * 100 = 71%
  - With 40% minimum: 71%
- **Entities Match**: 66.7%

**Weighted Score**:
```
(65 * 0.70) + (100 * 0.15) + (71 * 0.10) + (66.7 * 0.05)
= 45.5 + 15 + 7.1 + 3.3
= 70.9
```

**With Bonuses**:
- Base boost (15%): 70.9 * 1.15 = 81.5
- Ideal resume boost (60%+ skills): 81.5 * 1.10 = 89.7

**Final Score: 89.7%**

---

## Score Interpretation

- **80-100%**: Excellent match, strong candidate
- **60-79%**: Good match, minor gaps acceptable
- **40-59%**: Moderate match, some significant gaps
- **0-39%**: Poor match, major gaps in requirements

---

## Key Differences: Fallback vs Trained Model

| Aspect | Fallback Mode | Trained Model Mode |
|--------|---------------|-------------------|
| **Semantic Weight** | 70% | 60% |
| **Skills Weight** | 15% | 20% |
| **Skills Scaling** | Cube root (more generous) | Square root |
| **Skills Minimum** | 50% | 30% |
| **Keywords Scaling** | Square root | Logarithmic |
| **Keywords Minimum** | 40% | 25% |
| **Base Boost** | 15% | 5% |
| **Ideal Resume Boost** | Yes (up to 10%) | No |

The fallback mode is designed to be more lenient and give better scores to candidates, especially when HR hasn't trained a model for the specific role.

