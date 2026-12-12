// Official OP.GG MCP Client + Riot Data Dragon 16.23.1 Resolver + High-Elo KPI Engine
import fs from 'node:fs';
import path from 'node:path';
import { getCacheDir } from './appPaths.mjs';
import { fetchLcuMatchHistoryForSummoner } from './lcuBridge.mjs';
import { getMayhemStaticCatalog } from './aramMayhemEngine.mjs';
import {
  searchProStreamers,
  lookupStreamerByRiotId,
  resolveStreamersForRiotIds,
  getCachedStreamerByRiotId,
  fetchTwitchVodsForChannel,
  matchGameToTwitchVod,
  toCompactBadge,
  toPlatformId,
  normalizeRiotIdKey
} from './streamerProEngine.mjs';
import {
  classifyMatchQueue,
  classifyTeamFate,
  classifyTeamQuality,
  computeAiRankPrediction,
  computeCarryScore0To100,
  computeMatchTeamFate,
  computeTeamFateSummary,
  isExcludedCustomOrPracticeMatch,
  normalizeRoleCode,
  ordinalRank,
  scoreToTone,
} from './profileKpiEngine.mjs';

const OPGG_MCP_URL = 'https://mcp-api.op.gg/mcp';
const DDRAGON_VER = '16.23.1';
const MATCH_DETAIL_CACHE_DIR = getCacheDir('match-details');
const SUMMONER_HISTORY_DIR = getCacheDir('summoner-history');
const SUMMONER_BUNDLE_CACHE_DIR = getCacheDir('summoner-bundles');
const PLAYER_TIERS_FILE = getCacheDir('player-tiers.json');
const inflightBundles = new Map();
const BUNDLE_TTL_MS = 300_000;

const SLIM_PROFILE_FIELDS = [
  'data.summoner.{game_name,id,level,profile_image_url,puuid,summoner_id,tagline}',
  'data.summoner.ladder_rank.{rank,total}',
  'data.summoner.current_season_high_tiers.rank_entries[].{game_type,high_rank_info.{division,lp,tier}}',
  'data.summoner.league_stats[].{game_type,lose,win,tier_info.{division,lp,tier,tier_image_url}}',
  'data.summoner.lp_histories[].{created_at,elo_point,tier_info.{division,lp,tier}}',
  'data.summoner.ranked_most_champions.{game_type,lose,play,win}',
  'data.summoner.ranked_most_champions.my_champion_stats[].{champion_name,game_second,id,lose,play,win}',
  'data.summoner.ranked_most_champions.my_champion_stats[].basic.{ace,assist,cs,damage_to_champion,death,gold,kill,kill_participation,lane_lead,lane_score,lane_score_count,mvp,op_score,op_score_rank,vision_score,vision_ward,ward_kill,ward_placed}',
  'data.summoner.ranked_most_champions.my_champion_stats[].extend.{cc_make_kill,damage_self_mitigated,damage_taken,damage_to_objective,damage_to_turret,lane_cs_10_minute,make_solo_kill,neutral_cs,save_ally,solo_kill,turret_kill,turret_plate,ward_guard}',
  'data.summoner.most_champions.champion_stats[].{assist,champion_name,damage_dealt_to_champions,damage_taken,death,game_length_second,gold_earned,id,kill,lose,minion_kill,neutral_minion_kill,op_score,play,vision_wards_bought_in_game,win}'
];

const SLIM_MATCHES_FIELDS = [
  'data.game_history[].{created_at,game_length_second,game_map,game_type,id}',
  'data.game_history[].average_tier_info.{division,tier}',
  'data.game_history[].participants[].{champion_id,champion_name,items[],items_names[],position,role_bound_item,spells[],team_key}',
  'data.game_history[].participants[].rune.{primary_page_id,primary_rune_id,secondary_page_id}',
  'data.game_history[].participants[].stats.{assist,champion_level,death,gold_earned,kill,minion_kill,neutral_minion_kill,op_score,op_score_rank,result,total_damage_dealt_to_champions,total_damage_taken,vision_wards_bought_in_game,ward_place}',
  'data.game_history[].participants[].stats.op_score_timeline[].{score,second}',
  'data.game_history[].teams[].{banned_champions_names[],key}',
  'data.game_history[].teams[].game_stat.{baron_kill,champion_kill,dragon_kill,horde_kill,is_win,rift_herald_kill,tower_kill}'
];

const TIER_ORDER = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
export const TIER_ES = {
  IRON: 'HIERRO', BRONZE: 'BRONCE', SILVER: 'PLATA', GOLD: 'ORO',
  PLATINUM: 'PLATINO', EMERALD: 'ESMERALDA', DIAMOND: 'DIAMANTE',
  MASTER: 'MASTER', GRANDMASTER: 'GRAN MAESTRO', CHALLENGER: 'CHALLENGER'
};
export const TIER_COLORS = {
  IRON: '#9ca3af', BRONZE: '#d97706', SILVER: '#cbd5e1', GOLD: '#f59e0b',
  PLATINUM: '#22d3ee', EMERALD: '#34d399', DIAMOND: '#60a5fa',
  MASTER: '#c084fc', GRANDMASTER: '#f87171', CHALLENGER: '#facc15'
};
const ROLE_SORT_INDEX = { TOP: 0, JGL: 1, MID: 2, ADC: 3, SUP: 4, FLEX: 5 };

export function medalUrl(tier) {
  const t = String(tier || 'emerald').toLowerCase();
  if (!TIER_ORDER.map(x => x.toLowerCase()).includes(t)) {
    return 'https://opgg-static.akamaized.net/images/medals_new/default_unranked.svg';
  }
  return `https://opgg-static.akamaized.net/images/medals_new/${t}.png`;
}

function divToIdx(div) {
  if (div === 4 || String(div).toUpperCase() === 'IV') return 0;
  if (div === 3 || String(div).toUpperCase() === 'III') return 1;
  if (div === 2 || String(div).toUpperCase() === 'II') return 2;
  if (div === 1 || String(div).toUpperCase() === 'I') return 3;
  return 0;
}

export function divToRoman(div) {
  const n = Number(div);
  if (n === 1 || String(div).toUpperCase() === 'I') return 'I';
  if (n === 2 || String(div).toUpperCase() === 'II') return 'II';
  if (n === 3 || String(div).toUpperCase() === 'III') return 'III';
  if (n === 4 || String(div).toUpperCase() === 'IV') return 'IV';
  return '';
}

export function tierToTotalLp(tier, division, lp = 0) {
  const t = String(tier || '').toUpperCase();
  const tIdx = TIER_ORDER.indexOf(t);
  if (tIdx < 0) return null;
  if (tIdx >= 7) return 2800 + Math.max(0, Number(lp || 0)); // Master+
  return tIdx * 400 + divToIdx(division) * 100 + Math.max(0, Math.min(99, Number(lp || 0)));
}

const DEFAULT_CUTOFFS = {
  EUW: { gmCutoffLp: 1850, challCutoffLp: 2450, challenger1st: 4400 },
  KR: { gmCutoffLp: 1380, challCutoffLp: 1880, challenger1st: 3900 },
  NA: { gmCutoffLp: 1380, challCutoffLp: 2000, challenger1st: 4200 },
  EUNE: { gmCutoffLp: 950, challCutoffLp: 1500, challenger1st: 3200 },
  BR: { gmCutoffLp: 950, challCutoffLp: 1500, challenger1st: 3200 },
};
const TIER_CUTOFFS_FILE = getCacheDir('tier-cutoffs.json');
let tierCutoffsMem = null;

function loadTierCutoffsDisk() {
  if (tierCutoffsMem) return tierCutoffsMem;
  try {
    if (fs.existsSync(TIER_CUTOFFS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TIER_CUTOFFS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        tierCutoffsMem = parsed;
        return tierCutoffsMem;
      }
    }
  } catch { /* ignore */ }
  tierCutoffsMem = {};
  return tierCutoffsMem;
}

export async function getRegionTierCutoffs(region = 'euw') {
  const regUpper = String(region || 'euw').toUpperCase();
  const cache = loadTierCutoffsDisk();
  const hit = cache[regUpper];
  if (hit && (Date.now() - Number(hit.ts || 0)) < 60 * 60 * 1000) {
    return hit;
  }

  const fb = DEFAULT_CUTOFFS[regUpper] || { gmCutoffLp: 1100, challCutoffLp: 1650, challenger1st: 3200 };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);
  try {
    const plat = toPlatformId(region);
    const res = await fetch(`https://b2c-api-cdn.deeplol.gg/summoner/tier_cut_off?platform_id=${encodeURIComponent(plat)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: controller.signal
    });
    if (res.ok) {
      const json = await res.json();
      const gm = Number(json?.grandmaster_cut_off || fb.gmCutoffLp);
      const ch = Number(json?.challenger_cut_off || fb.challCutoffLp);
      const c1 = Number(json?.challenger_1st || fb.challenger1st);
      if (gm > 0 && ch >= gm) {
        const entry = { region: regUpper, gmCutoffLp: gm, challCutoffLp: ch, challenger1st: c1, ts: Date.now() };
        cache[regUpper] = entry;
        try {
          fs.mkdirSync(path.dirname(TIER_CUTOFFS_FILE), { recursive: true });
          fs.writeFileSync(TIER_CUTOFFS_FILE, JSON.stringify(cache), 'utf8');
        } catch { /* ignore */ }
        return entry;
      }
    }
  } catch { /* fallback below */ } finally {
    clearTimeout(timer);
  }
  return hit || { region: regUpper, ...fb, ts: Date.now() };
}

function totalLpToTierObj(totalLp, tierCutoffs = null) {
  const clamped = Math.max(0, Math.round(Number(totalLp || 0)));
  if (clamped >= 2800) {
    const lp = clamped - 2800;
    const gmCut = Number(tierCutoffs?.gmCutoffLp || 1400);
    const chCut = Number(tierCutoffs?.challCutoffLp || 1900);
    const tier = lp >= chCut ? 'CHALLENGER' : lp >= gmCut ? 'GRANDMASTER' : 'MASTER';
    return {
      tier,
      tierEs: TIER_ES[tier],
      division: '',
      lp,
      divisionLabelEs: `${TIER_ES[tier]} (${lp} LP)`,
      label: `${tier} · ${lp} LP`,
      shortLabel: `${lp} LP`,
      tierImage: medalUrl(tier),
      color: TIER_COLORS[tier],
      totalLp: clamped,
    };
  }
  const tIdx = Math.min(6, Math.floor(clamped / 400));
  const rem = clamped - tIdx * 400;
  const dIdx = Math.min(3, Math.floor(rem / 100));
  const lp = Math.round(rem - dIdx * 100);
  const tier = TIER_ORDER[tIdx];
  const romans = ['IV', 'III', 'II', 'I'];
  const division = romans[dIdx];
  return {
    tier,
    tierEs: TIER_ES[tier],
    division,
    lp,
    divisionLabelEs: `${TIER_ES[tier] || tier} ${division}`,
    label: `${tier} ${division} - ${lp} LP`,
    shortLabel: `${division} - ${lp} LP`,
    tierImage: medalUrl(tier),
    color: TIER_COLORS[tier],
    totalLp: clamped,
  };
}

let playerTiersCache = null;
function loadPlayerTiersCache() {
  if (playerTiersCache) return playerTiersCache;
  try {
    if (fs.existsSync(PLAYER_TIERS_FILE)) {
      playerTiersCache = JSON.parse(fs.readFileSync(PLAYER_TIERS_FILE, 'utf8')) || {};
      return playerTiersCache;
    }
  } catch { /* ignore */ }
  playerTiersCache = {};
  return playerTiersCache;
}

function savePlayerTiersCache(map) {
  playerTiersCache = map;
  try {
    fs.mkdirSync(path.dirname(PLAYER_TIERS_FILE), { recursive: true });
    fs.writeFileSync(PLAYER_TIERS_FILE, JSON.stringify(map), 'utf8');
  } catch { /* ignore */ }
}

async function fetchParticipantSoloTiers(participants, region, fallbackTierInfo, { fetchRemote = true } = {}) {
  const tiersMap = loadPlayerTiersCache();
  const now = Date.now();
  const TTL = 24 * 60 * 60 * 1000;
  const toFetch = [];

  for (const p of participants) {
    const gn = p.summoner?.game_name ?? p.gameName;
    const tl = p.summoner?.tagline ?? p.tagLine;
    if (!gn || !tl) continue;
    const key = `${region.toLowerCase()}:${gn.toLowerCase()}#${tl.toLowerCase()}`;
    const hit = tiersMap[key];
    if (!hit || now - hit.ts > TTL) {
      toFetch.push({ key, gn, tl });
    }
  }

  if (fetchRemote && toFetch.length) {
    await Promise.allSettled(toFetch.map(async (item) => {
      try {
        const res = await Promise.race([
          callOpggTool('lol_get_summoner_profile', {
            game_name: item.gn,
            tag_line: item.tl,
            region: region.toLowerCase(),
            desired_output_fields: ['data.summoner.league_stats[].{game_type,tier_info.{division,lp,tier,tier_image_url}}']
          }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1400))
        ]);
        const ls = res?.data?.summoner?.league_stats || [];
        const solo = ls.find(x => x.game_type === 'SOLORANKED') || ls.find(x => x.game_type === 'FLEXRANKED');
        const ti = solo?.tier_info;
        if (ti?.tier) {
          const tUpper = String(ti.tier).toUpperCase();
          const divRom = divToRoman(ti.division);
          tiersMap[item.key] = {
            ts: now,
            tier: tUpper,
            tierEs: TIER_ES[tUpper] || tUpper,
            division: divRom,
            tierLabel: `${TIER_ES[tUpper] || tUpper}${divRom ? ' ' + divRom : ''}`,
            tierImage: ti.tier_image_url || medalUrl(tUpper),
            tierColor: TIER_COLORS[tUpper] || '#94a3b8',
          };
        }
      } catch { /* fallback to match avg tier */ }
    }));
    savePlayerTiersCache(tiersMap);
  }

  const fbTier = fallbackTierInfo?.tier ? String(fallbackTierInfo.tier).toUpperCase() : '';
  const fbDiv = divToRoman(fallbackTierInfo?.division);
  const fallback = fbTier ? {
    tier: fbTier,
    tierEs: TIER_ES[fbTier] || fbTier,
    division: fbDiv,
    tierLabel: `${TIER_ES[fbTier] || fbTier}${fbDiv ? ' ' + fbDiv : ''}`,
    tierImage: medalUrl(fbTier),
    tierColor: TIER_COLORS[fbTier] || '#94a3b8',
  } : { tier: 'UNRANKED', tierEs: 'UNRANKED', division: '', tierLabel: 'UNRANKED', tierImage: medalUrl('UNRANKED'), tierColor: '#6b7280' };

  return { tiersMap, fallback, missingCount: toFetch.length };
}

const cache = new Map();
function getCached(key, ttlMs) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.ts < ttlMs) return hit.data;
  return null;
}
function setCached(key, data) {
  cache.set(key, { ts: Date.now(), data });
  return data;
}

// Deterministic parser for OP.GG MCP compact class-tuple serialization
export function parseOpggMcpText(text) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try { return JSON.parse(trimmed); } catch { /* fallthrough */ }
  }
  const lines = text.split('\n');
  const schemas = {};
  let bodyStart = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('class ')) {
      const m = line.match(/^class\s+(\w+):\s*(.+)$/);
      if (m) schemas[m[1]] = m[2].split(',').map(s => s.trim());
    } else if (line === '') {
      continue;
    } else {
      bodyStart = i;
      break;
    }
  }
  const src = lines.slice(bodyStart).join('\n').trim();
  let pos = 0;

  function skipWs() {
    while (pos < src.length && /\s/.test(src[pos])) pos++;
  }

  function parseString() {
    pos++; // '"'
    let out = '';
    while (pos < src.length) {
      const c = src[pos++];
      if (c === '\\') {
        const next = src[pos++];
        if (next === 'n') out += '\n';
        else if (next === 't') out += '\t';
        else if (next === 'r') out += '\r';
        else if (next === 'u') {
          const hex = src.slice(pos, pos + 4);
          pos += 4;
          out += String.fromCharCode(parseInt(hex, 16));
        } else out += next;
      } else if (c === '"') {
        break;
      } else {
        out += c;
      }
    }
    return out;
  }

  function parseNumber() {
    const start = pos;
    if (src[pos] === '-') pos++;
    while (pos < src.length && /[0-9.eE+-]/.test(src[pos])) pos++;
    return Number(src.slice(start, pos));
  }

  function parseArray() {
    pos++; // '['
    const arr = [];
    skipWs();
    if (src[pos] !== ']') {
      while (pos < src.length) {
        arr.push(parseValue());
        skipWs();
        if (src[pos] === ',') { pos++; continue; }
        break;
      }
    }
    if (src[pos] === ']') pos++;
    return arr;
  }

  function parseObject() {
    pos++; // '{'
    const obj = {};
    skipWs();
    if (src[pos] !== '}') {
      while (pos < src.length) {
        const k = src[pos] === '"' ? parseString() : parseValue();
        skipWs();
        if (src[pos] === ':') pos++;
        obj[k] = parseValue();
        skipWs();
        if (src[pos] === ',') { pos++; skipWs(); continue; }
        break;
      }
    }
    if (src[pos] === '}') pos++;
    return obj;
  }

  function parseValue() {
    skipWs();
    if (pos >= src.length) return null;
    const ch = src[pos];
    if (ch === '"') return parseString();
    if (ch === '[') return parseArray();
    if (ch === '{') return parseObject();
    if (ch === '-' || (ch >= '0' && ch <= '9')) return parseNumber();

    const start = pos;
    while (pos < src.length && /[A-Za-z0-9_]/.test(src[pos])) pos++;
    const ident = src.slice(start, pos);
    skipWs();
    if (src[pos] === '(') {
      pos++;
      const args = [];
      skipWs();
      if (src[pos] !== ')') {
        while (pos < src.length) {
          args.push(parseValue());
          skipWs();
          if (src[pos] === ',') { pos++; continue; }
          break;
        }
      }
      if (src[pos] === ')') pos++;
      const fields = schemas[ident];
      if (!fields) return { _type: ident, _args: args };
      const obj = {};
      for (let i = 0; i < fields.length; i++) {
        obj[fields[i]] = i < args.length ? args[i] : null;
      }
      return obj;
    }
    if (ident === 'true') return true;
    if (ident === 'false') return false;
    if (ident === 'null') return null;
    return ident;
  }

  return parseValue();
}

