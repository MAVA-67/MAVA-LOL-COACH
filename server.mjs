// High-Elo LoL Tactical & Mathematical Coach Server (OP.GG MCP + Riot Data Dragon + Gemini AI)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getSummonerBundle, getMatchDetail, getChampionMeta, getDDragonCatalog, getChampionUltCdsCatalog, warmChampionRunesMeta, getCachedChampionRunesMetaMap, loadMoreSummonerMatches, searchSummonersAutocomplete } from './src/opggClient.mjs';
import { resolveProStreamerProfileBySlug, lookupStreamerByRiotId, toCompactBadge } from './src/streamerProEngine.mjs';
import { ITEMS_DB, CHAMPIONS_MATH, TACTICAL_PLAYBOOK, ENEMY_ARCHETYPES } from './src/lolMathData.mjs';
import { getCoachConfig, setCoachConfig, askGeminiCoach } from './src/geminiCoach.mjs';
import { getLiveClientSnapshot, getOverlayLiveContext, getLcuPhaseFast, readLolHudConfig, importBuildToLolClient, importRunesToLolClient, applySummonerSpellsInChampSelect, performChampSelectActionInLolClient } from './src/lcuBridge.mjs';
import { getChampionRoleRates, normalizeRoleCode, predictTeamRoles } from './src/rolePredictor.mjs';
import { evaluateLiveDraft } from './src/liveDraftEngine.mjs';
import { loadLolalyticsCache, ensureLolalyticsForChampions, ensureLolalyticsMatchups } from './src/lolalyticsClient.mjs';
import { computeDiamondCsBenchmark, computeSkillLevelUpPlan, computeTabGoldDiff, computeJungleWardAdvisor, computeAdaptiveInGameBuild, computeLiveCooldownBoard, buildSimulatedInGamePreviewData } from './src/overlayEngine.mjs';
import {
  getMayhemStaticCatalog,
  getMayhemChampionGuide,
  getMayhemRankingSummary,
  matchMayhemAugmentCards,
  buildSimulatedMayhemOffer,
  warmMayhemCatalog
} from './src/aramMayhemEngine.mjs';
import {
  triggerOrGetLobbyScout,
  buildSimulatedLoadingScout,
  getLatestLobbyScout
} from './src/loadingScoutEngine.mjs';
import { computeKpiConstellation } from './src/profileKpiEngine.mjs';
import { getMatchupVods } from './src/matchupVodsEngine.mjs';
import { getSoloqLadder, getOtpLadder } from './src/ladderEngine.mjs';
import {
  getMacroStudioStatus,
  startMacroStudio,
  stopMacroStudio,
  controlMacroStudio,
  launchAdminMacroStudio,
  killManagedMacroStudioSync
} from './src/macroStudioBridge.mjs';
import {
  ensureFfmpegInstalled,
  probeHardwareCapabilities,
  getRecorderConfig,
  saveRecorderConfig,
  getClipsStorageDir,
  startRecordingSession,
  appendSessionChunk,
  ingestLiveEventsForRecorder,
  triggerManualClip,
  finalizeRecordingSession,
  createClipFromRecording,
  listRecordings,
  getRecordingById,
  toggleStarRecording,
  deleteRecording,
  setRecorderError,
  getRecorderStatusPayload
} from './src/recorderEngine.mjs';
import {
  searchYtMusic,
  getYtPlaylistTracks,
  getYtRadioUpNext
} from './src/ytMusicEngine.mjs';

let recorderDesktopHooks = {
  startTestFn: null,
  openFolderFn: null,
  startManualFn: null,
  stopManualFn: null
};

export function setRecorderDesktopHooks(hooks = {}) {
  recorderDesktopHooks = { ...recorderDesktopHooks, ...(hooks || {}) };
}

export const recorderBridge = {
  ensureFfmpegInstalled,
  probeHardwareCapabilities,
  getRecorderConfig,
  saveRecorderConfig,
  getClipsStorageDir,
  startRecordingSession,
  appendSessionChunk,
  triggerManualClip,
  finalizeRecordingSession,
  setRecorderError,
  getRecorderStatusPayload,
  setRecorderDesktopHooks
};

function getRecorderSummaryForOverlay() {
  const st = getRecorderStatusPayload();
  return {
    recording: Boolean(st.active?.recording),
    finalizing: Boolean(st.active?.finalizing),
    showDot: st.config?.showRecOverlayDot !== false,
    hotkey: st.config?.hotkey || 'F9',
    encoderLabel: st.ffmpeg?.encoderLabel || 'H.264',
    toast: st.toast || null
  };
}

const overlayStateTracker = {
  lastGameTimeSec: 0,
  lastWindowNum: 0,
  wardScoreAtWindowStart: null,
  lastJunglerSeenAtSec: null,
  lastEnemyLaner: '',
  lastEnemies: [],
  lastSummonerTier: '',
  lastSummonerWarmAt: 0,
  activeDraftBuildMode: 'comp',
  draftRecommendationsByChamp: {},
  selectedDraftBuildByChamp: {},
  cooldownState: {
    activeTimers: {},
    runePrefs: {}
  },
  mayhemOcr: {
    phrases: [],
    phrasesKey: '',
    updatedAt: 0,
    emptyStreak: 0
  },
  mayhemMatchCache: {
    key: '',
    cards: []
  },
  scoutTriggeredAt: 0,
  lastRealMatchAt: 0,
  mayhemAutoDetectedByOcr: false,
  preview: {
    active: false,
    tabHeld: false,
    mayhemSimActive: false,
    mayhemShowBuilds: true,
    loadingSimActive: false,
    championName: 'Yasuo',
    enemyLaner: 'Jax',
    position: 'MID',
    targetLeague: 'AUTO',
    gameTimeSec: 185,
    cs: 24,
    level: 3,
    spent: { Q: 1, W: 0, E: 1, R: 0 },
    goldDiff: 620,
    wardScore: 0,
    enemyJunglerName: 'LeeSin'
  }
};

const CHAMPION_POOL_FILE = path.resolve(process.cwd(), '.cache', 'champion-pool.json');
const DEFAULT_CHAMPION_POOL = {
  suggestOutsidePool: true,
  mains: [
    { ddKey: 'Yasuo', roles: ['MID', 'TOP'], tier: 'MAIN' },
    { ddKey: 'Yone', roles: ['MID', 'TOP'], tier: 'MAIN' },
    { ddKey: 'Akali', roles: ['MID', 'TOP'], tier: 'MAIN' }
  ]
};

function sanitizeChampionPool(raw) {
  const validRoles = new Set(['TOP', 'JGL', 'MID', 'ADC', 'SUP']);
  const srcList = Array.isArray(raw?.mains) ? raw.mains : DEFAULT_CHAMPION_POOL.mains;
  const seen = new Set();
  const mains = [];
  for (const item of srcList) {
    const ddKey = String(typeof item === 'string' ? item : (item?.ddKey || item?.name || '')).replace(/[^A-Za-z0-9]/g, '');
    if (!ddKey) continue;
    const low = ddKey.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    const rawRoles = Array.isArray(item?.roles) ? item.roles.map(r => String(r).toUpperCase()).filter(r => validRoles.has(r)) : [];
    mains.push({
      ddKey,
      roles: rawRoles.length ? rawRoles : ['MID', 'TOP', 'JGL', 'ADC', 'SUP'],
      tier: String(item?.tier || 'MAIN').toUpperCase() === 'POCKET' ? 'POCKET' : 'MAIN'
    });
  }
  return {
    suggestOutsidePool: raw?.suggestOutsidePool !== false,
    mains: mains.length ? mains : [...DEFAULT_CHAMPION_POOL.mains]
  };
}

function getChampionPoolConfig() {
  try {
    if (fs.existsSync(CHAMPION_POOL_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CHAMPION_POOL_FILE, 'utf8'));
      return sanitizeChampionPool(parsed);
    }
  } catch { /* ignore */ }
  return {
    suggestOutsidePool: true,
    mains: DEFAULT_CHAMPION_POOL.mains.map(m => ({ ...m, roles: [...m.roles] }))
  };
}

function saveChampionPoolConfig(nextPool) {
  const clean = sanitizeChampionPool(nextPool);
  try {
    fs.mkdirSync(path.dirname(CHAMPION_POOL_FILE), { recursive: true });
    fs.writeFileSync(CHAMPION_POOL_FILE, JSON.stringify(clean, null, 2), 'utf8');
  } catch { /* ignore */ }
  return clean;
}

function cacheTierFromBundle(bundle) {
  const raw = bundle?.summoner?.soloQueue?.tier || bundle?.summoner?.flexQueue?.tier || '';
  const up = String(raw || '').toUpperCase();
  if (up && up !== 'UNRANKED') {
    overlayStateTracker.lastSummonerTier = up;
  }
}

function resolveEffectiveCsLeague(requested = 'AUTO', fallbackBundle = null) {
  const req = String(requested || 'AUTO').trim().toUpperCase();
  if (req && req !== 'AUTO') return req;
  const bundleTier = fallbackBundle?.summoner?.soloQueue?.tier || fallbackBundle?.summoner?.flexQueue?.tier || '';
  const cleanTier = String(bundleTier || overlayStateTracker.lastSummonerTier || '').toUpperCase();
  return (cleanTier && cleanTier !== 'UNRANKED') ? cleanTier : 'DIAMOND';
}

