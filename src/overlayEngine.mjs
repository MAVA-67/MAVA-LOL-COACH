// In-Game Overlay Intelligence Engine:
// 1. Matchup-Aware Skill Level-Up Order (with Yasuo Lv.1 E vs Ranged & Lv.3 W Skip vs No-Projectile lanes)
// 2. Champion-Specific Diamond+ CS/min Benchmark
// 3. TAB-Triggered Gold Diff vs Direct Lane Opponent (Blitz-style)
// 4. Jungle Rotation Ward Reminder (~3:00, ~5:15, ~7:35...)

// Champions with NO meaningful projectiles for Yasuo Wind Wall (W) during laning
const NO_PROJECTILE_LANERS = new Set([
  'Renekton', 'Jax', 'Darius', 'Sett', 'Riven', 'Garen', 'Camille',
  'Tryndamere', 'Mordekaiser', 'Malzahar', 'Nasus', 'Singed', 'Trundle',
  'Udyr', 'MasterYi', 'Warwick', 'Volibear', 'KSante', 'Ksante',
  'MonkeyKing', 'Wukong', 'Sion', 'Chogath'
]);

// Champions with heavy early skillshot poke where Yasuo benefits from E Lv.1
const HEAVY_SKILLSHOT_RANGED = new Set([
  'Lux', 'Xerath', 'Syndra', 'Ahri', 'Orianna', 'Viktor', 'Hwei',
  'Zoe', 'Velkoz', 'Brand', 'Ziggs', 'Taliyah', 'Leblanc', 'Aurora',
  'Morgana', 'Seraphine', 'Neeko', 'Vex', 'Annie'
]);

// General ranged / control mages in lane
const RANGED_LANERS = new Set([
  ...HEAVY_SKILLSHOT_RANGED,
  'Azir', 'Cassiopeia', 'Anivia', 'TwistedFate', 'Malzahar', 'Teemo',
  'Quinn', 'Vayne', 'Kayle', 'Kennen', 'Jayce', 'Heimerdinger', 'Ryze',
  'Vladimir', 'Swain', 'KogMaw', 'Corki', 'Tristana', 'Smolder', 'Ezreal'
]);

// Wind Wall high-value projectile enemies across the full team
const TEAM_PROJECTILE_ENEMIES = new Set([
  'Ornn', 'Nami', 'Renata', 'MissFortune', 'TwistedFate', 'Ahri', 'Syndra',
  'Ashe', 'Varus', 'Ezreal', 'Caitlyn', 'Smolder', 'Hwei', 'Lillia',
  'Maokai', 'Braum', 'Seraphine', 'Sejuani', 'Jinx', 'Draven', 'Lucian',
  'Kaisa', 'Xayah', 'Zeri', 'Jhin', 'Aphelios', 'Sivir', 'Lux', 'Xerath',
  'Brand', 'Ziggs', 'Velkoz', 'LeeSin', 'Elise', 'Nidalee', 'Morgana',
  'Graves', 'Kindred', 'Veigar', 'Viktor', 'Zoe', 'Akali', 'Yone', 'Zed'
]);

function normChampKey(name = '') {
  return String(name || '').replace(/[^A-Za-z]/g, '');
}

// Diamond+ CS/min benchmarks calibrated by champion waveclear & macro profile
const DIAMOND_CS_BENCHMARKS = {
  yasuo: { csPerMin: 8.0, label: 'Yasuo D+ (8.0 CS/m)', note: 'Waveclear rápido Q+E y sidelane' },
  yone: { csPerMin: 7.6, label: 'Yone D+ (7.6 CS/m)', note: 'Escala en sidelane tras 1.er back' },
  akali: { csPerMin: 6.9, label: 'Akali D+ (6.9 CS/m)', note: 'Limitada por energía y rotaciones' },
  DEFAULT_MID: { csPerMin: 7.5, label: 'Mid D+ (7.5 CS/m)', note: 'Estándar Diamante+ Mid' },
  DEFAULT_TOP: { csPerMin: 7.3, label: 'Top D+ (7.3 CS/m)', note: 'Estándar Diamante+ Top' },
  DEFAULT_ADC: { csPerMin: 8.1, label: 'ADC D+ (8.1 CS/m)', note: 'Estándar Diamante+ Bot' },
  DEFAULT_JGL: { csPerMin: 6.2, label: 'JGL D+ (6.2 CS/m)', note: 'Estándar Diamante+ Jungla' },
  DEFAULT_SUP: { csPerMin: 1.5, label: 'SUP D+ (1.5 CS/m)', note: 'Cargas de objeto de support' }
};

