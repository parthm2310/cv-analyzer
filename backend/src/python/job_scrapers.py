"""
Job scrapers for various job boards.
Implements scrapers for RemoteOK, Indeed, Jooble, Adzuna, USAJobs, and Workable.
"""

import requests
from bs4 import BeautifulSoup
import time
import re
import sys
from urllib.parse import quote, urljoin
from typing import List, Dict, Any


def scrape_remoteok(skills: List[str] = None) -> List[Dict[str, Any]]:
    """
    Scrape jobs from RemoteOK (remoteok.com)
    """
    jobs = []
    try:
        # RemoteOK API endpoint
        url = "https://remoteok.com/api"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        
        response = requests.get(url, headers=headers, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list):
                for item in data[:50]:  # Limit to 50 jobs
                    if item.get('position') and item.get('company'):
                        job = {
                            'title': item.get('position', ''),
                            'company': item.get('company', ''),
                            'location': item.get('location', 'Remote'),
                            'description': item.get('description', ''),
                            'url': item.get('url', ''),
                            'source': 'remoteok'
                        }
                        if item.get('url') and not job['url'].startswith('http'):
                            job['url'] = f"https://remoteok.com{job['url']}"
                        jobs.append(job)
    except Exception as e:
        print(f"Error scraping RemoteOK: {e}", file=sys.stderr)
    
    return jobs


def scrape_indeed_feed(skills: List[str] = None) -> List[Dict[str, Any]]:
    """
    Scrape jobs from Indeed RSS feed
    """
    jobs = []
    try:
        # Build search query
        query = ' '.join(skills) if skills else 'software engineer'
        encoded_query = quote(query)
        
        # Indeed RSS feed
        url = f"https://www.indeed.com/rss?q={encoded_query}&l=&radius=25"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        
        response = requests.get(url, headers=headers, timeout=10)
        if response.status_code == 200:
            soup = BeautifulSoup(response.content, 'xml')
            items = soup.find_all('item')[:30]  # Limit to 30 jobs
            
            for item in items:
                title = item.find('title')
                link = item.find('link')
                description = item.find('description')
                pub_date = item.find('pubDate')
                
                if title and link:
                    # Extract company from title (format: "Job Title - Company Name")
                    title_text = title.get_text()
                    parts = title_text.split(' - ')
                    job_title = parts[0] if parts else title_text
                    company = parts[1] if len(parts) > 1 else 'Unknown'
                    
                    job = {
                        'title': job_title.strip(),
                        'company': company.strip(),
                        'location': 'Unknown',
                        'description': description.get_text() if description else '',
                        'url': link.get_text() if link else '',
                        'source': 'indeed'
                    }
                    jobs.append(job)
    except Exception as e:
        print(f"Error scraping Indeed: {e}", file=sys.stderr)
    
    return jobs


def scrape_jooble(skills: List[str] = None) -> List[Dict[str, Any]]:
    """
    Scrape jobs from Jooble
    Note: Jooble requires API key for production use, this is a basic implementation
    """
    jobs = []
    try:
        query = ' '.join(skills) if skills else 'software engineer'
        encoded_query = quote(query)
        
        # Jooble search URL (basic web scraping)
        url = f"https://jooble.org/api/search?keywords={encoded_query}&location=United%20States"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        
        # Note: Jooble typically requires API key, so this may return limited results
        response = requests.get(url, headers=headers, timeout=10)
        if response.status_code == 200:
            try:
                data = response.json()
                if 'jobs' in data:
                    for item in data['jobs'][:30]:
                        job = {
                            'title': item.get('title', ''),
                            'company': item.get('company', 'Unknown'),
                            'location': item.get('location', ''),
                            'description': item.get('snippet', ''),
                            'url': item.get('link', ''),
                            'source': 'jooble'
                        }
                        jobs.append(job)
            except:
                # If JSON parsing fails, try HTML parsing
                pass
    except Exception as e:
        print(f"Error scraping Jooble: {e}", file=sys.stderr)
    
    return jobs


