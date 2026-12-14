import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getAppDataRoot, getCacheDir } from './appPaths.mjs';

const execFileAsync = promisify(execFile);

export const DEFAULT_GITHUB_REPO = 'MAVA-67/MAVA-LOL-COACH';
const CHECK_CACHE_MS = 10 * 60 * 1000;

const MODULE_DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const PACKAGE_ROOT_DIR = path.resolve(MODULE_DIR, '..');

let runtimeMeta = {
  isPackaged: process.env.MAVA_IS_PACKAGED === '1',
  isPortable: process.env.MAVA_IS_PORTABLE === '1',
  portableExe: process.env.MAVA_PORTABLE_EXE || '',
  execPath: process.env.MAVA_EXEC_PATH || process.execPath,
  canGitUpdate: process.env.MAVA_IS_PACKAGED !== '1' && fs.existsSync(path.join(PACKAGE_ROOT_DIR, '.git'))
};

const updaterState = {
  status: 'idle', // 'idle' | 'checking' | 'up-to-date' | 'available' | 'downloading' | 'downloaded' | 'installing' | 'error'
  lastCheckedAt: 0,
  lastCheckSource: '',
  currentVersion: readLocalPackageVersion(),
  latestRelease: null,
  hasUpdate: false,
  gitAheadBehind: null,
  downloadProgressPct: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  downloadedFilePath: '',
  downloadedVersion: '',
  selectedAsset: null,
  lastError: ''
};

let checkInFlight = null;
let downloadInFlight = null;
const listeners = new Set();

function notifyListeners() {
  const snap = getUpdaterSnapshot();
  for (const fn of listeners) {
    try { fn(snap); } catch { /* ignore listener errors */ }
  }
}

export function subscribeUpdaterState(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setUpdaterRuntimeMeta(meta = {}) {
  runtimeMeta = {
    ...runtimeMeta,
    ...meta,
    canGitUpdate: typeof meta.canGitUpdate === 'boolean'
      ? meta.canGitUpdate
      : (!meta.isPackaged && fs.existsSync(path.join(getAppDataRoot(), '.git')))
  };
  notifyListeners();
}

export function readLocalPackageVersion() {
  const candidates = [
    path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'package.json'),
    path.join(process.cwd(), 'package.json')
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const pkg = JSON.parse(fs.readFileSync(p, 'utf8'));
        if (pkg?.version) return String(pkg.version).trim();
      }
    } catch { /* ignore */ }
  }
  return '1.4.0';
}

function getConfigFilePath() {
  return getCacheDir('updater-config.json');
}

export function getUpdaterConfig() {
  const defaults = {
    repo: DEFAULT_GITHUB_REPO,
    mode: 'auto', // 'auto' | 'notify' | 'manual'
    checkIntervalMin: 30,
    dismissedVersion: ''
  };
  try {
    const f = getConfigFilePath();
    if (fs.existsSync(f)) {
      const parsed = JSON.parse(fs.readFileSync(f, 'utf8'));
      const mode = ['auto', 'notify', 'manual'].includes(parsed?.mode) ? parsed.mode : defaults.mode;
      const repo = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(parsed?.repo || ''))
        ? String(parsed.repo)
        : DEFAULT_GITHUB_REPO;
      return {
        repo,
        mode,
        checkIntervalMin: Math.max(5, Math.min(240, Number(parsed?.checkIntervalMin || 30))),
        dismissedVersion: String(parsed?.dismissedVersion || '')
      };
    }
  } catch { /* ignore */ }
  return defaults;
}

export function saveUpdaterConfig(patch = {}) {
  const cur = getUpdaterConfig();
  const next = {
    repo: /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(patch?.repo || ''))
      ? String(patch.repo)
      : cur.repo,
    mode: ['auto', 'notify', 'manual'].includes(patch?.mode) ? patch.mode : cur.mode,
    checkIntervalMin: patch?.checkIntervalMin !== undefined
      ? Math.max(5, Math.min(240, Number(patch.checkIntervalMin) || 30))
      : cur.checkIntervalMin,
    dismissedVersion: patch?.dismissedVersion !== undefined
      ? String(patch.dismissedVersion || '')
      : cur.dismissedVersion
  };
  try {
    const f = getConfigFilePath();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(next, null, 2), 'utf8');
  } catch { /* ignore */ }
  notifyListeners();
  return next;
}

