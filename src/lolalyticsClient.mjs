// Lolalytics Live & Cached Client (1Trick Highest Winrate, Most Common, and Specific Matchup /vs/)
// Extracts from https://lolalytics.com/lol/<champ>/build/?tier=1trick (with diamond_plus fallback when sample is too small):
//   - summary.win  -> Highest Winrate build & runes (Tab 1)
//   - summary.pick -> Most Common build & runes (Tab 2)
//   - /vs/<enemy>/build/?tier=1trick -> Specific Matchup build & runes (Tab 3)

import fs from 'node:fs';
import path from 'node:path';
import { orderSpellIdsFlashOnF } from './opggClient.mjs';
import { getCacheDir } from './appPaths.mjs';

const CACHE_DIR = getCacheDir();
const SNAPSHOT_FILE = path.join(CACHE_DIR, 'lolalytics-builds.json');
const MATCHUP_SNAPSHOT_FILE = path.join(CACHE_DIR, 'lolalytics-matchups.json');
const CACHE_TTL_MS = 12 * 3600 * 1000; // 12h fresh TTL (falls back to stale cache safely)
const NEGATIVE_MATCHUP_TTL_MS = 20 * 60 * 1000; // avoid hammering 0-game matchups on LCU poll
const MIN_MATCHUP_1TRICK_GAMES = 10;

const LANE_MAP = {
  TOP: 'top',
  JGL: 'jungle',
  JG: 'jungle',
  JUNGLE: 'jungle',
  MID: 'middle',
  MIDDLE: 'middle',
  ADC: 'bottom',
  BOT: 'bottom',
  BOTTOM: 'bottom',
  SUP: 'support',
  SUPPORT: 'support'
};

const REV_LANE_MAP = {
  top: 'TOP',
  jungle: 'JGL',
  middle: 'MID',
  bottom: 'ADC',
  support: 'SUP'
};

// Map Season 16 Feats T3/Alt Boot IDs -> canonical purchasable T2 Boots IDs for display & item sets
const BOOT_NORMALIZE_MAP = {
  3172: 3006, // Gunmetal Greaves -> Berserker's Greaves
  3175: 3020, // Spellslinger's Shoes -> Sorcerer's Shoes
  3174: 3047, // Armored Advance -> Plated Steelcaps
  3173: 3111, // Chainlaced Crushers -> Mercury's Treads
  3171: 3158, // Crimson Lucidity -> Ionian Boots of Lucidity
  3170: 3009  // Swiftmarch -> Boots of Swiftness
};

const BOOT_ITEM_IDS = new Set([3006, 3008, 3168, 3020, 3158, 3047, 3111, 3009, 3010, 3013]);
const SENTINEL_IGNORE_IDS = new Set([9999]);
const STARTER_OR_CONSUMABLE_IDS = new Set([2003, 2031, 2055, 3340, 3363, 3364, 1054, 1055, 1056, 1082, 1086, 1101, 1102, 1103, 3865]);

const KEYSTONE_IDS = new Set([
  8005, 8008, 8010, 8021,
  8112, 8124, 8128, 9923,
  8214, 8229, 8230, 8992,
  8437, 8439, 8465,
  8351, 8360, 8369
]);

const memStore = {
  loaded: false,
  matchupsLoaded: false,
  entries: new Map(), // key: `${slug}:${lane}` -> { slug, lane, updatedAt, oneTrick, highElo }
  matchups: new Map() // key: `${slug}:${enemySlug}:${lane}` -> { slug, enemySlug, lane, updatedAt, tierUsed, data, oneTrickN, highEloN }
};

const inflightFetches = new Map();
const inflightMatchups = new Map();
let persistTimer = null;
let persistMatchupTimer = null;

