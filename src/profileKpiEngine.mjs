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

const ROLE_PILLAR_WEIGHTS = {
  MID: {
    primary: 'combat',
    weights: { combat: 0.34, roamLane: 0.21, economy: 0.20, structures: 0.10, objectives: 0.08, visionUtility: 0.07 },
  },
  ADC: {
    primary: 'combat',
    weights: { combat: 0.35, economy: 0.24, structures: 0.16, roamLane: 0.11, objectives: 0.08, visionUtility: 0.06 },
  },
  TOP: {
    primary: 'combat',
    weights: { combat: 0.28, economy: 0.22, structures: 0.20, roamLane: 0.14, objectives: 0.08, visionUtility: 0.08 },
  },
  JGL: {
    primary: 'objectives',
    weights: { objectives: 0.28, combat: 0.26, roamLane: 0.22, economy: 0.11, visionUtility: 0.08, structures: 0.05 },
  },
  SUP: {
    primary: 'visionUtility',
    weights: { visionUtility: 0.32, roamLane: 0.25, combat: 0.24, objectives: 0.09, structures: 0.05, economy: 0.05 },
  },
  FLEX: {
    primary: 'combat',
    weights: { combat: 0.33, economy: 0.20, roamLane: 0.18, structures: 0.12, objectives: 0.09, visionUtility: 0.08 },
  },
  ARAM_MODE: {
    primary: 'combat',
    weights: { combat: 0.50, economy: 0.18, structures: 0.16, roamLane: 0.10, objectives: 0.00, visionUtility: 0.06 },
  },
};

const PILLAR_LABELS_ES = {
  combat: 'Combate',
  economy: 'Economía',
  structures: 'Estructuras',
  objectives: 'Objetivos',
  roamLane: 'Roam/Línea',
  visionUtility: 'Visión/CC',
};

/**
 * Calibrated holistic 0-100+ AI-Score across 6 measurable pillars:
 * 1) Combate e Impacto, 2) Economía y CS, 3) Estructuras/Torres,
 * 4) Objetivos Épicos, 5) Roamings y Línea, 6) Visión/CC/Supervivencia.
 * Each role prioritizes a primary pillar while counting every measurable contribution.
 */
