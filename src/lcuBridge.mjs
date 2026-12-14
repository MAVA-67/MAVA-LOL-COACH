// Official Riot Games LCU (League Client Update) & Live Client Data API Bridge
// Connects strictly to documented local Riot Client lockfile (127.0.0.1) & Config/Champions ItemSets

import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import crypto from 'node:crypto';
import { resolveChampImages, orderSpellIdsFlashOnF } from './opggClient.mjs';
import { enrichSummonersRiftItemSet } from './universalChampEngine.mjs';
import { getCacheDir } from './appPaths.mjs';
import { CANONICAL_ROLES, getChampionRoleRates, predictTeamRoles } from './rolePredictor.mjs';
import {
  classifyMatchQueue,
  classifyTeamFate,
  classifyTeamQuality,
  computeCarryScore0To100,
  isExcludedCustomOrPracticeMatch,
  normalizeRoleCode,
  ordinalRank,
  scoreToTone,
} from './profileKpiEngine.mjs';

const POSSIBLE_LOL_DIRS = [
  process.env.LOL_INSTALL_DIR,
  'C:\\Riot Games\\League of Legends',
  'C:\\Program Files\\Riot Games\\League of Legends',
  'C:\\Program Files (x86)\\Riot Games\\League of Legends',
  'C:\\Games\\Riot Games\\League of Legends',
  'D:\\Riot Games\\League of Legends',
  'D:\\Program Files\\Riot Games\\League of Legends',
  'D:\\Games\\Riot Games\\League of Legends',
  'D:\\Juegos\\Riot Games\\League of Legends',
  'E:\\Riot Games\\League of Legends',
  'F:\\Riot Games\\League of Legends',
  'G:\\Riot Games\\League of Legends'
].filter(Boolean);

// Riot's local LCU & LiveClientData servers use Riot's local self-signed cert on 127.0.0.1
const localHttpsAgent = new https.Agent({ rejectUnauthorized: false });

function readRiotMetadataLolPath() {
  const candidates = [
    path.join(process.env.ProgramData || 'C:\\ProgramData', 'Riot Games', 'Metadata', 'league_of_legends.live', 'league_of_legends.live.product_settings.yaml'),
    path.join(process.env.LOCALAPPDATA || '', 'Riot Games', 'League of Legends')
  ];
  try {
    if (fs.existsSync(candidates[0])) {
      const txt = fs.readFileSync(candidates[0], 'utf8');
      const m = txt.match(/product_install_full_path:\s*"?([^"\r\n]+)"?/i);
      if (m?.[1]) {
        const clean = m[1].trim().replace(/\//g, path.sep);
        if (fs.existsSync(clean)) return clean;
      }
    }
  } catch { /* ignore */ }
  try {
    if (candidates[1] && fs.existsSync(path.join(candidates[1], 'lockfile'))) return candidates[1];
  } catch { /* ignore */ }
  return null;
}

let _cachedLolDir = null;
export function findLolDirectory() {
  if (_cachedLolDir && fs.existsSync(_cachedLolDir)) return _cachedLolDir;
  for (const dir of POSSIBLE_LOL_DIRS) {
    try {
      if (fs.existsSync(dir)) {
        _cachedLolDir = dir;
        return dir;
      }
    } catch { /* ignore */ }
  }
  const metaPath = readRiotMetadataLolPath();
  if (metaPath) {
    _cachedLolDir = metaPath;
    return metaPath;
  }
  return null;
}

// Read live League of Legends HUD scale, scoreboard mirror, and resolution from Config/ (cached by mtime + 4s TTL)
let _hudCfgCache = { ts: 0, cfgMtime: -1, psMtime: -1, out: null };
export function readLolHudConfig() {
  const lolDir = findLolDirectory();
  const now = Date.now();
  if (_hudCfgCache.out && (now - _hudCfgCache.ts) < 4000) {
    return _hudCfgCache.out;
  }
  const out = {
    globalScale: 0.5,
    mirroredScoreboard: false,
    width: 1920,
    height: 1080,
    windowMode: 2
  };
  if (!lolDir) {
    _hudCfgCache = { ts: now, cfgMtime: -1, psMtime: -1, out };
    return out;
  }

  let cfgMtime = 0;
  let psMtime = 0;
  const cfgPath = path.join(lolDir, 'Config', 'game.cfg');
  const psPath = path.join(lolDir, 'Config', 'PersistedSettings.json');
  try { cfgMtime = fs.existsSync(cfgPath) ? fs.statSync(cfgPath).mtimeMs : 0; } catch { cfgMtime = 0; }
  try { psMtime = fs.existsSync(psPath) ? fs.statSync(psPath).mtimeMs : 0; } catch { psMtime = 0; }
  if (_hudCfgCache.out && _hudCfgCache.cfgMtime === cfgMtime && _hudCfgCache.psMtime === psMtime) {
    _hudCfgCache.ts = now;
    return _hudCfgCache.out;
  }

  const applyGameCfg = () => {
    try {
      if (!cfgMtime) return;
      const txt = fs.readFileSync(cfgPath, 'utf8');
      const mScale = txt.match(/^\s*GlobalScale\s*=\s*([0-9.]+)/m);
      const mW = txt.match(/^\s*Width\s*=\s*(\d+)/m);
      const mH = txt.match(/^\s*Height\s*=\s*(\d+)/m);
      const mWm = txt.match(/^\s*WindowMode\s*=\s*(\d+)/m);
      if (mScale) out.globalScale = Math.max(0, Math.min(1, Number(mScale[1])));
      if (mW) out.width = Number(mW[1]) || out.width;
      if (mH) out.height = Number(mH[1]) || out.height;
      if (mWm) out.windowMode = Number(mWm[1]);
    } catch { /* ignore */ }
  };

  const applyPersisted = () => {
    try {
      if (!psMtime) return;
      const json = JSON.parse(fs.readFileSync(psPath, 'utf8'));
      for (const fileSec of (json?.files || [])) {
        for (const sec of (fileSec?.sections || [])) {
          if (sec.name === 'HUD') {
            for (const s of (sec.settings || [])) {
              if (s.name === 'GlobalScale') {
                const v = Number(s.value);
                if (!Number.isNaN(v)) out.globalScale = Math.max(0, Math.min(1, v));
              } else if (s.name === 'MirroredScoreboard') {
                out.mirroredScoreboard = String(s.value) === '1';
              }
            }
          }
        }
      }
    } catch { /* ignore */ }
  };

  applyGameCfg();
  applyPersisted();
  // If Riot updated game.cfg more recently than PersistedSettings.json, let game.cfg take priority
  if (cfgMtime > psMtime) {
    applyGameCfg();
  }

  _hudCfgCache = { ts: now, cfgMtime, psMtime, out };
  return out;
}

let _lockfileCache = { ts: 0, value: null };
export function readLockfile() {
  const now = Date.now();
  if (now - _lockfileCache.ts < 2500) return _lockfileCache.value;
  const lolDir = findLolDirectory();
  if (!lolDir) {
    _lockfileCache = { ts: now, value: null };
    return null;
  }
  const lockPath = path.join(lolDir, 'lockfile');
  try {
    if (!fs.existsSync(lockPath)) {
      _lockfileCache = { ts: now, value: null };
      return null;
    }
    const raw = fs.readFileSync(lockPath, 'utf8').trim();
    const [processName, pid, port, password, protocol] = raw.split(':');
    if (!port || !password) {
      _lockfileCache = { ts: now, value: null };
      return null;
    }
    const lock = {
      lolDir,
      processName,
      pid: Number(pid),
      port: Number(port),
      password,
      protocol: protocol || 'https'
    };
    _lockfileCache = { ts: now, value: lock };
    return lock;
  } catch {
    _lockfileCache = { ts: now, value: null };
    return null;
  }
}

export async function getLcuPhaseFast() {
  const lock = readLockfile();
  if (!lock) return 'Offline';
  try {
    const phase = await lcuRequest(lock, 'GET', '/lol-gameflow/v1/gameflow-phase', null, 550);
    return phase || 'None';
  } catch {
    return 'Offline';
  }
}