export function toLolalyticsSlug(ddKeyOrName) {
  const raw = String(ddKeyOrName || '').trim();
  if (!raw) return 'yasuo';
  if (/^monkeyking$/i.test(raw) || /^wukong$/i.test(raw)) return 'wukong';
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function toLolalyticsLane(pos = 'MID') {
  return LANE_MAP[String(pos || 'MID').trim().toUpperCase()] || 'middle';
}

export function loadLolalyticsCache() {
  if (memStore.loaded) return memStore.entries.size;
  memStore.loaded = true;
  try {
    if (!fs.existsSync(SNAPSHOT_FILE)) return 0;
    const raw = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf8'));
    if (raw && typeof raw === 'object' && raw.entries && typeof raw.entries === 'object') {
      for (const [k, v] of Object.entries(raw.entries)) {
        if (v && (v.oneTrick || v.highElo)) memStore.entries.set(k, v);
      }
    }
  } catch (err) {
    console.warn('[lolalytics] Cache read warning:', err.message);
  }
  return memStore.entries.size;
}

export function persistLolalyticsCacheNow() {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    const obj = {
      version: 2,
      savedAt: Date.now(),
      count: memStore.entries.size,
      entries: Object.fromEntries(memStore.entries.entries())
    };
    const tmp = `${SNAPSHOT_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
    fs.renameSync(tmp, SNAPSHOT_FILE);
  } catch (err) {
    console.warn('[lolalytics] Cache write warning:', err.message);
  }
}

export function loadLolalyticsMatchupCache() {
  if (memStore.matchupsLoaded) return memStore.matchups.size;
  memStore.matchupsLoaded = true;
  try {
    if (!fs.existsSync(MATCHUP_SNAPSHOT_FILE)) return 0;
    const raw = JSON.parse(fs.readFileSync(MATCHUP_SNAPSHOT_FILE, 'utf8'));
    if (raw && typeof raw === 'object' && raw.entries && typeof raw.entries === 'object') {
      for (const [k, v] of Object.entries(raw.entries)) {
        if (v && typeof v === 'object') memStore.matchups.set(k, v);
      }
    }
  } catch (err) {
    console.warn('[lolalytics] Matchup cache read warning:', err.message);
  }
  return memStore.matchups.size;
}

export function persistLolalyticsMatchupsNow() {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    const obj = {
      version: 1,
      savedAt: Date.now(),
      count: memStore.matchups.size,
      entries: Object.fromEntries(memStore.matchups.entries())
    };
    const tmp = `${MATCHUP_SNAPSHOT_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
    fs.renameSync(tmp, MATCHUP_SNAPSHOT_FILE);
  } catch (err) {
    console.warn('[lolalytics] Matchup cache write warning:', err.message);
  }
}

function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistLolalyticsCacheNow();
  }, 600);
}

function scheduleMatchupPersist() {
  if (persistMatchupTimer) return;
  persistMatchupTimer = setTimeout(() => {
    persistMatchupTimer = null;
    persistLolalyticsMatchupsNow();
  }, 600);
}

function normalizeItemId(id) {
  const n = Number(id || 0);
  return BOOT_NORMALIZE_MAP[n] || n;
}

function parseCompoundIds(keyStr) {
  return String(keyStr || '')
    .split('_')
    .map(x => normalizeItemId(Number(x)))
    .filter(n => n > 0 && !Number.isNaN(n));
}

const MPEN_UNIQUE_GROUP = new Set([3135, 3137]);
const AD_PEN_UNIQUE_GROUP = new Set([3036, 3033, 6694]);

function conflictsUniqueGroup(existingIds, candidateId) {
  if (MPEN_UNIQUE_GROUP.has(candidateId) && existingIds.some(id => MPEN_UNIQUE_GROUP.has(id))) return true;
  if (AD_PEN_UNIQUE_GROUP.has(candidateId) && existingIds.some(id => AD_PEN_UNIQUE_GROUP.has(id))) return true;
  return false;
}

function sortSummaryCandidates(arr = [], preferHighestWr = false) {
  return [...(arr || [])].sort((a, b) => (
    preferHighestWr
      ? (Number(b?.wr || 0) - Number(a?.wr || 0)) || (Number(b?.n || 0) - Number(a?.n || 0))
      : (Number(b?.n || 0) - Number(a?.n || 0)) || (Number(b?.wr || 0) - Number(a?.wr || 0))
  ));
}

function pickBestRawSlotItem(rawArr = [], minN = 10, preferHighestWr = false) {
  const mapped = (rawArr || []).map(a => ({ id: a[0], wr: Number(a[1] || 0), pr: Number(a[2] || 0), n: Number(a[3] || 0) }));
  if (!preferHighestWr) return mapped.sort((a, b) => b.n - a.n);
  const meaningful = mapped.filter(m => m.n >= minN);
  const pool = meaningful.length ? meaningful : mapped;
  return pool.sort((a, b) => (b.wr - a.wr) || (b.n - a.n));
}

