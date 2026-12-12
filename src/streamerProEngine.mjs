// Global Pro Player, Ex-Pro & Streamer Registry (DeepLoL + Liquipedia + LOLPROS + Twitch VODs)
import fs from 'node:fs';
import path from 'node:path';
import { getCacheDir } from './appPaths.mjs';

const CACHE_DIR = getCacheDir();
const INDEX_CACHE_FILE = path.join(CACHE_DIR, 'pro-streamer-index-v2.json');
const INDEX_SCHEMA_VER = 5;
const MAX_ACTIVE_ACCOUNTS = 6;
const ACTIVE_RECENCY_DAYS = 35;
const TEAM_HIST_CACHE_FILE = path.join(CACHE_DIR, 'pro-team-history.json');
const TEAM_LOGOS_CACHE_FILE = path.join(CACHE_DIR, 'pro-team-logos-v1.json');
const TTP_PLAYERS_CACHE_FILE = path.join(CACHE_DIR, 'ttp-players-v1.json');
const TWITCH_GQL_URL = 'https://gql.twitch.tv/gql';
const TWITCH_PUBLIC_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
const DEEPLOL_API = 'https://b2c-api-cdn.deeplol.gg';
const LIQUIPEDIA_API = 'https://liquipedia.net/leagueoflegends/api.php';
const LEAGUEPEDIA_API = 'https://lol.fandom.com/api.php';
const TTP_BASE_URL = 'https://www.trackingthepros.com';

const TEAM_ALIAS_MAP = {
  g2: 'G2 Esports',
  gen: 'Gen.G',
  geng: 'Gen.G',
  fnc: 'Fnatic',
  skt: 'SK Telecom T1',
  t1: 'T1',
  kc: 'Karmine Corp',
  kcorp: 'Karmine Corp',
  lr: 'Los Ratones',
  cgn: 'CGN Esports',
  nno: 'NNO Prime',
  th: 'Team Heretics',
  hrt: 'Team Heretics',
  koi: 'Movistar KOI',
  mkoi: 'Movistar KOI',
  mad: 'MAD Lions',
  mdk: 'MAD Lions KOI',
  tl: 'Team Liquid',
  c9: 'Cloud9',
  fly: 'FlyQuest',
  hle: 'Hanwha Life Esports',
  dk: 'Dplus KIA',
  dwg: 'DWG KIA',
  kt: 'KT Rolster',
  blg: 'Bilibili Gaming',
  tes: 'Top Esports',
  jdg: 'JD Gaming',
  ig: 'Invictus Gaming',
  rng: 'Royal Never Give Up',
  wbg: 'Weibo Gaming',
  edg: 'EDward Gaming',
  fpx: 'FunPlus Phoenix',
  big: 'Berlin International Gaming',
  'team gamerlegion': 'GamerLegion',
  gamerlegion: 'GamerLegion',
  'uol sexy edition': 'Unicorns of Love Sexy Edition',
  mousesports: 'MOUZ',
  mouz: 'MOUZ',
  'sk telecom t1 k': 'SK Telecom T1 K',
  'griffin (korean team)': 'Griffin',
  vit: 'Team Vitality',
  bds: 'Team BDS',
  gx: 'GIANTX',
  sk: 'SK Gaming',
  rge: 'Rogue',
};

const OPGG_REGION_MAP = {
  euw: 'euw', euw1: 'euw',
  eune: 'eune', eun1: 'eune',
  na: 'na', na1: 'na',
  kr: 'kr',
  br: 'br', br1: 'br',
  lan: 'lan', la1: 'lan',
  las: 'las', la2: 'las',
  jp: 'jp', jp1: 'jp',
  oce: 'oce', oc1: 'oce',
  tr: 'tr', tr1: 'tr',
  ru: 'ru',
  tw: 'tw', tw2: 'tw',
  vn: 'vn', vn2: 'vn',
  sg: 'sg', sg2: 'sg',
  ph: 'ph', ph2: 'ph',
  th: 'th', th2: 'th'
};

const PLATFORM_BY_REGION = {
  euw: 'EUW1', euw1: 'EUW1',
  eune: 'EUN1', eun1: 'EUN1',
  na: 'NA1', na1: 'NA1',
  kr: 'KR',
  br: 'BR1', br1: 'BR1',
  lan: 'LA1', la1: 'LA1',
  las: 'LA2', la2: 'LA2',
  jp: 'JP1', jp1: 'JP1',
  oce: 'OC1', oc1: 'OC1',
  tr: 'TR1', tr1: 'TR1',
  ru: 'RU',
  tw: 'TW2', tw2: 'TW2',
  vn: 'VN2', vn2: 'VN2',
  sg: 'SG2', sg2: 'SG2',
  ph: 'PH2', ph2: 'PH2',
  th: 'TH2', th2: 'TH2',
};

const REGION_FROM_PLATFORM = {
  EUW1: { server: 'EUW', regionCode: 'euw' },
  EUN1: { server: 'EUNE', regionCode: 'eune' },
  NA1: { server: 'NA', regionCode: 'na' },
  KR: { server: 'KR', regionCode: 'kr' },
  BR1: { server: 'BR', regionCode: 'br' },
  LA1: { server: 'LAN', regionCode: 'lan' },
  LA2: { server: 'LAS', regionCode: 'las' },
  JP1: { server: 'JP', regionCode: 'jp' },
  OC1: { server: 'OCE', regionCode: 'oce' },
  TR1: { server: 'TR', regionCode: 'tr' },
  RU: { server: 'RU', regionCode: 'ru' },
  TW2: { server: 'TW', regionCode: 'tw' },
  VN2: { server: 'VN', regionCode: 'vn' },
  SG2: { server: 'SG', regionCode: 'sg' },
};

const TIER_MAP_LOLPROS = {
  '00_challenger': 'CHALLENGER',
  '10_grandmaster': 'GRANDMASTER',
  '20_master': 'MASTER',
  '30_diamond': 'DIAMOND',
  '35_emerald': 'EMERALD',
  '40_platinum': 'PLATINUM',
  '50_gold': 'GOLD',
  '60_silver': 'SILVER',
  '70_bronze': 'BRONZE',
  '80_iron': 'IRON',
  '90_unranked': 'UNRANKED'
};

const TIER_SCORE_BASE = {
  CHALLENGER: 7000, GRANDMASTER: 5500, MASTER: 4000,
  DIAMOND: 3000, EMERALD: 2500, PLATINUM: 2000,
  GOLD: 1500, SILVER: 1000, BRONZE: 500, IRON: 200, UNRANKED: 0
};

const TIER_ES = {
  IRON: 'HIERRO', BRONZE: 'BRONCE', SILVER: 'PLATA', GOLD: 'ORO',
  PLATINUM: 'PLATINO', EMERALD: 'ESMERALDA', DIAMOND: 'DIAMANTE',
  MASTER: 'MASTER', GRANDMASTER: 'GRAN MAESTRO', CHALLENGER: 'CHALLENGER', UNRANKED: 'UNRANKED'
};

const TIER_COLORS = {
  IRON: '#71717a', BRONZE: '#b45309', SILVER: '#94a3b8', GOLD: '#f59e0b',
  PLATINUM: '#22d3ee', EMERALD: '#34d399', DIAMOND: '#60a5fa',
  MASTER: '#c084fc', GRANDMASTER: '#f87171', CHALLENGER: '#fbbf24', UNRANKED: '#64748b'
};

const POS_MAP = {
  '10_top': 'TOP', '20_jungle': 'JGL', '30_mid': 'MID', '40_adc': 'ADC', '50_support': 'SUP',
  top: 'TOP', jungle: 'JGL', jgl: 'JGL', mid: 'MID', adc: 'ADC', bot: 'ADC', support: 'SUP', sup: 'SUP'
};

function divToRoman(div) {
  const n = Number(div);
  if (n === 1) return 'I';
  if (n === 2) return 'II';
  if (n === 3) return 'III';
  if (n === 4) return 'IV';
  return '';
}

function medalUrl(tier) {
  const t = String(tier || 'unranked').toLowerCase();
  if (!t || t === 'unranked') return 'https://opgg-static.akamaized.net/images/medals_new/default_unranked.svg';
  return `https://opgg-static.akamaized.net/images/medals_new/${t}.png`;
}

export function normalizeRiotIdKey(riotId = '') {
  return String(riotId || '').trim().toLowerCase().replace(/\s*#\s*/, '#');
}

export function compactRiotIdKey(riotId = '') {
  return String(riotId || '').trim().toLowerCase().replace(/\s+/g, '');
}

export function toPlatformId(region = 'euw') {
  return PLATFORM_BY_REGION[String(region || 'euw').toLowerCase()] || 'EUW1';
}

function slugifyName(name = '') {
  return String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'player';
}

function cleanSocialLink(val) {
  const s = String(val || '').trim();
  if (!s || s === '-' || s === 'null') return null;
  return s;
}

function extractHandle(val) {
  const clean = cleanSocialLink(val);
  if (!clean) return null;
  if (!clean.includes('/')) return clean.replace(/^@/, '');
  const parts = clean.replace(/\/+$/, '').split('/');
  return (parts[parts.length - 1] || '').replace(/^@/, '') || null;
}

function decodeHtmlEntities(str = '') {
  return String(str || '')
    .replace(/&#8212;|&mdash;/g, '—')
    .replace(/&#160;|&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDeepLolTier(tierStr = '', lpVal = null, divNum = null) {
  const parts = String(tierStr || '').trim().toUpperCase().split(/\s+/);
  const tier = TIER_COLORS[parts[0]] ? parts[0] : 'UNRANKED';
  const division = ['MASTER', 'GRANDMASTER', 'CHALLENGER', 'UNRANKED'].includes(tier)
    ? ''
    : (parts[1] || divToRoman(divNum) || '');
  const hasLp = lpVal !== null && lpVal !== undefined && !['', '-'].includes(String(lpVal));
  const lp = hasLp ? Number(lpVal) : 0;
  const isApex = tier === 'MASTER' || tier === 'GRANDMASTER' || tier === 'CHALLENGER';
  let rankLabel = 'Unranked';
  let shortRankLabel = 'Unranked';
  if (tier !== 'UNRANKED') {
    if (isApex) {
      rankLabel = hasLp ? `${TIER_ES[tier] || tier} · ${lp} LP` : `${TIER_ES[tier] || tier}`;
      shortRankLabel = hasLp ? `${lp} LP` : (TIER_ES[tier] || tier);
    } else {
      rankLabel = hasLp ? `${TIER_ES[tier] || tier} ${division} - ${lp} LP` : `${TIER_ES[tier] || tier} ${division}`.trim();
      shortRankLabel = hasLp ? `${division} - ${lp} LP` : division;
    }
  }
  const divNumVal = Number(divNum || 0) || (division === 'I' ? 1 : division === 'II' ? 2 : division === 'III' ? 3 : division === 'IV' ? 4 : 0);
  const divBonus = (tier !== 'UNRANKED' && !isApex && divNumVal >= 1 && divNumVal <= 4) ? (5 - divNumVal) * 100 : 0;
  return {
    tier,
    tierEs: TIER_ES[tier] || tier,
    division,
    lp: hasLp ? lp : null,
    rankLabel,
    shortRankLabel,
    tierImage: medalUrl(tier),
    tierColor: TIER_COLORS[tier] || '#94a3b8',
    score: (TIER_SCORE_BASE[tier] || 0) + divBonus + lp
  };
}

let indexState = null;
let teamHistState = null;
let lolprosBlockedUntil = 0;
const searchMemCache = new Map();
const twitchVodCache = new Map();
const twitchInFlight = new Map();
const teamInFlight = new Map();

function loadIndex() {
  if (indexState) return indexState;
  try {
    if (fs.existsSync(INDEX_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(INDEX_CACHE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.schemaVer === INDEX_SCHEMA_VER) {
        indexState = {
          schemaVer: INDEX_SCHEMA_VER,
          byRiotId: parsed.byRiotId || {},
          bySlug: parsed.bySlug || {}
        };
        return indexState;
      }
    }
  } catch { /* ignore */ }
  indexState = { schemaVer: INDEX_SCHEMA_VER, byRiotId: {}, bySlug: {} };
  return indexState;
}

function loadTeamHistCache() {
  if (teamHistState) return teamHistState;
  try {
    if (fs.existsSync(TEAM_HIST_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TEAM_HIST_CACHE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        teamHistState = parsed;
        return teamHistState;
      }
    }
  } catch { /* ignore */ }
  teamHistState = {};
  return teamHistState;
}

let saveTimer = null;
function scheduleSaveIndex() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const idx = loadIndex();
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(INDEX_CACHE_FILE, JSON.stringify(idx), 'utf8');
    } catch { /* ignore */ }
  }, 800);
}