export function computeDiamondCsBenchmark({ championName = 'Yasuo', position = 'MID', gameTimeSec = 0, cs = 0 }) {
  const cKey = normChampKey(championName).toLowerCase();
  const posKey = `DEFAULT_${String(position || 'MID').toUpperCase()}`;
  const bench = DIAMOND_CS_BENCHMARKS[cKey] || DIAMOND_CS_BENCHMARKS[posKey] || DIAMOND_CS_BENCHMARKS.DEFAULT_MID;

  // Minions first clash in lane around 95s (1:35)
  const effectiveMin = Math.max(0, (Number(gameTimeSec) - 95) / 60);
  const fullMin = Math.max(0.1, Number(gameTimeSec) / 60);
  const myCsPerMin = gameTimeSec >= 100 ? Number((cs / fullMin).toFixed(1)) : 0;
  const expectedCsNow = gameTimeSec >= 105 ? Math.round(effectiveMin * bench.csPerMin) : 0;
  const csDiff = cs - expectedCsNow;

  let status = 'even';
  if (gameTimeSec >= 120) {
    if (csDiff >= 4) status = 'ahead';
    else if (csDiff <= -8) status = 'behind';
  }

  return {
    championName: championName || 'Yasuo',
    cs: Number(cs || 0),
    myCsPerMin,
    diamondCsPerMin: bench.csPerMin,
    benchmarkLabel: bench.label,
    benchmarkNote: bench.note,
    expectedCsNow,
    csDiff,
    status
  };
}