function assembleSixItemsFromSummary(summaryItems = {}, rawStore = {}, { preferHighestWr = false } = {}) {
  const coreRaw = Array.isArray(summaryItems?.core?.set) ? summaryItems.core.set.map(normalizeItemId) : [];
  const topBootsArr = Array.isArray(rawStore?.boots) ? rawStore.boots : [];
  const cid = Number(rawStore?.header?.cid || 0);
  const nGames = Number(rawStore?.header?.n || rawStore?.n || 0);
  const minSample = Math.max(3, Math.min(20, Math.floor(nGames * 0.005)));
  const skipBoots = coreRaw.includes(9999) || Number(topBootsArr[0]?.[0] || 0) === 9999 || cid === 350;
  const bootCandidates = pickBestRawSlotItem(topBootsArr, minSample, preferHighestWr)
    .filter(b => b.id > 0 && !SENTINEL_IGNORE_IDS.has(normalizeItemId(b.id)));
  const defaultBootId = skipBoots ? 0 : (bootCandidates[0]?.id ? normalizeItemId(bootCandidates[0].id) : 3020);

  // Separate boots from core items and put primary item first, boot second, item 2 third
  const coreBoots = [];
  const coreNonBoots = [];
  for (const id of coreRaw) {
    if (!id || SENTINEL_IGNORE_IDS.has(id) || STARTER_OR_CONSUMABLE_IDS.has(id)) continue;
    if (BOOT_ITEM_IDS.has(id)) {
      if (!coreBoots.includes(id)) coreBoots.push(id);
    } else if (!coreNonBoots.includes(id) && !conflictsUniqueGroup(coreNonBoots, id)) {
      coreNonBoots.push(id);
    }
  }

  // Fallback to item1 / item2 / item3 if core missed non-boots
  const topItem1 = pickBestRawSlotItem(rawStore?.item1, minSample, preferHighestWr)[0]?.id ? normalizeItemId(pickBestRawSlotItem(rawStore?.item1, minSample, preferHighestWr)[0].id) : 0;
  const topItem2 = pickBestRawSlotItem(rawStore?.item2, minSample, preferHighestWr)[0]?.id ? normalizeItemId(pickBestRawSlotItem(rawStore?.item2, minSample, preferHighestWr)[0].id) : 0;
  const topItem3 = pickBestRawSlotItem(rawStore?.item3, minSample, preferHighestWr)[0]?.id ? normalizeItemId(pickBestRawSlotItem(rawStore?.item3, minSample, preferHighestWr)[0].id) : 0;
  if (coreNonBoots.length === 0 && topItem1 && !SENTINEL_IGNORE_IDS.has(topItem1)) coreNonBoots.push(topItem1);
  if (coreNonBoots.length === 1 && topItem2 && !SENTINEL_IGNORE_IDS.has(topItem2) && topItem2 !== coreNonBoots[0] && !conflictsUniqueGroup(coreNonBoots, topItem2)) coreNonBoots.push(topItem2);

  const chosenBoot = skipBoots ? 0 : (coreBoots[0] || defaultBootId);
  const result = [];
  if (coreNonBoots[0]) result.push(coreNonBoots[0]);
  if (chosenBoot) result.push(chosenBoot);
  for (const extraCore of coreNonBoots.slice(1)) {
    if (extraCore && !result.includes(extraCore) && !conflictsUniqueGroup(result, extraCore)) result.push(extraCore);
  }
  if (result.length < 3 && topItem3 && !SENTINEL_IGNORE_IDS.has(topItem3) && !result.includes(topItem3) && !conflictsUniqueGroup(result, topItem3)) result.push(topItem3);

  // Fill slots 4, 5, 6 strictly from summary block (by n for Most Common, by wr for Highest Winrate), falling back to raw slot arrays
  const slotPairs = [
    [summaryItems?.item4 || [], rawStore?.item4 || []],
    [summaryItems?.item5 || [], rawStore?.item5 || []],
    [summaryItems?.item6 || [], rawStore?.item6 || []]
  ];
  const isValidCandidate = c => {
    const id = normalizeItemId(c?.id);
    return id > 0 && !SENTINEL_IGNORE_IDS.has(id) && !BOOT_ITEM_IDS.has(id) && !STARTER_OR_CONSUMABLE_IDS.has(id) && !result.includes(id) && !conflictsUniqueGroup(result, id);
  };
  for (const [sumPool, rawPool] of slotPairs) {
    if (result.length >= 6) break;
    const sumSorted = sortSummaryCandidates(sumPool, preferHighestWr);
    const chosen = sumSorted.find(isValidCandidate) || pickBestRawSlotItem(rawPool, minSample, preferHighestWr).find(isValidCandidate);
    if (chosen) result.push(normalizeItemId(chosen.id));
  }

  // Fallback fill from winningItem / popularItem if late-game slot missing
  const lateFallbacks = preferHighestWr
    ? [...(rawStore?.winningItem || []), ...(rawStore?.popularItem || [])]
    : [...(rawStore?.popularItem || [])];
  for (const p of lateFallbacks) {
    if (result.length >= 6) break;
    const id = normalizeItemId(p?.[0]);
    if (id > 0 && !SENTINEL_IGNORE_IDS.has(id) && !BOOT_ITEM_IDS.has(id) && !STARTER_OR_CONSUMABLE_IDS.has(id) && !result.includes(id) && !conflictsUniqueGroup(result, id)) {
      result.push(id);
    }
  }

  return result.slice(0, 6);
}

