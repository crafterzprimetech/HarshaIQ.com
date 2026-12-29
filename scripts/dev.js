import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const windowsPython = resolve(projectRoot, 'backend', '.venv', 'Scripts', 'python.exe');
const unixPython = resolve(projectRoot, 'backend', '.venv', 'bin', 'python');
const python = process.env.PYTHON
  || (existsSync(windowsPython) ? windowsPython : existsSync(unixPython) ? unixPython : process.platform === 'win32' ? 'python' : 'python3');

let stopping = false;
let apiProcess;
let frontendProcess;

function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  apiProcess?.kill();
  frontendProcess?.kill();
  process.exitCode = exitCode;
}

function watchProcess(child, name) {
  child.once('error', (error) => {
    console.error(`Could not start ${name}: ${error.message}`);
    stop(1);
  });
  child.once('exit', (code, signal) => {
    if (stopping) return;
    console.error(`${name} stopped${signal ? ` (${signal})` : ` with exit code ${code}`}.`);
    stop(code || 1);
  });
}

async function waitForApi(timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !stopping) {
    try {
      const response = await fetch('http://127.0.0.1:8000/api/health', {
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok) return;
    } catch {
      // The API may still be starting.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 500));
  }
  if (!stopping) {
    console.error('The API did not become healthy within 30 seconds. Check its startup errors and .env settings.');
    stop(1);
  }
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

apiProcess = spawn(
  python,
  ['-m', 'uvicorn', 'app.main:app', '--app-dir', resolve(projectRoot, 'backend'), '--host', '127.0.0.1', '--port', '8000'],
  { cwd: projectRoot, stdio: 'inherit', env: process.env },
);
watchProcess(apiProcess, 'Harsha AI API');

await waitForApi();
if (stopping) process.exit(process.exitCode || 1);

console.log('Harsha AI API is healthy. Starting the frontend...');
frontendProcess = spawn(
  process.execPath,
  [resolve(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', '127.0.0.1'],
  { cwd: projectRoot, stdio: 'inherit', env: process.env },
);
watchProcess(frontendProcess, 'Harsha AI frontend');