export function computeCarryScore0To100(stats = {}, context = {}) {
  const durationMin = Math.max(1, num(context.durationMin ?? stats.durationMin, 25));
  const kills = num(stats.kills);
  const deaths = num(stats.deaths);
  const assists = num(stats.assists);
  const kda = (kills + assists) / Math.max(1, deaths);
  const cs = num(stats.cs);
  const csPerMin = num(stats.csPerMin ?? (cs / durationMin));
  const damage = num(stats.damage);
  const dmgPerMin = num(stats.damagePerMin ?? (damage / durationMin));
  const gold = num(stats.gold);
  const goldPerMin = num(stats.goldPerMin ?? (gold / durationMin));
  const visionScore = num(stats.visionScore);
  const visionPerMin = num(stats.visionPerMin ?? (visionScore / durationMin));
  const kp = num(stats.killParticipation ?? stats.kp, 0);

  const turretDmg = num(stats.turretDamage);
  const turretKills = num(stats.turretKills);
  const inhibitorKills = num(stats.inhibitorKills);
  const objDmg = num(stats.objectiveDamage);
  const teamDragons = num(context.teamDragons ?? stats.teamDragons);
  const teamBarons = num(context.teamBarons ?? stats.teamBarons);
  const teamHeralds = num(context.teamHeralds ?? stats.teamHeralds);
  const teamGrubs = num(context.teamGrubs ?? stats.teamGrubs);

  const wardsPlaced = num(stats.wardsPlaced);
  const wardsKilled = num(stats.wardsKilled);
  const controlWards = num(stats.controlWards);
  const timeCCing = num(stats.timeCCingOthers);
  const totalHeal = num(stats.totalHeal);
  const selfMitigated = num(stats.damageSelfMitigated);

  const laneScore = num(stats.laneScore);
  const multiKill = num(stats.largestMultiKill);
  const killingSpree = num(stats.largestKillingSpree);
  const earlyTempoScore = num(stats.earlyTempoScore);
  const win = Boolean(context.win ?? stats.win);
  const role = normalizeRoleCode(context.role ?? stats.role);
  const queueKey = String(context.queueKey || stats.queueKey || 'solo');
  const opScore = num(stats.opScore, 0);
  const isSupport = role === 'SUP';
  const isFunMode = queueKey === 'aram' || queueKey === 'mayhem' || queueKey === 'arena';

  // Relative match context (team totals & direct opponent)
  const teamDamage = num(context.teamDamage ?? stats.teamDamage);
  const teamGold = num(context.teamGold ?? stats.teamGold);
  const teamTurretDmg = num(context.teamTurretDmg ?? stats.teamTurretDmg);
  const teamObjDmg = num(context.teamObjDmg ?? stats.teamObjDmg);
  const teamKills = num(context.teamKills ?? stats.teamKills);

  const oppGold = context.oppGold ?? stats.oppGold;
  const oppCs = context.oppCs ?? stats.oppCs;
  const oppDamage = context.oppDamage ?? stats.oppDamage;
  const oppLaneScore = context.oppLaneScore ?? stats.oppLaneScore;

  // AFK / disconnected detector (score 0-8)
  const lowAction = kills === 0 && assists <= 1 && dmgPerMin < 75 && turretDmg < 400 && (isSupport || csPerMin < 1.0);
  if (lowAction || (dmgPerMin < 30 && csPerMin < 0.5 && kills + assists === 0 && turretDmg < 250)) {
    const tiny = clamp(Math.round(dmgPerMin / 15 + assists * 2), 0, 8);
    return {
      carryScore: tiny,
      ringTone: scoreToTone(tiny, false),
      scoreBreakdown: {
        combat: tiny,
        economy: tiny,
        structures: 0,
        objectives: 0,
        roamLane: tiny,
        visionUtility: 0,
        primaryPillar: isFunMode ? 'combat' : (ROLE_PILLAR_WEIGHTS[role]?.primary || 'combat'),
      },
    };
  }

  // 1) COMBAT & FIGHT IMPACT PILLAR (0..108)
  const kdaScore = clamp((kda / 5.2) * 74 + clamp((kills - deaths) * 1.85, -18, 22) - Math.max(0, deaths - 7) * 4.2, 0, 108);
  const kpScore = kp > 0 ? clamp((kp / 0.68) * 90, 0, 106) : clamp(((kills + assists) / 20) * 82, 12, 90);
  const dmgTarget = isFunMode ? 1450 : (isSupport ? 410 : (role === 'JGL' ? 690 : (role === 'TOP' ? 790 : 880)));
  const dmgPerMinScore = clamp((dmgPerMin / dmgTarget) * 88, 0, 108);

  let dmgShareBoost = 0;
  if (teamDamage > 0 && damage > 0) {
    const dmgShare = damage / teamDamage;
    const expectedShare = isFunMode ? 0.21 : (isSupport ? 0.12 : (role === 'JGL' ? 0.19 : 0.25));
    dmgShareBoost = clamp(((dmgShare - expectedShare) / 0.12) * 11, -8, 16);
  }
  let oppDmgEdge = 0;
  if (oppDamage != null && oppDamage > 0) {
    oppDmgEdge = clamp(((damage - oppDamage) / Math.max(4500, oppDamage)) * 12, -8, 12);
  }
  const multiBoost = (multiKill >= 2 ? (multiKill - 1) * 3.0 : 0) + clamp(Math.max(0, killingSpree - 2) * 1.3, 0, 7);
  const combatPillar = clamp(
    kdaScore * 0.36 + kpScore * 0.24 + dmgPerMinScore * 0.40 + dmgShareBoost + oppDmgEdge + multiBoost,
    0,
    108
  );

  // 2) ECONOMY & FARMING PILLAR (0..108)
  const csTarget = isFunMode ? 3.0 : (isSupport ? 2.2 : (role === 'JGL' ? 7.0 : 9.0));
  const csBase = clamp((csPerMin / csTarget) * 86, 0, 104);
  const goldTarget = isFunMode ? 690 : (isSupport ? 360 : 515);
  const goldBase = clamp((goldPerMin / goldTarget) * 86, 0, 104);

  let goldShareEdge = 0;
  if (teamGold > 0 && gold > 0) {
    const goldShare = gold / teamGold;
    const expectedGoldShare = isFunMode ? 0.20 : (isSupport ? 0.145 : 0.22);
    goldShareEdge = clamp(((goldShare - expectedGoldShare) / 0.055) * 6.5, -7, 11);
  }
  let oppEconEdge = 0;
  if (oppGold != null && oppGold > 0) {
    const goldDiff = gold - oppGold;
    const csDiffPerMin = oppCs != null ? (cs - oppCs) / durationMin : 0;
    oppEconEdge = clamp((goldDiff / 3600) * 11 + (isSupport ? 0 : (csDiffPerMin / 2.5) * 7), -12, 14);
  }
  const economyPillar = clamp(
    (isSupport ? goldBase * 0.72 + csBase * 0.28 : csBase * 0.48 + goldBase * 0.52) + goldShareEdge + oppEconEdge,
    0,
    105
  );

  // 3) STRUCTURES & SIEGE PILLAR (0..105)
  const turretDmgTarget = isFunMode ? 5500 : (role === 'TOP' || role === 'ADC' ? 9800 : (isSupport ? 3000 : 8000));
  const turretDmgScore = clamp((turretDmg / turretDmgTarget) * 68, 0, 88);
  const turretKillPts = clamp(turretKills * 6.5 + inhibitorKills * 6, 0, 22);
  let turretShareBoost = 0;
  if (teamTurretDmg > 1500) {
    const tShare = turretDmg / teamTurretDmg;
    const expT = isSupport ? 0.10 : (role === 'ADC' || role === 'TOP' ? 0.27 : 0.20);
    turretShareBoost = clamp(((tShare - expT) / 0.16) * 11, -5, 14);
  }
  const structuresPillar = clamp(turretDmgScore + turretKillPts + turretShareBoost, 0, 105);

  // 4) EPIC / NEUTRAL OBJECTIVES PILLAR (0..105)
  let objectivesPillar = 0;
  if (!isFunMode) {
    const objTarget = role === 'JGL' ? 28000 : (isSupport ? 6500 : 14500);
    const objDmgScore = clamp((objDmg / objTarget) * 66, 0, 88);
    // Personal participation gate so AFK teammates don't free-ride dragon/baron tallies
    const epicRaw = teamBarons * 8 + teamDragons * 4.2 + teamHeralds * 4.5 + teamGrubs * 2.2;
    const objActivityRatio = clamp((objDmg / Math.max(4000, objTarget * 0.55)) * 0.55 + kp * 0.55, 0.2, 1.1);
    const epicCtrlPts = clamp(epicRaw * objActivityRatio, 0, 24);
    let objShareBoost = 0;
    if (teamObjDmg > 3000) {
      const oShare = objDmg / teamObjDmg;
      const expO = role === 'JGL' ? 0.36 : (isSupport ? 0.08 : 0.18);
      objShareBoost = clamp(((oShare - expO) / 0.15) * 9, -5, 13);
    }
    objectivesPillar = clamp(objDmgScore + epicCtrlPts + objShareBoost, 0, 105);
  }

  // 5) ROAMING, MAP TEMPO & LANING PILLAR ("Romeos", pressure & phase control) (0..108)
  const assistPerMin = assists / durationMin;
  const kpSignal = kp > 0 ? clamp((kp / 0.65) * 86, 0, 104) : clamp((assistPerMin / 0.45) * 75, 15, 92);
  // Roam presence: high KP + assists + cross-lane skirmish/objective contribution
  const roamAssistTarget = role === 'SUP' ? 0.52 : (role === 'JGL' ? 0.38 : (role === 'MID' ? 0.32 : 0.26));
  const roamPresenceScore = clamp(
    kpSignal * 0.58
    + clamp((assistPerMin / roamAssistTarget) * 38, 0, 44)
    + (turretDmg > 1500 && objDmg > 2500 ? 6 : 0),
    0,
    106
  );

  let laneControlScore = 52;
  if (laneScore > 0) {
    laneControlScore = clamp(50 + (laneScore - 50) * 1.45, 10, 106);
    if (oppLaneScore != null && oppLaneScore > 0) {
      laneControlScore = clamp(laneControlScore + (laneScore - oppLaneScore) * 0.35, 8, 108);
    }
  } else {
    // Fallback when OP.GG lane_score isn't populated (e.g. LCU match)
    const oppGoldFactor = oppGold != null && oppGold > 0 ? clamp(((gold - oppGold) / 2800) * 20, -18, 22) : 0;
    const deathDiscipline = clamp((3 - Math.min(6, deaths)) * 4.5, -14, 14);
    laneControlScore = clamp(csBase * 0.42 + kdaScore * 0.38 + oppGoldFactor + deathDiscipline, 10, 105);
  }
  const earlyTempoBoost = earlyTempoScore > 0 ? clamp((earlyTempoScore - 5.2) * 4.5, -8, 14) : 0;

  let roamLanePillar;
  if (role === 'JGL' || role === 'SUP') {
    roamLanePillar = clamp(roamPresenceScore * 0.68 + laneControlScore * 0.32 + earlyTempoBoost, 0, 108);
  } else if (role === 'MID') {
    roamLanePillar = clamp(roamPresenceScore * 0.54 + laneControlScore * 0.46 + earlyTempoBoost, 0, 108);
  } else {
    roamLanePillar = clamp(laneControlScore * 0.58 + roamPresenceScore * 0.42 + earlyTempoBoost, 0, 108);
  }

  // 6) VISION, CC & FRONTLINE UTILITY PILLAR (0..108)
  const visTarget = isFunMode ? 0.1 : (isSupport ? 2.15 : (role === 'JGL' ? 1.05 : 0.85));
  const visionBase = isFunMode
    ? 55
    : clamp((visionPerMin / visTarget) * 62 + controlWards * 3.8 + wardsKilled * 2.2 + wardsPlaced * 0.55, 0, 102);

  const ccPerMin = timeCCing / durationMin;
  const ccTarget = isSupport ? 1.6 : (role === 'TOP' || role === 'JGL' ? 1.15 : 0.75);
  const ccScore = timeCCing > 0 ? clamp((ccPerMin / ccTarget) * 42, 0, 52) : 14;

  const survTarget = role === 'TOP' || role === 'JGL' ? 950 : (isSupport ? 550 : 420);
  const survPerMin = (selfMitigated + totalHeal * 0.85) / durationMin;
  const survScore = survPerMin > 0 ? clamp((survPerMin / survTarget) * 32, 0, 42) : 10;

  const visionUtilityPillar = isFunMode
    ? clamp(ccScore * 0.7 + survScore * 0.7 + 22, 10, 104)
    : clamp(visionBase * 0.54 + ccScore * 0.55 + survScore * 0.35, 0, 108);

  // WEIGHTED ROLE AGGREGATION (One primary pillar leads, all 6 count)
  const roleCfg = isFunMode ? ROLE_PILLAR_WEIGHTS.ARAM_MODE : (ROLE_PILLAR_WEIGHTS[role] || ROLE_PILLAR_WEIGHTS.FLEX);
  const w = roleCfg.weights;
  let perf =
    combatPillar * w.combat +
    economyPillar * w.economy +
    structuresPillar * w.structures +
    objectivesPillar * w.objectives +
    roamLanePillar * w.roamLane +
    visionUtilityPillar * w.visionUtility;

  // Light sanity anchor with OP.GG op_score (20%), keeping 80% driven by our 6 real telemetry pillars
  if (opScore > 0) {
    const opScaled = clamp(opScore * 10.3 - 2.5, 0, 112);
    perf = perf * 0.80 + opScaled * 0.20;
  }

  // Win / ACE resilience adjustment
  if (win) perf += 3.0;
  else if (perf >= 72) perf += 2.0;

  // Legendary 100+ 1v9 Carry boost ONLY when dominating combat + macro/structures together
  const macroHigh = Math.max(economyPillar, structuresPillar, objectivesPillar, roamLanePillar, visionUtilityPillar);
  if ((perf >= 94 && combatPillar >= 94 && macroHigh >= 88) || (kills >= 12 && kda >= 5.0 && kp >= 0.48 && combatPillar >= 96 && dmgPerMin >= 820)) {
    const legendExtra = clamp(
      Math.round((perf - 90) * 0.55 + Math.max(0, macroHigh - 88) * 0.2 + (kills >= 15 ? 2 : 0)),
      0,
      12
    );
    perf = Math.max(perf, 100 + legendExtra);
  } else if (kills >= 11 && kda >= 4.4 && kp >= 0.46) {
    perf = Math.max(perf, 87);
  }

  // Int/feed safeguard unless genuinely pushed multiple towers
  if (deaths >= 10 && kda < 1.2 && structuresPillar < 75 && objectivesPillar < 75) {
    perf = Math.min(perf, 36);
  }

  const carryScore = clamp(Math.round(perf), 0, 115);
  return {
    carryScore,
    ringTone: scoreToTone(carryScore, false),
    scoreBreakdown: {
      combat: Math.round(clamp(combatPillar, 0, 105)),
      economy: Math.round(clamp(economyPillar, 0, 105)),
      structures: Math.round(clamp(structuresPillar, 0, 105)),
      objectives: Math.round(clamp(objectivesPillar, 0, 105)),
      roamLane: Math.round(clamp(roamLanePillar, 0, 105)),
      visionUtility: Math.round(clamp(visionUtilityPillar, 0, 105)),
      primaryPillar: roleCfg.primary,
      primaryLabel: PILLAR_LABELS_ES[roleCfg.primary] || 'Combate',
    },
  };
}

