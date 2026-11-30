/**
 * MAVA LoL Coach — DPM.LOL Carry Score (0-100) + KPI Skill Constellation Engine
 * Excludes custom/practice/tutorial/bot modes, classifies all matched queues,
 * computes 0-100 Carry Score (100 = 1v9, 0 = AFK), and generates 8-category KPI analysis.
 */

const EXCLUDED_QUEUE_IDS = new Set([
  0,    // Custom game
  31, 32, 33, 34, 35, 36, // Legacy bots / intro
  800, 810, 820, 830, 840, 850, 860, 870, 880, 890, // Co-op vs AI
  2000, 2010, 2020, // Tutorials
  3140, // Practice Tool
]);

const MAYHEM_QUEUE_IDS = new Set([2400, 2401, 2403, 2405, 2410, 2450, 3240, 3270, 3280]);
const ARAM_QUEUE_IDS = new Set([65, 100, 450, 720]);
const ARENA_QUEUE_IDS = new Set([1700, 1710]);

export const ELO_BENCHMARKS = {
  EMERALD: {
    label: 'ESMERALDA',
    kda: 2.8,
    kp: 0.56,
    dmgPerMin: 650,
    csPerMin: 6.7,
    cs10: 68,
    laneLead7: 180,
    turretDmgPerMin: 145,
    objDmgPerMin: 310,
    visionPerMin: 0.95,
    controlWardsPerGame: 1.8,
    wardsKilledPerGame: 3.1,
    deathsPerGame: 5.4,
    soloKillsPerGame: 1.1,
    platesPerGame: 1.2,
    ccKillsPerGame: 4.5,
  },
  DIAMOND: {
    label: 'DIAMANTE',
    kda: 3.2,
    kp: 0.60,
    dmgPerMin: 710,
    csPerMin: 7.3,
    cs10: 74,
    laneLead7: 250,
    turretDmgPerMin: 170,
    objDmgPerMin: 350,
    visionPerMin: 1.12,
    controlWardsPerGame: 2.3,
    wardsKilledPerGame: 3.9,
    deathsPerGame: 4.8,
    soloKillsPerGame: 1.35,
    platesPerGame: 1.45,
    ccKillsPerGame: 5.2,
  },
  MASTER: {
    label: 'MASTER+',
    kda: 3.6,
    kp: 0.64,
    dmgPerMin: 775,
    csPerMin: 7.9,
    cs10: 80,
    laneLead7: 330,
    turretDmgPerMin: 200,
    objDmgPerMin: 395,
    visionPerMin: 1.32,
    controlWardsPerGame: 2.9,
    wardsKilledPerGame: 4.8,
    deathsPerGame: 4.3,
    soloKillsPerGame: 1.65,
    platesPerGame: 1.7,
    ccKillsPerGame: 6.0,
  },
};

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeRoleCode(pos) {
  const p = String(pos || '').toUpperCase().trim();
  if (p === 'TOP') return 'TOP';
  if (p === 'JUNGLE' || p === 'JGL') return 'JGL';
  if (p === 'MID' || p === 'MIDDLE') return 'MID';
  if (p === 'ADC' || p === 'BOT' || p === 'BOTTOM') return 'ADC';
  if (p === 'SUPPORT' || p === 'SUP' || p === 'UTILITY') return 'SUP';
  return 'FLEX';
}

export function ordinalRank(rank) {
  const r = Math.max(1, Math.round(num(rank, 5)));
  if (r === 1) return '1st';
  if (r === 2) return '2nd';
  if (r === 3) return '3rd';
  return `${r}th`;
}

export function isExcludedCustomOrPracticeMatch(match) {
  if (!match || typeof match !== 'object') return true;
  const rawQid = match.queueId ?? match.queue_id;
  if (rawQid !== null && rawQid !== undefined && rawQid !== '') {
    const qid = Number(rawQid);
    if (Number.isFinite(qid) && EXCLUDED_QUEUE_IDS.has(qid)) return true;
  }

  const gameType = String(match.gameType || match.game_type || '').toUpperCase();
  const gameMode = String(match.gameMode || match.game_mode || '').toUpperCase();
  const queueName = String(match.queueLabel || match.queue_name || '').toUpperCase();
  const joined = `${gameType} ${gameMode} ${queueName}`;

  if (/CUSTOM|PRACTICE|PRACTICETOOL|TUTORIAL|COOP_VS_AI|CO-OP|INTRO_BOT|BEGINNER_BOT|INTERMEDIATE_BOT|BOT_3X3/.test(joined)) {
    return true;
  }
  const res = String(match.result || match.stats?.result || '').toUpperCase();
  if (res === 'REMAKE' || res === 'UNKNOWN') return true;

  const len = num(match.durationSeconds ?? match.durationSec ?? match.game_length_second ?? match.gameDuration, 0);
  if (len > 0 && len < 150) return true; // Remakes ultra cortos (<2m30s)
  const k = num(match.kills ?? match.stats?.kill ?? match.participants?.[0]?.stats?.kill, -1);
  const d = num(match.deaths ?? match.stats?.death ?? match.participants?.[0]?.stats?.death, -1);
  const a = num(match.assists ?? match.stats?.assist ?? match.participants?.[0]?.stats?.assist, -1);
  if (len > 0 && len <= 320 && k === 0 && d === 0 && a === 0) return true;
  return false;
}

export function classifyMatchQueue(match = {}) {
  const qid = Number(match.queueId ?? match.queue_id);
  const gameType = String(match.gameType || match.game_type || '').toUpperCase();
  const gameMap = String(match.gameMap || match.game_map || '').toUpperCase();
  const gameMode = String(match.gameMode || match.game_mode || '').toUpperCase();
  const queueName = String(match.queueLabel || match.queue_name || '').toUpperCase();
  const combined = `${gameType} ${gameMap} ${gameMode} ${queueName}`;

  if (MAYHEM_QUEUE_IDS.has(qid) || /MAYHEM|CAOS/.test(combined)) {
    return { queueKey: 'mayhem', queueLabel: 'ARAM Mayhem' };
  }
  if (qid === 420 || /SOLORANKED|RANKED_SOLO/.test(combined)) {
    return { queueKey: 'solo', queueLabel: 'Solo/Duo' };
  }
  if (qid === 440 || /FLEXRANKED|RANKED_FLEX/.test(combined)) {
    return { queueKey: 'flex', queueLabel: 'Flex 5v5' };
  }
  if (qid === 700 || /CLASH/.test(combined)) {
    return { queueKey: 'flex', queueLabel: 'Clash' };
  }
  if (ARENA_QUEUE_IDS.has(qid) || /ARENA|CHERRY/.test(combined)) {
    return { queueKey: 'arena', queueLabel: 'Arena' };
  }
  if (ARAM_QUEUE_IDS.has(qid) || /ARAM|HOWLING_ABYSS|KIWI/.test(combined)) {
    return { queueKey: 'aram', queueLabel: 'ARAM' };
  }
  if (qid === 900 || qid === 1900 || /URF/.test(combined)) {
    return { queueKey: 'normal', queueLabel: 'URF' };
  }
  if (qid === 480 || qid === 490 || /SWIFTPLAY|QUICKPLAY/.test(combined)) {
    return { queueKey: 'normal', queueLabel: 'Swiftplay' };
  }
  if (qid === 400 || qid === 430 || /NORMAL|BLIND|DRAFT/.test(combined)) {
    return { queueKey: 'normal', queueLabel: 'Normal' };
  }
  return { queueKey: 'normal', queueLabel: gameType && gameType !== 'UNKNOWN' ? gameType : 'Normal' };
}

