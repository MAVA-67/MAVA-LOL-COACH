// Global Pro Player, Ex-Pro & Streamer Registry (DeepLoL + Liquipedia + LOLPROS + Twitch VODs)
import fs from 'node:fs';
import path from 'node:path';

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const INDEX_CACHE_FILE = path.join(CACHE_DIR, 'pro-streamer-index-v2.json');
const TEAM_HIST_CACHE_FILE = path.join(CACHE_DIR, 'pro-team-history.json');
const TWITCH_GQL_URL = 'https://gql.twitch.tv/gql';
const TWITCH_PUBLIC_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
const DEEPLOL_API = 'https://b2c-api-cdn.deeplol.gg';
const LIQUIPEDIA_API = 'https://liquipedia.net/leagueoflegends/api.php';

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
  return {
    tier,
    tierEs: TIER_ES[tier] || tier,
    division,
    lp: hasLp ? lp : null,
    rankLabel,
    shortRankLabel,
    tierImage: medalUrl(tier),
    tierColor: TIER_COLORS[tier] || '#94a3b8',
    score: (TIER_SCORE_BASE[tier] || 0) + lp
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
      if (parsed && typeof parsed === 'object') {
        indexState = {
          byRiotId: parsed.byRiotId || {},
          bySlug: parsed.bySlug || {}
        };
        return indexState;
      }
    }
  } catch { /* ignore */ }
  indexState = { byRiotId: {}, bySlug: {} };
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

function indexNormalizedProfile(prof) {
  if (!prof?.slug) return prof;
  const idx = loadIndex();
  const prev = idx.bySlug[prof.slug];
  const merged = {
    ...(prev || {}),
    ...prof,
    twitch: prof.twitch || prev?.twitch || null,
    twitchUrl: prof.twitchUrl || prev?.twitchUrl || null,
    twitter: prof.twitter || prev?.twitter || null,
    twitterUrl: prof.twitterUrl || prev?.twitterUrl || null,
    youtubeUrl: prof.youtubeUrl || prev?.youtubeUrl || null,
    kickUrl: prof.kickUrl || prev?.kickUrl || null,
    currentTeam: prof.currentTeam !== undefined ? prof.currentTeam : (prev?.currentTeam || prev?.team || ''),
    formerTeams: prof.formerTeams?.length ? prof.formerTeams : (prev?.formerTeams || []),
    teamHistory: prof.teamHistory?.length ? prof.teamHistory : (prev?.teamHistory || []),
    isRetired: prof.isRetired ?? prev?.isRetired ?? false,
    hadProHistory: Boolean(prof.hadProHistory || prev?.hadProHistory || prof.hasLeaguepedia || prev?.hasLeaguepedia),
    avatarUrl: prof.twitchAvatarUrl || prof.avatarUrl || prev?.twitchAvatarUrl || prev?.avatarUrl || '',
    twitchAvatarUrl: prof.twitchAvatarUrl || prev?.twitchAvatarUrl || '',
    accounts: mergeAccountLists(prev?.accounts || [], prof.accounts || [])
  };
  applyClassification(merged);
  idx.bySlug[prof.slug] = merged;
  for (const acc of merged.accounts || []) {
    const k = normalizeRiotIdKey(acc.riotId);
    if (k) idx.byRiotId[k] = { slug: merged.slug, ts: Date.now() };
  }
  scheduleSaveIndex();
  return merged;
}