const TEAM_FATE_TIERS = {
  sun: {
    key: 'sun',
    icon: 'sun',
    weatherLabel: 'Sol brillante',
    fateTag: 'Fate Radiante',
    teamLabel: 'Equipo muy bueno',
    label: 'Equipo muy bueno',
    tone: 'sun',
    color: '#fbbf24',
  },
  partly_sunny: {
    key: 'partly_sunny',
    icon: 'partly_sunny',
    weatherLabel: 'Nublado con sol',
    fateTag: 'Fate Sólido',
    teamLabel: 'Equipo bueno',
    label: 'Equipo bueno',
    tone: 'good',
    color: '#34d399',
  },
  cloudy: {
    key: 'cloudy',
    icon: 'cloudy',
    weatherLabel: 'Nublado',
    fateTag: 'Fate Equilibrado',
    teamLabel: 'Equipo equilibrado',
    label: 'Equipo equilibrado',
    tone: 'mid',
    color: '#cbd5e1',
  },
  rain: {
    key: 'rain',
    icon: 'rain',
    weatherLabel: 'Lluvia',
    fateTag: 'Fate Malo',
    teamLabel: 'Equipo malo',
    label: 'Equipo malo',
    tone: 'bad',
    color: '#fb7185',
  },
  storm: {
    key: 'storm',
    icon: 'storm',
    weatherLabel: 'Tormenta',
    fateTag: 'Fate Tormenta',
    teamLabel: 'Equipo muy malo',
    label: 'Equipo muy malo',
    tone: 'storm',
    color: '#ef4444',
  },
};

const FATE_RAW_MEAN = 63.5;

function fateKeyFromScore(score, cutoffs = {}) {
  const { sun = 63, good = 54, rain = 46, storm = 37 } = cutoffs;
  if (score >= sun) return 'sun';
  if (score >= good) return 'partly_sunny';
  if (score >= rain) return 'cloudy';
  if (score >= storm) return 'rain';
  return 'storm';
}

function buildTeamFatePayload(key, { fateScore = 50, teammateAvgScore = 50, enemyAvgScore = null } = {}) {
  const tier = TEAM_FATE_TIERS[key] || TEAM_FATE_TIERS.cloudy;
  return {
    ...tier,
    fateScore: Math.round(clamp(fateScore, 0, 100)),
    teammateAvgScore: Math.round(Number(teammateAvgScore || 50)),
    enemyAvgScore: enemyAvgScore != null && Number.isFinite(Number(enemyAvgScore)) ? Math.round(Number(enemyAvgScore)) : null,
    calibrationVer: 2,
  };
}

/**
 * Calibrated Team Fate classifier centered at 50 (= balanced teammate vs enemy performance).
 * Uses teammate vs enemy Carry Score delta when both sides are present and anchors raw scores
 * against empirical global mean (~63.5) instead of an uncalibrated 50 baseline.
 */