export function lcuRequest(lock, method, endpoint, body = null, timeoutMs = 1500) {
  return new Promise((resolve, reject) => {
    if (!lock) return reject(new Error('Cliente de League of Legends no detectado (lockfile no activo).'));
    const auth = Buffer.from(`riot:${lock.password}`).toString('base64');
    const payload = body !== null ? JSON.stringify(body) : null;

    const req = https.request({
      hostname: '127.0.0.1',
      port: lock.port,
      path: endpoint,
      method,
      agent: localHttpsAgent,
      timeout: timeoutMs,
      headers: {
        'Authorization': `Basic ${auth}`,
        'Accept': 'application/json',
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {})
      }
    }, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          if (!data) return resolve(null);
          try { resolve(JSON.parse(data)); } catch { resolve(data); }
        } else {
          reject(new Error(`LCU ${method} ${endpoint} -> HTTP ${res.statusCode}: ${data.slice(0, 200)}`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('LCU timeout'));
    });
    req.on('error', err => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
}

// Official Riot Live Client Data API (Port 2999 during active game)
export function fetchLiveInGameData(timeoutMs = 1000) {
  return new Promise(resolve => {
    const req = https.request({
      hostname: '127.0.0.1',
      port: 2999,
      path: '/liveclientdata/allgamedata',
      method: 'GET',
      agent: localHttpsAgent,
      timeout: timeoutMs
    }, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode === 200 && data) {
          try { return resolve(JSON.parse(data)); } catch { return resolve(null); }
        }
        resolve(null);
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
    req.end();
  });
}

export const MAYHEM_QUEUE_IDS = new Set([2400, 2401, 2403, 2405, 2410, 2450, 3240, 3270, 3280]);
export const ARAM_QUEUE_IDS = new Set([65, 100, 450, 720, ...MAYHEM_QUEUE_IDS]);

function collectSessionModeText(gfSession = null, liveData = null) {
  const q = gfSession?.gameData?.queue || {};
  const m = gfSession?.map || {};
  const g = liveData?.gameData || {};
  const mutators = Array.isArray(m.gameMutators) ? m.gameMutators.join(' ') : '';
  return [
    q.gameMode, q.type, q.name, q.description, q.shortName, q.category, q.gameTypeConfig?.name,
    gfSession?.gameData?.gameName,
    m.gameMode, m.mapStringId, m.name, m.description, mutators,
    g.gameMode, g.mapName
  ].filter(Boolean).join(' ').toUpperCase();
}

export function isMayhemQueue(queueId = 0, gameMode = '', extraCtx = null) {
  const q = Number(queueId || 0);
  const gm = String(gameMode || '').toUpperCase();
  if (MAYHEM_QUEUE_IDS.has(q) || gm === 'KIWI' || gm === 'CHERRY') return true;
  if (!extraCtx) return false;

  const { gfSession = null, liveData = null } = extraCtx;
  const metaText = collectSessionModeText(gfSession, liveData);
  if (/KIWI|CHERRY|MAYHEM|CAOS|AUGMENT|AUMENTO/i.test(metaText)) return true;

  // Custom ARAM Mayhem often reports queueId=0 and gameMode="ARAM" / Map12, but Augments replace standard Keystone Runes
  const mapId = Number(liveData?.gameData?.mapNumber || gfSession?.map?.id || 0);
  const isHowlingAbyss = gm === 'ARAM' || mapId === 12 || /MAP12|HA_|HOWLING_ABYSS/i.test(metaText);
  if (isHowlingAbyss && liveData) {
    const players = Array.isArray(liveData.allPlayers) ? liveData.allPlayers : [];
    const apKeystone = Number(liveData.activePlayer?.fullRunes?.keystone?.id || 0);
    const apPrimary = Number(liveData.activePlayer?.fullRunes?.primaryRuneTree?.id || 0);
    const anyPlayerKeystone = players.some(p => Number(p?.runes?.keystone?.id || 0) > 0);
    if (players.length > 0 && !anyPlayerKeystone && apKeystone === 0 && apPrimary === 0) {
      return true;
    }
  }
  return false;
}

export function isAramQueue(queueId = 0, gameMode = '', extraCtx = null) {
  const q = Number(queueId || 0);
  const gm = String(gameMode || '').toUpperCase();
  if (ARAM_QUEUE_IDS.has(q) || gm === 'ARAM' || gm === 'KIWI') return true;
  if (extraCtx) {
    const mapId = Number(extraCtx.liveData?.gameData?.mapNumber || extraCtx.gfSession?.map?.id || 0);
    if (mapId === 12) return true;
  }
  return false;
}

function normalizePosition(pos = '') {
  const p = String(pos).toLowerCase();
  if (p === 'middle' || p === 'mid') return 'MID';
  if (p === 'top') return 'TOP';
  if (p === 'jungle' || p === 'jgl') return 'JGL';
  if (p === 'bottom' || p === 'bot' || p === 'adc') return 'ADC';
  if (p === 'utility' || p === 'support' || p === 'sup') return 'SUP';
  return '';
}

const puuidSummonerCache = new Map();
const puuidMasteryCache = new Map();
const ROLE_SORT_ORDER = { TOP: 0, JGL: 1, MID: 2, ADC: 3, SUP: 4 };

export async function detectLcuRegion(lock) {
  if (!lock) return 'euw';
  try {
    const data = await lcuRequest(lock, 'GET', '/riotclient/region-locale', null, 800);
    const r = String(data?.region || '').toUpperCase();
    if (r === 'EUW') return 'euw';
    if (r === 'EUNE') return 'eune';
    if (r === 'NA') return 'na';
    if (r === 'LA1' || r === 'LAN') return 'lan';
    if (r === 'LA2' || r === 'LAS') return 'las';
    if (r === 'BR') return 'br';
    if (r === 'KR') return 'kr';
    if (r === 'TR') return 'tr';
    if (r === 'OC1' || r === 'OCE') return 'oce';
    if (r === 'JP') return 'jp';
  } catch { /* ignore */ }
  return 'euw';
}

async function resolveLcuPlayerExtras(lock, puuid, summonerId, championId) {
  let riotId = '';
  let masteryPoints = 0;
  let masteryLevel = 0;

  if (lock && puuid) {
    if (puuidSummonerCache.has(puuid)) {
      riotId = puuidSummonerCache.get(puuid);
    } else {
      try {
        const s = await lcuRequest(lock, 'GET', `/lol-summoner/v2/summoners/puuid/${puuid}`, null, 900);
        if (s?.gameName && s?.tagLine) {
          riotId = `${s.gameName}#${s.tagLine}`;
          puuidSummonerCache.set(puuid, riotId);
        }
      } catch { /* ignore */ }
    }

    if (championId > 0) {
      let list = puuidMasteryCache.get(puuid);
      if (!list) {
        try {
          list = await lcuRequest(lock, 'GET', `/lol-champion-mastery/v1/${puuid}/champion-mastery`, null, 900);
        } catch {
          if (summonerId) {
            list = await lcuRequest(lock, 'GET', `/lol-collections/v1/inventories/${summonerId}/champion-mastery`, null, 900).catch(() => null);
          }
        }
        if (Array.isArray(list)) puuidMasteryCache.set(puuid, list);
      }
      if (Array.isArray(list)) {
        const hit = list.find(m => Number(m?.championId) === Number(championId));
        if (hit) {
          masteryPoints = Number(hit.championPoints || 0);
          masteryLevel = Number(hit.championLevel || 0);
        }
      }
    }
  }

  return { riotId, masteryPoints, masteryLevel };
}

let _overlayInGameMetaCache = null;

export async function getOverlayLiveContext(catalog) {
  const liveData = await fetchLiveInGameData(750);
  const events = Array.isArray(liveData?.events?.Events) ? liveData.events.Events : [];
  const hasGameStartEvent = events.some(e => e?.EventName === 'GameStart');
  const gameTimeSec = Number(liveData?.gameData?.gameTime || 0);

  const isMatchStarted = Boolean(
    liveData &&
    liveData.activePlayer &&
    Array.isArray(liveData.allPlayers) &&
    hasGameStartEvent &&
    gameTimeSec >= 1.5
  );

  // Fast path during an active match: skip LCU TLS + 10-player mastery polls for 12s per refresh window
  if (isMatchStarted && _overlayInGameMetaCache) {
    const matchKey = `${liveData.gameData?.gameMode || ''}|${liveData.gameData?.mapNumber || 0}|${liveData.activePlayer?.riotId || liveData.activePlayer?.summonerName || ''}|${liveData.allPlayers.length}`;
    const c = _overlayInGameMetaCache;
    if (c.matchKey === matchKey && gameTimeSec >= c.lastGameTimeSec - 10 && (Date.now() - c.ts) < 60_000) {
      c.lastGameTimeSec = gameTimeSec;
      return {
        isLoadingScreen: false,
        isMatchStarted: true,
        phase: c.phase,
        liveData,
        gameMode: c.gameMode,
        queueId: c.queueId,
        isMayhem: c.isMayhem,
        isAram: c.isAram,
        region: c.region,
        myTeamSide: c.myTeamSide,
        allies: c.allies,
        enemies: c.enemies,
        blueTeam: c.blueTeam,
        redTeam: c.redTeam
      };
    }
  }

  const lock = readLockfile();
  const [phase, currentSummoner] = await Promise.all([
    lock ? lcuRequest(lock, 'GET', '/lol-gameflow/v1/gameflow-phase', null, 800).catch(() => 'None') : Promise.resolve('Offline'),
    lock ? lcuRequest(lock, 'GET', '/lol-summoner/v1/current-summoner', null, 800).catch(() => null) : Promise.resolve(null)
  ]);

  const lcuInMatchPhase = ['GameStart', 'InProgress', 'Reconnect'].includes(phase);
  const isLoadingScreen = !isMatchStarted && Boolean(
    lcuInMatchPhase || (liveData && Array.isArray(liveData.allPlayers) && liveData.allPlayers.length > 0)
  );

  if (!isLoadingScreen && !isMatchStarted) {
    _overlayInGameMetaCache = null;
    return {
      isLoadingScreen: false,
      isMatchStarted: false,
      phase,
      liveData: null,
      gameMode: 'CLASSIC',
      queueId: 0,
      isMayhem: false,
      isAram: false,
      region: 'euw',
      allies: [],
      enemies: []
    };
  }

  const [gfSession, region] = await Promise.all([
    lock ? lcuRequest(lock, 'GET', '/lol-gameflow/v1/session', null, 900).catch(() => null) : Promise.resolve(null),
    detectLcuRegion(lock)
  ]);

  const queueId = Number(gfSession?.gameData?.queue?.id || 0);
  const gameMode = String(liveData?.gameData?.gameMode || gfSession?.gameData?.queue?.gameMode || 'CLASSIC').toUpperCase();
  const isMayhem = isMayhemQueue(queueId, gameMode, { gfSession, liveData });
  const isAram = isAramQueue(queueId, gameMode, { gfSession, liveData });

  const t1 = Array.isArray(gfSession?.gameData?.teamOne) ? gfSession.gameData.teamOne : [];
  const t2 = Array.isArray(gfSession?.gameData?.teamTwo) ? gfSession.gameData.teamTwo : [];
  const livePlayers = Array.isArray(liveData?.allPlayers) ? liveData.allPlayers : [];
  const ap = liveData?.activePlayer || {};

  // Build exact lookup from livePlayers + capture Riot's exact per-team visual Loading Screen card index
  const liveByKey = new Map();
  const teamLiveIdxCounter = { BLUE: 0, RED: 0 };
  const enrichedLive = livePlayers.map(lp => {
    const teamSide = String(lp?.team || 'ORDER').toUpperCase() === 'CHAOS' ? 'RED' : 'BLUE';
    const liveIdx = teamLiveIdxCounter[teamSide]++;
    const ddKey = String(lp?.rawChampionName || '').split('_').pop() || lp?.championName || '';
    const imgs = resolveChampImages(catalog || {}, 0, ddKey);
    const rid = lp?.riotId || (lp?.riotIdGameName && lp?.riotIdTagLine ? `${lp.riotIdGameName}#${lp.riotIdTagLine}` : '');
    const rec = { ...lp, _teamSide: teamSide, _liveIdx: liveIdx, _champName: imgs.name || lp?.championName || '', _ddKey: ddKey };
    if (rid) liveByKey.set(`rid:${rid.toLowerCase()}`, rec);
    if (lp?.summonerName) liveByKey.set(`sum:${String(lp.summonerName).toLowerCase()}`, rec);
    if (rec._champName) liveByKey.set(`champ:${teamSide}:${rec._champName.toLowerCase()}`, rec);
    if (ddKey) liveByKey.set(`champ:${teamSide}:${ddKey.toLowerCase()}`, rec);
    return rec;
  });

  const myPuuid = currentSummoner?.puuid || '';
  const mySumId = currentSummoner?.summonerId || 0;
  const myApRiotId = String(ap?.riotId || (currentSummoner?.gameName && currentSummoner?.tagLine ? `${currentSummoner.gameName}#${currentSummoner.tagLine}` : '')).toLowerCase();
  const mySumName = String(ap?.summonerName || currentSummoner?.displayName || '').toLowerCase();

  const matchesMeRaw = (p) => {
    if (!p) return false;
    if (myPuuid && p.puuid && p.puuid === myPuuid) return true;
    if (mySumId && Number(p.summonerId) === Number(mySumId)) return true;
    const r = p.gameName && p.tagLine ? `${p.gameName}#${p.tagLine}`.toLowerCase() : String(p.riotId || '').toLowerCase();
    if (myApRiotId && r && r === myApRiotId) return true;
    if (mySumName && p.summonerName && String(p.summonerName).toLowerCase() === mySumName) return true;
    return false;
  };

  let myTeamSide = 'BLUE';
  let allies = [];
  let enemies = [];

  if (t1.length || t2.length) {
    const inT1 = t1.some(matchesMeRaw);
    const inT2 = t2.some(matchesMeRaw);
    const meLive = enrichedLive.find(lp =>
      (myApRiotId && String(lp.riotId || '').toLowerCase() === myApRiotId) ||
      (mySumName && String(lp.summonerName || '').toLowerCase() === mySumName)
    );
    if (inT1) myTeamSide = 'BLUE';
    else if (inT2) myTeamSide = 'RED';
    else if (meLive) myTeamSide = meLive._teamSide;

    const enrichTeam = async (list, teamSide) => Promise.all(list.map(async (p, idx) => {
      const champId = Number(p.championId || 0);
      const imgs = resolveChampImages(catalog || {}, champId, p.championName);
      const extras = await resolveLcuPlayerExtras(lock, p.puuid, p.summonerId, champId);
      const baseRiotId = (p.gameName && p.tagLine ? `${p.gameName}#${p.tagLine}` : '') || extras.riotId || '';
      const liveMatch =
        (baseRiotId ? liveByKey.get(`rid:${baseRiotId.toLowerCase()}`) : null) ||
        (p.summonerName ? liveByKey.get(`sum:${String(p.summonerName).toLowerCase()}`) : null) ||
        liveByKey.get(`champ:${teamSide}:${String(imgs.name || '').toLowerCase()}`) ||
        liveByKey.get(`champ:${teamSide}:${String(imgs.ddKey || '').toLowerCase()}`) ||
        null;
      const liveRiotId = liveMatch?.riotId || (liveMatch?.riotIdGameName && liveMatch?.riotIdTagLine ? `${liveMatch.riotIdGameName}#${liveMatch.riotIdTagLine}` : '');
      const riotId = liveRiotId || baseRiotId || p.summonerName || '';
      const pos = normalizePosition(liveMatch?.position || '') || normalizePosition(p.selectedPosition || '');
      const isMe = matchesMeRaw(p) || Boolean(myApRiotId && riotId.toLowerCase() === myApRiotId);
      return {
        slotIndex: idx,
        liveSlotIndex: liveMatch ? liveMatch._liveIdx : null,
        teamSide,
        isMe,
        puuid: p.puuid || '',
        summonerId: p.summonerId || 0,
        teamParticipantId: p.teamParticipantId || p.partyId || null,
        riotId,
        summonerName: riotId || p.summonerName || '',
        championId: champId,
        championName: imgs.name || liveMatch?._champName || `Champ ${champId}`,
        position: pos,
        masteryPoints: extras.masteryPoints,
        masteryLevel: extras.masteryLevel
      };
    }));

    const [blueEnriched, redEnriched] = await Promise.all([
      enrichTeam(t1, 'BLUE'),
      enrichTeam(t2, 'RED')
    ]);
    allies = myTeamSide === 'BLUE' ? blueEnriched : redEnriched;
    enemies = myTeamSide === 'BLUE' ? redEnriched : blueEnriched;
  } else if (enrichedLive.length) {
    const me = enrichedLive.find(lp =>
      (myApRiotId && String(lp.riotId || '').toLowerCase() === myApRiotId) ||
      (mySumName && String(lp.summonerName || '').toLowerCase() === mySumName)
    ) || enrichedLive[0];
    myTeamSide = me?._teamSide || 'BLUE';
    const mapLive = (lp) => {
      const imgs = resolveChampImages(catalog || {}, 0, lp._ddKey);
      const liveRiotId = lp.riotId || (lp.riotIdGameName && lp.riotIdTagLine ? `${lp.riotIdGameName}#${lp.riotIdTagLine}` : '');
      return {
        slotIndex: lp._liveIdx,
        liveSlotIndex: lp._liveIdx,
        teamSide: lp._teamSide,
        isMe: lp === me,
        riotId: liveRiotId,
        summonerName: liveRiotId || lp.summonerName || '',
        championId: imgs.id || 0,
        championName: imgs.name || lp.championName,
        position: normalizePosition(lp.position),
        teamParticipantId: null,
        masteryPoints: 0,
        masteryLevel: 0
      };
    };
    const blueList = enrichedLive.filter(p => p._teamSide === 'BLUE').map(mapLive);
    const redList = enrichedLive.filter(p => p._teamSide === 'RED').map(mapLive);
    allies = myTeamSide === 'BLUE' ? blueList : redList;
    enemies = myTeamSide === 'BLUE' ? redList : blueList;
  }

  const sortTeam = arr => {
    const distinctRoles = new Set(arr.map(x => x.position).filter(Boolean));
    const useLiveVisualOrder = (isAram || isMayhem) || (arr.every(x => x.liveSlotIndex != null) && distinctRoles.size < Math.min(4, arr.length));
    return [...arr].sort((a, b) => {
      if (useLiveVisualOrder) {
        return (a.liveSlotIndex ?? a.slotIndex ?? 0) - (b.liveSlotIndex ?? b.slotIndex ?? 0);
      }
      const ra = ROLE_SORT_ORDER[a.position] ?? (50 + (a.liveSlotIndex ?? a.slotIndex ?? 0));
      const rb = ROLE_SORT_ORDER[b.position] ?? (50 + (b.liveSlotIndex ?? b.slotIndex ?? 0));
      if (ra !== rb) return ra - rb;
      return (a.liveSlotIndex ?? a.slotIndex ?? 0) - (b.liveSlotIndex ?? b.slotIndex ?? 0);
    });
  };

  const alliesSorted = sortTeam(allies);
  const enemiesSorted = sortTeam(enemies);
  const blueTeam = myTeamSide === 'BLUE' ? alliesSorted : enemiesSorted;
  const redTeam = myTeamSide === 'RED' ? alliesSorted : enemiesSorted;

  if (isMatchStarted && liveData?.allPlayers?.length) {
    const matchKey = `${liveData.gameData?.gameMode || ''}|${liveData.gameData?.mapNumber || 0}|${liveData.activePlayer?.riotId || liveData.activePlayer?.summonerName || ''}|${liveData.allPlayers.length}`;
    _overlayInGameMetaCache = {
      ts: Date.now(),
      lastGameTimeSec: gameTimeSec,
      matchKey,
      phase,
      gameMode,
      queueId,
      isMayhem,
      isAram,
      region,
      myTeamSide,
      allies: alliesSorted,
      enemies: enemiesSorted,
      blueTeam,
      redTeam
    };
  }

  return {
    isLoadingScreen,
    isMatchStarted,
    phase,
    liveData,
    gameMode,
    queueId,
    isMayhem,
    isAram,
    region,
    myTeamSide,
    allies: alliesSorted,
    enemies: enemiesSorted,
    blueTeam,
    redTeam
  };
}

function extractRawChampAlias(rawChampionName = '') {
  const raw = String(rawChampionName || '').trim();
  if (!raw) return '';
  if (raw.includes('/')) {
    const m = raw.match(/Characters\/([^/]+)/i);
    if (m?.[1]) return m[1];
  }
  return raw.split('_').pop() || '';
}

function resolveLivePlayerChamp(catalog, rawChampionName, championName) {
  const rawAlias = extractRawChampAlias(rawChampionName);
  if (rawAlias) {
    const first = resolveChampImages(catalog || {}, 0, rawAlias);
    if (first?.id > 0) return first;
  }
  if (championName) {
    const second = resolveChampImages(catalog || {}, 0, championName);
    if (second?.id > 0 || !rawAlias) return second;
  }
  return resolveChampImages(catalog || {}, 0, rawAlias || championName);
}

function buildInGameSnapshotFromLiveData(liveData, catalog, { queueId = 0, queueGameMode = '', gameflowSession = null } = {}) {
  if (!liveData?.allPlayers?.length) return null;
  const ap = liveData.activePlayer || {};
  const allPlayers = Array.isArray(liveData.allPlayers) ? liveData.allPlayers : [];
  const toItems = raw => (Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw) : []));
  const normId = s => String(s || '').trim().toLowerCase();
  const apRiot = normId(ap.riotId || (ap.riotIdGameName && ap.riotIdTagLine ? `${ap.riotIdGameName}#${ap.riotIdTagLine}` : ''));
  const apSum = normId(ap.summonerName || ap.riotIdGameName || '');
  const apBase = apRiot.includes('#') ? apRiot.split('#')[0] : '';
  const meRow = allPlayers.find(p => {
    const pRiot = normId(p.riotId || (p.riotIdGameName && p.riotIdTagLine ? `${p.riotIdGameName}#${p.riotIdTagLine}` : ''));
    const pSum = normId(p.summonerName || p.riotIdGameName || '');
    return (apRiot && pRiot && pRiot === apRiot) ||
      (apSum && pSum && pSum === apSum) ||
      (apBase && pSum && pSum === apBase);
  }) || allPlayers[0] || {};
  const myTeamTag = meRow.team || 'ORDER';

  const toParticipant = (e) => {
    const rawAlias = extractRawChampAlias(e.rawChampionName);
    const imgs = resolveLivePlayerChamp(catalog, e.rawChampionName, e.championName);
    const pos = normalizePosition(e.position);
    return {
      id: imgs.id || 0,
      name: imgs.name || e.championName,
      ddKey: imgs.ddKey || rawAlias,
      icon: imgs.icon || '',
      role: pos,
      championName: imgs.name || e.championName,
      position: pos,
      level: e.level,
      kills: e.scores?.kills || 0,
      deaths: e.scores?.deaths || 0,
      assists: e.scores?.assists || 0,
      cs: e.scores?.creepScore || 0,
      items: toItems(e.items).map(it => ({ id: it.itemID, name: it.displayName, price: it.price }))
    };
  };

  const allies = allPlayers.filter(p => p.team === myTeamTag && p !== meRow).map(toParticipant);
  const enemies = allPlayers.filter(p => p.team !== myTeamTag).map(toParticipant);

  const gameTimeSec = liveData.gameData?.gameTime || 0;
  const myCs = meRow.scores?.creepScore || 0;
  const myPos = normalizePosition(meRow.position) || 'MID';
  const enemyJunglerRow = allPlayers.find(p =>
    p.team !== myTeamTag &&
    (normalizePosition(p.position) === 'JGL' ||
      /smite|aplastar|castigo/i.test(p.summonerSpells?.summonerSpellOne?.displayName || '') ||
      /smite|aplastar|castigo/i.test(p.summonerSpells?.summonerSpellTwo?.displayName || ''))
  );
  const directEnemyRow = enemies.find(e => e.position === myPos) || enemies[0] || null;

  const effectiveMode = String(liveData.gameData?.gameMode || queueGameMode || 'CLASSIC');
  const rawChampAlias = extractRawChampAlias(meRow.rawChampionName);
  const myImgs = resolveLivePlayerChamp(catalog, meRow.rawChampionName, meRow.championName);
  return {
    gameTimeSec,
    gameTimeFormatted: `${Math.floor(gameTimeSec / 60)}:${String(Math.floor(gameTimeSec % 60)).padStart(2, '0')}`,
    gameMode: effectiveMode,
    isMayhem: isMayhemQueue(queueId, effectiveMode, { gfSession: gameflowSession, liveData }),
    isDead: Boolean(meRow.isDead),
    championId: myImgs.id || 0,
    championName: myImgs.name || meRow.championName || '',
    championDdKey: myImgs.ddKey || rawChampAlias,
    championIcon: myImgs.icon || '',
    position: myPos,
    level: ap.level || meRow.level || 1,
    abilities: ap.abilities || null,
    currentGold: Math.round(ap.currentGold || 0),
    kills: meRow.scores?.kills || 0,
    deaths: meRow.scores?.deaths || 0,
    assists: meRow.scores?.assists || 0,
    cs: myCs,
    wardScore: Number(meRow.scores?.wardScore || 0),
    csPerMin: gameTimeSec > 60 ? Number((myCs / (gameTimeSec / 60)).toFixed(2)) : 0,
    myItems: toItems(meRow.items).map(it => ({ id: it.itemID, name: it.displayName, price: it.price, count: it.count || 1 })),
    enemyLanerName: directEnemyRow?.championName || '',
    enemyJunglerName: enemyJunglerRow?.championName || '',
    rawActivePlayer: ap,
    rawAllPlayers: allPlayers,
    rawEvents: liveData.events?.Events || [],
    allies,
    enemies
  };
}