function mergeAccountLists(baseAccs = [], extraAccs = []) {
  const byKey = new Map();
  for (const a of [...baseAccs, ...extraAccs]) {
    if (!a?.riotId) continue;
    const k = `${normalizeRiotIdKey(a.riotId)}:${String(a.server || a.regionCode || '').toLowerCase()}`;
    const prev = byKey.get(k);
    if (!prev || (a.score || 0) > (prev.score || 0) || (a.profileIcon && !prev.profileIcon)) {
      byKey.set(k, { ...(prev || {}), ...a, profileIcon: a.profileIcon || prev?.profileIcon || '' });
    }
  }
  return Array.from(byKey.values()).sort((a, b) => (b.score - a.score) || ((b.wins + b.losses) - (a.wins + a.losses)));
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
      score: Number(a.rank?.score || 0),
      lastActiveAt: a.rank?.created_at || null,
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

/** Fetches Current Team, Former Teams & Retired status from Liquipedia official API (cached 7 days on disk) */
export async function fetchPlayerProTeamHistory(playerName) {
  const cleanName = String(playerName || '').trim();
  if (!cleanName) return null;
  const cache = loadTeamHistCache();
  const key = slugifyName(cleanName);
  const hit = cache[key];
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  if (hit && (Date.now() - Number(hit.ts || 0)) < WEEK_MS) {
    return hit;
  }
  if (teamInFlight.has(key)) return teamInFlight.get(key);

  const job = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    try {
      const url = `${LIQUIPEDIA_API}?action=parse&page=${encodeURIComponent(cleanName)}&prop=text|categories&format=json&redirects=1`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'MAVA-LoL-Coach/1.1 (desktop-app)', 'Accept-Encoding': 'gzip' },
        signal: controller.signal
      });
      if (!res.ok) return null;
      const json = await res.json();
      const html = json?.parse?.text?.['*'] || '';
      if (!html) {
        const empty = { ts: Date.now(), found: false, currentTeam: '', formerTeams: [], teamHistory: [], isRetired: false };
        cache[key] = empty;
        saveTeamHistCache(cache);
        return empty;
      }

      const cats = JSON.stringify(json?.parse?.categories || []);
      const isRetired = /Retired/i.test(cats) || /Status:[\s\S]{0,80}Retired/i.test(html.slice(0, 8000));

      // Parse Infobox current Team field
      let currentTeam = '';
      const teamRowMatch = html.match(/infobox-cell-2[^>]*>\s*Team:?<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/i);
      if (teamRowMatch) {
        currentTeam = decodeHtmlEntities(teamRowMatch[1]);
      }

      // Parse History rows: <td class="th-mono"...>dates</td><td...><a ...>Team</a></td>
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

      const entry = {
        ts: Date.now(),
        found: true,
        currentTeam,
        formerTeams,
        teamHistory,
        isRetired: Boolean(isRetired || (teamHistory.length > 0 && !currentTeam))
      };
      cache[key] = entry;
      saveTeamHistCache(cache);
      return entry;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      teamInFlight.delete(key);
    }
  })();

  teamInFlight.set(key, job);
  return job;
}