export function classifyTeamFate({ teammateAvgScore = 0, enemyAvgScore = null, teamKillRatio = 0.5, win = false } = {}) {
  const mate = Number(teammateAvgScore || 0);
  const hasMate = Number.isFinite(mate) && mate > 0;
  const enemy = Number(enemyAvgScore);
  const hasEnemy = enemyAvgScore != null && Number.isFinite(enemy) && enemy > 0;
  const kr = Number(teamKillRatio);

  let fateScore = 50;
  if (hasMate && hasEnemy) {
    const diff = mate - enemy;
    const baselineEdge = mate - FATE_RAW_MEAN;
    fateScore = Math.round(clamp(50 + diff * 0.32 + baselineEdge * 0.32, 0, 100));
  } else if (hasMate) {
    const killNudge = kr > 0 ? (kr - 0.5) * 14 : 0;
    fateScore = Math.round(clamp(50 + (mate - FATE_RAW_MEAN) * 0.65 + killNudge * 0.35, 0, 100));
  } else {
    fateScore = kr > 0 ? Math.round(clamp(50 + (kr - 0.5) * 44, 15, 85)) : (win ? 57 : 43);
  }

  return buildTeamFatePayload(fateKeyFromScore(fateScore), {
    fateScore,
    teammateAvgScore: hasMate ? mate : (win ? 66 : 52),
    enemyAvgScore: hasEnemy ? enemy : null,
  });
}

export function classifyTeamQuality(opts = {}) {
  return classifyTeamFate(opts);
}

/** Recomputes calibrated Fate directly from match participants (allies vs enemies) when available. */
export function computeMatchTeamFate(m) {
  if (!m) return classifyTeamFate();
  const parts = Array.isArray(m.participants) ? m.participants : [];
  const me = parts.find(p => p?.isTarget);
  if (me && parts.length >= 2) {
    const myKey = me.teamKey ?? me.teamId;
    const sameTeam = p => (me.teamKey != null ? p.teamKey === myKey : p.teamId === myKey);
    const mates = parts.filter(p => p && p !== me && !p.isTarget && sameTeam(p));
    const enemies = parts.filter(p => p && !sameTeam(p));
    const teammateAvgScore = mates.length
      ? mates.reduce((s, t) => s + num(t.carryScore, 50), 0) / mates.length
      : 0;
    const enemyAvgScore = enemies.length
      ? enemies.reduce((s, e) => s + num(e.carryScore, 50), 0) / enemies.length
      : null;

    let myK = num(m.objectives?.myKills, 0);
    let enK = num(m.objectives?.enemyKills, 0);
    if (myK + enK <= 0) {
      myK = parts.filter(sameTeam).reduce((s, p) => s + num(p.kills, 0), 0);
      enK = enemies.reduce((s, p) => s + num(p.kills, 0), 0);
    }
    const teamKillRatio = (myK + enK) > 0 ? myK / (myK + enK) : 0.5;
    return classifyTeamFate({
      teammateAvgScore,
      enemyAvgScore,
      teamKillRatio,
      win: Boolean(m.win ?? m.isWin),
    });
  }

  const existing = m.teamFate || m.teamQuality;
  if (existing?.calibrationVer === 2) return existing;
  return classifyTeamFate({
    teammateAvgScore: num(existing?.teammateAvgScore, 0),
    enemyAvgScore: existing?.enemyAvgScore ?? null,
    win: Boolean(m.win ?? m.isWin),
  });
}

export function computeTeamFateSummary(matches = []) {
  const valid = (matches || []).filter(m => !isExcludedCustomOrPracticeMatch(m));
  const counts = { sun: 0, partly_sunny: 0, cloudy: 0, rain: 0, storm: 0 };
  if (!valid.length) {
    const base = buildTeamFatePayload('cloudy', { fateScore: 50, teammateAvgScore: 50, enemyAvgScore: null });
    return {
      calibrationVer: 2,
      games: 0,
      myAvgScore: 0,
      teammateAvgScore: 50,
      enemyAvgScore: null,
      deltaVsEnemy: null,
      deltaVsTeam: 0,
      unluckyAceLosses: 0,
      counts,
      overallFate: base,
      summaryText: 'Sin suficientes partidas para evaluar la suerte de tus equipos.',
    };
  }

  let mySum = 0;
  let mateSum = 0;
  let enemySum = 0;
  let enemyGames = 0;
  let fateSum = 0;
  let wFateSum = 0;
  let wTot = 0;
  let unluckyAceLosses = 0;

  valid.forEach((m, idx) => {
    const myS = num(m.carryScore, 50);
    const fate = computeMatchTeamFate(m);
    if (m.teamFate?.calibrationVer !== 2) {
      m.teamFate = fate;
      m.teamQuality = fate;
    }
    const mateS = num(fate.teammateAvgScore, m.win ? 66 : 52);
    const fateScore = num(fate.fateScore, 50);
    const k = counts[fate.key] !== undefined ? fate.key : 'cloudy';
    counts[k] += 1;
    mySum += myS;
    mateSum += mateS;
    if (fate.enemyAvgScore != null) {
      enemySum += fate.enemyAvgScore;
      enemyGames += 1;
    }
    const recencyW = idx < 10 ? 1.45 : idx < 25 ? 1.15 : 0.85;
    fateSum += fateScore;
    wFateSum += fateScore * recencyW;
    wTot += recencyW;

    if (!(m.win ?? m.isWin) && (m.rankBadge === 'ACE' || myS >= 68) && fateScore < 46) {
      unluckyAceLosses += 1;
    }
  });

  const games = valid.length;
  const myAvgScore = Math.round(mySum / games);
  const teammateAvgScore = Math.round(mateSum / games);
  const enemyAvgScore = enemyGames > 0 ? Math.round(enemySum / enemyGames) : null;
  const deltaVsEnemy = enemyAvgScore != null ? teammateAvgScore - enemyAvgScore : null;
  const deltaVsTeam = myAvgScore - teammateAvgScore;

  const avgFateScore = fateSum / games;
  const effFateScore = games <= 5 ? avgFateScore : (avgFateScore * 0.65 + (wFateSum / Math.max(1, wTot)) * 0.35);
  const spreadScale = games <= 1 ? 1.0 : clamp(1.75 / Math.sqrt(games), 0.32, 1.0);
  let overallKey = fateKeyFromScore(effFateScore, {
    sun: 50 + 13 * spreadScale,
    good: 50 + 4 * spreadScale,
    rain: 50 - 4 * spreadScale,
    storm: 50 - 13 * spreadScale,
  });

  // Align extreme modal tails (e.g. >= 42% Fate Radiante/Tormenta with aligned net edge)
  if (counts.sun / games >= 0.42 && counts.sun > (counts.rain + counts.storm) && effFateScore >= 54.5) {
    overallKey = 'sun';
  } else if (counts.storm / games >= 0.42 && counts.storm > (counts.sun + counts.partly_sunny) && effFateScore <= 45.5) {
    overallKey = 'storm';
  }

  const overallFate = buildTeamFatePayload(overallKey, {
    fateScore: effFateScore,
    teammateAvgScore,
    enemyAvgScore,
  });

  const enemyCompareTxt = enemyAvgScore != null
    ? `Aliados ${teammateAvgScore} vs Rivales ${enemyAvgScore} (${deltaVsEnemy >= 0 ? `+${deltaVsEnemy}` : deltaVsEnemy})`
    : `Aliados ${teammateAvgScore} de media`;

  let summaryText = '';
  if (overallFate.key === 'storm' || overallFate.key === 'rain') {
    summaryText = deltaVsTeam >= 6
      ? `Mala racha de equipos (${overallFate.weatherLabel}): ${enemyCompareTxt} · rindes +${deltaVsTeam} pts sobre tus aliados.`
      : `Equipos por debajo del rival (${overallFate.weatherLabel}): ${enemyCompareTxt}.`;
  } else if (overallFate.key === 'cloudy') {
    summaryText = deltaVsTeam >= 6
      ? `Emparejamientos parejos (${overallFate.weatherLabel}): ${enemyCompareTxt} · +${deltaVsTeam} pts sobre tu equipo.`
      : `Emparejamientos equilibrados (${overallFate.weatherLabel}): ${enemyCompareTxt} en ${games} partidas.`;
  } else {
    summaryText = `Buena suerte de equipos (${overallFate.weatherLabel}): ${enemyCompareTxt} en ${games} partidas.`;
  }

  return {
    calibrationVer: 2,
    games,
    myAvgScore,
    teammateAvgScore,
    enemyAvgScore,
    deltaVsEnemy,
    deltaVsTeam,
    unluckyAceLosses,
    counts,
    overallFate,
    summaryText,
  };
}