function extractSummaryProfile(summaryBlock = {}, rawStore = {}, { preferHighestWr = false, fallbackProfile = null, header = {} } = {}) {
  const items6 = assembleSixItemsFromSummary(summaryBlock.items, rawStore, { preferHighestWr });
  const startRaw = Array.isArray(summaryBlock.items?.start?.set) && summaryBlock.items.start.set.length
    ? summaryBlock.items.start.set.map(Number).filter(Boolean)
    : (fallbackProfile?.start?.set || [1055, 2003]);
  const spellIdsRaw = orderSpellIdsFlashOnF(
    Array.isArray(summaryBlock.sums?.ids) && summaryBlock.sums.ids.length >= 2
      ? summaryBlock.sums.ids
      : (fallbackProfile?.spells?.ids || [14, 4])
  );
  const priRaw = Array.isArray(summaryBlock.runes?.set?.pri) && summaryBlock.runes.set.pri.length
    ? summaryBlock.runes.set.pri.map(Number)
    : (fallbackProfile?.runes?.pri || []);
  const secRaw = Array.isArray(summaryBlock.runes?.set?.sec) && summaryBlock.runes.set.sec.length
    ? summaryBlock.runes.set.sec.map(Number)
    : (fallbackProfile?.runes?.sec || []);
  const modRaw = Array.isArray(summaryBlock.runes?.set?.mod) && summaryBlock.runes.set.mod.length
    ? summaryBlock.runes.set.mod.map(Number)
    : (fallbackProfile?.runes?.mod || [5005, 5008, 5001]);

  return {
    coreWr: Number(summaryBlock.items?.core?.wr || header.wr || fallbackProfile?.coreWr || 50),
    coreN: Number(summaryBlock.items?.core?.n || 0),
    skillPriority: String(summaryBlock.skillpriority?.id || rawStore.skillOrder?.[0]?.[0] || fallbackProfile?.skillPriority || 'QEW'),
    spells: {
      ids: spellIdsRaw,
      n: Number(summaryBlock.sums?.n || 0),
      wr: Number(summaryBlock.sums?.wr || header.wr || 50)
    },
    start: {
      set: startRaw.slice(0, 2),
      n: Number(summaryBlock.items?.start?.n || 0),
      wr: Number(summaryBlock.items?.start?.wr || header.wr || 50)
    },
    items6: items6.length ? items6 : (fallbackProfile?.items6 || []),
    runes: {
      pri: priRaw,
      sec: secRaw,
      mod: modRaw,
      wr: Number(summaryBlock.runes?.wr || header.wr || 50),
      n: Number(summaryBlock.runes?.n || 0)
    }
  };
}

/**
 * Decodes Qwik SSR JSON from Lolalytics HTML cleanly, reading both summary.pick (Most Common) and summary.win (Highest Winrate).
 */
