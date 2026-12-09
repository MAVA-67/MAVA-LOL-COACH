// Ascent.gg-Style Auto-Recorder, Highlight Clipper & Match Event Timeline Engine
// Auto-bootstraps FFmpeg on any Windows PC (GitHub-portable: binaries live in .cache/ffmpeg, outside Git)
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const FFMPEG_DIR = path.join(CACHE_DIR, 'ffmpeg');
const CAPS_FILE = path.join(FFMPEG_DIR, 'caps.json');
const CONFIG_FILE = path.join(CACHE_DIR, 'recorder-config.json');
const FFMPEG_DOWNLOAD_URL = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip';

const DEFAULT_CLIPS_DIR = path.join(os.homedir(), 'Videos', 'MAVA-LoL-Clips');

const DEFAULT_RECORDER_CONFIG = {
  enabled: true,
  mode: 'full',            // 'full' (Partida + Timeline + Clips) | 'clips_only' (Solo Highlights/F9) | 'off'
  captureSource: 'lol_window', // 'lol_window' (Solo LoL, privado) | 'screen' (Monitor completo con overlays)
  fps: 60,                 // 30 | 60
  resolution: '1080p',     // '720p' | '1080p' | 'native'
  bitrateMbps: 12,         // 6 | 10 | 12 | 18
  audioMode: 'game',       // 'game' (WASAPI Loopback) | 'game_mic' | 'mute'
  hotkey: 'F9',            // 'F8' | 'F9' | 'F10' | 'F11' | 'INSERT' | 'XBUTTON1' | 'XBUTTON2'
  preClipSec: 20,
  postClipSec: 5,
  autoClipKills: false,
  showRecOverlayDot: true,
  maxStorageGb: 25,
  clipsDir: DEFAULT_CLIPS_DIR
};

let recorderConfig = { ...DEFAULT_RECORDER_CONFIG };
loadRecorderConfig();

const installState = {
  installing: false,
  progressPct: 0,
  stage: '',
  error: null,
  ffmpegPath: '',
  ffprobePath: '',
  caps: null
};

let installPromise = null;

const activeState = {
  recording: false,
  finalizing: false,
  session: null,
  lastToast: null, // { id, text, subtext, icon, tone, ts }
  pendingTimers: new Set(),
  pendingJobs: 0,
  lastError: null
};

const eventListeners = new Set();

export function onRecorderEvent(fn) {
  if (typeof fn === 'function') eventListeners.add(fn);
  return () => eventListeners.delete(fn);
}

function emitRecorderEvent(type, payload = {}) {
  for (const fn of eventListeners) {
    try { fn(type, payload); } catch { /* ignore */ }
  }
}

function ensureDirSync(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export function loadRecorderConfig() {
  try {
    ensureDirSync(CACHE_DIR);
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      recorderConfig = { ...DEFAULT_RECORDER_CONFIG, ...(parsed || {}) };
    } else {
      recorderConfig = { ...DEFAULT_RECORDER_CONFIG };
    }
  } catch {
    recorderConfig = { ...DEFAULT_RECORDER_CONFIG };
  }
  return recorderConfig;
}

export function getRecorderConfig() {
  return { ...recorderConfig };
}

export function saveRecorderConfig(patch = {}) {
  recorderConfig = {
    ...recorderConfig,
    ...(patch || {}),
    fps: [30, 60].includes(Number(patch?.fps)) ? Number(patch.fps) : recorderConfig.fps,
    preClipSec: Math.max(5, Math.min(60, Number(patch?.preClipSec ?? recorderConfig.preClipSec))),
    postClipSec: Math.max(2, Math.min(20, Number(patch?.postClipSec ?? recorderConfig.postClipSec))),
    bitrateMbps: Math.max(4, Math.min(30, Number(patch?.bitrateMbps ?? recorderConfig.bitrateMbps))),
    maxStorageGb: Math.max(5, Math.min(200, Number(patch?.maxStorageGb ?? recorderConfig.maxStorageGb)))
  };
  try {
    ensureDirSync(CACHE_DIR);
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(recorderConfig, null, 2), 'utf8');
  } catch { /* ignore */ }
  emitRecorderEvent('config', recorderConfig);
  return getRecorderConfig();
}

export function getClipsStorageDir() {
  const dir = String(recorderConfig.clipsDir || DEFAULT_CLIPS_DIR).trim() || DEFAULT_CLIPS_DIR;
  ensureDirSync(dir);
  ensureDirSync(path.join(dir, 'matches'));
  ensureDirSync(path.join(dir, 'clips'));
  ensureDirSync(path.join(dir, 'thumbs'));
  return dir;
}

function getIndexPath() {
  return path.join(getClipsStorageDir(), 'recordings-index.json');
}

function readIndex() {
  try {
    const p = getIndexPath();
    if (fs.existsSync(p)) {
      const arr = JSON.parse(fs.readFileSync(p, 'utf8'));
      return Array.isArray(arr) ? arr : [];
    }
  } catch { /* ignore */ }
  return [];
}

function writeIndex(items) {
  try {
    const p = getIndexPath();
    fs.writeFileSync(p, JSON.stringify(items, null, 2), 'utf8');
  } catch { /* ignore */ }
}