function saveTeamHistCache(map) {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(TEAM_HIST_CACHE_FILE, JSON.stringify(map), 'utf8');
  } catch { /* ignore */ }
}

/**
 * Classifies creator status cleanly:
 * - Active Pro Player (`isPro: true, isExPro: false`, GOLD) when currently on an active pro team/roster.
 * - Ex-Pro · Streamer (`isPro: false, isExPro: true, isStreamer: true`, PURPLE Twitch) when retired or no current team + Twitch/stream.
 * - Ex-Pro (`isPro: false, isExPro: true`) when retired with no current team and no stream.
 * - Streamer (`isPro: false, isExPro: false, isStreamer: true`, PURPLE Twitch).
 */
function applyClassification(prof) {
  const hasTwitchOrStream = Boolean(prof.isStreamer || prof.twitch || prof.twitchUrl || prof.kickUrl);
  const currentTeam = cleanSocialLink(prof.currentTeam) || cleanSocialLink(prof.team) || '';
  const hasFormerHistory = Boolean((prof.formerTeams && prof.formerTeams.length) || (prof.teamHistory && prof.teamHistory.length) || prof.hadProHistory);
  const isRetired = Boolean(prof.isRetired);

  let activePro = false;
  let exPro = false;

  if (!isRetired && (currentTeam || (prof.leagues && prof.leagues.length))) {
    activePro = true;
  } else if (isRetired || hasFormerHistory || prof.deepLolStatus === 'pro' || prof.hasLeaguepedia) {
    // DeepLoL marks many retired ex-pros (e.g. NattyNatt, Werlyb) with status="pro" & team=""
    if (!currentTeam && !(prof.leagues && prof.leagues.length)) {
      exPro = true;
    } else if (!isRetired) {
      activePro = true;
    } else {
      exPro = true;
    }
  }

  prof.currentTeam = activePro ? (currentTeam || prof.leagues?.[0]?.shorthand || '') : '';
  prof.isPro = activePro;
  prof.isExPro = exPro;
  prof.isStreamer = hasTwitchOrStream;

  if (activePro) {
    const tag = prof.currentTeam || prof.leagues?.[0]?.shorthand || '';
    prof.roleBadge = tag ? `Pro · ${tag}` : 'Pro Player';
    prof.kindLabel = hasTwitchOrStream ? 'Pro · Streamer' : 'Pro Player';
  } else if (exPro) {
    prof.roleBadge = hasTwitchOrStream ? 'Ex-Pro · Streamer' : 'Ex-Pro';
    prof.kindLabel = prof.roleBadge;
  } else {
    prof.roleBadge = 'Streamer';
    prof.kindLabel = 'Streamer';
  }
  return prof;
}

function indexNormalizedProfile(prof, { replaceAccounts = false } = {}) {
  if (!prof?.slug) return prof;
  const idx = loadIndex();
  const prev = idx.bySlug[prof.slug];
  const mergedRaw = replaceAccounts
    ? mergeAccountLists([], prof.accounts || [])
    : mergeAccountLists(prev?.accounts || [], prof.accounts || []);
  const { activeAccounts, archivedCount } = selectActivePrincipalAccounts(mergedRaw);
  const merged = {
    ...(prev || {}),
    ...prof,
    schemaVer: INDEX_SCHEMA_VER,
    twitch: prof.twitch || prev?.twitch || null,
    twitchUrl: prof.twitchUrl || prev?.twitchUrl || null,
    twitter: prof.twitter || prev?.twitter || null,
    twitterUrl: prof.twitterUrl || prev?.twitterUrl || null,
    youtubeUrl: prof.youtubeUrl || prev?.youtubeUrl || null,
    kickUrl: prof.kickUrl || prev?.kickUrl || null,
    currentTeam: prof.currentTeam !== undefined ? prof.currentTeam : (prev?.currentTeam || prev?.team || ''),
    currentTeamLogo: prof.currentTeamLogo !== undefined ? prof.currentTeamLogo : (prev?.currentTeamLogo || ''),
    formerTeams: prof.formerTeams?.length ? prof.formerTeams : (prev?.formerTeams || []),
    teamHistory: prof.teamHistory?.length ? prof.teamHistory : (prev?.teamHistory || []),
    teamLogos: { ...(prev?.teamLogos || {}), ...(prof.teamLogos || {}) },
    isRetired: prof.isRetired ?? prev?.isRetired ?? false,
    hadProHistory: Boolean(prof.hadProHistory || prev?.hadProHistory || prof.hasLeaguepedia || prev?.hasLeaguepedia),
    avatarUrl: prof.twitchAvatarUrl || prof.avatarUrl || prev?.twitchAvatarUrl || prev?.avatarUrl || '',
    twitchAvatarUrl: prof.twitchAvatarUrl || prev?.twitchAvatarUrl || '',
    fullResolvedAt: prof.fullResolvedAt || (replaceAccounts ? Date.now() : (prev?.fullResolvedAt || 0)),
    accounts: activeAccounts,
    archivedAccountsCount: Math.max(Number(prof.archivedAccountsCount || 0), archivedCount)
  };
  applyClassification(merged);
  idx.bySlug[prof.slug] = merged;
  for (const acc of merged.accounts || []) {
    const k = normalizeRiotIdKey(acc.riotId);
    if (k) idx.byRiotId[k] = { slug: merged.slug, ts: Date.now() };
    const ck = compactRiotIdKey(acc.riotId);
    if (ck && ck !== k) idx.byRiotId[ck] = { slug: merged.slug, ts: Date.now() };
  }
  scheduleSaveIndex();
  return merged;
}

function isUuidDummyAccount(acc) {
  return /^[\da-f]{8}-[\da-f]{4}-/i.test(String(acc?.gameName || acc?.riotId || ''));
}

function accountRecencyMs(acc) {
  const ts = Date.parse(acc?.lastPlayedAt || '') || 0;
  return ts > 0 ? ts : 0;
}

function selectActivePrincipalAccounts(accounts = [], { maxActive = MAX_ACTIVE_ACCOUNTS } = {}) {
  const clean = (accounts || []).filter(a => a?.riotId && !isUuidDummyAccount(a) && !a.deleted);
  if (!clean.length) return { activeAccounts: [], archivedCount: 0 };

  const nowMs = Date.now();
  const activeWindowMs = ACTIVE_RECENCY_DAYS * 86_400_000;
  const homeMainWindowMs = 100 * 86_400_000;

  const ranked = clean.filter(a => a.tier && a.tier !== 'UNRANKED');
  let pool = ranked.length ? ranked : clean;

  const isRecentActive = a => {
    if (a.live) return true;
    const rMs = accountRecencyMs(a);
    return rMs > 0 && (nowMs - rMs) <= activeWindowMs;
  };

  // Drop explicitly inactive TrackingThePros entries unless OPGG/DeepLoL saw a match within 35d
  const ttpPruned = pool.filter(a => !a.ttpInactive || isRecentActive(a));
  if (ttpPruned.length) pool = ttpPruned;

  // Keep ALL currently active accounts across ANY server (EUW, NA, KR, EUNE, etc.)
  const recentConfirmed = pool.filter(isRecentActive);
  const hasStrongMain = pool.some(a => ((a.wins || 0) + (a.losses || 0)) >= 120 && (a.score || 0) >= 3900);

  if (recentConfirmed.length > 0) {
    const activeRegions = new Set(recentConfirmed.map(a => String(a.server || a.regionCode || 'EUW').toUpperCase()));
    const kept = [...recentConfirmed];
    const keptKeys = new Set(kept.map(a => `${compactRiotIdKey(a.riotId)}:${String(a.server || a.regionCode || 'EUW').toUpperCase()}`));

    // When grinding away (e.g. NA/KR bootcamp), retain 1 primary high-volume account per absent home server (if <= 100d or high-LP Apex main)
    const absentCandidates = new Map();
    for (const a of pool) {
      const srv = String(a.server || a.regionCode || 'EUW').toUpperCase();
      if (activeRegions.has(srv)) continue;
      const k = `${compactRiotIdKey(a.riotId)}:${srv}`;
      if (keptKeys.has(k)) continue;
      const games = (a.wins || 0) + (a.losses || 0);
      const rMs = accountRecencyMs(a);
      const isDecayed75 = a.tier === 'DIAMOND' && Number(a.lp) === 75;
      const validHomeMain = (games >= 200 && (rMs === 0 || (nowMs - rMs) <= homeMainWindowMs))
        || (a.inDeepLol && rMs > 0 && (nowMs - rMs) <= homeMainWindowMs && !a.ttpInactive && games >= 50)
        || ((a.score || 0) >= 4200 && games >= 150 && !isDecayed75);
      if (!validHomeMain) continue;
      const prevBest = absentCandidates.get(srv);
      const weight = games + (a.score || 0) * 0.5 + (rMs > 0 ? 1000 : 0);
      if (!prevBest || weight > prevBest.weight) {
        absentCandidates.set(srv, { acc: a, weight });
      }
    }
    for (const { acc } of absentCandidates.values()) {
      const srv = String(acc.server || acc.regionCode || 'EUW').toUpperCase();
      kept.push(acc);
      keptKeys.add(`${compactRiotIdKey(acc.riotId)}:${srv}`);
    }

    // Also include high-volume non-decayed Apex mains if under limit & played within 100d
    for (const a of pool) {
      if (kept.length >= maxActive) break;
      const srv = String(a.server || a.regionCode || 'EUW').toUpperCase();
      const k = `${compactRiotIdKey(a.riotId)}:${srv}`;
      if (keptKeys.has(k)) continue;
      const games = (a.wins || 0) + (a.losses || 0);
      const isDecayed75 = a.tier === 'DIAMOND' && Number(a.lp) === 75;
      const rMs = accountRecencyMs(a);
      if (!isDecayed75 && (a.score || 0) >= 4200 && games >= 200 && (rMs === 0 || (nowMs - rMs) <= homeMainWindowMs)) {
        kept.push(a);
        keptKeys.add(k);
      }
    }
    pool = kept;
  } else if (hasStrongMain) {
    // Offseason / older activity: prune decayed Diamond 75 LP alts & zero-game alts when active Master+ mains exist
    const nonDecayed = pool.filter(a => !(a.tier === 'DIAMOND' && Number(a.lp) === 75 && (!a.inDeepLol || (!accountRecencyMs(a) && ((a.wins || 0) + (a.losses || 0)) < 400))));
    if (nonDecayed.length) pool = nonDecayed;
    const withGames = pool.filter(a => (a.wins || 0) + (a.losses || 0) >= 20 || a.live || accountRecencyMs(a) > 0);
    if (withGames.length) pool = withGames;
  } else {
    // Fallback: keep dated ranked accounts within 45d of newest match + strong cross-server accounts
    const dated = pool.filter(a => accountRecencyMs(a) > 0);
    if (dated.length) {
      const newestMs = Math.max(...dated.map(accountRecencyMs));
      const nearNewest = dated.filter(a => (newestMs - accountRecencyMs(a)) <= 45 * 86_400_000);
      pool = nearNewest.length ? nearNewest : dated;
    }
  }

  // Sort strictly by: Live > Active within 35d (most recent match first) > High LP / Games volume
  const scored = [...pool].sort((a, b) => {
    if (Boolean(b.live) !== Boolean(a.live)) return b.live ? 1 : -1;
    const actA = isRecentActive(a) ? 1 : 0;
    const actB = isRecentActive(b) ? 1 : 0;
    if (actB !== actA) return actB - actA;
    const rA = accountRecencyMs(a);
    const rB = accountRecencyMs(b);
    if (actA && actB && rA !== rB) {
      // Within 48h difference, let recent timestamp win directly so "Jugó hoy" is always #1
      if ((nowMs - Math.max(rA, rB)) <= 14 * 86_400_000 || Math.abs(rB - rA) > 3 * 86_400_000) {
        return rB - rA;
      }
    }
    if (rA !== rB && Math.abs(rB - rA) > 7 * 86_400_000) return rB - rA;
    const gA = (a.wins || 0) + (a.losses || 0);
    const gB = (b.wins || 0) + (b.losses || 0);
    const pA = (a.score || 0) * 0.65 + Math.min(2500, gA * 3) + (a.inOpgg ? 400 : 0) + (a.inDeepLol ? 300 : 0);
    const pB = (b.score || 0) * 0.65 + Math.min(2500, gB * 3) + (b.inOpgg ? 400 : 0) + (b.inDeepLol ? 300 : 0);
    return (pB - pA) || (rB - rA);
  });

  const activeAccounts = scored.slice(0, maxActive);
  const archivedCount = Math.max(0, clean.length - activeAccounts.length);
  return { activeAccounts, archivedCount };
}

