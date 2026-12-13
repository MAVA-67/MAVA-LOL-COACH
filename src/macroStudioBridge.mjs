// Bridge between MAVA LoL Coach and TEMPEST // Yasuo Macro Studio (Python aiohttp engine)
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const UNPACKED_ROOT = ROOT_DIR.includes('app.asar') ? ROOT_DIR.replace('app.asar', 'app.asar.unpacked') : ROOT_DIR;
const RUNNER_PATH = path.join(UNPACKED_ROOT, 'macros-studio', 'headless_runner.py');
const DEFAULT_PORT = Number(process.env.MACRO_STUDIO_PORT || 5050);

const bridgeState = {
  child: null,
  managed: false,
  port: DEFAULT_PORT,
  pythonExe: null,
  lastError: null,
  missingDeps: [],
  recentLogs: [],
  startingPromise: null
};

function pushLog(line) {
  const clean = String(line || '').trim();
  if (!clean) return;
  bridgeState.recentLogs.push(clean);
  if (bridgeState.recentLogs.length > 25) {
    bridgeState.recentLogs.shift();
  }
}

/**
 * Resolve the local TEMPEST // Yasuo Macro Studio directory.
 */
export function resolveMacroStudioDir() {
  const candidates = [
    process.env.MAVA_MACRO_STUDIO_DIR,
    path.resolve(ROOT_DIR, '..', 'Proyectos IA', 'lol macors'),
    path.resolve(ROOT_DIR, '..', 'lol macors'),
    path.join(UNPACKED_ROOT, 'macros-studio'),
    path.join(ROOT_DIR, 'macros-studio')
  ].filter(Boolean);

  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, 'server.py')) &&
      fs.existsSync(path.join(dir, 'static', 'index.html'))
    ) {
      return dir;
    }
  }
  return null;
}

function resolveWritableMacroDataEnv(macroDir) {
  try {
    const probeFile = path.join(macroDir, `.write-test-${process.pid}.tmp`);
    fs.writeFileSync(probeFile, '');
    fs.unlinkSync(probeFile);
    return {};
  } catch {
    const base = process.env.APPDATA || process.env.LOCALAPPDATA || path.join(os.homedir(), '.mava-coach');
    return { MAVA_MACRO_DATA_DIR: path.join(base, 'MAVA LoL Coach', 'macro-studio') };
  }
}