export function computeSkillLevelUpPlan({
  championName = 'Yasuo',
  enemyLaner = '',
  enemies = [],
  abilities = null,
  level = 1
}) {
  const cKey = normChampKey(championName).toLowerCase();
  const enemyKey = normChampKey(enemyLaner);
  const isSkillshotRanged = HEAVY_SKILLSHOT_RANGED.has(enemyKey);
  const isRanged = RANGED_LANERS.has(enemyKey);
  const noProjectilesInLane = Boolean(enemyKey) && NO_PROJECTILE_LANERS.has(enemyKey);
  const teamProjectileCount = (enemies || []).filter(e => TEAM_PROJECTILE_ENEMIES.has(normChampKey(e.championName || e.ddKey || e.name))).length;

  let order18;
  let earlyRuleSummary = '';
  let wallSkippedLv3 = false;

  if (cKey === 'yasuo') {
    // Lv.1-2: E first vs heavy ranged skillshots to dodge & gapclose; Q first vs melee or auto-poke
    const lv1 = isSkillshotRanged ? 'E' : 'Q';
    const lv2 = isSkillshotRanged ? 'Q' : 'E';

    if (noProjectilesInLane) {
      wallSkippedLv3 = true;
      // Skip W at Lv.3 -> take 2nd point in Q! Take W at Lv.4 if enemy team has projectiles, or Lv.7 if 0-1 projectiles total
      if (teamProjectileCount <= 1 && (enemies || []).length >= 3) {
        order18 = [
          lv1, lv2, 'Q', 'Q', 'Q', 'R',
          'W', 'E', 'E', 'E', 'R', 'E',
          'Q', 'W', 'W', 'R', 'W', 'W'
        ];
        earlyRuleSummary = `Yasuo vs ${enemyLaner} (sin proyectiles): ${lv1} Nv.1 · W saltada hasta Nv.7 (max Q temprano).`;
      } else {
        order18 = [
          lv1, lv2, 'Q', 'W', 'Q', 'R',
          'Q', 'E', 'Q', 'E', 'R', 'E',
          'E', 'W', 'W', 'R', 'W', 'W'
        ];
        earlyRuleSummary = `Yasuo vs ${enemyLaner} (sin proyectiles en línea): W saltada en Nv.3 → Q2 en Nv.3, W en Nv.4.`;
      }
    } else {
      order18 = [
        lv1, lv2, 'W', 'Q', 'Q', 'R',
        'Q', 'E', 'Q', 'E', 'R', 'E',
        'E', 'W', 'W', 'R', 'W', 'W'
      ];
      earlyRuleSummary = isSkillshotRanged
        ? `Yasuo vs ${enemyLaner || 'Rango'} (skillshots): E Nv.1 para esquivar + Q Nv.2 + W Nv.3.`
        : `Yasuo vs ${enemyLaner || 'Melee'}: Q Nv.1 para prio + E Nv.2 + W Nv.3.`;
    }
  } else if (cKey === 'yone') {
    if (isRanged) {
      order18 = ['Q', 'W', 'E', 'Q', 'Q', 'R', 'Q', 'E', 'Q', 'E', 'R', 'E', 'E', 'W', 'W', 'R', 'W', 'W'];
      earlyRuleSummary = `Yone vs ${enemyLaner} (Rango): Q Nv.1 → W Nv.2 (escudo anti-poke) → E Nv.3.`;
    } else {
      order18 = ['Q', 'E', 'W', 'Q', 'Q', 'R', 'Q', 'E', 'Q', 'E', 'R', 'E', 'E', 'W', 'W', 'R', 'W', 'W'];
      earlyRuleSummary = `Yone vs ${enemyLaner || 'Melee'}: Q Nv.1 → E Nv.2 para tradeos → W Nv.3.`;
    }
  } else if (cKey === 'akali') {
    if (isRanged) {
      order18 = ['Q', 'W', 'E', 'Q', 'Q', 'R', 'Q', 'E', 'Q', 'E', 'R', 'E', 'E', 'W', 'W', 'R', 'W', 'W'];
      earlyRuleSummary = `Akali vs ${enemyLaner} (Rango): Q Nv.1 → W Nv.2 (+100 energía y velo) → E Nv.3.`;
    } else {
      order18 = ['Q', 'E', 'W', 'Q', 'Q', 'R', 'Q', 'E', 'Q', 'E', 'R', 'E', 'E', 'W', 'W', 'R', 'W', 'W'];
      earlyRuleSummary = `Akali vs ${enemyLaner || 'Melee'}: Q Nv.1 → E Nv.2 (castigo all-in) → W Nv.3.`;
    }
  } else {
    order18 = ['Q', 'W', 'E', 'Q', 'Q', 'R', 'Q', 'W', 'Q', 'W', 'R', 'W', 'W', 'E', 'E', 'R', 'E', 'E'];
    earlyRuleSummary = `Orden estándar para ${championName || 'Campeón'}.`;
  }

  // Determine spent ability levels & whether a skill point is currently unspent
  const spent = abilities
    ? {
        Q: Number(abilities.Q?.abilityLevel || 0),
        W: Number(abilities.W?.abilityLevel || 0),
        E: Number(abilities.E?.abilityLevel || 0),
        R: Number(abilities.R?.abilityLevel || 0)
      }
    : { Q: 0, W: 0, E: 0, R: 0 };

  const totalSpent = spent.Q + spent.W + spent.E + spent.R;
  const curLevel = Math.max(1, Math.min(18, Number(level || 1)));
  const pointsAvailable = abilities ? Math.max(0, curLevel - totalSpent) : 1;

  // Find the next skill to level up matching the remaining counts in order18
  const targetCountsAtLevel = { Q: 0, W: 0, E: 0, R: 0 };
  for (let i = 0; i < curLevel; i++) {
    targetCountsAtLevel[order18[i]]++;
  }

  let recommendedKey = order18[Math.min(17, totalSpent)] || 'Q';
  if (abilities && pointsAvailable > 0) {
    // Respect exact rule priority (e.g. R at 6/11/16, then Q/E/W deficit vs plan)
    if (targetCountsAtLevel.R > spent.R && spent.R < 3) {
      recommendedKey = 'R';
    } else {
      const nextStepKey = order18[Math.min(17, totalSpent)];
      const maxCap = nextStepKey === 'R' ? 3 : 5;
      if (nextStepKey && spent[nextStepKey] < maxCap) {
        recommendedKey = nextStepKey;
      } else {
        const deficitKey = ['R', 'Q', 'E', 'W'].find(k => targetCountsAtLevel[k] > spent[k]);
        if (deficitKey) recommendedKey = deficitKey;
      }
    }
  }

  let pointReason = earlyRuleSummary;
  if (cKey === 'yasuo') {
    const nextIdx = totalSpent + 1;
    if (nextIdx === 1 && recommendedKey === 'E') {
      pointReason = `Nv.1: Sube E para esquivar skillshots de ${enemyLaner}`;
    } else if (nextIdx === 1 && recommendedKey === 'Q') {
      pointReason = `Nv.1: Sube Q para prio de línea${enemyLaner ? ' vs ' + enemyLaner : ''}`;
    } else if (nextIdx === 3 && wallSkippedLv3 && recommendedKey === 'Q') {
      pointReason = `Nv.3: Salta W (${enemyLaner} sin proyectiles) → Sube Q`;
    } else {
      pointReason = `Nv.${Math.min(18, nextIdx)}: Sube ${recommendedKey}`;
    }
  } else {
    pointReason = `Nv.${Math.min(18, totalSpent + 1)}: Sube ${recommendedKey}`;
  }

  return {
    championName,
    enemyLaner,
    order18,
    spent,
    totalSpent,
    level: curLevel,
    pointsAvailable,
    hasPendingPoint: pointsAvailable > 0,
    recommendedKey,
    wallSkippedLv3,
    earlyRuleSummary,
    pointReason
  };
}