function computeMatchSliceAverages(slice = []) {
  const n = slice.length;
  if (!n) return null;
  let aiSum = 0;
  let csSum = 0;
  let deathsSum = 0;
  let kdaSum = 0;
  let dmgSum = 0;
  let visSum = 0;
  let wins = 0;
  for (const m of slice) {
    aiSum += num(m.carryScore, 50);
    csSum += num(m.csPerMin, 0);
    const k = num(m.kills, 0);
    const d = num(m.deaths, 0);
    const a = num(m.assists, 0);
    deathsSum += d;
    kdaSum += (k + a) / Math.max(1, d);
    dmgSum += num(m.damagePerMin, num(m.dmgPerMin, 0));
    const mins = Math.max(1, num(m.durationSec, num(m.durationSeconds, 1800)) / 60);
    visSum += num(m.visionPerMin, num(m.visionScore, 0) / mins);
    if (m.win) wins++;
  }
  return {
    count: n,
    aiScore: Number((aiSum / n).toFixed(1)),
    csPerMin: Number((csSum / n).toFixed(2)),
    deaths: Number((deathsSum / n).toFixed(1)),
    kdaRatio: Number((kdaSum / n).toFixed(2)),
    damagePerMin: Math.round(dmgSum / n),
    visionPerMin: Number((visSum / n).toFixed(2)),
    winRate: Number(((wins / n) * 100).toFixed(1)),
  };
}