function mergeAccountLists(baseAccs = [], extraAccs = []) {
  const dispPriority = x => (x.inOpgg ? 3 : 0) + (x.inLolpros ? 3 : 0) + (x.inTtp ? 2 : 0) + (/\s/.test(x.riotId) ? 1 : 0);
  const byKey = new Map();
  for (const a of [...baseAccs, ...extraAccs]) {
    if (!a?.riotId) continue;
    const reg = String(a.regionCode || a.server || 'euw').toLowerCase();
    const k = `${compactRiotIdKey(a.riotId)}:${reg}`;
    const prev = byKey.get(k);
    if (!prev) {
      byKey.set(k, { ...a });
    } else {
      const prevGames = (prev.wins || 0) + (prev.losses || 0);
      const curGames = (a.wins || 0) + (a.losses || 0);
      const bestDisplayRiotId = dispPriority(a) > dispPriority(prev) ? a.riotId : prev.riotId;
      const bestParts = bestDisplayRiotId.split('#');
      const prevPlayed = accountRecencyMs(prev);
      const curPlayed = accountRecencyMs(a);
      const bestPlayedAt = curPlayed > prevPlayed ? a.lastPlayedAt : (prev.lastPlayedAt || a.lastPlayedAt || null);
      // Prefer live OP.GG rank strictly when available; otherwise prefer higher non-unranked score
      const preferRank = a.inOpgg ? a : (prev.inOpgg ? prev : ((a.score || 0) >= (prev.score || 0) ? a : prev));
      const useCurGames = a.inOpgg ? true : (prev.inOpgg ? false : (curGames >= prevGames));
      byKey.set(k, {
        ...prev,
        ...a,
        riotId: bestDisplayRiotId,
        gameName: bestParts[0] || a.gameName || prev.gameName,
        tagLine: bestParts[1] || a.tagLine || prev.tagLine,
        tier: preferRank.tier || a.tier || prev.tier,
        tierEs: preferRank.tierEs || a.tierEs || prev.tierEs,
        division: preferRank.division ?? a.division ?? prev.division,
        lp: preferRank.lp ?? a.lp ?? prev.lp,
        rankLabel: preferRank.rankLabel || a.rankLabel || prev.rankLabel,
        shortRankLabel: preferRank.shortRankLabel || a.shortRankLabel || prev.shortRankLabel,
        tierImage: preferRank.tierImage || a.tierImage || prev.tierImage,
        tierColor: preferRank.tierColor || a.tierColor || prev.tierColor,
        score: a.inOpgg ? (a.score || 0) : (prev.inOpgg ? (prev.score || 0) : Math.max(a.score || 0, prev.score || 0)),
        wins: useCurGames ? (a.wins || 0) : (prev.wins || 0),
        losses: useCurGames ? (a.losses || 0) : (prev.losses || 0),
        winRate: useCurGames ? (a.winRate || 0) : (prev.winRate || 0),
        profileIcon: a.profileIcon || prev.profileIcon || '',
        live: Boolean(a.live || prev.live),
        inDeepLol: Boolean(a.inDeepLol || prev.inDeepLol),
        inLolpros: Boolean(a.inLolpros || prev.inLolpros),
        inTtp: Boolean(a.inTtp || prev.inTtp),
        inOpgg: Boolean(a.inOpgg || prev.inOpgg),
        ttpInactive: (a.inDeepLol || prev.inDeepLol || a.inLolpros || prev.inLolpros) ? false : Boolean(a.ttpInactive && prev.ttpInactive),
        deleted: Boolean(a.deleted || prev.deleted),
        topChamps: (a.topChamps?.length ? a.topChamps : prev.topChamps) || undefined,
        lastPlayedAt: bestPlayedAt,
        lastActiveAt: bestPlayedAt || a.lastActiveAt || prev.lastActiveAt || null
      });
    }
  }
  return Array.from(byKey.values());
}

function normalizeLolprosPlayer(raw) {
  if (!raw?.name || !raw?.slug) return null;
  const leagues = Array.isArray(raw.leagues) ? raw.leagues.map(l => ({
    name: l.name,
    shorthand: l.shorthand || l.name,
    logo: l.logo?.url || ''
  })) : [];
  const twitch = extractHandle(raw.social_media?.twitch);
  const twitter = extractHandle(raw.social_media?.twitter);
  const hasLeaguepedia = Boolean(cleanSocialLink(raw.social_media?.leaguepedia) || cleanSocialLink(raw.social_media?.gamesoflegends));
  const isStreamer = Boolean(twitch);
  if (!leagues.length && !hasLeaguepedia && !isStreamer && !(raw.league_player?.accounts?.length)) return null;

  const accounts = (raw.league_player?.accounts || []).map(a => {
    const tRaw = String(a.rank?.tier || '90_unranked').toLowerCase();
    const tier = TIER_MAP_LOLPROS[tRaw] || 'UNRANKED';
    const lp = Number(a.rank?.league_points ?? 0);
    const wins = Number(a.rank?.wins ?? 0);
    const losses = Number(a.rank?.losses ?? 0);
    const games = wins + losses;
    const isApex = tier === 'MASTER' || tier === 'GRANDMASTER' || tier === 'CHALLENGER';
    const division = isApex ? '' : divToRoman(a.rank?.division);
    const gn = String(a.gamename || '').trim();
    const tl = String(a.tagline || '').trim();
    const server = String(a.server || 'EUW').toUpperCase();
    const divVal = Number(a.rank?.division || 0);
    const divBonus = (tier !== 'UNRANKED' && !isApex && divVal >= 1 && divVal <= 4) ? (5 - divVal) * 100 : 0;
    const computedScore = (TIER_SCORE_BASE[tier] || 0) + divBonus + lp;
    return {
      uuid: a.uuid,
      riotId: gn && tl ? `${gn}#${tl}` : (a.summoner_name || ''),
      gameName: gn,
      tagLine: tl,
      server,
      regionCode: server.toLowerCase(),
      profileIcon: a.profile_icon_id ? `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/profileicon/${a.profile_icon_id}.png` : '',
      puuid: a.encrypted_puuid || null,
      tier,
      tierEs: TIER_ES[tier] || tier,
      division,
      lp,
      rankLabel: tier === 'UNRANKED' ? 'Unranked' : (isApex ? `${TIER_ES[tier] || tier} · ${lp} LP` : `${TIER_ES[tier] || tier} ${division} - ${lp} LP`),
      shortRankLabel: tier === 'UNRANKED' ? 'Unranked' : (isApex ? `${lp} LP` : `${division} - ${lp} LP`),
      tierImage: medalUrl(tier),
      tierColor: TIER_COLORS[tier] || '#94a3b8',
      wins,
      losses,
      winRate: games > 0 ? Math.round((wins / games) * 100) : 0,
      score: computedScore,
      inLolpros: true,
      lastPlayedAt: null,
      rankUpdatedAt: a.rank?.created_at || null,
      lastActiveAt: null,
    };
  }).filter(a => a.gameName && a.tagLine);

  const prof = {
    uuid: raw.uuid,
    name: raw.name,
    slug: raw.slug,
    country: raw.country || '',
    role: POS_MAP[String(raw.league_player?.position || '').toLowerCase()] || 'FLEX',
    hasLeaguepedia,
    hadProHistory: leagues.length > 0 || hasLeaguepedia,
    isStreamer,
    team: leagues[0]?.shorthand || '',
    currentTeam: leagues[0]?.shorthand || '',
    twitch,
    twitchUrl: twitch ? `https://www.twitch.tv/${encodeURIComponent(twitch)}` : null,
    twitter,
    twitterUrl: twitter ? `https://x.com/${encodeURIComponent(twitter)}` : null,
    leagues,
    avatarUrl: accounts[0]?.profileIcon || '',
    accounts,
    updatedAt: Date.now()
  };
  return applyClassification(prof);
}

function normalizeDeepLolProfile(raw) {
  const name = cleanSocialLink(raw?.name) || cleanSocialLink(raw?.player_name);
  if (!name) return null;
  const statusStr = String(raw?.status || '').toLowerCase();
  const hasLeaguepedia = Boolean(cleanSocialLink(raw?.leaguepedia));
  const twitchUrlRaw = cleanSocialLink(raw?.twitch);
  const twitch = extractHandle(twitchUrlRaw);
  const twitter = extractHandle(raw?.twitter);
  const youtubeUrl = cleanSocialLink(raw?.youtube);
  const kickUrl = cleanSocialLink(raw?.kick);
  const team = cleanSocialLink(raw?.team_al) || cleanSocialLink(raw?.team_alias) || cleanSocialLink(raw?.pro_team_al) || cleanSocialLink(raw?.team) || '';
  const isStreamer = Boolean(twitch || kickUrl || cleanSocialLink(raw?.afreecatv) || cleanSocialLink(raw?.chzzk) || statusStr === 'streamer');
  const slug = slugifyName(cleanSocialLink(raw?.url_name) || name);

  const accounts = (raw?.account_list || []).map(a => {
    const gn = String(a.riot_id || '').trim();
    const tl = String(a.riot_tag || '').trim();
    if (!gn || !tl) return null;
    const plat = String(a.platform_id || 'EUW1').toUpperCase();
    const rMap = REGION_FROM_PLATFORM[plat] || { server: plat.replace(/\d+$/, ''), regionCode: plat.replace(/\d+$/, '').toLowerCase() };
    const tInfo = parseDeepLolTier(a.tier, a.lp);
    return {
      riotId: `${gn}#${tl}`,
      gameName: gn,
      tagLine: tl,
      server: rMap.server,
      regionCode: rMap.regionCode,
      profileIcon: '',
      puuid: a.puu_id || null,
      ...tInfo,
      wins: 0,
      losses: 0,
      winRate: 0,
      live: Boolean(a.live),
      inDeepLol: true,
      lastPlayedAt: a.last_game_date ? new Date(Number(a.last_game_date) * 1000).toISOString() : null,
      lastActiveAt: a.last_game_date ? new Date(Number(a.last_game_date) * 1000).toISOString() : null,
    };
  }).filter(Boolean);

  const prof = {
    name,
    slug,
    deepLolName: cleanSocialLink(raw?.url_name) || name,
    deepLolStatus: statusStr === 'pro' ? 'pro' : 'streamer',
    hasLeaguepedia,
    hadProHistory: statusStr === 'pro' || hasLeaguepedia,
    country: cleanSocialLink(raw?.nation) || '',
    team,
    currentTeam: team,
    role: POS_MAP[String(raw?.position || '').toLowerCase()] || 'FLEX',
    isStreamer,
    twitch,
    twitchUrl: twitchUrlRaw || (twitch ? `https://www.twitch.tv/${encodeURIComponent(twitch)}` : null),
    twitter,
    twitterUrl: twitter ? `https://x.com/${encodeURIComponent(twitter)}` : null,
    youtubeUrl,
    kickUrl,
    leagues: [],
    avatarUrl: accounts[0]?.profileIcon || '',
    accounts,
    updatedAt: Date.now()
  };
  return applyClassification(prof);
}

let teamLogoCache = null;

function cleanTeamLookupName(rawName = '') {
  return String(rawName || '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function teamLogoCacheKey(rawName = '') {
  return cleanTeamLookupName(rawName).toLowerCase();
}

function loadTeamLogosCache() {
  if (teamLogoCache) return teamLogoCache;
  try {
    if (fs.existsSync(TEAM_LOGOS_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TEAM_LOGOS_CACHE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        teamLogoCache = parsed;
        return teamLogoCache;
      }
    }
  } catch { /* ignore */ }
  teamLogoCache = {};
  return teamLogoCache;
}

function saveTeamLogosCache(map) {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(TEAM_LOGOS_CACHE_FILE, JSON.stringify(map), 'utf8');
  } catch { /* ignore */ }
}

let liquipediaBlockedUntil = 0;
let leaguepediaBlockedUntil = 0;

function getCachedTeamLogoUrl(teamName, leagues = []) {
  const clean = cleanTeamLookupName(teamName);
  if (!clean) return '';
  const k = clean.toLowerCase();
  const alias = (TEAM_ALIAS_MAP[k] || '').toLowerCase();
  const cache = loadTeamLogosCache();
  const hit = (alias && cache[alias]?.url ? cache[alias] : null) || (cache[k]?.url ? cache[k] : null) || cache[k] || (alias ? cache[alias] : null);
  if (hit?.url) return hit.url;
  const lg = (leagues || []).find(l => l?.logo && (String(l.shorthand || '').toLowerCase() === k || String(l.name || '').toLowerCase() === k));
  return lg?.logo || '';
}