async function probeMacroServer(port, timeoutMs = 800) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/status`, {
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.status === 'ok' && typeof data.engine_enabled === 'boolean') {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

async function findRunningMacroServer() {
  const ports = new Set([bridgeState.port, DEFAULT_PORT]);
  for (let p = DEFAULT_PORT; p <= DEFAULT_PORT + 5; p++) {
    ports.add(p);
  }
  for (const port of ports) {
    const data = await probeMacroServer(port, 550);
    if (data) return { port, engine: data };
  }
  return null;
}

function findFreePort(startPort = DEFAULT_PORT) {
  return new Promise(resolve => {
    const tryPort = port => {
      if (port > startPort + 20) return resolve(startPort);
      const srv = net.createServer();
      srv.unref();
      srv.once('error', () => tryPort(port + 1));
      srv.listen(port, '127.0.0.1', () => {
        srv.close(() => resolve(port));
      });
    };
    tryPort(startPort);
  });
}

function probePythonCandidate(command, prefixArgs = [], checkDeps = false) {
  return new Promise(resolve => {
    const pyCode = checkDeps
      ? 'import sys, aiohttp, pynput; print(sys.executable)'
      : 'import sys; print(sys.executable)';
    execFile(
      command,
      [...prefixArgs, '-c', pyCode],
      { timeout: 3500, windowsHide: true },
      (err, stdout) => {
        if (err) return resolve(null);
        const exe = String(stdout || '').trim().split(/\r?\n/)[0]?.trim();
        if (exe && fs.existsSync(exe)) return resolve(exe);
        resolve(null);
      }
    );
  });
}

function collectWindowsPythonPaths() {
  if (process.platform !== 'win32') return [];
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const roots = [
    path.join(localAppData, 'Programs', 'Python'),
    path.join(programFiles),
    'C:\\'
  ];
  const found = [];
  for (const root of roots) {
    try {
      if (!fs.existsSync(root)) continue;
      for (const entry of fs.readdirSync(root)) {
        if (/^Python3\d+$/i.test(entry)) {
          const exe = path.join(root, entry, 'python.exe');
          if (fs.existsSync(exe)) found.push(exe);
        }
      }
    } catch { /* ignore */ }
  }
  return found;
}

async function resolvePythonExecutable() {
  if (bridgeState.pythonExe && fs.existsSync(bridgeState.pythonExe)) {
    return bridgeState.pythonExe;
  }
  const candidates = [
    ['py', ['-3']],
    ['python', []],
    ['python3', []],
    ...collectWindowsPythonPaths().map(exe => [exe, []])
  ];
  for (const checkDeps of [true, false]) {
    for (const [cmd, args] of candidates) {
      const exe = await probePythonCandidate(cmd, args, checkDeps);
      if (exe) {
        bridgeState.pythonExe = exe;
        return exe;
      }
    }
  }
  return null;
}

function clearManagedChild() {
  bridgeState.child = null;
  bridgeState.managed = false;
}

function waitForMacroServerStart(child, timeoutMs = 6000) {
  return new Promise(resolve => {
    let done = false;
    let timer = null;
    const onExit = code => finish({ ok: false, exited: true, code });
    const finish = result => {
      if (done) return;
      done = true;
      clearInterval(pollTimer);
      clearTimeout(timer);
      child.removeListener('exit', onExit);
      resolve(result);
    };

    child.on('exit', onExit);

    const pollTimer = setInterval(async () => {
      if (done) return;
      const data = await probeMacroServer(bridgeState.port, 450);
      if (data) finish({ ok: true, engine: data });
    }, 160);

    timer = setTimeout(() => {
      finish({ ok: false, timedOut: true });
    }, timeoutMs);
  });
}

function buildDiagnosticError() {
  if (bridgeState.missingDeps.length) {
    const list = bridgeState.missingDeps.join(' ');
    return `Faltan librerias de Python (${list}). Ejecuta: pip install aiohttp pynput`;
  }
  return bridgeState.lastError || 'No se pudo iniciar el servidor Python de Macro Studio.';
}

/**
 * Get full current status of TEMPEST // Yasuo Macro Studio.
 */
export async function getMacroStudioStatus() {
  const macroDir = resolveMacroStudioDir();
  const active = await findRunningMacroServer();
  const running = Boolean(active);
  if (active) {
    bridgeState.port = active.port;
    bridgeState.lastError = null;
    bridgeState.missingDeps = [];
  }
  const childAlive = Boolean(bridgeState.child && bridgeState.child.exitCode === null);
  if (!running && !childAlive) {
    clearManagedChild();
  }

  const defaultErr = !macroDir
    ? 'No se encontro la carpeta de TEMPEST Macro Studio.'
    : !fs.existsSync(RUNNER_PATH)
      ? 'Falta macros-studio/headless_runner.py.'
      : null;

  return {
    installed: Boolean(macroDir && fs.existsSync(RUNNER_PATH)),
    macroDir,
    runnerExists: fs.existsSync(RUNNER_PATH),
    running,
    managed: Boolean(running && bridgeState.managed && childAlive),
    external: Boolean(running && (!bridgeState.managed || !childAlive)),
    port: active ? active.port : bridgeState.port,
    url: running ? `http://127.0.0.1:${active.port}/` : null,
    engine: active?.engine || null,
    error: running ? null : (bridgeState.lastError || defaultErr),
    missingDeps: [...bridgeState.missingDeps],
    logs: [...bridgeState.recentLogs]
  };
}

/**
 * Start TEMPEST // Yasuo Macro Studio headlessly if not already listening.
 */