function normDraftChampKey(name = '') {
  return String(name || '').replace(/[^A-Za-z]/g, '').toLowerCase();
}

function serializeDraftBuildEntry(b, fallbackMode = 'comp') {
  if (!b) return null;
  const mode = String(b.mode || fallbackMode || 'comp').toLowerCase();
  const itemIds = Array.isArray(b.buildItems)
    ? b.buildItems.map(it => String(it?.id || '')).filter(Boolean)
    : [];
  return {
    mode,
    label: b.label || b.selectedRouteName || mode,
    itemIds
  };
}

function cacheDraftEvaluationBuilds(evaluation) {
  const recs = evaluation?.recommendations;
  if (!Array.isArray(recs)) return;
  for (const r of recs) {
    const k = normDraftChampKey(r?.ddKey || r?.name || r?.key);
    if (!k) continue;
    const comp = serializeDraftBuildEntry(r.compBuild, 'comp');
    const lane = serializeDraftBuildEntry(r.laneBuild, 'lane');
    const snowball = serializeDraftBuildEntry(r.snowballBuild, 'snowball');
    const offmeta = serializeDraftBuildEntry(r.offmetaBuild, 'offmeta');
    if (comp || lane || snowball || offmeta) {
      overlayStateTracker.draftRecommendationsByChamp[k] = {
        comp: comp || overlayStateTracker.draftRecommendationsByChamp[k]?.comp || null,
        lane: lane || overlayStateTracker.draftRecommendationsByChamp[k]?.lane || null,
        snowball: snowball || overlayStateTracker.draftRecommendationsByChamp[k]?.snowball || null,
        offmeta: offmeta || overlayStateTracker.draftRecommendationsByChamp[k]?.offmeta || null,
        updatedAt: Date.now()
      };
    }
  }
}

function setSelectedDraftBuild({ championName = '', buildMode = 'comp', buildLabel = '', itemIds = [] } = {}) {
  const mode = ['comp', 'lane', 'snowball', 'offmeta'].includes(String(buildMode || '').toLowerCase())
    ? String(buildMode).toLowerCase()
    : 'comp';
  overlayStateTracker.activeDraftBuildMode = mode;
  const k = normDraftChampKey(championName);
  if (!k) return;
  const cachedModes = overlayStateTracker.draftRecommendationsByChamp[k] || {};
  const fromCache = cachedModes[mode];
  const resolvedIds = Array.isArray(itemIds) && itemIds.length
    ? itemIds.map(String)
    : (fromCache?.itemIds || []);
  overlayStateTracker.selectedDraftBuildByChamp[k] = {
    mode,
    label: buildLabel || fromCache?.label || mode,
    itemIds: resolvedIds,
    explicit: true,
    updatedAt: Date.now()
  };
}