export function normalizeSemverParts(rawVersion) {
  const cleaned = String(rawVersion || '').trim().replace(/^v/i, '');
  const [core, pre = ''] = cleaned.split('-', 2);
  const nums = core.split('.').map(x => {
    const n = Number.parseInt(x.replace(/[^0-9]/g, ''), 10);
    return Number.isFinite(n) ? n : 0;
  });
  while (nums.length < 3) nums.push(0);
  return { major: nums[0], minor: nums[1], patch: nums[2], pre: pre.toLowerCase() };
}

export function compareSemver(aRaw, bRaw) {
  const a = normalizeSemverParts(aRaw);
  const b = normalizeSemverParts(bRaw);
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (!a.pre && b.pre) return 1;
  if (a.pre && !b.pre) return -1;
  if (a.pre === b.pre) return 0;
  return a.pre > b.pre ? 1 : -1;
}

export function selectReleaseAsset(assets = [], isPortable = runtimeMeta.isPortable) {
  const exeAssets = (Array.isArray(assets) ? assets : []).filter(a => /\.exe$/i.test(String(a?.name || '')));
  if (!exeAssets.length) return null;
  if (isPortable) {
    return exeAssets.find(a => /portable/i.test(a.name))
      || exeAssets.find(a => /setup/i.test(a.name))
      || exeAssets[0];
  }
  return exeAssets.find(a => /setup/i.test(a.name))
    || exeAssets.find(a => !/portable/i.test(a.name))
    || exeAssets[0];
}

async function fetchGitAheadBehind(repoDir) {
  try {
    if (!fs.existsSync(path.join(repoDir, '.git'))) return null;
    await execFileAsync('git', ['fetch', 'origin', '--tags', '--quiet'], { cwd: repoDir, timeout: 7000 }).catch(() => {});
    const { stdout } = await execFileAsync('git', ['rev-list', '--left-right', '--count', 'HEAD...origin/main'], {
      cwd: repoDir,
      timeout: 4000
    });
    const parts = String(stdout || '').trim().split(/\s+/).map(Number);
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return { ahead: parts[0], behind: parts[1] };
    }
  } catch { /* ignore git errors in non-git installs */ }
  return null;
}

function mapReleasePayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const tagName = String(raw.tag_name || raw.name || '').trim();
  const version = tagName.replace(/^v/i, '');
  const assets = (Array.isArray(raw.assets) ? raw.assets : []).map(a => ({
    name: String(a.name || ''),
    size: Number(a.size || 0),
    downloadUrl: String(a.browser_download_url || '')
  })).filter(a => a.name && a.downloadUrl);

  return {
    tagName,
    version,
    name: String(raw.name || tagName || `v${version}`),
    htmlUrl: String(raw.html_url || `https://github.com/${DEFAULT_GITHUB_REPO}/releases`),
    publishedAt: String(raw.published_at || ''),
    body: String(raw.body || '').slice(0, 4000),
    prerelease: Boolean(raw.prerelease),
    assets
  };
}

