// 10-Player Loading Screen OP.GG Scouting Engine:
// - Progressive background OP.GG profile + last 15 matches fetcher (non-blocking)
// - Premade Duo / Trio / Squad detection (LCU teamParticipantId + shared recent match co-occurrence)
// - Champion Proficiency classifier (OTP / Main / High Mastery / Low Games / First-Time / Bad WR)
// - Playstyle summary + App Usage + Green Strengths & Red Weaknesses for all 10 lobby players
import { callOpggTool, resolveChampImages } from './opggClient.mjs';
import { resolveStreamersForRiotIds, getCachedStreamerByRiotId, normalizeRiotIdKey } from './streamerProEngine.mjs';

const PLAYER_CACHE_TTL_MS = 10 * 60 * 1000;
const OPGG_TIMEOUT_MS = 7500;
const MAX_CONCURRENT_SCOUTS = 4;

const playerCache = new Map();
const lobbyCache = new Map();
let latestLobbyKey = null;

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('OP.GG timeout')), ms))
  ]);
}

function splitRiotId(riotId = '') {
  const clean = String(riotId || '').trim();
  const idx = clean.indexOf('#');
  if (idx === -1) return { gameName: clean, tagLine: '' };
  return {
    gameName: clean.slice(0, idx).trim(),
    tagLine: clean.slice(idx + 1).trim()
  };
}

function formatTierShort(leagueStat) {
  if (!leagueStat?.tier_info?.tier) return 'UNRANKED';
  const t = String(leagueStat.tier_info.tier || '').toUpperCase();
  const div = String(leagueStat.tier_info.division || '');
  const lp = leagueStat.tier_info.lp ?? 0;
  const MAP = {
    IRON: 'I', BRONZE: 'B', SILVER: 'S', GOLD: 'G',
    PLATINUM: 'P', EMERALD: 'E', DIAMOND: 'D',
    MASTER: 'M', GRANDMASTER: 'GM', CHALLENGER: 'C'
  };
  const short = MAP[t] || t.slice(0, 2);
  const divCode = ['M', 'GM', 'C'].includes(short) ? '' : div;
  return `${short}${divCode} ${lp}LP`;
}

function buildOpggUrl(region, gameName, tagLine) {
  if (!gameName || !tagLine) return '';
  return `https://www.op.gg/summoners/${String(region || 'euw').toLowerCase()}/${encodeURIComponent(gameName)}-${encodeURIComponent(tagLine)}`;
}

async function fetchPlayerOpggRaw(gameName, tagLine, region) {
  const cacheKey = `${String(region || 'euw').toLowerCase()}:${gameName.toLowerCase()}#${tagLine.toLowerCase()}`;
  const hit = playerCache.get(cacheKey);
  if (hit && Date.now() - hit.ts < PLAYER_CACHE_TTL_MS) return hit.data;

  const [profRes, matchesRes] = await Promise.allSettled([
    withTimeout(callOpggTool('lol_get_summoner_profile', { game_name: gameName, tag_line: tagLine, region: region.toLowerCase() }), OPGG_TIMEOUT_MS),
    withTimeout(callOpggTool('lol_list_summoner_matches', { game_name: gameName, tag_line: tagLine, region: region.toLowerCase(), limit: 15 }), OPGG_TIMEOUT_MS)
  ]);

  const summoner = profRes.status === 'fulfilled' ? (profRes.value?.data?.summoner || null) : null;
  const matches = matchesRes.status === 'fulfilled' ? (matchesRes.value?.data?.game_history || []) : [];

  const data = { summoner, matches, fetchedAt: Date.now() };
  if (summoner || matches.length) {
    playerCache.set(cacheKey, { ts: Date.now(), data });
  }
  return data;
}

function findMyParticipantInMatch(match, gameName, tagLine) {
  const parts = Array.isArray(match?.participants) ? match.participants : [];
  if (!parts.length) return null;
  if (parts.length === 1) return parts[0];
  const gn = String(gameName || '').toLowerCase();
  const tl = String(tagLine || '').toLowerCase();
  return parts.find(p =>
    String(p?.summoner?.game_name || '').toLowerCase() === gn &&
    (!tl || String(p?.summoner?.tagline || '').toLowerCase() === tl)
  ) || parts[0];
}

function buildRecentMatchIndex(matches, gameName, tagLine) {
  const index = new Map();
  for (const g of Array.isArray(matches) ? matches : []) {
    const gid = String(g?.id || '');
    if (!gid) continue;
    const me = findMyParticipantInMatch(g, gameName, tagLine);
    const createdAtMs = g?.created_at ? Date.parse(g.created_at) : 0;
    index.set(gid, {
      teamKey: String(me?.team_key || ''),
      createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : 0
    });
  }
  return index;
}