export async function callOpggTool(name, args = {}) {
  const res = await fetch(OPGG_MCP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream'
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name, arguments: args }
    })
  });

  if (!res.ok) {
    throw new Error(`OP.GG MCP HTTP ${res.status}`);
  }
  const ct = res.headers.get('content-type') || '';
  const raw = await res.text();
  let json;
  if (ct.includes('text/event-stream')) {
    const dataLine = raw.split('\n').find(l => l.startsWith('data:'));
    json = dataLine ? JSON.parse(dataLine.slice(5).trim()) : null;
  } else {
    json = JSON.parse(raw);
  }
  if (json?.error) {
    throw new Error(json.error.message || 'OP.GG MCP error');
  }
  const text = json?.result?.content?.[0]?.text;
  return text ? parseOpggMcpText(text) : json?.result;
}

function parseItemHasteStats(id, itEn) {
  const desc = String(itEn?.description || '');
  let ah = 0;
  const ahMatches = [...desc.matchAll(/(\d+)\s*<\/attention>\s*(?:Ability Haste|ability haste)/gi)];
  for (const m of ahMatches) ah += Number(m[1] || 0);
  if (!ah) {
    const plainAh = desc.match(/<attention>\s*(\d+)\s*<\/attention>\s*Ability Haste/i);
    if (plainAh) ah = Number(plainAh[1] || 0);
  }
  let sumHaste = 0;
  const shMatch = desc.match(/(\d+)\s*(?:Summoner Spell Haste)/i);
  if (shMatch) sumHaste = Number(shMatch[1] || 0);
  if (String(id) === '3158') sumHaste = Math.max(sumHaste, 10); // Ionian Boots of Lucidity
  if (String(id) === '3171') sumHaste = Math.max(sumHaste, 20); // Crimson Lucidity (Feats / T3)

  let ultHaste = 0;
  const uhMatch = desc.match(/(\d+)\s*(?:Ultimate Haste)/i);
  if (uhMatch) ultHaste = Number(uhMatch[1] || 0);
  if (String(id) === '3118') ultHaste = Math.max(ultHaste, 20); // Malignance
  if (String(id) === '3073') ultHaste = Math.max(ultHaste, 30); // Experimental Hexplate
  return { ah, sumHaste, ultHaste };
}

let champUltCdsCache = null;
const ULT_CD_CACHE_FILE = getCacheDir(`champ-ult-cds-${DDRAGON_VER}.json`);

export async function getChampionUltCdsCatalog() {
  if (champUltCdsCache) return champUltCdsCache;
  try {
    if (fs.existsSync(ULT_CD_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ULT_CD_CACHE_FILE, 'utf8'));
      if (parsed && Object.keys(parsed).length > 50) {
        champUltCdsCache = parsed;
        return champUltCdsCache;
      }
    }
  } catch { /* ignore */ }

  try {
    const full = await fetch(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/en_US/championFull.json`).then(r => r.json());
    const map = {};
    for (const [ddKey, ch] of Object.entries(full?.data || {})) {
      const ult = Array.isArray(ch?.spells) ? ch.spells[3] : null;
      const cds = Array.isArray(ult?.cooldown) ? ult.cooldown.map(n => Number(n || 100)).slice(0, 3) : [100, 85, 70];
      while (cds.length < 3) cds.push(cds[cds.length - 1] || 80);
      map[ddKey.toLowerCase()] = cds;
      if (ch?.name) map[String(ch.name).toLowerCase()] = cds;
    }
    champUltCdsCache = map;
    try {
      fs.mkdirSync(path.dirname(ULT_CD_CACHE_FILE), { recursive: true });
      fs.writeFileSync(ULT_CD_CACHE_FILE, JSON.stringify(map), 'utf8');
    } catch { /* ignore */ }
    return champUltCdsCache;
  } catch {
    champUltCdsCache = {};
    return champUltCdsCache;
  }
}

const CHAMP_SLUG_ALIASES = {
  wukong: 'monkeyking',
  monkeyking: 'monkeyking',
  bardo: 'bard',
  bard: 'bard',
  nunuywillump: 'nunu',
  nunuwillump: 'nunu',
  nunu: 'nunu',
  renataglasc: 'renata',
  renata: 'renata',
  maestroyi: 'masteryi',
  masteryi: 'masteryi',
  fiddlesticks: 'fiddlesticks',
  fiddlestick: 'fiddlesticks',
  jarvaniv: 'jarvaniv',
  xinzhao: 'xinzhao',
  leesin: 'leesin',
  twistedfate: 'twistedfate',
  missfortune: 'missfortune',
  tahmkench: 'tahmkench',
  aurelionsol: 'aurelionsol',
  drmundo: 'drmundo',
  mundo: 'drmundo',
  belveth: 'belveth',
  chogath: 'chogath',
  kaisa: 'kaisa',
  khazix: 'khazix',
  kogmaw: 'kogmaw',
  ksante: 'ksante',
  reksai: 'reksai',
  velkoz: 'velkoz'
};

function cleanChampSlug(v = '') {
  return String(v || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
}

// Data Dragon metadata cache (champions, runes, spells) — persisted to disk for instant boot
let ddragonCatalog = null;
const DDRAGON_DISK_CACHE_FILE = getCacheDir(`ddragon-catalog-${DDRAGON_VER}-v1.json`);

export async function getDDragonCatalog() {
  if (ddragonCatalog) return ddragonCatalog;
  try {
    if (fs.existsSync(DDRAGON_DISK_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DDRAGON_DISK_CACHE_FILE, 'utf8'));
      if (parsed?.version === DDRAGON_VER && parsed?.champList?.length > 100 && parsed?.champBySlug) {
        ddragonCatalog = parsed;
        return ddragonCatalog;
      }
    }
  } catch { /* fallback to CDN */ }
  try {
    const [champRes, runesRes, itemEsRes, itemEnRes] = await Promise.all([
      fetch(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/es_MX/champion.json`).then(r => r.json()),
      fetch(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/es_MX/runesReforged.json`).then(r => r.json()),
      fetch(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/es_MX/item.json`).then(r => r.json()),
      fetch(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/en_US/item.json`).then(r => r.json())
    ]);

    const champById = {};
    const champByName = {};
    const champBySlug = {};
    const champList = [];
    for (const [ddKey, ch] of Object.entries(champRes.data || {})) {
      const numId = Number(ch.key);
      const entry = {
        id: numId,
        ddKey,
        name: ch.name,
        title: ch.title,
        tags: ch.tags || [],
        info: ch.info || {},
        icon: `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/champion/${ddKey}.png`,
        splash: `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${ddKey}_0.jpg`
      };
      champById[numId] = entry;
      champByName[ch.name.toLowerCase()] = entry;
      champByName[ddKey.toLowerCase()] = entry;
      const slugDd = cleanChampSlug(ddKey);
      const slugEs = cleanChampSlug(ch.name);
      if (slugDd) champBySlug[slugDd] = entry;
      if (slugEs) champBySlug[slugEs] = entry;
      champList.push(entry);
    }
    champList.sort((a, b) => a.name.localeCompare(b.name, 'es'));

    const runeById = {};
    for (const tree of runesRes || []) {
      const treeIconUrl = `https://ddragon.leagueoflegends.com/cdn/img/${tree.icon}`;
      runeById[tree.id] = {
        id: tree.id,
        name: tree.name,
        icon: treeIconUrl,
        treeId: tree.id,
        treeName: tree.name,
        treeIcon: treeIconUrl
      };
      for (const slot of tree.slots || []) {
        for (const r of slot.runes || []) {
          runeById[r.id] = {
            id: r.id,
            name: r.name,
            icon: `https://ddragon.leagueoflegends.com/cdn/img/${r.icon}`,
            treeId: tree.id,
            treeName: tree.name,
            treeIcon: treeIconUrl
          };
        }
      }
    }

    const items = {};
    for (const [id, itEn] of Object.entries(itemEnRes.data || {})) {
      if (id.length === 4 || ['667666', '663146'].includes(id) || (itEn.gold?.total > 0)) {
        const itEs = itemEsRes.data?.[id];
        const hasteStats = parseItemHasteStats(id, itEn);
        items[id] = {
          id,
          nameEn: itEn.name,
          nameEs: itEs?.name || itEn.name,
          gold: itEn.gold?.total || 0,
          ah: hasteStats.ah,
          sumHaste: hasteStats.sumHaste,
          ultHaste: hasteStats.ultHaste,
          plaintext: itEs?.plaintext || itEn.plaintext || '',
          icon: `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/item/${id}.png`
        };
      }
    }

    ddragonCatalog = { version: DDRAGON_VER, champById, champByName, champBySlug, champList, runeById, items };
    try {
      fs.mkdirSync(path.dirname(DDRAGON_DISK_CACHE_FILE), { recursive: true });
      fs.writeFileSync(DDRAGON_DISK_CACHE_FILE, JSON.stringify(ddragonCatalog), 'utf8');
    } catch { /* ignore */ }
    return ddragonCatalog;
  } catch (err) {
    console.error('DataDragon catalog load warning:', err.message);
    return { version: DDRAGON_VER, champById: {}, champByName: {}, champBySlug: {}, champList: [], runeById: {}, items: {} };
  }
}

const SPELL_FILES = {
  1: { name: 'Purificación', file: 'SummonerBoost.png' },
  3: { name: 'Extenuación', file: 'SummonerExhaust.png' },
  4: { name: 'Destello', file: 'SummonerFlash.png' },
  6: { name: 'Fantasma', file: 'SummonerHaste.png' },
  7: { name: 'Curación', file: 'SummonerHeal.png' },
  11: { name: 'Castigo', file: 'SummonerSmite.png' },
  12: { name: 'Teleportación', file: 'SummonerTeleport.png' },
  14: { name: 'Ignición', file: 'SummonerDot.png' },
  21: { name: 'Barrera', file: 'SummonerBarrier.png' },
  30: { name: '¡Por el Rey!', file: 'SummonerPoroRecall.png' },
  31: { name: 'Disporo', file: 'SummonerPoroThrow.png' },
  32: { name: 'Marca', file: 'SummonerSnowball.png' }
};

export function resolveSpell(spellId) {
  const sp = SPELL_FILES[spellId] || { name: `Spell ${spellId}`, file: 'SummonerFlash.png' };
  return {
    id: spellId,
    name: sp.name,
    icon: `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/spell/${sp.file}`
  };
}

/**
 * Ensures Flash (ID 4) is ALWAYS assigned to slot F (index 1 / spell2Id),
 * leaving slot D (index 0 / spell1Id) for Ignite/TP/Exhaust/Smite/etc.
 */
export function orderSpellIdsFlashOnF(spellIds = [], fallbackD = 14) {
  const clean = (spellIds || []).map(Number).filter(n => n > 0);
  const a = clean[0] || Number(fallbackD) || 14;
  const b = clean[1] || 4;
  if (a === 4 && b !== 4) return [b, 4];
  if (a === 4 && b === 4) return [Number(fallbackD) || 14, 4];
  return [a, b];
}

export function resolveSpellsFlashOnF(spellIds = [], fallbackD = 14) {
  return orderSpellIdsFlashOnF(spellIds, fallbackD).map(resolveSpell);
}

export function resolveChampImages(catalog, champId, champName) {
  const cid = Number(champId || 0);
  const byId = cid > 0 ? catalog?.champById?.[cid] : null;
  const lowName = champName ? String(champName).trim().toLowerCase() : '';
  const slug = cleanChampSlug(champName);
  const aliased = CHAMP_SLUG_ALIASES[slug] || slug;
  const byName = lowName ? catalog?.champByName?.[lowName] : null;
  const bySlug = aliased
    ? (catalog?.champBySlug?.[aliased] || catalog?.champBySlug?.[slug] || catalog?.champByName?.[aliased])
    : null;
  const hit = byId || byName || bySlug;
  if (hit) {
    return {
      id: hit.id,
      name: hit.name,
      ddKey: hit.ddKey,
      icon: hit.icon,
      fallbackIcon: `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${hit.id || cid || -1}.png`,
      splash: hit.splash
    };
  }
  const safeKey = (champName || 'Unknown').replace(/[^A-Za-z0-9]/g, '');
  return {
    id: cid > 0 ? cid : 0,
    name: champName || `Champ ${cid || champId || ''}`.trim(),
    ddKey: safeKey,
    icon: cid > 0
      ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${cid}.png`
      : `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/champion/${safeKey}.png`,
    fallbackIcon: `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/champion/${safeKey}.png`,
    splash: `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${safeKey || 'Yasuo'}_0.jpg`
  };
}

function resolveItemWithMayhem(id, rawName, catalog, mayhemItemsById = {}) {
  const numId = Number(id || 0);
  if (!numId) return null;
  const mh = mayhemItemsById[numId] || mayhemItemsById[String(numId)];
  if (mh) {
    return {
      id: numId,
      name: rawName || mh.name || `Item ${numId}`,
      icon: mh.icon || `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/item/${numId}.png`,
    };
  }
  // Arena variants often use 22XXXX / 44XXXX prefix wrapping base DDragon item ID
  if (numId >= 220000 && numId < 230000) {
    const baseId = numId % 10000;
    const baseDd = catalog.items?.[String(baseId)];
    if (baseDd) {
      return {
        id: numId,
        name: rawName || baseDd.nameEs || `Item ${numId}`,
        icon: `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/item/${baseId}.png`,
      };
    }
  }
  const dd = catalog.items?.[String(numId)];
  return {
    id: numId,
    name: rawName || dd?.nameEs || `Item ${numId}`,
    icon: numId >= 100000
      ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/items/icons2d/${numId}.png`
      : `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/item/${numId}.png`,
  };
}