export function scoreToTone(score, isMvp = false) {
  if (isMvp) return 'mvp-rainbow';
  const s = Number(score || 0);
  if (s >= 75) return 'gold';
  if (s >= 50) return 'green';
  if (s >= 25) return 'red';
  return 'gray';
}

/**
 * Calibrated 0-100+ AI-Score (100+ = legendary 1v9 carry, 75-100 = gold carry, 50-74 = green pass, 25-49 = red, <25 = gray/AFK).
 */
export function computeCarryScore0To100(stats = {}, context = {}) {
  const durationMin = Math.max(1, num(context.durationMin ?? stats.durationMin, 25));
  const kills = num(stats.kills);
  const deaths = num(stats.deaths);
  const assists = num(stats.assists);
  const kda = (kills + assists) / Math.max(1, deaths);
  const csPerMin = num(stats.csPerMin ?? (num(stats.cs) / durationMin));
  const dmgPerMin = num(stats.damagePerMin ?? (num(stats.damage) / durationMin));
  const goldPerMin = num(stats.goldPerMin ?? (num(stats.gold) / durationMin));
  const visionPerMin = num(stats.visionPerMin ?? (num(stats.visionScore) / durationMin));
  const kp = num(stats.killParticipation ?? stats.kp, 0);
  const turretDmg = num(stats.turretDamage);
  const objDmg = num(stats.objectiveDamage);
  const win = Boolean(context.win ?? stats.win);
  const role = normalizeRoleCode(context.role ?? stats.role);
  const queueKey = String(context.queueKey || stats.queueKey || 'solo');
  const opScore = num(stats.opScore, 0);

  // AFK / practically disconnected detector
  const isSupport = role === 'SUP';
  const lowAction = kills === 0 && assists <= 1 && dmgPerMin < 75 && (isSupport || csPerMin < 1.0);
  if (lowAction || (dmgPerMin < 30 && csPerMin < 0.5 && kills + assists === 0)) {
    const tiny = clamp(Math.round(dmgPerMin / 15 + assists * 2), 0, 8);
    return {
      carryScore: tiny,
      ringTone: scoreToTone(tiny, false),
    };
  }

  // Normalized sub-scores (0..108)
  const kdaScore = clamp((kda / 5.5) * 78 + Math.max(0, kills - deaths) * 1.8 - Math.max(0, deaths - 7) * 4.5, 0, 108);
  const kpScore = kp > 0 ? clamp((kp / 0.72) * 92, 0, 105) : clamp(((kills + assists) / 22) * 80, 10, 88);

  const dmgTarget = queueKey === 'aram' || queueKey === 'mayhem' || queueKey === 'arena'
    ? 1450
    : (isSupport ? 420 : 880);
  const dmgScore = clamp((dmgPerMin / dmgTarget) * 90, 0, 108);

  const csTarget = isSupport || queueKey === 'aram' || queueKey === 'mayhem' || queueKey === 'arena'
    ? 2.8
    : role === 'JGL' ? 6.8 : 8.5;
  const csScore = clamp((csPerMin / csTarget) * 90, 0, 105);

  const goldTarget = queueKey === 'aram' || queueKey === 'mayhem' ? 680 : (isSupport ? 340 : 485);
  const goldScore = clamp((goldPerMin / goldTarget) * 88, 0, 105);

  const macroBonus = clamp(
    (turretDmg / 4500) * 35 + (objDmg / 12000) * 28 + (visionPerMin / 1.4) * (isSupport ? 42 : 25),
    0,
    105
  );

  // Weighted performance score
  let perf;
  if (queueKey === 'aram' || queueKey === 'mayhem' || queueKey === 'arena') {
    perf = kdaScore * 0.34 + dmgScore * 0.34 + kpScore * 0.22 + goldScore * 0.10;
  } else if (isSupport) {
    perf = kdaScore * 0.30 + kpScore * 0.30 + macroBonus * 0.24 + dmgScore * 0.16;
  } else {
    perf = kdaScore * 0.28 + dmgScore * 0.24 + csScore * 0.18 + kpScore * 0.16 + macroBonus * 0.14;
  }

  // Blend with OP.GG op_score if available (calibrated so 9.5+ OP Score can push into 100+)
  if (opScore > 0) {
    const opScaled = clamp(opScore * 10.4 - 3, 0, 110);
    perf = perf * 0.45 + opScaled * 0.55;
  }

  // Win & ACE edge
  if (win) perf += 4.5;
  else if (perf >= 75) perf += 2.5;

  // Legendary 100+ play boost (dominating game across KDA, DMG & KP)
  if ((opScore >= 9.4 && perf >= 92) || (kills >= 13 && kda >= 5.0 && kp >= 0.48 && dmgPerMin >= 820)) {
    const legendExtra = Math.min(12, Math.round(((kills - 10) * 1.1) + Math.max(0, dmgPerMin - 800) / 140));
    perf = Math.max(perf, 100 + legendExtra);
  } else if (kills >= 12 && kda >= 4.5 && kp >= 0.48) {
    perf = Math.max(perf, 88);
  }
  if (deaths >= 10 && kda < 1.2) perf = Math.min(perf, 36);

  const carryScore = clamp(Math.round(perf), 0, 112);
  return { carryScore, ringTone: scoreToTone(carryScore, false) };
}

export function classifyTeamFate({ teammateAvgScore = 50, teamKillRatio = 0.5, win = false } = {}) {
  let score = Number(teammateAvgScore || 0);
  if (score <= 0) {
    score = teamKillRatio > 0 ? Math.round(teamKillRatio * 100) : (win ? 58 : 41);
  }
  if (score >= 66) {
    return {
      key: 'sun',
      icon: 'sun',
      weatherLabel: 'Sol brillante',
      fateTag: 'Fate Radiante',
      teamLabel: 'Equipo muy bueno',
      label: 'Equipo muy bueno',
      tone: 'sun',
      color: '#fbbf24',
      teammateAvgScore: Math.round(score),
    };
  }
  if (score >= 55) {
    return {
      key: 'partly_sunny',
      icon: 'partly_sunny',
      weatherLabel: 'Nublado con sol',
      fateTag: 'Fate Sólido',
      teamLabel: 'Equipo bueno',
      label: 'Equipo bueno',
      tone: 'good',
      color: '#34d399',
      teammateAvgScore: Math.round(score),
    };
  }
  if (score >= 45) {
    return {
      key: 'cloudy',
      icon: 'cloudy',
      weatherLabel: 'Nublado',
      fateTag: 'Fate Equilibrado',
      teamLabel: 'Equipo equilibrado',
      label: 'Equipo equilibrado',
      tone: 'mid',
      color: '#cbd5e1',
      teammateAvgScore: Math.round(score),
    };
  }
  if (score >= 35) {
    return {
      key: 'rain',
      icon: 'rain',
      weatherLabel: 'Lluvia',
      fateTag: 'Fate Malo',
      teamLabel: 'Equipo malo',
      label: 'Equipo malo',
      tone: 'bad',
      color: '#fb7185',
      teammateAvgScore: Math.round(score),
    };
  }
  return {
    key: 'storm',
    icon: 'storm',
    weatherLabel: 'Tormenta',
    fateTag: 'Fate Tormenta',
    teamLabel: 'Equipo muy malo',
    label: 'Equipo muy malo',
    tone: 'storm',
    color: '#ef4444',
    teammateAvgScore: Math.round(score),
  };
}