function classifyChampProficiency(player, summoner, matches, gameName, tagLine) {
  const champId = Number(player?.championId || 0);
  const champName = player?.championName || 'Campeón';
  const masteryPoints = Number(player?.masteryPoints || 0);
  const masteryLevel = Number(player?.masteryLevel || 0);

  const rmcRaw = summoner?.ranked_most_champions;
  const rmc = Array.isArray(rmcRaw) ? rmcRaw[0] : rmcRaw;
  const rankedStats = Array.isArray(rmc?.my_champion_stats) ? rmc.my_champion_stats : [];
  const allStats = Array.isArray(summoner?.most_champions?.champion_stats) ? summoner.most_champions.champion_stats : [];
  const recentStats = Array.isArray(summoner?.recent_champion_stats) ? summoner.recent_champion_stats : [];

  const totalSeasonGames = rankedStats.reduce((s, c) => s + Number(c?.play || 0), 0) ||
    allStats.reduce((s, c) => s + Number(c?.play || 0), 0) ||
    Number(summoner?.most_champions?.play || 0);

  const rEntry = rankedStats.find(c => Number(c?.id) === champId);
  const aEntry = allStats.find(c => Number(c?.id) === champId);
  const recEntry = recentStats.find(c => Number(c?.id) === champId);

  const primary = rEntry || aEntry || null;
  let champGames = Number(primary?.play || 0);
  let champWins = Number(primary?.win || 0);

  const b = primary?.basic || primary || {};
  let kills = Number(b.kill || 0);
  let deaths = Number(b.death || 0);
  let assists = Number(b.assist || 0);
  let minsTotal = Math.max(1, Number(primary?.game_second || champGames * 1700) / 60);

  if (!champGames && recEntry?.play) {
    champGames = Number(recEntry.play || 0);
    champWins = Number(recEntry.win || 0);
    kills = Number(recEntry.kill || 0);
    deaths = Number(recEntry.death || 0);
    assists = Number(recEntry.assist || 0);
    minsTotal = Math.max(1, champGames * 28);
  }

  // Also check recent 15 matches if season bucket lacks this champion (e.g., normals/ARAM/new pick)
  const recentSameChamp = (Array.isArray(matches) ? matches : [])
    .map(g => ({ g, me: findMyParticipantInMatch(g, gameName, tagLine) }))
    .filter(x => x.me && Number(x.me.champion_id) === champId);

  if (!champGames && recentSameChamp.length > 0) {
    champGames = recentSameChamp.length;
    champWins = recentSameChamp.filter(x => x.me?.stats?.result === 'WIN').length;
    kills = recentSameChamp.reduce((s, x) => s + Number(x.me?.stats?.kill || 0), 0);
    deaths = recentSameChamp.reduce((s, x) => s + Number(x.me?.stats?.death || 0), 0);
    assists = recentSameChamp.reduce((s, x) => s + Number(x.me?.stats?.assist || 0), 0);
    minsTotal = Math.max(1, recentSameChamp.reduce((s, x) => s + Number(x.g?.game_length_second || 1680), 0) / 60);
  }

  const champShare = totalSeasonGames > 0 ? champGames / totalSeasonGames : 0;
  const champWinRate = champGames > 0 ? (champWins / champGames) * 100 : null;
  const champKda = champGames > 0 ? (kills + assists) / Math.max(1, deaths) : null;

  let badge = '⚠️ POCAS PARTIDAS';
  let tone = 'low';

  if ((champGames >= 18 && champShare >= 0.45) || (masteryPoints >= 250_000 && champShare >= 0.35)) {
    badge = `🔥 OTP ${champName}`;
    tone = 'otp';
  } else if (champGames >= 5 && ((champWinRate !== null && champWinRate <= 42) || (champKda !== null && champKda < 1.55))) {
    badge = '💀 NO SABE JUGARLO';
    tone = 'bad';
  } else if ((champGames >= 14 && (champWinRate ?? 50) >= 49) || champGames >= 25 || (masteryPoints >= 100_000 && champGames >= 5)) {
    badge = `⭐ MAIN ${champName}`;
    tone = 'main';
  } else if ((champGames >= 7 && (champKda ?? 0) >= 2.1) || masteryLevel >= 8 || masteryPoints >= 50_000) {
    badge = '🏅 MAESTRÍA ALTA';
    tone = 'high';
  } else if (champGames === 0 && masteryPoints < 8000) {
    badge = '🚨 1.ª VEZ / NO LO JUEGA';
    tone = 'first';
  } else {
    badge = `⚠️ POCAS PARTIDAS (${champGames}G)`;
    tone = 'low';
  }

  return {
    badge,
    tone,
    champGames,
    champWinRate: champWinRate !== null ? Number(champWinRate.toFixed(0)) : null,
    champKda: champKda !== null ? Number(champKda.toFixed(2)) : null,
    totalSeasonGames,
    masteryPoints,
    masteryLevel,
    primaryStat: primary,
    minsTotal
  };
}