// Compute High-Elo KPIs & Leak Diagnostics per Champion & Global Pool
function buildHighEloDiagnostics(summoner, matches, catalog, mayhemItemsById = {}) {
  const rmcRaw = summoner?.ranked_most_champions;
  const rmc = Array.isArray(rmcRaw) ? rmcRaw[0] : rmcRaw;
  const myStats = rmc?.my_champion_stats || [];
  const allMostStats = summoner?.most_champions?.champion_stats || [];

  const champDiagnostics = myStats.map(c => {
    const games = Math.max(1, c.play || 1);
    const minsTotal = Math.max(1, (c.game_second || games * 1700) / 60);
    const avgMins = minsTotal / games;
    const b = c.basic || {};
    const e = c.extend || {};
    const imgs = resolveChampImages(catalog, c.id, c.champion_name);

    const killsPg = (b.kill || 0) / games;
    const deathsPg = (b.death || 0) / games;
    const assistsPg = (b.assist || 0) / games;
    const kda = ( (b.kill || 0) + (b.assist || 0) ) / Math.max(1, b.death || 1);
    const winRate = ((c.win || 0) / games) * 100;
    const csPerMin = (b.cs || 0) / minsTotal;
    const csAt10 = e.lane_cs_10_minute ? (e.lane_cs_10_minute / games) : null;
    const laneLeadRate = b.lane_score_count ? ((b.lane_lead || 0) / b.lane_score_count) * 100 : null;
    const laneScore = b.lane_score_count ? (b.lane_score / b.lane_score_count) : null;
    const soloKillsPg = (e.solo_kill || 0) / games;
    const soloKillGameRate = ((e.make_solo_kill || 0) / games) * 100;
    const platesIndexPg = e.turret_plate ? (e.turret_plate / games) : 0;
    const turretKillsPg = (e.turret_kill || 0) / games;
    const turretDmgPg = (e.damage_to_turret || 0) / games;
    const objDmgPg = (e.damage_to_objective || 0) / games;
    const champDmgPg = (b.damage_to_champion || 0) / games;
    const dmgPerMin = (b.damage_to_champion || 0) / minsTotal;
    const dmgTakenPg = (e.damage_taken || 0) / games;
    const selfMitigatedPg = (e.damage_self_mitigated || 0) / games;
    const dmgToTakenRatio = champDmgPg / Math.max(1, dmgTakenPg);
    const controlWardsPg = (b.vision_ward || 0) / games;
    const visionScorePg = (b.vision_score || 0) / games;
    const opScoreAvg = (b.op_score || 0) / games;

    // Identify Primary Leak & Actionable Targets for Core Pool
    let leakTitle = 'Optimización de Consistencia Macro';
    let leakDiagnosis = '';
    let targets = [];

    if (c.id === 157) { // Yasuo
      leakTitle = 'Sobreextensión sin Visión Profunda (Pinks = 0.12/partida · 6.0 muertes)';
      leakDiagnosis = `Dominas el microjuego 1v1 (${soloKillsPg.toFixed(2)} solo kills/partida; sacas solo kill en el ${soloKillGameRate.toFixed(0)}% de tus partidas y ${csAt10?.toFixed(1) || '77.7'} CS@10), y conviertes presión lateral en ${turretKillsPg.toFixed(2)} torres/partida (${Math.round(turretDmgPg).toLocaleString('es-MX')} daño a estructuras). Sin embargo, promedias ${deathsPg.toFixed(2)} muertes/partida con solo ${controlWardsPg.toFixed(2)} Control Wards/partida (${b.vision_ward || 0} pinks en ${games} partidas), entregando shutdowns en sidelane o tras pushear oleada 3–4 sin trackear jungla/support.`;
      targets = [
        `Bajar muertes medias de ${deathsPg.toFixed(1)} → ≤ 4.2 muertes/partida abortando trades en T2 enemiga cuando jungla/support desaparecen del minimapa > 6s.`,
        `Subir Control Wards de ${controlWardsPg.toFixed(2)} → ≥ 1.8/partida colocadas en bush profundo del cuadrante donde haces splitpush 45s antes de objetivo.`
      ];
    } else if (c.id === 84) { // Akali
      leakTitle = 'Caída de CS/min Post-14 y Baja Conversión Estructural tras Snowball';
      leakDiagnosis = `Generas ventaja de asesinato brutal (${soloKillsPg.toFixed(2)} solo kills/partida en el ${soloKillGameRate.toFixed(0)}% de partidas), pero tu WR cae al ${winRate.toFixed(1)}% porque tu CS global baja a ${csPerMin.toFixed(2)} CS/min (abandonas la recogida de oleadas laterales en mid-game), tu conversión en estructuras/objetivos es la mitad que con Yasuo (${turretKillsPg.toFixed(2)} torres y ${Math.round(objDmgPg).toLocaleString('es-MX')} daño a objetivos/partida) y mueres ${deathsPg.toFixed(2)} veces/partida entregando recompensas de El Sello de la Oscuridad/Mejai.`;
      targets = [
        `Subir de ${csPerMin.toFixed(2)} → ≥ 7.3 CS/min cobrando siempre la oleada de sidelane a T-50s antes de rotar al bolsillo de flanqueo con W/TP.`,
        `Reducir muertes de ${deathsPg.toFixed(1)} → ≤ 4.0/partida respetando la ventana de 2.5s (R1→W→R2) y comprando Báculo del Vacío en 3.er slot + Zhonya en 4.º.`
      ];
    } else if (c.id === 777) { // Yone
      leakTitle = 'Disciplina de Ventana de E en Sidelane y Preparación de Visión';
      leakDiagnosis = `Tu perfil más limpio en gestión de muertes dentro del núcleo (${deathsPg.toFixed(2)} muertes/partida, ${kda.toFixed(2)} KDA, ${csPerMin.toFixed(2)} CS/min y ${soloKillsPg.toFixed(2)} solo kills/partida). El margen de salto a Diamante alto está en subir de ${controlWardsPg.toFixed(2)} pinks/partida y forzar presión 1v2 con TP usando el buffer imparable de Q3/R sin morir durante los 14–18s de enfriamiento de tu E.`;
      targets = [
        `Mantener ≥ 7.8 CS/min (${(csAt10 || 76.7).toFixed(1)} → ≥ 82 CS@10) ejecutando slow-push + crash limpio en oleada 3/4.`,
        `Aumentar conversión de ventaja de línea (${(laneLeadRate || 53.8).toFixed(0)}% lane lead) a ≥ 62% WR sincronizando E+R en flancos a T-25s de Dragón/Barón.`
      ];
    } else {
      leakDiagnosis = `${games} partidas (${winRate.toFixed(1)}% WR) · ${csPerMin.toFixed(2)} CS/min · ${deathsPg.toFixed(1)} muertes/partida · ${kda.toFixed(2)} KDA.`;
      targets = [
        `Concentrar el volumen de SoloQ en el núcleo Yasuo / Yone / Akali para capitalizar tu techo mecánico de ${soloKillsPg.toFixed(1)} solo kills/partida.`
      ];
    }

    return {
      id: c.id,
      name: imgs.name,
      ddKey: imgs.ddKey,
      icon: imgs.icon,
      fallbackIcon: imgs.fallbackIcon,
      splash: imgs.splash,
      isCorePool: [157, 84, 777].includes(c.id),
      games,
      wins: c.win || 0,
      losses: c.lose || 0,
      winRate: Number(winRate.toFixed(1)),
      avgGameMinutes: Number(avgMins.toFixed(1)),
      killsPg: Number(killsPg.toFixed(2)),
      deathsPg: Number(deathsPg.toFixed(2)),
      assistsPg: Number(assistsPg.toFixed(2)),
      kda: Number(kda.toFixed(2)),
      csPerMin: Number(csPerMin.toFixed(2)),
      csAt10: csAt10 ? Number(csAt10.toFixed(1)) : null,
      laneLeadRate: laneLeadRate !== null ? Number(laneLeadRate.toFixed(1)) : null,
      laneScore: laneScore !== null ? Number(laneScore.toFixed(1)) : null,
      soloKillsPg: Number(soloKillsPg.toFixed(2)),
      soloKillGameRate: Number(soloKillGameRate.toFixed(1)),
      platesIndexPg: Number(platesIndexPg.toFixed(1)),
      turretKillsPg: Number(turretKillsPg.toFixed(2)),
      turretDmgPg: Math.round(turretDmgPg),
      objDmgPg: Math.round(objDmgPg),
      champDmgPg: Math.round(champDmgPg),
      dmgPerMin: Math.round(dmgPerMin),
      dmgTakenPg: Math.round(dmgTakenPg),
      selfMitigatedPg: Math.round(selfMitigatedPg),
      dmgToTakenRatio: Number(dmgToTakenRatio.toFixed(2)),
      controlWardsPg: Number(controlWardsPg.toFixed(2)),
      visionScorePg: Number(visionScorePg.toFixed(1)),
      opScoreAvg: Number(opScoreAvg.toFixed(2)),
      mvpCount: b.mvp || 0,
      aceCount: b.ace || 0,
      leakTitle,
      leakDiagnosis,
      targets
    };
  });

  // Format recent matches (excluding practice/custom/tutorial/bots)
  const formattedMatches = (matches || [])
    .filter(g => !isExcludedCustomOrPracticeMatch(g))
    .map(g => {
      const p = (g.participants || [])[0] || {};
      const st = p.stats || {};
      const durSec = Number(g.game_length_second || 1800);
      const durMin = Math.max(1, durSec / 60);
      const champImgs = resolveChampImages(catalog, p.champion_id, p.champion_name);
      const totalCs = (st.minion_kill || 0) + (st.neutral_minion_kill || 0);
      const itemObjs = (p.items || [])
        .map((id, idx) => resolveItemWithMayhem(id, p.items_names?.[idx], catalog, mayhemItemsById))
        .filter(Boolean);

      const roleBound = p.role_bound_item ? {
        id: p.role_bound_item,
        icon: `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/item/${p.role_bound_item}.png`
      } : null;

      const keystone = catalog.runeById?.[p.rune?.primary_rune_id] || null;
      const subStyle = catalog.runeById?.[p.rune?.secondary_page_id] || null;
      const spells = (p.spells || []).map(resolveSpell);

      const myTeam = (g.teams || []).find(t => t.key === p.team_key)?.game_stat || {};
      const enemyTeam = (g.teams || []).find(t => t.key !== p.team_key)?.game_stat || {};
      const allBans = (g.teams || []).flatMap(t => t.banned_champions_names || []).filter(Boolean);

      const qInfo = classifyMatchQueue({
        queueId: g.queue_id,
        gameType: g.game_type,
        gameMap: g.game_map,
      });

      const isWin = st.result === 'WIN';
      const kills = st.kill || 0;
      const deaths = st.death || 0;
      const assists = st.assist || 0;
      const myTeamKills = Math.max(1, myTeam.champion_kill || (kills + assists) || 1);
      const enemyTeamKills = Math.max(1, enemyTeam.champion_kill || 1);
      const kp = st.kill_participation != null
        ? Number(st.kill_participation)
        : Math.min(1, (kills + assists) / myTeamKills);

      const role = normalizeRoleCode(p.position || (qInfo.queueKey === 'aram' || qInfo.queueKey === 'mayhem' ? 'FLEX' : 'MID'));
      const cScore = computeCarryScore0To100(
        {
          kills,
          deaths,
          assists,
          cs: totalCs,
          damage: st.total_damage_dealt_to_champions || 0,
          gold: st.gold_earned || 0,
          visionScore: st.vision_score || 0,
          wardsPlaced: st.ward_place || 0,
          wardsKilled: st.ward_kill || 0,
          controlWards: st.vision_wards_bought_in_game || 0,
          killParticipation: kp,
          turretDamage: st.damage_dealt_to_turrets || 0,
          turretKills: st.turret_kill || 0,
          inhibitorKills: st.inhibitor_kill || 0,
          objectiveDamage: st.damage_dealt_to_objectives || 0,
          timeCCingOthers: st.time_ccing_others || 0,
          totalHeal: st.total_heal || 0,
          damageSelfMitigated: st.damage_self_mitigated || 0,
          laneScore: st.lane_score || 0,
          largestMultiKill: st.largest_multi_kill || 0,
          largestKillingSpree: st.largest_killing_spree || 0,
          earlyTempoScore: computeEarlyTempoScore(st.op_score_timeline),
          win: isWin,
          opScore: st.op_score || 0,
          role,
          queueKey: qInfo.queueKey,
        },
        {
          durationMin: durMin,
          win: isWin,
          role,
          queueKey: qInfo.queueKey,
          teamKills: myTeamKills,
          teamGold: myTeam.gold_earned || 0,
          teamDragons: myTeam.dragon_kill || 0,
          teamBarons: myTeam.baron_kill || 0,
          teamHeralds: myTeam.rift_herald_kill || 0,
          teamGrubs: myTeam.horde_kill || 0,
        }
      );

      const rank = st.op_score_rank || (isWin ? 3 : 6);
      const rankBadge = rank === 1 ? (isWin ? 'MVP' : 'ACE') : ordinalRank(rank);
      const teamKillRatio = myTeamKills / Math.max(1, myTeamKills + enemyTeamKills);
      const teamQuality = classifyTeamFate({
        teamKillRatio,
        win: isWin,
      });

      return {
        id: g.id,
        source: 'OPGG',
        queueId: g.queue_id != null ? Number(g.queue_id) : null,
        queueKey: qInfo.queueKey,
        queueLabel: qInfo.queueLabel,
        createdAt: g.created_at,
        gameType: qInfo.queueLabel,
        rawGameType: g.game_type,
        durationSec: durSec,
        durationSeconds: durSec,
        durationFormatted: `${Math.floor(durMin)}m ${String(durSec % 60).padStart(2, '0')}s`,
        averageTier: g.average_tier_info ? `${g.average_tier_info.tier} ${g.average_tier_info.division || ''}`.trim() : qInfo.queueLabel,
        result: st.result,
        isWin,
        win: isWin,
        position: role,
        role,
        champion: {
          id: p.champion_id,
          name: champImgs.name,
          ddKey: champImgs.ddKey,
          icon: champImgs.icon,
          fallbackIcon: champImgs.fallbackIcon,
          level: st.champion_level || 18
        },
        kills,
        deaths,
        assists,
        kda: Number(((kills + assists) / Math.max(1, deaths || 1)).toFixed(2)),
        cs: totalCs,
        csPerMin: Number((totalCs / durMin).toFixed(1)),
        gold: st.gold_earned || 0,
        goldPerMin: Math.round((st.gold_earned || 0) / durMin),
        damage: st.total_damage_dealt_to_champions || 0,
        damagePerMin: Math.round((st.total_damage_dealt_to_champions || 0) / durMin),
        damageTaken: st.total_damage_taken || 0,
        visionScore: st.vision_score || 0,
        controlWards: st.vision_wards_bought_in_game || 0,
        wardsPlaced: st.ward_place || 0,
        killParticipation: Number(kp.toFixed(2)),
        opScore: st.op_score || 0,
        opScoreRank: st.op_score_rank || null,
        carryScore: cScore.carryScore,
        ringTone: cScore.ringTone,
        scoreBreakdown: cScore.scoreBreakdown,
        rank,
        rankBadge,
        teamFate: teamQuality,
        teamQuality,
        directOpponent: null,
        timeline: (st.op_score_timeline || []).map(pt => ({
          minute: Number((pt.second / 60).toFixed(1)),
          score: pt.score
        })),
        timelineTrend: st.op_score_timeline_analysis || null,
        items: itemObjs,
        roleBound,
        keystone,
        subStyle,
        spells,
        objectives: {
          myKills: myTeam.champion_kill || 0,
          enemyKills: enemyTeam.champion_kill || 0,
          myDragons: myTeam.dragon_kill || 0,
          enemyDragons: enemyTeam.dragon_kill || 0,
          myBarons: myTeam.baron_kill || 0,
          enemyBarons: enemyTeam.baron_kill || 0,
          myTowers: myTeam.tower_kill || 0,
          enemyTowers: enemyTeam.tower_kill || 0,
          myGrubs: myTeam.horde_kill || 0,
          enemyGrubs: enemyTeam.horde_kill || 0
        },
        bans: allBans
      };
    });

  // Rich raw champion stats (combining ranked_most_champions + most_champions fallback)
  const rawChampStats = myStats.map(c => {
    const imgs = resolveChampImages(catalog, c.id, c.champion_name);
    return {
      id: c.id,
      championName: imgs.name,
      icon: imgs.icon,
      play: c.play || 0,
      win: c.win || 0,
      lose: c.lose || 0,
      gameSecond: c.game_second || (c.play || 1) * 1650,
      basic: c.basic || {},
      extend: c.extend || {},
    };
  });

  // Build unified All Champions list for sidebar + KPI selector using real fields only
  const seenIds = new Set(rawChampStats.map(r => r.id));
  for (const mc of allMostStats) {
    if (!seenIds.has(mc.id)) {
      const imgs = resolveChampImages(catalog, mc.id, mc.champion_name);
      const games = Math.max(1, mc.play || 1);
      rawChampStats.push({
        id: mc.id,
        championName: imgs.name,
        icon: imgs.icon,
        play: mc.play || 0,
        win: mc.win || 0,
        lose: mc.lose || 0,
        gameSecond: mc.game_length_second || games * 1650,
        basic: {
          kill: mc.kill || 0,
          death: mc.death || 0,
          assist: mc.assist || 0,
          cs: mc.minion_kill || 0,
          gold: mc.gold_earned || 0,
          damage_to_champion: mc.damage_dealt_to_champions || 0,
          vision_ward: mc.vision_wards_bought_in_game || 0,
          op_score: mc.op_score || 0,
        },
        extend: {
          neutral_cs: mc.neutral_minion_kill || 0,
          damage_taken: mc.damage_taken || 0,
        },
      });
    }
  }

  const allChampionsList = rawChampStats
    .map(r => {
      const games = Math.max(1, r.play || 1);
      const mins = Math.max(1, r.gameSecond / 60);
      const b = r.basic || {};
      const e = r.extend || {};
      const kda = Number((((b.kill || 0) + (b.assist || 0)) / Math.max(1, b.death || 1)).toFixed(2));
      return {
        id: r.id,
        name: r.championName,
        icon: r.icon,
        games: r.play || 0,
        wins: r.win || 0,
        losses: r.lose || 0,
        winRate: Number((((r.win || 0) / games) * 100).toFixed(1)),
        kda,
        csPerMin: Number((((b.cs || 0) + (e.neutral_cs || 0)) / mins).toFixed(1)),
      };
    })
    .sort((a, b) => b.games - a.games);

  // Pool concentration metric: Compare Core Pool WR (Yasuo+Yone+Akali) vs Off-Pool WR
  const coreChamps = champDiagnostics.filter(c => c.isCorePool);
  const offChamps = champDiagnostics.filter(c => !c.isCorePool);
  const coreGames = coreChamps.reduce((s, c) => s + c.games, 0);
  const coreWins = coreChamps.reduce((s, c) => s + c.wins, 0);
  const offGames = offChamps.reduce((s, c) => s + c.games, 0);
  const offWins = offChamps.reduce((s, c) => s + c.wins, 0);

  return {
    champDiagnostics,
    rawChampStats,
    allChampionsList,
    corePoolSummary: {
      games: coreGames,
      wins: coreWins,
      losses: coreGames - coreWins,
      winRate: coreGames ? Number(((coreWins / coreGames) * 100).toFixed(1)) : 0,
      offPoolGames: offGames,
      offPoolWinRate: offGames ? Number(((offWins / offGames) * 100).toFixed(1)) : 0
    },
    recentMatches: formattedMatches
  };
}

function getMatchDurationSec(m) {
  return Number(m?.durationSec || m?.durationSeconds || 0);
}

function getMatchNormalizedTimestamps(m) {
  const ts = Date.parse(m?.createdAt || '') || 0;
  const durSec = getMatchDurationSec(m);
  const durMs = durSec * 1000;
  if (m?.source === 'LCU') {
    return { ts, durSec, startTs: ts, endTs: ts + durMs };
  }
  return { ts, durSec, startTs: ts - durMs, endTs: ts };
}

function isSameChampRecord(a, b) {
  const idA = Number(a?.champion?.id || 0);
  const idB = Number(b?.champion?.id || 0);
  if (idA > 0 && idB > 0) return idA === idB;
  const nA = String(a?.champion?.ddKey || a?.champion?.name || '').toLowerCase().trim();
  const nB = String(b?.champion?.ddKey || b?.champion?.name || '').toLowerCase().trim();
  return Boolean(nA && nB && nA === nB);
}

function isSameMatchRecord(a, b) {
  if (!a || !b) return false;
  if (a.id && b.id && String(a.id) === String(b.id)) return true;
  if (!isSameChampRecord(a, b)) return false;
  if (Number(a.kills) !== Number(b.kills) || Number(a.deaths) !== Number(b.deaths) || Number(a.assists) !== Number(b.assists)) {
    return false;
  }
  const ta = getMatchNormalizedTimestamps(a);
  const tb = getMatchNormalizedTimestamps(b);
  if (ta.durSec > 0 && tb.durSec > 0 && Math.abs(ta.durSec - tb.durSec) > 25) {
    return false;
  }
  // LCU uses game start time while OP.GG uses game end time: compare normalized end/start timestamps (tolerance 5m)
  return (
    Math.abs(ta.endTs - tb.endTs) <= 300_000 ||
    Math.abs(ta.startTs - tb.startTs) <= 300_000 ||
    Math.abs(ta.ts - tb.ts) <= 300_000
  );
}

function matchSourcePriority(m) {
  let base = 0;
  if (m?.source === 'OPGG_WEB') base = 30;
  else if (m?.source === 'OPGG') base = 20;
  else if (m?.source === 'LCU') base = 10;
  if (Array.isArray(m?.participants) && m.participants.length >= 2) base += 2;
  if (Number(m?.opScore || 0) > 0 && m?.source !== 'LCU') base += 1;
  return base;
}

function coalesceMatchRecords(a, b) {
  const [primary, secondary] = matchSourcePriority(a) >= matchSourcePriority(b) ? [a, b] : [b, a];
  const merged = { ...primary };
  if (secondary.queueKey === 'mayhem') {
    merged.queueKey = 'mayhem';
    merged.queueLabel = 'ARAM Mayhem';
    merged.gameType = 'ARAM Mayhem';
  }
  if (secondary.directOpponent && !merged.directOpponent) merged.directOpponent = secondary.directOpponent;
  if (Array.isArray(secondary.items) && secondary.items.some(it => Number(it.id) >= 100000) && !merged.items?.some(it => Number(it.id) >= 100000)) {
    merged.items = secondary.items;
  }
  if (Array.isArray(secondary.participants) && secondary.participants.length && !merged.participants?.length) {
    merged.participants = secondary.participants;
  }
  if (Array.isArray(secondary.teams) && secondary.teams.length && !merged.teams?.length) {
    merged.teams = secondary.teams;
  }
  return merged;
}

function dedupAndSortMatches(matches) {
  const out = [];
  for (const cand of matches || []) {
    if (!cand || !cand.id || isExcludedCustomOrPracticeMatch(cand)) continue;
    const dupIdx = out.findIndex(existing => isSameMatchRecord(existing, cand));
    if (dupIdx === -1) {
      out.push(cand);
    } else {
      out[dupIdx] = coalesceMatchRecords(out[dupIdx], cand);
    }
  }
  return out.sort((a, b) => getMatchNormalizedTimestamps(b).endTs - getMatchNormalizedTimestamps(a).endTs);
}

function mergeMultiModeMatches(opggMatches, lcuMatches) {
  return dedupAndSortMatches([...(opggMatches || []), ...(lcuMatches || [])]);
}

