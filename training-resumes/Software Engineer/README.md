# Training Resumes for Software Engineer Role - SlideSpeak

This directory contains sample resume files for training the ML model for the **Software Engineer** position at SlideSpeak.

## Resume Files and Suggested Labels

The labels should be on a scale (typically 0-1 or 0-100), where:
- **1.0 (or 90-100)**: Excellent match - highly qualified
- **0.8-0.9 (or 80-89)**: Strong match - well qualified
- **0.6-0.7 (or 60-79)**: Good match - qualified
- **0.4-0.5 (or 40-59)**: Moderate match - somewhat qualified
- **0.2-0.3 (or 20-39)**: Weak match - limited qualifications
- **0.0-0.1 (or 0-19)**: Very weak/unrelated - not qualified

### Suggested Labels for Each Resume:

1. **resume_01_strong_match.txt** → **0.85** (Strong match)
   - Has NextJS, React, TypeScript, Python, FastAPI
   - Experience with LangChain, Llama Index, RAG
   - Vector databases (PGVector)
   - Cloud services (AWS, Azure, GCP)
   - Missing: 2D graphics/SVG (nice-to-have)

2. **resume_02_good_match.txt** → **0.70** (Good match)
   - Has NextJS, React, TypeScript, Python, FastAPI
   - PostgreSQL, SQL experience
   - AWS cloud experience
   - Missing: AI/ML, RAG, vector databases, 2D graphics

3. **resume_03_moderate_match.txt** → **0.45** (Moderate match)
   - Has React, Python (but Django/Flask, not FastAPI)
   - Basic SQL knowledge
   - Limited cloud experience
   - Missing: NextJS, TypeScript, FastAPI, AI/ML, most advanced skills

4. **resume_04_weak_match.txt** → **0.20** (Weak match)
   - Basic HTML, CSS, JavaScript
   - Basic Python knowledge
   - Entry-level skills
   - Missing: Most required skills

5. **resume_05_very_weak_match.txt** → **0.05** (Very weak/unrelated)
   - Marketing professional, not software engineer
   - No relevant technical skills
   - Completely unrelated field

6. **resume_06_excellent_match.txt** → **0.95** (Excellent match)
   - Has ALL required skills: NextJS, React, TypeScript, Python, FastAPI
   - Extensive experience with LangChain, Llama Index, RAG
   - PGVector, vector databases
   - 2D graphics, SVG, Canvas API
   - All cloud platforms (AWS, GCP, Azure)
   - Startup experience
   - Perfect match for the role

7. **resume_07_good_match_2.txt** → **0.75** (Good match)
   - Has NextJS, React, TypeScript, Python, FastAPI
   - PostgreSQL, SQL
   - Basic LangChain and OpenAI API experience
   - AWS, Azure cloud
   - Missing: Advanced RAG, vector databases, 2D graphics

8. **resume_08_moderate_match_2.txt** → **0.50** (Moderate match)
   - Has React, Python
   - MySQL, MongoDB
   - Basic AWS knowledge
   - Missing: NextJS, TypeScript, FastAPI, AI/ML, most advanced skills

9. **resume_09_weak_match_2.txt** → **0.25** (Weak match)
   - Basic HTML, CSS, JavaScript
   - Learning Python
   - Entry-level, very limited experience
   - Missing: Most required skills

10. **resume_10_unrelated.txt** → **0.10** (Unrelated)
    - Data Analyst, not software engineer
    - Python for data analysis only, not web development
    - No frontend or backend development experience
    - SQL for analytics, not web applications

## Job Description for Reference

The job description provided mentions:
- **Required**: Full Stack Development, NextJS, React, TypeScript, Python backends, SQL, Cloud services (AWS, GCP, Azure)
- **Nice to have**: FastAPI, LangChain, Llama Index, RAG frameworks, Vector databases, 2D graphics/SVG, Startup experience

## How to Use These Files

1. **Convert to PDF or DOCX**: You'll need to convert these `.txt` files to PDF or DOCX format for upload. You can:
   - Copy the content into a Word document and save as DOCX
   - Use online converters (txt to PDF/DOCX)
   - Use a script to convert them programmatically

2. **Upload in HR Dashboard**: 
   - Go to HR Dashboard → Train Models tab
   - Select "Software Engineer" as the job role
   - Paste the job description from SlideSpeak
   - Upload all 10 resume files (PDF or DOCX)
   - Enter the corresponding labels (suggested above)

3. **Label Format**: Use decimal values between 0.0 and 1.0, or whole numbers between 0-100

## Notes

- These are text files representing resume content. The system will extract text from PDF/DOCX files during training.
- The labels are suggestions based on skill match. Adjust them based on your specific requirements.
- For best training results, include a mix of strong matches, moderate matches, and weak matches.
- You may want to add more resumes with different skill combinations for better model training.