function getDraftBuildContext(championName = '', overrideMode = null) {
  const k = normDraftChampKey(championName);
  const allModes = overlayStateTracker.draftRecommendationsByChamp[k] || null;
  const saved = overlayStateTracker.selectedDraftBuildByChamp[k] || null;
  const explicit = Boolean(overrideMode || saved?.explicit);
  const selectedMode = overrideMode && ['comp', 'lane', 'snowball', 'offmeta'].includes(String(overrideMode).toLowerCase())
    ? String(overrideMode).toLowerCase()
    : (saved?.mode || overlayStateTracker.activeDraftBuildMode || 'comp');
  const modeSpec = (saved?.mode === selectedMode && saved?.itemIds?.length)
    ? saved
    : (allModes?.[selectedMode] || null);
  return {
    selectedMode,
    explicit,
    label: modeSpec?.label || '',
    itemIds: modeSpec?.itemIds || [],
    allModes: allModes ? { comp: allModes.comp, lane: allModes.lane, snowball: allModes.snowball, offmeta: allModes.offmeta || null } : null
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 4173);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let aborted = false;
    req.on('data', chunk => {
      totalBytes += chunk.length;
      if (totalBytes > 12_000_000) {
        aborted = true;
        reject(new Error('Payload demasiado grande (>12MB)'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (aborted) return;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch (err) { reject(err); }
    });
    req.on('error', reject);
  });
}

function parseRiotId(riotId = 'MAVA#NKP') {
  const clean = riotId.trim();
  const idx = clean.indexOf('#');
  if (idx === -1) return { gameName: clean || 'MAVA', tagLine: 'NKP' };
  return {
    gameName: clean.slice(0, idx).trim() || 'MAVA',
    tagLine: clean.slice(idx + 1).trim() || 'NKP'
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // API: Static Mathematical & Champion Catalog Data
    if (req.method === 'GET' && pathname === '/api/static-data') {
      const catalog = await getDDragonCatalog();
      return sendJson(res, 200, {
        patch: '26.23',
        ddragonVersion: catalog.version,
        items: ITEMS_DB,
        championsMath: CHAMPIONS_MATH,
        playbook: TACTICAL_PLAYBOOK,
        archetypes: ENEMY_ARCHETYPES,
        allChampions: catalog.champList,
        runeById: catalog.runeById || {},
        championPool: getChampionPoolConfig(),
        gemini: getCoachConfig()
      });
    }

    // API: Live OP.GG Summoner Profile + KPIs + Match History
    if (req.method === 'GET' && pathname === '/api/summoner') {
      const riotId = url.searchParams.get('riotId') || 'MAVA#NKP';
      const region = url.searchParams.get('region') || 'euw';
      const refresh = url.searchParams.get('refresh') === '1';
      const { gameName, tagLine } = parseRiotId(riotId);
      const bundle = await getSummonerBundle(gameName, tagLine, region, refresh);
      cacheTierFromBundle(bundle);
      return sendJson(res, 200, bundle);
    }

    // API: Live OP.GG Summoner + Pro/Streamer Autocomplete (for search bar dropdown)
    if (req.method === 'GET' && pathname === '/api/summoner-search') {
      const q = (url.searchParams.get('q') || '').trim();
      const region = url.searchParams.get('region') || 'euw';
      if (q.length < 1) {
        return sendJson(res, 200, { results: [], streamers: [] });
      }
      const out = await searchSummonersAutocomplete(q, region);
      return sendJson(res, 200, {
        results: Array.isArray(out) ? out : (out?.players || []),
        streamers: Array.isArray(out) ? [] : (out?.streamers || [])
      });
    }

    // API: Streamer / Pro Player Multi-Account Hub
    if (req.method === 'GET' && pathname === '/api/streamer-profile') {
      const slug = (url.searchParams.get('slug') || '').trim();
      const riotId = (url.searchParams.get('riotId') || '').trim();
      const region = (url.searchParams.get('region') || 'euw').trim().toLowerCase();
      let profile = null;
      if (slug) {
        profile = await resolveProStreamerProfileBySlug(slug);
      } else if (riotId) {
        profile = await lookupStreamerByRiotId(riotId, region);
      }
      if (!profile) {
        return sendJson(res, 404, { error: 'Streamer o Pro Player no encontrado' });
      }
      return sendJson(res, 200, { profile: toCompactBadge(profile) });
    }

    // API: Paginate 20 older matches for a summoner
    if (req.method === 'GET' && pathname === '/api/summoner-more-matches') {
      const region = url.searchParams.get('region') || 'euw';
      const summonerId = url.searchParams.get('summonerId') || '';
      const riotId = url.searchParams.get('riotId') || 'MAVA#NKP';
      const puuid = url.searchParams.get('puuid') || '';
      const endedAt = url.searchParams.get('endedAt') || '';
      if (!summonerId || !endedAt) {
        return sendJson(res, 400, { error: 'Faltan summonerId o endedAt' });
      }
      const more = await loadMoreSummonerMatches({ region, summonerId, riotId, puuid, endedAt });
      return sendJson(res, 200, more);
    }

    // API: 8-Category KPI Skill Constellation Analysis (General / Champion / Role vs Target Elo)
    if (req.method === 'GET' && pathname === '/api/kpi-analysis') {
      const riotId = url.searchParams.get('riotId') || 'MAVA#NKP';
      const region = url.searchParams.get('region') || 'euw';
      const champion = url.searchParams.get('champion') || 'ALL';
      const role = url.searchParams.get('role') || 'ALL';
      const targetElo = url.searchParams.get('targetElo') || 'EMERALD';
      const { gameName, tagLine } = parseRiotId(riotId);
      const bundle = await getSummonerBundle(gameName, tagLine, region, false);
      const analysis = computeKpiConstellation(bundle, { champion, role, targetElo });
      return sendJson(res, 200, {
        ...analysis,
        summoner: bundle.summoner,
        availableChampions: bundle.allChampionsList || [],
      });
    }

    // API: Live OP.GG 10-Player Match Detail
    if (req.method === 'GET' && pathname === '/api/match-detail') {
      const gameId = url.searchParams.get('gameId');
      const createdAt = url.searchParams.get('createdAt');
      const region = url.searchParams.get('region') || 'euw';
      const riotId = url.searchParams.get('riotId') || 'MAVA#NKP';
      const includeTiers = url.searchParams.get('tiers') === '1';
      if (!gameId || !createdAt) {
        return sendJson(res, 400, { error: 'Faltan gameId o createdAt' });
      }
      const { gameName, tagLine } = parseRiotId(riotId);
      const detail = await getMatchDetail(gameId, createdAt, region, gameName, tagLine, { includeTiers });
      return sendJson(res, 200, detail);
    }

    // API: Live OP.GG Champion Counter/Meta Analysis
    if (req.method === 'GET' && pathname === '/api/champion-meta') {
      const champion = url.searchParams.get('champion') || 'YASUO';
      const position = url.searchParams.get('position') || 'mid';
      const meta = await getChampionMeta(champion, position);
      return sendJson(res, 200, meta);
    }

    // API: High-Elo Matchups VOD Explorer (Twitch + YouTube)
    if (req.method === 'GET' && pathname === '/api/matchup-vods') {
      const champion = url.searchParams.get('champion') || 'Yasuo';
      const vsChampion = url.searchParams.get('vs') || '';
      const mode = url.searchParams.get('mode') || 'playing';
      const role = url.searchParams.get('role') || 'ALL';
      const region = url.searchParams.get('region') || 'ALL';
      const source = url.searchParams.get('source') || 'ALL';
      const refresh = url.searchParams.get('refresh') === '1';
      const result = await getMatchupVods({ champion, vsChampion, mode, role, region, source, forceRefresh: refresh });
      return sendJson(res, 200, result);
    }

    // API: Global / Regional SoloQ & OTP Rankings (Clasificación)
    if (req.method === 'GET' && pathname === '/api/ladder') {
      const subTab = (url.searchParams.get('tab') || 'soloq').toLowerCase();
      const region = url.searchParams.get('region') || (subTab === 'otps' ? 'global' : 'euw');
      const role = url.searchParams.get('role') || 'ALL';
      const proOnly = url.searchParams.get('proOnly') === '1';
      const champion = url.searchParams.get('champion') || '';
      const sortBy = url.searchParams.get('sortBy') || 'rank';
      const search = url.searchParams.get('q') || '';
      const page = Number(url.searchParams.get('page') || 1);
      const refresh = url.searchParams.get('refresh') === '1';
      const payload = subTab === 'otps'
        ? await getOtpLadder({ region, champion, role, sortBy, search, forceRefresh: refresh })
        : await getSoloqLadder({ region, role, proOnly, search, page, forceRefresh: refresh });
      return sendJson(res, 200, payload);
    }

    // API: Gemini Config Get/Set
    if (pathname === '/api/config') {
      if (req.method === 'GET') {
        return sendJson(res, 200, getCoachConfig());
      }
      if (req.method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = setCoachConfig({
          apiKey: body.apiKey,
          model: body.model,
          persist: body.persist !== false
        });
        return sendJson(res, 200, cfg);
      }
    }

    // API: User Champion Pool (Mains Config) Get/Set
    if (pathname === '/api/champion-pool') {
      if (req.method === 'GET') {
        return sendJson(res, 200, getChampionPoolConfig());
      }
      if (req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, saveChampionPoolConfig(body));
      }
    }

    // API: Ask Gemini Tactical Coach
    if (req.method === 'POST' && pathname === '/api/coach') {
      const body = await readJsonBody(req);
      let summonerContext = body.summonerContext || null;
      if (!summonerContext) {
        try {
          const { gameName, tagLine } = parseRiotId(body.riotId || 'MAVA#NKP');
          summonerContext = await getSummonerBundle(gameName, tagLine, body.region || 'euw', false);
        } catch { /* ignore if offline */ }
      }
      const result = await askGeminiCoach({
        protocol: body.protocol || 'free',
        champion: body.champion || 'yasuo',
        enemyLaner: body.enemyLaner || '',
        enemyJungler: body.enemyJungler || '',
        message: body.message || '',
        previousInteractionId: body.previousInteractionId || null,
        summonerContext,
        matchContext: body.matchContext || null
      });
      return sendJson(res, 200, result);
    }

    // API: Real-Time League Client (LCU + Port 2999 Live Game) Poll
    if (req.method === 'GET' && pathname === '/api/live/state') {
      if (url.searchParams.get('phaseOnly') === '1') {
        const phase = await getLcuPhaseFast();
        return sendJson(res, 200, { client: { lcuConnected: phase !== 'Offline', phase }, evaluation: null });
      }
      const [catalog, roleRates] = await Promise.all([
        getDDragonCatalog(),
        getChampionRoleRates()
      ]);
      const snapshot = await getLiveClientSnapshot(catalog, roleRates);
      if (url.searchParams.get('inGameLite') === '1' && snapshot.phase !== 'ChampSelect') {
        if (snapshot.inGame) {
          delete snapshot.inGame.rawActivePlayer;
          delete snapshot.inGame.rawAllPlayers;
          delete snapshot.inGame.rawEvents;
        }
        return sendJson(res, 200, { client: snapshot, evaluation: null });
      }
      let summonerBundle = null;
      try {
        const riotId = url.searchParams.get('riotId') || 'MAVA#NKP';
        const region = url.searchParams.get('region') || 'euw';
        const { gameName, tagLine } = parseRiotId(riotId);
        summonerBundle = await Promise.race([
          getSummonerBundle(gameName, tagLine, region, false),
          new Promise(r => setTimeout(() => r(null), 900))
        ]);
        if (summonerBundle) cacheTierFromBundle(summonerBundle);
      } catch { /* ignore */ }

      const preferredChampKey = url.searchParams.get('preferredChampKey') || null;
      let evaluation = null;
      if (snapshot.champSelect) {
        const myPos = snapshot.champSelect.myPosition || 'MID';
        const poolCfg = getChampionPoolConfig();
        const warmTargets = [
          preferredChampKey,
          snapshot.champSelect.myChampionDdKey,
          ...(poolCfg.mains || []).slice(0, 3).map(m => m.ddKey)
        ].filter(Boolean);
        const csLaner = (snapshot.champSelect.theirTeam || []).find(e => e.role === myPos && (e.ddKey || e.name));
        const csEnemyKey = csLaner?.ddKey || csLaner?.name || '';
        await Promise.all([
          ensureLolalyticsForChampions(warmTargets, myPos, 1800),
          csEnemyKey ? ensureLolalyticsMatchups(warmTargets, csEnemyKey, myPos, 2000) : Promise.resolve([])
        ]).catch(() => {});
        if (csLaner?.name) overlayStateTracker.lastEnemyLaner = csLaner.name;
        if ((snapshot.champSelect.theirTeam || []).some(e => e.name)) {
          overlayStateTracker.lastEnemies = snapshot.champSelect.theirTeam.filter(e => e.name);
        }
        evaluation = evaluateLiveDraft({
          position: snapshot.champSelect.myPosition || 'MID',
          isBlindPick: snapshot.champSelect.isBlindPick,
          allies: snapshot.champSelect.myTeam,
          enemies: snapshot.champSelect.theirTeam,
          bans: snapshot.champSelect.bans,
          myPick: {
            championId: snapshot.champSelect.myChampionId || 0,
            name: snapshot.champSelect.myChampionName || '',
            ddKey: snapshot.champSelect.myChampionDdKey || '',
            icon: snapshot.champSelect.myChampionIcon || '',
            isHovered: Boolean(snapshot.champSelect.myHovered),
            isMyTurnNow: Boolean(snapshot.champSelect.isMyTurnNow),
            myPickCompleted: Boolean(snapshot.champSelect.myPickCompleted)
          },
          preferredChampKey,
          championPool: poolCfg,
          summonerBundle,
          allChampions: catalog.champList,
          itemCatalog: catalog.items,
          runeById: catalog.runeById,
          ddragonVersion: catalog.version,
          roleRates,
          autoPredictRoles: false, // theirTeam already solved via predictTeamRoles in lcuBridge!
          draftCompleted: Boolean(snapshot.champSelect.draftCompleted),
          timerPhase: snapshot.champSelect.timerPhase || '',
          inGame: snapshot.inGame
        });
        cacheDraftEvaluationBuilds(evaluation);
      } else if (snapshot.inGame) {
        const poolCfg = getChampionPoolConfig();
        const igPos = snapshot.inGame.position || 'MID';
        const igTargets = [snapshot.inGame.championDdKey || snapshot.inGame.championName, preferredChampKey].filter(Boolean);
        const igLaner = (snapshot.inGame.enemies || []).find(e => normalizeRoleCode(e.position || e.role) === igPos && (e.ddKey || e.championName || e.name));
        const igEnemyKey = igLaner?.ddKey || igLaner?.championName || igLaner?.name || '';
        await Promise.all([
          ensureLolalyticsForChampions(igTargets, igPos, 1800),
          igEnemyKey ? ensureLolalyticsMatchups(igTargets, igEnemyKey, igPos, 2000) : Promise.resolve([])
        ]).catch(() => {});
        const [champUltCds, runeMetaMap] = await Promise.all([
          getChampionUltCdsCatalog(),
          warmChampionRunesMeta(snapshot.inGame.rawAllPlayers || [], 1200).catch(() => getCachedChampionRunesMetaMap())
        ]);
        evaluation = evaluateLiveDraft({
          position: snapshot.inGame.position || 'MID',
          isBlindPick: false,
          allies: (snapshot.inGame.allies || []).map(a => ({
            id: a.id || 0,
            role: a.role || a.position || 'FLEX',
            name: a.name || a.championName || '',
            ddKey: a.ddKey || String(a.championName || '').replace(/[^A-Za-z]/g, ''),
            icon: a.icon || ''
          })),
          enemies: (snapshot.inGame.enemies || []).map(e => ({
            id: e.id || 0,
            role: e.position || e.role || 'FLEX',
            name: e.name || e.championName || '',
            ddKey: e.ddKey || String(e.championName || '').replace(/[^A-Za-z]/g, ''),
            icon: e.icon || ''
          })),
          bans: [],
          myPick: snapshot.inGame.championName
            ? {
                championId: snapshot.inGame.championId || 0,
                name: snapshot.inGame.championName,
                ddKey: snapshot.inGame.championDdKey || snapshot.inGame.championName.replace(/[^A-Za-z]/g, ''),
                icon: snapshot.inGame.championIcon || '',
                isHovered: false,
                isMyTurnNow: false,
                myPickCompleted: true
              }
            : null,
          preferredChampKey,
          championPool: poolCfg,
          summonerBundle,
          allChampions: catalog.champList,
          itemCatalog: catalog.items,
          runeById: catalog.runeById,
          ddragonVersion: catalog.version,
          roleRates,
          autoPredictRoles: (snapshot.inGame.enemies || []).some(e => !e.position || e.position === 'FLEX'),
          draftCompleted: true,
          inGame: snapshot.inGame
        });
        cacheDraftEvaluationBuilds(evaluation);
        evaluation.adaptiveBuild = computeAdaptiveInGameBuild({
          championName: snapshot.inGame.championDdKey || snapshot.inGame.championName || 'Yasuo',
          level: snapshot.inGame.level || 1,
          currentGold: snapshot.inGame.currentGold || 0,
          myItems: snapshot.inGame.myItems || [],
          allPlayers: snapshot.inGame.rawAllPlayers || [],
          activePlayer: snapshot.inGame.rawActivePlayer || null,
          itemCatalog: catalog.items,
          ddragonVersion: catalog.version,
          allChampions: catalog.champList,
          draftBuildContext: getDraftBuildContext(snapshot.inGame.championDdKey || snapshot.inGame.championName || 'Yasuo')
        });
        evaluation.cooldownBoard = computeLiveCooldownBoard({
          allPlayers: snapshot.inGame.rawAllPlayers || [],
          activePlayer: snapshot.inGame.rawActivePlayer || null,
          events: snapshot.inGame.rawEvents || [],
          gameTimeSec: snapshot.inGame.gameTimeSec || 0,
          itemCatalog: catalog.items,
          champUltCds,
          ddragonVersion: catalog.version,
          cooldownState: overlayStateTracker.cooldownState,
          runeMetaMap
        });
      }

      if (snapshot.inGame) {
        delete snapshot.inGame.rawActivePlayer;
        delete snapshot.inGame.rawAllPlayers;
        delete snapshot.inGame.rawEvents;
      }

      return sendJson(res, 200, { client: snapshot, evaluation });
    }

    // API: Real-Time Overlays State (Loading Screen Gating + Mode-Smart Live Game + Preview Simulator)
    if (req.method === 'GET' && pathname === '/api/overlays/state') {
      const catalog = await getDDragonCatalog();
      const ctx = await getOverlayLiveContext(catalog);

      // 1. LOADING SCREEN: hide ALL in-game overlays (CS, Jungle Ward, Skill Level-Up, Mayhem) and serve 10-player OP.GG scouting
      if (ctx.isLoadingScreen) {
        overlayStateTracker.lastRealMatchAt = Date.now();
        overlayStateTracker.preview.active = false;
        overlayStateTracker.preview.mayhemSimActive = false;
        overlayStateTracker.preview.loadingSimActive = false;
        const loadingScout = (ctx.allies.length || ctx.enemies.length)
          ? triggerOrGetLobbyScout({
              allies: ctx.allies,
              enemies: ctx.enemies,
              myTeamSide: ctx.myTeamSide || 'BLUE',
              region: ctx.region || 'euw',
              gameMode: ctx.gameMode || 'CLASSIC',
              queueId: ctx.queueId || 0,
              ddragonCatalog: catalog
            })
          : null;

        return sendJson(res, 200, {
          inGame: false,
          isLoadingScreen: true,
          isPreview: false,
          previewTabHeld: false,
          previewLoadingSim: false,
          gameMode: ctx.gameMode || 'CLASSIC',
          myTeamSide: ctx.myTeamSide || 'BLUE',
          hudConfig: readLolHudConfig(),
          loadingScout,
          csBenchmark: null,
          tabGold: null,
          skillPlan: null,
          wardAdvisor: { active: false, urgent: false },
          mayhem: null
        });
      }

      // 2. ACTUAL MATCH STARTED (GameStart event present & gameTime >= 1.5s)
      if (ctx.isMatchStarted && ctx.liveData) {
        overlayStateTracker.lastRealMatchAt = Date.now();
        overlayStateTracker.preview.active = false;
        overlayStateTracker.preview.mayhemSimActive = false;
        overlayStateTracker.preview.loadingSimActive = false;
        const liveData = ctx.liveData;
        const ap = liveData.activePlayer;
        const allPlayers = liveData.allPlayers;
        const me = allPlayers.find(p => p.riotId === ap.riotId || p.summonerName === ap.summonerName) || allPlayers[0] || {};
        const myTeam = me.team || 'ORDER';
        const enemies = allPlayers.filter(p => p.team !== myTeam);
        const myPos = String(me.position || overlayStateTracker.preview.position || 'MID').toUpperCase();
        const normPos = myPos === 'MIDDLE' ? 'MID' : myPos === 'BOTTOM' ? 'ADC' : myPos === 'UTILITY' ? 'SUP' : myPos === 'JUNGLE' ? 'JGL' : myPos;
        const directEnemy = enemies.find(e => {
          const ep = String(e.position || '').toUpperCase();
          return (ep === 'MIDDLE' ? 'MID' : ep === 'BOTTOM' ? 'ADC' : ep === 'UTILITY' ? 'SUP' : ep === 'JUNGLE' ? 'JGL' : ep) === normPos;
        }) || enemies[0];

        const myName = me.riotIdGameName || me.summonerName || ap.riotIdGameName || ap.summonerName || '';
        ingestLiveEventsForRecorder(liveData);
        const gameMode = String(ctx.gameMode || liveData.gameData?.gameMode || 'CLASSIC').toUpperCase();
        const mapNumber = Number(liveData.gameData?.mapNumber || 0);
        const isAramMap = Boolean(ctx.isAram || gameMode === 'ARAM' || gameMode === 'KIWI' || mapNumber === 12);
        const canBeMayhemMap = Boolean(ctx.isMayhem || isAramMap || gameMode === 'KIWI' || gameMode === 'CHERRY');
        const forceMayhemParam = canBeMayhemMap && url.searchParams.get('forceMayhem') === '1';
        const gameTimeSec = Number(liveData.gameData?.gameTime || 0);
        if (gameTimeSec < overlayStateTracker.lastGameTimeSec - 15) {
          overlayStateTracker.lastWindowNum = 0;
          overlayStateTracker.wardScoreAtWindowStart = null;
          overlayStateTracker.lastJunglerSeenAtSec = null;
          overlayStateTracker.cooldownState = { activeTimers: {}, runePrefs: {} };
          overlayStateTracker.mayhemAutoDetectedByOcr = false;
          overlayStateTracker.mayhemOcr = { phrases: [], phrasesKey: '', updatedAt: 0, emptyStreak: 0 };
          overlayStateTracker.mayhemMatchCache = { key: '', cards: [] };
          overlayStateTracker.scoutTriggeredAt = 0;
        }
        overlayStateTracker.lastGameTimeSec = gameTimeSec;

        if (!canBeMayhemMap) {
          overlayStateTracker.mayhemAutoDetectedByOcr = false;
          if (overlayStateTracker.mayhemOcr.phrases.length) {
            overlayStateTracker.mayhemOcr = { phrases: [], phrasesKey: '', updatedAt: 0, emptyStreak: 0 };
            overlayStateTracker.mayhemMatchCache = { key: '', cards: [] };
          }
        }

        const freshOcr = canBeMayhemMap && (Date.now() - overlayStateTracker.mayhemOcr.updatedAt) < 7500;
        const champLookup = String(me.rawChampionName || '').split('_').pop() || me.championName || 'Yasuo';
        const matchMayhemCached = (guide, staticCat) => {
          if (!freshOcr || !overlayStateTracker.mayhemOcr.phrases.length) return [];
          const cacheKey = `${champLookup}|${overlayStateTracker.mayhemOcr.updatedAt}|${overlayStateTracker.mayhemOcr.phrasesKey || ''}`;
          if (cacheKey && overlayStateTracker.mayhemMatchCache.key === cacheKey) {
            return overlayStateTracker.mayhemMatchCache.cards;
          }
          const matched = matchMayhemAugmentCards(overlayStateTracker.mayhemOcr.phrases, guide, staticCat);
          overlayStateTracker.mayhemMatchCache = { key: cacheKey, cards: matched };
          return matched;
        };

        let preGuide = null;
        let preStaticCat = null;
        let preMatchedCards = [];
        if (canBeMayhemMap && freshOcr && overlayStateTracker.mayhemOcr.phrases.length) {
          [preGuide, preStaticCat] = await Promise.all([
            getMayhemChampionGuide(champLookup, catalog),
            getMayhemStaticCatalog().catch(() => null)
          ]);
          preMatchedCards = matchMayhemCached(preGuide, preStaticCat);
          if (preMatchedCards.length >= 2 || (preMatchedCards.length === 1 && preMatchedCards[0].confidence >= 0.88)) {
            overlayStateTracker.mayhemAutoDetectedByOcr = true;
          }
        }

        const isMayhemMode = Boolean(
          canBeMayhemMap && (
            ctx.isMayhem ||
            gameMode === 'KIWI' ||
            gameMode === 'CHERRY' ||
            forceMayhemParam ||
            overlayStateTracker.mayhemAutoDetectedByOcr
          )
        );
        const isClassicSR = !isAramMap && !isMayhemMode && gameMode !== 'ARAM' && gameMode !== 'KIWI' && gameMode !== 'CHERRY' && gameMode !== 'TFT';
        const isTwoTeamMode = gameMode !== 'CHERRY';

        const reqTargetLeague = url.searchParams.get('targetLeague') || overlayStateTracker.preview.targetLeague || 'AUTO';
        if (String(reqTargetLeague).toUpperCase() === 'AUTO' && !overlayStateTracker.lastSummonerTier && Date.now() - overlayStateTracker.lastSummonerWarmAt > 45000) {
          const rid = ap?.riotId || me?.riotId || (me?.riotIdGameName && me?.riotIdTagLine ? `${me.riotIdGameName}#${me.riotIdTagLine}` : '');
          if (rid && rid.includes('#')) {
            overlayStateTracker.lastSummonerWarmAt = Date.now();
            const parsed = parseRiotId(rid);
            getSummonerBundle(parsed.gameName, parsed.tagLine, ctx.region || 'euw', false)
              .then(b => cacheTierFromBundle(b))
              .catch(() => {});
          }
        }
        const effectiveLeague = resolveEffectiveCsLeague(reqTargetLeague);

        // Keep 10-player lobby scout warmed in background (throttled while in-game once resolved)
        if (ctx.allies.length || ctx.enemies.length) {
          const curScout = getLatestLobbyScout();
          if (!curScout?.done && (Date.now() - overlayStateTracker.scoutTriggeredAt) > 3500) {
            overlayStateTracker.scoutTriggeredAt = Date.now();
            triggerOrGetLobbyScout({
              allies: ctx.allies,
              enemies: ctx.enemies,
              myTeamSide: ctx.myTeamSide || 'BLUE',
              region: ctx.region || 'euw',
              gameMode,
              queueId: ctx.queueId || 0,
              ddragonCatalog: catalog
            });
          }
        }

        let ward = { active: false, urgent: false };
        if (isClassicSR) {
          const enemyJungler = enemies.find(e =>
            String(e.position || '').toUpperCase() === 'JUNGLE' ||
            /smite|aplastar|castigo/i.test(e.summonerSpells?.summonerSpellOne?.displayName || '') ||
            /smite|aplastar|castigo/i.test(e.summonerSpells?.summonerSpellTwo?.displayName || '')
          );
          if (enemyJungler) {
            const myWardScore = Number(me.scores?.wardScore || 0);
            const jgName = enemyJungler.championName || '';
            const events = liveData.events?.Events || [];
            for (const ev of events) {
              if (jgName && (ev.KillerName === enemyJungler.summonerName || (ev.Assisters || []).includes(enemyJungler.summonerName))) {
                if (typeof ev.EventTime === 'number' && (overlayStateTracker.lastJunglerSeenAtSec === null || ev.EventTime > overlayStateTracker.lastJunglerSeenAtSec)) {
                  overlayStateTracker.lastJunglerSeenAtSec = ev.EventTime;
                }
              }
            }
            const preWard = computeJungleWardAdvisor({
              gameTimeSec,
              myWardScore,
              enemyJunglerName: jgName,
              junglerRecentlySeenAtSec: overlayStateTracker.lastJunglerSeenAtSec,
              wardScoreAtWindowStart: overlayStateTracker.wardScoreAtWindowStart
            });
            if (preWard.windowStart && preWard.rotationNum !== overlayStateTracker.lastWindowNum) {
              overlayStateTracker.lastWindowNum = preWard.rotationNum;
              overlayStateTracker.wardScoreAtWindowStart = myWardScore;
            }
            ward = computeJungleWardAdvisor({
              gameTimeSec,
              myWardScore,
              enemyJunglerName: jgName,
              junglerRecentlySeenAtSec: overlayStateTracker.lastJunglerSeenAtSec,
              wardScoreAtWindowStart: overlayStateTracker.wardScoreAtWindowStart
            });
          }
        }

        const effectiveEnemyLaner = directEnemy?.championName || (enemies.length ? overlayStateTracker.lastEnemyLaner : '') || '';
        const effectiveEnemyCs = (directEnemy && Number.isFinite(Number(directEnemy.scores?.creepScore)))
          ? Number(directEnemy.scores.creepScore)
          : null;
        const effectiveEnemies = enemies.length ? enemies : overlayStateTracker.lastEnemies;
        const isDead = Boolean(me.isDead);

        let mayhem = null;
        if (isMayhemMode) {
          const guide = preGuide || await getMayhemChampionGuide(champLookup, catalog);
          const matchedCards = freshOcr
            ? (preMatchedCards.length ? preMatchedCards : matchMayhemCached(guide, preStaticCat))
            : [];
          const offeredCards = (matchedCards.length >= 2 || (matchedCards.length === 1 && (matchedCards[0].confidence >= 0.88 || isDead || gameTimeSec < 210)))
            ? matchedCards
            : [];
          mayhem = {
            activeMode: true,
            isSimulated: false,
            gameMode,
            isDead,
            champion: guide.champion,
            offeredCards,
            builds: guide.builds
          };
        }

        const [champUltCds, runeMetaMap] = await Promise.all([
          getChampionUltCdsCatalog(),
          isMayhemMode
            ? Promise.resolve({})
            : warmChampionRunesMeta(allPlayers, 900).catch(() => getCachedChampionRunesMetaMap())
        ]);
        const adaptiveBuild = isMayhemMode
          ? null
          : computeAdaptiveInGameBuild({
              championName: champLookup || me.championName || 'Yasuo',
              level: Number(ap.level || me.level || 1),
              currentGold: Number(ap.currentGold || 0),
              myItems: me.items || [],
              allPlayers,
              activePlayer: ap,
              itemCatalog: catalog.items,
              ddragonVersion: catalog.version,
              allChampions: catalog.champList,
              draftBuildContext: getDraftBuildContext(champLookup || me.championName || 'Yasuo')
            });
        const cooldownBoard = computeLiveCooldownBoard({
          allPlayers,
          activePlayer: ap,
          events: liveData.events?.Events || [],
          gameTimeSec,
          itemCatalog: catalog.items,
          champUltCds,
          ddragonVersion: catalog.version,
          cooldownState: overlayStateTracker.cooldownState,
          runeMetaMap,
          skipDragons: isAramMap || isMayhemMode
        });

        return sendJson(res, 200, {
          inGame: true,
          isLoadingScreen: false,
          isPreview: false,
          previewTabHeld: false,
          previewLoadingSim: false,
          gameMode,
          isAram: isAramMap,
          gameTimeSec,
          championName: me.championName || 'Yasuo',
          enemyLaner: effectiveEnemyLaner,
          hudConfig: readLolHudConfig(),
          loadingScout: null,
          csBenchmark: isClassicSR
            ? computeDiamondCsBenchmark({
                championName: me.championName || 'Yasuo',
                position: normPos,
                enemyLaner: effectiveEnemyLaner,
                gameTimeSec,
                cs: Number(me.scores?.creepScore || 0),
                targetLeague: effectiveLeague,
                enemyCs: effectiveEnemyCs
              })
            : null,
          tabGold: isTwoTeamMode
            ? computeTabGoldDiff({ allPlayers, activePlayer: ap, itemCatalog: catalog.items })
            : null,
          skillPlan: isClassicSR
            ? computeSkillLevelUpPlan({
                championName: me.championName || 'Yasuo',
                enemyLaner: effectiveEnemyLaner,
                enemies: effectiveEnemies,
                abilities: ap.abilities || null,
                level: Number(ap.level || me.level || 1)
              })
            : null,
          wardAdvisor: ward,
          mayhem,
          adaptiveBuild,
          cooldownBoard,
          recorder: getRecorderSummaryForOverlay(),
          recorderMeta: {
            myName,
            myKda: `${Number(me.scores?.kills || 0)}/${Number(me.scores?.deaths || 0)}/${Number(me.scores?.assists || 0)}`,
            championIcon: me.championName ? `https://ddragon.leagueoflegends.com/cdn/${catalog.version}/img/champion/${String(me.rawChampionName || '').split('_').pop() || me.championName}.png` : ''
          }
        });
      }

      // 3. OFFLINE / PREVIEW SIMULATOR STATE
      // Prevent transient port-2999 timeout during an active match from flashing offline Mayhem preview!
      if (Date.now() - overlayStateTracker.lastRealMatchAt < 4000) {
        return sendJson(res, 200, {
          inGame: false,
          isLoadingScreen: false,
          isPreview: false,
          previewTabHeld: false,
          previewLoadingSim: false,
          gameMode: 'CLASSIC',
          hudConfig: readLolHudConfig(),
          loadingScout: null,
          csBenchmark: null,
          tabGold: null,
          skillPlan: null,
          wardAdvisor: { active: false, urgent: false },
          mayhem: null,
          recorder: getRecorderSummaryForOverlay()
        });
      }
      const p = overlayStateTracker.preview;
      const previewLeague = resolveEffectiveCsLeague(url.searchParams.get('targetLeague') || p.targetLeague || 'AUTO');
      if (p.loadingSimActive) {
        const simScout = await buildSimulatedLoadingScout(p.championName || 'Yasuo', catalog, p.loadingSide || 'blue');
        return sendJson(res, 200, {
          inGame: false,
          isLoadingScreen: Boolean(p.active),
          isPreview: Boolean(p.active),
          previewLoadingSim: true,
          previewTabHeld: Boolean(p.tabHeld),
          gameMode: 'CLASSIC',
          myTeamSide: simScout.myTeamSide,
          gameTimeSec: 0,
          championName: p.championName || 'Yasuo',
          enemyLaner: p.enemyLaner || 'Jax',
          hudConfig: readLolHudConfig(),
          loadingScout: simScout,
          csBenchmark: null,
          tabGold: null,
          skillPlan: null,
          wardAdvisor: { active: false, urgent: false },
          mayhem: null
        });
      }

      const simGoldDiff = Number(p.goldDiff || 0);
      const simAbilities = {
        Q: { abilityLevel: Number(p.spent?.Q || 0) },
        W: { abilityLevel: Number(p.spent?.W || 0) },
        E: { abilityLevel: Number(p.spent?.E || 0) },
        R: { abilityLevel: Number(p.spent?.R || 0) }
      };
      const isSimMayhem = Boolean(p.mayhemSimActive);
      const simWard = isSimMayhem
        ? { active: false, urgent: false }
        : computeJungleWardAdvisor({
            gameTimeSec: Number(p.gameTimeSec || 0),
            myWardScore: Number(p.wardScore || 0),
            enemyJunglerName: p.enemyJunglerName || 'LeeSin',
            junglerRecentlySeenAtSec: null,
            wardScoreAtWindowStart: 0
          });
      const simMayhem = isSimMayhem
        ? await buildSimulatedMayhemOffer(p.championName || 'Yasuo', catalog)
        : null;

      const simRuneInputs = [
        { championName: 'Ornn', position: 'TOP' },
        { championName: 'Diana', position: 'JUNGLE' },
        { championName: p.championName || 'Yasuo', position: 'MID' },
        { championName: 'Jinx', position: 'ADC' },
        { championName: 'Nautilus', position: 'SUPPORT' },
        { championName: p.enemyLaner || 'Aatrox', position: 'TOP' },
        { championName: 'Evelynn', position: 'JUNGLE' },
        { championName: 'Syndra', position: 'MID' },
        { championName: 'Lulu', position: 'SUPPORT' }
      ];
      const [champUltCds, runeMetaMap] = await Promise.all([
        getChampionUltCdsCatalog(),
        warmChampionRunesMeta(simRuneInputs, 900).catch(() => getCachedChampionRunesMetaMap())
      ]);
      const simLive = buildSimulatedInGamePreviewData({
        championName: p.championName || 'Yasuo',
        enemyLaner: p.enemyLaner || 'Aatrox',
        gameTimeSec: Math.max(660, Number(p.gameTimeSec || 960)),
        itemCatalog: catalog.items,
        champUltCds,
        cooldownState: overlayStateTracker.cooldownState,
        runeMetaMap,
        draftBuildContext: getDraftBuildContext(p.championName || 'Yasuo', url.searchParams.get('buildMode') || p.buildMode || null)
      });

      return sendJson(res, 200, {
        inGame: false,
        isLoadingScreen: false,
        isPreview: Boolean(p.active),
        previewLoadingSim: false,
        previewTabHeld: Boolean(p.tabHeld),
        gameMode: isSimMayhem ? 'KIWI' : 'CLASSIC',
        gameTimeSec: Number(p.gameTimeSec || 0),
        championName: p.championName || 'Yasuo',
        enemyLaner: p.enemyLaner || 'Jax',
        hudConfig: readLolHudConfig(),
        loadingScout: null,
        csBenchmark: isSimMayhem
          ? null
          : computeDiamondCsBenchmark({
              championName: p.championName || 'Yasuo',
              position: p.position || 'MID',
              enemyLaner: p.enemyLaner || 'Jax',
              gameTimeSec: Number(p.gameTimeSec || 0),
              cs: Number(p.cs || 0),
              targetLeague: previewLeague,
              enemyCs: Math.max(0, Number(p.cs || 0) - 4)
            }),
        tabGold: {
          hasEnemy: true,
          myChampion: p.championName || 'Yasuo',
          enemyChampion: p.enemyLaner || 'Jax',
          myGold: 1650 + Math.max(0, simGoldDiff),
          enemyGold: 1650 + Math.max(0, -simGoldDiff),
          goldDiff: simGoldDiff,
          absDiff: Math.abs(simGoldDiff),
          direction: simGoldDiff >= 0 ? 'me' : 'enemy',
          itemGoldDiff: simGoldDiff,
          myTeamGold: 8250 + Math.max(0, simGoldDiff * 2),
          enemyTeamGold: 8250 + Math.max(0, -simGoldDiff * 2),
          teamGoldDiff: simGoldDiff * 2,
          teamAbsDiff: Math.abs(simGoldDiff * 2),
          teamDirection: simGoldDiff >= 0 ? 'me' : 'enemy',
          rows: [
            { role: 'TOP', isMeRow: false, allyChamp: 'Ornn', enemyChamp: 'Gnar', allyGold: 1500, enemyGold: 1850, diff: -350, absDiff: 350, direction: 'enemy', hasBoth: true },
            { role: 'JGL', isMeRow: false, allyChamp: 'Viego', enemyChamp: 'LeeSin', allyGold: 1700, enemyGold: 1500, diff: 200, absDiff: 200, direction: 'me', hasBoth: true },
            { role: 'MID', isMeRow: true, allyChamp: p.championName || 'Yasuo', enemyChamp: p.enemyLaner || 'Jax', allyGold: 1650 + Math.max(0, simGoldDiff), enemyGold: 1650 + Math.max(0, -simGoldDiff), diff: simGoldDiff, absDiff: Math.abs(simGoldDiff), direction: simGoldDiff >= 0 ? 'me' : 'enemy', hasBoth: true },
            { role: 'ADC', isMeRow: false, allyChamp: 'Jinx', enemyChamp: 'Kaisa', allyGold: 1900, enemyGold: 1600, diff: 300, absDiff: 300, direction: 'me', hasBoth: true },
            { role: 'SUP', isMeRow: false, allyChamp: 'Thresh', enemyChamp: 'Nami', allyGold: 1100, enemyGold: 1200, diff: -100, absDiff: 100, direction: 'enemy', hasBoth: true }
          ],
          myScoreLine: `2/0/1 · ${p.cs || 0} CS`,
          enemyScoreLine: `0/2/0 · ${Math.max(0, (p.cs || 0) - 6)} CS`
        },
        skillPlan: isSimMayhem
          ? null
          : computeSkillLevelUpPlan({
              championName: p.championName || 'Yasuo',
              enemyLaner: p.enemyLaner || 'Jax',
              enemies: [{ championName: p.enemyLaner || 'Jax' }],
              abilities: simAbilities,
              level: Number(p.level || 3)
            }),
        wardAdvisor: simWard,
        mayhem: simMayhem,
        adaptiveBuild: isSimMayhem ? null : simLive.adaptiveBuild,
        cooldownBoard: simLive.cooldownBoard,
        recorder: getRecorderSummaryForOverlay()
      });
    }

    // API: 10-Player Lobby OP.GG Scouting (live or simulated)
    if (req.method === 'GET' && pathname === '/api/live/lobby-scout') {
      const catalog = await getDDragonCatalog();
      if (url.searchParams.get('sim') === '1') {
        const champ = url.searchParams.get('champion') || 'Yasuo';
        const side = url.searchParams.get('side') || 'blue';
        const scout = await buildSimulatedLoadingScout(champ, catalog, side);
        return sendJson(res, 200, { scout });
      }
      const ctx = await getOverlayLiveContext(catalog);
      if (ctx.isLoadingScreen || ctx.isMatchStarted) {
        const scout = triggerOrGetLobbyScout({
          allies: ctx.allies,
          enemies: ctx.enemies,
          myTeamSide: ctx.myTeamSide || 'BLUE',
          region: ctx.region || 'euw',
          gameMode: ctx.gameMode || 'CLASSIC',
          queueId: ctx.queueId || 0,
          ddragonCatalog: catalog
        });
        return sendJson(res, 200, { scout });
      }
      return sendJson(res, 200, { scout: getLatestLobbyScout() });
    }

    // API: ARAM Mayhem Summary & Per-Champion Tier List + Top 3 Builds
    if (req.method === 'GET' && pathname === '/api/mayhem/summary') {
      const catalog = await getDDragonCatalog();
      const summary = await getMayhemRankingSummary(catalog);
      return sendJson(res, 200, summary);
    }

    if (req.method === 'GET' && pathname === '/api/mayhem/champion') {
      const champion = url.searchParams.get('champion') || 'Yasuo';
      const catalog = await getDDragonCatalog();
      const guide = await getMayhemChampionGuide(champion, catalog);
      return sendJson(res, 200, guide);
    }

    if (req.method === 'POST' && pathname === '/api/mayhem/ocr') {
      const body = await readJsonBody(req);
      if (body?.clear) {
        overlayStateTracker.mayhemOcr = { phrases: [], phrasesKey: '', updatedAt: Date.now(), emptyStreak: 0 };
        overlayStateTracker.mayhemMatchCache = { key: '', cards: [] };
        return sendJson(res, 200, { ok: true, count: 0 });
      }
      const phrases = Array.isArray(body?.phrases) ? body.phrases : [];
      if (phrases.length > 0) {
        const phrasesKey = phrases.map(p => `${p?.text || ''}@${Math.round(Number(p?.fx ?? 0.5) * 100)}`).join('|');
        overlayStateTracker.mayhemOcr = {
          phrases,
          phrasesKey,
          updatedAt: Date.now(),
          emptyStreak: 0
        };
      } else {
        const cur = overlayStateTracker.mayhemOcr;
        const streak = Number(cur.emptyStreak || 0) + 1;
        if (streak >= 2 || (Date.now() - Number(cur.updatedAt || 0)) > 1600) {
          overlayStateTracker.mayhemOcr = { phrases: [], phrasesKey: '', updatedAt: Date.now(), emptyStreak: streak };
          overlayStateTracker.mayhemMatchCache = { key: '', cards: [] };
        } else {
          cur.emptyStreak = streak;
        }
      }
      return sendJson(res, 200, { ok: true, count: overlayStateTracker.mayhemOcr.phrases.length });
    }

    if (req.method === 'POST' && pathname === '/api/overlays/preview') {
      const body = await readJsonBody(req);
      overlayStateTracker.preview = {
        ...overlayStateTracker.preview,
        ...body,
        spent: body.spent ? { ...overlayStateTracker.preview.spent, ...body.spent } : overlayStateTracker.preview.spent
      };
      if (body.enemyLaner) overlayStateTracker.lastEnemyLaner = body.enemyLaner;
      return sendJson(res, 200, overlayStateTracker.preview);
    }

    // API: Interactive Ally Ult & Enemy TAB Summoner/Ult Cooldown Tracker Control
    if (req.method === 'POST' && pathname === '/api/overlays/cooldown') {
      const body = await readJsonBody(req);
      const cs = overlayStateTracker.cooldownState;
      const action = String(body?.action || 'trigger');
      const timerKey = String(body?.timerKey || '');
      const durationSec = Math.max(4, Number(body?.durationSec || 60));
      const now = Date.now();

      if (action === 'clearAll') {
        cs.activeTimers = {};
      } else if (action === 'toggleRune') {
        const pk = String(body?.playerKey || '');
        const rk = String(body?.runeKey || '');
        if (pk && rk) {
          const cur = cs.runePrefs[pk] || {};
          const nextVal = typeof body?.value === 'boolean' ? body.value : !cur[rk];
          cs.runePrefs[pk] = { ...cur, [rk]: nextVal };
        }
      } else if (timerKey) {
        const existing = cs.activeTimers[timerKey];
        const isRunning = Boolean(existing && existing.expiresAtMs > now);
        if (action === 'reset') {
          delete cs.activeTimers[timerKey];
        } else if (action === 'trim15') {
          if (isRunning) {
            existing.expiresAtMs -= 15_000;
            if (existing.expiresAtMs <= now) delete cs.activeTimers[timerKey];
          }
        } else {
          // trigger: start if ready, reset if already ticking
          if (isRunning) {
            delete cs.activeTimers[timerKey];
          } else {
            cs.activeTimers[timerKey] = {
              startedAtMs: now,
              durationSec,
              expiresAtMs: now + durationSec * 1000
            };
          }
        }
      }
      return sendJson(res, 200, { ok: true, cooldownState: cs });
    }

    // API: Real-Time Draft Iteration & 0-10 Scoring Evaluator
    if (req.method === 'POST' && pathname === '/api/live/evaluate') {
      const body = await readJsonBody(req);
      const [catalog, roleRates] = await Promise.all([
        getDDragonCatalog(),
        getChampionRoleRates()
      ]);
      let summonerBundle = body.summonerContext || null;
      if (!summonerBundle) {
        try {
          const { gameName, tagLine } = parseRiotId(body.riotId || 'MAVA#NKP');
          summonerBundle = await Promise.race([
            getSummonerBundle(gameName, tagLine, body.region || 'euw', false),
            new Promise(r => setTimeout(() => r(null), 1100))
          ]);
        } catch { /* ignore */ }
      }
      const poolCfg = body.championPool ? sanitizeChampionPool(body.championPool) : getChampionPoolConfig();
      const targetPos = body.position || 'MID';
      const evalTargets = [
        body.preferredChampKey,
        body.myPick?.ddKey || body.myPick?.name,
        ...(poolCfg.mains || []).filter(m => !m.roles?.length || m.roles.includes(targetPos)).slice(0, 3).map(m => m.ddKey)
      ].filter(Boolean);
      const rawEnemies = Array.isArray(body.enemies) ? body.enemies.filter(e => e && (e.name || e.ddKey)) : [];
      let predictedEnemyLanerKey = '';
      if (rawEnemies.length) {
        const directEnemy = rawEnemies.find(e => normalizeRoleCode(e.role) === targetPos);
        if (directEnemy) {
          predictedEnemyLanerKey = directEnemy.ddKey || directEnemy.name || '';
        } else if (body.autoPredictRoles !== false) {
          const solved = predictTeamRoles(rawEnemies, roleRates);
          const solvedMirror = solved.find(e => normalizeRoleCode(e.role) === targetPos);
          if (solvedMirror) predictedEnemyLanerKey = solvedMirror.ddKey || solvedMirror.name || '';
        }
      }
      await Promise.all([
        ensureLolalyticsForChampions(evalTargets, targetPos, 2000),
        predictedEnemyLanerKey ? ensureLolalyticsMatchups(evalTargets, predictedEnemyLanerKey, targetPos, 2200) : Promise.resolve([])
      ]).catch(() => {});
      const evaluation = evaluateLiveDraft({
        position: targetPos,
        isBlindPick: Boolean(body.isBlindPick),
        allies: body.allies || [],
        enemies: body.enemies || [],
        bans: body.bans || [],
        myPick: body.myPick || null,
        preferredChampKey: body.preferredChampKey || null,
        championPool: poolCfg,
        summonerBundle,
        allChampions: catalog.champList,
        itemCatalog: catalog.items,
        runeById: catalog.runeById,
        ddragonVersion: catalog.version,
        roleRates,
        autoPredictRoles: body.autoPredictRoles !== false,
        draftCompleted: typeof body.draftCompleted === 'boolean' ? body.draftCompleted : null,
        timerPhase: body.timerPhase || '',
        inGame: body.inGame || null
      });
      cacheDraftEvaluationBuilds(evaluation);
      return sendJson(res, 200, evaluation);
    }

    // API: Select Active Draft Build Mode (1. Comp | 2. Lane | 3. Snowball 1v9) for Live Adaptive Engine
    if (req.method === 'POST' && pathname === '/api/live/select-build') {
      const body = await readJsonBody(req);
      setSelectedDraftBuild({
        championName: body?.champDdKey || body?.championName || '',
        buildMode: body?.buildMode || 'comp',
        buildLabel: body?.buildLabel || '',
        itemIds: Array.isArray(body?.itemIds) ? body.itemIds : []
      });
      if (body?.buildMode) {
        overlayStateTracker.preview.buildMode = body.buildMode;
      }
      return sendJson(res, 200, {
        ok: true,
        activeMode: overlayStateTracker.activeDraftBuildMode
      });
    }

    // API: 1-Click Import Mathematical Build into League of Legends Client
    if (req.method === 'POST' && pathname === '/api/live/import-build') {
      const body = await readJsonBody(req);
      if (!body?.itemSet || !body?.champDdKey) {
        return sendJson(res, 400, { error: 'Faltan itemSet o champDdKey' });
      }
      if (body?.buildMode || Array.isArray(body?.itemIds) || body?.itemSet) {
        const coreBlock = (body.itemSet?.blocks || []).find(b => /build\s*core/i.test(String(b?.type || '')));
        const inferredIds = Array.isArray(body.itemIds) && body.itemIds.length
          ? body.itemIds
          : (coreBlock?.items || []).map(i => String(i?.id || '')).filter(Boolean);
        if (inferredIds.length || body.buildMode) {
          setSelectedDraftBuild({
            championName: body.champDdKey,
            buildMode: body.buildMode || overlayStateTracker.activeDraftBuildMode || 'comp',
            buildLabel: body.buildLabel || body.itemSet?.title || '',
            itemIds: inferredIds
          });
        }
      }
      const out = await importBuildToLolClient({
        itemSet: body.itemSet,
        champDdKey: body.champDdKey
      });
      return sendJson(res, 200, out);
    }

    // API: 1-Click Import Runes into League of Legends Client (LCU)
    if (req.method === 'POST' && pathname === '/api/live/import-runes') {
      const body = await readJsonBody(req);
      if (!body?.runes) return sendJson(res, 400, { error: 'Faltan datos de runas' });
      const out = await importRunesToLolClient(body.runes);
      return sendJson(res, 200, out);
    }

    // API: 1-Click Apply Summoner Spells in Active Champ Select (LCU)
    if (req.method === 'POST' && pathname === '/api/live/apply-spells') {
      const body = await readJsonBody(req);
      const out = await applySummonerSpellsInChampSelect(body.spell1Id, body.spell2Id);
      return sendJson(res, 200, out);
    }

    // API: 1-Click Hover / Pick+Lock / Ban in Active Champ Select (LCU)
    if (req.method === 'POST' && pathname === '/api/live/champ-select-action') {
      const body = await readJsonBody(req);
      const out = await performChampSelectActionInLolClient({
        actionType: body?.actionType || 'pick',
        championId: Number(body?.championId || 0),
        lockIn: Boolean(body?.lockIn)
      });
      return sendJson(res, 200, out);
    }

    // API: TEMPEST // Yasuo Macro Studio Process Control & Status Bridge
    if (req.method === 'GET' && pathname === '/api/macro-studio/status') {
      return sendJson(res, 200, await getMacroStudioStatus());
    }
    if (req.method === 'POST' && pathname === '/api/macro-studio/start') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, await startMacroStudio({ startPaused: Boolean(body?.startPaused) }));
    }
    if (req.method === 'POST' && pathname === '/api/macro-studio/stop') {
      return sendJson(res, 200, await stopMacroStudio({ onlyManaged: false }));
    }
    if (req.method === 'POST' && pathname === '/api/macro-studio/restart') {
      const body = await readJsonBody(req);
      await stopMacroStudio({ onlyManaged: false });
      return sendJson(res, 200, await startMacroStudio({ startPaused: Boolean(body?.startPaused) }));
    }
    if (req.method === 'POST' && pathname === '/api/macro-studio/toggle') {
      return sendJson(res, 200, await controlMacroStudio('toggle'));
    }
    if (req.method === 'POST' && pathname === '/api/macro-studio/panic') {
      return sendJson(res, 200, await controlMacroStudio('panic'));
    }
    if (req.method === 'POST' && pathname === '/api/macro-studio/launch-admin') {
      return sendJson(res, 200, await launchAdminMacroStudio());
    }

    // API: Ascent.gg-style Recorder, Auto-FFmpeg Installer, Highlight Clipper & HTTP Range Streaming
    if (req.method === 'GET' && pathname === '/api/recorder/status') {
      return sendJson(res, 200, getRecorderStatusPayload());
    }
    if (req.method === 'POST' && pathname === '/api/recorder/install-ffmpeg') {
      ensureFfmpegInstalled().catch(() => {});
      return sendJson(res, 200, getRecorderStatusPayload());
    }
    if (req.method === 'POST' && pathname === '/api/recorder/config') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, saveRecorderConfig(body || {}));
    }
    if (req.method === 'GET' && pathname === '/api/recorder/recordings') {
      return sendJson(res, 200, { items: listRecordings() });
    }
    if (req.method === 'POST' && pathname === '/api/recorder/manual-clip') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, triggerManualClip(body?.source || ''));
    }
    if (req.method === 'POST' && pathname === '/api/recorder/clip-from-match') {
      const body = await readJsonBody(req);
      const out = await createClipFromRecording(String(body?.recordingId || ''), {
        startSec: Number(body?.startSec || 0),
        endSec: Number(body?.endSec || 25),
        title: String(body?.title || '')
      });
      return sendJson(res, out.ok ? 200 : 400, out);
    }
    if (req.method === 'POST' && pathname === '/api/recorder/start-test') {
      if (typeof recorderDesktopHooks.startTestFn !== 'function') {
        return sendJson(res, 400, { ok: false, error: 'Disponible ejecutando la app Desktop (Electron)' });
      }
      return sendJson(res, 200, await recorderDesktopHooks.startTestFn());
    }
    if (req.method === 'POST' && pathname === '/api/recorder/stop-now') {
      if (typeof recorderDesktopHooks.stopManualFn !== 'function') {
        return sendJson(res, 400, { ok: false, error: 'Sin sesión activa' });
      }
      return sendJson(res, 200, await recorderDesktopHooks.stopManualFn());
    }
    if (req.method === 'POST' && pathname === '/api/recorder/open-folder') {
      const dir = getClipsStorageDir();
      if (typeof recorderDesktopHooks.openFolderFn === 'function') {
        await recorderDesktopHooks.openFolderFn(dir);
      }
      return sendJson(res, 200, { ok: true, dir });
    }
    const starMatch = pathname.match(/^\/api\/recorder\/recordings\/([^/]+)\/star$/);
    if (req.method === 'POST' && starMatch) {
      return sendJson(res, 200, toggleStarRecording(decodeURIComponent(starMatch[1])));
    }
    const delMatch = pathname.match(/^\/api\/recorder\/recordings\/([^/]+)$/);
    if (req.method === 'DELETE' && delMatch) {
      return sendJson(res, 200, await deleteRecording(decodeURIComponent(delMatch[1])));
    }
    const vidMatch = pathname.match(/^\/api\/recorder\/video\/([^/]+)$/);
    if (req.method === 'GET' && vidMatch) {
      const item = getRecordingById(decodeURIComponent(vidMatch[1]));
      if (!item?.videoPath || !fs.existsSync(item.videoPath)) {
        res.writeHead(404);
        return res.end('Video not found');
      }
      const stat = fs.statSync(item.videoPath);
      const total = stat.size;
      const range = req.headers.range;
      if (range) {
        const m = String(range).match(/bytes=(\d*)-(\d*)/);
        const start = m && m[1] ? Number(m[1]) : 0;
        const end = m && m[2] ? Math.min(total - 1, Number(m[2])) : Math.min(total - 1, start + 2 * 1024 * 1024);
        if (start >= total || start > end) {
          res.writeHead(416, { 'Content-Range': `bytes */${total}` });
          return res.end();
        }
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': (end - start) + 1,
          'Content-Type': 'video/mp4',
          'Cache-Control': 'no-store'
        });
        return fs.createReadStream(item.videoPath, { start, end }).pipe(res);
      }
      res.writeHead(200, {
        'Content-Length': total,
        'Accept-Ranges': 'bytes',
        'Content-Type': 'video/mp4',
        'Cache-Control': 'no-store'
      });
      return fs.createReadStream(item.videoPath).pipe(res);
    }
    const thMatch = pathname.match(/^\/api\/recorder\/thumb\/([^/]+)$/);
    if (req.method === 'GET' && thMatch) {
      const item = getRecordingById(decodeURIComponent(thMatch[1]));
      if (!item?.thumbPath || !fs.existsSync(item.thumbPath)) {
        res.writeHead(404);
        return res.end('Thumb not found');
      }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' });
      return fs.createReadStream(item.thumbPath).pipe(res);
    }

    // API: In-App YouTube / YouTube Music Search, Playlists & Auto-Radio
    if (req.method === 'GET' && pathname === '/api/music/search') {
      const q = url.searchParams.get('q') || '';
      return sendJson(res, 200, await searchYtMusic(q));
    }
    if (req.method === 'GET' && pathname === '/api/music/playlist') {
      const u = url.searchParams.get('url') || '';
      const out = await getYtPlaylistTracks(u);
      return sendJson(res, out.ok ? 200 : 400, out);
    }
    if (req.method === 'GET' && pathname === '/api/music/radio') {
      const vid = url.searchParams.get('videoId') || '';
      return sendJson(res, 200, await getYtRadioUpNext(vid));
    }

    // Static files from public/
    const safePath = pathname === '/' ? '/index.html' : pathname;
    const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store'
      });
      return fs.createReadStream(filePath).pipe(res);
    }

    // SPA fallback
    const indexHtml = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(indexHtml)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(indexHtml).pipe(res);
    }
    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    console.error('Server error:', err);
    sendJson(res, 500, { error: err.message || 'Error interno del servidor' });
  }
});

