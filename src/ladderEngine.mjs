// Global & Regional SoloQ Ladder + High-Elo OTP Ranking Engine (OP.GG Live Ladder + DeepLoL Cutoffs + Champion Specialists)
import fs from 'node:fs';
import path from 'node:path';
import {
  getDDragonCatalog,
  getRegionTierCutoffs,
  tierToTotalLp,
  medalUrl,
  TIER_COLORS,
  TIER_ES,
  divToRoman
} from './opggClient.mjs';
import { getChampionRoleRates, CANONICAL_ROLES, normalizeRoleCode } from './rolePredictor.mjs';
import { getCachedStreamerByRiotId, normalizeRiotIdKey } from './streamerProEngine.mjs';
import { getCacheDir } from './appPaths.mjs';

const CACHE_DIR = getCacheDir();
const LADDER_CACHE_TTL_MS = 6 * 60 * 1000;
const MAJOR_REGIONS = ['euw', 'kr', 'na', 'eune', 'tw', 'br'];
const ALL_REGIONS = ['euw', 'kr', 'na', 'eune', 'tw', 'br', 'lan', 'las', 'jp', 'tr', 'oce'];

const SOLOQ_PAGE_CACHE = new Map();
const CHAMP_LEADER_CACHE = new Map();
const GLOBAL_LADDER_MEM = new Map();

function sanitizeRegion(r = 'euw') {
  const low = String(r || 'euw').trim().toLowerCase();
  if (low === 'global' || low === 'major') return 'global';
  if (ALL_REGIONS.includes(low)) return low;
  return 'euw';
}

function normKey(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}

function inferRoleAndShares(champStats = [], proPos = '', roleRates = null, catalog = null) {
  const weights = { TOP: 0, JGL: 0, MID: 0, ADC: 0, SUP: 0 };
  let totalWeight = 0;

  for (const cs of champStats) {
    const play = Math.max(1, Number(cs?.play || 0));
    const rr = roleRates?.[String(cs.id)];
    if (rr) {
      for (const r of CANONICAL_ROLES) {
        weights[r] += play * Number(rr[r] || 0);
      }
      totalWeight += play;
    } else if (catalog?.champById?.[cs.id]) {
      const tags = catalog.champById[cs.id].tags || [];
      let guess = 'MID';
      if (tags.includes('Marksman')) guess = 'ADC';
      else if (tags.includes('Support')) guess = 'SUP';
      else if (tags.includes('Tank') || tags.includes('Fighter')) guess = 'TOP';
      weights[guess] += play;
      totalWeight += play;
    }
  }

  let mainRole = normalizeRoleCode(proPos);
  let bestVal = -1;
  for (const r of CANONICAL_ROLES) {
    if (weights[r] > bestVal) {
      bestVal = weights[r];
      if (!normalizeRoleCode(proPos)) mainRole = r;
    }
  }
  if (!mainRole) mainRole = 'MID';

  const rolePct = totalWeight > 0
    ? Math.max(25, Math.min(100, Math.round(((weights[mainRole] || bestVal) / totalWeight) * 100)))
    : (proPos ? 85 : 50);

  return { mainRole, rolePct };
}