/** Resolves official Leaguepedia team logos in a single batch and caches on disk (14d TTL) */
async function resolveTeamLogosMap(teamNames = []) {
  const cache = loadTeamLogosCache();
  const now = Date.now();
  const POSITIVE_TTL = 14 * 24 * 3600_000;
  const MISS_TTL = 3 * 24 * 3600_000;

  const out = {};
  const toQuery = [];
  const aliasPairs = [];

  for (const raw of teamNames) {
    const clean = cleanTeamLookupName(raw);
    if (!clean) continue;
    const k = clean.toLowerCase();
    const mapped = TEAM_ALIAS_MAP[k] || clean;
    const mk = mapped.toLowerCase();
    const hit = (cache[mk]?.url ? cache[mk] : null) || (cache[k]?.url ? cache[k] : null) || cache[mk] || cache[k];
    const ttl = hit?.url ? POSITIVE_TTL : MISS_TTL;
    if (hit && (now - Number(hit.ts || 0)) < ttl) {
      if (hit.url) {
        out[raw] = hit.url;
        out[clean] = hit.url;
      }
      continue;
    }
    if (!toQuery.includes(mapped)) toQuery.push(mapped);
    if (clean !== mapped && !toQuery.includes(clean)) toQuery.push(clean);
    aliasPairs.push({ raw, clean, k, mapped, mk });
  }

  if (toQuery.length && Date.now() >= leaguepediaBlockedUntil) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    try {
      const clauses = toQuery.slice(0, 18).map(t => {
        const escQ = t.replace(/"/g, '\\"');
        return `Name="${escQ}" OR Short="${escQ}"`;
      });
      const cqUrl = `${LEAGUEPEDIA_API}?action=cargoquery&tables=Teams&fields=Name,Short,Image&where=${encodeURIComponent(clauses.join(' OR '))}&limit=50&format=json`;
      const cq = await fetch(cqUrl, { headers: { 'User-Agent': 'MAVA-LoL-Coach/1.1' }, signal: controller.signal }).then(r => r.ok ? r.json() : null);
      if (!cq || cq.error) {
        if (cq?.error?.code === 'ratelimited') leaguepediaBlockedUntil = Date.now() + 90_000;
        return out;
      }
      const rows = (cq.cargoquery || []).map(x => x?.title).filter(r => r?.Image);
      const files = [...new Set(rows.map(r => `File:${r.Image}`))];
      let fileUrls = {};
      let imgQueryOk = !files.length;
      if (files.length) {
        const imgUrl = `${LEAGUEPEDIA_API}?action=query&titles=${encodeURIComponent(files.slice(0, 50).join('|'))}&prop=imageinfo&iiprop=url&format=json`;
        const ij = await fetch(imgUrl, { headers: { 'User-Agent': 'MAVA-LoL-Coach/1.1' }, signal: controller.signal }).then(r => r.ok ? r.json() : null);
        if (ij?.error?.code === 'ratelimited') {
          leaguepediaBlockedUntil = Date.now() + 90_000;
        } else if (ij?.query?.pages) {
          imgQueryOk = true;
          for (const p of Object.values(ij.query.pages || {})) {
            const fname = String(p?.title || '').replace(/^File:/i, '').trim();
            const u = p?.imageinfo?.[0]?.url || '';
            if (fname && u) fileUrls[fname.toLowerCase()] = u;
          }
        }
      }
      for (const r of rows) {
        const u = fileUrls[String(r.Image || '').trim().toLowerCase()] || '';
        if (!u) continue;
        if (r.Name) cache[String(r.Name).trim().toLowerCase()] = { ts: now, url: u };
        if (r.Short) cache[String(r.Short).trim().toLowerCase()] = { ts: now, url: u };
      }
      for (const ap of aliasPairs) {
        const resolved = cache[ap.mk]?.url || cache[ap.k]?.url || '';
        if (resolved || imgQueryOk) {
          cache[ap.k] = { ts: now, url: resolved };
        }
        if (resolved) {
          out[ap.raw] = resolved;
          out[ap.clean] = resolved;
        }
      }
      saveTeamLogosCache(cache);
    } catch { /* ignore */ } finally {
      clearTimeout(timer);
    }
  }
  return out;
}

/** Fetches Pro Player team history & logos directly from Leaguepedia Cargo API */
async function fetchLeaguepediaPlayerHistory(playerName) {
  if (Date.now() < leaguepediaBlockedUntil) return null;
  const escName = String(playerName || '').replace(/"/g, '\\"').trim();
  if (!escName) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);
  try {
    const pUrl = `${LEAGUEPEDIA_API}?action=cargoquery&tables=Players&fields=ID,Player,Name,Team,Team2,IsRetired&where=${encodeURIComponent(`ID="${escName}" OR Player="${escName}"`)}&limit=10&format=json`;
    const rUrl = `${LEAGUEPEDIA_API}?action=cargoquery&tables=RosterChanges&fields=Player,Team,Date_Sort,Direction,Role&where=${encodeURIComponent(`Player="${escName}"`)}&order_by=Date_Sort%20ASC&limit=100&format=json`;
    const [pJson, rJson] = await Promise.all([
      fetch(pUrl, { headers: { 'User-Agent': 'MAVA-LoL-Coach/1.1' }, signal: controller.signal }).then(r => r.ok ? r.json() : null),
      fetch(rUrl, { headers: { 'User-Agent': 'MAVA-LoL-Coach/1.1' }, signal: controller.signal }).then(r => r.ok ? r.json() : null)
    ]);
    if (pJson?.error?.code === 'ratelimited' || rJson?.error?.code === 'ratelimited') {
      leaguepediaBlockedUntil = Date.now() + 90_000;
      return null;
    }

    const pRows = (pJson?.cargoquery || []).map(x => x?.title).filter(Boolean);
    const playerRow = pRows.find(r => String(r.Player || '').toLowerCase() === String(playerName).toLowerCase())
      || pRows.find(r => r.IsRetired === '0')
      || pRows[0]
      || null;
    const rcRows = (rJson?.cargoquery || []).map(x => x?.title).filter(r => r?.Team);
    if (!playerRow && !rcRows.length) return null;

    const currentTeamRaw = cleanSocialLink(playerRow?.Team) || cleanSocialLink(playerRow?.Team2) || '';
    const stints = [];
    for (const r of rcRows) {
      const teamName = cleanTeamLookupName(r.Team);
      if (!teamName) continue;
      const dateStr = String(r['Date Sort'] || r.Date_Sort || '').slice(0, 10);
      const dir = String(r.Direction || '').toLowerCase();
      const prev = stints[stints.length - 1];
      if (dir === 'join') {
        if (prev && prev.team.toLowerCase() === teamName.toLowerCase() && !prev.end) continue;
        stints.push({ team: teamName, start: dateStr, end: '' });
      } else if (dir === 'leave') {
        const openIdx = [...stints].reverse().findIndex(s => s.team.toLowerCase() === teamName.toLowerCase() && !s.end);
        if (openIdx >= 0) {
          stints[stints.length - 1 - openIdx].end = dateStr;
        } else {
          stints.push({ team: teamName, start: dateStr, end: dateStr });
        }
      }
    }

    // Merge consecutive stints on same org within <= 45d gap (e.g. yearly contract renewals)
    const condensed = [];
    for (const s of stints) {
      const prev = condensed[condensed.length - 1];
      if (prev && prev.team.toLowerCase() === s.team.toLowerCase()) {
        prev.end = s.end || '';
      } else {
        condensed.push({ ...s });
      }
    }
    if (currentTeamRaw) {
      const lastSame = condensed.findLast?.(s => s.team.toLowerCase() === currentTeamRaw.toLowerCase());
      if (lastSame && !lastSame.end) lastSame.isCurrent = true;
      else if (!condensed.some(s => s.isCurrent)) condensed.push({ team: currentTeamRaw, start: '', end: '', isCurrent: true });
    }

    const teamHistory = condensed.map(s => {
      const isCurrent = Boolean(s.isCurrent || (!s.end && currentTeamRaw && s.team.toLowerCase() === currentTeamRaw.toLowerCase()));
      const period = s.start ? `${s.start} — ${isCurrent ? 'Present' : (s.end || '?')}` : (isCurrent ? 'Present' : '');
      return { period, team: s.team, isCurrent };
    });

    const seenFormer = new Set();
    const formerTeams = [];
    for (const item of teamHistory) {
      if (item.isCurrent || (currentTeamRaw && item.team.toLowerCase() === currentTeamRaw.toLowerCase())) continue;
      const tk = item.team.toLowerCase();
      if (!seenFormer.has(tk)) {
        seenFormer.add(tk);
        formerTeams.push(item.team);
      }
    }

    const logos = await resolveTeamLogosMap([currentTeamRaw, ...teamHistory.map(h => h.team), ...formerTeams]).catch(() => ({}));
    const enrichedHistory = teamHistory.map(h => ({
      ...h,
      logo: logos[h.team] || getCachedTeamLogoUrl(h.team) || ''
    }));
    const isRetFlag = playerRow?.IsRetired === '1' || (!currentTeamRaw && enrichedHistory.length > 0);
    return {
      ts: Date.now(),
      found: Boolean(currentTeamRaw || enrichedHistory.length),
      logoVersion: 3,
      currentTeam: currentTeamRaw,
      currentTeamLogo: (currentTeamRaw && (logos[currentTeamRaw] || getCachedTeamLogoUrl(currentTeamRaw))) || '',
      formerTeams,
      teamHistory: enrichedHistory,
      isRetired: Boolean(isRetFlag)
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches Current Team, Former Teams, Logos & Retired status (Leaguepedia Cargo primary + Liquipedia fallback, cached 7 days) */
export async function fetchPlayerProTeamHistory(playerName) {
  const cleanName = String(playerName || '').trim();
  if (!cleanName) return null;
  const cache = loadTeamHistCache();
  const key = slugifyName(cleanName);
  const hit = cache[key];
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  if (hit && (Date.now() - Number(hit.ts || 0)) < WEEK_MS && hit.logoVersion === 3 && (hit.teamHistory?.length || hit.currentTeam)) {
    return hit;
  }
  if (teamInFlight.has(key)) return teamInFlight.get(key);

  const job = (async () => {
    try {
      // If cached with older logoVersion (or missing teamHistory), upgrade smoothly via Leaguepedia / logo resolver
      if (hit && (Date.now() - Number(hit.ts || 0)) < WEEK_MS && hit.found && (hit.teamHistory?.length || hit.currentTeam)) {
        const logos = await resolveTeamLogosMap([hit.currentTeam, ...(hit.teamHistory || []).map(h => h.team), ...(hit.formerTeams || [])]).catch(() => ({}));
        hit.currentTeamLogo = (hit.currentTeam && (logos[hit.currentTeam] || getCachedTeamLogoUrl(hit.currentTeam))) || '';
        hit.teamHistory = (hit.teamHistory || []).map(h => ({ ...h, logo: logos[h.team] || getCachedTeamLogoUrl(h.team) || h.logo || '' }));
        hit.logoVersion = 3;
        cache[key] = hit;
        saveTeamHistCache(cache);
        return hit;
      }

      const lpEntry = await fetchLeaguepediaPlayerHistory(cleanName);
      if (lpEntry?.found && (lpEntry.teamHistory?.length || lpEntry.currentTeam)) {
        cache[key] = lpEntry;
        saveTeamHistCache(cache);
        return lpEntry;
      }

      if (Date.now() < liquipediaBlockedUntil) return hit || null;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const url = `${LIQUIPEDIA_API}?action=parse&page=${encodeURIComponent(cleanName)}&prop=text|categories&format=json&redirects=1`;
        const res = await fetch(url, {
          headers: { 'User-Agent': 'MAVA-LoL-Coach/1.1 (desktop-app)', 'Accept-Encoding': 'gzip' },
          signal: controller.signal
        });
        if (res.status === 429 || res.status === 403) {
          liquipediaBlockedUntil = Date.now() + 10 * 60_000;
          return hit || null;
        }
        if (!res.ok) return hit || null;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) {
          liquipediaBlockedUntil = Date.now() + 10 * 60_000;
          return hit || null;
        }
        const json = await res.json();
        const html = json?.parse?.text?.['*'] || '';
        if (!html) {
          const empty = { ts: Date.now(), found: false, currentTeam: '', currentTeamLogo: '', formerTeams: [], teamHistory: [], isRetired: false, logoVersion: 3 };
          cache[key] = empty;
          saveTeamHistCache(cache);
          return empty;
        }

        const cats = JSON.stringify(json?.parse?.categories || []);
        const isRetired = /Retired/i.test(cats) || /Status:[\s\S]{0,80}Retired/i.test(html.slice(0, 8000));

        let currentTeam = '';
        const teamRowMatch = html.match(/infobox-cell-2[^>]*>\s*Team:?<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/i);
        if (teamRowMatch) {
          currentTeam = decodeHtmlEntities(teamRowMatch[1]);
        }

        const histIdx = html.indexOf('>History<');
        const teamHistory = [];
        if (histIdx >= 0) {
          const slice = html.slice(histIdx, histIdx + 5500);
          const rowRe = /<tr[^>]*>\s*<td[^>]*class="[^"]*th-mono[^"]*"[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi;
          let rm;
          while ((rm = rowRe.exec(slice)) !== null) {
            const period = decodeHtmlEntities(rm[1]);
            const teamTxt = decodeHtmlEntities(rm[2]);
            if (!teamTxt) continue;
            const isCurRow = /Present/i.test(period);
            if (isCurRow && !currentTeam) currentTeam = teamTxt;
            teamHistory.push({ period, team: teamTxt, isCurrent: isCurRow });
          }
        }

        const seenFormer = new Set();
        const formerTeams = [];
        for (const item of teamHistory) {
          if (item.isCurrent || (currentTeam && item.team.toLowerCase() === currentTeam.toLowerCase())) continue;
          const tk = item.team.toLowerCase();
          if (!seenFormer.has(tk)) {
            seenFormer.add(tk);
            formerTeams.push(item.team);
          }
        }

        const logos = await resolveTeamLogosMap([currentTeam, ...teamHistory.map(h => h.team), ...formerTeams]).catch(() => ({}));
        const enrichedHistory = teamHistory.map(h => ({
          ...h,
          logo: logos[h.team] || getCachedTeamLogoUrl(h.team) || ''
        }));

        const entry = {
          ts: Date.now(),
          found: true,
          logoVersion: 3,
          currentTeam,
          currentTeamLogo: (currentTeam && (logos[currentTeam] || getCachedTeamLogoUrl(currentTeam))) || '',
          formerTeams,
          teamHistory: enrichedHistory,
          isRetired: Boolean(isRetired || (teamHistory.length > 0 && !currentTeam))
        };
        cache[key] = entry;
        saveTeamHistCache(cache);
        return entry;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return hit || null;
    } finally {
      teamInFlight.delete(key);
    }
  })();

  teamInFlight.set(key, job);
  return job;
}

let ttpPlayersMem = null;
let ttpInFlight = null;

function normalizeOpggRegion(srv = 'euw') {
  const s = String(srv || 'euw').trim().toLowerCase();
  return OPGG_REGION_MAP[s] || s;
}

function parseTtpRankLabel(rankTxt = '') {
  const raw = String(rankTxt || '').replace(/,/g, '').trim();
  if (!raw || /unranked/i.test(raw)) {
    return parseDeepLolTier('UNRANKED');
  }
  const chMatch = raw.match(/^(?:Ch|Challenger)\s*(\d+)/i);
  if (chMatch) return parseDeepLolTier('CHALLENGER', Number(chMatch[1]));
  const gmMatch = raw.match(/^(?:GM|Grandmaster)\s*(\d+)/i);
  if (gmMatch) return parseDeepLolTier('GRANDMASTER', Number(gmMatch[1]));
  const mMatch = raw.match(/^Master\s*(\d+)/i);
  if (mMatch) return parseDeepLolTier('MASTER', Number(mMatch[1]));
  const divMatch = raw.match(/^(Diamond|Emerald|Platinum|Gold|Silver|Bronze|Iron)\s+(IV|III|II|I|\d+)(?:\s+(\d+))?/i);
  if (divMatch) {
    return parseDeepLolTier(`${divMatch[1].toUpperCase()} ${divMatch[2].toUpperCase()}`, divMatch[3] ? Number(divMatch[3]) : null);
  }
  return parseDeepLolTier(raw.toUpperCase());
}

/** Returns TrackingThePros index instantly from RAM/disk cache; kicks off background refresh if cold */
function loadTtpPlayersIndexSync() {
  const TTL_MS = 12 * 3600_000;
  if (ttpPlayersMem && (Date.now() - ttpPlayersMem.ts) < TTL_MS) {
    return ttpPlayersMem.items;
  }
  try {
    if (fs.existsSync(TTP_PLAYERS_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TTP_PLAYERS_CACHE_FILE, 'utf8'));
      if (parsed?.ts && Array.isArray(parsed.items) && (Date.now() - parsed.ts) < TTL_MS) {
        ttpPlayersMem = parsed;
        return parsed.items;
      }
    }
  } catch { /* ignore */ }
  loadTtpPlayersIndex().catch(() => []);
  return ttpPlayersMem?.items || [];
}

/** Loads TrackingThePros 2,300+ Pro/Streamer registry (cached 12h on disk) */
async function loadTtpPlayersIndex() {
  const TTL_MS = 12 * 3600_000;
  if (ttpPlayersMem && (Date.now() - ttpPlayersMem.ts) < TTL_MS) {
    return ttpPlayersMem.items;
  }
  try {
    if (fs.existsSync(TTP_PLAYERS_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TTP_PLAYERS_CACHE_FILE, 'utf8'));
      if (parsed?.ts && Array.isArray(parsed.items) && (Date.now() - parsed.ts) < TTL_MS) {
        ttpPlayersMem = parsed;
        return parsed.items;
      }
    }
  } catch { /* ignore */ }
  if (ttpInFlight) return ttpInFlight;

  ttpInFlight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(`${TTP_BASE_URL}/d/list_players`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: controller.signal
      });
      if (!res.ok) return ttpPlayersMem?.items || [];
      const json = await res.json();
      const rawList = Array.isArray(json?.data) ? json.data : [];
      const items = rawList
        .filter(p => p?.name && Number(p.player_accounts || 0) > 0)
        .map(p => ({
          id: p.id,
          name: String(p.name || '').trim(),
          slug: slugifyName(p.name_plug || p.name),
          plug: String(p.name_plug || p.name || '').trim(),
          team: cleanSocialLink(p.team_name) || '',
          region: String(p.current_region || p.home_region || '').trim(),
          role: POS_MAP[String(p.position || '').toLowerCase()] || 'FLEX',
          twitch: p.twitch_name ? String(p.twitch_name).trim().toLowerCase() : null,
          twitter: p.twitter_name ? String(p.twitter_name).trim() : null,
          avatarUrl: cleanSocialLink(p.img_url) || ''
        }));
      ttpPlayersMem = { ts: Date.now(), items };
      try {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
        fs.writeFileSync(TTP_PLAYERS_CACHE_FILE, JSON.stringify(ttpPlayersMem), 'utf8');
      } catch { /* ignore */ }
      return items;
    } catch {
      return ttpPlayersMem?.items || [];
    } finally {
      clearTimeout(timer);
      ttpInFlight = null;
    }
  })();
  return ttpInFlight;
}