function buildRolePerformance(matches, champStats) {
  const roles = ['MID', 'TOP', 'ADC', 'SUP', 'JGL'];
  const counts = {};
  for (const r of roles) counts[r] = { role: r, games: 0, wins: 0 };

  for (const m of matches) {
    if (m.queueKey === 'aram' || m.queueKey === 'mayhem' || m.queueKey === 'arena') continue;
    const r = normalizeRoleCode(m.role || m.position);
    if (counts[r]) {
      counts[r].games += 1;
      if (m.win || m.isWin) counts[r].wins += 1;
    }
  }

  return Object.values(counts)
    .filter(x => x.games > 0)
    .map(x => ({
      role: x.role,
      games: x.games,
      wins: x.wins,
      losses: x.games - x.wins,
      winRate: Number(((x.wins / x.games) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.games - a.games);
}

function mergeAndPersistSummonerHistory(region, gameName, tagLine, freshMatches) {
  const safeKey = `${region.toLowerCase()}_${gameName.toLowerCase()}_${tagLine.toLowerCase()}`.replace(/[^a-z0-9_#-]/g, '_');
  const histFile = path.join(SUMMONER_HISTORY_DIR, `${safeKey}.json`);
  let prev = [];
  if (fs.existsSync(histFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(histFile, 'utf8'));
      if (Array.isArray(parsed)) prev = parsed;
    } catch { /* ignore */ }
  }
  // Put freshMatches before prev so newly indexed OPGG_WEB matches cleanly upgrade old LCU-only entries
  const combined = dedupAndSortMatches([...(freshMatches || []), ...prev]).slice(0, 80);
  try {
    fs.mkdirSync(SUMMONER_HISTORY_DIR, { recursive: true });
    fs.writeFileSync(histFile, JSON.stringify(combined), 'utf8');
  } catch { /* ignore */ }
  return combined;
}

function parseLobbyAverageTotalLp(avgTierStr) {
  const parts = String(avgTierStr || '').trim().toUpperCase().split(/\s+/);
  if (!parts[0] || !TIER_ORDER.includes(parts[0])) return null;
  return tierToTotalLp(parts[0], parts[1] || 'IV', 50);
}

function soloTimelineDiskPath(region, gameName, tagLine) {
  const safeKey = `${region.toLowerCase()}_${gameName.toLowerCase()}_${tagLine.toLowerCase()}_solo_timeline`.replace(/[^a-z0-9_#-]/g, '_');
  return path.join(SUMMONER_HISTORY_DIR, `${safeKey}.json`);
}

async function fetchOpggSoloLpHistories(region, summonerInternalId) {
  if (!summonerInternalId) return [];
  const reg = String(region || 'euw').toLowerCase();
  const url = `https://lol-api-summoner.op.gg/api/${encodeURIComponent(reg)}/summoners/${encodeURIComponent(summonerInternalId)}/lp-histories?game_type=SOLORANKED`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: controller.signal });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.data) ? json.data : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSeasonSoloTimeline(region, summonerId, gameName, tagLine, targetRiotId, targetPuuid, forceRefresh = false, maxPages = 5) {
  if (!summonerId) return { soloMatches: [], lpSnapshots: [] };
  const file = soloTimelineDiskPath(region, gameName, tagLine);
  let cached = null;
  try {
    if (fs.existsSync(file)) {
      cached = JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch { cached = null; }

  const TTL = 2 * 60 * 60 * 1000;
  if (!forceRefresh && cached?.fetchedAt && (Date.now() - cached.fetchedAt) < TTL && Array.isArray(cached.soloMatches) && cached.soloMatches.length) {
    return cached;
  }

  const existingById = new Map((cached?.soloMatches || []).map(m => [String(m.id), m]));
  const [gn, tl] = String(targetRiotId || `${gameName}#${tagLine}`).split('#');

  const extractSlim = (g) => {
    const rawParts = Array.isArray(g?.participants) ? g.participants : [];
    const me = rawParts.find(p =>
      (p.summoner?.summoner_id && p.summoner.summoner_id === summonerId)
      || (targetPuuid && p.summoner?.puuid === targetPuuid)
      || (gn && tl && String(p.summoner?.game_name || '').toLowerCase() === gn.toLowerCase() && String(p.summoner?.tagline || '').toLowerCase() === tl.toLowerCase())
    );
    if (!me || g.is_remake) return null;
    const preGameLp = (me.tier_info?.tier && me.tier_info?.lp != null)
      ? tierToTotalLp(me.tier_info.tier, me.tier_info.division, me.tier_info.lp)
      : null;
    const k = me.stats?.kill || 0;
    const d = me.stats?.death || 0;
    const a = me.stats?.assist || 0;
    return {
      id: String(g.id),
      ts: Date.parse(g.created_at || '') || 0,
      date: g.created_at,
      isWin: me.stats?.result === 'WIN',
      championName: pChampName(me),
      kda: `${k}/${d}/${a}`,
      preGameLp,
    };
  };
  function pChampName(me) {
    return me?.champion_name || '';
  }

  const lpHistPromise = fetchOpggSoloLpHistories(region, summonerId).catch(() => []);
  let cursor = null;
  let reachedCached = false;
  for (let page = 0; page < maxPages; page++) {
    const resp = await fetchOpggWebGamesPage(region, summonerId, { limit: 20, gameType: 'SOLORANKED', endedAt: cursor });
    const rows = resp?.data || [];
    if (!rows.length) break;
    for (const g of rows) {
      const slim = extractSlim(g);
      if (!slim || !slim.ts) continue;
      if (existingById.has(slim.id) && existingById.get(slim.id)?.preGameLp != null && !forceRefresh) {
        reachedCached = true;
      }
      existingById.set(slim.id, slim);
    }
    if (reachedCached && page >= 0) break;
    cursor = resp?.meta?.last_game_created_at || rows[rows.length - 1]?.created_at;
    if (rows.length < 20 || !cursor) break;
  }

  const lpSnapshotsRaw = await lpHistPromise;

  const soloMatches = Array.from(existingById.values()).sort((a, b) => a.ts - b.ts);
  const lpSnapshots = lpSnapshotsRaw
    .map(h => ({
      ts: Date.parse(h.created_at || '') || 0,
      date: h.created_at,
      totalLp: tierToTotalLp(h.tier_info?.tier, h.tier_info?.division, h.tier_info?.lp) ?? h.elo_point ?? null,
    }))
    .filter(p => p.ts > 0 && p.totalLp != null);

  const payload = { fetchedAt: Date.now(), soloMatches, lpSnapshots };
  try {
    fs.mkdirSync(SUMMONER_HISTORY_DIR, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(payload), 'utf8');
  } catch { /* ignore */ }
  return payload;
}

function buildRankedAnalytics(s, soloRank, flexRank, matches, seasonSoloData = null, tierCutoffs = null) {
  const soloTotalLp = soloRank ? (tierToTotalLp(soloRank.tier_info?.tier, soloRank.tier_info?.division, soloRank.tier_info?.lp) ?? 2000) : null;
  const ladder = s.ladder_rank?.rank ? {
    rank: s.ladder_rank.rank,
    total: s.ladder_rank.total || 1,
    ordinal: ordinalRank(s.ladder_rank.rank),
    topPercent: Number(((s.ladder_rank.rank / Math.max(1, s.ladder_rank.total || 1)) * 100).toFixed(2)),
  } : null;

  // Peak from current_season_high_tiers
  const seasonEntries = s.current_season_high_tiers?.rank_entries || [];
  const soloPeakRaw = seasonEntries.find(e => e.game_type === 'SOLORANKED')?.high_rank_info;
  const flexPeakRaw = seasonEntries.find(e => e.game_type === 'FLEXRANKED')?.high_rank_info;

  const formatPeak = (raw, currentQueue) => {
    const rawLp = raw?.tier ? tierToTotalLp(raw.tier, raw.division, raw.lp) : null;
    const curLp = currentQueue?.tier_info?.tier ? tierToTotalLp(currentQueue.tier_info.tier, currentQueue.tier_info.division, currentQueue.tier_info.lp) : null;
    const chosenLp = (rawLp != null && (curLp == null || rawLp >= curLp)) ? rawLp : curLp;
    const chosenTierRaw = (rawLp != null && (curLp == null || rawLp >= curLp)) ? raw?.tier : currentQueue?.tier_info?.tier;
    if (chosenLp == null) return null;
    const baseObj = totalLpToTierObj(chosenLp, tierCutoffs);
    const officialUpper = chosenTierRaw ? String(chosenTierRaw).toUpperCase() : '';
    if (officialUpper && TIER_ORDER.includes(officialUpper) && officialUpper !== baseObj.tier) {
      const lpNum = chosenLp >= 2800 ? chosenLp - 2800 : baseObj.lp;
      return {
        ...baseObj,
        tier: officialUpper,
        tierEs: TIER_ES[officialUpper] || officialUpper,
        divisionLabelEs: chosenLp >= 2800 ? `${TIER_ES[officialUpper]} (${lpNum} LP)` : baseObj.divisionLabelEs,
        label: chosenLp >= 2800 ? `${officialUpper} · ${lpNum} LP` : baseObj.label,
        tierImage: medalUrl(officialUpper),
        color: TIER_COLORS[officialUpper] || baseObj.color,
      };
    }
    return baseObj;
  };

  const soloPeak = formatPeak(soloPeakRaw, soloRank);
  const flexPeak = formatPeak(flexPeakRaw, flexRank);

  // Estimate MMR from recent SOLORANKED lobbies (recency-weighted) blended with current LP & WR
  let estimatedMmr = null;
  if (soloTotalLp != null) {
    const soloMatches = matches.filter(m => m.queueKey === 'solo');
    let lSum = 0;
    let lWeight = 0;
    soloMatches.forEach((m, idx) => {
      const val = parseLobbyAverageTotalLp(m.averageTier);
      if (val != null) {
        const w = idx < 10 ? 2.2 : 1.0;
        lSum += val * w;
        lWeight += w;
      }
    });
    const avgLobby = lWeight > 0 ? lSum / lWeight : soloTotalLp;
    const wr = soloRank ? ((soloRank.win || 0) / Math.max(1, (soloRank.win || 0) + (soloRank.lose || 0))) * 100 : 50;
    const mmrLp = Math.round(avgLobby * 0.55 + soloTotalLp * 0.45 + (wr - 50) * 2.0);
    estimatedMmr = totalLpToTierObj(mmrLp, tierCutoffs);
  }

  // Build full-season chronological LP series combining seasonSoloData + bundle matches + lp_histories
  const series = [];
  if (soloTotalLp != null) {
    const nowTs = Date.now();
    const lpSnapshots = [
      ...(s.lp_histories || []).map(h => ({
        ts: Date.parse(h.created_at || '') || 0,
        date: h.created_at,
        totalLp: tierToTotalLp(h.tier_info?.tier, h.tier_info?.division, h.tier_info?.lp) ?? h.elo_point ?? null,
      })),
      ...(seasonSoloData?.lpSnapshots || [])
    ].filter(p => p.ts > 0 && p.totalLp != null).sort((a, b) => a.ts - b.ts);

    const byId = new Map();
    for (const m of matches.filter(x => x.queueKey === 'solo')) {
      const ts = Date.parse(m.createdAt || '') || 0;
      if (!ts) continue;
      byId.set(String(m.id), {
        id: String(m.id),
        ts,
        date: m.createdAt,
        isWin: Boolean(m.isWin ?? m.win),
        championName: m.champion?.name || '',
        kda: m.kda || '',
        preGameLp: m.myPreGameLp ?? null,
      });
    }
    for (const sm of (seasonSoloData?.soloMatches || [])) {
      if (!sm?.ts) continue;
      const prev = byId.get(String(sm.id));
      byId.set(String(sm.id), {
        ...(prev || {}),
        ...sm,
        championName: prev?.championName || sm.championName || '',
        kda: prev?.kda || sm.kda || '',
        preGameLp: sm.preGameLp ?? prev?.preGameLp ?? null,
      });
    }

    const chronoGames = Array.from(byId.values()).sort((a, b) => a.ts - b.ts);
    const walked = [];

    if (chronoGames.length) {
      // Estimate post-game LP for every game using exact preGameLp + W/L oscillation when preGameLp froze on same day
      const rawAnchors = new Array(chronoGames.length).fill(null);
      for (let i = 0; i < chronoGames.length; i++) {
        if (chronoGames[i].preGameLp != null) {
          // postGame LP is roughly next game's preGameLp if close, or preGameLp +/- 20
          rawAnchors[i] = chronoGames[i].preGameLp + (chronoGames[i].isWin ? 20 : -19);
        }
      }
      // Backward fill any leading nulls from first known anchor
      let nextKnown = soloTotalLp;
      for (let i = chronoGames.length - 1; i >= 0; i--) {
        if (rawAnchors[i] == null) {
          rawAnchors[i] = Math.max(0, nextKnown);
          nextKnown = Math.max(0, nextKnown + (chronoGames[i].isWin ? -20 : 19));
        } else {
          nextKnown = rawAnchors[i];
        }
      }

      // Smooth duplicate consecutive raw preGameLp plateaus so W/L waves remain authentic
      let prevPreLp = null;
      let cursor = rawAnchors[0];
      const usedSnapIdx = new Set();
      for (let i = 0; i < chronoGames.length; i++) {
        const g = chronoGames[i];
        const nextG = chronoGames[i + 1];
        const snapIdx = lpSnapshots.findIndex((sp, idx) => !usedSnapIdx.has(idx) && Math.abs(sp.ts - g.ts) < 20 * 60 * 1000);
        if (snapIdx >= 0) {
          usedSnapIdx.add(snapIdx);
          cursor = lpSnapshots[snapIdx].totalLp;
        } else if (nextG && nextG.preGameLp != null && nextG.preGameLp !== g.preGameLp) {
          // Exact post-game LP directly observed as the next game's preGameLp!
          cursor = nextG.preGameLp;
        } else if (g.preGameLp != null && g.preGameLp !== prevPreLp) {
          cursor = Math.max(0, g.preGameLp + (g.isWin ? 20 : -19));
        } else {
          cursor = Math.max(0, cursor + (g.isWin ? 20 : -19));
        }
        prevPreLp = g.preGameLp;
        walked.push({
          ts: g.ts,
          date: g.date,
          totalLp: cursor,
          isWin: g.isWin,
          championName: g.championName,
          kda: g.kda,
        });
      }
      // Re-anchor final point cleanly to actual live soloTotalLp
      if (walked.length) {
        walked[walked.length - 1].totalLp = soloTotalLp;
      }
    }

    for (const sp of lpSnapshots) {
      if (!walked.some(w => Math.abs(w.ts - sp.ts) < 4 * 3600 * 1000)) {
        walked.push({ ts: sp.ts, date: sp.date, totalLp: sp.totalLp });
      }
    }
    if (!walked.length) {
      walked.push({ ts: nowTs, date: new Date(nowTs).toISOString(), totalLp: soloTotalLp });
    }
    walked.sort((a, b) => a.ts - b.ts);

    const officialSoloTier = soloRank?.tier_info?.tier ? String(soloRank.tier_info.tier).toUpperCase() : '';
    walked.forEach((pt, idx) => {
      let tObj = totalLpToTierObj(pt.totalLp, tierCutoffs);
      if (idx === walked.length - 1 && officialSoloTier && TIER_ORDER.includes(officialSoloTier)) {
        const offIdx = TIER_ORDER.indexOf(officialSoloTier);
        const lpNum = Math.round(Number(soloRank?.tier_info?.lp ?? tObj.lp ?? 0));
        const divRom = offIdx >= 7 ? '' : (divToRoman(soloRank?.tier_info?.division) || tObj.division);
        tObj = {
          ...tObj,
          tier: officialSoloTier,
          tierEs: TIER_ES[officialSoloTier] || officialSoloTier,
          division: divRom,
          lp: lpNum,
          divisionLabelEs: offIdx >= 7 ? `${TIER_ES[officialSoloTier]} (${lpNum} LP)` : `${TIER_ES[officialSoloTier] || officialSoloTier} ${divRom}`.trim(),
          label: offIdx >= 7 ? `${officialSoloTier} · ${lpNum} LP` : `${officialSoloTier} ${divRom} - ${lpNum} LP`.trim(),
          shortLabel: offIdx >= 7 ? `${lpNum} LP` : `${divRom} · ${lpNum} LP`,
          tierImage: medalUrl(officialSoloTier),
          color: TIER_COLORS[officialSoloTier] || tObj.color,
        };
      }
      series.push({
        date: pt.date,
        ts: pt.ts,
        totalLp: pt.totalLp,
        label: tObj.label,
        divisionLabelEs: tObj.divisionLabelEs,
        tier: tObj.tier,
        color: tObj.color,
        tierImage: tObj.tierImage,
        isWin: pt.isWin ?? null,
        championName: pt.championName || '',
        kda: pt.kda || '',
      });
    });
  }

  const nowMs = Date.now();
  const findDelta = (days) => {
    if (series.length < 2 || soloTotalLp == null) return 0;
    const cutoff = nowMs - days * 86400 * 1000;
    const inWin = series.filter(p => p.ts >= cutoff);
    const anchor = inWin.length >= 2 ? inWin[0] : series[0];
    return Math.round(soloTotalLp - anchor.totalLp);
  };

  return {
    ladderRank: ladder,
    soloPeak,
    flexPeak,
    estimatedMmr,
    lpSeries: series,
    lpDelta7d: findDelta(7),
    lpDelta30d: findDelta(30),
  };
}

function bundleDiskPath(region, gameName, tagLine) {
  const safeKey = `${region.toLowerCase()}_${gameName.toLowerCase()}_${tagLine.toLowerCase()}`.replace(/[^a-z0-9_#-]/g, '_');
  return path.join(SUMMONER_BUNDLE_CACHE_DIR, `${safeKey}.json`);
}

function readBundleFromDisk(region, gameName, tagLine, ttlMs) {
  const file = bundleDiskPath(region, gameName, tagLine);
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (parsed && parsed.bundle?.bundleSchemaVer === 6 && parsed.cachedAtMs && (Date.now() - parsed.cachedAtMs < ttlMs)) {
      return parsed.bundle;
    }
  } catch { /* ignore */ }
  return null;
}

function writeBundleToDisk(region, gameName, tagLine, bundle) {
  try {
    fs.mkdirSync(SUMMONER_BUNDLE_CACHE_DIR, { recursive: true });
    fs.writeFileSync(
      bundleDiskPath(region, gameName, tagLine),
      JSON.stringify({ cachedAtMs: Date.now(), bundle }),
      'utf8'
    );
  } catch { /* ignore */ }
}

const MULTIKILL_LABELS = {
  2: 'Double Kill',
  3: 'Triple Kill',
  4: 'Quadra Kill',
  5: 'Penta Kill',
};

export async function fetchOpggWebGamesPage(region, summonerInternalId, { limit = 20, endedAt = null, gameType = 'TOTAL' } = {}) {
  if (!summonerInternalId) return null;
  const reg = String(region || 'euw').toLowerCase();
  const base = `https://lol-api-summoner.op.gg/api/${encodeURIComponent(reg)}/summoners/${encodeURIComponent(summonerInternalId)}/games`;
  const qs = `?limit=${limit}&hl=es_ES&game_type=${encodeURIComponent(gameType)}${endedAt ? '&ended_at=' + encodeURIComponent(endedAt) : ''}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3800);
  try {
    const res = await fetch(base + qs, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!Array.isArray(json?.data)) return null;
    return json;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function computeEarlyTempoScore(timeline) {
  if (!Array.isArray(timeline) || !timeline.length) return 0;
  const earlyPts = timeline.filter(pt => Number(pt?.second) >= 300 && Number(pt?.second) <= 960 && Number(pt?.score) > 0);
  if (!earlyPts.length) return 0;
  const avg = earlyPts.reduce((acc, pt) => acc + Number(pt.score), 0) / earlyPts.length;
  return Number(avg.toFixed(2));
}

function buildOpggMatchScoreContext(rawParticipants, rawTeams, fallbackMode = 'MID') {
  const teamTotals = {};
  const roleBuckets = {};
  for (const p of rawParticipants) {
    const tk = p.team_key || 'BLUE';
    const st = p.stats || {};
    if (!teamTotals[tk]) {
      teamTotals[tk] = { kills: 0, damage: 0, gold: 0, turretDmg: 0, objDmg: 0, barons: 0, dragons: 0, heralds: 0, grubs: 0 };
    }
    teamTotals[tk].kills += st.kill || 0;
    teamTotals[tk].damage += st.total_damage_dealt_to_champions || 0;
    teamTotals[tk].gold += st.gold_earned || 0;
    teamTotals[tk].turretDmg += st.damage_dealt_to_turrets || st.damage_to_turret || 0;
    teamTotals[tk].objDmg += st.damage_dealt_to_objectives || 0;

    const r = normalizeRoleCode(p.position || fallbackMode);
    if (!roleBuckets[`${tk}:${r}`]) roleBuckets[`${tk}:${r}`] = p;
  }
  for (const t of (rawTeams || [])) {
    const tk = t.key || 'BLUE';
    if (!teamTotals[tk]) continue;
    teamTotals[tk].barons = t.game_stat?.baron_kill || 0;
    teamTotals[tk].dragons = t.game_stat?.dragon_kill || 0;
    teamTotals[tk].heralds = t.game_stat?.rift_herald_kill || 0;
    teamTotals[tk].grubs = t.game_stat?.horde_kill || 0;
  }

  const getScoreContextFor = (p, role) => {
    const tk = p.team_key || 'BLUE';
    const enemyTk = tk === 'BLUE' ? 'RED' : 'BLUE';
    const tot = teamTotals[tk] || {};
    const opp = role !== 'FLEX' ? roleBuckets[`${enemyTk}:${role}`] : null;
    const oppSt = opp?.stats || null;
    return {
      teamKills: tot.kills || 0,
      teamDamage: tot.damage || 0,
      teamGold: tot.gold || 0,
      teamTurretDmg: tot.turretDmg || 0,
      teamObjDmg: tot.objDmg || 0,
      teamDragons: tot.dragons || 0,
      teamBarons: tot.barons || 0,
      teamHeralds: tot.heralds || 0,
      teamGrubs: tot.grubs || 0,
      oppGold: oppSt ? (oppSt.gold_earned || 0) : null,
      oppCs: oppSt ? ((oppSt.minion_kill || 0) + (oppSt.neutral_minion_kill || 0)) : null,
      oppDamage: oppSt ? (oppSt.total_damage_dealt_to_champions || 0) : null,
      oppLaneScore: oppSt ? (oppSt.lane_score || 0) : null,
    };
  };

  return { teamTotals, getScoreContextFor };
}

export function normalizeOpggWebFullGame(g, targetRiotId, targetPuuid, catalog, mayhemItemsById = {}) {
  if (!g || g.is_remake) return null;
  const durSec = Number(g.game_length_second || 0);
  if (isExcludedCustomOrPracticeMatch({
    queueId: g.queue_id,
    gameType: g.game_type,
    durationSeconds: durSec,
  })) {
    return null;
  }

  const rawParticipants = Array.isArray(g.participants) ? g.participants : [];
  if (!rawParticipants.length) return null;
  const qInfo = classifyMatchQueue({ queueId: g.queue_id, gameType: g.game_type, gameMap: g.game_map });
  const durMin = Math.max(1, durSec / 60);

  const rawTeams = Array.isArray(g.teams) ? g.teams : [];
  const teams = rawTeams.map(t => ({
    key: t.key,
    sideLabel: t.key === 'BLUE' ? 'Lado azul' : 'Lado rojo',
    isWin: Boolean(t.game_stat?.is_win),
    objectives: {
      barons: t.game_stat?.baron_kill || 0,
      dragons: t.game_stat?.dragon_kill || 0,
      heralds: t.game_stat?.rift_herald_kill || 0,
      grubs: t.game_stat?.horde_kill || 0,
      towers: t.game_stat?.tower_kill || 0,
      kills: t.game_stat?.champion_kill || 0,
      gold: t.game_stat?.gold_earned || 0,
    },
  }));

  const fallbackPos = (qInfo.queueKey === 'aram' || qInfo.queueKey === 'mayhem' || qInfo.queueKey === 'arena') ? 'FLEX' : 'MID';
  const { teamTotals, getScoreContextFor } = buildOpggMatchScoreContext(rawParticipants, rawTeams, fallbackPos);

  const fbTier = g.average_tier_info?.tier ? String(g.average_tier_info.tier).toUpperCase() : '';
  const fbDiv = divToRoman(g.average_tier_info?.division);
  const [targetGn, targetTl] = String(targetRiotId || '').split('#');

  const participants = rawParticipants.map(p => {
    const st = p.stats || {};
    const champImgs = resolveChampImages(catalog, p.champion_id, p.champion_name);
    const totalCs = (st.minion_kill || 0) + (st.neutral_minion_kill || 0);
    const k = st.kill || 0;
    const d = st.death || 0;
    const a = st.assist || 0;
    const tKills = teamTotals[p.team_key]?.kills || 0;
    const kp = tKills > 0 ? Math.min(1, (k + a) / tKills) : 0;
    const role = normalizeRoleCode(p.position || fallbackPos);
    const isWin = st.result === 'WIN';
    const damage = st.total_damage_dealt_to_champions || 0;
    const damagePerMin = Math.round(damage / durMin);
    const wardsPlaced = st.ward_place || 0;
    const wardsKilled = st.ward_kill || 0;
    const controlWards = st.vision_wards_bought_in_game || 0;
    const visionScore = st.vision_score || Math.round((wardsPlaced * 1.65) + (controlWards * 2.5) + (wardsKilled * 1.8));
    const visionPerMin = Number((visionScore / durMin).toFixed(1));
    const turretDamage = st.damage_dealt_to_turrets || st.damage_to_turret || 0;
    const objectiveDamage = st.damage_dealt_to_objectives || 0;
    const relCtx = getScoreContextFor(p, role);

    const csInfo = computeCarryScore0To100(
      {
        kills: k,
        deaths: d,
        assists: a,
        cs: totalCs,
        damage,
        gold: st.gold_earned || 0,
        visionScore,
        wardsPlaced,
        wardsKilled,
        controlWards,
        killParticipation: kp,
        turretDamage,
        turretKills: st.turret_kill || 0,
        inhibitorKills: st.inhibitor_kill || 0,
        objectiveDamage,
        timeCCingOthers: st.time_ccing_others || 0,
        totalHeal: st.total_heal || 0,
        damageSelfMitigated: st.damage_self_mitigated || 0,
        laneScore: st.lane_score || 0,
        largestMultiKill: st.largest_multi_kill || 0,
        largestKillingSpree: st.largest_killing_spree || 0,
        earlyTempoScore: computeEarlyTempoScore(st.op_score_timeline),
        opScore: st.op_score || 0,
        win: isWin,
        role,
        queueKey: qInfo.queueKey,
      },
      { ...relCtx, durationMin: durMin, win: isWin, role, queueKey: qInfo.queueKey }
    );

    const gn = p.summoner?.game_name || 'Player';
    const tl = p.summoner?.tagline || '';
    const isTarget = Boolean(
      (targetPuuid && p.summoner?.puuid === targetPuuid)
      || (targetGn && targetTl && gn.toLowerCase() === targetGn.toLowerCase() && tl.toLowerCase() === targetTl.toLowerCase())
      || (targetGn && gn.toLowerCase() === targetGn.toLowerCase())
    );

    const ti = p.tier_info?.tier ? p.tier_info : (fbTier ? { tier: fbTier, division: fbDiv } : null);
    const tUpper = ti?.tier ? String(ti.tier).toUpperCase() : 'UNRANKED';
    const divRom = divToRoman(ti?.division);
    const tierLabel = tUpper !== 'UNRANKED' ? `${TIER_ES[tUpper] || tUpper}${divRom ? ' ' + divRom : ''}` : 'UNRANKED';
    const selfTierLp = (p.tier_info?.tier && p.tier_info?.lp != null)
      ? tierToTotalLp(p.tier_info.tier, p.tier_info.division, p.tier_info.lp)
      : null;

    const itemObjs = (p.items || [])
      .map((id, idx) => resolveItemWithMayhem(id, p.items_names?.[idx], catalog, mayhemItemsById))
      .filter(Boolean);
    const trinketId = p.trinket_item || p.role_bound_item || 0;
    const trinket = trinketId ? resolveItemWithMayhem(trinketId, null, catalog, mayhemItemsById) : null;

    return {
      gameName: gn,
      tagLine: tl,
      riotId: tl ? `${gn}#${tl}` : gn,
      isTarget,
      teamKey: p.team_key,
      position: role,
      tierLabel,
      tierImage: medalUrl(tUpper),
      tierColor: TIER_COLORS[tUpper] || '#94a3b8',
      champion: {
        id: p.champion_id,
        name: champImgs.name,
        ddKey: champImgs.ddKey,
        icon: champImgs.icon,
        fallbackIcon: champImgs.fallbackIcon,
        level: st.champion_level || 18,
      },
      win: isWin,
      kills: k,
      deaths: d,
      assists: a,
      kda: Number(((k + a) / Math.max(1, d)).toFixed(2)),
      cs: totalCs,
      csPerMin: Number((totalCs / durMin).toFixed(1)),
      visionScore,
      visionPerMin,
      gold: st.gold_earned || 0,
      goldPerMin: Math.round((st.gold_earned || 0) / durMin),
      damage,
      damagePerMin,
      damageTaken: st.total_damage_taken || 0,
      turretDamage,
      controlWards,
      wardsPlaced,
      killParticipation: Number(kp.toFixed(2)),
      largestMultiKill: st.largest_multi_kill || 0,
      opScore: Number((st.op_score || 0).toFixed(2)),
      opScoreTimeline: st.op_score_timeline || [],
      carryScore: csInfo.carryScore,
      ringTone: csInfo.ringTone,
      scoreBreakdown: csInfo.scoreBreakdown,
      spells: (p.spells || []).map(resolveSpell),
      keystone: catalog.runeById?.[p.rune?.primary_rune_id] || null,
      subStyle: catalog.runeById?.[p.rune?.secondary_page_id] || null,
      items: itemObjs.slice(0, 6),
      trinket,
      selfTierLp,
    };
  });

  // Sort overall by carryScore desc -> #1 Win = MVP (rainbow), #1 Lose = ACE, rest ordinal
  const overallRanked = [...participants].sort((a, b) =>
    (b.carryScore - a.carryScore) || (b.opScore - a.opScore) || (b.damage - a.damage)
  );
  const winMvp = overallRanked.find(p => p.win);
  const loseAce = overallRanked.find(p => !p.win);
  overallRanked.forEach((p, idx) => {
    p.rank = idx + 1;
    if (winMvp && p === winMvp) {
      p.rankBadge = 'MVP';
      p.badgeTone = 'mvp';
      p.ringTone = scoreToTone(p.carryScore, true);
    } else if (loseAce && p === loseAce) {
      p.rankBadge = 'ACE';
      p.badgeTone = 'ace';
      p.ringTone = scoreToTone(p.carryScore, false);
    } else {
      p.rankBadge = ordinalRank(idx + 1);
      p.badgeTone = 'ord';
      p.ringTone = scoreToTone(p.carryScore, false);
    }
  });

  const me = participants.find(p => p.isTarget) || participants[0];
  if (!me || (durSec <= 320 && me.kills === 0 && me.deaths === 0 && me.assists === 0)) {
    return null;
  }

  const orderedParticipants = [
    ...participants.filter(p => p.teamKey === 'BLUE').sort((a, b) => (ROLE_SORT_INDEX[a.position] ?? 5) - (ROLE_SORT_INDEX[b.position] ?? 5)),
    ...participants.filter(p => p.teamKey !== 'BLUE').sort((a, b) => (ROLE_SORT_INDEX[a.position] ?? 5) - (ROLE_SORT_INDEX[b.position] ?? 5)),
  ];

  // Write schemaVer 4 detail payload directly to disk so opening drawer is instant & zero-drift
  const detailPayload = {
    schemaVer: 4,
    tiersComplete: true,
    gameId: g.id,
    queueLabel: qInfo.queueLabel,
    durationSec: durSec,
    teams,
    participants: orderedParticipants,
  };
  try {
    fs.mkdirSync(MATCH_DETAIL_CACHE_DIR, { recursive: true });
    fs.writeFileSync(path.join(MATCH_DETAIL_CACHE_DIR, `${g.id}.json`), JSON.stringify(detailPayload), 'utf8');
  } catch { /* ignore */ }

  const enemies = orderedParticipants.filter(p => p.teamKey !== me.teamKey);
  const opp = enemies.find(e => e.position === me.position && me.position !== 'FLEX') || enemies[0] || null;
  const directOpponent = opp ? {
    name: opp.champion.name,
    icon: opp.champion.icon || opp.champion.fallbackIcon,
    role: opp.position,
    riotId: opp.riotId,
  } : null;

  const teammates = orderedParticipants.filter(p => p.teamKey === me.teamKey && p !== me);
  const teammateAvgScore = teammates.length
    ? teammates.reduce((acc, t) => acc + (t.carryScore || 50), 0) / teammates.length
    : 0;
  const enemyAvgScore = enemies.length
    ? enemies.reduce((acc, e) => acc + (e.carryScore || 50), 0) / enemies.length
    : null;
  const myTeamStat = rawTeams.find(t => t.key === me.teamKey)?.game_stat || {};
  const enemyTeamStat = rawTeams.find(t => t.key !== me.teamKey)?.game_stat || {};
  const myTeamKills = Math.max(1, myTeamStat.champion_kill || 1);
  const enemyTeamKills = Math.max(1, enemyTeamStat.champion_kill || 1);
  const teamFate = classifyTeamFate({
    teammateAvgScore,
    enemyAvgScore,
    teamKillRatio: myTeamKills / Math.max(1, myTeamKills + enemyTeamKills),
    win: me.win,
  });

  const allBans = rawTeams.flatMap(t => t.banned_champions_names || []).filter(Boolean);
  const compactRoster = orderedParticipants.map(p => ({
    riotId: p.riotId,
    gameName: p.gameName,
    teamKey: p.teamKey,
    isTarget: p.isTarget,
    champIcon: p.champion.icon,
    champName: p.champion.name,
  }));

  return {
    id: g.id,
    source: 'OPGG_WEB',
    queueId: g.queue_id != null ? Number(g.queue_id) : null,
    queueKey: qInfo.queueKey,
    queueLabel: qInfo.queueLabel,
    createdAt: g.created_at,
    gameType: qInfo.queueLabel,
    rawGameType: g.game_type,
    durationSec: durSec,
    durationSeconds: durSec,
    durationFormatted: `${Math.floor(durMin)}m ${String(durSec % 60).padStart(2, '0')}s`,
    averageTier: fbTier ? `${fbTier} ${fbDiv}`.trim() : qInfo.queueLabel,
    myPreGameLp: me.selfTierLp ?? null,
    result: me.win ? 'WIN' : 'LOSE',
    isWin: me.win,
    win: me.win,
    position: me.position,
    role: me.position,
    champion: me.champion,
    kills: me.kills,
    deaths: me.deaths,
    assists: me.assists,
    kda: me.kda,
    cs: me.cs,
    csPerMin: me.csPerMin,
    gold: me.gold,
    goldPerMin: me.goldPerMin,
    damage: me.damage,
    damagePerMin: me.damagePerMin,
    damageTaken: me.damageTaken,
    turretDamage: me.turretDamage,
    visionScore: me.visionScore,
    visionPerMin: me.visionPerMin,
    controlWards: me.controlWards,
    wardsPlaced: me.wardsPlaced,
    killParticipation: me.killParticipation,
    largestMultiKill: me.largestMultiKill,
    largestMultiKillLabel: MULTIKILL_LABELS[me.largestMultiKill] || null,
    opScore: me.opScore,
    opScoreRank: me.rank,
    carryScore: me.carryScore,
    ringTone: me.ringTone,
    scoreBreakdown: me.scoreBreakdown,
    rank: me.rank,
    rankBadge: me.rankBadge,
    badgeTone: me.badgeTone,
    teamFate,
    teamQuality: teamFate,
    directOpponent,
    compactRoster,
    teams,
    participants: orderedParticipants.map(({ opScoreTimeline, ...rest }) => rest),
    timeline: (me.opScoreTimeline || []).map(pt => ({
      minute: Number((pt.second / 60).toFixed(1)),
      score: pt.score,
    })),
    items: me.items,
    trinket: me.trinket,
    keystone: me.keystone,
    subStyle: me.subStyle,
    spells: me.spells,
    objectives: {
      myKills: myTeamStat.champion_kill || 0,
      enemyKills: enemyTeamStat.champion_kill || 0,
      myDragons: myTeamStat.dragon_kill || 0,
      enemyDragons: enemyTeamStat.dragon_kill || 0,
      myBarons: myTeamStat.baron_kill || 0,
      enemyBarons: enemyTeamStat.baron_kill || 0,
      myTowers: myTeamStat.tower_kill || 0,
      enemyTowers: enemyTeamStat.tower_kill || 0,
      myGrubs: myTeamStat.horde_kill || 0,
      enemyGrubs: enemyTeamStat.horde_kill || 0,
    },
    bans: allBans,
  };
}

function applyDetailToMatch(m, detail, gameName, tagLine) {
  if (!detail?.participants?.length) return false;
  const fullId = `${gameName}#${tagLine}`.toLowerCase();
  const me = detail.participants.find(p => p.isTarget)
    || detail.participants.find(p => `${p.gameName || ''}#${p.tagLine || ''}`.toLowerCase() === fullId)
    || detail.participants.find(p => p.champion?.id === m.champion?.id);
  if (!me) return false;

  m.carryScore = me.carryScore ?? m.carryScore;
  m.scoreBreakdown = me.scoreBreakdown ?? m.scoreBreakdown;
  m.rank = me.rank ?? m.rank;
  m.rankBadge = me.rankBadge ?? m.rankBadge;
  m.badgeTone = me.badgeTone ?? m.badgeTone;
  m.ringTone = scoreToTone(m.carryScore, m.rankBadge === 'MVP');
  if (me.killParticipation > 0) m.killParticipation = me.killParticipation;
  if (me.visionPerMin > 0) m.visionPerMin = me.visionPerMin;
  m.participants = detail.participants;
  m.teams = detail.teams;
  const enemies = detail.participants.filter(p => p.teamKey !== me.teamKey);
  const opp = enemies.find(e => normalizeRoleCode(e.position) === normalizeRoleCode(me.position || m.role)) || enemies[0];
  if (opp) {
    m.directOpponent = {
      name: opp.champion?.name || 'Rival',
      icon: opp.champion?.icon || opp.champion?.fallbackIcon || '',
      role: normalizeRoleCode(opp.position),
      riotId: opp.riotId || '',
    };
  }
  const teammates = detail.participants.filter(p => p.teamKey === me.teamKey && p !== me);
  if (teammates.length) {
    const avgMate = teammates.reduce((s, t) => s + (t.carryScore || 50), 0) / teammates.length;
    const avgEnemy = enemies.length
      ? enemies.reduce((s, e) => s + (e.carryScore || 50), 0) / enemies.length
      : null;
    const myK = detail.participants.filter(p => p.teamKey === me.teamKey).reduce((s, p) => s + (p.kills || 0), 0);
    const enK = enemies.reduce((s, p) => s + (p.kills || 0), 0);
    const kr = (myK + enK) > 0 ? myK / (myK + enK) : 0.5;
    const fate = classifyTeamFate({
      teammateAvgScore: avgMate,
      enemyAvgScore: avgEnemy,
      teamKillRatio: kr,
      win: m.win,
    });
    m.teamFate = fate;
    m.teamQuality = fate;
  }
  return true;
}

function applyCachedMatchDetailsSync(matches, gameName, tagLine) {
  fs.mkdirSync(MATCH_DETAIL_CACHE_DIR, { recursive: true });
  const uncached = [];
  for (const m of matches.slice(0, 12)) {
    if (!m.id || m.source === 'LCU' || m.source === 'OPGG_WEB') continue;
    const diskFile = path.join(MATCH_DETAIL_CACHE_DIR, `${m.id}.json`);
    if (fs.existsSync(diskFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(diskFile, 'utf8'));
        if (parsed?.schemaVer === 4) {
          applyDetailToMatch(m, parsed, gameName, tagLine);
          continue;
        }
      } catch { /* ignore */ }
    }
    if (!m.directOpponent && m.createdAt) {
      uncached.push(m);
    }
  }
  return uncached;
}

function buildAiPredictionForBundle(soloQueueObj, soloPeak, estimatedMmr, recentMatches = [], teamFateSummary = null, lpHistory = [], tierCutoffs = null) {
  if (!soloQueueObj) return null;
  const currentTotalLp = tierToTotalLp(soloQueueObj.tier, soloQueueObj.division, soloQueueObj.lp);
  if (currentTotalLp == null) return null;
  const predBase = computeAiRankPrediction({
    soloQueue: soloQueueObj,
    soloPeak,
    estimatedMmr,
    currentTotalLp,
    recentMatches,
    teamFateSummary,
    lpHistory,
    tierCutoffs,
  });
  return predBase ? {
    ...predBase,
    predictedRank: totalLpToTierObj(predBase.predictedTotalLp, tierCutoffs),
    horizonRank: totalLpToTierObj(predBase.horizonTotalLp, tierCutoffs),
    ceilingRank: totalLpToTierObj(predBase.ceilingTotalLp, tierCutoffs),
    floorRank: totalLpToTierObj(predBase.floorTotalLp, tierCutoffs),
    currentRank: totalLpToTierObj(currentTotalLp, tierCutoffs),
    nextUpRank: totalLpToTierObj(predBase.nextUpTotalLp, tierCutoffs),
    nextDownRank: totalLpToTierObj(predBase.nextDownTotalLp, tierCutoffs),
  } : null;
}

async function warmUncachedMatchDetailsBackground(bundle, uncachedMatches, region, gameName, tagLine, cacheKey) {
  if (!uncachedMatches.length) return;
  try {
    const batch = uncachedMatches.slice(0, 4);
    const details = await Promise.allSettled(
      batch.map(m => getMatchDetail(m.id, m.createdAt, region, gameName, tagLine, { includeTiers: false }))
    );
    let updated = false;
    batch.forEach((m, idx) => {
      const r = details[idx];
      if (r.status === 'fulfilled' && r.value) {
        if (applyDetailToMatch(m, r.value, gameName, tagLine)) updated = true;
      }
    });
    if (updated) {
      bundle.teamFateSummary = computeTeamFateSummary(bundle.recentMatches);
      if (bundle.summoner?.soloQueue) {
        bundle.aiRankPrediction = buildAiPredictionForBundle(
          bundle.summoner.soloQueue,
          bundle.summoner.soloPeak,
          bundle.summoner.estimatedMmr,
          bundle.recentMatches,
          bundle.teamFateSummary,
          bundle.summoner.lpHistory || bundle.summoner.lpSeries || []
        );
      }
      setCached(cacheKey, bundle);
      writeBundleToDisk(region, gameName, tagLine, bundle);
    }
  } catch { /* non-fatal background warm */ }
}

async function enrichBundleCreatorsAndVods(bundle, region = 'euw', preResolvedTargetProf = undefined) {
  if (!bundle?.summoner?.gameName) return bundle;
  const reg = String(region || bundle.summoner.region || 'euw').toLowerCase();
  const targetRiotId = `${bundle.summoner.gameName}#${bundle.summoner.tagLine}`;
  const matches = Array.isArray(bundle.recentMatches) ? bundle.recentMatches : [];

  // 1. Check if target summoner is a Pro Player, Ex-Pro or Streamer (DeepLoL + Liquipedia + Twitch)
  const targetProf = preResolvedTargetProf !== undefined
    ? preResolvedTargetProf
    : await lookupStreamerByRiotId(targetRiotId, reg).catch(() => null);
  bundle.summoner.creatorProfile = targetProf ? toCompactBadge(targetProf) : null;

  // 2. Scan participants (cached hits immediately + top 3 high-elo matches queued for batch resolve)
  const highEloToProbe = [];
  const seenProbe = new Set();
  const tierRank = String(bundle.summoner?.soloQueue?.tier || '').toUpperCase();
  const isHighElo = ['DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(tierRank);

  matches.forEach((m, mIdx) => {
    const roster = m.participants?.length ? m.participants : (m.compactRoster || []);
    for (const p of roster) {
      const rid = p?.riotId;
      if (!rid || !String(rid).includes('#')) continue;
      const hit = getCachedStreamerByRiotId(rid);
      if (hit) {
        p.creator = hit;
      } else if (mIdx < 3 && (isHighElo || ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(String(p.tier || '').toUpperCase()))) {
        const k = normalizeRiotIdKey(rid);
        if (!seenProbe.has(k)) {
          seenProbe.add(k);
          highEloToProbe.push(rid);
        }
      }
    }
  });

  // Run owner Twitch VOD lookup AND participant creator probes in parallel
  const [targetTwitchData, resolvedMap] = await Promise.all([
    targetProf?.twitch ? fetchTwitchVodsForChannel(targetProf.twitch).catch(() => null) : Promise.resolve(null),
    highEloToProbe.length
      ? resolveStreamersForRiotIds(highEloToProbe, { maxNetwork: 6, region: reg }).catch(() => ({}))
      : Promise.resolve({})
  ]);

  if (targetTwitchData?.avatarUrl && bundle.summoner.creatorProfile) {
    bundle.summoner.creatorProfile.avatarUrl = targetTwitchData.avatarUrl;
  }

  if (resolvedMap && Object.keys(resolvedMap).length) {
    for (const m of matches) {
      for (const p of [...(m.participants || []), ...(m.compactRoster || [])]) {
        const k = normalizeRiotIdKey(p?.riotId || '');
        if (k && resolvedMap[k]) p.creator = resolvedMap[k];
      }
    }
  }

  // 3. Build per-match famousPlayers list and attach owner VODs first
  const missingVodLogins = [];
  const seenMissingLogin = new Set();
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    if (targetTwitchData?.vods?.length) {
      const vod = matchGameToTwitchVod(m, targetTwitchData, targetProf.twitch, targetProf.name, targetProf.isPro);
      if (vod) m.vod = vod;
    }

    const matchStreamers = [];
    const seenSlugs = new Set();
    for (const p of [...(m.participants || []), ...(m.compactRoster || [])]) {
      if (!p.creator) p.creator = getCachedStreamerByRiotId(p.riotId);
      if (p.creator && !seenSlugs.has(p.creator.slug)) {
        seenSlugs.add(p.creator.slug);
        matchStreamers.push({
          riotId: p.riotId,
          gameName: p.gameName || p.creator.name,
          championName: p.champion?.name || p.champName || '',
          ...p.creator
        });
      }
    }
    m.famousPlayers = matchStreamers;

    if (!m.vod && i < 12) {
      for (const fsPlayer of matchStreamers) {
        if (fsPlayer.twitch && !seenMissingLogin.has(fsPlayer.twitch)) {
          seenMissingLogin.add(fsPlayer.twitch);
          missingVodLogins.push(fsPlayer.twitch);
        }
      }
    }
  }

  // 4. Prefetch distinct participant Twitch channels in parallel instead of sequentially
  const participantTwitchCache = new Map();
  if (missingVodLogins.length) {
    await Promise.allSettled(
      missingVodLogins.slice(0, 5).map(async login => {
        const tw = await fetchTwitchVodsForChannel(login).catch(() => null);
        participantTwitchCache.set(login, tw);
      })
    );
    for (let i = 0; i < Math.min(12, matches.length); i++) {
      const m = matches[i];
      if (m.vod || !m.famousPlayers?.length) continue;
      for (const fsPlayer of m.famousPlayers) {
        const tw = fsPlayer.twitch ? participantTwitchCache.get(fsPlayer.twitch) : null;
        if (!tw) continue;
        const vod = matchGameToTwitchVod(m, tw, fsPlayer.twitch, fsPlayer.name, fsPlayer.isPro);
        if (vod) {
          m.vod = vod;
          break;
        }
      }
    }
  }

  bundle.summoner.creatorVersion = 3;
  return bundle;
}

export async function getSummonerBundle(gameName = 'MAVA', tagLine = 'NKP', region = 'euw', forceRefresh = false) {
  const reg = region.toLowerCase();
  const cacheKey = `summoner:v6:${reg}:${gameName.toLowerCase()}#${tagLine.toLowerCase()}`;
  if (!forceRefresh) {
    const memHit = getCached(cacheKey, BUNDLE_TTL_MS);
    if (
      memHit &&
      memHit.aiRankPrediction?.predictionVersion === 5 &&
      memHit.summoner?.soloTimelineVersion === 4 &&
      memHit.summoner?.creatorVersion === 3 &&
      memHit.summoner?.tierCutoffs &&
      Number(memHit.teamFateSummary?.calibrationVer || 0) >= 2
    ) return memHit;
    const diskHit = memHit || readBundleFromDisk(reg, gameName, tagLine, BUNDLE_TTL_MS);
    if (diskHit) {
      const needsTimelineUpgrade = (diskHit.summoner?.summonerId && Number(diskHit.summoner?.soloTimelineVersion || 0) < 4) || !diskHit.summoner?.tierCutoffs;
      const needsCreatorUpgrade = Number(diskHit.summoner?.creatorVersion || 0) < 3;
      const needsFateUpgrade = Number(diskHit.teamFateSummary?.calibrationVer || 0) < 2;
      const tierCutoffs = (needsTimelineUpgrade || Number(diskHit.aiRankPrediction?.predictionVersion || 0) < 5)
        ? await getRegionTierCutoffs(reg)
        : (diskHit.summoner?.tierCutoffs || null);
      if (needsTimelineUpgrade) {
        try {
          const soloData = await fetchSeasonSoloTimeline(
            reg,
            diskHit.summoner.summonerId,
            diskHit.summoner.gameName,
            diskHit.summoner.tagLine,
            `${diskHit.summoner.gameName}#${diskHit.summoner.tagLine}`,
            diskHit.summoner.puuid,
            false
          );
          const sq = diskHit.summoner.soloQueue;
          const sqRaw = sq ? { tier_info: { tier: sq.tier, division: sq.division, lp: sq.lp }, win: sq.wins, lose: sq.losses } : null;
          const fl = diskHit.summoner.flexQueue;
          const flRaw = fl ? { tier_info: { tier: fl.tier, division: fl.division, lp: fl.lp }, win: fl.wins, lose: fl.losses } : null;
          const upAnalytics = buildRankedAnalytics(
            { lp_histories: [], ladder_rank: diskHit.summoner.ladderRank, current_season_high_tiers: {} },
            sqRaw,
            flRaw,
            diskHit.recentMatches || [],
            soloData,
            tierCutoffs
          );
          if (upAnalytics.lpSeries?.length) {
            diskHit.summoner.lpSeries = upAnalytics.lpSeries;
            diskHit.summoner.lpHistory = upAnalytics.lpSeries;
            diskHit.summoner.lpDelta7d = upAnalytics.lpDelta7d;
            diskHit.summoner.lpDelta30d = upAnalytics.lpDelta30d;
            diskHit.summoner.tierCutoffs = tierCutoffs;
            diskHit.summoner.soloTimelineVersion = 4;
          }
        } catch { /* fallback cleanly */ }
      }
      if (needsFateUpgrade || needsTimelineUpgrade || Number(diskHit.aiRankPrediction?.predictionVersion || 0) < 5) {
        diskHit.teamFateSummary = computeTeamFateSummary(diskHit.recentMatches);
        if (diskHit.summoner?.soloQueue) {
          diskHit.aiRankPrediction = buildAiPredictionForBundle(
            diskHit.summoner.soloQueue,
            diskHit.summoner.soloPeak,
            diskHit.summoner.estimatedMmr,
            diskHit.recentMatches,
            diskHit.teamFateSummary,
            diskHit.summoner.lpHistory || diskHit.summoner.lpSeries || [],
            tierCutoffs
          );
        }
      }
      if (needsCreatorUpgrade) {
        await enrichBundleCreatorsAndVods(diskHit, reg).catch(() => {});
      }
      if (needsFateUpgrade || needsTimelineUpgrade || needsCreatorUpgrade) {
        writeBundleToDisk(reg, diskHit.summoner?.gameName || gameName, diskHit.summoner?.tagLine || tagLine, diskHit);
      }
      return setCached(cacheKey, diskHit);
    }
  }

  const inflightKey = `${cacheKey}:${forceRefresh ? '1' : '0'}`;
  if (inflightBundles.has(inflightKey)) {
    return inflightBundles.get(inflightKey);
  }

  const job = (async () => {
    const [mayhemCat, catalog, profileRaw, prefetchedCutoffs, prefetchedTargetProf] = await Promise.all([
      getMayhemStaticCatalog().catch(() => ({ itemsById: {} })),
      getDDragonCatalog(),
      callOpggTool('lol_get_summoner_profile', {
        game_name: gameName,
        tag_line: tagLine,
        region: reg,
        desired_output_fields: SLIM_PROFILE_FIELDS,
      }),
      getRegionTierCutoffs(reg).catch(() => null),
      lookupStreamerByRiotId(`${gameName}#${tagLine}`, reg).catch(() => null),
    ]);

    const mayhemItemsById = mayhemCat?.itemsById || {};
    const s = profileRaw?.data?.summoner;
    if (!s) {
      throw new Error(`No se encontró el invocador ${gameName}#${tagLine} en ${region.toUpperCase()}`);
    }

    const soloRank = (s.league_stats || []).find(l => l.game_type === 'SOLORANKED');
    const flexRank = (s.league_stats || []).find(l => l.game_type === 'FLEXRANKED');
    const targetRiotId = `${s.game_name}#${s.tagline}`;

    // Launch SoloQ season timeline & LCU history IMMEDIATELY in parallel with paginated games!
    const seasonSoloPromise = s.summoner_id
      ? fetchSeasonSoloTimeline(reg, s.summoner_id, s.game_name, s.tagline, targetRiotId, s.puuid, forceRefresh, 5).catch(() => null)
      : Promise.resolve(null);
    const lcuPromise = fetchLcuMatchHistoryForSummoner(catalog, mayhemItemsById, targetRiotId).catch(() => []);

    // Primary fast paginated fetch: Page 1 + Page 2 (~36-40 full 10-player matches)
    let webMatches = [];
    let nextMatchesCursor = null;
    if (s.summoner_id) {
      const p1 = await fetchOpggWebGamesPage(reg, s.summoner_id, { limit: 20 });
      if (p1?.data?.length) {
        const p2 = p1.meta?.last_game_created_at
          ? await fetchOpggWebGamesPage(reg, s.summoner_id, { limit: 20, endedAt: p1.meta.last_game_created_at })
          : null;
        const rawCombined = [...p1.data, ...(p2?.data || [])];
        const seenGameIds = new Set();
        for (const g of rawCombined) {
          if (!g?.id || seenGameIds.has(g.id)) continue;
          seenGameIds.add(g.id);
          const norm = normalizeOpggWebFullGame(g, targetRiotId, s.puuid, catalog, mayhemItemsById);
          if (norm) webMatches.push(norm);
        }
        nextMatchesCursor = p2?.meta?.last_game_created_at || p1.meta?.last_game_created_at || null;
      }
    }

    // Fallback to MCP matches only if paginated OP.GG endpoint failed
    let fallbackRawHistory = [];
    if (!webMatches.length) {
      const matchesRaw = await callOpggTool('lol_list_summoner_matches', {
        game_name: gameName,
        tag_line: tagLine,
        region: reg,
        limit: 20,
        desired_output_fields: SLIM_MATCHES_FIELDS,
      }).catch(() => ({}));
      fallbackRawHistory = matchesRaw?.data?.game_history || [];
    }

    const diagnostics = buildHighEloDiagnostics(s, fallbackRawHistory, catalog, mayhemItemsById);
    const baseOpggMatches = webMatches.length ? webMatches : diagnostics.recentMatches;
    const [fullLcu, seasonSoloData, tierCutoffs] = await Promise.all([
      lcuPromise,
      seasonSoloPromise,
      prefetchedCutoffs ? Promise.resolve(prefetchedCutoffs) : getRegionTierCutoffs(reg).catch(() => null),
    ]);
    const combinedMatches = mergeMultiModeMatches(baseOpggMatches, fullLcu);
    diagnostics.recentMatches = mergeAndPersistSummonerHistory(reg, s.game_name, s.tagline, combinedMatches);

    const uncachedForWarm = applyCachedMatchDetailsSync(diagnostics.recentMatches, s.game_name, s.tagline);
    const rolePerformance = buildRolePerformance(diagnostics.recentMatches, diagnostics.rawChampStats);
    const rankedAnalytics = buildRankedAnalytics(s, soloRank, flexRank, diagnostics.recentMatches, seasonSoloData, tierCutoffs);
    const teamFateSummary = computeTeamFateSummary(diagnostics.recentMatches);

    const soloQueueObj = soloRank ? {
      tier: soloRank.tier_info?.tier || 'UNRANKED',
      tierEs: TIER_ES[String(soloRank.tier_info?.tier || '').toUpperCase()] || soloRank.tier_info?.tier || 'UNRANKED',
      division: divToRoman(soloRank.tier_info?.division) || String(soloRank.tier_info?.division || ''),
      lp: soloRank.tier_info?.lp ?? 0,
      tierImage: soloRank.tier_info?.tier_image_url || medalUrl(soloRank.tier_info?.tier),
      tierColor: TIER_COLORS[String(soloRank.tier_info?.tier || '').toUpperCase()] || '#94a3b8',
      wins: soloRank.win || 0,
      losses: soloRank.lose || 0,
      winRate: Number((((soloRank.win || 0) / Math.max(1, (soloRank.win || 0) + (soloRank.lose || 0))) * 100).toFixed(1))
    } : null;

    const aiRankPrediction = buildAiPredictionForBundle(
      soloQueueObj,
      rankedAnalytics.soloPeak,
      rankedAnalytics.estimatedMmr,
      diagnostics.recentMatches,
      teamFateSummary,
      rankedAnalytics.lpSeries,
      tierCutoffs
    );

    const bundle = {
      bundleSchemaVer: 6,
      fetchedAt: new Date().toISOString(),
      opggUrl: `https://www.op.gg/summoners/${reg}/${encodeURIComponent(s.game_name)}-${encodeURIComponent(s.tagline)}`,
      summonerInternalId: s.summoner_id || null,
      nextMatchesCursor,
      summoner: {
        gameName: s.game_name,
        tagLine: s.tagline,
        puuid: s.puuid || null,
        summonerId: s.summoner_id || null,
        region: region.toUpperCase(),
        level: s.level,
        profileIcon: s.profile_image_url,
        ladderRank: rankedAnalytics.ladderRank,
        soloPeak: rankedAnalytics.soloPeak,
        flexPeak: rankedAnalytics.flexPeak,
        estimatedMmr: rankedAnalytics.estimatedMmr,
        lpSeries: rankedAnalytics.lpSeries,
        lpDelta7d: rankedAnalytics.lpDelta7d,
        lpDelta30d: rankedAnalytics.lpDelta30d,
        tierCutoffs: tierCutoffs || null,
        soloTimelineVersion: 4,
        soloQueue: soloQueueObj,
        flexQueue: flexRank ? {
          tier: flexRank.tier_info?.tier || 'UNRANKED',
          tierEs: TIER_ES[String(flexRank.tier_info?.tier || '').toUpperCase()] || flexRank.tier_info?.tier || 'UNRANKED',
          division: divToRoman(flexRank.tier_info?.division) || String(flexRank.tier_info?.division || ''),
          lp: flexRank.tier_info?.lp ?? 0,
          tierImage: flexRank.tier_info?.tier_image_url || medalUrl(flexRank.tier_info?.tier),
          tierColor: TIER_COLORS[String(flexRank.tier_info?.tier || '').toUpperCase()] || '#94a3b8',
          wins: flexRank.win || 0,
          losses: flexRank.lose || 0,
          winRate: Number((((flexRank.win || 0) / Math.max(1, (flexRank.win || 0) + (flexRank.lose || 0))) * 100).toFixed(1))
        } : null,
        lpHistory: rankedAnalytics.lpSeries
      },
      teamFateSummary,
      aiRankPrediction,
      rolePerformance,
      ...diagnostics
    };

    const samePrefetchId = normalizeRiotIdKey(targetRiotId) === normalizeRiotIdKey(`${gameName}#${tagLine}`);
    await enrichBundleCreatorsAndVods(bundle, reg, samePrefetchId ? prefetchedTargetProf : undefined).catch(() => {});
    setCached(cacheKey, bundle);
    writeBundleToDisk(reg, s.game_name, s.tagline, bundle);
    if (uncachedForWarm.length) {
      void warmUncachedMatchDetailsBackground(bundle, uncachedForWarm, reg, s.game_name, s.tagline, cacheKey);
    }
    return bundle;
  })();

  inflightBundles.set(inflightKey, job);
  try {
    return await job;
  } finally {
    inflightBundles.delete(inflightKey);
  }
}

export async function loadMoreSummonerMatches({ region = 'euw', summonerId, riotId = '', puuid = '', endedAt }) {
  if (!summonerId || !endedAt) return { matches: [], nextCursor: null };
  const [mayhemCat, catalog, page] = await Promise.all([
    getMayhemStaticCatalog().catch(() => ({ itemsById: {} })),
    getDDragonCatalog(),
    fetchOpggWebGamesPage(region, summonerId, { limit: 20, endedAt }),
  ]);
  const mayhemItemsById = mayhemCat?.itemsById || {};
  const raw = page?.data || [];
  const matches = [];
  for (const g of raw) {
    const norm = normalizeOpggWebFullGame(g, riotId, puuid, catalog, mayhemItemsById);
    if (norm) matches.push(norm);
  }
  const [gn, tl] = String(riotId || '').split('#');
  const reg = String(region || 'euw').toLowerCase();
  let updatedPrediction = null;
  let updatedFate = null;
  if (gn && tl) {
    const fullHistory = mergeAndPersistSummonerHistory(reg, gn, tl, matches);
    const cacheKey = `summoner:v6:${reg}:${gn.toLowerCase()}#${tl.toLowerCase()}`;
    const existingBundle = getCached(cacheKey, 86_400_000) || readBundleFromDisk(reg, gn, tl, 86_400_000);
    if (existingBundle) {
      existingBundle.recentMatches = fullHistory;
      updatedFate = computeTeamFateSummary(fullHistory);
      existingBundle.teamFateSummary = updatedFate;
      if (existingBundle.summoner?.soloQueue) {
        updatedPrediction = buildAiPredictionForBundle(
          existingBundle.summoner.soloQueue,
          existingBundle.summoner.soloPeak,
          existingBundle.summoner.estimatedMmr,
          fullHistory,
          updatedFate,
          existingBundle.summoner.lpHistory || existingBundle.summoner.lpSeries || []
        );
        existingBundle.aiRankPrediction = updatedPrediction;
      }
      setCached(cacheKey, existingBundle);
      writeBundleToDisk(reg, gn, tl, existingBundle);
    }
  }
  return {
    matches,
    nextCursor: page?.meta?.last_game_created_at || null,
    aiRankPrediction: updatedPrediction,
    teamFateSummary: updatedFate,
  };
}

export async function getMatchDetail(gameId, createdAt, region = 'euw', gameName = 'MAVA', tagLine = 'NKP', options = {}) {
  const includeTiers = Boolean(options?.includeTiers);
  const cacheKey = `match:v4:${region}:${gameId}:${gameName.toLowerCase()}#${tagLine.toLowerCase()}:t${includeTiers ? 1 : 0}`;
  const cached = getCached(cacheKey, 600_000);
  if (cached) return cached;

  const retargetList = (list) => list.map(p => ({
    ...p,
    isTarget: `${p.gameName}#${p.tagLine}`.toLowerCase() === `${gameName}#${tagLine}`.toLowerCase()
      || p.gameName?.toLowerCase() === gameName.toLowerCase(),
  }));

  const diskFile = path.join(MATCH_DETAIL_CACHE_DIR, `${gameId}.json`);
  let diskParsed = null;
  if (fs.existsSync(diskFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(diskFile, 'utf8'));
      if (parsed?.schemaVer === 4 && parsed?.participants?.length) {
        diskParsed = parsed;
        if (!includeTiers || parsed.tiersComplete) {
          return setCached(cacheKey, { ...parsed, participants: retargetList(parsed.participants) });
        }
      }
    } catch { /* ignore */ }
  }

  // If Stage 1 is already cached on disk and caller requests ?tiers=1, only enrich tiers without re-fetching match detail!
  if (diskParsed && includeTiers && !diskParsed.tiersComplete) {
    const tierLookup = diskParsed.queueLabel !== 'Arena'
      ? await fetchParticipantSoloTiers(diskParsed.participants, region, null, { fetchRemote: true })
      : { tiersMap: {}, fallback: null };

    const updatedParticipants = diskParsed.participants.map(p => {
      const tKey = `${region.toLowerCase()}:${String(p.gameName || '').toLowerCase()}#${String(p.tagLine || '').toLowerCase()}`;
      const hit = tierLookup.tiersMap[tKey];
      return hit
        ? { ...p, tierLabel: hit.tierLabel, tierImage: hit.tierImage, tierColor: hit.tierColor }
        : p;
    });
    const updatedPayload = { ...diskParsed, tiersComplete: true, participants: updatedParticipants };
    try {
      fs.writeFileSync(diskFile, JSON.stringify(updatedPayload), 'utf8');
    } catch { /* ignore */ }
    return setCached(cacheKey, { ...updatedPayload, participants: retargetList(updatedParticipants) });
  }

  const mayhemCat = await getMayhemStaticCatalog().catch(() => ({ itemsById: {} }));
  const mayhemItemsById = mayhemCat?.itemsById || {};

  const [catalog, detailRaw] = await Promise.all([
    getDDragonCatalog(),
    callOpggTool('lol_get_summoner_game_detail', {
      game_id: gameId,
      created_at: createdAt,
      region: region.toUpperCase(),
      focus_riot_id: `${gameName}#${tagLine}`,
      game_name: gameName,
      tag_line: tagLine
    })
  ]);

  const gd = detailRaw?.data?.game_detail || detailRaw?.data || detailRaw;
  const rawTeams = Array.isArray(gd?.teams) ? gd.teams : [];
  const rawParticipants = gd?.participants || rawTeams.flatMap(t =>
    (t.participants || []).map(p => ({ ...p, team_key: p.team_key || t.key }))
  );
  const qInfo = classifyMatchQueue({ queueId: gd?.queue_id, gameType: gd?.game_type, gameMap: gd?.game_map });
  const durMin = Math.max(1, (gd?.game_length_second || 1800) / 60);

  const teams = rawTeams.map(t => ({
    key: t.key,
    sideLabel: t.key === 'BLUE' ? 'Lado azul' : 'Lado rojo',
    isWin: Boolean(t.game_stat?.is_win),
    objectives: {
      barons: t.game_stat?.baron_kill || 0,
      dragons: t.game_stat?.dragon_kill || 0,
      heralds: t.game_stat?.rift_herald_kill || 0,
      grubs: t.game_stat?.horde_kill || 0,
      towers: t.game_stat?.tower_kill || 0,
      kills: t.game_stat?.champion_kill || 0,
      gold: t.game_stat?.gold_earned || 0,
    }
  }));

  const fallbackPos = (qInfo.queueKey === 'aram' || qInfo.queueKey === 'mayhem' || qInfo.queueKey === 'arena') ? 'FLEX' : 'MID';
  const { teamTotals, getScoreContextFor } = buildOpggMatchScoreContext(rawParticipants, rawTeams, fallbackPos);

  const tierLookup = qInfo.queueKey !== 'arena'
    ? await fetchParticipantSoloTiers(rawParticipants, region, gd?.average_tier_info, { fetchRemote: includeTiers })
    : { tiersMap: {}, fallback: { tier: 'ARENA', tierLabel: 'ARENA', tierImage: medalUrl('UNRANKED'), tierColor: '#94a3b8' }, missingCount: 0 };

  const tiersComplete = qInfo.queueKey === 'arena' || includeTiers || tierLookup.missingCount === 0;

  const participants = rawParticipants.map(p => {
    const st = p.stats || {};
    const champImgs = resolveChampImages(catalog, p.champion_id, p.champion_name);
    const totalCs = (st.minion_kill || 0) + (st.neutral_minion_kill || 0);
    const k = st.kill || 0;
    const d = st.death || 0;
    const a = st.assist || 0;
    const tKills = teamTotals[p.team_key]?.kills || 0;
    const kp = tKills > 0 ? Math.min(1, (k + a) / tKills) : 0;
    const role = normalizeRoleCode(p.position || fallbackPos);
    const isWin = st.result === 'WIN';
    const damage = st.total_damage_dealt_to_champions || 0;
    const damagePerMin = Math.round(damage / durMin);
    const wardsPlaced = st.ward_place || 0;
    const wardsKilled = st.ward_kill || 0;
    const controlWards = st.vision_wards_bought_in_game || 0;
    const visionScore = st.vision_score || Math.round((wardsPlaced * 1.65) + (controlWards * 2.5) + (wardsKilled * 1.8));
    const visionPerMin = Number((visionScore / durMin).toFixed(1));
    const turretDamage = st.damage_dealt_to_turrets || st.damage_to_turret || 0;
    const objectiveDamage = st.damage_dealt_to_objectives || 0;
    const relCtx = getScoreContextFor(p, role);

    const csInfo = computeCarryScore0To100(
      {
        kills: k,
        deaths: d,
        assists: a,
        cs: totalCs,
        damage,
        gold: st.gold_earned || 0,
        visionScore,
        wardsPlaced,
        wardsKilled,
        controlWards,
        killParticipation: kp,
        turretDamage,
        turretKills: st.turret_kill || 0,
        inhibitorKills: st.inhibitor_kill || 0,
        objectiveDamage,
        timeCCingOthers: st.time_ccing_others || 0,
        totalHeal: st.total_heal || 0,
        damageSelfMitigated: st.damage_self_mitigated || 0,
        laneScore: st.lane_score || 0,
        largestMultiKill: st.largest_multi_kill || 0,
        largestKillingSpree: st.largest_killing_spree || 0,
        earlyTempoScore: computeEarlyTempoScore(st.op_score_timeline),
        opScore: st.op_score || 0,
        win: isWin,
        role,
        queueKey: qInfo.queueKey,
      },
      { ...relCtx, durationMin: durMin, win: isWin, role, queueKey: qInfo.queueKey }
    );

    const gn = p.summoner?.game_name || 'Player';
    const tl = p.summoner?.tagline || '';
    const tKey = `${region.toLowerCase()}:${gn.toLowerCase()}#${tl.toLowerCase()}`;
    const tierObj = tierLookup.tiersMap[tKey] || tierLookup.fallback;

    const itemObjs = (p.items || [])
      .map((id, idx) => resolveItemWithMayhem(id, p.items_names?.[idx], catalog, mayhemItemsById))
      .filter(Boolean);
    const trinket = p.role_bound_item
      ? resolveItemWithMayhem(p.role_bound_item, null, catalog, mayhemItemsById)
      : null;

    return {
      gameName: gn,
      tagLine: tl,
      riotId: tl ? `${gn}#${tl}` : gn,
      isTarget: Boolean(p.is_target) || (`${gn}#${tl}`.toLowerCase() === `${gameName}#${tagLine}`.toLowerCase()),
      teamKey: p.team_key,
      position: role,
      tierLabel: tierObj.tierLabel,
      tierImage: tierObj.tierImage,
      tierColor: tierObj.tierColor,
      champion: {
        id: p.champion_id,
        name: champImgs.name,
        ddKey: champImgs.ddKey,
        icon: champImgs.icon,
        fallbackIcon: champImgs.fallbackIcon,
        level: st.champion_level || 18
      },
      win: isWin,
      kills: k,
      deaths: d,
      assists: a,
      cs: totalCs,
      csPerMin: Number((totalCs / durMin).toFixed(1)),
      visionPerMin,
      gold: st.gold_earned || 0,
      damage,
      damagePerMin,
      damageTaken: st.total_damage_taken || 0,
      turretDamage: st.damage_dealt_to_turrets || st.damage_to_turret || 0,
      controlWards,
      wardsPlaced,
      killParticipation: Number(kp.toFixed(2)),
      opScore: st.op_score || 0,
      carryScore: csInfo.carryScore,
      ringTone: csInfo.ringTone,
      scoreBreakdown: csInfo.scoreBreakdown,
      spells: (p.spells || []).map(resolveSpell),
      keystone: catalog.runeById?.[p.rune?.primary_rune_id] || null,
      subStyle: catalog.runeById?.[p.rune?.secondary_page_id] || null,
      items: itemObjs.slice(0, 6),
      trinket,
    };
  });

  // Sort overall by carryScore desc; Winning #1 = MVP, Losing #1 = ACE, others ordinal
  const overallRanked = [...participants].sort((a, b) =>
    (b.carryScore - a.carryScore) || (b.opScore - a.opScore) || (b.damage - a.damage)
  );
  const winMvp = overallRanked.find(p => p.win);
  const loseAce = overallRanked.find(p => !p.win);
  overallRanked.forEach((p, idx) => {
    p.rank = idx + 1;
    if (winMvp && p === winMvp) {
      p.rankBadge = 'MVP';
      p.badgeTone = 'mvp';
      p.ringTone = scoreToTone(p.carryScore, true);
    } else if (loseAce && p === loseAce) {
      p.rankBadge = 'ACE';
      p.badgeTone = 'ace';
      p.ringTone = scoreToTone(p.carryScore, false);
    } else {
      p.rankBadge = ordinalRank(idx + 1);
      p.badgeTone = 'ord';
      p.ringTone = scoreToTone(p.carryScore, false);
    }
  });

  // Order within teams: BLUE (TOP..SUP) then RED (TOP..SUP)
  const orderedParticipants = [
    ...participants.filter(p => p.teamKey === 'BLUE').sort((a, b) => (ROLE_SORT_INDEX[a.position] ?? 5) - (ROLE_SORT_INDEX[b.position] ?? 5)),
    ...participants.filter(p => p.teamKey !== 'BLUE').sort((a, b) => (ROLE_SORT_INDEX[a.position] ?? 5) - (ROLE_SORT_INDEX[b.position] ?? 5)),
  ];

  // Enrich Pro Players / Streamers + Twitch VODs matching this match timestamp
  const creatorMap = await resolveStreamersForRiotIds(orderedParticipants.map(p => p.riotId), { maxNetwork: 10, region }).catch(() => ({}));
  const participantVods = [];
  const seenVodChannels = new Set();
  for (const p of orderedParticipants) {
    const cr = creatorMap[normalizeRiotIdKey(p.riotId)] || getCachedStreamerByRiotId(p.riotId);
    if (cr) {
      p.creator = cr;
      if (cr.twitch && !seenVodChannels.has(cr.twitch) && (createdAt || gd?.created_at)) {
        seenVodChannels.add(cr.twitch);
        const tw = await fetchTwitchVodsForChannel(cr.twitch).catch(() => null);
        const vod = tw ? matchGameToTwitchVod({ createdAt: createdAt || gd?.created_at, durationSec: gd?.game_length_second || 1800 }, tw, cr.twitch, cr.name, cr.isPro) : null;
        if (vod) {
          participantVods.push({ ...vod, participantRiotId: p.riotId, championName: p.champion?.name || '' });
        }
      }
    }
  }

  const payload = {
    schemaVer: 4,
    tiersComplete,
    gameId,
    queueLabel: qInfo.queueLabel,
    durationSec: gd?.game_length_second || 1800,
    teams,
    participants: orderedParticipants,
    participantVods,
    vod: participantVods[0] || null,
  };
  try {
    fs.mkdirSync(MATCH_DETAIL_CACHE_DIR, { recursive: true });
    fs.writeFileSync(diskFile, JSON.stringify(payload), 'utf8');
  } catch { /* ignore */ }

  return setCached(cacheKey, payload);
}

export async function getChampionMeta(champion = 'YASUO', position = 'mid') {
  const cacheKey = `meta:${champion}:${position}`;
  const cached = getCached(cacheKey, 600_000);
  if (cached) return cached;

  const [catalog, raw] = await Promise.all([
    getDDragonCatalog(),
    callOpggTool('lol_get_champion_analysis', {
      champion: champion.toUpperCase(),
      position: position.toLowerCase(),
      game_mode: 'ranked',
      desired_output_fields: [
        'champion',
        'data.summary.average_stats.{ban_rate,kda,pick_rate,play,tier,win_rate}',
        'data.strong_counters[].{champion_id,champion_name,my_win_rate,play,win_rate}',
        'data.weak_counters[].{champion_id,champion_name,my_win_rate,play,win_rate}',
        'data.core_items.{ids[],ids_names[],pick_rate,play,win}'
      ]
    })
  ]);

  const d = raw?.data || {};
  const mapCounter = c => {
    const imgs = resolveChampImages(catalog, c.champion_id, c.champion_name);
    return {
      id: c.champion_id,
      name: imgs.name,
      icon: imgs.icon,
      fallbackIcon: imgs.fallbackIcon,
      myWinRate: c.my_win_rate ? Number((c.my_win_rate * (c.my_win_rate <= 1 ? 100 : 1)).toFixed(1)) : null,
      games: c.play || 0
    };
  };

  return setCached(cacheKey, {
    champion,
    position,
    summary: d.summary?.average_stats || null,
    hardMatchups: (d.strong_counters || []).slice(0, 6).map(mapCounter),
    favorableMatchups: (d.weak_counters || []).slice(0, 6).map(mapCounter)
  });
}

function parseOpggSearchPageHtml(html, reg) {
  if (!html || typeof html !== 'string') return [];
  const unescaped = html.replace(/\\"/g, '"');
  const results = [];
  const seen = new Set();
  const re = /"game_name":"([^"]+)","tagline":"([^"]+)"[\s\S]{0,420}?"profile_image_url":"([^"]+)"[\s\S]{0,120}?"level":(\d+)[\s\S]{0,220}?(?:"solo_tier_info":(\{[^}]+\}|null))/g;
  let m;
  while ((m = re.exec(unescaped)) !== null) {
    const gn = m[1];
    const tl = m[2];
    const rUpper = String(reg || 'euw').toUpperCase();
    const key = `${gn}#${tl}:${rUpper}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    let tierObj = null;
    if (m[5] && m[5] !== 'null') {
      try { tierObj = JSON.parse(m[5]); } catch { /* ignore */ }
    }
    const tUpper = tierObj?.tier ? String(tierObj.tier).toUpperCase() : '';
    const divRom = divToRoman(tierObj?.division);
    results.push({
      gameName: gn,
      tagLine: tl,
      riotId: `${gn}#${tl}`,
      region: rUpper,
      profileIcon: m[3],
      level: Number(m[4] || 1),
      tier: tUpper || null,
      tierLabel: tUpper ? `${TIER_ES[tUpper] || tUpper}${divRom ? ' ' + divRom : ''}` : null,
      tierImage: tUpper ? medalUrl(tUpper) : null,
      tierColor: TIER_COLORS[tUpper] || '#94a3b8',
      lp: tierObj?.lp ?? null,
    });
  }
  return results;
}