function buildLoadingDraftFromSession(gameflowSession, currentSummoner, catalog, { queueId = 0, queueGameMode = '' } = {}) {
  const t1 = Array.isArray(gameflowSession?.gameData?.teamOne) ? gameflowSession.gameData.teamOne : [];
  const t2 = Array.isArray(gameflowSession?.gameData?.teamTwo) ? gameflowSession.gameData.teamTwo : [];
  const selections = Array.isArray(gameflowSession?.gameData?.playerChampionSelections)
    ? gameflowSession.gameData.playerChampionSelections
    : [];
  if (!t1.length && !t2.length && !selections.length) return null;
  const myPuuid = currentSummoner?.puuid || '';
  const mySumId = currentSummoner?.summonerId || 0;
  const myRiot = currentSummoner?.gameName && currentSummoner?.tagLine ? `${currentSummoner.gameName}#${currentSummoner.tagLine}`.toLowerCase() : '';
  const isMe = (p) => (myPuuid && p?.puuid === myPuuid) || (mySumId && Number(p?.summonerId) === Number(mySumId)) || (myRiot && p?.gameName && p?.tagLine && `${p.gameName}#${p.tagLine}`.toLowerCase() === myRiot);
  const inT1 = t1.some(isMe);
  const myRaw = inT1 ? t1 : (t2.some(isMe) ? t2 : t1);
  const enRaw = myRaw === t1 ? t2 : t1;
  const findSelectionCid = (p) => {
    const direct = Number(p?.championId || 0);
    if (direct > 0) return direct;
    const hit = selections.find(s =>
      (p?.puuid && s?.puuid === p.puuid) ||
      (p?.summonerId && Number(s?.summonerId) === Number(p.summonerId)) ||
      (p?.summonerInternalName && s?.summonerInternalName === p.summonerInternalName)
    );
    return Number(hit?.championId || 0);
  };
  const mapSlot = (p) => {
    const cid = findSelectionCid(p);
    const imgs = cid > 0 ? resolveChampImages(catalog || {}, cid, null) : { id: 0, name: '', ddKey: '', icon: '' };
    const role = normalizePosition(p?.selectedPosition) || 'FLEX';
    return { id: imgs.id || cid, name: imgs.name || '', ddKey: imgs.ddKey || '', icon: imgs.icon || '', role, position: role, championName: imgs.name || '' };
  };
  const meRaw = myRaw.find(isMe) || myRaw[0] || selections.find(isMe) || selections[0];
  const meSlot = mapSlot(meRaw);
  const allies = myRaw.filter(p => p !== meRaw).map(mapSlot).filter(s => s.id > 0);
  const enemies = enRaw.map(mapSlot).filter(s => s.id > 0);
  if (!meSlot.id && !enemies.length) return null;
  return {
    gameTimeSec: 0,
    gameTimeFormatted: '0:00',
    gameMode: queueGameMode || 'CLASSIC',
    isMayhem: isMayhemQueue(queueId, queueGameMode, { gfSession: gameflowSession }),
    isLoadingScreen: true,
    championId: meSlot.id,
    championName: meSlot.name,
    championDdKey: meSlot.ddKey,
    championIcon: meSlot.icon,
    position: meSlot.role === 'FLEX' ? 'MID' : meSlot.role,
    level: 1,
    currentGold: 500,
    kills: 0,
    deaths: 0,
    assists: 0,
    cs: 0,
    csPerMin: 0,
    myItems: [],
    allies,
    enemies
  };
}

