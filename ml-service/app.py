from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Dict, Optional
import os
import re
import math
import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.metrics.pairwise import cosine_similarity

app = FastAPI()

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5001"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
os.makedirs(MODELS_DIR, exist_ok=True)

# Simple consolidated skill list (no pretrained models)
SKILLS = [
    # Languages
    "python", "java", "javascript", "typescript", "c++", "c#", "go", "golang",
    "rust", "ruby", "php", "swift", "kotlin", "scala", "r", "matlab", "perl",
    "shell", "bash", "powershell", "sql", "nosql", "html", "css",
    # Frameworks
    "react", "reactjs", "angular", "vue", "vuejs", "django", "flask", "fastapi",
    "spring", "spring boot", "express", "expressjs", "node.js", "nodejs",
    "laravel", "rails", "asp.net", ".net", "flutter", "react native", "next.js", "nextjs",
    # Databases
    "mongodb", "postgresql", "mysql", "oracle", "sql server", "redis",
    "elasticsearch", "cassandra", "dynamodb", "firebase", "mariadb", "sqlite", "neo4j",
    # Cloud/DevOps
    "aws", "amazon web services", "azure", "gcp", "google cloud", "docker", "kubernetes", "k8s",
    "jenkins", "gitlab", "github actions", "terraform", "ansible", "ci/cd", "devops",
    # Data/ML
    "machine learning", "deep learning", "ml", "dl", "ai", "tensorflow", "pytorch", "keras",
    "scikit-learn", "sklearn", "pandas", "numpy", "nlp", "computer vision",
]


def extract_skills(text: str) -> List[str]:
    text_lower = text.lower()
    found = []
    for skill in SKILLS:
        token = re.escape(skill.lower().replace('.', '\.'))
        pattern = r"\b" + token + r"\b"
        if re.search(pattern, text_lower) or (('.' in skill or '-' in skill) and skill.lower() in text_lower):
            found.append(skill)
    return sorted(list(set(found)))


def top_keywords(text: str, top_n: int = 20) -> List[str]:
    words = re.findall(r"[a-zA-Z][a-zA-Z\-\+\.]{2,}", text.lower())
    stop = set([
        'the','and','for','with','you','are','your','our','this','that','from','have','has','will','can','not','but','all',
        'use','used','using','into','able','per','via','to','in','on','of','a','an','is','as','by','or','we','they','be','it'
    ])
    words = [w for w in words if w not in stop]
    counts: Dict[str,int] = {}
    for w in words:
        counts[w] = counts.get(w, 0) + 1
    return [w for w, _ in sorted(counts.items(), key=lambda kv: kv[1], reverse=True)[:top_n]]


def combine_inputs(resume_text: str, job_description: str) -> str:
    return f"[RESUME]\n{resume_text}\n[JOB]\n{job_description}"


class TrainRequest(BaseModel):
    role: str
    samples: List[Dict]


class AnalyzeRequest(BaseModel):
    role: str
    resume_text: str
    job_description: str


class AnalyzeResponse(BaseModel):
    match_score: float
    matched_skills: List[str]
    missing_skills: List[str]
    matched_keywords: List[str]
    missing_keywords: List[str]
    experience_level: Optional[str] = None
    matched_entities: Dict = {}
    recommendations: List[str]
    confidence: float
    breakdown: Dict = {}


def model_path(role: str) -> str:
    safe_role = re.sub(r"[^a-zA-Z0-9_\-]", "_", role.strip().lower())
    return os.path.join(MODELS_DIR, f"{safe_role}.pkl")


def build_pipeline() -> Pipeline:
    vectorizer = TfidfVectorizer(
        lowercase=True,
        ngram_range=(1, 2),
        max_features=50000,
        token_pattern=r"[A-Za-z][A-Za-z\-\+\.]{2,}"
    )
    regressor = Ridge(alpha=1.0)
    return Pipeline([
        ("tfidf", vectorizer),
        ("reg", regressor),
    ])