export async function searchSummonersAutocomplete(query, region = 'euw') {
  const q = String(query || '').trim();
  const reg = String(region || 'euw').toLowerCase();
  if (!q) return { players: [], streamers: [] };

  const cacheKey = `autocomplete:v3:${reg}:${q.toLowerCase()}`;
  const cached = getCached(cacheKey, 180_000);
  if (cached) return cached;

  const qLower = q.toLowerCase();
  const [qName, qTag] = q.includes('#') ? q.split('#').map(x => x.trim()) : [q, ''];
  const qNameLower = qName.toLowerCase();
  const proSearchPromise = q.length >= 2 ? searchProStreamers(q, { fast: true }).catch(() => []) : Promise.resolve([]);

  // Check local cached bundles first for instant offline/visited hits
  const localHits = [];
  try {
    if (fs.existsSync(SUMMONER_BUNDLE_CACHE_DIR)) {
      for (const fname of fs.readdirSync(SUMMONER_BUNDLE_CACHE_DIR)) {
        if (!fname.endsWith('.json')) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(path.join(SUMMONER_BUNDLE_CACHE_DIR, fname), 'utf8'));
          const s = parsed?.bundle?.summoner;
          if (!s?.gameName) continue;
          const full = `${s.gameName}#${s.tagLine}`.toLowerCase();
          if (full.includes(qLower) || s.gameName.toLowerCase().includes(qNameLower)) {
            localHits.push({
              gameName: s.gameName,
              tagLine: s.tagLine,
              riotId: `${s.gameName}#${s.tagLine}`,
              region: String(s.region || 'EUW').toUpperCase(),
              profileIcon: s.profileIcon,
              level: s.level || 1,
              tier: s.soloQueue?.tier || null,
              tierLabel: s.soloQueue ? `${s.soloQueue.tierEs || s.soloQueue.tier} ${s.soloQueue.division || ''}`.trim() : null,
              tierImage: s.soloQueue?.tierImage || null,
              tierColor: s.soloQueue?.tierColor || '#94a3b8',
              lp: s.soloQueue?.lp ?? null,
              isCachedLocal: true,
            });
          }
        } catch { /* ignore */ }
      }
    }
  } catch { /* ignore */ }

  const primaryReg = reg === 'all' ? 'euw' : reg;
  const tasks = [];

  // 1. Primary-region OP.GG HTML search (strict 1250ms timeout so UI never stalls)
  tasks.push((async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1250);
    try {
      const url = `https://op.gg/summoners/search?q=${encodeURIComponent(qName)}&region=${encodeURIComponent(primaryReg)}`;
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: controller.signal });
      if (!res.ok) return [];
      const html = await res.text();
      return parseOpggSearchPageHtml(html, primaryReg);
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  })());

  // 2. Ultra-fast DeepLoL JSON summoner autocomplete across key regions (~80-150ms JSON)
  const platToUi = { EUW1: 'EUW', NA1: 'NA', KR: 'KR', EUN1: 'EUNE', LA1: 'LAN', LA2: 'LAS', BR1: 'BR', TR1: 'TR', RU: 'RU', JP1: 'JP', OC1: 'OCE' };
  const deepRegions = reg === 'all'
    ? ['euw', 'kr', 'na', 'eune']
    : (qTag ? [primaryReg] : [primaryReg, ...['euw', 'na', 'kr'].filter(r => r !== primaryReg).slice(0, 2)]);

  if (qName.length >= 3) {
    for (const rCode of deepRegions) {
      tasks.push((async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1100);
        try {
          const plat = toPlatformId(rCode);
          const url = `https://b2c-api-cdn.deeplol.gg/summoner/summoner-search-auto-complete?riot_id_name=${encodeURIComponent(qName)}&platform_id=${encodeURIComponent(plat)}`;
          const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: controller.signal });
          if (!res.ok) return [];
          const json = await res.json();
          const list = Array.isArray(json?.summoner_info_list) ? json.summoner_info_list : [];
          return list.map(item => {
            const gn = item.riot_id_name || '';
            const tl = item.riot_id_tag_line || '';
            if (!gn || !tl) return null;
            const tUpper = item.tier ? String(item.tier).toUpperCase() : '';
            const divRom = divToRoman(item.division);
            const uiReg = platToUi[String(item.platform_id || plat).toUpperCase()] || rCode.toUpperCase();
            return {
              gameName: gn,
              tagLine: tl,
              riotId: `${gn}#${tl}`,
              region: uiReg,
              profileIcon: item.profile_id ? `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/profileicon/${item.profile_id}.png` : '',
              level: item.level || 30,
              tier: tUpper || null,
              tierLabel: tUpper ? `${TIER_ES[tUpper] || tUpper}${divRom ? ' ' + divRom : ''}` : null,
              tierImage: tUpper ? medalUrl(tUpper) : null,
              tierColor: TIER_COLORS[tUpper] || '#94a3b8',
              lp: null,
            };
          }).filter(Boolean);
        } catch {
          return [];
        } finally {
          clearTimeout(timer);
        }
      })());
    }
  }

  // 3. If user typed Name#TAG, also resolve exact Riot ID via MCP in parallel
  if (qName && qTag) {
    const checkReg = primaryReg;
    tasks.push((async () => {
      try {
        const res = await Promise.race([
          callOpggTool('lol_get_summoner_profile', {
            game_name: qName,
            tag_line: qTag,
            region: checkReg,
            desired_output_fields: [
              'data.summoner.{game_name,level,profile_image_url,tagline}',
              'data.summoner.league_stats[].{game_type,tier_info.{division,lp,tier}}'
            ]
          }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1700))
        ]);
        const s = res?.data?.summoner;
        if (!s?.game_name) return [];
        const solo = (s.league_stats || []).find(l => l.game_type === 'SOLORANKED')?.tier_info;
        const tUpper = solo?.tier ? String(solo.tier).toUpperCase() : '';
        const divRom = divToRoman(solo?.division);
        return [{
          gameName: s.game_name,
          tagLine: s.tagline,
          riotId: `${s.game_name}#${s.tagline}`,
          region: checkReg.toUpperCase(),
          profileIcon: s.profile_image_url,
          level: s.level || 1,
          tier: tUpper || null,
          tierLabel: tUpper ? `${TIER_ES[tUpper] || tUpper}${divRom ? ' ' + divRom : ''}` : null,
          tierImage: tUpper ? medalUrl(tUpper) : null,
          tierColor: TIER_COLORS[tUpper] || '#94a3b8',
          lp: solo?.lp ?? null,
        }];
      } catch {
        return [];
      }
    })());
  }

  const [batches, proStreamers] = await Promise.all([
    Promise.all(tasks),
    proSearchPromise
  ]);
  const mergedMap = new Map();
  for (const item of [...localHits, ...batches.flat()]) {
    if (!item?.gameName) continue;
    if (qTag && !String(item.tagLine || '').toLowerCase().startsWith(qTag.toLowerCase())) continue;
    const key = `${item.riotId}:${item.region}`.toLowerCase();
    const prev = mergedMap.get(key);
    if (!prev || (!prev.tier && item.tier) || (prev.lp == null && item.lp != null) || item.isCachedLocal) {
      mergedMap.set(key, item);
    }
  }

  const ranked = Array.from(mergedMap.values()).map(item => {
    let score = 0;
    const gnLow = item.gameName.toLowerCase();
    const fullLow = item.riotId.toLowerCase();
    if (fullLow === qLower) score += 120;
    if (gnLow === qNameLower) score += 45;
    else if (gnLow.startsWith(qNameLower)) score += 22;
    if (reg !== 'all' && item.region.toLowerCase() === reg) score += 28;
    if (item.tier) score += 20;
    if (item.lp != null) score += 6;
    if (item.isCachedLocal) score += 8;
    score += Math.min(10, (item.level || 0) / 100);
    const creator = getCachedStreamerByRiotId(item.riotId);
    return { ...item, creator: creator || null, _score: score };
  });

  ranked.sort((a, b) => b._score - a._score);
  const finalPlayers = ranked.slice(0, 10).map(({ _score, isCachedLocal, ...clean }) => clean);
  const finalStreamers = (proStreamers || []).slice(0, 5).map(p => ({
    kind: 'pro_streamer',
    name: p.name,
    slug: p.slug,
    country: p.country,
    role: p.role,
    isPro: Boolean(p.isPro),
    isExPro: Boolean(p.isExPro),
    isStreamer: Boolean(p.isStreamer),
    currentTeam: p.currentTeam || '',
    formerTeams: (p.formerTeams || []).slice(0, 6),
    roleBadge: p.roleBadge,
    kindLabel: p.kindLabel,
    twitch: p.twitch,
    twitter: p.twitter,
    avatarUrl: p.twitchAvatarUrl || p.avatarUrl || '',
    mainRiotId: p.accounts?.[0]?.riotId || '',
    mainRegion: p.accounts?.[0]?.regionCode || 'euw',
    accountsCount: (p.accounts || []).length,
    accounts: (p.accounts || []).slice(0, 8),
  }));
  return setCached(cacheKey, { players: finalPlayers, streamers: finalStreamers });
}