export async function getLiveClientSnapshot(catalog, roleRates = null) {
  const lolDir = findLolDirectory();
  const lock = readLockfile();

  if (!lock) {
    const liveNoLock = await fetchLiveInGameData(950);
    const inGameNoLock = buildInGameSnapshotFromLiveData(liveNoLock, catalog);
    if (inGameNoLock) {
      return {
        lcuConnected: true,
        lolInstalled: Boolean(lolDir),
        lolDir,
        phase: 'InProgress',
        queueId: 0,
        gameMode: inGameNoLock.gameMode,
        isMayhem: Boolean(inGameNoLock.isMayhem),
        isAram: false,
        summoner: null,
        champSelect: null,
        inGame: inGameNoLock
      };
    }
    return {
      lcuConnected: false,
      lolInstalled: Boolean(lolDir),
      lolDir,
      phase: 'Offline',
      summoner: null,
      champSelect: null,
      inGame: null
    };
  }

  let phase = 'None';
  let currentSummoner = null;
  let gameflowSession = null;
  let regionLocale = null;
  try {
    [phase, currentSummoner, gameflowSession, regionLocale] = await Promise.all([
      lcuRequest(lock, 'GET', '/lol-gameflow/v1/gameflow-phase').catch(() => 'None'),
      lcuRequest(lock, 'GET', '/lol-summoner/v1/current-summoner').catch(() => null),
      lcuRequest(lock, 'GET', '/lol-gameflow/v1/session').catch(() => null),
      lcuRequest(lock, 'GET', '/riotclient/region-locale', null, 500).catch(() => null)
    ]);
  } catch {
    return {
      lcuConnected: false,
      lolInstalled: Boolean(lolDir),
      lolDir,
      phase: 'Offline',
      summoner: null,
      champSelect: null,
      inGame: null
    };
  }

  const queueId = Number(gameflowSession?.gameData?.queue?.id || 0);
  const queueGameMode = String(gameflowSession?.gameData?.queue?.gameMode || '');

  let champSelect = null;
  if (phase === 'ChampSelect') {
    try {
      const [session, rates, currentRunePage, itemSetsDoc] = await Promise.all([
        lcuRequest(lock, 'GET', '/lol-champ-select/v1/session'),
        roleRates ? Promise.resolve(roleRates) : getChampionRoleRates(),
        lcuRequest(lock, 'GET', '/lol-perks/v1/currentpage', null, 700).catch(() => null),
        currentSummoner?.summonerId
          ? lcuRequest(lock, 'GET', `/lol-item-sets/v1/item-sets/${currentSummoner.summonerId}/sets`, null, 700).catch(() => null)
          : Promise.resolve(null)
      ]);
      if (session) {
        const localCellId = session.localPlayerCellId;
        const flatActions = (Array.isArray(session.actions) ? session.actions : []).flat().filter(Boolean);
        const allyCellIds = new Set((session.myTeam || []).map(p => p.cellId));

        const myPickAction = flatActions.find(a => a.actorCellId === localCellId && a.type === 'pick' && !a.completed)
          || flatActions.find(a => a.actorCellId === localCellId && a.type === 'pick');
        const myBanAction = flatActions.find(a => a.actorCellId === localCellId && a.type === 'ban' && !a.completed)
          || flatActions.find(a => a.actorCellId === localCellId && a.type === 'ban');
        const soloPractice = (session.myTeam || []).length === 1;
        const buildRawSlot = (player, isAlly) => {
          const lockedOrSelected = Number(player.championId) > 0 ? Number(player.championId) : 0;
          const actorPick = flatActions.find(a => a.actorCellId === player.cellId && a.type === 'pick' && !a.completed && Number(a.championId) > 0)
            || flatActions.find(a => a.actorCellId === player.cellId && a.type === 'pick' && Number(a.championId) > 0);
          const actionChampId = Number(actorPick?.championId || 0);
          const intentChampId = isAlly && Number(player.championPickIntent) > 0 ? Number(player.championPickIntent) : 0;
          const champId = lockedOrSelected || actionChampId || intentChampId || 0;
          const isHover = !lockedOrSelected && Boolean(actionChampId || intentChampId);
          const imgs = champId > 0 ? resolveChampImages(catalog, champId, null) : null;
          const explicitPos = normalizePosition(player.assignedPosition) || (soloPractice && player.cellId === localCellId ? 'MID' : '');
          return {
            cellId: player.cellId,
            isLocalPlayer: player.cellId === localCellId,
            fixedRole: explicitPos,
            role: explicitPos,
            spell1Id: player.spell1Id || 0,
            spell2Id: player.spell2Id || 0,
            championId: champId,
            isHovered: isHover,
            name: imgs?.name || '',
            ddKey: imgs?.ddKey || '',
            icon: imgs?.icon || ''
          };
        };

        const rawMyTeam = (session.myTeam || []).map(p => buildRawSlot(p, true));
        // For myTeam: Ranked gives assignedPosition on every ally; if absent (Blind/Swiftplay), predict missing ally roles too.
        const myTeamAllAssigned = rawMyTeam.length > 0 && rawMyTeam.every(p => Boolean(p.fixedRole));
        const myTeam = myTeamAllAssigned
          ? rawMyTeam
          : predictTeamRoles(rawMyTeam, rates, catalog?.champList || []).map(slot => ({
              ...slot,
              isLocalPlayer: Boolean(slot.isLocalPlayer || slot.cellId === localCellId)
            }));

        // For theirTeam: Riot NEVER sends reliable enemy assignedPosition in Ranked Champ Select!
        // Always predict optimal 5v5 enemy lanes (TOP/JGL/MID/ADC/SUP) by live champion playRates, NOT pick order!
        const rawTheirPicked = (session.theirTeam || [])
          .map(p => buildRawSlot(p, false))
          .filter(p => p.championId > 0);
        const theirTeam = predictTeamRoles(rawTheirPicked, rates, catalog?.champList || []);

        const me = myTeam.find(p => p.isLocalPlayer) || rawMyTeam.find(p => p.isLocalPlayer) || { role: 'MID' };
        const myPos = me.role || 'MID';

        const enemySameRole = theirTeam.find(e => e.role === myPos && e.championId > 0);
        const enemiesLockedCount = rawTheirPicked.length;
        const timerPhase = String(session.timer?.phase || '');
        const draftCompleted = enemiesLockedCount >= 5 || timerPhase.toUpperCase() === 'FINALIZATION';
        const isBlindPick = !enemySameRole && !draftCompleted;

        const myRawBanIds = [
          ...(session.bans?.myTeamBans || []),
          ...flatActions.filter(a => a.type === 'ban' && a.completed && a.championId > 0 && allyCellIds.has(a.actorCellId)).map(a => a.championId)
        ].filter(id => id > 0);
        const theirRawBanIds = [
          ...(session.bans?.theirTeamBans || []),
          ...flatActions.filter(a => a.type === 'ban' && a.completed && a.championId > 0 && !allyCellIds.has(a.actorCellId)).map(a => a.championId)
        ].filter(id => id > 0);
        const mapBanIds = list => [...new Set(list)].map(id => {
          const imgs = resolveChampImages(catalog, id, null);
          return { id, name: imgs.name, ddKey: imgs.ddKey, icon: imgs.icon };
        });
        const myTeamBans = mapBanIds(myRawBanIds);
        const theirTeamBans = mapBanIds(theirRawBanIds);
        const allBanIds = [...myRawBanIds, ...theirRawBanIds];
        const bans = mapBanIds(allBanIds);

        const rawLocalMyTeam = (session.myTeam || []).find(p => p.cellId === localCellId) || {};
        const mySpell1Id = Number(me.spell1Id || rawLocalMyTeam.spell1Id || 0);
        const mySpell2Id = Number(me.spell2Id || rawLocalMyTeam.spell2Id || 0);
        const timeLeftSec = Math.max(0, Math.ceil(Number(session.timer?.adjustedTimeLeftInPhase || session.timer?.timeLeftInPhase || 0) / 1000));
        const lcuRunePage = currentRunePage ? {
          name: String(currentRunePage.name || ''),
          primaryStyleId: Number(currentRunePage.primaryStyleId || 0),
          subStyleId: Number(currentRunePage.subStyleId || 0),
          selectedPerkIds: Array.isArray(currentRunePage.selectedPerkIds) ? currentRunePage.selectedPerkIds.map(Number) : []
        } : null;
        const lcuSyncedItemSets = Array.isArray(itemSetsDoc?.itemSets)
          ? itemSetsDoc.itemSets
              .filter(s => String(s.uid || '').startsWith('mava-coach-') || String(s.title || '').startsWith('[MAVA COACH]'))
              .map(s => ({
                uid: String(s.uid || ''),
                title: String(s.title || ''),
                associatedChampions: Array.isArray(s.associatedChampions) ? s.associatedChampions.map(Number) : []
              }))
          : [];

        const benchChampions = (session.benchChampions || []).map(bc => {
          const cid = Number(bc?.championId || bc || 0);
          if (!cid) return null;
          const imgs = resolveChampImages(catalog, cid, null);
          return { championId: cid, name: imgs.name, ddKey: imgs.ddKey, icon: imgs.icon };
        }).filter(Boolean);

        const canBanNow = Boolean(myBanAction && myBanAction.isInProgress && !myBanAction.completed);
        const myBanCompleted = Boolean(myBanAction && myBanAction.completed);
        const myPickCompleted = Boolean(myPickAction && myPickAction.completed);
        const isMyTurnNow = Boolean(myPickAction && myPickAction.isInProgress && !myPickCompleted);
        const myActionPhase = canBanNow
          ? 'BAN_TURN'
          : isMyTurnNow
            ? 'PICK_TURN'
            : myPickCompleted
              ? 'LOCKED'
              : (myPickAction && !myPickCompleted ? 'HOVER_PHASE' : 'WAITING');

        champSelect = {
          localCellId,
          myPosition: myPos,
          myChampionId: me.championId || 0,
          myChampionName: me.name || '',
          myChampionDdKey: me.ddKey || '',
          myChampionIcon: me.icon || '',
          myHovered: me.isHovered,
          isMyTurnNow,
          myPickCompleted,
          canBanNow,
          myBanCompleted,
          myActionPhase,
          isBlindPick,
          draftCompleted,
          enemiesPickedCount: enemiesLockedCount,
          timerPhase,
          timeLeftSec,
          mySpell1Id,
          mySpell2Id,
          lcuRunePage,
          lcuSyncedItemSets,
          benchEnabled: Boolean(session.benchEnabled),
          benchChampions,
          myTeam,
          theirTeam,
          myTeamBans,
          theirTeamBans,
          bans
        };
      }
    } catch { /* ignore transient session end */ }
  }

  let effectivePhase = phase;
  let inGame = null;
  if (phase === 'GameStart' || phase === 'InProgress' || phase === 'Reconnect') {
    const liveData = await fetchLiveInGameData(phase === 'GameStart' ? 650 : 1000);
    inGame = buildInGameSnapshotFromLiveData(liveData, catalog, { queueId, queueGameMode, gameflowSession })
      || buildLoadingDraftFromSession(gameflowSession, currentSummoner, catalog, { queueId, queueGameMode });
  } else if (phase !== 'ChampSelect') {
    // Also probe LiveClientData port 2999 directly in case Practice Tool / Custom lagged on LCU gameflow-phase
    const liveData = await fetchLiveInGameData(550);
    const liveSnap = buildInGameSnapshotFromLiveData(liveData, catalog, { queueId, queueGameMode, gameflowSession });
    if (liveSnap) {
      inGame = liveSnap;
      effectivePhase = 'InProgress';
    }
  }

  return {
    lcuConnected: true,
    lolInstalled: true,
    lolDir: lock.lolDir,
    phase: effectivePhase,
    queueId,
    gameMode: inGame?.gameMode || queueGameMode,
    isMayhem: Boolean(inGame?.isMayhem || isMayhemQueue(queueId, queueGameMode, { gfSession: gameflowSession })),
    isAram: Boolean(isAramQueue(queueId, inGame?.gameMode || queueGameMode, { gfSession: gameflowSession })),
    summoner: currentSummoner ? {
      summonerId: currentSummoner.summonerId,
      accountId: currentSummoner.accountId,
      displayName: currentSummoner.gameName ? `${currentSummoner.gameName}#${currentSummoner.tagLine}` : currentSummoner.displayName,
      region: (() => {
        const raw = String(regionLocale?.region || regionLocale?.webRegion || '').toUpperCase();
        const MAP = {
          EUW: 'euw', EUW1: 'euw', EUNE: 'eune', EUN1: 'eune',
          LA1: 'lan', LAN: 'lan', LA2: 'las', LAS: 'las',
          NA: 'na', NA1: 'na', BR: 'br', BR1: 'br',
          KR: 'kr', JP: 'jp', JP1: 'jp', OCE: 'oce', OC1: 'oce',
          TR: 'tr', TR1: 'tr', RU: 'ru', TW: 'tw', TW2: 'tw',
          PH2: 'ph', SG2: 'sg', TH2: 'th', VN2: 'vn'
        };
        return MAP[raw] || '';
      })()
    } : null,
    champSelect,
    inGame
  };
}