export function decodeLolalyticsQwikHtml(html, expectedTier = '1trick', expectedLane = 'middle') {
  if (!html || typeof html !== 'string') return null;
  const match = html.match(/<script type="qwik\/json"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) return null;

  let qwik;
  try {
    qwik = JSON.parse(match[1]);
  } catch {
    return null;
  }
  const objs = qwik?.objs;
  if (!Array.isArray(objs) || !objs.length) return null;

  const resCache = new Map();
  const decodeRef = (ref, depth = 0) => {
    if (typeof ref !== 'string') return ref;
    const clean = ref.replace(/[!~*]$/, '');
    if (!/^[0-9a-z]+$/i.test(clean)) return ref;
    const idx = parseInt(clean, 36);
    if (Number.isNaN(idx) || idx < 0 || idx >= objs.length) return ref;
    return resolveObj(idx, depth + 1);
  };
  const resolveObj = (idx, depth = 0) => {
    if (depth > 8) return null;
    if (resCache.has(idx)) return resCache.get(idx);
    const val = objs[idx];
    if (val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) {
      const arr = [];
      resCache.set(idx, arr);
      for (const item of val) arr.push(typeof item === 'string' ? decodeRef(item, depth) : item);
      return arr;
    }
    const obj = {};
    resCache.set(idx, obj);
    for (const [k, v] of Object.entries(val)) {
      if (k.startsWith('$') || k.startsWith('_')) continue;
      obj[k] = typeof v === 'string' ? decodeRef(v, depth) : v;
    }
    return obj;
  };

  let store = null;
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    if (o && typeof o === 'object' && !Array.isArray(o) && 'popularItem' in o && 'winningItem' in o) {
      store = resolveObj(i);
      break;
    }
  }
  if (!store || !store.summary?.pick) return null;

  const pick = store.summary.pick;
  const header = store.header || {};
  const nGames = Number(header.n || store.n || 0);
  if (nGames <= 0) return null;

  const pickProfile = extractSummaryProfile(pick, store, { preferHighestWr: false, header });
  const winBlock = store.summary?.win || null;
  const winProfile = winBlock
    ? extractSummaryProfile(winBlock, store, { preferHighestWr: true, fallbackProfile: pickProfile, header })
    : pickProfile;

  // Alt keystones with meaningful >= 6% pickrate
  const runeStats = store.runes?.stats || {};
  const altKeystones = [];
  for (const [idStr, arr] of Object.entries(runeStats)) {
    const id = Number(idStr);
    if (!KEYSTONE_IDS.has(id)) continue;
    const pr = Number(arr?.[0]?.[0] || 0);
    const wr = Number(arr?.[0]?.[1] || 0);
    const games = Number(arr?.[0]?.[2] || 0);
    if (pr >= 6) altKeystones.push({ id, pr, wr, games });
  }
  altKeystones.sort((a, b) => b.pr - a.pr);

  return {
    tier: expectedTier,
    lane: String(header.lane || expectedLane),
    pos: REV_LANE_MAP[String(header.lane || expectedLane)] || 'MID',
    patch: String(header.patch || '16.23'),
    champTier: String(header.tier || ''),
    n: nGames,
    wr: Number(header.wr || 50),
    coreWr: pickProfile.coreWr,
    coreN: pickProfile.coreN,
    skillPriority: pickProfile.skillPriority,
    spells: pickProfile.spells,
    start: pickProfile.start,
    items6: pickProfile.items6,
    win: winProfile,
    item1Top: (store.item1 || []).slice(0, 3).map(a => ({ id: normalizeItemId(a[0]), wr: Number(a[1]), pr: Number(a[2]), n: Number(a[3]) })),
    item2Top: (store.item2 || []).slice(0, 3).map(a => ({ id: normalizeItemId(a[0]), wr: Number(a[1]), pr: Number(a[2]), n: Number(a[3]) })),
    item3Top: (store.item3 || []).slice(0, 3).map(a => ({ id: normalizeItemId(a[0]), wr: Number(a[1]), pr: Number(a[2]), n: Number(a[3]) })),
    bootsTop: (store.boots || []).slice(0, 3).map(a => ({ id: normalizeItemId(a[0]), wr: Number(a[1]), pr: Number(a[2]), n: Number(a[3]) })),
    builtBootSet3: (store.builtBootSet3 || []).slice(0, 4).map(a => ({
      items: parseCompoundIds(a[0]),
      wr: Number(a[1]),
      pr: Number(a[2]),
      n: Number(a[3])
    })),
    runes: {
      ...pickProfile.runes,
      altKeystones
    }
  };
}