// Estimate gold earned + visible inventory gold for Blitz-style TAB comparison
function estimatePlayerGold(player, gameTimeSec, isActivePlayer = false, activeCurrentGold = 0) {
  const rawItems = player?.items;
  const items = Array.isArray(rawItems)
    ? rawItems
    : (rawItems && typeof rawItems === 'object' ? Object.values(rawItems) : []);
  const itemGold = items.reduce((acc, it) => acc + (Number(it?.price || 0) * Math.max(1, Number(it?.count || 1))), 0);
  const cs = Number(player?.scores?.creepScore || 0);
  const kills = Number(player?.scores?.kills || 0);
  const assists = Number(player?.scores?.assists || 0);

  // Passive gold starts at 1:50 (110s) at ~2.04G/s after 500G starter
  const passiveGold = gameTimeSec > 110 ? Math.round((gameTimeSec - 110) * 2.04) : 0;
  const estEarned = Math.round(500 + passiveGold + cs * 20.5 + kills * 300 + assists * 150);

  if (isActivePlayer) {
    // For the active player, we know exact unspent currentGold + itemGold!
    const exactKnown = Math.round(itemGold + Number(activeCurrentGold || 0));
    return {
      totalGold: Math.max(exactKnown, estEarned),
      itemGold,
      cs,
      kills,
      deaths: Number(player?.scores?.deaths || 0),
      assists
    };
  }

  // For enemies, Riot hides unspent gold, so combine estimated earned gold with visible item gold floor
  return {
    totalGold: Math.max(estEarned, itemGold + 120),
    itemGold,
    cs,
    kills,
    deaths: Number(player?.scores?.deaths || 0),
    assists
  };
}

function normPosTag(pos = '') {
  const p = String(pos || '').toUpperCase();
  if (p === 'MIDDLE' || p === 'MID') return 'MID';
  if (p === 'TOP') return 'TOP';
  if (p === 'JUNGLE' || p === 'JGL') return 'JGL';
  if (p === 'BOTTOM' || p === 'BOT' || p === 'ADC') return 'ADC';
  if (p === 'UTILITY' || p === 'SUPPORT' || p === 'SUP') return 'SUP';
  return '';
}