function findTtpPlayerMatch(prof, ttpItems = []) {
  if (!prof || !ttpItems.length) return null;
  const slug = slugifyName(prof.slug || prof.name);
  const dlSlug = prof.deepLolName ? slugifyName(prof.deepLolName) : '';
  const tw = prof.twitch ? String(prof.twitch).trim().toLowerCase() : '';
  return ttpItems.find(p => p.slug === slug)
    || (tw ? ttpItems.find(p => p.twitch && p.twitch === tw) : null)
    || (dlSlug ? ttpItems.find(p => p.slug === dlSlug) : null)
    || null;
}

function ttpEntryToProfile(ttp) {
  if (!ttp?.name) return null;
  const prof = {
    name: ttp.name,
    slug: slugifyName(ttp.plug || ttp.name),
    country: '',
    role: ttp.role || 'FLEX',
    team: ttp.team || '',
    currentTeam: ttp.team || '',
    hadProHistory: Boolean(ttp.team),
    isStreamer: Boolean(ttp.twitch),
    twitch: ttp.twitch || null,
    twitchUrl: ttp.twitch ? `https://www.twitch.tv/${encodeURIComponent(ttp.twitch)}` : null,
    twitter: ttp.twitter || null,
    twitterUrl: ttp.twitter ? `https://x.com/${encodeURIComponent(ttp.twitter)}` : null,
    avatarUrl: ttp.avatarUrl || '',
    accounts: [],
    ttpPlug: ttp.plug,
    updatedAt: Date.now()
  };
  return applyClassification(prof);
}

/** Fetches all tracked cross-region accounts from TrackingThePros for a given player */
async function fetchTtpPlayerAccounts(ttpPlug) {
  if (!ttpPlug) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2400);
  try {
    const res = await fetch(`${TTP_BASE_URL}/player/${encodeURIComponent(ttpPlug)}/`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: controller.signal
    });
    if (!res.ok) return [];
    const html = await res.text();
    const accIdx = html.indexOf('Accounts');
    if (accIdx < 0) return [];
    const slice = html.slice(accIdx, accIdx + 6000);
    const tbodyMatch = slice.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
    if (!tbodyMatch) return [];

    const accounts = [];
    const rowRe = /<tr([^>]*)>\s*<td[^>]*>\s*<b>\s*\[([A-Za-z0-9]+)\]\s*<\/b>\s*([^<]+?)\s*<\/td>\s*<td[^>]*>\s*([^<]*?)\s*<\/td>/gi;
    let m;
    while ((m = rowRe.exec(tbodyMatch[1])) !== null) {
      const rowAttrs = m[1] || '';
      const server = String(m[2] || 'EUW').toUpperCase();
      const riotIdRaw = decodeHtmlEntities(m[3]).trim();
      const rankTxt = decodeHtmlEntities(m[4]).trim();
      if (!riotIdRaw.includes('#')) continue;
      const hashIdx = riotIdRaw.lastIndexOf('#');
      const gameName = riotIdRaw.slice(0, hashIdx).trim();
      const tagLine = riotIdRaw.slice(hashIdx + 1).trim();
      if (!gameName || !tagLine) continue;
      const regionCode = normalizeOpggRegion(server);
      const tInfo = parseTtpRankLabel(rankTxt);
      accounts.push({
        riotId: `${gameName}#${tagLine}`,
        gameName,
        tagLine,
        server,
        regionCode,
        profileIcon: '',
        ...tInfo,
        wins: 0,
        losses: 0,
        winRate: 0,
        inTtp: true,
        ttpInactive: /inactive_account/i.test(rowAttrs),
        lastPlayedAt: null
      });
    }
    return accounts;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function getOpggToolCaller() {
  const mod = await import('./opggClient.mjs');
  return mod.callOpggTool;
}

/** Verifies real-time rank, LP, W/L, top champions, and latest match date across ANY server via OP.GG MCP */
async function probeAccountViaOpgg(acc, callOpgg) {
  const gn = String(acc?.gameName || acc?.riotId?.split('#')[0] || '').trim();
  const tl = String(acc?.tagLine || acc?.riotId?.split('#')[1] || '').trim();
  const region = normalizeOpggRegion(acc?.regionCode || acc?.server || 'euw');
  if (!gn || !tl || !callOpgg) return null;

  const raceTimeout = (p, ms = 2200) => Promise.race([
    p,
    new Promise(resolve => setTimeout(() => resolve(null), ms))
  ]);

  try {
    const [pRes, mRes] = await Promise.all([
      raceTimeout(callOpgg('lol_get_summoner_profile', {
        game_name: gn,
        tag_line: tl,
        region,
        desired_output_fields: [
          'data.summoner.{game_name,tagline,profile_image_url}',
          'data.summoner.league_stats[].{game_type,lose,win,tier_info.{division,lp,tier}}',
          'data.summoner.most_champions.champion_stats[].{champion_name,play}'
        ]
      }).catch(() => null), 2200),
      raceTimeout(callOpgg('lol_list_summoner_matches', {
        game_name: gn,
        tag_line: tl,
        region,
        limit: 1,
        desired_output_fields: [
          'data.game_history[0].{created_at,game_type}'
        ]
      }).catch(() => null), 2200)
    ]);

    if (!pRes && !mRes) return null; // Timed out - don't treat as not found
    const sum = pRes?.data?.summoner;
    if (pRes && !sum?.game_name) {
      return { found: false };
    }
    const g0 = (mRes?.data?.game_history || [])[0];
    const lastPlayedAt = g0?.created_at ? (new Date(g0.created_at).toISOString()) : null;
    const server = String(acc?.server || region.toUpperCase()).toUpperCase();
    const regionCode = normalizeOpggRegion(acc?.regionCode || region);
    if (!sum?.game_name) {
      return lastPlayedAt ? { found: true, riotId: `${gn}#${tl}`, gameName: gn, tagLine: tl, server, regionCode, lastPlayedAt } : null;
    }

    const sq = (sum.league_stats || []).find(s => s.game_type === 'SOLORANKED');
    const ti = sq?.tier_info;
    const tStr = ti?.tier ? `${String(ti.tier).toUpperCase()}${ti.division ? ` ${divToRoman(ti.division)}` : ''}` : 'UNRANKED';
    const tInfo = parseDeepLolTier(tStr, ti?.lp ?? null, ti?.division ?? null);
    const wins = Number(sq?.win || 0);
    const losses = Number(sq?.lose || 0);
    const games = wins + losses;
    const topChamps = (sum.most_champions?.champion_stats || [])
      .slice(0, 12)
      .map(c => String(c.champion_name || '').trim())
      .filter(Boolean);

    return {
      found: true,
      riotId: sum.game_name && sum.tagline ? `${sum.game_name}#${sum.tagline}` : `${gn}#${tl}`,
      gameName: sum.game_name || gn,
      tagLine: sum.tagline || tl,
      server,
      regionCode,
      ...tInfo,
      wins,
      losses,
      winRate: games > 0 ? Math.round((wins / games) * 100) : 0,
      profileIcon: sum.profile_image_url || '',
      topChamps,
      lastPlayedAt,
      inOpgg: true
    };
  } catch (err) {
    if (/not found/i.test(String(err?.message || ''))) return { found: false };
    return null;
  }
}