function createSeededRng(seed) {
  let a = (Number(seed) || 123456789) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function simulateRankedTrajectories({
  startLp,
  pWin,
  gainPerWin,
  lossPerLoss,
  nextUpTotalLp,
  nextDownTotalLp,
  effectiveAiScore = 55,
  canSkipDivision = false,
  horizonGames = 20,
  runs = 2400
}) {
  const rng = createSeededRng(Math.round(startLp * 31 + pWin * 10000 + gainPerWin * 17 + lossPerLoss * 13));
  const upGames = [];
  const downGames = [];
  const lpAtHorizon = [];
  let upFirstCount = 0;
  let downFirstCount = 0;
  let multiDivCount = 0;

  const twoDivUpTarget = Math.floor(startLp / 100) * 100 + 200;

  for (let r = 0; r < runs; r++) {
    let lp = startLp;
    let streak = 0;
    let firstOutcome = null;
    let recorded20 = false;
    let skippedOnce = false;

    for (let g = 1; g <= 50; g++) {
      if (rng() < pWin) {
        streak++;
        const streakBonus = (canSkipDivision && streak >= 3) ? 3 : (streak >= 3 && effectiveAiScore >= 60 ? 1 : 0);
        const prevDiv = Math.floor(lp / 100);
        lp += gainPerWin + streakBonus;
        const newDiv = Math.floor(lp / 100);
        // Real division-skip emulation only when MMR/AI carry is clearly smurf-grade & streaking
        if (canSkipDivision && !skippedOnce && newDiv > prevDiv && streak >= 4 && lp < 2800 && rng() < 0.35) {
          lp += 100;
          skippedOnce = true;
        }
      } else {
        streak = 0;
        lp = Math.max(0, lp - lossPerLoss);
      }

      if (!firstOutcome) {
        if (lp >= nextUpTotalLp) {
          firstOutcome = 'UP';
          upFirstCount++;
          upGames.push(g);
        } else if (lp <= nextDownTotalLp) {
          firstOutcome = 'DOWN';
          downFirstCount++;
          downGames.push(g);
        }
      }

      if (!recorded20 && g === horizonGames) {
        lpAtHorizon.push(lp);
        if (lp >= twoDivUpTarget) multiDivCount++;
        recorded20 = true;
      }

      if (firstOutcome && recorded20) break;
    }
  }

  const quantile = (sortedArr, q) => {
    if (!sortedArr.length) return startLp;
    const idx = clamp(Math.floor((sortedArr.length - 1) * q), 0, sortedArr.length - 1);
    return sortedArr[idx];
  };

  upGames.sort((a, b) => a - b);
  downGames.sort((a, b) => a - b);
  lpAtHorizon.sort((a, b) => a - b);

  return {
    climbBeforeDropPct: Math.round((upFirstCount / runs) * 100),
    dropBeforeClimbPct: Math.round((downFirstCount / runs) * 100),
    medianGamesToNextUp: upGames.length ? quantile(upGames, 0.45) : null,
    medianGamesToNextDown: downGames.length ? quantile(downGames, 0.5) : null,
    medianLpAtHorizon: Math.round(quantile(lpAtHorizon, 0.52)),
    p75LpAtHorizon: Math.round(quantile(lpAtHorizon, 0.76)),
    p25LpAtHorizon: Math.round(quantile(lpAtHorizon, 0.25)),
    multiDivClimbPct: Math.round((multiDivCount / runs) * 100)
  };
}
function estimateObservedLpRates(lpSeries = []) {
  if (!Array.isArray(lpSeries) || lpSeries.length < 2) return { observedGain: null, observedLoss: null };
  const sorted = [...lpSeries]
    .filter(p => Number.isFinite(Number(p?.totalLp)) && Number(p?.ts || 0) > 0)
    .sort((a, b) => a.ts - b.ts);
  const gains = [];
  const losses = [];
  for (let i = 1; i < sorted.length; i++) {
    const diff = Math.round(sorted[i].totalLp - sorted[i - 1].totalLp);
    if (diff >= 15 && diff <= 27) gains.push(diff);
    else if (diff <= -15 && diff >= -27) losses.push(Math.abs(diff));
  }
  const avg = arr => arr.length ? Math.round(arr.slice(-5).reduce((a, b) => a + b, 0) / Math.min(5, arr.length)) : null;
  return { observedGain: avg(gains), observedLoss: avg(losses) };
}

export function computeAiRankPrediction({ soloQueue, soloPeak, estimatedMmr, currentTotalLp, recentMatches = [], teamFateSummary = null, lpHistory = [], tierCutoffs = null } = {}) {
  if (!soloQueue || currentTotalLp == null) return null;

  const sortedRecent = [...(recentMatches || [])]
    .filter(m => !isExcludedCustomOrPracticeMatch(m))
    .sort((a, b) => (Date.parse(b?.createdAt || '') || 0) - (Date.parse(a?.createdAt || '') || 0));

  const soloMatches = sortedRecent.filter(m => m.queueKey === 'solo');
  const srSample = soloMatches.length >= 3
    ? soloMatches
    : sortedRecent.filter(m => m.queueKey !== 'aram' && m.queueKey !== 'mayhem' && m.queueKey !== 'arena');
  const usedPureSolo = soloMatches.length >= 3;

  const sampleCount = Math.max(1, srSample.length);
  const recentWindow = srSample.slice(0, 20);
  const recentWins = recentWindow.filter(m => m.win).length;
  const seasonWins = num(soloQueue.wins, 0);
  const seasonLosses = num(soloQueue.losses, 0);
  const seasonGames = seasonWins + seasonLosses;
  const seasonWr = seasonGames > 0
    ? Number(((seasonWins / seasonGames) * 100).toFixed(1))
    : num(soloQueue.winRate, 50);
  const recentSoloWr = recentWindow.length
    ? Number(((recentWins / recentWindow.length) * 100).toFixed(1))
    : seasonWr;

  // Unweighted + recency-weighted AI-Score (exponential decay so newest matches move prediction immediately)
  let weightSum = 0;
  let weightedAiSum = 0;
  let weightedWinSum = 0;
  srSample.forEach((m, idx) => {
    const w = Math.exp(-idx / 8);
    weightSum += w;
    weightedAiSum += num(m.carryScore, 50) * w;
    weightedWinSum += (m.win ? 1 : 0) * w;
  });
  const avgAiScore = srSample.length
    ? Math.round(srSample.reduce((s, m) => s + num(m.carryScore, 50), 0) / sampleCount)
    : 50;
  const weightedAvgAiScore = weightSum > 0 ? Number((weightedAiSum / weightSum).toFixed(1)) : avgAiScore;
  const weightedRecentWr = weightSum > 0 ? Number(((weightedWinSum / weightSum) * 100).toFixed(1)) : recentSoloWr;

  const avgSoloDeaths = srSample.length
    ? Number((srSample.reduce((s, m) => s + num(m.deaths, 5), 0) / sampleCount).toFixed(1))
    : 5.5;
  const mvpAceCount = srSample.filter(m => m.rankBadge === 'MVP' || m.rankBadge === 'ACE').length;
  const mvpAceRate = srSample.length ? Math.round((mvpAceCount / sampleCount) * 100) : 0;

  // Performance trajectory: newest slice (up to 8 games) vs previous baseline (next up to 32 games)
  const hasTrendSample = srSample.length >= 6;
  const trendWindowCount = hasTrendSample ? (srSample.length >= 16 ? 8 : Math.max(3, Math.floor(srSample.length / 2))) : srSample.length;
  const recentStats = computeMatchSliceAverages(srSample.slice(0, trendWindowCount));
  const baselineStats = hasTrendSample ? computeMatchSliceAverages(srSample.slice(trendWindowCount, 40)) : null;

  let trendStatus = 'INSUFFICIENT';
  let trendLabel = 'MUESTRA INICIAL';
  let trendColor = '#94a3b8';
  let aiDelta = 0;
  let csDelta = 0;
  let deathsDelta = 0;
  let dmgDelta = 0;
  let wrDelta = 0;
  let kdaDelta = 0;
  let momentumScore = 0;

  if (recentStats && baselineStats) {
    aiDelta = Number((recentStats.aiScore - baselineStats.aiScore).toFixed(1));
    csDelta = Number((recentStats.csPerMin - baselineStats.csPerMin).toFixed(2));
    deathsDelta = Number((recentStats.deaths - baselineStats.deaths).toFixed(1));
    dmgDelta = Math.round(recentStats.damagePerMin - baselineStats.damagePerMin);
    wrDelta = Number((recentStats.winRate - baselineStats.winRate).toFixed(1));
    kdaDelta = Number((recentStats.kdaRatio - baselineStats.kdaRatio).toFixed(2));

    momentumScore = Number((
      aiDelta * 1.15
      + clamp(wrDelta * 0.22, -4.5, 4.5)
      + csDelta * 3.0
      - deathsDelta * 1.8
      + clamp(dmgDelta / 65, -2.5, 2.5)
    ).toFixed(1));

    if (momentumScore >= 3.5 || (aiDelta >= 2.8 && deathsDelta <= 0.5) || (wrDelta >= 12 && aiDelta >= 0)) {
      trendStatus = 'IMPROVING';
      trendLabel = `↗ MEJORANDO (${aiDelta >= 0 ? '+' : ''}${aiDelta} AI)`;
      trendColor = '#34d399';
    } else if (momentumScore <= -3.5 || (aiDelta <= -2.8 && deathsDelta >= -0.5) || (wrDelta <= -12 && aiDelta <= 0)) {
      trendStatus = 'DECLINING';
      trendLabel = `↘ EMPEORANDO (${aiDelta} AI)`;
      trendColor = '#f87171';
    } else {
      trendStatus = 'STABLE';
      trendLabel = `→ ESTABLE (${aiDelta >= 0 ? '+' : ''}${aiDelta} AI)`;
      trendColor = '#38bdf8';
    }
  }

  // Real observed LP gains from lp_histories blended with estimated MMR gap
  const { observedGain, observedLoss } = estimateObservedLpRates(lpHistory);
  const mmrGap = (estimatedMmr?.totalLp ?? currentTotalLp) - currentTotalLp;
  const mmrGain = clamp(Math.round(20 + mmrGap * 0.032), 16, 28);
  const mmrLoss = clamp(Math.round(20 - mmrGap * 0.032), 15, 27);
  const gainPerWin = observedGain != null ? clamp(Math.round(observedGain * 0.7 + mmrGain * 0.3), 16, 28) : mmrGain;
  const lossPerLoss = observedLoss != null ? clamp(Math.round(observedLoss * 0.7 + mmrLoss * 0.3), 15, 27) : mmrLoss;

  // Empirical Bayesian expected SoloQ WR (blends season prior + recency-weighted recent SoloQ form + holistic 6-pillar skill + momentum)
  const priorWr = seasonGames > 0
    ? ((seasonWins + 10 * 0.5) / (seasonGames + 10)) * 100
    : 50;
  const recentWeight = recentWindow.length / (recentWindow.length + 10);
  const effectiveRecentWr = srSample.length >= 6 ? (recentSoloWr * 0.42 + weightedRecentWr * 0.58) : recentSoloWr;
  const empiricalWr = effectiveRecentWr * recentWeight + priorWr * (1 - recentWeight);

  // Skill WR signal from recency-weighted AI-Score + performance trajectory adjustment
  const effectiveAiScore = srSample.length >= 4 ? (avgAiScore * 0.32 + weightedAvgAiScore * 0.68) : avgAiScore;
  const trendWrBonus = hasTrendSample ? clamp(aiDelta * 0.16 + wrDelta * 0.05 - deathsDelta * 0.35 + csDelta * 0.45, -2.8, 3.0) : 0;
  const aiImpliedWr = 50 + clamp((effectiveAiScore - 50) * 0.26, -6.5, 7.5) + trendWrBonus;

  // SoloQ-only Team Fate & unlucky carry losses (does not mix ARAM/Mayhem)
  const srWithTeammates = srSample.filter(m => Array.isArray(m.participants) && m.participants.length >= 6);
  let soloFateDrag = 0;
  let avgMateSolo = effectiveAiScore;
  const unluckySoloLosses = srSample.filter(m => !m.win && (num(m.carryScore, 50) >= 62 || m.rankBadge === 'ACE')).length;
  if (srWithTeammates.length >= 3) {
    let mateSum = 0;
    let mateCount = 0;
    for (const m of srWithTeammates) {
      const me = m.participants.find(p => p.isTarget);
      if (!me) continue;
      const mates = m.participants.filter(p => p.teamKey === me.teamKey && p !== me);
      if (mates.length) {
        mateSum += mates.reduce((acc, t) => acc + num(t.carryScore, 50), 0) / mates.length;
        mateCount++;
      }
    }
    if (mateCount > 0) {
      avgMateSolo = Number((mateSum / mateCount).toFixed(1));
      soloFateDrag = Number((effectiveAiScore - avgMateSolo).toFixed(1));
    }
  } else if (teamFateSummary) {
    avgMateSolo = Number((teamFateSummary.teammateAvgScore || effectiveAiScore).toFixed(1));
    soloFateDrag = Number(((teamFateSummary.myAvgScore || effectiveAiScore) - avgMateSolo).toFixed(1));
  }

  let teamLuckStatus = 'NEUTRAL';
  let teamLuckLabel = `Equipos parejos (tú ${Math.round(effectiveAiScore)} vs ${Math.round(avgMateSolo)} aliados)`;
  if (soloFateDrag >= 6 || unluckySoloLosses >= 3) {
    teamLuckStatus = 'UNLUCKY';
    teamLuckLabel = unluckySoloLosses >= 2
      ? `Mala suerte (${unluckySoloLosses} derrotas ACE/62+ AI${soloFateDrag >= 3 ? ` · +${Math.round(soloFateDrag)} dif.` : ''})`
      : `Equipos flojos (+${Math.round(soloFateDrag)} AI sobre tus aliados)`;
  } else if (soloFateDrag <= -5) {
    teamLuckStatus = 'LUCKY';
    teamLuckLabel = `Buena suerte de equipos (+${Math.abs(Math.round(soloFateDrag))} AI aliados)`;
  }

  // Honest variance reversion if player carries hard despite weak teammates / unlucky ACE losses
  const fateAdj = (teamLuckStatus === 'UNLUCKY' && effectiveAiScore >= 57)
    ? clamp(Math.max(0, (soloFateDrag - 4) * 0.14) + Math.min(1.2, unluckySoloLosses * 0.35), 0.5, 2.2)
    : 0;

  const rawProjectedWr = empiricalWr * 0.60 + aiImpliedWr * 0.40 + fateAdj;
  const projectedWr = clamp(Number(rawProjectedWr.toFixed(1)), 38.0, 68.5);
  const lossProbPct = Number((100 - projectedWr).toFixed(1));
  const expectedLpPerGame = Number(((projectedWr / 100) * gainPerWin - (1 - projectedWr / 100) * lossPerLoss).toFixed(2));

  // Next-Division target boundaries (using LIVE server GM & Challenger LP cutoffs!)
  const gmCutoffLp = Number(tierCutoffs?.gmCutoffLp || 1400);
  const challCutoffLp = Math.max(gmCutoffLp + 150, Number(tierCutoffs?.challCutoffLp || 1900));
  const regionTag = String(tierCutoffs?.region || 'EUW').toUpperCase();
  const isMasterPlus = currentTotalLp >= 2800;
  const currentDivBase = Math.floor(currentTotalLp / 100) * 100;

  let nextUpTotalLp = currentDivBase + 100;
  let nextDownTotalLp = Math.max(0, currentDivBase - 25);

  if (isMasterPlus) {
    const curApexLp = currentTotalLp - 2800;
    const gmTotalLp = 2800 + gmCutoffLp;
    const challTotalLp = 2800 + challCutoffLp;

    if (curApexLp < gmCutoffLp) {
      // In Master: only target Grandmaster directly when within ~180 LP of server GM cutoff; otherwise target +100 LP Master step!
      nextUpTotalLp = curApexLp >= (gmCutoffLp - 180) ? gmTotalLp : (currentTotalLp + 100);
      nextDownTotalLp = curApexLp < 90 ? 2775 : Math.max(2800, currentTotalLp - 100);
    } else if (curApexLp < challCutoffLp) {
      // In Grandmaster: only target Challenger directly when within ~180 LP of server Challenger cutoff!
      nextUpTotalLp = curApexLp >= (challCutoffLp - 180) ? challTotalLp : (currentTotalLp + 100);
      nextDownTotalLp = (curApexLp - gmCutoffLp) < 90 ? Math.max(2800, gmTotalLp - 40) : (currentTotalLp - 100);
    } else {
      // Already Challenger: climb +100 LP ladder step
      nextUpTotalLp = currentTotalLp + 100;
      nextDownTotalLp = (curApexLp - challCutoffLp) < 90 ? Math.max(2800, challTotalLp - 40) : (currentTotalLp - 100);
    }
  }

  const lpToUp = Math.max(1, nextUpTotalLp - currentTotalLp);
  const lpToDown = Math.max(20, currentTotalLp - nextDownTotalLp);
  const requiredWrToClimb = Number((((lossPerLoss / (gainPerWin + lossPerLoss)) * 100) + 1.5).toFixed(1));

  // Division-skip eligibility: genuinely earned when carry AI-Score + high MMR / improving streaks align
  const canSkipDivision = Boolean(
    !isMasterPlus
    && effectiveAiScore >= 67
    && (mmrGap >= 35 || gainPerWin >= 23)
    && (effectiveRecentWr >= 57 || trendStatus === 'IMPROVING')
  );

  // Run 2,400 deterministic Monte Carlo ranked paths accounting for win/loss variance & streaks
  const horizonGames = 20;
  const sim = simulateRankedTrajectories({
    startLp: currentTotalLp,
    pWin: projectedWr / 100,
    gainPerWin,
    lossPerLoss,
    nextUpTotalLp,
    nextDownTotalLp,
    effectiveAiScore,
    canSkipDivision,
    horizonGames,
    runs: 2400
  });

  let direction = 'FLAT';
  let predictedTotalLp = currentTotalLp;
  let projectedDelta = 0;
  let gamesNeeded = null;
  let verdict = 'ESTANCADO';
  let verdictLabel = 'SIN CAMBIO DE DIVISIÓN';
  let verdictColor = '#fbbf24';

  if (expectedLpPerGame >= 0.45 || (sim.climbBeforeDropPct >= 58 && (weightedAvgAiScore >= 56 || trendStatus === 'IMPROVING'))) {
    direction = 'UP';
    predictedTotalLp = nextUpTotalLp;
    projectedDelta = lpToUp;
    // Use real First-Passage median from stochastic win/loss simulation (e.g. 72 LP -> 100 LP is ~4-6 games, NOT 18!)
    gamesNeeded = clamp(sim.medianGamesToNextUp || Math.ceil(lpToUp / gainPerWin), 1, 95);
    verdict = (sim.climbBeforeDropPct >= 68 || gamesNeeded <= 10) ? 'SUBIDA_FUERTE' : 'SUBIDA_LENTA';
    verdictLabel = 'SUBES DE DIVISIÓN';
    verdictColor = '#34d399';
  } else if (expectedLpPerGame <= -0.45 || sim.dropBeforeClimbPct >= 58) {
    direction = 'DOWN';
    predictedTotalLp = nextDownTotalLp;
    projectedDelta = -lpToDown;
    gamesNeeded = clamp(sim.medianGamesToNextDown || Math.ceil(lpToDown / lossPerLoss), 1, 95);
    verdict = 'RIESGO_CAIDA';
    verdictLabel = 'BAJAS DE DIVISIÓN';
    verdictColor = '#f87171';
  }

  const horizonTotalLp = sim.medianLpAtHorizon;
  const ceilingTotalLp = sim.p75LpAtHorizon;
  const floorTotalLp = sim.p25LpAtHorizon;

  // Honest statistical confidence based on sample size, Monte Carlo survival probability, and trend alignment
  const sampleConf = Math.min(22, (usedPureSolo ? soloMatches.length : srSample.length * 0.5) * 0.85) + Math.min(10, seasonGames * 0.05);
  const probEdge = direction === 'UP' ? sim.climbBeforeDropPct : direction === 'DOWN' ? sim.dropBeforeClimbPct : 50;
  const simConf = clamp((probEdge - 50) * 0.65, -8, 22);
  const alignBonus = (direction === 'UP' && trendStatus === 'IMPROVING') || (direction === 'DOWN' && trendStatus === 'DECLINING')
    ? 6
    : (direction === 'UP' && trendStatus === 'DECLINING') || (direction === 'DOWN' && trendStatus === 'IMPROVING')
      ? -7
      : 0;
  const rawConf = 44 + sampleConf + simConf + alignBonus;
  const confidencePct = clamp(Math.round(direction === 'FLAT' ? Math.min(70, rawConf) : rawConf), 48, 91);

  const hasImprovement = trendStatus === 'IMPROVING';
  const improvementLabel = trendStatus === 'IMPROVING'
    ? `SÍ HAY MEJORÍA (${wrDelta >= 0 ? '+' : ''}${wrDelta}% WR · ${aiDelta >= 0 ? '+' : ''}${aiDelta} AI)`
    : trendStatus === 'DECLINING'
      ? `BAJÓN RECIENTE (${aiDelta} AI · ${deathsDelta >= 0 ? '+' : ''}${deathsDelta} muertes)`
      : `RENDIMIENTO ESTABLE (${aiDelta >= 0 ? '+' : ''}${aiDelta} AI)`;

  const reasons = [];
  reasons.push(
    `Prob. real por partida: ${projectedWr}% victoria / ${lossProbPct}% derrota (+${gainPerWin}/-${lossPerLoss} LP) · EV ${expectedLpPerGame >= 0 ? '+' : ''}${expectedLpPerGame} LP/p.`
  );

  if (direction === 'UP') {
    reasons.push(
      `Próxima división (+${lpToUp} LP): con +${gainPerWin} LP/victoria la mediana real de alcance es ~${gamesNeeded} partidas (${sim.climbBeforeDropPct}% prob. antes de caer).`
    );
  } else if (direction === 'DOWN') {
    reasons.push(
      `Riesgo de descenso (-${lpToDown} LP): mediana real de caída en ~${gamesNeeded} partidas (${sim.dropBeforeClimbPct}% prob. si sigue el ritmo actual).`
    );
  } else {
    reasons.push(
      `Ritmo equilibrado (${projectedWr}% WR): necesitas ~${requiredWrToClimb}% WR o 58+ AI-Score para ascender de forma consistente.`
    );
  }

  reasons.push(`Suerte de equipos SoloQ: ${teamLuckLabel}.`);

  if (recentStats && baselineStats) {
    const dirTxt = trendStatus === 'IMPROVING' ? 'Mejoría real' : trendStatus === 'DECLINING' ? 'Bajón de nivel' : 'Nivel estable';
    reasons.push(
      `${dirTxt} (${recentStats.count}P rec. vs ${baselineStats.count}P prev.): AI ${aiDelta >= 0 ? '+' : ''}${aiDelta} (${recentStats.aiScore} vs ${baselineStats.aiScore}), WR ${wrDelta >= 0 ? '+' : ''}${wrDelta}%, CS/m ${csDelta >= 0 ? '+' : ''}${csDelta}.`
    );
  }

  if (isMasterPlus || currentTotalLp >= 2700) {
    reasons.push(
      `Cortes reales ${regionTag}: Grandmaster ${gmCutoffLp.toLocaleString('es-MX')} LP · Challenger ${challCutoffLp.toLocaleString('es-MX')} LP.`
    );
  }

  return {
    predictionVersion: 5,
    tierCutoffs: { region: regionTag, gmCutoffLp, challCutoffLp },
    direction,
    predictedTotalLp,
    horizonTotalLp,
    ceilingTotalLp,
    floorTotalLp,
    horizonGames,
    nextUpTotalLp,
    nextDownTotalLp,
    lpToUp,
    lpToDown,
    predictedDelta: projectedDelta,
    predictedGames: gamesNeeded || horizonGames,
    gamesNeeded,
    climbBeforeDropPct: sim.climbBeforeDropPct,
    dropBeforeClimbPct: sim.dropBeforeClimbPct,
    multiDivClimbPct: sim.multiDivClimbPct,
    canSkipDivision,
    expectedLpPerGame,
    lossProbPct,
    requiredWrToClimb,
    confidencePct,
    hasImprovement,
    improvementLabel,
    teamLuckStatus,
    teamLuckLabel,
    unluckySoloLosses,
    avgAiScore,
    weightedAvgAiScore,
    avgSoloDeaths,
    mvpAceRate,
    seasonWr,
    recentSoloWr,
    weightedRecentWr,
    soloSampleCount: soloMatches.length,
    sampleSize: srSample.length,
    latestMatchId: srSample[0]?.id ? String(srSample[0].id) : '',
    trendStatus,
    trendLabel,
    trendColor,
    momentumScore,
    trendWindowCount,
    baselineWindowCount: baselineStats?.count || 0,
    trendMetrics: (recentStats && baselineStats) ? {
      recentAvgAi: recentStats.aiScore,
      baselineAvgAi: baselineStats.aiScore,
      recentCsPerMin: recentStats.csPerMin,
      baselineCsPerMin: baselineStats.csPerMin,
      recentDeaths: recentStats.deaths,
      baselineDeaths: baselineStats.deaths,
      recentDmgPerMin: recentStats.damagePerMin,
      baselineDmgPerMin: baselineStats.damagePerMin,
      recentWr: recentStats.winRate,
      baselineWr: baselineStats.winRate,
      aiDelta,
      csDelta,
      deathsDelta,
      dmgDelta,
      wrDelta,
      kdaDelta,
    } : null,
    gainPerWin,
    lossPerLoss,
    projectedWr,
    verdict,
    verdictLabel,
    verdictColor,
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