export function computeTabGoldDiff({ allPlayers = [], activePlayer = null, gameTimeSec = 0 }) {
  if (!allPlayers.length) return null;
  const apName = activePlayer?.summonerName || '';
  const apRiotId = activePlayer?.riotId || '';
  const me = allPlayers.find(p => (apRiotId && p.riotId === apRiotId) || (apName && p.summonerName === apName)) || allPlayers[0];
  const myTeam = me?.team || 'ORDER';
  const myPos = normPosTag(me?.position);

  const allies = allPlayers.filter(p => p.team === myTeam);
  const enemies = allPlayers.filter(p => p.team !== myTeam);

  const statsOf = p => estimatePlayerGold(p, gameTimeSec, p === me, p === me ? (activePlayer?.currentGold || 0) : 0);
  const myTeamGold = Math.round(allies.reduce((s, p) => s + statsOf(p).totalGold, 0));
  const enemyTeamGold = Math.round(enemies.reduce((s, p) => s + statsOf(p).totalGold, 0));
  const teamGoldDiff = myTeamGold - enemyTeamGold;

  // Build 5 TAB scoreboard rows sorted by standard LoL order: TOP, JGL, MID, ADC, SUP
  const ROLE_ORDER = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];
  const allyByRole = new Map();
  const enemyByRole = new Map();
  const extraAllies = [];
  const extraEnemies = [];

  for (const a of allies) {
    const r = normPosTag(a.position);
    if (r && !allyByRole.has(r)) allyByRole.set(r, a);
    else extraAllies.push(a);
  }
  for (const e of enemies) {
    const r = normPosTag(e.position);
    if (r && !enemyByRole.has(r)) enemyByRole.set(r, e);
    else extraEnemies.push(e);
  }

  const rows = ROLE_ORDER.map(role => {
    const a = allyByRole.get(role) || extraAllies.shift() || null;
    const e = enemyByRole.get(role) || extraEnemies.shift() || null;
    if (!a && !e) return null;
    const aGold = a ? Math.round(statsOf(a).totalGold) : 0;
    const eGold = e ? Math.round(statsOf(e).totalGold) : 0;
    const diff = aGold - eGold;
    return {
      role,
      isMeRow: a === me,
      allyChamp: a?.championName || '',
      enemyChamp: e?.championName || '',
      allyGold: aGold,
      enemyGold: eGold,
      diff,
      absDiff: Math.abs(diff),
      direction: diff >= 0 ? 'me' : 'enemy',
      hasBoth: Boolean(a && e)
    };
  }).filter(Boolean);

  if (!enemies.length) {
    const meStats = statsOf(me);
    return {
      hasEnemy: false,
      myChampion: me.championName,
      enemyChampion: 'Sin rival (Práctica)',
      myGold: meStats.totalGold,
      enemyGold: 0,
      goldDiff: 0,
      absDiff: 0,
      direction: 'even',
      itemGoldDiff: meStats.itemGold,
      myTeamGold,
      enemyTeamGold: 0,
      teamGoldDiff: myTeamGold,
      teamAbsDiff: myTeamGold,
      teamDirection: 'me',
      rows,
      myScoreLine: `${meStats.kills}/${meStats.deaths}/${meStats.assists} · ${meStats.cs} CS`,
      enemyScoreLine: 'Modo Práctica'
    };
  }

  const enemyLaner = (myPos && enemyByRole.get(myPos)) || enemies[0];
  const myStats = statsOf(me);
  const enemyStats = statsOf(enemyLaner);
  const goldDiff = Math.round(myStats.totalGold - enemyStats.totalGold);
  const itemGoldDiff = Math.round(myStats.itemGold - enemyStats.itemGold);

  return {
    hasEnemy: true,
    myChampion: me.championName,
    enemyChampion: enemyLaner.championName,
    myGold: myStats.totalGold,
    enemyGold: enemyStats.totalGold,
    goldDiff,
    absDiff: Math.abs(goldDiff),
    direction: goldDiff >= 0 ? 'me' : 'enemy',
    itemGoldDiff,
    myTeamGold,
    enemyTeamGold,
    teamGoldDiff,
    teamAbsDiff: Math.abs(teamGoldDiff),
    teamDirection: teamGoldDiff >= 0 ? 'me' : 'enemy',
    rows,
    myScoreLine: `${myStats.kills}/${myStats.deaths}/${myStats.assists} · ${myStats.cs} CS`,
    enemyScoreLine: `${enemyStats.kills}/${enemyStats.deaths}/${enemyStats.assists} · ${enemyStats.cs} CS`
  };
}

