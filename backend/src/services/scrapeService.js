import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

function getPythonExecutable() {
  // Prefer venvs in project root
  const thisFile = fileURLToPath(import.meta.url);
  const svcDir = path.dirname(thisFile);
  // backend/src/services -> project root is three levels up from backend
  const repoRoot = path.resolve(svcDir, '..', '..', '..');
  const venvPy = path.join(repoRoot, '.venv311', 'Scripts', 'python.exe');
  if (process.platform === 'win32' && fs.existsSync(venvPy)) return venvPy;
  // Fallback to venv
  const venvPyAlt = path.join(repoRoot, '.venv', 'Scripts', 'python.exe');
  if (process.platform === 'win32' && fs.existsSync(venvPyAlt)) return venvPyAlt;
  // Try ml-service local venvs
  const mlVenv311 = path.join(repoRoot, 'ml-service', '.venv311', 'Scripts', 'python.exe');
  if (process.platform === 'win32' && fs.existsSync(mlVenv311)) return mlVenv311;
  const mlVenv = path.join(repoRoot, 'ml-service', '.venv', 'Scripts', 'python.exe');
  if (process.platform === 'win32' && fs.existsSync(mlVenv)) return mlVenv;
  // Env override
  if (process.env.PYTHON_EXECUTABLE && fs.existsSync(process.env.PYTHON_EXECUTABLE)) {
    return process.env.PYTHON_EXECUTABLE;
  }
  return 'python';
}

export function scrapeJobsWithSkills(skills = []) {
  return new Promise((resolve, reject) => {
    const thisFile = fileURLToPath(import.meta.url);
    const svcDir = path.dirname(thisFile);
    const runnerPath = path.resolve(svcDir, '..', 'python', 'scrape_jobs_runner.py');
    const cwd = path.dirname(runnerPath);
    const pythonExe = getPythonExecutable();

    // Check if Python script exists
    if (!fs.existsSync(runnerPath)) {
      return reject(new Error(`Python scraper script not found at: ${runnerPath}`));
    }

    // Check if Python executable exists (if not using 'python' fallback)
    if (pythonExe !== 'python' && !fs.existsSync(pythonExe)) {
      return reject(new Error(`Python executable not found at: ${pythonExe}. Please set PYTHON_EXECUTABLE environment variable or ensure Python is in PATH.`));
    }

    const py = spawn(pythonExe, [runnerPath], {
      cwd,
      shell: false,
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });

    let stdout = '';
    let stderr = '';

    py.stdout.on('data', (d) => (stdout += d.toString()));
    py.stderr.on('data', (d) => (stderr += d.toString()));

    py.on('error', (err) => {
      const errorMsg = err.code === 'ENOENT' 
        ? `Python executable not found: ${pythonExe}. Please ensure Python is installed and in your PATH, or set PYTHON_EXECUTABLE environment variable.`
        : `Failed to start Python process: ${err.message}`;
      reject(new Error(errorMsg));
    });

    py.on('close', (code) => {
      if (code !== 0) {
        // Try to parse error from stdout if it's JSON
        try {
          const parsed = JSON.parse(stdout || '{}');
          if (parsed.error) {
            return reject(new Error(`Scraper error: ${parsed.error}`));
          }
        } catch (e) {
          // Not JSON, use stderr or generic message
        }
        const errorDetails = stderr || stdout || `Python process exited with code ${code}`;
        return reject(new Error(`Scraping failed: ${errorDetails}`));
      }
      try {
        const parsed = JSON.parse(stdout || '{}');
        if (parsed.error) {
          return reject(new Error(`Scraper error: ${parsed.error}`));
        }
        // Return empty array if no jobs found (this is normal if scraper module is missing)
        resolve(parsed.jobs || []);
      } catch (e) {
        reject(new Error(`Failed to parse scraper output: ${e.message}. Output: ${stdout.substring(0, 200)}`));
      }
    });

    py.stdin.write(JSON.stringify({ skills }));
    py.stdin.end();
  });
}