export function classifyTeamQuality(opts = {}) {
  return classifyTeamFate(opts);
}

export function computeTeamFateSummary(matches = []) {
  const valid = (matches || []).filter(m =>
    !isExcludedCustomOrPracticeMatch(m) && m.queueKey !== 'arena'
  );
  const counts = { sun: 0, partly_sunny: 0, cloudy: 0, rain: 0, storm: 0 };
  if (!valid.length) {
    const base = classifyTeamFate({ teammateAvgScore: 50 });
    return {
      games: 0,
      myAvgScore: 0,
      teammateAvgScore: 50,
      deltaVsTeam: 0,
      unluckyAceLosses: 0,
      counts,
      overallFate: base,
      summaryText: 'Sin suficientes partidas para evaluar la suerte de tus equipos.',
    };
  }

  let mySum = 0;
  let mateSum = 0;
  let unluckyAceLosses = 0;

  for (const m of valid) {
    const myS = num(m.carryScore, 50);
    const fate = m.teamFate || m.teamQuality || classifyTeamFate({ teammateAvgScore: 50, win: m.win });
    const mateS = num(fate.teammateAvgScore, m.win ? 58 : 40);
    const k = counts[fate.key] !== undefined ? fate.key : 'cloudy';
    counts[k] += 1;
    mySum += myS;
    mateSum += mateS;
    if (!(m.win ?? m.isWin) && (m.rankBadge === 'ACE' || myS >= 68) && mateS < 45) {
      unluckyAceLosses += 1;
    }
  }

  const games = valid.length;
  const myAvgScore = Math.round(mySum / games);
  const teammateAvgScore = Math.round(mateSum / games);
  const deltaVsTeam = myAvgScore - teammateAvgScore;
  const overallFate = classifyTeamFate({ teammateAvgScore });

  let summaryText = '';
  if (overallFate.key === 'storm' || overallFate.key === 'rain') {
    summaryText = deltaVsTeam >= 8
      ? `Mala racha de equipos (${overallFate.weatherLabel}): rindes +${deltaVsTeam} pts por encima de tus compañeros.`
      : `Equipos por debajo de la media (${overallFate.weatherLabel}); mantén consistencia para revertir la varianza.`;
  } else if (overallFate.key === 'cloudy') {
    summaryText = deltaVsTeam >= 6
      ? `Equipos equilibrados (${overallFate.weatherLabel}): marcas la diferencia con +${deltaVsTeam} pts sobre tu equipo.`
      : `Emparejamientos equilibrados (${overallFate.weatherLabel}) en tus últimas ${games} partidas.`;
  } else {
    summaryText = `Buena sinergia de equipos (${overallFate.weatherLabel}): compañeros con ${teammateAvgScore} de media.`;
  }

  return {
    games,
    myAvgScore,
    teammateAvgScore,
    deltaVsTeam,
    unluckyAceLosses,
    counts,
    overallFate,
    summaryText,
  };
}

export function computeAiRankPrediction({ soloQueue, soloPeak, estimatedMmr, currentTotalLp, recentMatches = [], teamFateSummary = null } = {}) {
  if (!soloQueue || currentTotalLp == null) return null;

  const soloMatches = recentMatches.filter(m => m.queueKey === 'solo' && !isExcludedCustomOrPracticeMatch(m));
  const srSample = soloMatches.length >= 4
    ? soloMatches
    : recentMatches.filter(m => m.queueKey !== 'aram' && m.queueKey !== 'mayhem' && m.queueKey !== 'arena' && !isExcludedCustomOrPracticeMatch(m));

  const sampleCount = Math.max(1, srSample.length);
  const avgAiScore = srSample.length
    ? Math.round(srSample.reduce((s, m) => s + num(m.carryScore, 50), 0) / sampleCount)
    : 55;
  const mvpAceCount = srSample.filter(m => m.rankBadge === 'MVP' || m.rankBadge === 'ACE').length;
  const mvpAceRate = srSample.length ? Math.round((mvpAceCount / sampleCount) * 100) : 15;
  const seasonWr = num(soloQueue.winRate, 50);
  const mmrGap = (estimatedMmr?.totalLp ?? currentTotalLp) - currentTotalLp;
  const fateDrag = Math.max(0, (teamFateSummary?.myAvgScore || avgAiScore) - (teamFateSummary?.teammateAvgScore || avgAiScore));

  // Projected LP gain/loss over next ~35 SoloQ games
  let projectedDelta = 0;
  projectedDelta += (avgAiScore - 52) * 5.8;
  projectedDelta += mmrGap * 0.45;
  projectedDelta += (seasonWr - 50) * 9.0;
  if (fateDrag >= 8) projectedDelta += Math.min(95, fateDrag * 3.0);
  if (soloPeak?.totalLp && soloPeak.totalLp > currentTotalLp && avgAiScore >= 54) {
    projectedDelta += Math.min(55, (soloPeak.totalLp - currentTotalLp) * 0.35);
  }
  if (mvpAceRate >= 25) projectedDelta += 25;

  projectedDelta = clamp(Math.round(projectedDelta), -140, 480);
  if (avgAiScore >= 60 && projectedDelta < 45) projectedDelta = 45 + Math.round((avgAiScore - 60) * 2.5);

  const predictedTotalLp = Math.max(0, Math.round(currentTotalLp + projectedDelta));
  const projectedWr = clamp(Number((seasonWr + (avgAiScore - 52) * 0.28 + (fateDrag >= 8 ? 1.5 : 0)).toFixed(1)), 42, 68);
  const confidencePct = clamp(Math.round(58 + Math.min(20, srSample.length * 0.8) + (Math.abs(avgAiScore - 50) * 0.4)), 55, 93);

  const reasons = [];
  if (avgAiScore >= 65) {
    reasons.push(`AI-Score medio de ${avgAiScore} (${mvpAceRate}% MVP/ACE): ritmo claramente superior a tu división actual.`);
  } else if (avgAiScore >= 50) {
    reasons.push(`AI-Score sólido de ${avgAiScore} (${seasonWr}% WR): tendencia positiva a medio plazo.`);
  } else {
    reasons.push(`AI-Score reciente de ${avgAiScore}: enfócate en bajar muertes y asegurar 55+ para retomar la subida.`);
  }

  if (fateDrag >= 8) {
    reasons.push(`Frenado por Fate (${teamFateSummary?.overallFate?.weatherLabel}, -${Math.round(fateDrag)} pts de equipo): al normalizarse los equipos recuperarás LP rápido.`);
  } else if (mmrGap >= 20) {
    reasons.push(`Tu MMR (${estimatedMmr?.label || ''}) está por encima de tu rango visible, empujando ganancias de LP.`);
  } else if (soloPeak?.totalLp > currentTotalLp) {
    reasons.push(`Ya alcanzaste ${soloPeak.label} esta temporada: tu techo mecánico respalda la vuelta.`);
  } else {
    reasons.push(`Winrate proyectado de ${projectedWr}% manteniendo consistencia en tus mains.`);
  }

  return {
    predictedTotalLp,
    predictedDelta: projectedDelta,
    predictedGames: 35,
    confidencePct,
    avgAiScore,
    mvpAceRate,
    projectedWr,
    reasons,
  };
}