function normalizeSoloqRow(raw, regionCode, catalog, roleRates) {
  const s = raw?.summoner;
  if (!s?.game_name) return null;
  const regLow = String(regionCode || 'euw').toLowerCase();
  const regUpper = regLow.toUpperCase();

  const solo = (s.league_stats || []).find(l => l.game_type === 'SOLORANKED') || s.league_stats?.[0] || null;
  const tierInfo = solo?.tier_info || {};
  const tier = String(tierInfo.tier || 'UNRANKED').toUpperCase();
  const lp = Number(tierInfo.lp ?? 0);
  const wins = Number(solo?.win ?? 0);
  const losses = Number(solo?.lose ?? 0);
  const soloTotalGames = wins + losses;
  const winRate = soloTotalGames > 0 ? Math.round((wins / soloTotalGames) * 100) : 0;

  const champStats = s.most_champions?.champion_stats || [];
  const totalMostGames = Number(s.most_champions?.play || soloTotalGames || 0);

  let sumK = 0;
  let sumD = 0;
  let sumA = 0;
  for (const c of champStats) {
    sumK += Number(c.kill || 0);
    sumD += Number(c.death || 0);
    sumA += Number(c.assist || 0);
  }
  const kda = sumD > 0 ? Number(((sumK + sumA) / sumD).toFixed(1)) : (sumK > 0 ? Number((sumK + sumA).toFixed(1)) : 2.5);

  const topChampions = champStats.slice(0, 4).map(c => {
    const ch = catalog?.champById?.[c.id];
    const play = Number(c.play || 0);
    const cw = Number(c.win || 0);
    const cl = Number(c.lose || 0);
    return {
      id: c.id,
      ddKey: ch?.ddKey || '',
      name: ch?.name || `#${c.id}`,
      icon: ch?.icon || `https://ddragon.leagueoflegends.com/cdn/${catalog?.version || '16.23.1'}/img/champion/Yasuo.png`,
      play,
      win: cw,
      lose: cl,
      winRate: play > 0 ? Math.round((cw / play) * 100) : 0,
      playRate: totalMostGames > 0 ? Number(((play / totalMostGames) * 100).toFixed(1)) : 0,
      kda: Number(c.death || 0) > 0 ? Number(((Number(c.kill || 0) + Number(c.assist || 0)) / Number(c.death)).toFixed(1)) : 3.0
    };
  });

  const proTeamRaw = s.player?.current_pro_team || null;
  const proTeam = proTeamRaw?.pro_team ? {
    name: proTeamRaw.pro_team.name || '',
    shortName: proTeamRaw.pro_team.short_name || proTeamRaw.pro_team.acronym || '',
    acronym: proTeamRaw.pro_team.acronym || proTeamRaw.pro_team.short_name || '',
    imageUrl: proTeamRaw.pro_team.image_url_dark_mode || proTeamRaw.pro_team.image_url || ''
  } : null;

  const { mainRole, rolePct } = inferRoleAndShares(champStats, proTeamRaw?.position, roleRates, catalog);
  const riotId = `${s.game_name}#${s.tagline || regUpper}`;
  const cachedCreator = getCachedStreamerByRiotId(riotId);
  const isProPlayer = Boolean(proTeam || cachedCreator?.isPro);
  const totalLp = tierToTotalLp(tier, tierInfo.division, lp) ?? (2800 + lp);

  return {
    regionRank: Number(raw.rank || 0),
    riotId,
    gameName: s.game_name,
    tagLine: s.tagline || regUpper,
    regionCode: regLow,
    server: regUpper,
    profileIcon: s.profile_image_url || '',
    level: Number(s.level || 30),
    tier,
    tierEs: TIER_ES[tier] || tier,
    division: ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(tier) ? '' : (divToRoman(tierInfo.division) || ''),
    lp,
    totalLp,
    tierImage: tierInfo.tier_image_url || medalUrl(tier),
    tierColor: TIER_COLORS[tier] || '#fbbf24',
    wins,
    losses,
    totalGames: soloTotalGames || totalMostGames,
    winRate,
    kda,
    mainRole,
    rolePct,
    topChampions,
    proTeam,
    isPro: isProPlayer,
    creator: cachedCreator || (proTeam ? {
      slug: normKey(s.player?.nickname || s.game_name),
      name: s.player?.nickname || s.game_name,
      isPro: true,
      isExPro: false,
      isStreamer: false,
      currentTeam: proTeam.name,
      roleBadge: `Pro · ${proTeam.acronym || proTeam.name}`
    } : null)
  };
}

