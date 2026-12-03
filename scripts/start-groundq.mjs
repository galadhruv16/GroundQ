import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import process from 'node:process';

const API_PORT = 3001;
const WEB_PORT = 5173;
const API_HEALTH_URL = `http://localhost:${API_PORT}/api/v1/health`;
const WEB_URL = `http://localhost:${WEB_PORT}`;
const OLLAMA_TAGS_URL = 'http://127.0.0.1:11434/api/tags';

const isWindows = process.platform === 'win32';
const shouldOpenBrowser = process.argv.includes('--open');

function isHostPortInUse(host, port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

async function isPortInUse(port) {
  const [v4, v6] = await Promise.all([
    isHostPortInUse('127.0.0.1', port),
    isHostPortInUse('::1', port),
  ]);
  return v4 || v6;
}

async function fetchWithTimeout(url, timeoutMs = 2000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function ensureOllamaReady() {
  try {
    const res = await fetchWithTimeout(OLLAMA_TAGS_URL, 2000);
    if (res.ok) {
      const data = await res.json();
      const names = (data.models ?? []).map((m) => m.name).filter(Boolean);
      console.log(
        `[GroundQ] Ollama active on http://localhost:11434 (models: ${names.join(', ') || 'none'})`,
      );
      return;
    }
  } catch {
    // Not reachable yet; try starting ollama serve in background
  }

  console.log(
    '[GroundQ] Ollama not detected on port 11434. Attempting to start `ollama serve`...',
  );
  try {
    const ollamaProc = spawn('ollama', ['serve'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    ollamaProc.unref();

    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 500));
      try {
        const res = await fetchWithTimeout(OLLAMA_TAGS_URL, 1500);
        if (res.ok) {
          const data = await res.json();
          const names = (data.models ?? []).map((m) => m.name).filter(Boolean);
          console.log(
            `[GroundQ] Ollama started on http://localhost:11434 (models: ${names.join(', ') || 'none'})`,
          );
          return;
        }
      } catch {
        // Keep waiting briefly
      }
    }
    console.warn(
      '[GroundQ] Warning: Ollama did not respond in time. Cloud providers (Gemini/Groq) remain available.',
    );
  } catch {
    console.warn(
      '[GroundQ] Warning: `ollama` CLI not found on PATH. Local Ollama inference unavailable unless started manually.',
    );
  }
}

function runContractsBuild() {
  console.log('[GroundQ] Building shared @groundq/contracts...');
  const result = spawnSync(
    'corepack',
    ['pnpm', '--filter', '@groundq/contracts', 'build'],
    {
      shell: isWindows,
      stdio: 'inherit',
    },
  );
  if (result.status !== 0) {
    console.error('[GroundQ] Failed to build @groundq/contracts.');
    process.exit(result.status ?? 1);
  }
}

function pipePrefixed(stream, prefix, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length > 0) {
        target.write(`${prefix} ${line}\n`);
      }
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`${prefix} ${buffer}\n`);
    }
  });
}

function killProcessTree(child) {
  if (!child || !child.pid || child.killed) return;
  if (isWindows) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
  } else {
    child.kill('SIGTERM');
  }
}

async function waitForHttpReady(url, label, maxAttempts = 60) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetchWithTimeout(url, 1500);
      if (res.ok) return true;
    } catch {
      // Retry until ready
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.warn(`[GroundQ] Timed out waiting for ${label} at ${url}`);
  return false;
}

function openBrowser(url) {
  if (isWindows) {
    spawn('cmd', ['/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

async function main() {
  const occupied = [];
  if (await isPortInUse(API_PORT)) occupied.push(API_PORT);
  if (await isPortInUse(WEB_PORT)) occupied.push(WEB_PORT);

  if (occupied.length > 0) {
    console.error(
      `[GroundQ] Ports already in use: ${occupied.join(', ')}. Stop existing processes before running npm start.`,
    );
    process.exit(1);
  }

  await ensureOllamaReady();
  runContractsBuild();

  console.log('[GroundQ] Starting API (port 3001) and Web (port 5173)...');
  const apiProc = spawn(
    'corepack',
    ['pnpm', '--filter', '@groundq/api', 'dev'],
    {
      shell: isWindows,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const webProc = spawn(
    'corepack',
    ['pnpm', '--filter', '@groundq/web', 'dev'],
    {
      shell: isWindows,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  pipePrefixed(apiProc.stdout, '[API]', process.stdout);
  pipePrefixed(apiProc.stderr, '[API]', process.stderr);
  pipePrefixed(webProc.stdout, '[WEB]', process.stdout);
  pipePrefixed(webProc.stderr, '[WEB]', process.stderr);

  let shuttingDown = false;
  const shutdown = (exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('\n[GroundQ] Shutting down API and Web servers...');
    killProcessTree(apiProc);
    killProcessTree(webProc);
    process.exit(exitCode);
  };

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));

  apiProc.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(
        `[GroundQ] API server exited unexpectedly (code ${code ?? 1}).`,
      );
      shutdown(code ?? 1);
    }
  });
  webProc.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(
        `[GroundQ] Web server exited unexpectedly (code ${code ?? 1}).`,
      );
      shutdown(code ?? 1);
    }
  });

  const [apiOk, webOk] = await Promise.all([
    waitForHttpReady(API_HEALTH_URL, 'API'),
    waitForHttpReady(WEB_URL, 'Web'),
  ]);

  if (apiOk && webOk && !shuttingDown) {
    console.log(
      '\n============================================================',
    );
    console.log('  GroundQ is LIVE and Ready!');
    console.log(`  Frontend : http://localhost:${WEB_PORT}`);
    console.log(`  API      : http://localhost:${API_PORT}/api/v1/health`);
    console.log('  Press Ctrl+C to stop both servers cleanly.');
    console.log(
      '============================================================\n',
    );
    if (shouldOpenBrowser) {
      openBrowser(`http://localhost:${WEB_PORT}`);
    }
  }
}

main().catch((err) => {
  console.error('[GroundQ] Startup error:', err);
  process.exit(1);
});