async function fetchLolalyticsPage(url, tier, lane) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml'
      }
    });
    if (!res.ok) return null;
    const html = await res.text();
    return decodeLolalyticsQwikHtml(html, tier, lane || 'middle');
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTierFromLolalytics(slug, tier, lane) {
  const laneQ = lane ? `&lane=${lane}` : '';
  return fetchLolalyticsPage(`https://lolalytics.com/lol/${slug}/build/?tier=${tier}${laneQ}`, tier, lane);
}

async function fetchMatchupTierFromLolalytics(slug, enemySlug, tier, lane) {
  const laneQ = lane ? `&lane=${lane}` : '';
  return fetchLolalyticsPage(`https://lolalytics.com/lol/${slug}/vs/${enemySlug}/build/?tier=${tier}${laneQ}`, tier, lane);
}

/**
 * Fetches both 1Trick (tier=1trick) and High-Elo (tier=diamond_plus) Most Common builds & runes.
 */
export async function fetchLolalyticsPair(ddKey, pos = 'MID', { save = true } = {}) {
  loadLolalyticsCache();
  const slug = toLolalyticsSlug(ddKey);
  const lane = toLolalyticsLane(pos);
  const cacheKey = `${slug}:${lane}`;

  if (inflightFetches.has(cacheKey)) {
    return inflightFetches.get(cacheKey);
  }

  const work = (async () => {
    const [oneTrickRaw, highEloRaw] = await Promise.all([
      fetchTierFromLolalytics(slug, '1trick', lane),
      fetchTierFromLolalytics(slug, 'diamond_plus', lane)
    ]);

    // If a rare off-role (e.g. Top Yuumi) had 0 1trick games, try default lane as backup or keep highElo
    let oneTrick = oneTrickRaw;
    let highElo = highEloRaw;
    if ((!oneTrick || oneTrick.n < 15) && (!highElo || highElo.n < 30)) {
      const [fallbackOt, fallbackHigh] = await Promise.all([
        fetchTierFromLolalytics(slug, '1trick', ''),
        fetchTierFromLolalytics(slug, 'diamond_plus', '')
      ]);
      if (!oneTrick || oneTrick.n < 15) oneTrick = fallbackOt || oneTrick;
      if (!highElo || highElo.n < 30) highElo = fallbackHigh || highElo;
    }

    if (oneTrick || highElo) {
      const entry = {
        slug,
        lane,
        updatedAt: Date.now(),
        oneTrick: oneTrick || highElo,
        highElo: highElo || oneTrick
      };
      memStore.entries.set(cacheKey, entry);
      if (save) schedulePersist();
      return entry;
    }
    return memStore.entries.get(cacheKey) || null;
  })();

  inflightFetches.set(cacheKey, work);
  try {
    return await work;
  } finally {
    inflightFetches.delete(cacheKey);
  }
}

/**
 * Synchronous lookup used inside evaluateLiveDraft / evaluateUniversalChampion.
 * Returns exact { oneTrick, highElo, isExactLane } or primary-lane cached fallback while refreshing exact lane asynchronously.
 */
export function getLolalyticsPairSync(ddKey, pos = 'MID') {
  loadLolalyticsCache();
  const slug = toLolalyticsSlug(ddKey);
  const lane = toLolalyticsLane(pos);
  const exactKey = `${slug}:${lane}`;
  const exact = memStore.entries.get(exactKey);
  if (exact) {
    if (!exact.oneTrick?.win?.items6?.length || Date.now() - Number(exact.updatedAt || 0) > CACHE_TTL_MS) {
      fetchLolalyticsPair(ddKey, pos).catch(() => {});
    }
    return { ...exact, isExactLane: true };
  }

  // Fallback to any cached primary lane for this champion so UI is never empty while fetching exact lane
  let bestFallback = null;
  for (const [k, v] of memStore.entries.entries()) {
    if (k.startsWith(`${slug}:`) && (v.oneTrick || v.highElo)) {
      if (!bestFallback || Number(v.oneTrick?.n || 0) > Number(bestFallback.oneTrick?.n || 0)) {
        bestFallback = v;
      }
    }
  }
  if (bestFallback) return { ...bestFallback, isExactLane: false };
  return null;
}