export async function startMacroStudio({ startPaused = false } = {}) {
  if (bridgeState.startingPromise) {
    return bridgeState.startingPromise;
  }

  bridgeState.startingPromise = (async () => {
    const macroDir = resolveMacroStudioDir();
    if (!macroDir) {
      bridgeState.lastError = 'No se encontro la carpeta de lol macors.';
      return getMacroStudioStatus();
    }
    if (!fs.existsSync(RUNNER_PATH)) {
      bridgeState.lastError = 'Falta macros-studio/headless_runner.py en coach lol.';
      return getMacroStudioStatus();
    }

    const already = await findRunningMacroServer();
    if (already) {
      bridgeState.port = already.port;
      bridgeState.lastError = null;
      return getMacroStudioStatus();
    }

    const pythonExe = await resolvePythonExecutable();
    if (!pythonExe) {
      bridgeState.lastError = 'No se detecto Python 3 en Windows para ejecutar Macro Studio.';
      return getMacroStudioStatus();
    }

    bridgeState.lastError = null;
    bridgeState.missingDeps = [];
    bridgeState.recentLogs = [];
    const port = await findFreePort(DEFAULT_PORT);
    bridgeState.port = port;

    const runnerArgs = [RUNNER_PATH, '--dir', macroDir, '--port', String(port)];
    if (startPaused) runnerArgs.push('--paused');

    const child = spawn(pythonExe, runnerArgs, {
      cwd: macroDir,
      env: { ...process.env, ...resolveWritableMacroDataEnv(macroDir) },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    bridgeState.child = child;
    bridgeState.managed = true;

    child.stdout.on('data', chunk => {
      for (const line of String(chunk || '').split(/\r?\n/)) {
        pushLog(line);
      }
    });

    child.stderr.on('data', chunk => {
      for (const line of String(chunk || '').split(/\r?\n/)) {
        const clean = line.trim();
        if (!clean) continue;
        pushLog(clean);
        if (clean.startsWith('MISSING_DEPENDENCY:')) {
          const pkg = clean.slice('MISSING_DEPENDENCY:'.length).trim();
          if (pkg && !bridgeState.missingDeps.includes(pkg)) {
            bridgeState.missingDeps.push(pkg);
          }
        } else if (clean.startsWith('BOOT_ERROR:') || clean.startsWith('MISSING_SOURCE:')) {
          bridgeState.lastError = clean;
        }
      }
    });

    child.on('exit', code => {
      if (bridgeState.child === child) {
        if (code && code !== 0 && !bridgeState.lastError) {
          bridgeState.lastError = buildDiagnosticError();
        }
        clearManagedChild();
      }
    });

    const outcome = await waitForMacroServerStart(child, 6500);
    if (!outcome.ok) {
      if (child.exitCode === null) {
        try { child.kill(); } catch { /* ignore */ }
      }
      bridgeState.lastError = buildDiagnosticError();
      clearManagedChild();
    }
    return getMacroStudioStatus();
  })();

  try {
    return await bridgeState.startingPromise;
  } finally {
    bridgeState.startingPromise = null;
  }
}

/**
 * Gracefully stop Macro Studio (or only the child managed by MAVA on app quit).
 */
export async function stopMacroStudio({ onlyManaged = false } = {}) {
  const active = await findRunningMacroServer();
  const childAlive = Boolean(bridgeState.child && bridgeState.child.exitCode === null);

  if (onlyManaged && !childAlive) {
    return getMacroStudioStatus();
  }

  if (active) {
    try {
      await fetch(`http://127.0.0.1:${active.port}/api/panic`, {
        method: 'POST',
        signal: AbortSignal.timeout(700)
      });
    } catch { /* ignore */ }
    try {
      await fetch(`http://127.0.0.1:${active.port}/api/exit`, {
        method: 'POST',
        signal: AbortSignal.timeout(1200)
      });
    } catch { /* ignore */ }
  }

  if (bridgeState.child && bridgeState.child.exitCode === null) {
    await new Promise(resolve => {
      const done = setTimeout(() => {
        if (bridgeState.child && bridgeState.child.exitCode === null) {
          try { bridgeState.child.kill(); } catch { /* ignore */ }
        }
        resolve();
      }, 450);
      bridgeState.child.once('exit', () => {
        clearTimeout(done);
        resolve();
      });
    });
  }

  clearManagedChild();
  bridgeState.lastError = null;
  return getMacroStudioStatus();
}

/**
 * Synchronous last-resort cleanup called during Electron will-quit.
 */
export function killManagedMacroStudioSync() {
  if (bridgeState.child && bridgeState.child.exitCode === null) {
    try { bridgeState.child.kill(); } catch { /* ignore */ }
  }
  clearManagedChild();
}

/**
 * Proxy POST control actions (/api/toggle, /api/panic) to the active Macro Studio server.
 */
export async function controlMacroStudio(action = 'toggle') {
  const active = await findRunningMacroServer();
  if (!active) {
    return {
      ok: false,
      error: 'Macro Studio no esta activo.',
      status: await getMacroStudioStatus()
    };
  }
  const route = action === 'panic' ? '/api/panic' : '/api/toggle';
  try {
    const res = await fetch(`http://127.0.0.1:${active.port}${route}`, {
      method: 'POST',
      signal: AbortSignal.timeout(1500)
    });
    const payload = await res.json().catch(() => ({}));
    return {
      ok: res.ok,
      payload,
      status: await getMacroStudioStatus()
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'No se pudo comunicar con Macro Studio.',
      status: await getMacroStudioStatus()
    };
  }
}

/**
 * Launch TEMPEST // Yasuo Macro Studio elevated via Windows UAC ONLY when explicitly clicked.
 */
export async function launchAdminMacroStudio() {
  if (process.platform !== 'win32') {
    return {
      ok: false,
      error: 'La elevacion UAC solo aplica a Windows.',
      status: await getMacroStudioStatus()
    };
  }
  const macroDir = resolveMacroStudioDir();
  if (!macroDir || !fs.existsSync(RUNNER_PATH)) {
    return {
      ok: false,
      error: 'No se encontro Macro Studio o headless_runner.py.',
      status: await getMacroStudioStatus()
    };
  }

  const pythonExe = await resolvePythonExecutable();
  if (!pythonExe) {
    return {
      ok: false,
      error: 'No se detecto Python 3 en Windows.',
      status: await getMacroStudioStatus()
    };
  }

  await stopMacroStudio({ onlyManaged: false });
  const port = await findFreePort(DEFAULT_PORT);
  bridgeState.port = port;

  const psSingleQuote = value => `'${String(value).replace(/'/g, "''")}'`;
  // Start-Process joins -ArgumentList items verbatim on CreateProcess, so args with spaces need inner double quotes
  const psCmdArg = value => psSingleQuote(`"${String(value).replace(/"/g, '\\"')}"`);
  const argLiteral = `@(${[
    psCmdArg(RUNNER_PATH),
    psSingleQuote('--dir'),
    psCmdArg(macroDir),
    psSingleQuote('--port'),
    psSingleQuote(String(port))
  ].join(', ')})`;

  const psScript = `Start-Process -FilePath ${psSingleQuote(pythonExe)} -ArgumentList ${argLiteral} -WorkingDirectory ${psSingleQuote(macroDir)} -WindowStyle Hidden -Verb RunAs`;

  const launched = await new Promise(resolve => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 15000, windowsHide: true },
      err => {
        if (err) return resolve({ ok: false, error: 'Prompt UAC cancelado o denegado por el usuario.' });
        resolve({ ok: true });
      }
    );
  });

  if (!launched.ok) {
    bridgeState.lastError = launched.error;
    return { ok: false, error: launched.error, status: await getMacroStudioStatus() };
  }

  // Wait briefly for elevated instance to listen
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 250));
    const ready = await probeMacroServer(port, 450);
    if (ready) {
      bridgeState.managed = false;
      bridgeState.lastError = null;
      return { ok: true, status: await getMacroStudioStatus() };
    }
  }

  return {
    ok: false,
    error: 'El servidor elevado tardo demasiado en responder o faltan dependencias en el Python del sistema.',
    status: await getMacroStudioStatus()
  };
}