def scrape_adzuna(skills: List[str] = None) -> List[Dict[str, Any]]:
    """
    Scrape jobs from Adzuna
    Note: Adzuna requires API key for production use
    """
    jobs = []
    try:
        query = ' '.join(skills) if skills else 'software engineer'
        encoded_query = quote(query)
        
        # Adzuna API (requires API key and app ID)
        # For now, we'll use a basic search approach
        url = f"https://www.adzuna.com/api/1/jobs/us/search/1?app_id=YOUR_APP_ID&app_key=YOUR_API_KEY&what={encoded_query}"
        
        # Since we don't have API keys, return empty for now
        # In production, you would need to:
        # 1. Sign up for Adzuna API
        # 2. Get app_id and app_key
        # 3. Use environment variables for keys
        
    except Exception as e:
        print(f"Error scraping Adzuna: {e}", file=sys.stderr)
    
    return jobs


def scrape_usajobs(skills: List[str] = None) -> List[Dict[str, Any]]:
    """
    Scrape jobs from USAJobs.gov
    Note: USAJobs requires API key for production use
    """
    jobs = []
    try:
        query = ' '.join(skills) if skills else 'software engineer'
        encoded_query = quote(query)
        
        # USAJobs API (requires API key)
        # For now, we'll use RSS feed approach
        url = f"https://www.usajobs.gov/Search/Results?k={encoded_query}&p=1"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        
        response = requests.get(url, headers=headers, timeout=10)
        if response.status_code == 200:
            soup = BeautifulSoup(response.content, 'html.parser')
            job_cards = soup.find_all('div', class_='usajobs-search-result--core')[:20]
            
            for card in job_cards:
                title_elem = card.find('a', class_='usajobs-search-result--core__title')
                company_elem = card.find('span', class_='usajobs-search-result--core__agency')
                location_elem = card.find('span', class_='usajobs-search-result--core__location')
                desc_elem = card.find('div', class_='usajobs-search-result--core__summary')
                
                if title_elem:
                    job = {
                        'title': title_elem.get_text().strip(),
                        'company': company_elem.get_text().strip() if company_elem else 'US Government',
                        'location': location_elem.get_text().strip() if location_elem else '',
                        'description': desc_elem.get_text().strip() if desc_elem else '',
                        'url': urljoin('https://www.usajobs.gov', title_elem.get('href', '')),
                        'source': 'usajobs'
                    }
                    jobs.append(job)
    except Exception as e:
        print(f"Error scraping USAJobs: {e}", file=sys.stderr)
    
    return jobs


def scrape_workable(skills: List[str] = None) -> List[Dict[str, Any]]:
    """
    Scrape jobs from Workable
    Note: Workable is a job board aggregator, this is a basic implementation
    """
    jobs = []
    try:
        query = ' '.join(skills) if skills else 'software engineer'
        encoded_query = quote(query)
        
        # Workable search URL
        url = f"https://www.workable.com/api/accounts/workable/jobs?q={encoded_query}"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        
        # Note: Workable may require authentication for API access
        response = requests.get(url, headers=headers, timeout=10)
        if response.status_code == 200:
            try:
                data = response.json()
                if 'results' in data:
                    for item in data['results'][:30]:
                        job = {
                            'title': item.get('title', ''),
                            'company': item.get('company', {}).get('name', 'Unknown'),
                            'location': ', '.join([loc.get('location', {}).get('city', '') for loc in item.get('locations', [])]),
                            'description': item.get('description', ''),
                            'url': item.get('url', ''),
                            'source': 'workable'
                        }
                        jobs.append(job)
            except:
                pass
    except Exception as e:
        print(f"Error scraping Workable: {e}", file=sys.stderr)
    
    return jobs


def dedupe_jobs(jobs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Remove duplicate jobs based on title and company combination
    """
    seen = set()
    unique_jobs = []
    
    for job in jobs:
        # Create a unique key from title and company
        title = (job.get('title') or '').lower().strip()
        company = (job.get('company') or '').lower().strip()
        key = f"{title}||{company}"
        
        if key not in seen:
            seen.add(key)
            unique_jobs.append(job)
    
    return unique_jobs


def count_skill_matches(description: str, skills: List[str]) -> int:
    """
    Count how many skills from the list appear in the job description
    """
    if not description or not skills:
        return 0
    
    desc_lower = description.lower()
    matches = 0
    
    for skill in skills:
        if skill and skill.lower() in desc_lower:
            matches += 1
    
    return matches