function analyzePlayerTraits({ player, summoner, matches, prof, gameName, tagLine, gameMode }) {
  const isAramLike = ['ARAM', 'KIWI', 'CHERRY'].includes(String(gameMode || 'CLASSIC').toUpperCase());
  const role = String(player?.position || '').toUpperCase();
  const isSupport = role === 'SUP';
  const isJungle = role === 'JGL';

  const leagueStats = Array.isArray(summoner?.league_stats) ? summoner.league_stats : [];
  const soloRank = leagueStats.find(l => l.game_type === 'SOLORANKED') || leagueStats.find(l => l.game_type === 'FLEXRANKED') || null;
  const soloWins = Number(soloRank?.win || 0);
  const soloLosses = Number(soloRank?.lose || 0);
  const soloTotal = soloWins + soloLosses;
  const soloWinRate = soloTotal > 0 ? Math.round((soloWins / soloTotal) * 100) : null;
  const rankText = soloRank ? `${formatTierShort(soloRank)}${soloWinRate !== null ? ` · ${soloWinRate}%` : ''}` : 'UNRANKED';

  // App / tracker detection
  let appTag = null;
  if (summoner?.has_highlight || summoner?.highlight_info?.user_type) {
    appTag = '📱 Usa App OP.GG';
  } else if (summoner?.updated_at) {
    const updMs = Date.parse(summoner.updated_at);
    if (Number.isFinite(updMs) && Math.abs(Date.now() - updMs) < 18 * 60 * 1000) {
      appTag = '🔎 Usa OP.GG / Tracker';
    }
  }

  // Aggregate recent 15 matches (or fewer) for current playstyle & vision/streak signals
  const recentRows = (Array.isArray(matches) ? matches : [])
    .map(g => ({ g, me: findMyParticipantInMatch(g, gameName, tagLine) }))
    .filter(x => x.me);

  const last5 = recentRows.slice(0, 5);
  const recentWinsLast5 = last5.filter(x => x.me?.stats?.result === 'WIN').length;
  const recentLossesLast5 = last5.length - recentWinsLast5;

  let lossStreak = 0;
  for (const r of recentRows) {
    if (r.me?.stats?.result === 'LOSE') lossStreak++;
    else break;
  }

  // Autofill detection on SR
  const recentPositions = recentRows.filter(x => x.g?.game_type !== 'ARAM').map(x => {
    const p = String(x.me?.position || '').toUpperCase();
    if (p === 'MIDDLE') return 'MID';
    if (p === 'BOTTOM') return 'ADC';
    if (p === 'UTILITY') return 'SUP';
    if (p === 'JUNGLE') return 'JGL';
    return p;
  }).filter(Boolean);
  const roleMatches = recentPositions.filter(r => r === role).length;
  const roleMatchRate = recentPositions.length ? roleMatches / recentPositions.length : 1;

  // Choose stat pool (prefer ranked_most_champions aggregate if present, else recent matches)
  const rmcRaw = summoner?.ranked_most_champions;
  const rmc = Array.isArray(rmcRaw) ? rmcRaw[0] : rmcRaw;
  const allRankedChamps = Array.isArray(rmc?.my_champion_stats) ? rmc.my_champion_stats : [];

  const agg = {
    games: 0, mins: 0, kills: 0, deaths: 0, assists: 0,
    soloKills: 0, laneLead: 0, laneCount: 0, csAt10Sum: 0,
    plates: 0, turrets: 0, controlWards: 0, wardsPlaced: 0
  };

  if (allRankedChamps.length) {
    for (const c of allRankedChamps) {
      const g = Number(c?.play || 0);
      const b = c?.basic || {};
      const e = c?.extend || {};
      agg.games += g;
      agg.mins += Number(c?.game_second || g * 1700) / 60;
      agg.kills += Number(b.kill || 0);
      agg.deaths += Number(b.death || 0);
      agg.assists += Number(b.assist || 0);
      agg.soloKills += Number(e.solo_kill || 0);
      agg.laneLead += Number(b.lane_lead || 0);
      agg.laneCount += Number(b.lane_score_count || 0);
      agg.csAt10Sum += Number(e.lane_cs_10_minute || 0);
      agg.plates += Number(e.turret_plate || 0);
      agg.turrets += Number(e.turret_kill || 0);
      agg.controlWards += Number(b.vision_ward || 0);
      agg.wardsPlaced += Number(b.ward_placed || 0);
    }
  } else if (recentRows.length) {
    for (const { g, me } of recentRows) {
      const st = me?.stats || {};
      agg.games += 1;
      agg.mins += Number(g?.game_length_second || 1680) / 60;
      agg.kills += Number(st.kill || 0);
      agg.deaths += Number(st.death || 0);
      agg.assists += Number(st.assist || 0);
      agg.controlWards += Number(st.vision_wards_bought_in_game || 0);
      agg.wardsPlaced += Number(st.ward_place || 0);
    }
  }

  const gCount = Math.max(1, agg.games);
  const killsPg = agg.kills / gCount;
  const deathsPg = agg.deaths / gCount;
  const kdaGlobal = (agg.kills + agg.assists) / Math.max(1, agg.deaths);
  const soloKillsPg = agg.soloKills / gCount;
  const laneLeadRate = agg.laneCount > 0 ? (agg.laneLead / agg.laneCount) * 100 : null;
  const csAt10 = agg.csAt10Sum > 0 ? agg.csAt10Sum / gCount : null;
  const platesPg = agg.plates / gCount;
  const turretKillsPg = agg.turrets / gCount;
  const controlWardsPg = agg.controlWards / gCount;
  const wardsPlacedPg = agg.wardsPlaced / gCount;

  const strengths = [];
  const weaknesses = [];

  // GREEN STRENGTHS
  if (soloKillsPg >= 1.15 || killsPg >= (isAramLike ? 12.0 : 8.2)) {
    strengths.push(soloKillsPg >= 1.15
      ? `⚔️ Agresivo 1v1 (${soloKillsPg.toFixed(1)} solo/p)`
      : `⚔️ Muy Agresivo (${killsPg.toFixed(1)} kills/p)`);
  }
  if (!isAramLike && ((laneLeadRate !== null && laneLeadRate >= 55) || (csAt10 !== null && csAt10 >= 77))) {
    strengths.push(laneLeadRate !== null && laneLeadRate >= 55
      ? `⚡ Fuerte Nv.1–6 (${Math.round(laneLeadRate)}% prio)`
      : `⚡ Buen Farm Early (${csAt10.toFixed(0)} CS@10)`);
  }
  if (soloRank?.is_hot_streak || recentWinsLast5 >= 4) {
    strengths.push(`🔥 En Racha (${recentWinsLast5}/${last5.length} V)`);
  }
  if (prof.champGames >= 7 && (prof.champWinRate ?? 0) >= 57) {
    strengths.push(`👑 ${prof.champWinRate}% WR (${prof.champGames}G)`);
  }
  if (!isAramLike && (isSupport ? controlWardsPg >= 4.0 : controlWardsPg >= 1.6)) {
    strengths.push(`👁 Buen Wardeo (${controlWardsPg.toFixed(1)} pinks/p)`);
  }
  if (deathsPg > 0 && deathsPg <= (isAramLike ? 6.5 : 3.9) && kdaGlobal >= 3.1) {
    strengths.push(`🛡️ Seguro (${kdaGlobal.toFixed(1)} KDA)`);
  }
  if (!isAramLike && (platesPg >= 2.0 || turretKillsPg >= 1.6)) {
    strengths.push('🏰 Presiona Placas/Torres');
  }
  if (!strengths.length && soloWinRate !== null && soloWinRate >= 51) {
    strengths.push(`✓ Sólido (${soloWinRate}% WR)`);
  }

  // RED WEAKNESSES
  if (!isAramLike && agg.games > 0 && (isSupport ? controlWardsPg < 1.3 : (controlWardsPg < 0.45 || wardsPlacedPg < 4.5))) {
    weaknesses.push(`🚫 No Wardea (${controlWardsPg.toFixed(1)} pinks)`);
  }
  if (!isAramLike && agg.games >= 3 && soloKillsPg < 0.4 && (laneLeadRate !== null ? laneLeadRate <= 44 : killsPg < 4.2)) {
    weaknesses.push('🐢 Pasivo Nv.1–6');
  }
  if (agg.games > 0 && deathsPg >= (isAramLike ? 9.5 : 6.2)) {
    weaknesses.push(`💀 Muere Mucho (${deathsPg.toFixed(1)}/p)`);
  }
  if (!isAramLike && ((laneLeadRate !== null && laneLeadRate <= 39) || (csAt10 !== null && csAt10 < 61 && !isSupport && !isJungle))) {
    weaknesses.push('📉 Pierde Línea Early');
  }
  if (recentLossesLast5 >= 4 || lossStreak >= 3) {
    weaknesses.push(`❄️ Racha Fría (${recentLossesLast5}/${last5.length} D)`);
  }
  if (prof.tone === 'first') {
    weaknesses.push('🚨 1.ª Vez / Sin Práctica');
  } else if (prof.champGames >= 5 && (prof.champWinRate ?? 50) <= 44) {
    weaknesses.push(`🩸 ${prof.champWinRate}% WR con ${player.championName}`);
  }
  if (!isAramLike && role && recentPositions.length >= 5 && roleMatchRate < 0.2) {
    weaknesses.push(`🔄 Posible Autofill ${role}`);
  }

  // Playstyle concise summary
  let playstyle = 'Estilo equilibrado';
  if (agg.games === 0) {
    playstyle = 'Sin historial Ranked reciente';
  } else if (soloKillsPg >= 1.2 || killsPg >= (isAramLike ? 12 : 8.0)) {
    playstyle = deathsPg >= 6.0
      ? 'Muy agresivo · Arriesga y sobreextiende'
      : 'Agresivo primeros niveles · Busca 1v1';
  } else if (!isAramLike && soloKillsPg < 0.4 && (laneLeadRate ?? 50) <= 45) {
    playstyle = 'Pasivo primeros niveles · Juega a escalar';
  } else if (deathsPg >= 6.2 && controlWardsPg < 0.5 && !isAramLike) {
    playstyle = 'Cazable sin visión · Poca compra de pinks';
  } else if (kdaGlobal >= 3.2) {
    playstyle = 'Disciplinado · Baja tasa de muertes';
  } else if ((laneLeadRate ?? 0) >= 54) {
    playstyle = 'Presiona prioridad temprana de línea';
  }

  return {
    rankText,
    soloWinRate,
    appTag,
    playstyle,
    strengths: strengths.slice(0, 3),
    weaknesses: weaknesses.slice(0, 3)
  };
}