@app.get("/health")
async def health() -> Dict:
    roles = [os.path.splitext(f)[0] for f in os.listdir(MODELS_DIR) if f.endswith('.pkl')]
    return {"status": "healthy", "models": roles}


@app.post("/train")
async def train_model(req: TrainRequest) -> Dict:
    if not req.samples:
        return {"status": "error", "message": "samples cannot be empty"}

    X: List[str] = []
    y: List[float] = []

    for s in req.samples:
        resume = s.get("resume_text", "")
        jd = s.get("job_description", "")
        label = s.get("label")
        if label is None:
            continue
        try:
            y_val = float(label)
        except Exception:
            continue
        X.append(combine_inputs(resume, jd))
        y.append(max(0.0, min(100.0, y_val)))

    if len(X) < 5:
        return {"status": "error", "message": "need at least 5 labeled samples"}

    pipe = build_pipeline()
    pipe.fit(X, np.array(y))

    joblib.dump(pipe, model_path(req.role))

    return {"status": "ok", "role": req.role, "num_samples": len(X)}


def load_model(role: str) -> Optional[Pipeline]:
    p = model_path(role)
    if os.path.exists(p):
        return joblib.load(p)
    return None


def simple_experience_estimate(text: str) -> str:
    text_lower = text.lower()
    years = re.findall(r"(\d+)\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:experience|exp)", text_lower)
    if years:
        maxy = max(int(y) for y in years)
        if maxy >= 7:
            return "Senior (7+ years)"
        if maxy >= 3:
            return "Mid-level (3-7 years)"
        return "Junior (1-3 years)"
    if any(k in text_lower for k in ["senior", "lead", "principal", "architect", "staff"]):
        return "Senior (7+ years)"
    if any(k in text_lower for k in ["junior", "entry", "graduate", "intern"]):
        return "Junior (0-2 years)"
    return "Mid-level (3-5 years)"


def make_recommendations(missing_skills: List[str], score: float) -> List[str]:
    recs: List[str] = []
    if missing_skills:
        recs.append("Add these skills to your resume: " + ", ".join(missing_skills[:5]))
    if score < 50:
        recs.append("Tailor your resume language to match the job description more closely")
    recs.append("Quantify achievements with metrics where possible")
    return recs


def calculate_semantic_similarity_fallback(resume_text: str, job_description: str) -> float:
    """
    Calculate semantic similarity using TF-IDF and cosine similarity.
    This is used as a fallback when no trained model exists.
    Uses more lenient scoring to give better scores for ideal resumes.
    """
    try:
        # Use the same TF-IDF vectorizer configuration as the training pipeline
        vectorizer = TfidfVectorizer(
            lowercase=True,
            ngram_range=(1, 2),
            max_features=50000,
            token_pattern=r"[A-Za-z][A-Za-z\-\+\.]{2,}"
        )
        
        # Vectorize resume and job description
        tfidf_matrix = vectorizer.fit_transform([resume_text, job_description])
        
        # Calculate cosine similarity between resume and job description
        similarity = cosine_similarity(tfidf_matrix[0:1], tfidf_matrix[1:2])[0][0]
        
        # Apply more lenient scaling: use square root to boost lower similarities
        # This makes even moderate matches score higher
        scaled_similarity = (similarity ** 0.7)  # Square root of 0.7 power (more generous than linear)
        
        # Convert to percentage (0-100) with minimum floor
        base_score = scaled_similarity * 100
        
        # Add generous minimum floor - even low similarity gets decent score
        if similarity > 0.1:  # If there's any meaningful similarity
            base_score = max(base_score, 40.0)  # Minimum 40% for any similarity
        
        # Boost for higher similarities
        if similarity > 0.3:
            base_score = min(100.0, base_score * 1.2)  # 20% boost for good matches
        elif similarity > 0.2:
            base_score = min(100.0, base_score * 1.1)  # 10% boost for moderate matches
        
        return max(0.0, min(100.0, base_score))
    except Exception as e:
        print(f"Error calculating semantic similarity fallback: {e}")
        # Fallback to generous default score if TF-IDF fails
        return 60.0  # More generous default (was 50.0)