function passesCrossRegionChampionCheck(candTopChamps = [], mainTopChamps = []) {
  if (!mainTopChamps.length) return true;
  if (!candTopChamps.length) return false;
  const norm = c => String(c || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const main12 = new Set(mainTopChamps.slice(0, 12).map(norm));
  const main6 = new Set(mainTopChamps.slice(0, 6).map(norm));
  const candTop2InMain6 = candTopChamps.slice(0, 2).filter(c => main6.has(norm(c))).length;
  const candTop5InMain12 = candTopChamps.slice(0, 5).filter(c => main12.has(norm(c))).length;
  return candTop2InMain6 >= 1 || candTop5InMain12 >= 2;
}

/** Discovers high-elo cross-region smurf accounts (e.g., NattyNatt#Lion NA Challenger, Drututt#USA NA) */
async function discoverCrossRegionAccounts(prof) {
  if (!prof?.name) return [];
  const exactNameLow = prof.name.trim().toLowerCase();
  const platforms = ['EUW1', 'NA1', 'KR', 'EUN1'];
  const queries = [prof.name.trim()];
  const discovered = [];

  await Promise.allSettled(
    platforms.map(async plat => {
      for (const q of queries) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1600);
        try {
          const url = `${DEEPLOL_API}/summoner/summoner-search-auto-complete?riot_id_name=${encodeURIComponent(q)}&riot_id_tag_line=&platform_id=${encodeURIComponent(plat)}`;
          const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: controller.signal });
          if (!res.ok) continue;
          const json = await res.json();
          const list = Array.isArray(json?.summoners) ? json.summoners : [];
          for (const s of list) {
            const rn = String(s.riot_id_name || '').trim();
            const rt = String(s.riot_id_tag_line || '').trim();
            const tUpper = String(s.tier || '').toUpperCase();
            if (!rn || !rt) continue;
            if (rn.toLowerCase() !== exactNameLow) continue;
            if (!['DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(tUpper)) continue;
            const rMap = REGION_FROM_PLATFORM[plat] || { server: plat, regionCode: normalizeOpggRegion(plat) };
            const tInfo = parseDeepLolTier(tUpper, null, s.division);
            discovered.push({
              riotId: `${rn}#${rt}`,
              gameName: rn,
              tagLine: rt,
              server: rMap.server,
              regionCode: rMap.regionCode,
              profileIcon: s.profile_id ? `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/profileicon/${s.profile_id}.png` : '',
              ...tInfo,
              wins: 0,
              losses: 0,
              winRate: 0,
              fromCrossAuto: true
            });
          }
        } catch { /* ignore */ } finally {
          clearTimeout(timer);
        }
      }
    })
  );
  return discovered;
}

async function fetchDeepLolDetail(name, status = 'streamer') {
  if (!name) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const st = status === 'pro' ? 'pro' : 'streamer';
    const url = `${DEEPLOL_API}/summoner/strm_pro_info?name=${encodeURIComponent(name)}&status=${encodeURIComponent(st)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: controller.signal });
    if (!res.ok) return null;
    const raw = await res.json();
    if (!raw?.name) return null;
    return normalizeDeepLolProfile(raw);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTwitchUserLight(twitchLogin) {
  const login = String(twitchLogin || '').trim().toLowerCase();
  if (!login) return null;
  const cachedVod = twitchVodCache.get(login);
  if (cachedVod) return cachedVod.data;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1400);
  try {
    const res = await fetch(TWITCH_GQL_URL, {
      method: 'POST',
      headers: { 'Client-Id': TWITCH_PUBLIC_CLIENT_ID, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `query { user(login: ${JSON.stringify(login)}) { id login displayName profileImageURL(width: 150) } }`
      }),
      signal: controller.signal
    });
    if (!res.ok) return null;
    const json = await res.json();
    const user = json?.data?.user;
    if (!user) return null;
    return { avatarUrl: user.profileImageURL || '', displayName: user.displayName || login, vods: null };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTwitchVodsForChannel(twitchLogin) {
  const login = String(twitchLogin || '').trim().toLowerCase();
  if (!login) return { avatarUrl: '', displayName: '', vods: [] };

  const cached = twitchVodCache.get(login);
  if (cached && Array.isArray(cached.data?.vods) && (Date.now() - cached.ts) < 12 * 60 * 1000) {
    return cached.data;
  }
  if (twitchInFlight.has(login)) return twitchInFlight.get(login);

  const job = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    try {
      const res = await fetch(TWITCH_GQL_URL, {
        method: 'POST',
        headers: {
          'Client-Id': TWITCH_PUBLIC_CLIENT_ID,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          query: `query { user(login: ${JSON.stringify(login)}) { id login displayName profileImageURL(width: 150) videos(first: 25, type: ARCHIVE) { edges { node { id title createdAt lengthSeconds } } } } }`
        }),
        signal: controller.signal
      });
      if (!res.ok) return { avatarUrl: '', displayName: login, vods: [] };
      const json = await res.json();
      const user = json?.data?.user;
      if (!user) return { avatarUrl: '', displayName: login, vods: [] };

      const vods = (user.videos?.edges || [])
        .map(e => e?.node)
        .filter(n => n?.id && n?.createdAt && Number(n?.lengthSeconds || 0) > 60)
        .map(n => {
          const startMs = Date.parse(n.createdAt) || 0;
          const lengthSec = Number(n.lengthSeconds || 0);
          return {
            id: String(n.id),
            title: String(n.title || ''),
            createdAt: n.createdAt,
            startMs,
            endMs: startMs + lengthSec * 1000,
            lengthSec,
            watchUrl: `https://www.twitch.tv/videos/${n.id}`
          };
        });

      const data = {
        avatarUrl: user.profileImageURL || '',
        displayName: user.displayName || login,
        vods
      };
      twitchVodCache.set(login, { ts: Date.now(), data });
      return data;
    } catch {
      return { avatarUrl: '', displayName: login, vods: [] };
    } finally {
      clearTimeout(timer);
      twitchInFlight.delete(login);
    }
  })();

  twitchInFlight.set(login, job);
  return job;
}

export async function searchTwitchVodCreators(query, limit = 8) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch(TWITCH_GQL_URL, {
      method: 'POST',
      headers: {
        'Client-Id': TWITCH_PUBLIC_CLIENT_ID,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        query: `query {
          searchFor(userQuery: ${JSON.stringify(q)}, platform: "web") {
            videos {
              items {
                id
                title
                lengthSeconds
                createdAt
                game { name }
                owner { login displayName profileImageURL(width: 150) }
              }
            }
          }
        }`
      }),
      signal: controller.signal
    });
    if (!res.ok) return [];
    const json = await res.json();
    const items = json?.data?.searchFor?.videos?.items || [];
    const seen = new Set();
    const out = [];
    for (const v of items) {
      if (v?.game?.name && !/league of legends/i.test(v.game.name)) continue;
      const login = String(v?.owner?.login || '').trim().toLowerCase();
      if (!login || seen.has(login)) continue;
      seen.add(login);
      out.push({
        login,
        displayName: v?.owner?.displayName || login,
        avatarUrl: v?.owner?.profileImageURL || '',
        vodId: String(v.id || ''),
        vodTitle: String(v.title || ''),
        createdAt: v.createdAt || '',
        lengthSeconds: Number(v.lengthSeconds || 0)
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchDeepLolCreators(query, { fast = false } = {}) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), fast ? 1400 : 2400);
  try {
    const [gn, tl] = q.includes('#') ? q.split('#').map(x => x.trim()) : [q, ''];
    const fetchList = async (str) => {
      const url = `${DEEPLOL_API}/summoner/pro-search-auto-complete?search_string=${encodeURIComponent(str)}&riot_id_tag_line=${encodeURIComponent(tl)}`;
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: controller.signal });
      if (!res.ok) return { pro: [], streamer: [] };
      return res.json();
    };
    let data = await fetchList(gn);
    // Fuzzy prefix retry for doubled-letter spellings like "pzzang" -> "PzZZang"
    if (!(data?.pro?.length || data?.streamer?.length) && gn.length >= 5) {
      data = await fetchList(gn.slice(0, 4));
    }

    const candidates = [
      ...(data?.pro || []).slice(0, 4).map(r => ({ raw: r, status: 'pro' })),
      ...(data?.streamer || []).slice(0, 5).map(r => ({ raw: r, status: 'streamer' }))
    ];

    if (fast) {
      // Ultra-fast autocomplete path: use already-indexed profiles if cached, or lightweight normalized cards + single top detail!
      const idx = loadIndex();
      return candidates.slice(0, 6).map(({ raw, status }) => {
        const base = normalizeDeepLolProfile({ ...raw, name: raw.player_name, status });
        if (!base) return null;
        const cached = idx.bySlug[base.slug];
        return cached ? { ...base, ...cached } : base;
      }).filter(Boolean);
    }

    const detailed = await Promise.all(
      candidates.slice(0, 6).map(async ({ raw, status }) => {
        const keyName = cleanSocialLink(raw.url_name) || cleanSocialLink(raw.player_name);
        const det = await fetchDeepLolDetail(keyName, status);
        return det || normalizeDeepLolProfile({ ...raw, name: raw.player_name, status });
      })
    );
    return detailed.filter(Boolean);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchLolprosCreators(query) {
  if (Date.now() < lolprosBlockedUntil) return [];
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1600);
  try {
    const res = await fetch(`https://api.lolpros.gg/es/search?query=${encodeURIComponent(q)}`, {
      headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0' },
      signal: controller.signal
    });
    if (res.status === 429) {
      lolprosBlockedUntil = Date.now() + 90_000;
      return [];
    }
    if (!res.ok) return [];
    const list = await res.json();
    if (!Array.isArray(list)) return [];
    return list.slice(0, 4).map(normalizeLolprosPlayer).filter(Boolean);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function searchProStreamers(query = '', { fast = false, rawMode = false } = {}) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const cacheKey = `${fast ? 'f' : 'd'}:${q.toLowerCase()}`;
  const mem = rawMode ? null : searchMemCache.get(cacheKey);
  if (mem && (Date.now() - mem.ts) < 10 * 60 * 1000) {
    return mem.items;
  }

  // Merge DeepLoL + LOLPROS + TrackingThePros registry without stalling cold boot
  const deepPromise = searchDeepLolCreators(q, { fast });
  const lpPromise = fast ? Promise.resolve([]) : searchLolprosCreators(q);
  const ttpItems = loadTtpPlayersIndexSync();
  const [deepList, lpList] = await Promise.all([deepPromise, lpPromise]);

  const qLow = q.toLowerCase();
  const ttpHits = (ttpItems || [])
    .filter(p => p.name.toLowerCase().includes(qLow) || (p.twitch && p.twitch.includes(qLow)))
    .sort((a, b) => (a.name.toLowerCase() === qLow ? -1 : b.name.toLowerCase() === qLow ? 1 : 0))
    .slice(0, 3)
    .map(ttpEntryToProfile)
    .filter(Boolean);

  const bySlug = new Map();
  for (const item of [...ttpHits, ...lpList, ...deepList]) {
    if (!item?.slug) continue;
    const prev = bySlug.get(item.slug);
    if (!prev) {
      bySlug.set(item.slug, { ...item, accounts: mergeAccountLists([], item.accounts || []) });
    } else {
      bySlug.set(item.slug, {
        ...prev,
        ...item,
        twitch: item.twitch || prev.twitch || null,
        twitchUrl: item.twitchUrl || prev.twitchUrl || null,
        currentTeam: item.currentTeam || prev.currentTeam || '',
        avatarUrl: item.avatarUrl || prev.avatarUrl || '',
        ttpPlug: item.ttpPlug || prev.ttpPlug || null,
        accounts: mergeAccountLists(prev.accounts, item.accounts)
      });
    }
  }

  const rawProfiles = Array.from(bySlug.values());
  if (rawMode) return rawProfiles;

  const profiles = rawProfiles.map(item => indexNormalizedProfile(item));

  // Enrich avatars cleanly: fast mode checks lightweight user profileImageURL without fetching 25 VODs
  if (fast) {
    await Promise.allSettled(
      profiles.slice(0, 3).map(async p => {
        if (!p.twitch || p.twitchAvatarUrl) return;
        const tw = await fetchTwitchUserLight(p.twitch);
        if (tw?.avatarUrl) {
          p.twitchAvatarUrl = tw.avatarUrl;
          p.avatarUrl = tw.avatarUrl;
          indexNormalizedProfile(p);
        }
      })
    );
  } else {
    await Promise.allSettled(
      profiles.slice(0, 4).map(async p => {
        if (!p.twitch) return;
        const tw = await fetchTwitchVodsForChannel(p.twitch);
        if (tw?.avatarUrl) {
          p.twitchAvatarUrl = tw.avatarUrl;
          p.avatarUrl = tw.avatarUrl;
          indexNormalizedProfile(p);
        }
      })
    );
  }

  searchMemCache.set(cacheKey, { ts: Date.now(), items: profiles });
  return profiles;
}