function detectTeamPremades(teamPlayers) {
  const n = teamPlayers.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = x => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const unite = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const pi = teamPlayers[i];
      const pj = teamPlayers[j];
      // 1. LCU teamParticipantId / partyId match
      if (pi.teamParticipantId && pj.teamParticipantId && String(pi.teamParticipantId) === String(pj.teamParticipantId)) {
        unite(i, j);
        continue;
      }
      // 2. Shared recent OP.GG matches on the same team
      const mapI = pi._recentMatchIndex;
      const mapJ = pj._recentMatchIndex;
      if (!mapI || !mapJ) continue;
      let sharedCount = 0;
      let recentShared = false;
      const now = Date.now();
      for (const [gid, infoI] of mapI.entries()) {
        const infoJ = mapJ.get(gid);
        if (!infoJ) continue;
        if (infoI.teamKey && infoJ.teamKey && infoI.teamKey !== infoJ.teamKey) continue;
        sharedCount++;
        if (infoI.createdAtMs && (now - infoI.createdAtMs) < 95 * 60 * 1000) {
          recentShared = true;
        }
      }
      if (sharedCount >= 2 || (sharedCount >= 1 && recentShared)) {
        unite(i, j);
      }
    }
  }

  const groups = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(i);
  }

  const LETTERS = ['A', 'B', 'C'];
  let duoCounter = 0;
  for (const idxs of groups.values()) {
    if (idxs.length < 2) {
      const p = teamPlayers[idxs[0]];
      p.groupType = 'SOLO';
      p.groupBadge = '';
      p.groupColor = 'none';
      continue;
    }
    const letter = LETTERS[duoCounter++] || 'X';
    const isDuo = idxs.length === 2;
    const isTrio = idxs.length === 3;
    const groupType = isDuo ? 'DUO' : isTrio ? 'TRIO' : 'SQUAD';
    const groupColor = isDuo ? (letter === 'A' ? 'purple' : 'cyan') : 'gold';

    for (const idx of idxs) {
      const p = teamPlayers[idx];
      const partners = idxs.filter(k => k !== idx).map(k => teamPlayers[k].championName || 'Aliado');
      p.groupType = groupType;
      p.groupColor = groupColor;
      p.groupPartners = partners;
      p.groupBadge = isDuo
        ? `🤝 DÚO ${letter} (${partners[0]})`
        : isTrio
          ? `👥 TRÍO (${partners.join('·')})`
          : `👥 GRUPO ${idxs.length}`;
    }
  }
}