export function startCoachServer(preferredPort = PORT) {
  loadLolalyticsCache();
  return new Promise(resolve => {
    const onError = err => {
      if (err && err.code === 'EADDRINUSE') {
        console.log(`MAVA#NKP Coach reusing active local server on http://127.0.0.1:${preferredPort}`);
        resolve({ port: preferredPort, reused: true, server: null });
      } else {
        console.error('Server listen error:', err);
        resolve({ port: preferredPort, error: err });
      }
    };
    server.once('error', onError);
    server.listen(preferredPort, () => {
      server.removeListener('error', onError);
      console.log(`MAVA#NKP High-Elo LoL Coach running at http://localhost:${preferredPort}`);
      warmMayhemCatalog().catch(() => {});
      setTimeout(() => {
        const cfg = getRecorderConfig();
        if (cfg.enabled && cfg.mode !== 'off') {
          ensureFfmpegInstalled().catch(() => {});
        } else {
          probeHardwareCapabilities(false).catch(() => {});
        }
      }, 3000);
      resolve({ port: preferredPort, reused: false, server });
    });
  });
}

export { stopMacroStudio, killManagedMacroStudioSync };

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  startCoachServer(PORT);
  const cleanupOnSignal = () => {
    killManagedMacroStudioSync();
    process.exit(0);
  };
  process.once('SIGINT', cleanupOnSignal);
  process.once('SIGTERM', cleanupOnSignal);
  process.once('exit', () => killManagedMacroStudioSync());
}