/**
 * Ensures live data exists for a champion + position before evaluation, bounded cleanly by timeoutMs.
 */
export async function ensureLolalyticsPair(ddKey, pos = 'MID', timeoutMs = 2200) {
  loadLolalyticsCache();
  const slug = toLolalyticsSlug(ddKey);
  const lane = toLolalyticsLane(pos);
  const existing = memStore.entries.get(`${slug}:${lane}`);
  const hasWin = Boolean(existing?.oneTrick?.win?.items6?.length);
  if (existing && hasWin && (Date.now() - Number(existing.updatedAt || 0) <= CACHE_TTL_MS)) {
    return existing;
  }
  const timerPromise = new Promise(resolve => setTimeout(() => resolve(existing || getLolalyticsPairSync(ddKey, pos)), timeoutMs));
  return Promise.race([fetchLolalyticsPair(ddKey, pos), timerPromise]);
}

export async function ensureLolalyticsForChampions(ddKeys = [], pos = 'MID', timeoutMs = 2400) {
  const unique = [...new Set((ddKeys || []).filter(Boolean).map(String))].slice(0, 6);
  if (!unique.length) return [];
  return Promise.all(unique.map(k => ensureLolalyticsPair(k, pos, timeoutMs)));
}

/**
 * Fetches specific matchup build & runes from Lolalytics (/lol/<champ>/vs/<enemy>/build/?tier=1trick&lane=<lane>).
 * Falls back to tier=diamond_plus on the same /vs/<enemy>/ route only if 1trick sample < 10 games or null.
 */
export async function fetchLolalyticsMatchup(ddKey, enemyDdKey, pos = 'MID', { save = true } = {}) {
  if (!ddKey || !enemyDdKey) return null;
  loadLolalyticsMatchupCache();
  const slug = toLolalyticsSlug(ddKey);
  const enemySlug = toLolalyticsSlug(enemyDdKey);
  if (!slug || !enemySlug || slug === enemySlug) return null;
  const lane = toLolalyticsLane(pos);
  const cacheKey = `${slug}:${enemySlug}:${lane}`;

  if (inflightMatchups.has(cacheKey)) {
    return inflightMatchups.get(cacheKey);
  }

  const work = (async () => {
    const oneTrickRaw = await fetchMatchupTierFromLolalytics(slug, enemySlug, '1trick', lane);
    let chosen = oneTrickRaw;
    let tierUsed = oneTrickRaw && Number(oneTrickRaw.n || 0) >= MIN_MATCHUP_1TRICK_GAMES ? '1trick' : null;
    let highEloRaw = null;

    if (!tierUsed) {
      highEloRaw = await fetchMatchupTierFromLolalytics(slug, enemySlug, 'diamond_plus', lane);
      if (highEloRaw && Number(highEloRaw.n || 0) >= 3) {
        chosen = highEloRaw;
        tierUsed = 'diamond_plus';
      } else if (oneTrickRaw && Number(oneTrickRaw.n || 0) > 0) {
        chosen = oneTrickRaw;
        tierUsed = '1trick';
      } else {
        chosen = null;
        tierUsed = null;
      }
    }

    const entry = {
      slug,
      enemySlug,
      lane,
      updatedAt: Date.now(),
      tierUsed,
      oneTrickN: Number(oneTrickRaw?.n || 0),
      highEloN: Number(highEloRaw?.n || 0),
      data: chosen
    };
    memStore.matchups.set(cacheKey, entry);
    if (save) scheduleMatchupPersist();
    return entry;
  })();

  inflightMatchups.set(cacheKey, work);
  try {
    return await work;
  } finally {
    inflightMatchups.delete(cacheKey);
  }
}