/** Discovers high-elo cross-region smurf accounts (e.g., NattyNatt#Lion NA Challenger, NattyNatt#twtv KR) */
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
            // Strict guard: exact streamer/pro IGN & Master+/Diamond+ (or Apex tier) so fans aren't added
            if (rn.toLowerCase() !== exactNameLow) continue;
            if (!['DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(tUpper)) continue;
            const rMap = REGION_FROM_PLATFORM[plat] || { server: plat, regionCode: plat.toLowerCase() };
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

export async function searchProStreamers(query = '', { fast = false } = {}) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const cacheKey = `${fast ? 'f' : 'd'}:${q.toLowerCase()}`;
  const mem = searchMemCache.get(cacheKey);
  if (mem && (Date.now() - mem.ts) < 10 * 60 * 1000) {
    return mem.items;
  }

  // Merge DeepLoL (global fast JSON) + cached index; only hit LOLPROS when needed or non-fast
  const deepPromise = searchDeepLolCreators(q, { fast });
  const lpPromise = fast ? Promise.resolve([]) : searchLolprosCreators(q);
  const [deepList, lpList] = await Promise.all([deepPromise, lpPromise]);

  const bySlug = new Map();
  for (const item of [...lpList, ...deepList]) {
    if (!item?.slug) continue;
    const prev = bySlug.get(item.slug);
    if (!prev) {
      bySlug.set(item.slug, indexNormalizedProfile(item));
    } else {
      bySlug.set(item.slug, indexNormalizedProfile({ ...prev, ...item, accounts: mergeAccountLists(prev.accounts, item.accounts) }));
    }
  }

  const profiles = Array.from(bySlug.values());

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

export async function resolveProStreamerProfileBySlug(slugOrName) {
  const slug = slugifyName(slugOrName);
  if (!slug) return null;
  let prof = getProStreamerBySlug(slug);

  if (!prof || !prof.accounts?.length) {
    const full = await searchProStreamers(String(slugOrName || '').replace(/-/g, ' '), { fast: false });
    prof = full.find(r => r.slug === slug) || full[0] || prof || null;
  }
  if (!prof) return null;

  // Run DeepLoL full accounts + cross-region Challenger/Master scan + Liquipedia teams + Twitch VODs in parallel!
  const tasks = [];
  if (prof.deepLolName || prof.name) {
    tasks.push(fetchDeepLolDetail(prof.deepLolName || prof.name, prof.deepLolStatus || (prof.isPro ? 'pro' : 'streamer')));
  } else {
    tasks.push(Promise.resolve(null));
  }
  tasks.push(discoverCrossRegionAccounts(prof));
  if (prof.hadProHistory || prof.isPro || prof.isExPro || prof.hasLeaguepedia) {
    tasks.push(fetchPlayerProTeamHistory(prof.name));
  } else {
    tasks.push(Promise.resolve(null));
  }
  tasks.push(prof.twitch ? fetchTwitchVodsForChannel(prof.twitch) : Promise.resolve(null));

  const [dlDet, crossAccs, teamHist, twData] = await Promise.all(tasks);
  if (dlDet?.accounts?.length) {
    prof.accounts = mergeAccountLists(prof.accounts || [], dlDet.accounts);
  }
  if (Array.isArray(crossAccs) && crossAccs.length) {
    prof.accounts = mergeAccountLists(prof.accounts || [], crossAccs);
  }
  if (teamHist?.found) {
    prof.currentTeam = teamHist.currentTeam || '';
    prof.formerTeams = teamHist.formerTeams || [];
    prof.teamHistory = teamHist.teamHistory || [];
    prof.isRetired = teamHist.isRetired;
    prof.hadProHistory = true;
  }
  if (twData) {
    if (twData.avatarUrl) {
      prof.twitchAvatarUrl = twData.avatarUrl;
      prof.avatarUrl = twData.avatarUrl;
    }
    prof.recentVods = (twData.vods || []).slice(0, 6);
  }

  prof.updatedAt = Date.now();
  return indexNormalizedProfile(prof);
}

export function toCompactBadge(prof) {
  if (!prof) return null;
  return {
    name: prof.name,
    slug: prof.slug,
    country: prof.country || '',
    team: prof.currentTeam || prof.team || '',
    currentTeam: prof.currentTeam || '',
    formerTeams: (prof.formerTeams || []).slice(0, 10),
    teamHistory: (prof.teamHistory || []).slice(0, 12),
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
    accountsCount: (prof.accounts || []).length,
    accounts: (prof.accounts || []).slice(0, 20),
    recentVods: (prof.recentVods || []).slice(0, 6)
  };
}

export function getCachedStreamerByRiotId(riotId) {
  const key = normalizeRiotIdKey(riotId);
  if (!key || !key.includes('#')) return null;
  const idx = loadIndex();
  const entry = idx.byRiotId[key];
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
    if (!prof.accounts.some(a => normalizeRiotIdKey(a.riotId) === normalizeRiotIdKey(riotId))) {
      prof.accounts.unshift({
        riotId: `${gn}#${tl}`,
        gameName: gn,
        tagLine: tl,
        server: String(region || 'EUW').toUpperCase(),
        regionCode: String(region || 'euw').toLowerCase(),
        rankLabel: 'Cuenta vinculada',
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
  if (!key || !key.includes('#')) return null;
  const idx = loadIndex();
  const existing = idx.byRiotId[key];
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
    const matched = (prof.accounts || []).some(a => normalizeRiotIdKey(a.riotId) === key);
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