function scoreHigherIsBetter(actual, target) {
  if (target <= 0) return 50;
  const ratio = actual / target;
  // Ratio 1.0 => 65 score; ratio 1.35 => ~95; ratio 0.55 => ~28
  return clamp(Math.round(18 + ratio * 48), 5, 99);
}

function scoreLowerIsBetter(actual, target) {
  if (actual <= 0) return 96;
  const ratio = target / actual;
  return clamp(Math.round(18 + ratio * 48), 5, 99);
}

function submetricStatus(score) {
  if (score >= 70) return 'strong';
  if (score >= 50) return 'even';
  return 'weak';
}

function computeRoleCounts(bundle, championFilter = 'ALL') {
  const counts = { ALL: 0, TOP: 0, JGL: 0, MID: 0, ADC: 0, SUP: 0 };
  const rows = Array.isArray(bundle?.rawChampStats) ? bundle.rawChampStats : [];
  const matches = Array.isArray(bundle?.recentMatches) ? bundle.recentMatches : [];

  for (const m of matches) {
    if (isExcludedCustomOrPracticeMatch(m)) continue;
    const cName = typeof m.champion === 'object' ? (m.champion?.name || '') : (m.champion || '');
    if (championFilter && championFilter !== 'ALL' && cName.toLowerCase() !== championFilter.toLowerCase()) continue;
    if (m.queueKey === 'aram' || m.queueKey === 'mayhem' || m.queueKey === 'arena') continue;
    const r = normalizeRoleCode(m.role || m.position);
    if (counts[r] !== undefined) counts[r] += 1;
  }

  const matchingRows = (championFilter && championFilter !== 'ALL')
    ? rows.filter((r) => String(r.championName || '').toLowerCase() === championFilter.toLowerCase())
    : rows;
  const seasonTotal = matchingRows.reduce((s, r) => s + num(r.play), 0);
  const recentTotal = matches.filter((m) => {
    if (isExcludedCustomOrPracticeMatch(m)) return false;
    const cName = typeof m.champion === 'object' ? (m.champion?.name || '') : (m.champion || '');
    return !(championFilter && championFilter !== 'ALL' && cName.toLowerCase() !== championFilter.toLowerCase());
  }).length;
  counts.ALL = seasonTotal > 0 ? seasonTotal : recentTotal;
  return counts;
}

function aggregateFromRecentMatches(matches, championFilter, roleFilter) {
  const isSpecificRole = Boolean(roleFilter && roleFilter !== 'ALL');
  const filtered = (matches || []).filter((m) => {
    if (isExcludedCustomOrPracticeMatch(m)) return false;
    const champName = typeof m.champion === 'object' ? (m.champion?.name || '') : (m.champion || '');
    if (championFilter && championFilter !== 'ALL') {
      if (String(champName).toLowerCase() !== championFilter.toLowerCase()) return false;
    }
    if (isSpecificRole) {
      if (m.queueKey === 'aram' || m.queueKey === 'mayhem' || m.queueKey === 'arena') return false;
      if (normalizeRoleCode(m.role || m.position) !== normalizeRoleCode(roleFilter)) return false;
    }
    return true;
  });

  if (!filtered.length) return null;

  let games = 0;
  let wins = 0;
  let kills = 0;
  let deaths = 0;
  let assists = 0;
  let totalMin = 0;
  let dmgSum = 0;
  let csSum = 0;
  let goldSum = 0;
  let visionSum = 0;
  let wardsPlacedSum = 0;
  let turretDmgSum = 0;
  let kpSum = 0;
  let kpCount = 0;
  let carrySum = 0;
  let mvpCount = 0;
  let aceCount = 0;
  let ctrlWards = 0;
  const champSet = new Set();
  const roleSet = new Set();

  for (const m of filtered) {
    games += 1;
    if (m.win ?? m.isWin) wins += 1;
    kills += num(m.kills);
    deaths += num(m.deaths);
    assists += num(m.assists);
    const min = Math.max(1, num(m.durationSeconds ?? m.durationSec, 1500) / 60);
    totalMin += min;
    dmgSum += num(m.damage);
    csSum += num(m.cs);
    goldSum += num(m.gold);
    visionSum += num(m.visionScore);
    wardsPlacedSum += num(m.wardsPlaced);
    turretDmgSum += num(m.turretDamage);
    if (num(m.killParticipation) > 0) {
      kpSum += num(m.killParticipation);
      kpCount += 1;
    }
    carrySum += num(m.carryScore, 50);
    if (m.rankBadge === 'MVP') mvpCount += 1;
    if (m.rankBadge === 'ACE') aceCount += 1;
    ctrlWards += num(m.controlWards);
    const cName = typeof m.champion === 'object' ? (m.champion?.name || '') : (m.champion || '');
    if (cName) champSet.add(cName);
    const rCode = normalizeRoleCode(m.role || m.position);
    if (rCode && rCode !== 'FLEX') roleSet.add(rCode);
  }

  const csPerMin = csSum / Math.max(1, totalMin);
  const goldPerMin = goldSum / Math.max(1, totalMin);
  const dmgPerMin = dmgSum / Math.max(1, totalMin);
  const visionPerMin = visionSum > 0 ? visionSum / Math.max(1, totalMin) : ((wardsPlacedSum * 1.6 + ctrlWards * 2.5) / Math.max(1, totalMin));
  const winRate = Math.round((wins / games) * 1000) / 10;

  return {
    sampleSource: isSpecificRole ? 'recent_role_matches' : 'recent_matches',
    games,
    wins,
    losses: games - wins,
    winRate,
    killsPerGame: kills / games,
    deathsPerGame: deaths / games,
    assistsPerGame: assists / games,
    kda: (kills + assists) / Math.max(1, deaths),
    kp: kpCount > 0 ? kpSum / kpCount : 0.45,
    dmgPerMin,
    csPerMin,
    goldPerMin,
    visionPerMin,
    wardsPlacedPerGame: wardsPlacedSum > 0 ? wardsPlacedSum / games : visionPerMin * 9.5,
    wardsKilledPerGame: visionPerMin * 3.1,
    turretDmgPerMin: turretDmgSum > 0 ? turretDmgSum / Math.max(1, totalMin) : goldPerMin * 0.42,
    objDmgPerMin: dmgPerMin * 0.45,
    cs10: csPerMin * 9.5,
    laneLeadPct: winRate,
    avgCarryScore: carrySum / games,
    mvpRate: (mvpCount + aceCount) / games,
    controlWardsPerGame: ctrlWards / games,
    champDiversity: champSet.size,
    roleDiversity: Math.max(1, roleSet.size),
  };
}