// Import Item Set to League Client (LCU Account Sync OR Local Config/Champions File — NEVER both so it never duplicates!)
export async function importBuildToLolClient({ itemSet, champDdKey }) {
  const results = {
    lcuSynced: false,
    configFileSaved: false,
    configFilePath: null,
    message: ''
  };

  const uidSuffix = String(itemSet.uidSuffix || 'optimal').toLowerCase();
  const isMayhemSet = uidSuffix.startsWith('mayhem');
  const rawSet = {
    uid: `mava-coach-${champDdKey.toLowerCase()}-${uidSuffix}`,
    title: itemSet.title,
    associatedChampions: itemSet.associatedChampions,
    associatedMaps: Array.isArray(itemSet.associatedMaps) ? itemSet.associatedMaps : [11],
    blocks: itemSet.blocks,
    map: itemSet.map || 'SR',
    mode: 'any',
    preferredItemSlots: itemSet.preferredItemSlots || [],
    sortrank: isMayhemSet ? 2 : 1,
    startedFrom: 'blank',
    type: 'custom'
  };
  const fullSet = isMayhemSet ? rawSet : enrichSummonersRiftItemSet(rawSet);

  const lolDir = findLolDirectory();
  const champId = Number((itemSet.associatedChampions || [])[0] || 0);

  // 1. Try syncing directly via LCU Item Sets API first when League Client is open
  const lock = readLockfile();
  if (lock) {
    try {
      const sum = await lcuRequest(lock, 'GET', '/lol-summoner/v1/current-summoner');
      if (sum?.summonerId) {
        const existing = await lcuRequest(lock, 'GET', `/lol-item-sets/v1/item-sets/${sum.summonerId}/sets`).catch(() => ({ itemSets: [] }));
        const prevList = Array.isArray(existing?.itemSets) ? existing.itemSets : [];
        const uidPrefix = `mava-coach-${champDdKey.toLowerCase()}`;
        const filtered = prevList.filter(s => {
          const title = String(s.title || '');
          const uid = String(s.uid || '');
          const assoc = Array.isArray(s.associatedChampions) ? s.associatedChampions : [];
          if (isMayhemSet) {
            const isSameMayhemSet = uid === fullSet.uid || uid.startsWith(`${uidPrefix}-mayhem`) ||
              title.startsWith(`[MAVA MAYHEM] ${champDdKey}`) ||
              (champId > 0 && assoc.includes(champId) && title.startsWith('[MAVA MAYHEM]'));
            return !isSameMayhemSet;
          }
          const isSameCoachSet = uid === fullSet.uid || (uid.startsWith(uidPrefix) && !uid.startsWith(`${uidPrefix}-mayhem`)) ||
            title.startsWith(`[MAVA COACH] ${champDdKey}`) ||
            (champId > 0 && assoc.includes(champId) && title.startsWith('[MAVA COACH]'));
          return !isSameCoachSet;
        });
        const payload = {
          accountId: sum.accountId || existing?.accountId || 0,
          timestamp: Date.now(),
          itemSets: [fullSet, ...filtered]
        };
        await lcuRequest(lock, 'PUT', `/lol-item-sets/v1/item-sets/${sum.summonerId}/sets`, payload);
        results.lcuSynced = true;
      }
    } catch (err) {
      results.lcuError = err.message;
    }
  }

  // 2. Manage local Config/Champions file: remove duplicates when LCU synced, or write fallback if LoL Client is closed
  if (lolDir) {
    try {
      const recDir = path.join(lolDir, 'Config', 'Champions', champDdKey, 'Recommended');
      const filePrefix = isMayhemSet ? /^MAVA_Mayhem_/i : /^MAVA_Coach_/i;
      if (results.lcuSynced) {
        if (fs.existsSync(recDir)) {
          for (const fname of fs.readdirSync(recDir)) {
            if (filePrefix.test(fname) && fname.endsWith('.json')) {
              fs.unlinkSync(path.join(recDir, fname));
            }
          }
        }
      } else {
        fs.mkdirSync(recDir, { recursive: true });
        const fileName = isMayhemSet ? `MAVA_Mayhem_${champDdKey}_26_23.json` : `MAVA_Coach_${champDdKey}_26_23.json`;
        const filePath = path.join(recDir, fileName);
        fs.writeFileSync(filePath, JSON.stringify(fullSet, null, 2), 'utf8');
        results.configFileSaved = true;
        results.configFilePath = filePath;
      }
    } catch (err) {
      results.configError = err.message;
    }
  }

  if (results.lcuSynced) {
    results.message = `¡Build única «${itemSet.title}» sincronizada en tu Cliente de LoL sin duplicados!`;
  } else if (results.configFileSaved) {
    results.message = `Build «${itemSet.title}» guardada en (${results.configFilePath}). Al abrir el cliente verás tus 3 backs, situacionales y Super Build.`;
  } else {
    results.message = 'JSON oficial generado. Abre el Cliente de LoL para sincronización directa o pégalo en Colección → Objetos → Importar.';
  }

  return { ...results, exportedJson: fullSet };
}