export async function checkForGitHubRelease({ force = false, source = 'manual' } = {}) {
  const cfg = getUpdaterConfig();
  const now = Date.now();
  if (!force && updaterState.latestRelease && (now - updaterState.lastCheckedAt) < CHECK_CACHE_MS) {
    return getUpdaterSnapshot();
  }
  if (checkInFlight) return checkInFlight;

  checkInFlight = (async () => {
    updaterState.currentVersion = readLocalPackageVersion();
    const prevStatus = updaterState.status;
    if (prevStatus !== 'downloading' && prevStatus !== 'downloaded' && prevStatus !== 'installing') {
      updaterState.status = 'checking';
      notifyListeners();
    }
    updaterState.lastError = '';
    updaterState.lastCheckSource = source;

    try {
      const headers = {
        Accept: 'application/vnd.github+json',
        'User-Agent': `MAVA-LoL-Coach/${updaterState.currentVersion}`
      };
      let releaseRaw = null;
      const latestRes = await fetch(`https://api.github.com/repos/${cfg.repo}/releases/latest`, {
        headers,
        signal: AbortSignal.timeout(7000)
      });

      if (latestRes.ok) {
        releaseRaw = await latestRes.json();
      } else if (latestRes.status === 404) {
        const listRes = await fetch(`https://api.github.com/repos/${cfg.repo}/releases?per_page=5`, {
          headers,
          signal: AbortSignal.timeout(7000)
        });
        if (listRes.ok) {
          const list = await listRes.json();
          if (Array.isArray(list) && list.length) {
            releaseRaw = list.find(r => !r.draft && !r.prerelease) || list.find(r => !r.draft) || null;
          }
        }
      } else {
        throw new Error(`GitHub API HTTP ${latestRes.status}`);
      }

      const mapped = mapReleasePayload(releaseRaw);
      updaterState.lastCheckedAt = Date.now();
      updaterState.latestRelease = mapped;
      updaterState.selectedAsset = mapped ? selectReleaseAsset(mapped.assets, runtimeMeta.isPortable) : null;

      const hasRelUpdate = Boolean(mapped?.version && compareSemver(mapped.version, updaterState.currentVersion) > 0);
      updaterState.hasUpdate = hasRelUpdate;

      if (runtimeMeta.canGitUpdate && (force || source === 'startup')) {
        const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
        updaterState.gitAheadBehind = await fetchGitAheadBehind(repoRoot);
      }

      if (updaterState.status !== 'downloading' && updaterState.status !== 'installing') {
        if (hasRelUpdate) {
          const alreadyDownloaded = updaterState.downloadedVersion === mapped.version
            && updaterState.downloadedFilePath
            && fs.existsSync(updaterState.downloadedFilePath);
          updaterState.status = alreadyDownloaded ? 'downloaded' : 'available';
        } else {
          updaterState.status = 'up-to-date';
        }
      }
      notifyListeners();
      return getUpdaterSnapshot();
    } catch (err) {
      updaterState.lastCheckedAt = Date.now();
      updaterState.lastError = err?.message || 'No se pudo conectar con GitHub Releases';
      if (updaterState.status === 'checking') {
        updaterState.status = updaterState.hasUpdate ? 'available' : 'error';
      }
      notifyListeners();
      return getUpdaterSnapshot();
    } finally {
      checkInFlight = null;
    }
  })();

  return checkInFlight;
}