function makeInitialPlayerCard(raw, isAlly, region, ddragonCatalog, fallbackTeamSide = 'BLUE') {
  const { gameName, tagLine } = splitRiotId(raw?.riotId || raw?.summonerName || '');
  const imgs = resolveChampImages(ddragonCatalog || {}, raw?.championId, raw?.championName);
  const displayChamp = imgs.name || raw?.championName || 'Campeón';
  return {
    isAlly,
    isMe: Boolean(raw?.isMe),
    teamSide: raw?.teamSide || fallbackTeamSide,
    position: raw?.position || '',
    riotId: gameName && tagLine ? `${gameName}#${tagLine}` : (raw?.summonerName || displayChamp),
    gameName,
    tagLine,
    region: String(region || 'euw').toLowerCase(),
    opggUrl: buildOpggUrl(region, gameName, tagLine),
    championId: raw?.championId || imgs.id || 0,
    championName: displayChamp,
    championIcon: imgs.icon || '',
    teamParticipantId: raw?.teamParticipantId || null,
    masteryPoints: Number(raw?.masteryPoints || 0),
    masteryLevel: Number(raw?.masteryLevel || 0),
    creator: (gameName && tagLine) ? getCachedStreamerByRiotId(`${gameName}#${tagLine}`) : null,
    scoutingStatus: (gameName && tagLine) ? 'loading' : 'unavailable',
    rankText: (gameName && tagLine) ? 'Cargando OP.GG...' : 'Sin Riot ID',
    soloWinRate: null,
    proficiencyBadge: raw?.masteryPoints >= 100_000 ? `⭐ MAIN ${displayChamp}` : '⏳ Analizando...',
    proficiencyTone: raw?.masteryPoints >= 100_000 ? 'main' : 'low',
    champGames: 0,
    champWinRate: null,
    groupType: 'SOLO',
    groupBadge: '',
    groupColor: 'none',
    appTag: null,
    playstyle: (gameName && tagLine) ? 'Consultando perfil y últimas 15 partidas...' : 'Jugador sin Riot ID público',
    strengths: [],
    weaknesses: [],
    _recentMatchIndex: null
  };
}

function serializePlayerCard(p) {
  const { _recentMatchIndex, ...clean } = p;
  return clean;
}

function serializeLobby(entry) {
  const myTeamSide = entry.myTeamSide === 'RED' ? 'RED' : 'BLUE';
  const allies = entry.allies.map(serializePlayerCard);
  const enemies = entry.enemies.map(serializePlayerCard);
  // LoL Loading Screen rule: BLUE Team (teamOne/ORDER) is ALWAYS Top Row, RED Team (teamTwo/CHAOS) is ALWAYS Bottom Row
  const topTeam = myTeamSide === 'RED' ? enemies : allies;
  const bottomTeam = myTeamSide === 'RED' ? allies : enemies;
  return {
    lobbyKey: entry.lobbyKey,
    gameMode: entry.gameMode,
    queueId: entry.queueId,
    region: entry.region,
    myTeamSide,
    loadedCount: entry.loadedCount,
    totalCount: entry.totalCount,
    done: entry.done,
    updatedAt: entry.updatedAt,
    allies,
    enemies,
    topTeam,
    bottomTeam
  };
}