export async function fetchRegionLadderPage(region = 'euw', page = 1, forceRefresh = false) {
  const reg = sanitizeRegion(region);
  if (reg === 'global') return [];
  const key = `${reg}:p${page}`;
  if (!forceRefresh) {
    const hit = SOLOQ_PAGE_CACHE.get(key);
    if (hit && (Date.now() - hit.ts) < LADDER_CACHE_TTL_MS) return hit.rows;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3800);
  try {
    const url = `https://lol-api-summoner.op.gg/api/${encodeURIComponent(reg)}/rankings/ladder?page=${page}&hl=es_ES`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: ctrl.signal });
    if (!res.ok) return [];
    const json = await res.json();
    const rawList = Array.isArray(json?.data) ? json.data : [];
    const [catalog, roleRates] = await Promise.all([getDDragonCatalog(), getChampionRoleRates()]);
    const rows = rawList.map(r => normalizeSoloqRow(r, reg, catalog, roleRates)).filter(Boolean);
    SOLOQ_PAGE_CACHE.set(key, { ts: Date.now(), rows });
    return rows;
  } catch {
    return SOLOQ_PAGE_CACHE.get(key)?.rows || [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOpggChampLeaderboard(champEntry, region = 'euw', forceRefresh = false) {
  const reg = sanitizeRegion(region);
  if (!champEntry?.ddKey || reg === 'global') return [];
  const slug = champEntry.ddKey.toLowerCase();
  const key = `${slug}:${reg}`;
  if (!forceRefresh) {
    const hit = CHAMP_LEADER_CACHE.get(key);
    if (hit && (Date.now() - hit.ts) < LADDER_CACHE_TTL_MS) return hit.rows;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4200);
  try {
    const url = `https://www.op.gg/leaderboards/champions/${encodeURIComponent(slug)}?region=${encodeURIComponent(reg)}`;
    const html = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: ctrl.signal }).then(r => r.text());
    const clean = html.replace(/\\"/g, '"');
    const anchor = clean.indexOf('{"rank":1,"summoner":');
    if (anchor < 0) return [];
    const slice = clean.slice(anchor, anchor + 90000);
    // Extract individual {"rank":N,"summoner":{...},"league_stats":{...},"most_champion_stat":{...}} objects cleanly
    const arrStart = clean.lastIndexOf('[', anchor);
    let parsedList = [];
    if (arrStart >= 0) {
      let depth = 0;
      let endIdx = -1;
      for (let i = arrStart; i < Math.min(clean.length, arrStart + 180000); i++) {
        const ch = clean[i];
        if (ch === '[') depth++;
        else if (ch === ']') {
          depth--;
          if (depth === 0) { endIdx = i + 1; break; }
        }
      }
      if (endIdx > arrStart) {
        try { parsedList = JSON.parse(clean.slice(arrStart, endIdx)); } catch { parsedList = []; }
      }
    }

    const roleRates = await getChampionRoleRates();
    const { mainRole } = inferRoleAndShares([{ id: champEntry.id, play: 100 }], '', roleRates, null);
    const regUpper = reg.toUpperCase();

    const rows = (Array.isArray(parsedList) ? parsedList : []).map(item => {
      const s = item?.summoner;
      const ls = item?.league_stats;
      const ms = item?.most_champion_stat;
      if (!s?.game_name || !ls?.tier_info) return null;

      const rawTier = String(ls.tier_info.tier || ls.tier_info.value || 'MASTER').trim().toUpperCase();
      const divMatch = rawTier.match(/\s+(I|II|III|IV|[1-4])$/);
      const tier = rawTier.replace(/\s+(I|II|III|IV|[1-4])$/, '').trim() || 'MASTER';
      const parsedDiv = ls.tier_info.division ?? (divMatch ? divMatch[1] : undefined);
      const lp = Number(String(ls.tier_info.lp || '0').replace(/,/g, ''));
      const wins = Number(ls.win || 0);
      const losses = Number(ls.lose || 0);
      const totalGames = Math.max(1, wins + losses);
      const champPlay = Number(String(ms?.play || '0').replace(/,/g, ''));
      const champWin = Number(ms?.win ?? Math.round((champPlay * (Number(ls.win_ratio || 50) / 100))));
      const playRate = Number(Math.min(100, (champPlay / totalGames) * 100).toFixed(1));
      const kdaVal = Number(ms?.kda?.kda || 2.5);
      const totalLp = tierToTotalLp(tier, parsedDiv, lp) ?? (2800 + lp);
      const riotId = `${s.game_name}#${s.tagline || regUpper}`;
      const creator = getCachedStreamerByRiotId(riotId);

      return {
        riotId,
        gameName: s.game_name,
        tagLine: s.tagline || regUpper,
        regionCode: reg,
        server: regUpper,
        profileIcon: s.profile_image_url || '',
        tier,
        tierEs: TIER_ES[tier] || tier,
        lp,
        totalLp,
        tierImage: medalUrl(tier),
        tierColor: TIER_COLORS[tier] || '#c084fc',
        wins,
        losses,
        totalGames,
        winRate: Number(ls.win_ratio || Math.round((wins / totalGames) * 100)),
        champPlay,
        champWinRate: champPlay > 0 ? Math.round((champWin / champPlay) * 100) : Number(ls.win_ratio || 50),
        playRate,
        kda: Number(kdaVal.toFixed(1)),
        mainRole,
        champion: {
          id: champEntry.id,
          ddKey: champEntry.ddKey,
          name: champEntry.name,
          icon: champEntry.icon
        },
        otpScore: computeOtpScore(totalLp, playRate, champPlay),
        creator,
        isPro: Boolean(creator?.isPro)
      };
    }).filter(Boolean);

    CHAMP_LEADER_CACHE.set(key, { ts: Date.now(), rows });
    return rows;
  } catch {
    return CHAMP_LEADER_CACHE.get(key)?.rows || [];
  } finally {
    clearTimeout(timer);
  }
}

export function computeOtpScore(totalLp, playRate, champPlay) {
  const ded = Math.pow(Math.max(50, Math.min(100, Number(playRate || 50))) / 100, 3.2);
  const eloBase = totalLp >= 2800 ? (2800 + (totalLp - 2800) * 0.72) : Number(totalLp || 0);
  const volBonus = Math.min(2400, Number(champPlay || 0) * 1.65);
  return Math.round(ded * (eloBase + volBonus));
}

export async function getSoloqLadder({
  region = 'euw',
  role = 'ALL',
  proOnly = false,
  search = '',
  page = 1,
  forceRefresh = false
} = {}) {
  const reg = sanitizeRegion(region);
  const roleNorm = CANONICAL_ROLES.includes(String(role || '').toUpperCase()) ? String(role).toUpperCase() : 'ALL';
  const qLow = String(search || '').trim().toLowerCase();
  const pNum = Math.max(1, Math.min(5, Number(page || 1)));

  let rawRows = [];
  let cutoffs = null;
  let globalCutoffs = null;

  if (reg === 'global') {
    const cacheKey = `global:p${pNum}`;
    const hit = !forceRefresh && GLOBAL_LADDER_MEM.get(cacheKey);
    if (hit && (Date.now() - hit.ts) < LADDER_CACHE_TTL_MS) {
      rawRows = hit.rows;
      globalCutoffs = hit.globalCutoffs;
    } else {
      const [batches, euwCut, krCut, naCut] = await Promise.all([
        Promise.allSettled(MAJOR_REGIONS.map(r => fetchRegionLadderPage(r, pNum, forceRefresh))),
        getRegionTierCutoffs('euw').catch(() => null),
        getRegionTierCutoffs('kr').catch(() => null),
        getRegionTierCutoffs('na').catch(() => null)
      ]);
      rawRows = batches.flatMap(b => b.status === 'fulfilled' ? b.value : []);
      rawRows.sort((a, b) => (b.lp - a.lp) || (b.winRate - a.winRate));
      globalCutoffs = { euw: euwCut, kr: krCut, na: naCut };
      GLOBAL_LADDER_MEM.set(cacheKey, { ts: Date.now(), rows: rawRows, globalCutoffs });
    }
    cutoffs = globalCutoffs?.euw || null;
  } else {
    const needExtraPage = roleNorm !== 'ALL' || Boolean(proOnly) || Boolean(qLow);
    const [pRows, p2Rows, regCut] = await Promise.all([
      fetchRegionLadderPage(reg, pNum, forceRefresh),
      needExtraPage ? fetchRegionLadderPage(reg, pNum + 1, forceRefresh) : Promise.resolve([]),
      getRegionTierCutoffs(reg).catch(() => null)
    ]);
    rawRows = [...pRows, ...p2Rows];
    cutoffs = regCut;
  }

  // Compute real role percentages across current pool
  const roleCounts = { TOP: 0, JGL: 0, MID: 0, ADC: 0, SUP: 0 };
  for (const r of rawRows) {
    if (roleCounts[r.mainRole] != null) roleCounts[r.mainRole]++;
  }
  const poolLen = Math.max(1, rawRows.length);
  const roleShares = {};
  for (const k of CANONICAL_ROLES) {
    roleShares[k] = Number(((roleCounts[k] / poolLen) * 100).toFixed(1));
  }

  let filtered = rawRows;
  if (roleNorm !== 'ALL') {
    filtered = filtered.filter(r => r.mainRole === roleNorm);
  }
  if (proOnly) {
    filtered = filtered.filter(r => r.isPro || r.creator?.isStreamer || r.creator?.isExPro);
  }
  if (qLow) {
    filtered = filtered.filter(r =>
      r.riotId.toLowerCase().includes(qLow)
      || r.proTeam?.name?.toLowerCase().includes(qLow)
      || r.proTeam?.acronym?.toLowerCase().includes(qLow)
      || r.topChampions?.some(c => c.name.toLowerCase().includes(qLow))
    );
  }

  const ranked = filtered.slice(0, 120).map((item, idx) => ({
    ...item,
    rank: idx + 1 + (pNum - 1) * 100
  }));

  return {
    tab: 'soloq',
    region: reg.toUpperCase(),
    page: pNum,
    cutoffs: cutoffs || { region: reg.toUpperCase(), gmCutoffLp: 1858, challCutoffLp: 2479 },
    globalCutoffs,
    roleShares,
    totalCount: filtered.length,
    players: ranked
  };
}

export async function getOtpLadder({
  region = 'global',
  champion = '',
  role = 'ALL',
  sortBy = 'rank',
  search = '',
  forceRefresh = false
} = {}) {
  const reg = sanitizeRegion(region);
  const roleNorm = CANONICAL_ROLES.includes(String(role || '').toUpperCase()) ? String(role).toUpperCase() : 'ALL';
  const sortMode = sortBy === 'otp_score' ? 'otp_score' : 'rank';
  const qLow = String(search || '').trim().toLowerCase();
  const champQ = String(champion || '').trim();

  const catalog = await getDDragonCatalog();
  const champEntry = champQ && normKey(champQ) !== 'all'
    ? catalog.champList.find(c => normKey(c.ddKey) === normKey(champQ) || normKey(c.name) === normKey(champQ))
    : null;

  // Build OTP pool from Multi-Region / Regional Challenger+GM ladder (pages 1..2 per region)
  const targetRegions = reg === 'global' ? MAJOR_REGIONS : [reg];
  const pageDepth = reg === 'global' ? [1, 2] : [1, 2, 3];

  const ladderJobs = [];
  for (const r of targetRegions) {
    for (const p of pageDepth) {
      ladderJobs.push(fetchRegionLadderPage(r, p, forceRefresh));
    }
  }
  const champJobs = champEntry
    ? (reg === 'global' ? ['euw', 'kr', 'na', 'eune'] : [reg]).map(r => fetchOpggChampLeaderboard(champEntry, r, forceRefresh))
    : [];

  const [ladderBatches, champBatches] = await Promise.all([
    Promise.allSettled(ladderJobs),
    Promise.allSettled(champJobs)
  ]);

  const byKey = new Map();

  // From SoloQ Challenger Ladder: extract every true OTP (>=50% playrate & >=10 games)
  for (const b of ladderBatches) {
    if (b.status !== 'fulfilled') continue;
    for (const row of b.value) {
      const topC = row.topChampions?.[0];
      if (!topC) continue;
      if (topC.play < 10 || topC.playRate < 50) continue;
      if (champEntry && Number(topC.id) !== Number(champEntry.id)) continue;

      const k = `${row.regionCode}:${normalizeRiotIdKey(row.riotId)}`;
      byKey.set(k, {
        riotId: row.riotId,
        gameName: row.gameName,
        tagLine: row.tagLine,
        regionCode: row.regionCode,
        server: row.server,
        profileIcon: row.profileIcon,
        tier: row.tier,
        tierEs: row.tierEs,
        lp: row.lp,
        totalLp: row.totalLp,
        tierImage: row.tierImage,
        tierColor: row.tierColor,
        wins: row.wins,
        losses: row.losses,
        totalGames: row.totalGames,
        winRate: topC.winRate || row.winRate,
        champPlay: topC.play,
        champWinRate: topC.winRate || row.winRate,
        playRate: topC.playRate,
        kda: topC.kda || row.kda,
        mainRole: row.mainRole,
        champion: {
          id: topC.id,
          ddKey: topC.ddKey,
          name: topC.name,
          icon: topC.icon
        },
        otherChampions: row.topChampions.slice(1, 4),
        otpScore: computeOtpScore(row.totalLp, topC.playRate, topC.play),
        creator: row.creator,
        isPro: row.isPro
      });
    }
  }

  // Merge Champion-specific Leaderboard OTPs (when searching any specific champion like Yasuo/Riven/Lux)
  for (const b of champBatches) {
    if (b.status !== 'fulfilled') continue;
    for (const row of b.value) {
      if (row.champPlay < 10 || row.playRate < 45) continue;
      const k = `${row.regionCode}:${normalizeRiotIdKey(row.riotId)}`;
      if (!byKey.has(k)) byKey.set(k, row);
    }
  }

  let list = Array.from(byKey.values());
  if (roleNorm !== 'ALL') {
    list = list.filter(item => item.mainRole === roleNorm);
  }
  if (qLow) {
    list = list.filter(item =>
      item.riotId.toLowerCase().includes(qLow)
      || item.champion?.name?.toLowerCase().includes(qLow)
      || item.server.toLowerCase().includes(qLow)
    );
  }

  list.sort((a, b) => {
    if (sortMode === 'otp_score') {
      return (b.otpScore - a.otpScore) || (b.playRate - a.playRate) || (b.totalLp - a.totalLp);
    }
    return (b.totalLp - a.totalLp) || (b.playRate - a.playRate) || (b.champPlay - a.champPlay);
  });

  const ranked = list.slice(0, 120).map((item, idx) => ({ ...item, rank: idx + 1 }));

  return {
    tab: 'otps',
    region: reg.toUpperCase(),
    champion: champEntry ? { id: champEntry.id, ddKey: champEntry.ddKey, name: champEntry.name, icon: champEntry.icon } : null,
    sortBy: sortMode,
    totalCount: list.length,
    players: ranked
  };
}