export function getLolalyticsMatchupSync(ddKey, enemyDdKey, pos = 'MID') {
  if (!ddKey || !enemyDdKey) return null;
  loadLolalyticsMatchupCache();
  const slug = toLolalyticsSlug(ddKey);
  const enemySlug = toLolalyticsSlug(enemyDdKey);
  if (!slug || !enemySlug || slug === enemySlug) return null;
  const lane = toLolalyticsLane(pos);
  const entry = memStore.matchups.get(`${slug}:${enemySlug}:${lane}`) || null;
  if (!entry) return null;
  const ttl = entry.data ? CACHE_TTL_MS : NEGATIVE_MATCHUP_TTL_MS;
  if (Date.now() - Number(entry.updatedAt || 0) > ttl) {
    fetchLolalyticsMatchup(ddKey, enemyDdKey, pos).catch(() => {});
  }
  return entry;
}

export async function ensureLolalyticsMatchup(ddKey, enemyDdKey, pos = 'MID', timeoutMs = 2200) {
  if (!ddKey || !enemyDdKey) return null;
  loadLolalyticsMatchupCache();
  const slug = toLolalyticsSlug(ddKey);
  const enemySlug = toLolalyticsSlug(enemyDdKey);
  if (!slug || !enemySlug || slug === enemySlug) return null;
  const lane = toLolalyticsLane(pos);
  const existing = memStore.matchups.get(`${slug}:${enemySlug}:${lane}`);
  const ttl = existing?.data ? CACHE_TTL_MS : NEGATIVE_MATCHUP_TTL_MS;
  if (existing && (Date.now() - Number(existing.updatedAt || 0) <= ttl)) {
    return existing;
  }
  const timerPromise = new Promise(resolve => setTimeout(() => resolve(existing || getLolalyticsMatchupSync(ddKey, enemyDdKey, pos)), timeoutMs));
  return Promise.race([fetchLolalyticsMatchup(ddKey, enemyDdKey, pos), timerPromise]);
}

export async function ensureLolalyticsMatchups(ddKeys = [], enemyDdKey = '', pos = 'MID', timeoutMs = 2400) {
  if (!enemyDdKey) return [];
  const unique = [...new Set((ddKeys || []).filter(Boolean).map(String))].slice(0, 6);
  if (!unique.length) return [];
  return Promise.all(unique.map(k => ensureLolalyticsMatchup(k, enemyDdKey, pos, timeoutMs)));
}

/**
 * Warms .cache/lolalytics-builds.json across all 173 champions' main role(s) cleanly.
 */
export async function warmLolalyticsSnapshot(champList = [], roleRates = null, { concurrency = 8, includeSecondaryRoles = true } = {}) {
  loadLolalyticsCache();
  const tasks = [];
  const seen = new Set();

  for (const c of champList || []) {
    const ddKey = c.ddKey;
    const slug = toLolalyticsSlug(ddKey);
    const id = Number(c.id || 0);
    const rMap = roleRates?.byId?.get(id);
    let roles = [];
    if (rMap) {
      roles = Object.entries(rMap)
        .filter(([, share]) => Number(share) >= 0.14)
        .sort((a, b) => b[1] - a[1])
        .map(([r]) => r)
        .slice(0, includeSecondaryRoles ? 2 : 1);
    }
    if (!roles.length) {
      const tags = c.tags || [];
      if (tags.includes('Marksman')) roles = ['ADC'];
      else if (tags.includes('Support')) roles = ['SUP'];
      else if (tags.includes('Mage') || tags.includes('Assassin')) roles = ['MID'];
      else roles = ['TOP'];
    }
    for (const pos of roles) {
      const lane = toLolalyticsLane(pos);
      const cacheKey = `${slug}:${lane}`;
      const existing = memStore.entries.get(cacheKey);
      if (seen.has(cacheKey)) continue;
      seen.add(cacheKey);
      if (existing && existing.oneTrick?.win?.items6?.length && (Date.now() - Number(existing.updatedAt || 0) <= CACHE_TTL_MS)) continue;
      tasks.push({ ddKey, pos });
    }
  }

  let done = 0;
  let errors = 0;
  let cursor = 0;
  async function worker() {
    while (cursor < tasks.length) {
      const t = tasks[cursor++];
      try {
        await fetchLolalyticsPair(t.ddKey, t.pos, { save: false });
        done++;
      } catch {
        errors++;
      }
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, tasks.length || 1) }, () => worker());
  await Promise.all(workers);
  persistLolalyticsCacheNow();
  return { totalQueued: tasks.length, fetched: done, errors, totalCached: memStore.entries.size };
}