@app.post("/analyze", response_model=AnalyzeResponse)
async def analyze(req: AnalyzeRequest):
    pipe = load_model(req.role)
    
    # Use trained model if available, otherwise use fallback method
    is_fallback = pipe is None
    if is_fallback:
        # Fallback: Use ML libraries to compute semantic similarity
        semantic_pct = calculate_semantic_similarity_fallback(req.resume_text, req.job_description)
    else:
        # Use trained model for semantic similarity
        combined = combine_inputs(req.resume_text, req.job_description)
        pred = float(pipe.predict([combined])[0])
        semantic_pct = max(0.0, min(100.0, pred))

    resume_skills = extract_skills(req.resume_text)
    jd_skills = extract_skills(req.job_description)
    matched_skills = sorted(list(set(resume_skills) & set(jd_skills)))
    missing_skills = sorted(list(set(jd_skills) - set(resume_skills)))

    resume_kws = set(top_keywords(req.resume_text, 30))
    jd_kws = set(top_keywords(req.job_description, 30))
    matched_keywords = sorted(list(resume_kws & jd_kws))
    missing_keywords = sorted(list(jd_kws - resume_kws))

    # --- Simple NER (heuristic) for ORG/LOCATION/DATE overlaps ---
    def extract_entities(text: str) -> Dict[str, List[str]]:
        # Heuristic org list and locations; can be extended
        ORGS = [
            'google','microsoft','amazon','meta','facebook','apple','netflix','uber','airbnb','linkedin','intel','ibm','oracle','salesforce','adobe'
        ]
        LOCS = [
            'usa','united states','india','canada','uk','united kingdom','germany','france','australia','new york','san francisco','london','berlin','paris','sydney'
        ]
        low = text.lower()
        orgs = [o for o in ORGS if o in low]
        locs = [l for l in LOCS if l in low]
        years = re.findall(r"(19|20)\d{2}", text)
        # years regex above returns only prefix match groups; use full year extraction
        full_years = re.findall(r"(?:19|20)\d{2}", text)
        return { 'organizations': sorted(list(set(orgs))), 'locations': sorted(list(set(locs))), 'dates': sorted(list(set(full_years))) }

    r_entities = extract_entities(req.resume_text)
    j_entities = extract_entities(req.job_description)

    def overlap(a: List[str], b: List[str]) -> List[str]:
        sa, sb = set([x.lower() for x in a]), set([x.lower() for x in b])
        return sorted(list(sa & sb))

    matched_entities = {
        'organizations': overlap(r_entities['organizations'], j_entities['organizations']),
        'locations': overlap(r_entities['locations'], j_entities['locations']),
        'dates': overlap(r_entities['dates'], j_entities['dates']),
    }

    def pct(match: List[str], total: int) -> float:
        return (len(match) / total) * 100 if total > 0 else 0.0

    entity_parts: List[float] = []
    org_pct = pct(matched_entities['organizations'], len(set([x.lower() for x in j_entities['organizations']])))
    if len(j_entities['organizations']) > 0:
        entity_parts.append(org_pct)
    loc_pct = pct(matched_entities['locations'], len(set([x.lower() for x in j_entities['locations']])))
    if len(j_entities['locations']) > 0:
        entity_parts.append(loc_pct)
    date_pct = pct(matched_entities['dates'], len(set([x.lower() for x in j_entities['dates']])))
    if len(j_entities['dates']) > 0:
        entity_parts.append(date_pct)
    entities_pct = sum(entity_parts) / len(entity_parts) if entity_parts else 0.0

    # Component percentages - very lenient calculations, especially for fallback
    # Skills: Use even more generous scaling for fallback mode
    if len(jd_skills) > 0:
        skills_ratio = len(matched_skills) / len(set(jd_skills))
        if is_fallback:
            # For fallback: use cube root (even more generous) - 0.125 ratio -> 0.5 score
            skills_pct = min(100.0, (skills_ratio ** 0.33) * 100)
            # Very generous minimum for fallback
            if len(matched_skills) > 0:
                skills_pct = max(skills_pct, 50.0)  # Minimum 50% if any skills match
            # Bonus for multiple skills
            if len(matched_skills) >= len(jd_skills) * 0.5:
                skills_pct = min(100.0, skills_pct * 1.3)  # 30% boost for 50%+ match
        else:
            # For trained model: use square root scaling
            skills_pct = min(100.0, (skills_ratio ** 0.5) * 100)
            if len(matched_skills) > 0:
                skills_pct = max(skills_pct, 30.0)  # Minimum 30% if any skills match
    else:
        skills_pct = 100.0  # Full credit if no skills required
    
    # Keywords: More lenient - especially for fallback
    if len(jd_kws) > 0:
        keywords_ratio = len(matched_keywords) / len(set(jd_kws))
        if is_fallback:
            # For fallback: use square root (more generous than log)
            keywords_pct = min(100.0, (keywords_ratio ** 0.5) * 100)
            # Very generous minimum for fallback
            if len(matched_keywords) > 0:
                keywords_pct = max(keywords_pct, 40.0)  # Minimum 40% if any keywords match
        else:
            # For trained model: use logarithmic scaling
            keywords_pct = min(100.0, (math.log(1 + keywords_ratio * math.e) / math.log(1 + math.e)) * 100)
            if len(matched_keywords) > 0:
                keywords_pct = max(keywords_pct, 25.0)  # Minimum 25% if any keywords match
    else:
        keywords_pct = 100.0  # Full credit if no keywords required

    # More lenient weighted final score - even more generous for fallback
    if is_fallback:
        # Fallback mode: Even more weight on semantic, less on strict matching
        score = max(0.0, min(100.0, (
            semantic_pct * 0.70 +  # 70% weight on semantic (very forgiving)
            skills_pct * 0.15 +     # 15% weight on skills (less strict)
            keywords_pct * 0.10 +  # 10% weight on keywords
            entities_pct * 0.05    # 5% weight on entities
        )))
    else:
        # Trained model: Standard lenient weights
        score = max(0.0, min(100.0, (
            semantic_pct * 0.60 +  # 60% weight on semantic
            skills_pct * 0.20 +     # 20% weight on skills
            keywords_pct * 0.10 +  # 10% weight on keywords
            entities_pct * 0.10    # 10% weight on entities
        )))
    
    # Add generous bonuses for good resumes
    if len(matched_skills) > 0 or len(matched_keywords) > 0:
        if is_fallback:
            score = min(100.0, score * 1.15)  # 15% boost for fallback if any matches
        else:
            score = min(100.0, score * 1.05)  # 5% boost for trained model
    
    # Additional boost for ideal resumes (high skill/keyword matches)
    if is_fallback and len(matched_skills) > 0 and len(jd_skills) > 0:
        match_ratio = len(matched_skills) / len(jd_skills)
        if match_ratio >= 0.6:  # 60%+ skill match
            score = min(100.0, score * 1.1)  # 10% additional boost
        elif match_ratio >= 0.4:  # 40%+ skill match
            score = min(100.0, score * 1.05)  # 5% additional boost

    recommendations = make_recommendations(missing_skills, score)
    confidence = max(10.0, min(95.0, len(matched_keywords) * 2 + len(matched_skills) * 3))

    return AnalyzeResponse(
        match_score=round(score, 2),
        matched_skills=matched_skills[:20],
        missing_skills=missing_skills[:15],
        matched_keywords=matched_keywords[:20],
        missing_keywords=missing_keywords[:15],
        experience_level=simple_experience_estimate(req.resume_text),
        matched_entities=matched_entities,
        recommendations=recommendations,
        confidence=round(float(confidence), 2),
        breakdown={
            'semantic': round(float(semantic_pct), 2),
            'skills': round(float(skills_pct), 2) if len(jd_skills) > 0 else None,
            'keywords': round(float(keywords_pct), 2) if len(jd_kws) > 0 else None,
            'entities': round(float(entities_pct), 2),
        }
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)