function aggregateFromOpggStats(rawChampStats, championFilter, roleFilter, fallbackRecent) {
  // CRITICAL: Ranked season champion totals don't break down by role.
  // When filtering by a specific lane (TOP/JGL/MID/ADC/SUP), use ONLY real filtered matches for that role!
  if (roleFilter && roleFilter !== 'ALL') {
    return fallbackRecent || null;
  }

  const rows = Array.isArray(rawChampStats) ? rawChampStats : [];
  let matching = rows;

  if (championFilter && championFilter !== 'ALL') {
    matching = rows.filter((r) => String(r.championName || '').toLowerCase() === championFilter.toLowerCase());
  }

  if (!matching.length) return fallbackRecent || null;

  let games = 0;
  let wins = 0;
  let totalSec = 0;
  let kill = 0;
  let death = 0;
  let assist = 0;
  let dmg = 0;
  let cs = 0;
  let gold = 0;
  let vision = 0;
  let ctrlWards = 0;
  let wardPlaced = 0;
  let wardKill = 0;
  let wardGuard = 0;
  let kpSum = 0;
  let kpGames = 0;
  let opSum = 0;
  let opGames = 0;
  let mvp = 0;
  let ace = 0;
  let dmgTaken = 0;
  let dmgMit = 0;
  let dmgObj = 0;
  let dmgTurret = 0;
  let turretKill = 0;
  let soloKill = 0;
  let laneLeadGames = 0;
  let laneScoreCount = 0;
  let cs10Sum = 0;
  let cs10Games = 0;
  let platesPts = 0;
  let ccMakeKill = 0;
  let saveAlly = 0;

  for (const r of matching) {
    const play = Math.max(1, num(r.play, 0));
    games += play;
    wins += num(r.win);
    totalSec += num(r.gameSecond, play * 1650);
    const b = r.basic || {};
    const e = r.extend || {};
    kill += num(b.kill);
    death += num(b.death);
    assist += num(b.assist);
    dmg += num(b.damage_to_champion);
    cs += num(b.cs) + num(e.neutral_cs);
    gold += num(b.gold);
    vision += num(b.vision_score);
    ctrlWards += num(b.vision_ward);
    wardPlaced += num(b.ward_placed);
    wardKill += num(b.ward_kill);
    wardGuard += num(e.ward_guard);

    // OP.GG basic.kill_participation is already the sum across `play` matches (e.g. 20.76 for 59 games => 0.352)
    if (num(b.kill_participation) > 0) {
      const rawKp = num(b.kill_participation);
      kpSum += rawKp > play ? rawKp / 100 : rawKp;
      kpGames += play;
    }
    // OP.GG basic.op_score is already the sum across `play` matches (e.g. 282.07 / 59 => 4.78)
    if (num(b.op_score) > 0) {
      const rawOp = num(b.op_score);
      opSum += rawOp > play * 10 ? rawOp / 10 : rawOp;
      opGames += play;
    }
    mvp += num(b.mvp);
    ace += num(b.ace);
    dmgTaken += num(e.damage_taken);
    dmgMit += num(e.damage_self_mitigated);
    dmgObj += num(e.damage_to_objective);
    dmgTurret += num(e.damage_to_turret);
    turretKill += num(e.turret_kill);
    soloKill += num(e.solo_kill);

    if (b.lane_lead != null) {
      laneLeadGames += num(b.lane_lead);
      laneScoreCount += Math.max(1, num(b.lane_score_count, play));
    }
    // OP.GG extend.lane_cs_10_minute is already the sum across `play` matches (e.g. 4526 / 59 => 76.7)
    if (e.lane_cs_10_minute != null && num(e.lane_cs_10_minute) > 0) {
      cs10Sum += num(e.lane_cs_10_minute);
      cs10Games += play;
    }
    if (e.turret_plate != null) {
      const rawPlates = num(e.turret_plate);
      platesPts += rawPlates > play * 5 ? rawPlates / 5 : rawPlates;
    }
    ccMakeKill += num(e.cc_make_kill);
    saveAlly += num(e.save_ally);
  }

  const totalMin = Math.max(1, totalSec / 60);
  const recentBlend = fallbackRecent || {};
  const avgOpScore = opGames > 0 ? opSum / opGames : 5.5;
  const kpVal = kpGames > 0 ? kpSum / kpGames : num(recentBlend.kp, 0.45);
  const csPerMin = cs / totalMin;
  const derivedCarry = recentBlend.avgCarryScore != null && championFilter === 'ALL'
    ? recentBlend.avgCarryScore
    : clamp(Math.round(avgOpScore * 10.2), 18, 96);

  return {
    sampleSource: 'season_ranked',
    games,
    wins,
    losses: Math.max(0, games - wins),
    winRate: games > 0 ? Math.round((wins / games) * 1000) / 10 : num(recentBlend.winRate, 50),
    killsPerGame: kill / games,
    deathsPerGame: death / games,
    assistsPerGame: assist / games,
    kda: (kill + assist) / Math.max(1, death),
    kp: kpVal,
    dmgPerMin: dmg > 0 ? dmg / totalMin : num(recentBlend.dmgPerMin, 580),
    csPerMin,
    goldPerMin: gold > 0 ? gold / totalMin : num(recentBlend.goldPerMin, 410),
    visionPerMin: vision > 0 ? vision / totalMin : num(recentBlend.visionPerMin, 0.85),
    controlWardsPerGame: ctrlWards / games,
    wardsPlacedPerGame: wardPlaced / games,
    wardsKilledPerGame: wardKill / games,
    wardGuardPerGame: wardGuard / games,
    avgOpScore,
    avgCarryScore: derivedCarry,
    mvpRate: (mvp + ace) / games,
    dmgTakenPerMin: dmgTaken / totalMin,
    dmgMitPerMin: dmgMit / totalMin,
    objDmgPerMin: dmgObj / totalMin,
    turretDmgPerMin: dmgTurret / totalMin,
    turretKillsPerGame: turretKill / games,
    soloKillsPerGame: soloKill / games,
    laneLeadPct: laneScoreCount > 0 ? (laneLeadGames / laneScoreCount) * 100 : num(recentBlend.winRate, 50),
    cs10: cs10Games > 0 ? cs10Sum / cs10Games : csPerMin * 9.5,
    platesPerGame: platesPts / games,
    ccKillsPerGame: ccMakeKill / games,
    saveAllyPerGame: saveAlly / games,
    champDiversity: matching.length,
    roleDiversity: Math.max(1, num(recentBlend.roleDiversity, 2)),
  };
}

/**
 * Computes full 8-category Skill Constellation KPI analysis against target Elo.
 */