// Import Rune Page directly to open League Client via LCU /lol-perks/v1/pages
export async function importRunesToLolClient(runePayload) {
  const lock = readLockfile();
  if (!lock) {
    throw new Error('Abre primero el Cliente de League of Legends para inyectar la página de runas automáticamente.');
  }

  const pages = await lcuRequest(lock, 'GET', '/lol-perks/v1/pages');
  const pageList = Array.isArray(pages) ? pages : [];
  const targetPerks = (Array.isArray(runePayload?.selectedPerkIds) ? runePayload.selectedPerkIds : []).slice(0, 9).map(Number);
  const currentActive = pageList.find(p => p.current && p.isEditable);
  const samePerksAsCurrent = Boolean(
    currentActive &&
    Number(currentActive.primaryStyleId) === Number(runePayload.primaryStyleId) &&
    Number(currentActive.subStyleId) === Number(runePayload.subStyleId) &&
    targetPerks.length >= 6 &&
    Array.isArray(currentActive.selectedPerkIds) &&
    targetPerks.every((id, idx) => Number(currentActive.selectedPerkIds[idx]) === id)
  );
  if (samePerksAsCurrent && String(currentActive.name || '') === String(runePayload.name || '')) {
    return { ok: true, pageName: currentActive.name, alreadySynced: true };
  }

  const editable = pageList.filter(p => p.isEditable);
  const existingCoach = editable.find(p => String(p.name || '').startsWith('[MAVA COACH]'));

  if (existingCoach) {
    await lcuRequest(lock, 'DELETE', `/lol-perks/v1/pages/${existingCoach.id}`).catch(() => {});
  } else if (editable.length >= 2) {
    // If user is at max rune page cap, try creating first; if cap reached, replace current editable page
    try {
      const created = await lcuRequest(lock, 'POST', '/lol-perks/v1/pages', {
        name: runePayload.name,
        primaryStyleId: runePayload.primaryStyleId,
        subStyleId: runePayload.subStyleId,
        selectedPerkIds: runePayload.selectedPerkIds,
        current: true
      });
      return { ok: true, pageName: created?.name || runePayload.name };
    } catch {
      const currentEditable = editable.find(p => p.current) || editable[0];
      if (currentEditable) {
        await lcuRequest(lock, 'DELETE', `/lol-perks/v1/pages/${currentEditable.id}`).catch(() => {});
      }
    }
  }

  const created = await lcuRequest(lock, 'POST', '/lol-perks/v1/pages', {
    name: runePayload.name,
    primaryStyleId: runePayload.primaryStyleId,
    subStyleId: runePayload.subStyleId,
    selectedPerkIds: runePayload.selectedPerkIds,
    current: true
  });

  return { ok: true, pageName: created?.name || runePayload.name };
}

// Equip Recommended Summoner Spells in active Champ Select (Flash ALWAYS on F / spell2Id)
export async function applySummonerSpellsInChampSelect(spell1Id, spell2Id) {
  const lock = readLockfile();
  if (!lock) {
    throw new Error('El Cliente de LoL no está abierto.');
  }
  const [finalSpell1Id, finalSpell2Id] = orderSpellIdsFlashOnF([spell1Id, spell2Id]);
  await lcuRequest(lock, 'PATCH', '/lol-champ-select/v1/session/my-selection', {
    spell1Id: Number(finalSpell1Id),
    spell2Id: Number(finalSpell2Id)
  });
  return { ok: true, spell1Id: finalSpell1Id, spell2Id: finalSpell2Id };
}

// Hover, Pick+Lock, or Ban a champion directly in League of Legends Client (LCU)
export async function performChampSelectActionInLolClient({ actionType = 'pick', championId = 0, lockIn = false }) {
  const cid = Number(championId || 0);
  if (!cid) throw new Error('Falta championId válido para enviar al Cliente de LoL.');
  const lock = readLockfile();
  if (!lock) throw new Error('El Cliente de LoL no está abierto.');

  const session = await lcuRequest(lock, 'GET', '/lol-champ-select/v1/session', null, 1500).catch(() => null);
  if (!session || !Array.isArray(session.actions)) {
    throw new Error('No estás dentro de una Selección de Campeones activa en el Cliente de LoL.');
  }

  const type = String(actionType).toLowerCase() === 'ban' ? 'ban' : 'pick';
  const localCellId = session.localPlayerCellId;
  const flatActions = session.actions.flat();
  const action =
    flatActions.find(a => a.actorCellId === localCellId && a.type === type && !a.completed && a.isInProgress)
    || flatActions.find(a => a.actorCellId === localCellId && a.type === type && !a.completed);

  if (!action) {
    throw new Error(
      type === 'ban'
        ? 'Tu turno de ban ya terminó o no hay fase de baneos activa.'
        : 'Tu campeón ya está bloqueado o no hay acción de pick disponible.'
    );
  }

  if (type === 'ban' && !action.isInProgress && lockIn) {
    throw new Error('Todavía no estás en el turno de baneo en el Cliente de LoL.');
  }

  const wantsLock = Boolean(lockIn && action.isInProgress);
  await lcuRequest(lock, 'PATCH', `/lol-champ-select/v1/session/actions/${action.id}`, {
    championId: cid,
    completed: wantsLock
  }, 2000);

  if (wantsLock) {
    // Verify completion cleanly in case LCU requires explicit /complete after PATCH
    const checkSession = await lcuRequest(lock, 'GET', '/lol-champ-select/v1/session', null, 1200).catch(() => null);
    const updated = checkSession?.actions?.flat().find(a => a.id === action.id);
    if (updated && !updated.completed) {
      await lcuRequest(lock, 'POST', `/lol-champ-select/v1/session/actions/${action.id}/complete`, null, 1500).catch(() => {});
    }
  }

  const hoveredOnly = Boolean(lockIn && !action.isInProgress && type === 'pick');
  return {
    ok: true,
    actionType: type,
    championId: cid,
    locked: wantsLock,
    hoveredOnly,
    message: type === 'ban'
      ? (wantsLock ? 'Ban bloqueado en el Cliente de LoL.' : 'Ban preseleccionado en el Cliente de LoL.')
      : (wantsLock
          ? 'Campeón pickeado y bloqueado en el Cliente de LoL.'
          : hoveredOnly
            ? 'Campeón preseleccionado (hover): aún no es tu turno de lockear.'
            : 'Campeón marcado (hover) en el Cliente de LoL.')
  };
}

const LCU_HISTORY_CACHE_DIR = getCacheDir('lcu-history');