export function getProStreamerBySlug(slug) {
  if (!slug) return null;
  const idx = loadIndex();
  return idx.bySlug[String(slug).toLowerCase()] || null;
}

async function probeDeepLolAccountMeta(riotId, regionCode = 'euw') {
  const [gn, tl] = String(riotId || '').split('#').map(x => x.trim());
  if (!gn || !tl) return { found: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1600);
  try {
    const plat = toPlatformId(regionCode);
    const url = `${DEEPLOL_API}/summoner/summoner?riot_id_name=${encodeURIComponent(gn)}&riot_id_tag_line=${encodeURIComponent(tl)}&platform_id=${encodeURIComponent(plat)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: controller.signal });
    if (!res.ok) return { found: false };
    const json = await res.json();
    const bi = json?.summoner_basic_info_dict;
    if (!bi?.puu_id) return { found: false };
    const ps = bi?.pro_streamer_info_dict;
    const validPs = ps?.name && ps.name !== '-' ? ps : null;
    return {
      found: true,
      puuid: bi.puu_id,
      deepLolUrlName: validPs ? (cleanSocialLink(validPs.url_name) || cleanSocialLink(validPs.name)) : null,
      deepLolStatus: validPs ? (String(validPs.status || '').toLowerCase() === 'pro' ? 'pro' : 'streamer') : null,
      profileIcon: bi.profile_id ? `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/profileicon/${bi.profile_id}.png` : ''
    };
  } catch {
    return { found: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveProStreamerProfileBySlug(slugOrName) {
  const slug = slugifyName(slugOrName);
  if (!slug) return null;
  let prof = getProStreamerBySlug(slug);

  // Fresh full fetch unless resolved very recently (< 10 min) with schemaVer 4 (cross-server + OPGG live)
  const freshEnough = prof && prof.schemaVer === INDEX_SCHEMA_VER && prof.fullResolvedAt && prof.accounts?.length && (Date.now() - Number(prof.fullResolvedAt || 0)) < 10 * 60_000;
  if (!freshEnough) {
    const full = await searchProStreamers(String(slugOrName || '').replace(/-/g, ' '), { fast: false, rawMode: true });
    const match = full.find(r => r.slug === slug) || full[0] || prof || null;
    prof = match ? { ...match } : null;
  } else {
    prof = { ...prof };
  }
  if (!prof) return null;

  const ttpItems = loadTtpPlayersIndexSync();
  const ttpMatch = findTtpPlayerMatch(prof, ttpItems);
  const ttpPlug = prof.ttpPlug || ttpMatch?.plug || prof.deepLolName || prof.name || null;

  const tasks = [];
  if (prof.deepLolName || prof.name) {
    tasks.push(fetchDeepLolDetail(prof.deepLolName || prof.name, prof.deepLolStatus || (prof.isPro ? 'pro' : 'streamer')));
  } else {
    tasks.push(Promise.resolve(null));
  }
  if (prof.hadProHistory || prof.isPro || prof.isExPro || prof.hasLeaguepedia || ttpMatch) {
    tasks.push(fetchPlayerProTeamHistory(prof.name));
  } else {
    tasks.push(Promise.resolve(null));
  }
  tasks.push(prof.twitch ? fetchTwitchVodsForChannel(prof.twitch) : Promise.resolve(null));
  const needsLolpros = !(prof.accounts || []).some(a => a.inLolpros);
  tasks.push(needsLolpros ? searchLolprosCreators(prof.name) : Promise.resolve([]));
  tasks.push(ttpPlug ? fetchTtpPlayerAccounts(ttpPlug) : Promise.resolve([]));

  let [dlDet, teamHist, twData, extraLpList, ttpAccounts] = await Promise.all(tasks);

  // If initial DeepLoL alias differed from TTP slug (or vice versa, e.g. Thebausffs vs Baus), retry TTP with deepLolName
  if (!ttpAccounts?.length && prof.deepLolName && prof.deepLolName !== ttpPlug) {
    ttpAccounts = await fetchTtpPlayerAccounts(prof.deepLolName).catch(() => []);
  }

  let baseAccs = prof.accounts || [];
  if (Array.isArray(extraLpList) && extraLpList.length) {
    const profKeys = new Set(baseAccs.map(a => compactRiotIdKey(a.riotId)).filter(Boolean));
    const lpMatch = extraLpList.find(lp => lp.slug === prof.slug)
      || extraLpList.find(lp => (lp.accounts || []).some(a => profKeys.has(compactRiotIdKey(a.riotId))))
      || null;
    if (lpMatch) {
      baseAccs = mergeAccountLists(lpMatch.accounts || [], baseAccs);
      if (!prof.twitch && lpMatch.twitch) { prof.twitch = lpMatch.twitch; prof.twitchUrl = lpMatch.twitchUrl; }
      if (!prof.twitter && lpMatch.twitter) { prof.twitter = lpMatch.twitter; prof.twitterUrl = lpMatch.twitterUrl; }
      if (!prof.country && lpMatch.country) prof.country = lpMatch.country;
    }
  }

  // If DeepLoL lookup by display name didn't match (e.g. Thebausffs -> Baus), discover true DeepLoL alias from top ranked account
  const probeSeed = [...baseAccs, ...(ttpAccounts || [])].filter(a => a.tier && a.tier !== 'UNRANKED');
  if (!dlDet?.accounts?.length && probeSeed.length) {
    const probe = await probeDeepLolAccountMeta(probeSeed[0].riotId, probeSeed[0].regionCode || 'euw');
    if (probe?.deepLolUrlName) {
      prof.deepLolName = probe.deepLolUrlName;
      prof.deepLolStatus = probe.deepLolStatus || prof.deepLolStatus;
      dlDet = await fetchDeepLolDetail(probe.deepLolUrlName, probe.deepLolStatus || 'streamer');
    }
  }

  let workingAccs = mergeAccountLists(mergeAccountLists(baseAccs, ttpAccounts || []), dlDet?.accounts || []);

  // If DeepLoL name differs from LOLPROS display name (e.g. Baus -> Thebausffs), match LOLPROS via top DeepLoL IGN
  if (!workingAccs.some(a => a.inLolpros) && workingAccs[0]?.gameName && workingAccs[0].gameName.toLowerCase() !== String(prof.name || '').toLowerCase()) {
    const ignLp = await searchLolprosCreators(workingAccs[0].gameName).catch(() => []);
    const keys = new Set(workingAccs.map(a => compactRiotIdKey(a.riotId)).filter(Boolean));
    const lpMatch = (ignLp || []).find(lp => (lp.accounts || []).some(a => keys.has(compactRiotIdKey(a.riotId))));
    if (lpMatch) {
      workingAccs = mergeAccountLists(lpMatch.accounts || [], workingAccs);
      if (!prof.twitch && lpMatch.twitch) { prof.twitch = lpMatch.twitch; prof.twitchUrl = lpMatch.twitchUrl; }
      if (!prof.twitter && lpMatch.twitter) { prof.twitter = lpMatch.twitter; prof.twitterUrl = lpMatch.twitterUrl; }
    }
  }

  // Cross-region discovery (NA, KR, EUW, EUNE) when player owns literal IGN accounts (NattyNatt, Drututt, etc.) OR has zero ranked accounts
  const compactPlayer = String(prof.name || '').toLowerCase().replace(/\s+/g, '');
  const ownsLiteralIgn = workingAccs.some(a => String(a.gameName || '').toLowerCase().replace(/\s+/g, '') === compactPlayer);
  if (ownsLiteralIgn || !workingAccs.some(a => a.tier && a.tier !== 'UNRANKED')) {
    const crossAccs = await discoverCrossRegionAccounts(prof);
    if (crossAccs.length) {
      // Only add cross-region candidates not already curated so `fromCrossAuto` stays tagged cleanly
      const existingKeys = new Set(workingAccs.map(a => `${compactRiotIdKey(a.riotId)}:${normalizeOpggRegion(a.regionCode || a.server)}`));
      const novelCross = crossAccs.filter(a => !existingKeys.has(`${compactRiotIdKey(a.riotId)}:${normalizeOpggRegion(a.regionCode || a.server)}`));
      if (novelCross.length) workingAccs = mergeAccountLists(workingAccs, novelCross);
    }
  }

  // Live Multi-Server Verification via OP.GG MCP (actual latest game date, live rank/LP/W-L, & champion identity)
  const curatedActive = workingAccs.filter(a => !a.fromCrossAuto && !a.ttpInactive && !isUuidDummyAccount(a));
  const homeSrv = curatedActive.find(a => a.inDeepLol || a.inLolpros)?.regionCode || curatedActive[0]?.regionCode || 'euw';
  const crossServerCurated = curatedActive.filter(a => normalizeOpggRegion(a.regionCode || a.server) !== normalizeOpggRegion(homeSrv));
  const homeMains = curatedActive
    .filter(a => a.tier && a.tier !== 'UNRANKED')
    .sort((a, b) => ((b.wins || 0) + (b.losses || 0) + (b.score || 0) * 0.2) - ((a.wins || 0) + (a.losses || 0) + (a.score || 0) * 0.2))
    .slice(0, 2);
  const crossAutoCands = workingAccs
    .filter(a => a.fromCrossAuto && (['CHALLENGER', 'GRANDMASTER', 'MASTER'].includes(a.tier) || (a.tier === 'DIAMOND' && ['I', 'II'].includes(a.division))))
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 4);

  const probeMap = new Map();
  const toProbeSeen = new Set();
  const toProbe = [];
  for (const a of [...homeMains, ...crossServerCurated, ...curatedActive.filter(x => !x.lastPlayedAt && x.tier !== 'UNRANKED'), ...crossAutoCands]) {
    if (toProbe.length >= 10) break;
    const pk = `${compactRiotIdKey(a.riotId)}:${normalizeOpggRegion(a.regionCode || a.server)}`;
    if (toProbeSeen.has(pk)) continue;
    toProbeSeen.add(pk);
    toProbe.push({ acc: a, pk });
  }

  if (toProbe.length) {
    const callOpgg = await getOpggToolCaller().catch(() => null);
    if (callOpgg) {
      await Promise.allSettled(
        toProbe.map(async ({ acc, pk }) => {
          const res = await probeAccountViaOpgg(acc, callOpgg);
          if (res) probeMap.set(pk, res);
        })
      );
    }
  }

  // Collect main account top champions from curated verified accounts (for guarding cross-region IGN fan lookalikes)
  const mainChampPool = [];
  for (const a of curatedActive) {
    const pk = `${compactRiotIdKey(a.riotId)}:${normalizeOpggRegion(a.regionCode || a.server)}`;
    const m = probeMap.get(pk);
    if (m?.topChamps?.length) {
      for (const ch of m.topChamps) {
        if (!mainChampPool.includes(ch)) mainChampPool.push(ch);
      }
    }
  }

  const nowMs = Date.now();
  const opggEnriched = [];
  for (const a of workingAccs) {
    const pk = `${compactRiotIdKey(a.riotId)}:${normalizeOpggRegion(a.regionCode || a.server)}`;
    const m = probeMap.get(pk);
    if (a.fromCrossAuto && !a.inDeepLol && !a.inLolpros && !a.inTtp) {
      if (!m || m.found !== true || m.tier === 'UNRANKED') continue;
      const rMs = m.lastPlayedAt ? Date.parse(m.lastPlayedAt) : 0;
      if (!rMs || (nowMs - rMs) > ACTIVE_RECENCY_DAYS * 86_400_000) continue;
      if (!passesCrossRegionChampionCheck(m.topChamps || [], mainChampPool)) continue;
    }
    if (m?.found === false) {
      opggEnriched.push({ ...a, deleted: true });
    } else if (m?.found) {
      opggEnriched.push(m);
    }
  }
  if (opggEnriched.length) {
    workingAccs = mergeAccountLists(workingAccs, opggEnriched);
  }
  workingAccs = workingAccs.filter(a => !a.deleted && !(a.fromCrossAuto && !a.inOpgg));

  const cleanTotal = workingAccs.filter(a => a?.riotId && !isUuidDummyAccount(a)).length;
  const { activeAccounts, archivedCount } = selectActivePrincipalAccounts(workingAccs);
  prof.accounts = activeAccounts;
  prof.archivedAccountsCount = Math.max(Number(prof.archivedAccountsCount || 0), archivedCount, Math.max(0, cleanTotal - activeAccounts.length));

  if (ttpMatch) {
    if (!prof.twitch && ttpMatch.twitch) {
      prof.twitch = ttpMatch.twitch;
      prof.twitchUrl = `https://www.twitch.tv/${encodeURIComponent(ttpMatch.twitch)}`;
      prof.isStreamer = true;
    }
    if (!prof.avatarUrl && ttpMatch.avatarUrl) prof.avatarUrl = ttpMatch.avatarUrl;
    if (!prof.currentTeam && ttpMatch.team) prof.currentTeam = ttpMatch.team;
  }

  if (teamHist?.found) {
    prof.currentTeam = teamHist.currentTeam || '';
    prof.currentTeamLogo = teamHist.currentTeamLogo || '';
    prof.formerTeams = teamHist.formerTeams || [];
    prof.teamHistory = teamHist.teamHistory || [];
    prof.isRetired = teamHist.isRetired;
    prof.hadProHistory = true;
  }
  const extraTeamsToLogo = [prof.currentTeam, ...(prof.formerTeams || []), ...(prof.teamHistory || []).map(h => h.team)].filter(Boolean);
  if (extraTeamsToLogo.length && (!prof.currentTeamLogo && prof.currentTeam || (prof.teamHistory || []).some(h => h.team && !h.logo))) {
    const resolvedLogos = await resolveTeamLogosMap(extraTeamsToLogo).catch(() => ({}));
    if (prof.currentTeam && !prof.currentTeamLogo) {
      prof.currentTeamLogo = resolvedLogos[prof.currentTeam] || getCachedTeamLogoUrl(prof.currentTeam, prof.leagues) || '';
    }
    if (Array.isArray(prof.teamHistory)) {
      prof.teamHistory = prof.teamHistory.map(h => ({ ...h, logo: h.logo || resolvedLogos[h.team] || getCachedTeamLogoUrl(h.team, prof.leagues) || '' }));
    }
    prof.teamLogos = { ...(prof.teamLogos || {}), ...resolvedLogos };
  }
  if (twData) {
    if (twData.avatarUrl) {
      prof.twitchAvatarUrl = twData.avatarUrl;
      prof.avatarUrl = twData.avatarUrl;
    }
    prof.recentVods = (twData.vods || []).slice(0, 6);
  }

  prof.updatedAt = Date.now();
  prof.fullResolvedAt = Date.now();
  return indexNormalizedProfile(prof, { replaceAccounts: true });
}