export function computeKpiConstellation(bundle = {}, filters = {}) {
  const champion = filters.champion || 'ALL';
  const role = filters.role || 'ALL';
  const targetEloKey = String(filters.targetElo || 'EMERALD').toUpperCase();
  const bench = ELO_BENCHMARKS[targetEloKey] || ELO_BENCHMARKS.EMERALD;
  const roleCounts = computeRoleCounts(bundle, champion);

  const recentFiltered = aggregateFromRecentMatches(bundle.recentMatches || [], champion, role);
  const metrics = aggregateFromOpggStats(bundle.rawChampStats || [], champion, role, recentFiltered);

  if (!metrics) {
    return {
      hasData: false,
      champion,
      role,
      targetElo: targetEloKey,
      targetEloLabel: bench.label,
      roleCounts,
      sampleSource: role !== 'ALL' ? 'recent_role_matches' : 'season_ranked',
      games: 0,
      wins: 0,
      losses: 0,
      winRate: 0,
      kda: 0,
      overallScore: 0,
      categories: [],
      skillToImprove: null,
      strengths: [],
      weaknesses: [],
      improvementPlan: [
        role !== 'ALL'
          ? `No tienes partidas registradas en ${role} dentro de tu historial reciente emparejado.`
          : 'Juega o actualiza partidas recientes para calcular tu constelación de KPIs.'
      ],
    };
  }

  const isSup = normalizeRoleCode(role) === 'SUP';
  const roleCsFactor = isSup ? 0.35 : normalizeRoleCode(role) === 'JGL' ? 0.88 : 1.0;
  const roleDmgFactor = isSup ? 0.55 : 1.0;

  // 1. FIGHTING
  const sDmgMin = scoreHigherIsBetter(metrics.dmgPerMin, bench.dmgPerMin * roleDmgFactor);
  const sKp = scoreHigherIsBetter(metrics.kp, bench.kp);
  const sKills = scoreHigherIsBetter(metrics.killsPerGame, isSup ? 2.2 : 6.4);
  const sSoloKill = scoreHigherIsBetter(num(metrics.soloKillsPerGame, metrics.killsPerGame * 0.16), bench.soloKillsPerGame);
  const fightingSub = [
    { id: 'dpm', label: 'Daño por Minuto', valueText: `${Math.round(metrics.dmgPerMin)}/m`, targetText: `${Math.round(bench.dmgPerMin * roleDmgFactor)}/m`, score: sDmgMin, status: submetricStatus(sDmgMin) },
    { id: 'kp', label: 'Participación Kills', valueText: `${Math.round(metrics.kp * 100)}%`, targetText: `${Math.round(bench.kp * 100)}%`, score: sKp, status: submetricStatus(sKp) },
    { id: 'kills', label: 'Kills / Partida', valueText: `${metrics.killsPerGame.toFixed(1)}`, targetText: `${(isSup ? 2.2 : 6.4).toFixed(1)}`, score: sKills, status: submetricStatus(sKills) },
    { id: 'solokill', label: 'Solo Kills', valueText: `${num(metrics.soloKillsPerGame, metrics.killsPerGame * 0.16).toFixed(2)}`, targetText: `${bench.soloKillsPerGame.toFixed(2)}`, score: sSoloKill, status: submetricStatus(sSoloKill) },
  ];

  // 2. LANING PHASE
  const cs10Val = num(metrics.cs10, metrics.csPerMin * 9.5);
  const laneLeadPctVal = clamp(num(metrics.laneLeadPct, metrics.winRate), 0, 100);
  const laneTargetPct = targetEloKey === 'MASTER' ? 58 : targetEloKey === 'DIAMOND' ? 55 : 52;
  const platesVal = num(metrics.platesPerGame, num(metrics.turretDmgPerMin, 110) / 140);
  const sCs10 = scoreHigherIsBetter(cs10Val, bench.cs10 * roleCsFactor);
  const sLeadPct = scoreHigherIsBetter(laneLeadPctVal, laneTargetPct);
  const sPlates = scoreHigherIsBetter(platesVal, bench.platesPerGame);
  const sEarlyGold = scoreHigherIsBetter(metrics.goldPerMin, isSup ? 310 : 425);
  const laningSub = [
    { id: 'cs10', label: 'CS @ 10 min', valueText: `${cs10Val.toFixed(1)} CS`, targetText: `${Math.round(bench.cs10 * roleCsFactor)} CS`, score: sCs10, status: submetricStatus(sCs10) },
    { id: 'lead7', label: '% Ventaja en Línea', valueText: `${laneLeadPctVal.toFixed(1)}%`, targetText: `${laneTargetPct}%`, score: sLeadPct, status: submetricStatus(sLeadPct) },
    { id: 'plates', label: 'Placas de Torre', valueText: `${platesVal.toFixed(2)}`, targetText: `${bench.platesPerGame.toFixed(2)}`, score: sPlates, status: submetricStatus(sPlates) },
    { id: 'gpm', label: 'Oro / Minuto', valueText: `${Math.round(metrics.goldPerMin)}/m`, targetText: `${isSup ? 310 : 425}/m`, score: sEarlyGold, status: submetricStatus(sEarlyGold) },
  ];

  // 3. SIDELANE
  const csMinScore = scoreHigherIsBetter(metrics.csPerMin, bench.csPerMin * roleCsFactor);
  const turretDmgVal = num(metrics.turretDmgPerMin, metrics.goldPerMin * 0.34);
  const sTurretDmg = scoreHigherIsBetter(turretDmgVal, bench.turretDmgPerMin);
  const sTurretKills = scoreHigherIsBetter(num(metrics.turretKillsPerGame, turretDmgVal / 130), 1.45);
  const sGoldSplit = scoreHigherIsBetter(metrics.goldPerMin, 435 * (isSup ? 0.72 : 1));
  const sidelaneSub = [
    { id: 'cspm', label: 'CS / Minuto Global', valueText: `${metrics.csPerMin.toFixed(1)}`, targetText: `${(bench.csPerMin * roleCsFactor).toFixed(1)}`, score: csMinScore, status: submetricStatus(csMinScore) },
    { id: 'tdmg', label: 'Daño a Torres / m', valueText: `${Math.round(turretDmgVal)}/m`, targetText: `${bench.turretDmgPerMin}/m`, score: sTurretDmg, status: submetricStatus(sTurretDmg) },
    { id: 'tkill', label: 'Torres Destruidas', valueText: `${num(metrics.turretKillsPerGame, turretDmgVal / 130).toFixed(2)}`, targetText: `1.45`, score: sTurretKills, status: submetricStatus(sTurretKills) },
    { id: 'splitg', label: 'Presión Económica', valueText: `${Math.round(metrics.goldPerMin)}g/m`, targetText: `${Math.round(435 * (isSup ? 0.72 : 1))}g/m`, score: sGoldSplit, status: submetricStatus(sGoldSplit) },
  ];

  // 4. OBJECTIVES
  const objDmgVal = num(metrics.objDmgPerMin, metrics.dmgPerMin * 0.42);
  const sObjDmg = scoreHigherIsBetter(objDmgVal, bench.objDmgPerMin);
  const sObjTurret = scoreHigherIsBetter(turretDmgVal, bench.turretDmgPerMin);
  const sObjWin = scoreHigherIsBetter(metrics.winRate, 53.5);
  const sObjKp = scoreHigherIsBetter(metrics.kp, bench.kp);
  const objectivesSub = [
    { id: 'objdmg', label: 'Daño a Objetivos / m', valueText: `${Math.round(objDmgVal)}/m`, targetText: `${bench.objDmgPerMin}/m`, score: sObjDmg, status: submetricStatus(sObjDmg) },
    { id: 'objtur', label: 'Asedio Estructuras', valueText: `${Math.round(turretDmgVal)}/m`, targetText: `${bench.turretDmgPerMin}/m`, score: sObjTurret, status: submetricStatus(sObjTurret) },
    { id: 'objwr', label: 'Conversión Victoria', valueText: `${metrics.winRate}%`, targetText: `53.5%`, score: sObjWin, status: submetricStatus(sObjWin) },
    { id: 'objkp', label: 'Presencia Pelea Obj', valueText: `${Math.round(metrics.kp * 100)}%`, targetText: `${Math.round(bench.kp * 100)}%`, score: sObjKp, status: submetricStatus(sObjKp) },
  ];

  // 5. VISION
  const sVisMin = scoreHigherIsBetter(metrics.visionPerMin, bench.visionPerMin * (isSup ? 1.75 : 1));
  const sPink = scoreHigherIsBetter(metrics.controlWardsPerGame, bench.controlWardsPerGame * (isSup ? 1.9 : 1));
  const wPlacedVal = num(metrics.wardsPlacedPerGame, metrics.visionPerMin * 9.5);
  const wKilledVal = num(metrics.wardsKilledPerGame, metrics.visionPerMin * 3.1);
  const sWPlaced = scoreHigherIsBetter(wPlacedVal, isSup ? 24 : 9.5);
  const sWKilled = scoreHigherIsBetter(wKilledVal, bench.wardsKilledPerGame * (isSup ? 1.8 : 1));
  const visionSub = [
    { id: 'vismin', label: 'Puntuación Visión / m', valueText: `${metrics.visionPerMin.toFixed(2)}`, targetText: `${(bench.visionPerMin * (isSup ? 1.75 : 1)).toFixed(2)}`, score: sVisMin, status: submetricStatus(sVisMin) },
    { id: 'pinks', label: 'Control Wards / Partida', valueText: `${metrics.controlWardsPerGame.toFixed(1)}`, targetText: `${(bench.controlWardsPerGame * (isSup ? 1.9 : 1)).toFixed(1)}`, score: sPink, status: submetricStatus(sPink) },
    { id: 'wplaced', label: 'Wards Colocados', valueText: `${wPlacedVal.toFixed(1)}`, targetText: `${isSup ? '24.0' : '9.5'}`, score: sWPlaced, status: submetricStatus(sWPlaced) },
    { id: 'wkilled', label: 'Wards Limpiados', valueText: `${wKilledVal.toFixed(1)}`, targetText: `${(bench.wardsKilledPerGame * (isSup ? 1.8 : 1)).toFixed(1)}`, score: sWKilled, status: submetricStatus(sWKilled) },
  ];

  // 6. SURVIVABILITY
  const sDeaths = scoreLowerIsBetter(metrics.deathsPerGame, bench.deathsPerGame);
  const sKda = scoreHigherIsBetter(metrics.kda, bench.kda);
  const dmgMitVal = num(metrics.dmgMitPerMin, 480);
  const sMit = scoreHigherIsBetter(dmgMitVal, 560);
  const sGuard = scoreHigherIsBetter(num(metrics.wardGuardPerGame, 0.8) + (1 / Math.max(0.5, metrics.deathsPerGame)), 1.6);
  const survivabilitySub = [
    { id: 'deaths', label: 'Muertes / Partida', valueText: `${metrics.deathsPerGame.toFixed(1)}`, targetText: `<= ${bench.deathsPerGame.toFixed(1)}`, score: sDeaths, status: submetricStatus(sDeaths) },
    { id: 'kda', label: 'Ratio KDA', valueText: `${metrics.kda.toFixed(2)}`, targetText: `${bench.kda.toFixed(2)}`, score: sKda, status: submetricStatus(sKda) },
    { id: 'mit', label: 'Daño Mitigado / m', valueText: `${Math.round(dmgMitVal)}/m`, targetText: `560/m`, score: sMit, status: submetricStatus(sMit) },
    { id: 'surv_eff', label: 'Supervivencia Bajo Presión', valueText: `${Math.max(10, 100 - Math.round(metrics.deathsPerGame * 8))}%`, targetText: `65%`, score: sGuard, status: submetricStatus(sGuard) },
  ];

  // 7. ADAPTABILITY
  const champDiv = Math.max(1, num(metrics.champDiversity, 1));
  const wrConsistency = scoreHigherIsBetter(metrics.winRate, 52);
  const sPoolFlex = champion !== 'ALL'
    ? scoreHigherIsBetter(metrics.games, 12)
    : clamp(Math.round(45 + champDiv * 5.2), 20, 96);
  const sCarryFloor = scoreHigherIsBetter(metrics.avgCarryScore, 62);
  const sRoleFlex = role !== 'ALL'
    ? scoreHigherIsBetter(metrics.kda, bench.kda)
    : clamp(Math.round(40 + num(metrics.roleDiversity, 2) * 14), 25, 95);
  const adaptabilitySub = [
    { id: 'pool', label: champion !== 'ALL' ? 'Maestría en Muestra' : 'Amplitud Champion Pool', valueText: champion !== 'ALL' ? `${metrics.games} games` : `${champDiv} champs`, targetText: champion !== 'ALL' ? '12+ games' : '8+ champs', score: sPoolFlex, status: submetricStatus(sPoolFlex) },
    { id: 'consist', label: 'Consistencia Score', valueText: `${Math.round(metrics.avgCarryScore)}/100`, targetText: `62/100`, score: sCarryFloor, status: submetricStatus(sCarryFloor) },
    { id: 'flex', label: role !== 'ALL' ? `Rendimiento en ${role}` : 'Versatilidad Roles', valueText: role !== 'ALL' ? `${metrics.kda.toFixed(2)} KDA` : `${num(metrics.roleDiversity, 2)} roles`, targetText: role !== 'ALL' ? `${bench.kda.toFixed(2)} KDA` : '3+ roles', score: sRoleFlex, status: submetricStatus(sRoleFlex) },
    { id: 'wr_adapt', label: 'Adaptación Meta', valueText: `${metrics.winRate}% WR`, targetText: `52.0% WR`, score: wrConsistency, status: submetricStatus(wrConsistency) },
  ];

  // 8. TEAM IMPACT
  const sAssists = scoreHigherIsBetter(metrics.assistsPerGame, isSup ? 13.5 : 6.8);
  const sMvpRate = scoreHigherIsBetter(metrics.mvpRate * 100, 22);
  const ccVal = num(metrics.ccKillsPerGame, metrics.assistsPerGame * 0.52);
  const sCc = scoreHigherIsBetter(ccVal, bench.ccKillsPerGame);
  const sCarry = scoreHigherIsBetter(metrics.avgCarryScore, 66);
  const teamImpactSub = [
    { id: 'carry', label: 'Carry Score Medio', valueText: `${Math.round(metrics.avgCarryScore)}/100`, targetText: `66/100`, score: sCarry, status: submetricStatus(sCarry) },
    { id: 'mvprate', label: 'Tasa MVP / ACE', valueText: `${Math.round(metrics.mvpRate * 100)}%`, targetText: `22%`, score: sMvpRate, status: submetricStatus(sMvpRate) },
    { id: 'assists', label: 'Asistencias / Partida', valueText: `${metrics.assistsPerGame.toFixed(1)}`, targetText: `${isSup ? '13.5' : '6.8'}`, score: sAssists, status: submetricStatus(sAssists) },
    { id: 'cckill', label: 'Kills por CC / Setup', valueText: `${ccVal.toFixed(1)}`, targetText: `${bench.ccKillsPerGame.toFixed(1)}`, score: sCc, status: submetricStatus(sCc) },
  ];

  const avgSub = (subs) => Math.round(subs.reduce((s, x) => s + x.score, 0) / subs.length);

  const categories = [
    { id: 'teamImpact', label: 'TEAM IMPACT', shortLabel: 'Team Impact', color: '#ff2e4d', icon: '🤝', score: avgSub(teamImpactSub), submetrics: teamImpactSub },
    { id: 'vision', label: 'VISION', shortLabel: 'Vision', color: '#34d399', icon: '👁', score: avgSub(visionSub), submetrics: visionSub },
    { id: 'survivability', label: 'SURVIVABILITY', shortLabel: 'Survivability', color: '#a855f7', icon: '🛡', score: avgSub(survivabilitySub), submetrics: survivabilitySub },
    { id: 'objectives', label: 'OBJECTIVES', shortLabel: 'Objectives', color: '#fbbf24', icon: '🐉', score: avgSub(objectivesSub), submetrics: objectivesSub },
    { id: 'fighting', label: 'FIGHTING', shortLabel: 'Fighting', color: '#38bdf8', icon: '⚔', score: avgSub(fightingSub), submetrics: fightingSub },
    { id: 'laning', label: 'LANING PHASE', shortLabel: 'Laning Phase', color: '#fb923c', icon: '🏰', score: avgSub(laningSub), submetrics: laningSub },
    { id: 'sidelane', label: 'SIDELANE', shortLabel: 'Sidelane', color: '#f43f5e', icon: '🗡', score: avgSub(sidelaneSub), submetrics: sidelaneSub },
    { id: 'adaptability', label: 'ADAPTABILITY', shortLabel: 'Adaptability', color: '#22d3ee', icon: '🎭', score: avgSub(adaptabilitySub), submetrics: adaptabilitySub },
  ];

  const overallScore = Math.round((categories.reduce((acc, c) => acc + c.score, 0) / categories.length) * 10) / 10;
  const sortedAsc = [...categories].sort((a, b) => a.score - b.score);
  const sortedDesc = [...categories].sort((a, b) => b.score - a.score);
  const skillToImprove = sortedAsc[0];

  // Collect concrete strengths & weaknesses across submetrics
  const allSubs = categories.flatMap((c) => c.submetrics.map((s) => ({ ...s, category: c.label })));
  const strengths = allSubs
    .filter((s) => s.score >= 60)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((s) => ({
      title: `${s.category}: ${s.label}`,
      detail: `${s.valueText} (Objetivo ${bench.label}: ${s.targetText})`,
      score: s.score,
    }));

  if (!strengths.length) {
    strengths.push({
      title: `${sortedDesc[0].label} (${sortedDesc[0].score}/100)`,
      detail: `Tu categoría más sólida actualmente frente a ${bench.label}.`,
      score: sortedDesc[0].score,
    });
  }

  const weaknesses = allSubs
    .sort((a, b) => a.score - b.score)
    .slice(0, 4)
    .map((s) => ({
      title: `${s.category}: ${s.label}`,
      detail: `${s.valueText} vs ${s.targetText} en ${bench.label}`,
      score: s.score,
    }));

  const improvementPlan = [];
  for (const w of sortedAsc.slice(0, 3)) {
    const worstSub = [...w.submetrics].sort((a, b) => a.score - b.score)[0];
    if (w.id === 'vision') {
      improvementPlan.push(`Compra 1 Control Ward en cada back con +75g sobrantes (actual ${metrics.controlWardsPerGame.toFixed(1)} vs ${bench.controlWardsPerGame.toFixed(1)}) y usa Lente Oráculo antes de objetivos.`);
    } else if (w.id === 'laning') {
      improvementPlan.push(`Prioriza last-hit limpio hasta minuto 10 (${Math.round(cs10Val)} vs ${Math.round(bench.cs10 * roleCsFactor)} CS) y castiga cooldowns clave antes de tradear.`);
    } else if (w.id === 'survivability') {
      improvementPlan.push(`Reduce muertes evitables en side/midgame (${metrics.deathsPerGame.toFixed(1)}/p vs <=${bench.deathsPerGame.toFixed(1)}): no avances de río sin visión del jungla enemigo.`);
    } else if (w.id === 'sidelane') {
      improvementPlan.push(`Empuja oleadas hasta torre rival antes de rotar (CS ${metrics.csPerMin.toFixed(1)}/m vs ${(bench.csPerMin * roleCsFactor).toFixed(1)}/m) para generar presión sin perder farm.`);
    } else if (w.id === 'objectives') {
      improvementPlan.push(`Prepara prioridad de línea 45s antes de Dragón/Heraldo (${worstSub.label}: ${worstSub.valueText}) para golpear objetivos primero.`);
    } else if (w.id === 'fighting') {
      improvementPlan.push(`Busca ángulos de flanco o resets con tu equipo (KP ${Math.round(metrics.kp * 100)}% vs ${Math.round(bench.kp * 100)}%) en peleas de 3v3+ en lugar de duelos aislados.`);
    } else if (w.id === 'adaptability') {
      improvementPlan.push(`Consolida un pool de 2-3 campeones principales o adapta runas/build según amenaza AP/AD enemiga (Score medio ${Math.round(metrics.avgCarryScore)}/100).`);
    } else {
      improvementPlan.push(`Convierte tu ventaja en jugadas de mapa con tu equipo (${worstSub.label}: ${worstSub.valueText} vs ${worstSub.targetText}).`);
    }
  }

  return {
    hasData: true,
    champion,
    role,
    targetElo: targetEloKey,
    targetEloLabel: bench.label,
    roleCounts,
    sampleSource: metrics.sampleSource || (role !== 'ALL' ? 'recent_role_matches' : 'season_ranked'),
    games: metrics.games,
    wins: metrics.wins,
    losses: metrics.losses,
    winRate: metrics.winRate,
    avgCarryScore: Math.round(metrics.avgCarryScore),
    kda: Math.round(metrics.kda * 100) / 100,
    overallScore,
    categories,
    skillToImprove,
    strengths,
    weaknesses,
    improvementPlan,
  };
}