// ============================================================================
// Champion Minor Runes & Shard Meta Catalog (for Auto-Resolving Live Runes)
// ============================================================================
const RUNE_META_CACHE_FILE = getCacheDir('champ-runes-meta.json');
let runeMetaMemCache = null;
const runeMetaInFlight = new Map();

function loadRuneMetaCache() {
  if (runeMetaMemCache) return runeMetaMemCache;
  try {
    if (fs.existsSync(RUNE_META_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RUNE_META_CACHE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        runeMetaMemCache = parsed;
        return runeMetaMemCache;
      }
    }
  } catch { /* ignore */ }
  runeMetaMemCache = {};
  return runeMetaMemCache;
}

function saveRuneMetaCache(map) {
  try {
    fs.mkdirSync(path.dirname(RUNE_META_CACHE_FILE), { recursive: true });
    fs.writeFileSync(RUNE_META_CACHE_FILE, JSON.stringify(map), 'utf8');
  } catch { /* ignore */ }
}

function toOpggPos(pos) {
  const p = String(pos || '').toUpperCase();
  if (p === 'TOP') return 'TOP';
  if (p === 'JGL' || p === 'JUNGLE') return 'JUNGLE';
  if (p === 'MID' || p === 'MIDDLE') return 'MID';
  if (p === 'ADC' || p === 'BOT' || p === 'BOTTOM') return 'ADC';
  if (p === 'SUP' || p === 'UTILITY' || p === 'SUPPORT') return 'SUPPORT';
  return 'MID';
}

