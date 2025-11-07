"""Test script to debug skill and keyword extraction"""

import re
from collections import Counter
import spacy

# Load spacy model
nlp = spacy.load("en_core_web_sm")

# Sample job description
jd_text = """
Senior Software Engineer

We're looking for an experienced developer to join our engineering team.
You'll be working with Python, JavaScript, and React to build scalable
web applications. Must have strong experience in database design (MongoDB,
PostgreSQL) and cloud platforms (AWS).

The ideal candidate has excellent problem-solving skills and can work
collaboratively in an agile environment.
"""

# Test keyword extraction
def extract_keywords(text, top_n=20):
    doc = nlp(text.lower())
    keywords = []
    for token in doc:
        if token.pos_ in ['NOUN', 'PROPN', 'ADJ'] and not token.is_stop and len(token.text) > 2:
            keywords.append(token.text)

    keyword_counts = Counter(keywords)
    return [kw for kw, _ in keyword_counts.most_common(top_n)]

# Test skill extraction
SKILL_DATABASE = {
    "programming_languages": [
        "python", "java", "javascript", "typescript", "c++", "c#", "go", "golang",
        "rust", "ruby", "php", "swift", "kotlin", "scala", "r", "matlab", "perl",
        "shell", "bash", "powershell", "sql", "nosql", "html", "css"
    ],
    "frameworks": [
        "react", "reactjs", "angular", "vue", "vuejs", "django", "flask", "fastapi",
        "spring", "spring boot", "express", "expressjs", "node.js", "nodejs",
        "laravel", "rails", "ruby on rails", "asp.net", ".net", "flutter",
        "react native", "xamarin", "next.js", "nextjs", "nuxt", "svelte"
    ],
    "databases": [
        "mongodb", "postgresql", "mysql", "oracle", "sql server", "redis",
        "elasticsearch", "cassandra", "dynamodb", "firebase", "supabase",
        "mariadb", "sqlite", "neo4j", "couchdb"
    ],
    "cloud_devops": [
        "aws", "amazon web services", "azure", "gcp", "google cloud",
        "docker", "kubernetes", "k8s", "jenkins", "gitlab", "github actions",
        "circleci", "terraform", "ansible", "ci/cd", "devops"
    ],
    "methodologies": [
        "agile", "scrum", "kanban", "waterfall", "tdd", "test driven development",
        "bdd", "ci/cd", "microservices", "restful", "rest api", "graphql",
        "soap", "mvc", "mvvm", "design patterns"
    ]
}

ALL_SKILLS = []
for category, skills in SKILL_DATABASE.items():
    ALL_SKILLS.extend(skills)

def extract_skills(text):
    text_lower = text.lower()
    found_skills = []

    for skill in ALL_SKILLS:
        skill_pattern = skill.lower().replace('.', r'\.')
        pattern = r'\b' + re.escape(skill_pattern) + r'\b'
        if re.search(pattern, text_lower):
            found_skills.append(skill)

    for skill in ALL_SKILLS:
        if '.' in skill or '-' in skill:
            if skill.lower() in text_lower:
                found_skills.append(skill)

    return list(set(found_skills))

# Run tests
print("=" * 60)
print("TESTING KEYWORD EXTRACTION")
print("=" * 60)
keywords = extract_keywords(jd_text)
print(f"\nFound {len(keywords)} keywords:")
print(keywords)

print("\n" + "=" * 60)
print("TESTING SKILL EXTRACTION")
print("=" * 60)
skills = extract_skills(jd_text)
print(f"\nFound {len(skills)} skills:")
print(skills)

print("\n" + "=" * 60)
print("ANALYSIS")
print("=" * 60)
print(f"Keywords count: {len(keywords)}")
print(f"Skills count: {len(skills)}")