async function runLobbyScoutingAsync(entry, ddragonCatalog) {
  const allPlayers = [...entry.allies, ...entry.enemies];
  resolveStreamersForRiotIds(allPlayers.map(p => p.riotId), { maxNetwork: 10 })
    .then(map => {
      for (const p of allPlayers) {
        const hit = map?.[normalizeRiotIdKey(p.riotId)];
        if (hit) p.creator = hit;
      }
      entry.updatedAt = Date.now();
    })
    .catch(() => {});
  let cursor = 0;

  async function worker() {
    while (cursor < allPlayers.length) {
      const idx = cursor++;
      const p = allPlayers[idx];
      if (!p.gameName || !p.tagLine) {
        p.scoutingStatus = 'unavailable';
        entry.loadedCount++;
        entry.updatedAt = Date.now();
        continue;
      }

      try {
        const raw = await fetchPlayerOpggRaw(p.gameName, p.tagLine, entry.region);
        const summoner = raw?.summoner;
        const matches = raw?.matches || [];
        if (summoner?.profile_image_url) p.profileIcon = summoner.profile_image_url;
        if (summoner || matches.length) {
          p._recentMatchIndex = buildRecentMatchIndex(matches, p.gameName, p.tagLine);
          const prof = classifyChampProficiency(p, summoner, matches, p.gameName, p.tagLine);
          const traits = analyzePlayerTraits({
            player: p,
            summoner,
            matches,
            prof,
            gameName: p.gameName,
            tagLine: p.tagLine,
            gameMode: entry.gameMode
          });
          p.scoutingStatus = 'ready';
          p.rankText = traits.rankText;
          p.soloWinRate = traits.soloWinRate;
          p.proficiencyBadge = prof.badge;
          p.proficiencyTone = prof.tone;
          p.champGames = prof.champGames;
          p.champWinRate = prof.champWinRate;
          p.appTag = traits.appTag;
          p.playstyle = traits.playstyle;
          p.strengths = traits.strengths;
          p.weaknesses = traits.weaknesses;
        } else {
          p.scoutingStatus = 'unavailable';
          p.rankText = 'OP.GG sin datos';
          p.proficiencyBadge = '⚠️ Sin datos OP.GG';
          p.playstyle = 'Perfil no encontrado o privado';
        }
      } catch {
        p.scoutingStatus = 'error';
        p.rankText = 'OP.GG no disponible';
        p.playstyle = 'Error temporal al consultar OP.GG';
      } finally {
        entry.loadedCount++;
        entry.updatedAt = Date.now();
        detectTeamPremades(entry.allies);
        detectTeamPremades(entry.enemies);
      }
    }
  }

  const workers = Array.from({ length: Math.min(MAX_CONCURRENT_SCOUTS, allPlayers.length) }, () => worker());
  await Promise.all(workers);
  detectTeamPremades(entry.allies);
  detectTeamPremades(entry.enemies);
  entry.done = true;
  entry.updatedAt = Date.now();
}