function resolveLcuItemObj(itemId, catalog, mayhemItemsById = {}) {
  const id = Number(itemId || 0);
  if (!id) return null;
  const mayhemItem = mayhemItemsById[id] || mayhemItemsById[String(id)];
  if (mayhemItem) {
    return {
      id,
      name: mayhemItem.name || `Item ${id}`,
      icon: mayhemItem.icon || `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item/${id}.png`,
    };
  }
  const ddItem = catalog?.items?.[id] || catalog?.items?.[String(id)];
  if (ddItem) {
    return {
      id,
      name: ddItem.name || `Item ${id}`,
      icon: ddItem.icon || `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item/${id}.png`,
    };
  }
  return {
    id,
    name: `Item ${id}`,
    icon: `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/items/icons2d/${id}.png`,
  };
}

function resolveLcuSpellObj(spellId, catalog) {
  const id = Number(spellId || 0);
  if (!id) return null;
  const sp = catalog?.spells?.[id] || catalog?.spells?.[String(id)];
  if (sp) {
    return { id, name: sp.name, icon: sp.icon };
  }
  return {
    id,
    name: `Spell ${id}`,
    icon: `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/spell/SummonerFlash.png`,
  };
}

function normalizeLcuGameRecord(game, targetPuuid, catalog, mayhemItemsById = {}) {
  const parts = Array.isArray(game?.participants) ? game.participants : [];
  const identities = Array.isArray(game?.participantIdentities) ? game.participantIdentities : [];
  const idByPid = new Map();
  for (const ident of identities) {
    if (ident?.participantId != null) {
      idByPid.set(Number(ident.participantId), ident.player || {});
    }
  }

  let myPart = parts.find((p) => {
    const player = idByPid.get(Number(p.participantId)) || {};
    return (targetPuuid && (p.puuid === targetPuuid || player.puuid === targetPuuid));
  }) || parts[0];

  if (!myPart) return null;

  const durationSeconds = Number(game.gameDuration || game.gameLength || 0);
  if (isExcludedCustomOrPracticeMatch({
    queueId: game.queueId,
    gameType: game.gameType,
    gameMode: game.gameMode,
    durationSeconds,
  })) {
    return null;
  }

  const qInfo = classifyMatchQueue({
    queueId: game.queueId,
    gameType: game.gameType,
    gameMode: game.gameMode,
  });

  const durationMin = Math.max(1, durationSeconds / 60);
  const myTeamId = Number(myPart.teamId || 100);
  const teamsArr = Array.isArray(game.teams) ? game.teams : [];
  const myTeamObj = teamsArr.find((t) => Number(t.teamId) === myTeamId);

  // Team total kills for KP%
  const teamTotalKills = Math.max(
    1,
    parts.filter((p) => Number(p.teamId) === myTeamId).reduce((acc, p) => acc + Number(p.stats?.kills || 0), 0)
  );
  const enemyTeamKills = Math.max(
    1,
    parts.filter((p) => Number(p.teamId) !== myTeamId).reduce((acc, p) => acc + Number(p.stats?.kills || 0), 0)
  );

  // Team totals & role buckets for holistic 6-pillar scoring
  const lcuTeamTotals = {};
  const lcuRoleBuckets = {};
  for (const p of parts) {
    const tid = Number(p.teamId || 100);
    const st = p.stats || {};
    if (!lcuTeamTotals[tid]) {
      lcuTeamTotals[tid] = { kills: 0, damage: 0, gold: 0, turretDmg: 0, objDmg: 0, barons: 0, dragons: 0, heralds: 0, grubs: 0 };
    }
    lcuTeamTotals[tid].kills += Number(st.kills || 0);
    lcuTeamTotals[tid].damage += Number(st.totalDamageDealtToChampions || 0);
    lcuTeamTotals[tid].gold += Number(st.goldEarned || 0);
    lcuTeamTotals[tid].turretDmg += Number(st.damageDealtToTurrets || 0);
    lcuTeamTotals[tid].objDmg += Number(st.damageDealtToObjectives || 0);
    const pRole = normalizeRoleCode(p.timeline?.lane || st.lane || 'FLEX');
    if (!lcuRoleBuckets[`${tid}:${pRole}`]) lcuRoleBuckets[`${tid}:${pRole}`] = p;
  }
  for (const t of teamsArr) {
    const tid = Number(t.teamId || 100);
    if (!lcuTeamTotals[tid]) continue;
    lcuTeamTotals[tid].barons = Number(t.baronKills || 0);
    lcuTeamTotals[tid].dragons = Number(t.dragonKills || 0);
    lcuTeamTotals[tid].heralds = Number(t.riftHeraldKills || 0);
    lcuTeamTotals[tid].grubs = Number(t.hordeKills || 0);
  }

  // Score all participants if full game detail has >= 2 players
  const scoredParticipants = parts.map((p) => {
    const st = p.stats || {};
    const player = idByPid.get(Number(p.participantId)) || {};
    const k = Number(st.kills || 0);
    const d = Number(st.deaths || 0);
    const a = Number(st.assists || 0);
    const cs = Number(st.totalMinionsKilled || 0) + Number(st.neutralMinionsKilled || 0);
    const dmg = Number(st.totalDamageDealtToChampions || 0);
    const gold = Number(st.goldEarned || 0);
    const vis = Number(st.visionScore || 0);
    const pTid = Number(p.teamId || 100);
    const enemyTid = pTid === 100 ? 200 : 100;
    const pTot = lcuTeamTotals[pTid] || {};
    const pTeamKills = Math.max(1, pTot.kills || 0);
    const pKp = parts.length > 1 ? Math.min(1, (k + a) / pTeamKills) : 0;
    const pWin = Boolean(st.win);
    const role = normalizeRoleCode(p.timeline?.lane || st.lane || 'FLEX');
    const oppPart = role !== 'FLEX' ? lcuRoleBuckets[`${enemyTid}:${role}`] : null;
    const oppSt = oppPart?.stats || null;

    const cInfo = computeCarryScore0To100(
      {
        kills: k,
        deaths: d,
        assists: a,
        cs,
        damage: dmg,
        gold,
        visionScore: vis,
        wardsPlaced: Number(st.wardsPlaced || 0),
        wardsKilled: Number(st.wardsKilled || 0),
        controlWards: Number(st.visionWardsBoughtInGame || 0),
        killParticipation: pKp,
        turretDamage: Number(st.damageDealtToTurrets || 0),
        turretKills: Number(st.turretKills || 0),
        inhibitorKills: Number(st.inhibitorKills || 0),
        objectiveDamage: Number(st.damageDealtToObjectives || 0),
        timeCCingOthers: Number(st.timeCCingOthers || 0),
        totalHeal: Number(st.totalHeal || 0),
        damageSelfMitigated: Number(st.damageSelfMitigated || 0),
        largestMultiKill: Number(st.largestMultiKill || 0),
        largestKillingSpree: Number(st.largestKillingSpree || 0),
        win: pWin,
        role,
        queueKey: qInfo.queueKey,
      },
      {
        durationMin,
        win: pWin,
        role,
        queueKey: qInfo.queueKey,
        teamKills: pTot.kills || 0,
        teamDamage: pTot.damage || 0,
        teamGold: pTot.gold || 0,
        teamTurretDmg: pTot.turretDmg || 0,
        teamObjDmg: pTot.objDmg || 0,
        teamDragons: pTot.dragons || 0,
        teamBarons: pTot.barons || 0,
        teamHeralds: pTot.heralds || 0,
        teamGrubs: pTot.grubs || 0,
        oppGold: oppSt ? Number(oppSt.goldEarned || 0) : null,
        oppCs: oppSt ? (Number(oppSt.totalMinionsKilled || 0) + Number(oppSt.neutralMinionsKilled || 0)) : null,
        oppDamage: oppSt ? Number(oppSt.totalDamageDealtToChampions || 0) : null,
      }
    );
    const imgs = resolveChampImages(catalog, p.championId, '');
    const items = [st.item0, st.item1, st.item2, st.item3, st.item4, st.item5]
      .filter((id) => Number(id) > 0)
      .map((id) => resolveLcuItemObj(id, catalog, mayhemItemsById))
      .filter(Boolean);
    const trinket = Number(st.item6 || 0) > 0 ? resolveLcuItemObj(st.item6, catalog, mayhemItemsById) : null;
    const gn = player.gameName || player.summonerName || imgs.name;
    const tl = player.tagLine || '';
    const riotName = tl ? `${gn}#${tl}` : gn;

    return {
      participantId: p.participantId,
      teamId: Number(p.teamId || 100),
      teamKey: Number(p.teamId) === 100 ? 'BLUE' : 'RED',
      isTarget: Number(p.participantId) === Number(myPart.participantId),
      gameName: gn,
      tagLine: tl,
      riotId: riotName,
      championId: p.championId,
      champion: imgs.name,
      ddKey: imgs.ddKey,
      icon: imgs.icon,
      level: Number(st.champLevel || 18),
      role,
      win: pWin,
      kills: k,
      deaths: d,
      assists: a,
      cs,
      csPerMin: Number((cs / durationMin).toFixed(1)),
      visionPerMin: Number((vis / durationMin).toFixed(1)),
      gold,
      damage: dmg,
      damagePerMin: Math.round(dmg / durationMin),
      damageTaken: Number(st.totalDamageTaken || 0),
      turretDamage: Number(st.damageDealtToTurrets || 0),
      visionScore: vis,
      controlWards: Number(st.visionWardsBoughtInGame || 0),
      killParticipation: pKp,
      carryScore: cInfo.carryScore,
      ringTone: cInfo.ringTone,
      scoreBreakdown: cInfo.scoreBreakdown,
      items,
      trinket,
      spells: [resolveLcuSpellObj(p.spell1Id, catalog), resolveLcuSpellObj(p.spell2Id, catalog)].filter(Boolean),
      keystone: catalog?.runeById?.[st.perk0] || null,
      subStyle: catalog?.runeById?.[st.perkSubStyle] || null,
      perkPrimary: st.perk0 || 0,
      perkSubStyle: st.perkSubStyle || 0,
    };
  });

  // Assign rank badges: #1 on Winning team = MVP, #1 on Losing team = ACE, others ordinal
  const ranked = [...scoredParticipants].sort((a, b) => b.carryScore - a.carryScore);
  const lcuWinMvp = ranked.find((x) => x.win);
  const lcuLoseAce = ranked.find((x) => !x.win);
  ranked.forEach((p, idx) => {
    p.rank = idx + 1;
    if (lcuWinMvp && p === lcuWinMvp) {
      p.rankBadge = 'MVP';
      p.badgeTone = 'mvp';
      p.ringTone = scoreToTone(p.carryScore, true);
    } else if (lcuLoseAce && p === lcuLoseAce) {
      p.rankBadge = 'ACE';
      p.badgeTone = 'ace';
      p.ringTone = scoreToTone(p.carryScore, false);
    } else {
      p.rankBadge = ordinalRank(idx + 1);
      p.badgeTone = 'ord';
      p.ringTone = scoreToTone(p.carryScore, false);
    }
  });

  const targetScored = scoredParticipants.find((p) => p.isTarget) || scoredParticipants[0];
  const mySt = myPart.stats || {};
  const win = typeof mySt.win === 'boolean' ? mySt.win : (myTeamObj?.win === 'Win');
  const myRole = normalizeRoleCode(myPart.timeline?.lane || myPart.timeline?.role || 'FLEX');

  // Direct lane opponent if full participants exist
  let directOpponent = null;
  if (scoredParticipants.length >= 2) {
    const enemies = scoredParticipants.filter((p) => p.teamId !== myTeamId);
    directOpponent = enemies.find((e) => e.role === myRole && myRole !== 'FLEX') || enemies[0] || null;
    if (directOpponent) {
      directOpponent = {
        name: directOpponent.champion,
        icon: directOpponent.icon,
        role: directOpponent.role,
        riotId: directOpponent.riotId,
      };
    }
  }

  // Teammates vs enemies average carryScore for Team Fate pill
  const teammates = scoredParticipants.filter((p) => p.teamId === myTeamId && !p.isTarget);
  const enemiesForFate = scoredParticipants.filter((p) => p.teamId !== myTeamId);
  const teammateAvgScore = teammates.length
    ? teammates.reduce((acc, t) => acc + t.carryScore, 0) / teammates.length
    : 0;
  const enemyAvgScore = enemiesForFate.length
    ? enemiesForFate.reduce((acc, e) => acc + e.carryScore, 0) / enemiesForFate.length
    : null;
  const teamQuality = classifyTeamFate({
    teamKillRatio: teamTotalKills / Math.max(1, teamTotalKills + enemyTeamKills),
    teammateAvgScore,
    enemyAvgScore,
    win,
  });

  const kda = Number(((targetScored.kills + targetScored.assists) / Math.max(1, targetScored.deaths)).toFixed(2));
  const createdIso = game.gameCreationDate || new Date(Number(game.gameCreation || Date.now())).toISOString();
  const targetImgs = resolveChampImages(catalog, targetScored.championId, '');
  const keystone = catalog?.runeById?.[targetScored.perkPrimary] || null;
  const subStyle = catalog?.runeById?.[targetScored.perkSubStyle] || null;

  return {
    id: String(game.gameId),
    source: 'LCU',
    queueId: Number(game.queueId || 0),
    queueKey: qInfo.queueKey,
    queueLabel: qInfo.queueLabel,
    createdAt: createdIso,
    durationSec: durationSeconds,
    durationSeconds,
    durationFormatted: `${Math.floor(durationSeconds / 60)}m ${String(durationSeconds % 60).padStart(2, '0')}s`,
    gameType: qInfo.queueLabel,
    averageTier: qInfo.queueLabel,
    result: win ? 'WIN' : 'LOSE',
    isWin: win,
    win,
    position: myRole,
    role: myRole,
    champion: {
      id: targetScored.championId,
      name: targetImgs.name,
      ddKey: targetImgs.ddKey,
      icon: targetImgs.icon,
      fallbackIcon: targetImgs.fallbackIcon,
      level: Number(mySt.champLevel || 18),
    },
    kills: targetScored.kills,
    deaths: targetScored.deaths,
    assists: targetScored.assists,
    kda,
    cs: targetScored.cs,
    csPerMin: targetScored.csPerMin,
    gold: targetScored.gold,
    goldPerMin: Math.round(targetScored.gold / durationMin),
    damage: targetScored.damage,
    damagePerMin: Math.round(targetScored.damage / durationMin),
    damageTaken: targetScored.damageTaken,
    visionScore: targetScored.visionScore,
    controlWards: targetScored.controlWards,
    killParticipation: parts.length > 1 ? targetScored.killParticipation : 0,
    opScore: Number((targetScored.carryScore / 10).toFixed(1)),
    opScoreRank: targetScored.rank || (win ? 2 : 5),
    carryScore: targetScored.carryScore,
    ringTone: targetScored.ringTone,
    scoreBreakdown: targetScored.scoreBreakdown,
    rank: targetScored.rank || (win ? 2 : 5),
    rankBadge: parts.length > 1 ? targetScored.rankBadge : (targetScored.carryScore >= 85 ? (win ? 'MVP' : 'ACE') : ordinalRank(win ? 3 : 6)),
    teamFate: teamQuality,
    teamQuality,
    directOpponent,
    items: targetScored.items,
    spells: targetScored.spells,
    keystone,
    subStyle,
    rune: { primary: targetScored.perkPrimary || 8010, secondary: targetScored.perkSubStyle || 8400 },
    timeline: [],
    teams: [100, 200].map((tid) => {
      const tObj = teamsArr.find((t) => Number(t.teamId) === tid) || {};
      const tParts = scoredParticipants.filter((sp) => sp.teamId === tid);
      return {
        key: tid === 100 ? 'BLUE' : 'RED',
        sideLabel: tid === 100 ? 'Lado azul' : 'Lado rojo',
        isWin: tObj.win === 'Win' || Boolean(tParts[0]?.win),
        objectives: {
          barons: Number(tObj.baronKills || 0),
          dragons: Number(tObj.dragonKills || 0),
          heralds: Number(tObj.riftHeraldKills || 0),
          grubs: Number(tObj.hordeKills || 0),
          towers: Number(tObj.towerKills || 0),
          kills: tParts.reduce((s, x) => s + x.kills, 0),
          gold: tParts.reduce((s, x) => s + x.gold, 0),
        },
      };
    }),
    participants: scoredParticipants.length >= 2 ? scoredParticipants.map((sp) => ({
      gameName: sp.gameName,
      tagLine: sp.tagLine,
      riotId: sp.riotId,
      isTarget: sp.isTarget,
      teamKey: sp.teamKey,
      position: sp.role,
      tierLabel: qInfo.queueLabel,
      tierImage: '',
      tierColor: '#94a3b8',
      win: sp.win,
      champion: {
        id: sp.championId,
        name: sp.champion,
        ddKey: sp.ddKey,
        icon: sp.icon,
        fallbackIcon: sp.icon,
        level: sp.level,
      },
      kills: sp.kills,
      deaths: sp.deaths,
      assists: sp.assists,
      killParticipation: sp.killParticipation,
      cs: sp.cs,
      csPerMin: sp.csPerMin,
      visionPerMin: sp.visionPerMin,
      gold: sp.gold,
      damage: sp.damage,
      damagePerMin: sp.damagePerMin,
      damageTaken: sp.damageTaken,
      turretDamage: sp.turretDamage,
      controlWards: sp.controlWards,
      opScore: Number((sp.carryScore / 10).toFixed(1)),
      carryScore: sp.carryScore,
      ringTone: sp.ringTone,
      scoreBreakdown: sp.scoreBreakdown,
      rankBadge: sp.rankBadge,
      badgeTone: sp.badgeTone,
      spells: sp.spells,
      keystone: sp.keystone,
      subStyle: sp.subStyle,
      items: sp.items,
      trinket: sp.trinket,
    })) : null,
  };
}