function execFileAsync(bin, args = [], timeoutMs = 15000) {
  return new Promise(resolve => {
    execFile(bin, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        code: err?.code ?? 0,
        stdout: String(stdout || ''),
        stderr: String(stderr || '')
      });
    });
  });
}

export function findFfmpegBinaries() {
  const candidates = [
    path.join(FFMPEG_DIR, 'ffmpeg.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'MAVA-LoL-Coach', 'ffmpeg', 'ffmpeg.exe'),
    ...String(process.env.PATH || '').split(path.delimiter).filter(Boolean).map(p => path.join(p, 'ffmpeg.exe'))
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) {
      const dir = path.dirname(c);
      const probe = path.join(dir, 'ffprobe.exe');
      return {
        ffmpegPath: c,
        ffprobePath: fs.existsSync(probe) ? probe : ''
      };
    }
  }
  // Check WinGet packages
  const wingetBase = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages');
  if (wingetBase && fs.existsSync(wingetBase)) {
    try {
      const pkgs = fs.readdirSync(wingetBase).filter(n => /Gyan\.FFmpeg/i.test(n));
      for (const pkg of pkgs) {
        const sub = path.join(wingetBase, pkg);
        const dirs = fs.readdirSync(sub);
        for (const d of dirs) {
          const binF = path.join(sub, d, 'bin', 'ffmpeg.exe');
          if (fs.existsSync(binF)) {
            const binP = path.join(sub, d, 'bin', 'ffprobe.exe');
            return { ffmpegPath: binF, ffprobePath: fs.existsSync(binP) ? binP : '' };
          }
        }
      }
    } catch { /* ignore */ }
  }
  return { ffmpegPath: '', ffprobePath: '' };
}

export async function probeHardwareCapabilities(forceProbe = false) {
  const { ffmpegPath, ffprobePath } = findFfmpegBinaries();
  if (!ffmpegPath) {
    installState.ffmpegPath = '';
    installState.ffprobePath = '';
    return null;
  }
  installState.ffmpegPath = ffmpegPath;
  installState.ffprobePath = ffprobePath;

  if (!forceProbe && installState.caps && installState.caps.ffmpegPath === ffmpegPath) {
    return installState.caps;
  }
  if (!forceProbe && fs.existsSync(CAPS_FILE)) {
    try {
      const cached = JSON.parse(fs.readFileSync(CAPS_FILE, 'utf8'));
      if (cached?.ffmpegPath === ffmpegPath && (Date.now() - Number(cached.ts || 0)) < 7 * 86400 * 1000) {
        installState.caps = cached;
        return cached;
      }
    } catch { /* ignore */ }
  }

  const testNull = process.platform === 'win32' ? 'NUL' : '/dev/null';
  const encListRes = await execFileAsync(ffmpegPath, ['-hide_banner', '-encoders'], 8000);
  const encOut = encListRes.stdout + encListRes.stderr;

  const candidates = [
    { codec: 'h264_nvenc', label: 'NVIDIA NVENC (Hardware)', args: ['-f', 'lavfi', '-i', 'color=c=black:s=256x144:d=0.1', '-c:v', 'h264_nvenc', '-f', 'mp4', '-y', testNull] },
    { codec: 'h264_amf', label: 'AMD AMF (Hardware)', args: ['-f', 'lavfi', '-i', 'color=c=black:s=256x144:d=0.1', '-c:v', 'h264_amf', '-f', 'mp4', '-y', testNull] },
    { codec: 'h264_qsv', label: 'Intel QuickSync (Hardware)', args: ['-f', 'lavfi', '-i', 'color=c=black:s=256x144:d=0.1', '-c:v', 'h264_qsv', '-f', 'mp4', '-y', testNull] }
  ];

  let selectedCodec = 'libx264';
  let selectedLabel = 'CPU x264 Ultrafast';
  const availableHardware = [];

  for (const c of candidates) {
    if (!encOut.includes(c.codec)) continue;
    const probe = await execFileAsync(ffmpegPath, ['-hide_banner', ...c.args], 9000);
    if (probe.ok) {
      availableHardware.push(c.codec);
      if (selectedCodec === 'libx264') {
        selectedCodec = c.codec;
        selectedLabel = c.label;
      }
    }
  }

  const caps = {
    ts: Date.now(),
    ffmpegPath,
    ffprobePath,
    encoder: selectedCodec,
    encoderLabel: selectedLabel,
    availableHardware
  };
  installState.caps = caps;
  try {
    ensureDirSync(FFMPEG_DIR);
    fs.writeFileSync(CAPS_FILE, JSON.stringify(caps, null, 2), 'utf8');
  } catch { /* ignore */ }
  return caps;
}