/** Start or retrieve progressive 10-player OP.GG scouting for the active lobby (never blocks HTTP response). */
export function triggerOrGetLobbyScout({ allies = [], enemies = [], myTeamSide = 'BLUE', region = 'euw', gameMode = 'CLASSIC', queueId = 420, ddragonCatalog }) {
  const sideNorm = String(myTeamSide || 'BLUE').toUpperCase() === 'RED' ? 'RED' : 'BLUE';
  const allySide = sideNorm;
  const enemySide = sideNorm === 'BLUE' ? 'RED' : 'BLUE';
  const sigParts = [...allies, ...enemies]
    .map(p => `${p?.riotId || p?.summonerName || ''}:${p?.championId || p?.championName || ''}`)
    .sort();
  const lobbyKey = `${String(region).toLowerCase()}|${gameMode}|${sideNorm}|${sigParts.join('|')}`;
  latestLobbyKey = lobbyKey;

  const existing = lobbyCache.get(lobbyKey);
  if (existing && (Date.now() - existing.createdAt < 45 * 60 * 1000)) {
    return serializeLobby(existing);
  }

  const entry = {
    lobbyKey,
    gameMode,
    queueId,
    myTeamSide: sideNorm,
    region: String(region || 'euw').toLowerCase(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    loadedCount: 0,
    totalCount: allies.length + enemies.length,
    done: false,
    allies: allies.map(p => makeInitialPlayerCard(p, true, region, ddragonCatalog, allySide)),
    enemies: enemies.map(p => makeInitialPlayerCard(p, false, region, ddragonCatalog, enemySide))
  };

  detectTeamPremades(entry.allies);
  detectTeamPremades(entry.enemies);
  lobbyCache.set(lobbyKey, entry);

  // Keep cache bounded to last 5 lobbies
  if (lobbyCache.size > 5) {
    const oldestKey = lobbyCache.keys().next().value;
    if (oldestKey && oldestKey !== lobbyKey) lobbyCache.delete(oldestKey);
  }

  runLobbyScoutingAsync(entry, ddragonCatalog).catch(() => {});
  return serializeLobby(entry);
}

export function getLatestLobbyScout() {
  if (!latestLobbyKey) return null;
  const entry = lobbyCache.get(latestLobbyKey);
  return entry ? serializeLobby(entry) : null;
}

/** Deterministic 10-player Loading Screen Simulator for preview & layout alignment. */
export async function buildSimulatedLoadingScout(myChampInput = 'Yasuo', ddragonCatalog = null, side = 'blue') {
  const myTeamSide = String(side || 'blue').toUpperCase() === 'RED' ? 'RED' : 'BLUE';
  const allySide = myTeamSide;
  const enemySide = myTeamSide === 'BLUE' ? 'RED' : 'BLUE';
  const mkIcon = key => {
    const hit = ddragonCatalog?.champByName?.[String(key).toLowerCase()];
    return {
      id: hit?.id || 0,
      name: hit?.name || key,
      icon: hit?.icon || `https://ddragon.leagueoflegends.com/cdn/${ddragonCatalog?.version || '16.23.1'}/img/champion/${key}.png`
    };
  };

  const myC = mkIcon(myChampInput || 'Yasuo');
  const allies = [
    {
      isAlly: true, position: 'TOP', riotId: 'KuroTop#EUW', opggUrl: 'https://www.op.gg/summoners/euw/KuroTop-EUW',
      championName: 'Ornn', championIcon: mkIcon('Ornn').icon,
      scoutingStatus: 'ready', rankText: 'D4 22LP · 53%', soloWinRate: 53,
      proficiencyBadge: '⭐ MAIN Ornn', proficiencyTone: 'main', champGames: 44, champWinRate: 57,
      groupType: 'SOLO', groupBadge: '', groupColor: 'none', appTag: '📱 Usa App OP.GG',
      playstyle: 'Seguro en línea · Busca teamfights',
      strengths: ['🛡️ Seguro (3.8 KDA)', '👁 Buen Wardeo (2.1 pinks/p)'],
      weaknesses: ['🐢 Pasivo Nv.1–6']
    },
    {
      isAlly: true, position: 'JGL', riotId: 'ShadowLee#EUW', opggUrl: 'https://www.op.gg/summoners/euw/ShadowLee-EUW',
      championName: 'LeeSin', championIcon: mkIcon('LeeSin').icon,
      scoutingStatus: 'ready', rankText: 'E1 84LP · 56%', soloWinRate: 56,
      proficiencyBadge: '🔥 OTP Lee Sin', proficiencyTone: 'otp', champGames: 112, champWinRate: 59,
      groupType: 'DUO', groupBadge: `🤝 DÚO A (${myC.name})`, groupColor: 'purple', appTag: '🔎 Usa OP.GG / Tracker',
      playstyle: 'Muy agresivo · Invade Nv.2–3',
      strengths: ['⚔️ Agresivo 1v1 (2.1 solo/p)', '🔥 En Racha (4/5 V)'],
      weaknesses: ['💀 Muere Mucho (6.4/p)']
    },
    {
      isAlly: true, isMe: true, position: 'MID', riotId: 'MAVA#NKP', opggUrl: 'https://www.op.gg/summoners/euw/MAVA-NKP',
      championName: myC.name, championIcon: myC.icon,
      scoutingStatus: 'ready', rankText: 'E1 78LP · 54%', soloWinRate: 54,
      proficiencyBadge: `⭐ MAIN ${myC.name}`, proficiencyTone: 'main', champGames: 59, champWinRate: 56,
      groupType: 'DUO', groupBadge: '🤝 DÚO A (LeeSin)', groupColor: 'purple', appTag: '📱 Usa App OP.GG',
      playstyle: 'Agresivo primeros niveles · Busca 1v1',
      strengths: ['⚔️ Agresivo 1v1 (2.3 solo/p)', '🏰 Presiona Placas/Torres'],
      weaknesses: ['🚫 No Wardea (0.1 pinks)', '💀 Muere Mucho (6.2/p)']
    },
    {
      isAlly: true, position: 'ADC', riotId: 'JinxCarry#991', opggUrl: 'https://www.op.gg/summoners/euw/JinxCarry-991',
      championName: 'Jinx', championIcon: mkIcon('Jinx').icon,
      scoutingStatus: 'ready', rankText: 'E2 41LP · 49%', soloWinRate: 49,
      proficiencyBadge: '🏅 MAESTRÍA ALTA', proficiencyTone: 'high', champGames: 16, champWinRate: 50,
      groupType: 'SOLO', groupBadge: '', groupColor: 'none', appTag: null,
      playstyle: 'Pasivo primeros niveles · Escala a 3 ítems',
      strengths: ['⚡ Buen Farm Early (79 CS@10)'],
      weaknesses: ['🐢 Pasivo Nv.1–6', '🚫 No Wardea (0.3 pinks)']
    },
    {
      isAlly: true, position: 'SUP', riotId: 'HookGod#EUW', opggUrl: 'https://www.op.gg/summoners/euw/HookGod-EUW',
      championName: 'Nautilus', championIcon: mkIcon('Nautilus').icon,
      scoutingStatus: 'ready', rankText: 'E1 15LP · 52%', soloWinRate: 52,
      proficiencyBadge: '⚠️ POCAS PARTIDAS (4G)', proficiencyTone: 'low', champGames: 4, champWinRate: 50,
      groupType: 'SOLO', groupBadge: '', groupColor: 'none', appTag: null,
      playstyle: 'Busca engage temprano · Roaming Mid',
      strengths: ['👁 Buen Wardeo (4.8 pinks/p)'],
      weaknesses: ['🔄 Posible Autofill SUP']
    }
  ];

  const enemies = [
    {
      isAlly: false, position: 'TOP', riotId: 'JaxSplit#777', opggUrl: 'https://www.op.gg/summoners/euw/JaxSplit-777',
      championName: 'Jax', championIcon: mkIcon('Jax').icon,
      scoutingStatus: 'ready', rankText: 'D4 51LP · 55%', soloWinRate: 55,
      proficiencyBadge: '⭐ MAIN Jax', proficiencyTone: 'main', champGames: 68, champWinRate: 58,
      groupType: 'SOLO', groupBadge: '', groupColor: 'none', appTag: '📱 Usa App OP.GG',
      playstyle: 'Muy agresivo · Splitpush constante',
      strengths: ['👑 58% WR (68G)', '🏰 Presiona Placas/Torres'],
      weaknesses: ['🚫 No Wardea (0.2 pinks)']
    },
    {
      isAlly: false, position: 'JGL', riotId: 'ViegoReset#KR', opggUrl: 'https://www.op.gg/summoners/euw/ViegoReset-KR',
      championName: 'Viego', championIcon: mkIcon('Viego').icon,
      scoutingStatus: 'ready', rankText: 'E1 30LP · 47%', soloWinRate: 47,
      proficiencyBadge: '🚨 1.ª VEZ / NO LO JUEGA', proficiencyTone: 'first', champGames: 0, champWinRate: null,
      groupType: 'TRIO', groupBadge: '👥 TRÍO (Syndra·Lulu)', groupColor: 'gold', appTag: null,
      playstyle: 'Cazable en jungla · Baja prioridad early',
      strengths: ['✓ Sólido en teamfight'],
      weaknesses: ['🚨 1.ª Vez / Sin Práctica', '❄️ Racha Fría (4/5 D)']
    },
    {
      isAlly: false, position: 'MID', riotId: 'Syndrax#EUW', opggUrl: 'https://www.op.gg/summoners/euw/Syndrax-EUW',
      championName: 'Syndra', championIcon: mkIcon('Syndra').icon,
      scoutingStatus: 'ready', rankText: 'D4 88LP · 61%', soloWinRate: 61,
      proficiencyBadge: '🔥 OTP Syndra', proficiencyTone: 'otp', champGames: 135, champWinRate: 63,
      groupType: 'TRIO', groupBadge: '👥 TRÍO (Viego·Lulu)', groupColor: 'gold', appTag: '📱 Usa App OP.GG',
      playstyle: 'Agresivo primeros niveles · Abusa de rango',
      strengths: ['⚡ Fuerte Nv.1–6 (64% prio)', '👑 63% WR (135G)', '🔥 En Racha (5/5 V)'],
      weaknesses: ['🚫 No Wardea (0.3 pinks)']
    },
    {
      isAlly: false, position: 'ADC', riotId: 'TiltAdc#001', opggUrl: 'https://www.op.gg/summoners/euw/TiltAdc-001',
      championName: 'Ezreal', championIcon: mkIcon('Ezreal').icon,
      scoutingStatus: 'ready', rankText: 'E2 12LP · 44%', soloWinRate: 44,
      proficiencyBadge: '💀 NO SABE JUGARLO', proficiencyTone: 'bad', champGames: 11, champWinRate: 36,
      groupType: 'SOLO', groupBadge: '', groupColor: 'none', appTag: null,
      playstyle: 'Pasivo en línea · Pierde tradeos early',
      strengths: ['🛡️ Seguro (3.1 KDA)'],
      weaknesses: ['🩸 36% WR con Ezreal', '📉 Pierde Línea Early', '🐢 Pasivo Nv.1–6']
    },
    {
      isAlly: false, position: 'SUP', riotId: 'LuluShield#EUW', opggUrl: 'https://www.op.gg/summoners/euw/LuluShield-EUW',
      championName: 'Lulu', championIcon: mkIcon('Lulu').icon,
      scoutingStatus: 'ready', rankText: 'E1 64LP · 54%', soloWinRate: 54,
      proficiencyBadge: '🏅 MAESTRÍA ALTA', proficiencyTone: 'high', champGames: 29, champWinRate: 55,
      groupType: 'TRIO', groupBadge: '👥 TRÍO (Viego·Syndra)', groupColor: 'gold', appTag: '🔎 Usa OP.GG / Tracker',
      playstyle: 'Juega para peel · Wardea objetivos',
      strengths: ['👁 Buen Wardeo (5.2 pinks/p)', '👑 55% WR (29G)'],
      weaknesses: ['🐢 Pasivo Nv.1–6']
    }
  ];

  const alliesTagged = allies.map(p => ({ region: 'euw', isMe: Boolean(p.isMe), ...p, teamSide: allySide }));
  const enemiesTagged = enemies.map(p => ({ region: 'euw', isMe: false, ...p, teamSide: enemySide }));
  const topTeam = myTeamSide === 'RED' ? enemiesTagged : alliesTagged;
  const bottomTeam = myTeamSide === 'RED' ? alliesTagged : enemiesTagged;

  return {
    lobbyKey: `sim:${myC.name}:${myTeamSide}`,
    gameMode: 'CLASSIC',
    queueId: 420,
    region: 'euw',
    myTeamSide,
    loadedCount: 10,
    totalCount: 10,
    done: true,
    updatedAt: Date.now(),
    isSimulated: true,
    allies: alliesTagged,
    enemies: enemiesTagged,
    topTeam,
    bottomTeam
  };
}