let _cachedLcuIdentity = { riotId: '', puuid: '', ts: 0 };

/**
 * Fetches recent multi-mode match history from open League Client (including ARAM Mayhem, ARAM, Normals, Arena, Solo/Flex),
 * excluding Practice Tool, Customs, Tutorials, and Bots. Caches full game payloads locally.
 */
export async function fetchLcuMatchHistoryForSummoner(catalog, mayhemItemsById = {}, expectedRiotId = null) {
  const lock = readLockfile();
  if (!lock) return [];

  if (expectedRiotId && _cachedLcuIdentity.riotId && (Date.now() - _cachedLcuIdentity.ts < 45_000)) {
    if (_cachedLcuIdentity.riotId.toLowerCase() !== expectedRiotId.toLowerCase()) {
      return [];
    }
  }

  try {
    const me = await lcuRequest(lock, 'GET', '/lol-summoner/v1/current-summoner');
    const actualId = `${me?.gameName || ''}#${me?.tagLine || ''}`;
    _cachedLcuIdentity = { riotId: actualId, puuid: me?.puuid || '', ts: Date.now() };
    if (expectedRiotId && actualId.toLowerCase() !== expectedRiotId.toLowerCase()) {
      return [];
    }
    const targetPuuid = me?.puuid || '';
    const historyResp = await lcuRequest(lock, 'GET', '/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=50');
    const rawGames = historyResp?.games?.games || historyResp?.games || [];
    if (!Array.isArray(rawGames) || !rawGames.length) return [];

    fs.mkdirSync(LCU_HISTORY_CACHE_DIR, { recursive: true });
    const filtered = rawGames.filter((g) => !isExcludedCustomOrPracticeMatch({
      queueId: g.queueId,
      gameType: g.gameType,
      gameMode: g.gameMode,
      durationSeconds: g.gameDuration,
    }));

    const out = [];
    // Fetch full 10-player details for up to 12 most recent non-cached games so Carry Score, KP%, MVP/ACE, and VS opponent are accurate
    let detailFetches = 0;
    for (const g of filtered.slice(0, 25)) {
      let fullGame = g;
      const cacheFile = path.join(LCU_HISTORY_CACHE_DIR, `${g.gameId}.json`);
      if (fs.existsSync(cacheFile)) {
        try {
          fullGame = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        } catch { /* fallback to summary */ }
      } else if (detailFetches < 12) {
        detailFetches += 1;
        try {
          const fetched = await lcuRequest(lock, 'GET', `/lol-match-history/v1/games/${g.gameId}`);
          if (fetched && Array.isArray(fetched.participants) && fetched.participants.length >= 2) {
            fullGame = fetched;
            fs.writeFileSync(cacheFile, JSON.stringify(fetched), 'utf8');
          }
        } catch { /* ignore individual match fetch error */ }
      }

      const norm = normalizeLcuGameRecord(fullGame, targetPuuid, catalog, mayhemItemsById);
      if (norm) out.push(norm);
    }

    return out;
  } catch {
    return [];
  }
}