// Jungle Rotation Ward Advisor (~3:00 first full clear, ~5:15 2nd clear, ~7:35 3rd clear...)
const JUNGLE_ROTATION_WINDOWS = [
  { num: 1, start: 175, end: 215, label: 'Rotación #1 (Full Clear + Cangrejo ~3:00–3:35)' },
  { num: 2, start: 315, end: 360, label: 'Rotación #2 (1.er Reset + Respawn ~5:15–6:00)' },
  { num: 3, start: 455, end: 500, label: 'Rotación #3 (2.º Clear / Pico Nv.6 ~7:35–8:20)' },
  { num: 4, start: 595, end: 640, label: 'Rotación #4 (Campamentos + Objetivos ~10:00)' },
  { num: 5, start: 735, end: 780, label: 'Rotación #5 (Mid-Game Fog ~12:15)' }
];

export function computeJungleWardAdvisor({
  gameTimeSec = 0,
  myWardScore = 0,
  enemyJunglerName = '',
  junglerRecentlySeenAtSec = null,
  wardScoreAtWindowStart = null
}) {
  const t = Number(gameTimeSec || 0);
  const jgLabel = enemyJunglerName || 'Jungla rival';

  // Find active or recurring rotation window (every 140s after rotation 5 up to 25:00)
  let activeWin = JUNGLE_ROTATION_WINDOWS.find(w => t >= w.start && t <= w.end) || null;
  if (!activeWin && t > 780 && t <= 1600) {
    const idx = Math.floor((t - 735) / 140);
    const start = 735 + idx * 140;
    const end = start + 45;
    if (t >= start && t <= end) {
      activeWin = { num: 5 + idx, start, end, label: `Rotación #${5 + idx} (Presión de Jungla)` };
    }
  }

  const nextWin = JUNGLE_ROTATION_WINDOWS.find(w => w.start > t) || null;
  const seenRecently = typeof junglerRecentlySeenAtSec === 'number' && (t - junglerRecentlySeenAtSec) <= 35;
  const wardedInWindow = typeof wardScoreAtWindowStart === 'number' && myWardScore > wardScoreAtWindowStart;

  if (activeWin && !seenRecently && !wardedInWindow) {
    return {
      active: true,
      urgent: true,
      rotationNum: activeWin.num,
      windowStart: activeWin.start,
      windowLabel: activeWin.label,
      enemyJunglerName: jgLabel,
      wardedThisWindow: false,
      seenRecently: false,
      title: `⚠️ WARDEA · ${jgLabel} puede gankear`,
      message: `${activeWin.label} — Si no has visto a ${jgLabel} en el minimapa, pon ward en río / picuchillos ahora.`
    };
  }

  const nextStartMin = nextWin ? `${Math.floor(nextWin.start / 60)}:${String(nextWin.start % 60).padStart(2, '0')}` : null;
  return {
    active: false,
    urgent: false,
    rotationNum: activeWin?.num || (nextWin?.num ? nextWin.num - 1 : 0),
    windowStart: activeWin?.start || null,
    windowLabel: activeWin?.label || (nextWin ? `Próxima rotación ~${nextStartMin}` : 'Mid/Late: wardea objetivos T-60s'),
    enemyJunglerName: jgLabel,
    wardedThisWindow: wardedInWindow,
    seenRecently,
    title: wardedInWindow
      ? `✓ Ward colocado (Rotación #${activeWin?.num || 1})`
      : seenRecently
        ? `✓ ${jgLabel} avistado recientemente`
        : nextWin
          ? `Próxima alerta de ward: ${nextStartMin}`
          : 'Control de visión en objetivos',
    message: wardedInWindow
      ? 'Ventana cubierta con visión.'
      : nextWin
        ? `Siguiente rotación estimada de ${jgLabel} alrededor del minuto ${nextStartMin}.`
        : 'Mantén Control Ward antes de Dragón/Barón.'
  };
}