export async function downloadLatestReleaseAsset() {
  if (downloadInFlight) return downloadInFlight;

  downloadInFlight = (async () => {
    if (!updaterState.latestRelease) {
      await checkForGitHubRelease({ force: true, source: 'download' });
    }
    const rel = updaterState.latestRelease;
    const asset = selectReleaseAsset(rel?.assets || [], runtimeMeta.isPortable);
    if (!rel || !asset?.downloadUrl) {
      throw new Error('No se encontró un instalador .exe compatible en el release de GitHub.');
    }

    const updatesDir = path.join(getAppDataRoot(), 'updates');
    fs.mkdirSync(updatesDir, { recursive: true });
    const finalPath = path.join(updatesDir, asset.name);
    const partPath = `${finalPath}.part`;

    if (updaterState.downloadedVersion === rel.version && fs.existsSync(finalPath)) {
      const st = fs.statSync(finalPath);
      if (st.size > 1_000_000 && (!asset.size || st.size === asset.size)) {
        updaterState.downloadedFilePath = finalPath;
        updaterState.downloadedVersion = rel.version;
        updaterState.downloadProgressPct = 100;
        updaterState.downloadedBytes = st.size;
        updaterState.totalBytes = asset.size || st.size;
        updaterState.selectedAsset = asset;
        updaterState.status = 'downloaded';
        notifyListeners();
        return getUpdaterSnapshot();
      }
    }

    updaterState.status = 'downloading';
    updaterState.selectedAsset = asset;
    updaterState.downloadProgressPct = 0;
    updaterState.downloadedBytes = 0;
    updaterState.totalBytes = asset.size || 0;
    updaterState.lastError = '';
    notifyListeners();

    try {
      const res = await fetch(asset.downloadUrl, {
        headers: { 'User-Agent': `MAVA-LoL-Coach/${updaterState.currentVersion}` },
        redirect: 'follow',
        signal: AbortSignal.timeout(10 * 60 * 1000)
      });
      if (!res.ok || !res.body) {
        throw new Error(`Error descargando release (${res.status})`);
      }

      const contentLength = Number(res.headers.get('content-length') || asset.size || 0);
      updaterState.totalBytes = contentLength;

      const out = fs.createWriteStream(partPath);
      const reader = res.body.getReader();
      let received = 0;
      let lastNotify = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength) {
          received += value.byteLength;
          if (!out.write(Buffer.from(value))) {
            await new Promise(resolve => out.once('drain', resolve));
          }
          updaterState.downloadedBytes = received;
          updaterState.downloadProgressPct = contentLength > 0
            ? Math.min(99, Math.round((received / contentLength) * 100))
            : 0;
          const now = Date.now();
          if (now - lastNotify > 220) {
            lastNotify = now;
            notifyListeners();
          }
        }
      }

      await new Promise((resolve, reject) => {
        out.on('finish', resolve);
        out.on('error', reject);
        out.end();
      });

      const finalSize = fs.statSync(partPath).size;
      if (finalSize < 1_000_000 || (asset.size > 0 && finalSize !== asset.size)) {
        try { fs.unlinkSync(partPath); } catch { /* ignore */ }
        throw new Error(`Descarga incompleta (${finalSize} bytes)`);
      }

      try {
        if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
      } catch { /* ignore */ }
      fs.renameSync(partPath, finalPath);

      updaterState.downloadedFilePath = finalPath;
      updaterState.downloadedVersion = rel.version;
      updaterState.downloadedBytes = finalSize;
      updaterState.totalBytes = asset.size || finalSize;
      updaterState.downloadProgressPct = 100;
      updaterState.status = 'downloaded';
      notifyListeners();
      return getUpdaterSnapshot();
    } catch (err) {
      try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch { /* ignore */ }
      updaterState.status = 'error';
      updaterState.lastError = err?.message || 'Error descargando actualización';
      notifyListeners();
      throw err;
    }
  })();

  try {
    return await downloadInFlight;
  } finally {
    downloadInFlight = null;
  }
}

export function setUpdaterStatusInstalling(flag = true) {
  updaterState.status = flag ? 'installing' : (updaterState.downloadedFilePath ? 'downloaded' : 'available');
  notifyListeners();
}

export function getUpdaterSnapshot() {
  const cfg = getUpdaterConfig();
  return {
    config: cfg,
    runtime: { ...runtimeMeta },
    status: updaterState.status,
    currentVersion: updaterState.currentVersion,
    latestVersion: updaterState.latestRelease?.version || '',
    hasUpdate: updaterState.hasUpdate,
    isDismissed: Boolean(updaterState.latestRelease?.version && cfg.dismissedVersion === updaterState.latestRelease.version),
    latestRelease: updaterState.latestRelease,
    selectedAsset: updaterState.selectedAsset,
    gitAheadBehind: updaterState.gitAheadBehind,
    downloadProgressPct: updaterState.downloadProgressPct,
    downloadedBytes: updaterState.downloadedBytes,
    totalBytes: updaterState.totalBytes,
    downloadedFilePath: updaterState.downloadedFilePath,
    downloadedVersion: updaterState.downloadedVersion,
    lastCheckedAt: updaterState.lastCheckedAt,
    lastError: updaterState.lastError
  };
}