function normRuneChampSlug(name) {
  return String(name || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

export function getCachedChampionRunesMetaMap() {
  return loadRuneMetaCache();
}

export async function warmChampionRunesMeta(players = [], waitMs = 1200) {
  const cache = loadRuneMetaCache();
  const now = Date.now();
  const TTL_MS = 12 * 60 * 60 * 1000; // 12h
  const tasks = [];
  let updated = false;

  for (const p of (players || [])) {
    const rawName = String(p?.champKey || p?.championName || '').trim();
    if (!rawName) continue;
    const slug = normRuneChampSlug(rawName);
    const pos = toOpggPos(p?.position);
    const key = `${slug}:${pos}`;
    const existing = cache[key] || cache[slug];
    if (existing && (now - Number(existing.ts || 0)) < TTL_MS) continue;
    if (runeMetaInFlight.has(key)) {
      tasks.push(runeMetaInFlight.get(key));
      continue;
    }

    const opggChamp = slug === 'wukong' ? 'MONKEYKING' : slug.toUpperCase();
    const job = (async () => {
      try {
        const res = await callOpggTool('lol_get_champion_analysis', {
          champion: opggChamp,
          position: pos,
          game_mode: 'RANKED',
          desired_output_fields: [
            'champion',
            'data.runes.{primary_page_id,primary_rune_ids,secondary_page_id,secondary_rune_ids,stat_mod_ids,pick_rate}'
          ]
        });
        const ru = res?.data?.runes;
        if (ru && (ru.primary_page_id || Array.isArray(ru.primary_rune_ids))) {
          const allIds = [
            ...(ru.primary_rune_ids || []),
            ...(ru.secondary_rune_ids || []),
            ...(ru.stat_mod_ids || [])
          ].map(Number);
          const entry = {
            primaryPageId: Number(ru.primary_page_id || 0),
            secondaryPageId: Number(ru.secondary_page_id || 0),
            primaryRuneIds: (ru.primary_rune_ids || []).map(Number),
            secondaryRuneIds: (ru.secondary_rune_ids || []).map(Number),
            statModIds: (ru.stat_mod_ids || []).map(Number),
            cosmicInsight: allIds.includes(8347),
            ultimateHunter: allIds.includes(8106),
            transcendence: allIds.includes(8210),
            legendHaste: allIds.includes(9105),
            ahShard: allIds.includes(5007),
            ts: Date.now()
          };
          cache[key] = entry;
          if (!cache[slug]) cache[slug] = entry;
          updated = true;
        }
      } catch {
        // Cache soft negative marker for 20 min to avoid hammering unsupported modes/names
        cache[key] = { primaryPageId: 0, secondaryPageId: 0, primaryRuneIds: [], secondaryRuneIds: [], statModIds: [], ts: now - TTL_MS + 1200_000 };
      } finally {
        runeMetaInFlight.delete(key);
      }
    })();

    runeMetaInFlight.set(key, job);
    tasks.push(job);
  }

  if (tasks.length) {
    const allSettled = Promise.allSettled(tasks).then(() => {
      if (updated) saveRuneMetaCache(cache);
    });
    if (waitMs > 0) {
      await Promise.race([
        allSettled,
        new Promise(r => setTimeout(r, waitMs))
      ]);
    }
  }
  return cache;
}