export function toCompactBadge(prof) {
  if (!prof) return null;
  const { activeAccounts, archivedCount } = selectActivePrincipalAccounts(prof.accounts || []);
  const teamHistory = (prof.teamHistory || []).slice(0, 12).map(h => ({
    ...h,
    logo: h.logo || prof.teamLogos?.[h.team] || getCachedTeamLogoUrl(h.team, prof.leagues) || ''
  }));
  const currentTeam = prof.currentTeam || '';
  const currentTeamLogo = prof.currentTeamLogo
    || (currentTeam ? (prof.teamLogos?.[currentTeam] || getCachedTeamLogoUrl(currentTeam, prof.leagues)) : '')
    || '';
  const lastHistEntry = [...teamHistory].reverse().find(h => h?.team);
  const displayTeam = currentTeam || lastHistEntry?.team || prof.formerTeams?.[prof.formerTeams.length - 1] || prof.team || '';
  const displayTeamLogo = currentTeamLogo
    || lastHistEntry?.logo
    || (displayTeam ? (prof.teamLogos?.[displayTeam] || getCachedTeamLogoUrl(displayTeam, prof.leagues)) : '')
    || '';
  return {
    name: prof.name,
    slug: prof.slug,
    country: prof.country || '',
    team: prof.currentTeam || prof.team || '',
    currentTeam,
    currentTeamLogo,
    displayTeam,
    displayTeamLogo,
    teamLogos: prof.teamLogos || {},
    formerTeams: (prof.formerTeams || []).slice(0, 10),
    teamHistory,
    isPro: Boolean(prof.isPro),
    isExPro: Boolean(prof.isExPro),
    isStreamer: Boolean(prof.isStreamer),
    roleBadge: prof.roleBadge,
    kindLabel: prof.kindLabel,
    twitch: prof.twitch || null,
    twitchUrl: prof.twitchUrl || null,
    twitter: prof.twitter || null,
    twitterUrl: prof.twitterUrl || null,
    youtubeUrl: prof.youtubeUrl || null,
    kickUrl: prof.kickUrl || null,
    avatarUrl: prof.twitchAvatarUrl || prof.avatarUrl || '',
    accountsCount: activeAccounts.length,
    archivedAccountsCount: Math.max(Number(prof.archivedAccountsCount || 0), archivedCount),
    accounts: activeAccounts,
    recentVods: (prof.recentVods || []).slice(0, 6)
  };
}

export function getCachedStreamerByRiotId(riotId) {
  const key = normalizeRiotIdKey(riotId);
  const ckey = compactRiotIdKey(riotId);
  if (!key || !key.includes('#')) return null;
  const idx = loadIndex();
  const entry = idx.byRiotId[key] || idx.byRiotId[ckey];
  if (!entry || entry.miss) return null;
  const prof = idx.bySlug[entry.slug];
  if (!prof) return null;
  return toCompactBadge(prof);
}

async function lookupDeepLolSummonerCreator(riotId, region = 'euw') {
  const [gn, tl] = String(riotId || '').split('#').map(x => x.trim());
  if (!gn || !tl) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const plat = toPlatformId(region);
    const url = `${DEEPLOL_API}/summoner/summoner?riot_id_name=${encodeURIComponent(gn)}&riot_id_tag_line=${encodeURIComponent(tl)}&platform_id=${encodeURIComponent(plat)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    const ps = json?.summoner_basic_info_dict?.pro_streamer_info_dict;
    if (!ps?.name || ps.name === '-') return null;

    const status = String(ps.status || '').toLowerCase() === 'pro' ? 'pro' : 'streamer';
    const keyName = cleanSocialLink(ps.url_name) || cleanSocialLink(ps.name);
    const [detailed, teamHist] = await Promise.all([
      fetchDeepLolDetail(keyName, status),
      (status === 'pro' || cleanSocialLink(ps.leaguepedia)) ? fetchPlayerProTeamHistory(ps.name) : Promise.resolve(null)
    ]);
    const prof = detailed || normalizeDeepLolProfile({ ...ps, status });
    if (!prof) return null;
    if (teamHist?.found) {
      prof.currentTeam = teamHist.currentTeam || '';
      prof.formerTeams = teamHist.formerTeams || [];
      prof.teamHistory = teamHist.teamHistory || [];
      prof.isRetired = teamHist.isRetired;
      prof.hadProHistory = true;
    }
    if (!prof.accounts.some(a => compactRiotIdKey(a.riotId) === compactRiotIdKey(riotId))) {
      prof.accounts.unshift({
        riotId: `${gn}#${tl}`,
        gameName: gn,
        tagLine: tl,
        server: String(region || 'EUW').toUpperCase(),
        regionCode: String(region || 'euw').toLowerCase(),
        rankLabel: 'Cuenta vinculada',
        tier: 'UNRANKED',
        tierImage: '',
        tierColor: '#cbd5e1',
        wins: 0,
        losses: 0,
        winRate: 0,
        score: 0
      });
    }
    if (prof.twitch) {
      const tw = await fetchTwitchUserLight(prof.twitch).catch(() => null);
      if (tw?.avatarUrl) {
        prof.twitchAvatarUrl = tw.avatarUrl;
        prof.avatarUrl = tw.avatarUrl;
      }
    }
    return indexNormalizedProfile(prof);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupStreamerByRiotId(riotId, region = 'euw') {
  const key = normalizeRiotIdKey(riotId);
  const ckey = compactRiotIdKey(riotId);
  if (!key || !key.includes('#')) return null;
  const idx = loadIndex();
  const existing = idx.byRiotId[key] || idx.byRiotId[ckey];
  if (existing) {
    if (existing.miss) {
      if ((Date.now() - Number(existing.ts || 0)) < 12 * 3600_000) return null;
    } else if (idx.bySlug[existing.slug]) {
      const prof = idx.bySlug[existing.slug];
      if ((Date.now() - Number(existing.ts || 0)) < 6 * 3600_000) {
        return prof;
      }
    }
  }

  const dlProf = await lookupDeepLolSummonerCreator(riotId, region);
  if (dlProf) return dlProf;

  const profiles = await searchLolprosCreators(riotId);
  for (const prof of profiles) {
    const matched = (prof.accounts || []).some(a => compactRiotIdKey(a.riotId) === ckey);
    if (matched) return indexNormalizedProfile(prof);
  }

  idx.byRiotId[key] = { miss: true, ts: Date.now() };
  scheduleSaveIndex();
  return null;
}

export async function resolveStreamersForRiotIds(riotIds = [], { maxNetwork = 6, onlyInstant = false, region = 'euw' } = {}) {
  const out = {};
  const toQuery = [];
  for (const rid of riotIds) {
    const key = normalizeRiotIdKey(rid);
    if (!key || !key.includes('#')) continue;
    const hit = getCachedStreamerByRiotId(rid);
    if (hit) {
      out[key] = hit;
      continue;
    }
    const idx = loadIndex();
    const rec = idx.byRiotId[key];
    if (rec?.miss && (Date.now() - Number(rec.ts || 0)) < 12 * 3600_000) continue;
    toQuery.push(rid);
  }

  if (!onlyInstant && toQuery.length) {
    await Promise.allSettled(
      toQuery.slice(0, maxNetwork).map(async rid => {
        const prof = await lookupStreamerByRiotId(rid, region);
        if (prof) {
          out[normalizeRiotIdKey(rid)] = toCompactBadge(prof);
        }
      })
    );
  }
  return out;
}

function formatTwitchTimeParts(totalSec) {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return {
    timeParam: `${h}h${m}m${sec}s`,
    clockLabel: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  };
}

export function matchGameToTwitchVod(match, twitchData, channelLogin, ownerName = '', isPro = false) {
  const vods = twitchData?.vods || [];
  if (!vods.length || !match?.createdAt) return null;
  const endMs = Date.parse(match.createdAt);
  if (!Number.isFinite(endMs) || endMs <= 0) return null;
  const durSec = Math.max(180, Number(match.durationSec || match.durationSeconds || 1500));
  const startMs = endMs - durSec * 1000;

  const hit = vods.find(v => (v.startMs - 120_000) <= startMs && startMs <= (v.endMs - 60_000));
  if (!hit) return null;

  const offsetSec = Math.max(0, Math.round((startMs - hit.startMs) / 1000));
  const { timeParam, clockLabel } = formatTwitchTimeParts(offsetSec);
  const totalParts = formatTwitchTimeParts(hit.lengthSec);
  return {
    provider: 'twitch',
    channel: channelLogin,
    ownerName: ownerName || twitchData.displayName || channelLogin,
    isPro: Boolean(isPro),
    avatarUrl: twitchData.avatarUrl || '',
    videoId: hit.id,
    title: hit.title,
    offsetSec,
    offsetLabel: clockLabel,
    vodDurationLabel: totalParts.clockLabel,
    timeParam,
    watchUrl: `https://www.twitch.tv/videos/${hit.id}?t=${timeParam}`,
    embedUrl: `https://player.twitch.tv/?video=${hit.id}&time=${timeParam}&parent=localhost&parent=127.0.0.1&autoplay=false`
  };
}
