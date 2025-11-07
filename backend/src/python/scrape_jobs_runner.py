import sys
import json
import os
import importlib.util


def load_job_scrapers_module():
    # First, try to load local job_scrapers.py in the same directory
    local_scraper_path = os.path.join(os.path.dirname(__file__), 'job_scrapers.py')
    if os.path.exists(local_scraper_path):
        try:
            spec = importlib.util.spec_from_file_location('job_scrapers', local_scraper_path)
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)  # type: ignore
            return module
        except Exception as e:
            print(f"Warning: Failed to load local job_scrapers: {e}", file=sys.stderr)
    
    # Fallback: Try external QuickHire job_scrapers.py (for backward compatibility)
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
    scraper_path = os.path.join(
        repo_root,
        'New folder',
        'QuickHire',
        'backend',
        'services',
        'job_scrapers.py',
    )
    if os.path.exists(scraper_path):
        try:
            spec = importlib.util.spec_from_file_location('job_scrapers', scraper_path)
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)  # type: ignore
            return module
        except Exception as e:
            print(f"Warning: Failed to load external job_scrapers: {e}", file=sys.stderr)
    
    return None


def main():
    try:
        # Force UTF-8 for stdout/stderr to avoid Windows codepage issues
        try:
            sys.stdout.reconfigure(encoding='utf-8')
            sys.stderr.reconfigure(encoding='utf-8')
        except Exception:
            pass

        raw = sys.stdin.read()
        data = json.loads(raw or '{}')
        skills = data.get('skills') or []
        if not isinstance(skills, list):
            skills = []

        scrapers = load_job_scrapers_module()

        jobs_all = []
        # Execute available scrapers defensively
        if scrapers is not None:
            for fn_name in [
                'scrape_remoteok',
                'scrape_indeed_feed',
                'scrape_jooble',
                'scrape_adzuna',
                'scrape_usajobs',
                'scrape_workable',
            ]:
                try:
                    fn = getattr(scrapers, fn_name, None)
                    if callable(fn):
                        jobs_all.extend(fn(skills))
                except Exception:
                    # Skip failing sources
                    pass

        # Dedupe and basic scoring if available
        try:
            if scrapers is not None:
                jobs_all = scrapers.dedupe_jobs(jobs_all)
        except Exception:
            pass

        # Add match_count for ranking
        try:
            scored = []
            for j in jobs_all:
                desc = j.get('description', '')
                match_count = 0
                if scrapers is not None:
                    match_count = scrapers.count_skill_matches(desc, skills)
                j['match_count'] = match_count
                scored.append(j)
            jobs_all = sorted(scored, key=lambda x: x.get('match_count', 0), reverse=True)
        except Exception:
            pass

        print(json.dumps({"jobs": jobs_all}, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)


if __name__ == '__main__':
    main()