export async function ensureFfmpegInstalled() {
  const existing = findFfmpegBinaries();
  if (existing.ffmpegPath) {
    installState.ffmpegPath = existing.ffmpegPath;
    installState.ffprobePath = existing.ffprobePath;
    installState.progressPct = 100;
    installState.stage = 'Listo';
    if (!installState.caps) await probeHardwareCapabilities(false);
    return { ok: true, ...existing, caps: installState.caps };
  }

  if (installPromise) return installPromise;

  installPromise = (async () => {
    installState.installing = true;
    installState.progressPct = 2;
    installState.stage = 'Conectando con servidor FFmpeg...';
    installState.error = null;
    const zipPath = path.join(FFMPEG_DIR, 'ffmpeg-download.zip');
    const tmpExtract = path.join(FFMPEG_DIR, 'tmp_extract');
    try {
      ensureDirSync(FFMPEG_DIR);
      const res = await fetch(FFMPEG_DOWNLOAD_URL, { redirect: 'follow' });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} al descargar FFmpeg`);

      const totalBytes = Number(res.headers.get('content-length') || 119_500_000);
      let downloaded = 0;
      const outStream = fs.createWriteStream(zipPath);
      const nodeReadable = Readable.fromWeb(res.body);
      nodeReadable.on('data', chunk => {
        downloaded += chunk.length;
        installState.progressPct = Math.min(82, Math.max(4, Math.round((downloaded / totalBytes) * 80)));
        installState.stage = `Descargando FFmpeg (${Math.round(downloaded / 1048576)} / ${Math.round(totalBytes / 1048576)} MB)...`;
      });
      await finished(nodeReadable.pipe(outStream));

      installState.progressPct = 86;
      installState.stage = 'Extrayendo ffmpeg.exe y ffprobe.exe...';
      if (fs.existsSync(tmpExtract)) await fsp.rm(tmpExtract, { recursive: true, force: true });
      ensureDirSync(tmpExtract);

      // Windows 10/11 native tar.exe unzips cleanly & fast; fallback to PowerShell Expand-Archive
      let extRes = await execFileAsync('tar.exe', ['-xf', zipPath, '-C', tmpExtract], 120000);
      if (!extRes.ok) {
        extRes = await execFileAsync('powershell.exe', [
          '-NoProfile', '-NonInteractive', '-Command',
          `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${tmpExtract.replace(/'/g, "''")}' -Force`
        ], 120000);
      }

      const moveExtractedBins = async (dir) => {
        const entries = await fsp.readdir(dir, { withFileTypes: true });
        for (const ent of entries) {
          const full = path.join(dir, ent.name);
          if (ent.isDirectory()) {
            await moveExtractedBins(full);
          } else if (ent.name.toLowerCase() === 'ffmpeg.exe' || ent.name.toLowerCase() === 'ffprobe.exe') {
            await fsp.rename(full, path.join(FFMPEG_DIR, ent.name)).catch(async () => {
              await fsp.copyFile(full, path.join(FFMPEG_DIR, ent.name));
            });
          }
        }
      };
      await moveExtractedBins(tmpExtract);

      await fsp.rm(tmpExtract, { recursive: true, force: true }).catch(() => {});
      await fsp.rm(zipPath, { force: true }).catch(() => {});

      installState.progressPct = 95;
      installState.stage = 'Detectando GPU (NVENC / AMF / QSV)...';
      const bins = findFfmpegBinaries();
      if (!bins.ffmpegPath) throw new Error('No se encontró ffmpeg.exe tras extraer');
      const caps = await probeHardwareCapabilities(true);

      installState.progressPct = 100;
      installState.stage = 'Listo';
      installState.installing = false;
      return { ok: true, ...bins, caps };
    } catch (err) {
      installState.installing = false;
      installState.error = err?.message || 'Error instalando FFmpeg';
      installState.stage = 'Error';
      await fsp.rm(tmpExtract, { recursive: true, force: true }).catch(() => {});
      await fsp.rm(zipPath, { force: true }).catch(() => {});
      return { ok: false, error: installState.error };
    } finally {
      installPromise = null;
    }
  })();

  return installPromise;
}

function getFastVideoEncodeArgs(caps, bitrateMbps = 12) {
  const codec = caps?.encoder || 'libx264';
  const br = `${Math.max(4, Math.min(30, Number(bitrateMbps || 12)))}M`;
  if (codec === 'h264_nvenc') {
    return ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'vbr', '-cq', '22', '-b:v', br, '-pix_fmt', 'yuv420p'];
  }
  if (codec === 'h264_amf') {
    return ['-c:v', 'h264_amf', '-quality', 'speed', '-b:v', br, '-pix_fmt', 'yuv420p'];
  }
  if (codec === 'h264_qsv') {
    return ['-c:v', 'h264_qsv', '-preset', 'veryfast', '-b:v', br, '-pix_fmt', 'yuv420p'];
  }
  return ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-crf', '23', '-pix_fmt', 'yuv420p'];
}

function showRecToast(text, subtext = '', icon = '🎬', tone = 'cyan') {
  activeState.lastToast = {
    id: `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text,
    subtext,
    icon,
    tone,
    ts: Date.now()
  };
  emitRecorderEvent('toast', activeState.lastToast);
}

export function startRecordingSession({ matchKey = '', meta = {}, isTest = false, mimeType = 'video/mp4' } = {}) {
  if (activeState.session) return { ok: true, alreadyActive: true, sessionId: activeState.session.id };
  const dir = getClipsStorageDir();
  const id = `${isTest ? 'test' : 'match'}_${Date.now()}`;
  const isWebm = String(mimeType || '').toLowerCase().includes('webm');
  const rawExt = isWebm ? 'webm' : 'mp4';
  const rawPath = path.join(dir, 'matches', `${id}.raw.${rawExt}`);
  const finalMp4Path = path.join(dir, 'matches', `${id}.mp4`);
  const thumbPath = path.join(dir, 'thumbs', `${id}.jpg`);

  const writeStream = fs.createWriteStream(rawPath);
  const now = Date.now();

  activeState.recording = true;
  activeState.lastError = null;
  activeState.session = {
    id,
    isTest: Boolean(isTest),
    matchKey: String(matchKey || id),
    mimeType,
    rawExt,
    rawPath,
    finalMp4Path,
    thumbPath,
    writeStream,
    bytesWritten: 0,
    startedAtMs: now,
    gameStartEpochOffsetSec: null,
    meta: {
      champion: meta.champion || (isTest ? 'Prueba' : 'Desconocido'),
      championIcon: meta.championIcon || '',
      enemyLaner: meta.enemyLaner || '',
      gameMode: meta.gameMode || (isTest ? 'TEST' : 'SOLOQ'),
      riotId: meta.riotId || '',
      region: meta.region || 'EUW',
      myPlayerName: meta.myPlayerName || ''
    },
    events: [],
    seenEventIds: new Set(),
    clipsCreated: [],
    pendingFlush: Promise.resolve(),
    closing: false
  };

  showRecToast(
    isTest ? 'Grabando prueba (5s)...' : `Grabando partida (${recorderConfig.fps}fps)`,
    installState.caps?.encoderLabel || 'H.264',
    '🔴',
    'red'
  );
  emitRecorderEvent('session-started', { sessionId: id, isTest });
  return { ok: true, sessionId: id, rawPath };
}

export function appendSessionChunk(sessionId, buf) {
  const s = activeState.session;
  if (!s || s.id !== sessionId || s.closing || !s.writeStream) return false;
  if (!buf || !buf.length) return true;
  const nodeBuf = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  s.bytesWritten += nodeBuf.length;
  s.writeStream.write(nodeBuf);
  return true;
}

function normPlayerKey(name = '') {
  return String(name || '').split('#')[0].trim().toLowerCase();
}

export function ingestLiveEventsForRecorder(liveData = null) {
  const s = activeState.session;
  if (!s || s.closing || !liveData) return;

  const apName = liveData.activePlayer?.riotIdGameName || liveData.activePlayer?.summonerName || s.meta.myPlayerName || '';
  if (apName && !s.meta.myPlayerName) s.meta.myPlayerName = apName;
  const apNorm = normPlayerKey(apName);

  const allPlayers = Array.isArray(liveData.allPlayers) ? liveData.allPlayers : [];
  const mePlayer = allPlayers.find(p => normPlayerKey(p?.riotIdGameName || p?.summonerName) === apNorm);
  if (mePlayer) {
    if (mePlayer.championName && (!s.meta.champion || s.meta.champion === 'Desconocido')) {
      s.meta.champion = mePlayer.championName;
    }
    const sc = mePlayer.scores || {};
    s.meta.kda = `${Number(sc.kills || 0)}/${Number(sc.deaths || 0)}/${Number(sc.assists || 0)}`;
    s.meta.cs = Number(sc.creepScore || 0);
    s.meta.myTeam = mePlayer.team || 'ORDER';
  }

  const gameTimeSec = Number(liveData.gameData?.gameTime || 0);
  const nowSec = (Date.now() - s.startedAtMs) / 1000;
  if (gameTimeSec > 0 && s.gameStartEpochOffsetSec === null) {
    s.gameStartEpochOffsetSec = nowSec - gameTimeSec;
  }

  const rawEvents = Array.isArray(liveData.events?.Events) ? liveData.events.Events : [];
  for (const ev of rawEvents) {
    const eid = ev.EventID != null ? String(ev.EventID) : `${ev.EventName}_${Number(ev.EventTime || 0).toFixed(1)}`;
    if (s.seenEventIds.has(eid)) continue;
    s.seenEventIds.add(eid);

    const evTime = Number(ev.EventTime || 0);
    const recSec = Math.max(0, Number((s.gameStartEpochOffsetSec !== null ? (s.gameStartEpochOffsetSec + evTime) : nowSec).toFixed(1)));
    const ename = String(ev.EventName || '');
    const killerNorm = normPlayerKey(ev.KillerName);
    const victimNorm = normPlayerKey(ev.VictimName);
    const assisters = Array.isArray(ev.Assisters) ? ev.Assisters.map(normPlayerKey) : [];

    let marker = null;
    if (ename === 'ChampionKill') {
      if (apNorm && killerNorm === apNorm) {
        marker = { kind: 'KILL', label: `Kill vs ${ev.VictimName || 'Rival'}`, icon: '⚔', color: '#facc15', important: true };
      } else if (apNorm && victimNorm === apNorm) {
        marker = { kind: 'DEATH', label: `Muerte (${ev.KillerName || 'Rival'})`, icon: '💀', color: '#f87171', important: true };
      } else if (apNorm && assisters.includes(apNorm)) {
        marker = { kind: 'ASSIST', label: `Asistencia vs ${ev.VictimName || 'Rival'}`, icon: '🤝', color: '#94a3b8', important: false };
      }
    } else if (ename === 'Multikill' && apNorm && killerNorm === apNorm) {
      const ks = Number(ev.KillStreak || 2);
      const mkNames = { 2: 'Doble Kill', 3: 'Triple Kill', 4: 'Quadra Kill', 5: 'PENTAKILL' };
      marker = { kind: 'MULTIKILL', label: mkNames[ks] || `Multikill x${ks}`, icon: '🔥', color: '#f59e0b', important: true };
    } else if (ename === 'DragonKill') {
      marker = { kind: 'DRAGON', label: `Dragón (${ev.DragonType || 'Elemental'})`, icon: '🐉', color: '#22d3ee', important: true };
    } else if (ename === 'BaronKill') {
      marker = { kind: 'BARON', label: 'Barón Nashor', icon: '👾', color: '#c084fc', important: true };
    } else if (ename === 'HeraldKill') {
      marker = { kind: 'HERALD', label: 'Heraldo de la Grieta', icon: '👁', color: '#a855f7', important: true };
    } else if (ename === 'HordeKill') {
      marker = { kind: 'GRUBS', label: 'Larvas del Vacío', icon: '🪲', color: '#38bdf8', important: false };
    } else if (ename === 'AtakhanKill') {
      marker = { kind: 'ATAKHAN', label: 'Atakhan', icon: '🩸', color: '#fb7185', important: true };
    } else if (ename === 'TurretKilled' && apNorm && (killerNorm === apNorm || assisters.includes(apNorm))) {
      marker = { kind: 'TURRET', label: 'Torre destruida', icon: '🏰', color: '#34d399', important: false };
    } else if (ename === 'Ace') {
      marker = { kind: 'ACE', label: `ACE (${ev.AcingTeam || ''})`, icon: '⚡', color: '#fde047', important: false };
    }

    if (marker) {
      const item = {
        id: eid,
        ...marker,
        recSec,
        gameTimeSec: Math.round(evTime)
      };
      s.events.push(item);

      // Auto-clip Kills / Multikills when enabled (or in Clips-Only mode)
      if ((recorderConfig.autoClipKills || recorderConfig.mode === 'clips_only') && (marker.kind === 'KILL' || marker.kind === 'MULTIKILL')) {
        scheduleLiveHighlightClip(s, recSec, `${marker.label} (${s.meta.champion})`, marker.icon);
      }
    }
  }
}

function scheduleLiveHighlightClip(session, targetRecSec, title, icon = '🎬') {
  const pre = Number(recorderConfig.preClipSec || 20);
  const post = Number(recorderConfig.postClipSec || 5);
  const clipStart = Math.max(0, targetRecSec - pre);
  const clipEnd = Math.max(clipStart + 4, targetRecSec + post);

  const timer = setTimeout(async () => {
    activeState.pendingTimers.delete(timer);
    if (!activeState.session || activeState.session.id !== session.id) {
      // Match already finished; trim directly from final mp4 if present!
      const idxItem = readIndex().find(x => x.id === session.id);
      if (idxItem && fs.existsSync(idxItem.videoPath)) {
        await createClipFromRecording(session.id, { startSec: clipStart, endSec: clipEnd, title, autoHighlight: true });
      }
      return;
    }
    await extractClipFromActiveSession(session, clipStart, clipEnd, title, icon);
  }, (post + 1.5) * 1000);

  activeState.pendingTimers.add(timer);
}

export function triggerManualClip(sourceLabel = '') {
  const s = activeState.session;
  const hotkeyLbl = sourceLabel || recorderConfig.hotkey || 'F9';
  if (!s || s.closing) {
    showRecToast('Sin grabación activa', 'Inicia una partida o usa "Grabar Prueba"', '⚠️', 'amber');
    return { ok: false, error: 'No hay ninguna grabación activa' };
  }
  const recSec = Math.max(0, Number(((Date.now() - s.startedAtMs) / 1000).toFixed(1)));
  const title = `Clip ${hotkeyLbl} · ${s.meta.champion || 'Partida'} (${formatMmSs(recSec)})`;
  s.events.push({
    id: `clip_${Date.now()}`,
    kind: 'CLIP',
    label: `Clip Manual (${hotkeyLbl})`,
    icon: '⭐',
    color: '#c084fc',
    important: true,
    recSec,
    gameTimeSec: Math.round(recSec)
  });

  const pre = Number(recorderConfig.preClipSec || 20);
  const post = Number(recorderConfig.postClipSec || 5);
  showRecToast(`Clip marcado (${hotkeyLbl})`, `Guardando -${pre}s / +${post}s...`, '⭐', 'purple');
  scheduleLiveHighlightClip(s, recSec, title, '⭐');
  return { ok: true, recSec, title };
}

async function copyFileSafe(src, dest) {
  await fsp.copyFile(src, dest);
}

async function extractClipInternal({ sourcePath, clipId, startSec, endSec, title, meta = {}, eventsInRange = [], autoHighlight = false }) {
  const bins = await ensureFfmpegInstalled();
  if (!bins?.ok || !bins.ffmpegPath) return { ok: false, error: bins?.error || 'FFmpeg no disponible' };
  const dir = getClipsStorageDir();
  const clipMp4 = path.join(dir, 'clips', `${clipId}.mp4`);
  const thumbJpg = path.join(dir, 'thumbs', `${clipId}.jpg`);
  const dur = Math.max(2, Number((endSec - startSec).toFixed(2)));
  const ss = Math.max(0, Number(startSec.toFixed(2)));

  activeState.pendingJobs++;
  try {
    const ext = path.extname(sourcePath).toLowerCase();
    // Fast copy when source is H.264/MP4; re-encode audio to AAC if raw container is WebM
    let args = [];
    if (ext === '.mp4') {
      args = ['-hide_banner', '-y', '-err_detect', 'ignore_err', '-ss', String(ss), '-i', sourcePath, '-t', String(dur), '-c', 'copy', '-movflags', '+faststart', clipMp4];
    } else {
      args = ['-hide_banner', '-y', '-err_detect', 'ignore_err', '-ss', String(ss), '-i', sourcePath, '-t', String(dur), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', clipMp4];
    }
    let res = await execFileAsync(bins.ffmpegPath, args, 45000);
    if (!res.ok || !fs.existsSync(clipMp4) || fs.statSync(clipMp4).size < 5000) {
      // Fallback hardware transcode if stream cut had non-keyframe codec quirk
      const encArgs = getFastVideoEncodeArgs(bins.caps, recorderConfig.bitrateMbps);
      res = await execFileAsync(bins.ffmpegPath, [
        '-hide_banner', '-y', '-err_detect', 'ignore_err',
        '-ss', String(ss), '-i', sourcePath, '-t', String(dur),
        ...encArgs, '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', clipMp4
      ], 90000);
    }

    if (!fs.existsSync(clipMp4) || fs.statSync(clipMp4).size < 2000) {
      throw new Error('El recorte no generó vídeo válido');
    }

    // Generate thumbnail
    const thumbSeek = Math.min(dur * 0.5, Math.max(0.5, dur - 2));
    await execFileAsync(bins.ffmpegPath, ['-hide_banner', '-y', '-ss', String(thumbSeek), '-i', clipMp4, '-vframes', '1', '-vf', 'scale=480:-2', thumbJpg], 15000);

    const stat = fs.statSync(clipMp4);
    const entry = {
      id: clipId,
      type: 'clip',
      title: title || `Clip · ${meta.champion || 'LoL'}`,
      createdAt: Date.now(),
      durationSec: Math.round(dur),
      sizeBytes: stat.size,
      videoPath: clipMp4,
      thumbPath: fs.existsSync(thumbJpg) ? thumbJpg : '',
      starred: !autoHighlight,
      meta: {
        champion: meta.champion || 'LoL',
        enemyLaner: meta.enemyLaner || '',
        gameMode: meta.gameMode || 'SOLOQ',
        kda: meta.kda || '',
        result: meta.result || ''
      },
      events: eventsInRange.map(e => ({ ...e, recSec: Math.max(0, Number((e.recSec - ss).toFixed(1))) }))
    };

    const idx = readIndex().filter(x => x.id !== clipId);
    idx.unshift(entry);
    writeIndex(idx);
    showRecToast('¡Clip guardado!', title, '🎬', 'emerald');
    emitRecorderEvent('clip-saved', entry);
    return { ok: true, clip: entry };
  } catch (err) {
    return { ok: false, error: err?.message || 'Error al recortar clip' };
  } finally {
    activeState.pendingJobs--;
  }
}

async function extractClipFromActiveSession(session, startSec, endSec, title, icon = '🎬') {
  const snapPath = path.join(getClipsStorageDir(), 'matches', `${session.id}_snap_${Date.now()}.${session.rawExt}`);
  try {
    await copyFileSafe(session.rawPath, snapPath);
    const clipId = `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const evs = session.events.filter(e => e.recSec >= startSec && e.recSec <= endSec);
    const out = await extractClipInternal({
      sourcePath: snapPath,
      clipId,
      startSec,
      endSec,
      title,
      meta: session.meta,
      eventsInRange: evs,
      autoHighlight: icon !== '⭐'
    });
    if (out.ok && session) session.clipsCreated.push(out.clip.id);
    return out;
  } finally {
    await fsp.rm(snapPath, { force: true }).catch(() => {});
  }
}

export async function finalizeRecordingSession({ result = '', endKda = '', durationOverrideSec = null } = {}) {
  const s = activeState.session;
  if (!s) return { ok: false, error: 'No active session' };
  if (s.closing) return { ok: false, error: 'Already finalizing' };

  s.closing = true;
  activeState.recording = false;
  activeState.finalizing = true;

  // Cancel timers so we handle pending auto-clips cleanly after final file settles
  for (const t of activeState.pendingTimers) clearTimeout(t);
  activeState.pendingTimers.clear();

  await new Promise(resolve => {
    try {
      s.writeStream.end(() => resolve());
    } catch { resolve(); }
  });

  activeState.session = null;

  try {
    if (!fs.existsSync(s.rawPath) || fs.statSync(s.rawPath).size < 4096) {
      await fsp.rm(s.rawPath, { force: true }).catch(() => {});
      activeState.finalizing = false;
      return { ok: false, error: 'Grabación vacía o demasiado corta' };
    }

    const bins = await ensureFfmpegInstalled();
    const wallDur = Math.max(1, Math.round(durationOverrideSec ?? ((Date.now() - s.startedAtMs) / 1000)));
    if (result) s.meta.result = result;
    if (endKda) s.meta.kda = endKda;

    const keepFullMatch = s.isTest || recorderConfig.mode !== 'clips_only';

    if (keepFullMatch && bins?.ok && bins.ffmpegPath) {
      let remuxArgs = [];
      if (s.rawExt === 'mp4') {
        remuxArgs = ['-hide_banner', '-y', '-err_detect', 'ignore_err', '-i', s.rawPath, '-c', 'copy', '-movflags', '+faststart', s.finalMp4Path];
      } else {
        remuxArgs = ['-hide_banner', '-y', '-err_detect', 'ignore_err', '-i', s.rawPath, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', s.finalMp4Path];
      }
      let remuxRes = await execFileAsync(bins.ffmpegPath, remuxArgs, 180000);
      if (!remuxRes.ok || !fs.existsSync(s.finalMp4Path) || fs.statSync(s.finalMp4Path).size < 4096) {
        const encArgs = getFastVideoEncodeArgs(bins.caps, recorderConfig.bitrateMbps);
        remuxRes = await execFileAsync(bins.ffmpegPath, [
          '-hide_banner', '-y', '-err_detect', 'ignore_err', '-i', s.rawPath,
          ...encArgs, '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', s.finalMp4Path
        ], 240000);
      }

      await fsp.rm(s.rawPath, { force: true }).catch(() => {});

      if (fs.existsSync(s.finalMp4Path) && fs.statSync(s.finalMp4Path).size >= 4096) {
        const probeDur = bins.ffprobePath
          ? await execFileAsync(bins.ffprobePath, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', s.finalMp4Path], 8000)
          : { ok: false };
        const realDur = probeDur.ok && Number(probeDur.stdout.trim()) > 0 ? Math.round(Number(probeDur.stdout.trim())) : wallDur;

        const firstImportant = s.events.find(e => e.important);
        const thumbAt = firstImportant ? Math.max(0.5, firstImportant.recSec) : Math.min(realDur * 0.4, 5);
        await execFileAsync(bins.ffmpegPath, ['-hide_banner', '-y', '-ss', String(thumbAt), '-i', s.finalMp4Path, '-vframes', '1', '-vf', 'scale=480:-2', s.thumbPath], 15000);

        const stat = fs.statSync(s.finalMp4Path);
        const entry = {
          id: s.id,
          type: s.isTest ? 'clip' : 'match',
          title: s.isTest
            ? `Prueba GPU (${bins.caps?.encoderLabel || 'H.264'})`
            : `${s.meta.champion || 'Partida'} · ${s.meta.gameMode || 'SoloQ'}${s.meta.enemyLaner ? ` vs ${s.meta.enemyLaner}` : ''}`,
          createdAt: s.startedAtMs,
          durationSec: realDur,
          sizeBytes: stat.size,
          videoPath: s.finalMp4Path,
          thumbPath: fs.existsSync(s.thumbPath) ? s.thumbPath : '',
          starred: Boolean(s.isTest),
          meta: s.meta,
          events: s.events
        };

        const idx = readIndex().filter(x => x.id !== s.id);
        idx.unshift(entry);
        writeIndex(idx);
        await enforceStorageLimit();
        emitRecorderEvent('match-saved', entry);
        showRecToast(s.isTest ? 'Prueba guardada' : 'Partida guardada', `${entry.title} (${formatMmSs(realDur)})`, '🎥', 'emerald');
        activeState.finalizing = false;
        return { ok: true, recording: entry };
      }
    }

    // In 'clips_only' mode, extract any remaining kills/clips cleanly before wiping temp raw
    if (!keepFullMatch && fs.existsSync(s.rawPath)) {
      const importantKills = s.events.filter(e => e.kind === 'KILL' || e.kind === 'MULTIKILL' || e.kind === 'CLIP');
      for (const ev of importantKills) {
        const pre = Number(recorderConfig.preClipSec || 20);
        const post = Number(recorderConfig.postClipSec || 5);
        const ss = Math.max(0, ev.recSec - pre);
        const ee = Math.min(wallDur, ev.recSec + post);
        const already = s.clipsCreated.length > 0 && readIndex().some(x => x.type === 'clip' && Math.abs(x.createdAt - (s.startedAtMs + ev.recSec * 1000)) < 6000);
        if (!already && ee - ss >= 3) {
          await extractClipInternal({
            sourcePath: s.rawPath,
            clipId: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            startSec: ss,
            endSec: ee,
            title: `${ev.label} · ${s.meta.champion}`,
            meta: s.meta,
            eventsInRange: s.events.filter(x => x.recSec >= ss && x.recSec <= ee),
            autoHighlight: ev.kind !== 'CLIP'
          });
        }
      }
      await fsp.rm(s.rawPath, { force: true }).catch(() => {});
      await enforceStorageLimit();
      activeState.finalizing = false;
      return { ok: true, mode: 'clips_only' };
    }

    await fsp.rm(s.rawPath, { force: true }).catch(() => {});
    activeState.finalizing = false;
    return { ok: false, error: 'No se pudo finalizar el vídeo' };
  } catch (err) {
    activeState.finalizing = false;
    activeState.lastError = err?.message || 'Error finalizando grabación';
    await fsp.rm(s.rawPath, { force: true }).catch(() => {});
    return { ok: false, error: activeState.lastError };
  }
}

export async function createClipFromRecording(recId, { startSec = 0, endSec = 25, title = '', autoHighlight = false } = {}) {
  const idx = readIndex();
  const rec = idx.find(x => x.id === recId);
  if (!rec || !fs.existsSync(rec.videoPath)) {
    return { ok: false, error: 'Grabación no encontrada en disco' };
  }
  const s = Math.max(0, Number(startSec || 0));
  const e = Math.min(rec.durationSec || 99999, Math.max(s + 2, Number(endSec || (s + 25))));
  const clipId = `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const evs = (rec.events || []).filter(ev => ev.recSec >= s && ev.recSec <= e);
  return extractClipInternal({
    sourcePath: rec.videoPath,
    clipId,
    startSec: s,
    endSec: e,
    title: title || `Highlight · ${rec.meta?.champion || 'LoL'} (${formatMmSs(s)})`,
    meta: rec.meta || {},
    eventsInRange: evs,
    autoHighlight
  });
}

export function listRecordings() {
  const items = readIndex();
  const valid = items.filter(it => it.videoPath && fs.existsSync(it.videoPath));
  if (valid.length !== items.length) writeIndex(valid);
  return valid;
}

export function getRecordingById(id) {
  return readIndex().find(x => x.id === id) || null;
}

export function toggleStarRecording(id) {
  const items = readIndex();
  const target = items.find(x => x.id === id);
  if (!target) return { ok: false, error: 'No encontrado' };
  target.starred = !target.starred;
  writeIndex(items);
  return { ok: true, starred: target.starred };
}

export async function deleteRecording(id) {
  const items = readIndex();
  const target = items.find(x => x.id === id);
  if (!target) return { ok: false, error: 'No encontrado' };
  if (target.videoPath) await fsp.rm(target.videoPath, { force: true }).catch(() => {});
  if (target.thumbPath) await fsp.rm(target.thumbPath, { force: true }).catch(() => {});
  writeIndex(items.filter(x => x.id !== id));
  return { ok: true };
}

export async function enforceStorageLimit() {
  const maxBytes = Number(recorderConfig.maxStorageGb || 25) * 1024 * 1024 * 1024;
  let items = listRecordings();
  let used = items.reduce((a, b) => a + Number(b.sizeBytes || 0), 0);
  if (used <= maxBytes) return { usedBytes: used, deleted: 0 };

  // Sort oldest first; prune unstarred full matches first, then unstarred clips
  const candidates = [...items]
    .filter(x => !x.starred)
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'match' ? -1 : 1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });

  let deleted = 0;
  for (const c of candidates) {
    if (used <= maxBytes) break;
    await deleteRecording(c.id);
    used -= Number(c.sizeBytes || 0);
    deleted++;
  }
  return { usedBytes: Math.max(0, used), deleted };
}

export function setRecorderError(msg = '') {
  activeState.lastError = msg ? String(msg) : null;
  if (msg) {
    activeState.recording = false;
    activeState.finalizing = false;
    showRecToast('Error de grabación', String(msg).slice(0, 70), '⚠️', 'red');
  }
}

export function getRecorderStatusPayload() {
  const bins = findFfmpegBinaries();
  const items = listRecordings();
  const usedBytes = items.reduce((acc, it) => acc + Number(it.sizeBytes || 0), 0);
  const s = activeState.session;
  const freshToast = activeState.lastToast && (Date.now() - activeState.lastToast.ts) < 4200
    ? activeState.lastToast
    : null;

  return {
    config: getRecorderConfig(),
    ffmpeg: {
      installed: Boolean(bins.ffmpegPath),
      ffmpegPath: bins.ffmpegPath,
      installing: installState.installing,
      progressPct: bins.ffmpegPath ? 100 : installState.progressPct,
      stage: bins.ffmpegPath ? 'Listo' : installState.stage,
      error: installState.error,
      encoder: installState.caps?.encoder || '',
      encoderLabel: installState.caps?.encoderLabel || (bins.ffmpegPath ? 'Detectando...' : 'No instalado'),
      availableHardware: installState.caps?.availableHardware || []
    },
    active: {
      recording: activeState.recording,
      finalizing: activeState.finalizing,
      sessionId: s?.id || null,
      isTest: Boolean(s?.isTest),
      durationSec: s ? Math.round((Date.now() - s.startedAtMs) / 1000) : 0,
      bytesWritten: s?.bytesWritten || 0,
      eventsCount: s?.events?.length || 0,
      clipsCount: s?.clipsCreated?.length || 0,
      meta: s?.meta || null,
      lastError: activeState.lastError
    },
    toast: freshToast,
    storage: {
      clipsDir: getClipsStorageDir(),
      usedBytes,
      maxBytes: Number(recorderConfig.maxStorageGb || 25) * 1024 * 1024 * 1024,
      totalCount: items.length,
      matchesCount: items.filter(x => x.type === 'match').length,
      clipsCount: items.filter(x => x.type === 'clip').length
    }
  };
}

function formatMmSs(sec = 0) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
