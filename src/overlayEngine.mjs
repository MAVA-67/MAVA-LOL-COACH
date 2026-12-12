// In-Game Overlay Intelligence Engine:
// 1. Matchup-Aware Skill Level-Up Order (with Yasuo Lv.1 E vs Ranged & Lv.3 W Skip vs No-Projectile lanes)
// 2. Champion-Specific Diamond+ CS/min Benchmark
// 3. TAB-Triggered Gold Diff vs Direct Lane Opponent (Blitz-style)
// 4. Jungle Rotation Ward Reminder (~3:00, ~5:15, ~7:35...)
// 5. Real-Time Adaptive Build Pivot Engine (Fed Enemy Detection)
// 6. Ally Ultimates + Enemy TAB Summoner/Ult Cooldown Tracker (Level, AH, Runes, Items, Quests)
import { ITEMS_DB, ENEMY_ARCHETYPES } from './lolMathData.mjs';
import { classifyUniversalChampion, getChampionSkillOrderPlan, getUniversalInGamePresets, resolveUniversalItem } from './universalChampEngine.mjs';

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

const CHAMP_DDKEY_ALIASES = {
  wukong: 'MonkeyKing',
  monkeyking: 'MonkeyKing',
  maestroyi: 'MasterYi',
  masteryi: 'MasterYi',
  nunu: 'Nunu',
  nunuywillump: 'Nunu',
  nunuwillump: 'Nunu',
  leblanc: 'Leblanc',
  chogath: 'Chogath',
  khazix: 'Khazix',
  kaisa: 'Kaisa',
  velkoz: 'Velkoz',
  belveth: 'Belveth',
  bardo: 'Bard',
  bard: 'Bard',
  renata: 'Renata',
  renataglasc: 'Renata',
  jarvaniv: 'JarvanIV',
  drmundo: 'DrMundo',
  leesin: 'LeeSin',
  tahmkench: 'TahmKench',
  twistedfate: 'TwistedFate',
  missfortune: 'MissFortune',
  xinzhao: 'XinZhao',
  aurelionsol: 'AurelionSol',
  kogmaw: 'KogMaw',
  reksai: 'RekSai',
  ksante: 'KSante',
  fiddlesticks: 'Fiddlesticks'
};

function normChampKey(name = '', rawName = '') {
  if (rawName) {
    const tail = String(rawName).split('_').pop().replace(/[^A-Za-z0-9]/g, '');
    if (tail) {
      return CHAMP_DDKEY_ALIASES[tail.toLowerCase()] || tail;
    }
  }
  const clean = String(name || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z]/g, '');
  if (!clean) return '';
  return CHAMP_DDKEY_ALIASES[clean.toLowerCase()] || clean;
}

// Champion + Role + Matchup + League + Exact-Minute CS/min Benchmark Engine
export const CS_LEAGUE_PROFILES = {
  IRON: { key: 'IRON', label: 'Hierro', short: 'HIE', mult: 0.66 },
  BRONZE: { key: 'BRONZE', label: 'Bronce', short: 'BRO', mult: 0.72 },
  SILVER: { key: 'SILVER', label: 'Plata', short: 'PLA', mult: 0.79 },
  GOLD: { key: 'GOLD', label: 'Oro', short: 'ORO', mult: 0.86 },
  PLATINUM: { key: 'PLATINUM', label: 'Platino', short: 'PLT', mult: 0.91 },
  EMERALD: { key: 'EMERALD', label: 'Esmeralda', short: 'ESM', mult: 0.96 },
  DIAMOND: { key: 'DIAMOND', label: 'Diamante', short: 'DIA', mult: 1.0 },
  MASTER: { key: 'MASTER', label: 'Master+', short: 'M+', mult: 1.07 },
  GRANDMASTER: { key: 'MASTER', label: 'Master+', short: 'M+', mult: 1.09 },
  CHALLENGER: { key: 'CHALLENGER', label: 'Challenger', short: 'CHAL', mult: 1.13 }
};

export function resolveCsLeagueProfile(rawLeague = 'DIAMOND') {
  const key = String(rawLeague || 'DIAMOND').trim().toUpperCase();
  return CS_LEAGUE_PROFILES[key] || CS_LEAGUE_PROFILES.DIAMOND;
}

const ROLE_CS_DIAMOND_BASE = {
  TOP: { peakRate: 7.4, laneEff: 0.71, tStart: 98, label: 'Top' },
  MID: { peakRate: 7.7, laneEff: 0.74, tStart: 92, label: 'Mid' },
  ADC: { peakRate: 8.1, laneEff: 0.77, tStart: 98, label: 'ADC' },
  JGL: { peakRate: 6.4, laneEff: 0.64, tStart: 105, label: 'JGL' },
  SUP: { peakRate: 1.4, laneEff: 0.14, tStart: 120, label: 'SUP' }
};

// Relative multiplier over role baseline based on kit waveclear / energy / roam pattern
const CHAMP_CS_ROLE_FACTOR = {
  yasuo: 1.05,
  yone: 1.01,
  akali: 0.91,
  katarina: 0.90,
  fizz: 0.89,
  leblanc: 0.90,
  talon: 0.92,
  pyke: 0.84,
  pantheon: 0.92,
  shen: 0.88,
  viktor: 1.06,
  orianna: 1.05,
  azir: 1.06,
  ryze: 1.06,
  sivir: 1.08,
  jinx: 1.04,
  smolder: 1.05,
  ziggs: 1.05,
  anivia: 1.04,
  malzahar: 1.04,
  karthus: 1.12,
  lillia: 1.09,
  shaco: 0.91,
  elise: 0.88,
  leesin: 0.93,
  nunu: 0.90
};

const MELEE_CARRY_BRUISER_LANERS = new Set([
  'Yasuo', 'Yone', 'Akali', 'Zed', 'Talon', 'Qiyana', 'Fizz', 'Katarina', 'Ekko',
  'Sylas', 'Diana', 'Irelia', 'Jax', 'Riven', 'Renekton', 'Darius', 'Sett', 'Garen',
  'Camille', 'Fiora', 'Tryndamere', 'Mordekaiser', 'Nasus', 'KSante', 'Ksante',
  'Aatrox', 'Pantheon', 'Kassadin', 'Naafiri', 'Ambessa', 'Viego', 'Gwen', 'Rumble'
]);

const LANE_ZONE_BULLIES = new Set([
  'Renekton', 'Darius', 'Sett', 'Pantheon', 'Trundle', 'Warwick', 'Olaf',
  'Rumble', 'Mordekaiser', 'Jax', 'Aatrox', 'Gnar', 'Caitlyn', 'Draven',
  'Kalista', 'Lucian', 'Ashe', 'Varus', 'Heimerdinger', 'Teemo', 'Quinn', 'Vayne', 'Jayce', 'Kennen'
]);

const PASSIVE_OR_FREE_FARM_LANERS = new Set([
  'Katarina', 'Veigar', 'Kayle', 'Kassadin', 'Smolder', 'Sion', 'Ornn',
  'Malphite', 'Maokai', 'Chogath', 'Mundo', 'DrMundo', 'Nasus', 'Ziggs', 'Malzahar'
]);

const POWERFARM_OR_INVADE_JGL = new Set([
  'LeeSin', 'Nidalee', 'Graves', 'Kindred', 'Belveth', 'Viego', 'Khazix', 'Rengar', 'Shaco'
]);

function normalizeCsRole(position = 'MID') {
  const p = String(position || 'MID').toUpperCase().trim();
  if (p === 'MIDDLE' || p === 'MID') return 'MID';
  if (p === 'TOP') return 'TOP';
  if (p === 'BOTTOM' || p === 'BOT' || p === 'ADC') return 'ADC';
  if (p === 'UTILITY' || p === 'SUPPORT' || p === 'SUP') return 'SUP';
  if (p === 'JUNGLE' || p === 'JGL') return 'JGL';
  return 'MID';
}

function analyzeCsMatchup({ championName = 'Yasuo', enemyLaner = '', position = 'MID' }) {
  const role = normalizeCsRole(position);
  const myKey = normChampKey(championName);
  const myLower = myKey.toLowerCase();
  const enemyKey = normChampKey(enemyLaner);
  const enemyArch = ENEMY_ARCHETYPES[enemyKey] || null;

  if (role === 'SUP') {
    return { factor: 1.0, tag: 'Rol Support', severity: 'neutral', note: 'Cargas de objeto support y asistencias en línea' };
  }

  if (!enemyKey) {
    return { factor: 1.0, tag: `Estándar ${role}`, severity: 'neutral', note: 'Sin rival asignado; referencia estándar de rol y campeón' };
  }

  if (role === 'JGL') {
    if (POWERFARM_OR_INVADE_JGL.has(enemyKey)) {
      return {
        factor: 0.95,
        tag: `vs ${enemyKey} (Invade)`,
        severity: 'hard',
        note: `Matchup de jungla con presión temprana ante ${enemyKey} (-5% campamento seguro)`
      };
    }
    return {
      factor: 1.01,
      tag: `vs ${enemyKey}`,
      severity: 'neutral',
      note: `Ritmo normal de campamentos y rotaciones frente a ${enemyKey}`
    };
  }

  const iAmMelee = MELEE_CARRY_BRUISER_LANERS.has(myKey) || ['yasuo', 'yone', 'akali'].includes(myLower);
  const enemyIsHeavyPoke = HEAVY_SKILLSHOT_RANGED.has(enemyKey);
  const enemyIsRanged = RANGED_LANERS.has(enemyKey) || enemyIsHeavyPoke;
  const enemyIsBully = LANE_ZONE_BULLIES.has(enemyKey) || enemyArch?.role === 'Bruiser';
  const enemyIsFree = PASSIVE_OR_FREE_FARM_LANERS.has(enemyKey);

  // Wind Wall / dash mobility softens poke slightly for Yasuo compared to immobile melees
  const isWindWallMobile = myLower === 'yasuo' || myLower === 'yone';

  if (iAmMelee && enemyIsHeavyPoke) {
    const f = isWindWallMobile ? 0.93 : 0.90;
    return {
      factor: f,
      tag: `vs ${enemyKey} (Poke)`,
      severity: 'hard',
      note: `Melee vs rango de desgaste (${enemyKey}): prioridad XP y no perder HP gratis en early`
    };
  }
  if (iAmMelee && enemyIsRanged) {
    const f = isWindWallMobile ? 0.94 : 0.91;
    return {
      factor: f,
      tag: `vs ${enemyKey} (Rango)`,
      severity: 'hard',
      note: `Desventaja de rango ante ${enemyKey}; concede últimos golpes peligrosos antes de tu spike`
    };
  }
  if (enemyIsBully && !enemyIsFree) {
    const f = (myLower === 'akali' || role === 'TOP') ? 0.92 : 0.94;
    return {
      factor: f,
      tag: `vs ${enemyKey} (Bully)`,
      severity: 'hard',
      note: `${enemyKey} ejerce fuerte control de oleada y zona; congela cerca de torre`
    };
  }
  if (enemyIsFree && !enemyIsHeavyPoke) {
    return {
      factor: 1.05,
      tag: `vs ${enemyKey} (Libre)`,
      severity: 'favorable',
      note: `Línea favorable frente a ${enemyKey}: debes castigar y superar el promedio CS`
    };
  }
  return {
    factor: 1.0,
    tag: `vs ${enemyKey}`,
    severity: 'neutral',
    note: `Matchup de habilidad equilibrado frente a ${enemyKey}`
  };
}

function getGamePhaseInfo(tSec = 0) {
  if (tSec < 95) return { key: 'PRE', label: 'Pre-ola' };
  if (tSec < 840) return { key: 'EARLY', label: 'Línea' };
  if (tSec < 1440) return { key: 'MID', label: 'Midgame' };
  return { key: 'LATE', label: 'Lategame' };
}

// Compute expected cumulative CS at an exact second considering wave spawn, phase pace, matchup, role & league
export function computeDiamondCsBenchmark({
  championName = 'Yasuo',
  position = 'MID',
  enemyLaner = '',
  gameTimeSec = 0,
  cs = 0,
  targetLeague = 'DIAMOND',
  enemyCs = null
}) {
  const tSec = Math.max(0, Number(gameTimeSec || 0));
  const myCs = Math.max(0, Number(cs || 0));
  const role = normalizeCsRole(position);
  const roleSpec = ROLE_CS_DIAMOND_BASE[role] || ROLE_CS_DIAMOND_BASE.MID;
  const cKey = normChampKey(championName).toLowerCase();
  const champFactor = CHAMP_CS_ROLE_FACTOR[cKey] ?? 1.0;
  const league = resolveCsLeagueProfile(targetLeague);
  const matchup = analyzeCsMatchup({ championName, enemyLaner, position: role });
  const phase = getGamePhaseInfo(tSec);

  const fullMin = Math.max(0.1, tSec / 60);
  const myCsPerMin = tSec >= 95 ? Number((myCs / fullMin).toFixed(1)) : 0;

  let expectedRaw = 0;
  if (tSec >= roleSpec.tStart) {
    if (role === 'SUP') {
      // Support item charges ramp linearly and cap around mid-late (~1.1-1.6 CS/m)
      const supActiveMin = Math.max(0, (tSec - roleSpec.tStart) / 60);
      const midTaper = tSec > 1200 ? 1200 / 60 - roleSpec.tStart / 60 + ((tSec - 1200) / 60) * 0.65 : supActiveMin;
      expectedRaw = midTaper * roleSpec.peakRate * league.mult;
    } else if (role === 'JGL') {
      // First full clear finishes ~3:20 (24 CS) + scuttle ~3:40 -> smooth pace afterward with late objective taper
      const s = tSec - roleSpec.tStart;
      let baseJgl = 0;
      if (tSec <= 200) {
        baseJgl = (s / 95) * 24;
      } else if (tSec <= 840) {
        baseJgl = 24 + ((tSec - 200) / 60) * 6.5;
      } else if (tSec <= 1440) {
        baseJgl = 24 + ((840 - 200) / 60) * 6.5 + ((tSec - 840) / 60) * roleSpec.peakRate;
      } else {
        baseJgl = 24 + ((840 - 200) / 60) * 6.5 + 10 * roleSpec.peakRate + ((tSec - 1440) / 60) * (roleSpec.peakRate * 0.78);
      }
      expectedRaw = baseJgl * champFactor * league.mult * matchup.factor;
    } else {
      // Realistic SR wave arrivals (~12.67 CS/min early, ~13.1 mid, slight teamfight plateau late)
      // Matchup impact is strongest in laning (0..14m) and gradually blends to macro farm after 14m
      const mStart = roleSpec.tStart;
      const earlySec = Math.max(0, Math.min(tSec, 840) - mStart);
      const midSec = Math.max(0, Math.min(tSec, 1440) - 840);
      const lateSec = Math.max(0, tSec - 1440);

      // Early lane efficiency ~0.72..0.77 of ~12.67 CS/min -> yields ~72-80 CS at 10:00 in Diamond
      const earlyAvail = (earlySec / 60) * 12.67;
      const earlyCs = earlyAvail * roleSpec.laneEff * champFactor * league.mult * matchup.factor;

      // Mid game blends matchup difficulty halfway toward macro sidelane rate
      const midMatchupBlend = 1 + (matchup.factor - 1) * 0.5;
      const midCs = (midSec / 60) * roleSpec.peakRate * 1.04 * champFactor * league.mult * midMatchupBlend;

      // Late game teamfights & 5v5 objectives taper marginal solo CS pace
      const lateMatchupBlend = 1 + (matchup.factor - 1) * 0.2;
      const lateCs = (lateSec / 60) * roleSpec.peakRate * 0.85 * champFactor * league.mult * lateMatchupBlend;

      expectedRaw = earlyCs + midCs + lateCs;
    }
  }

  const expectedCsNow = tSec >= roleSpec.tStart + 8 ? Math.max(1, Math.round(expectedRaw)) : 0;
  const expectedCsPerMin = tSec >= roleSpec.tStart + 8 ? Number((expectedCsNow / fullMin).toFixed(1)) : 0;
  const csDiff = expectedCsNow > 0 ? myCs - expectedCsNow : 0;

  // Dynamic tolerance scales smoothly with game duration (tighter early, wider late)
  const tolerance = Math.max(3, Math.round(3 + (tSec / 60) * 0.45));
  let status = 'even';
  let verdictLabel = 'EN RITMO';
  if (tSec >= roleSpec.tStart + 25 && expectedCsNow > 0) {
    if (csDiff >= tolerance) {
      status = 'ahead';
      verdictLabel = csDiff >= tolerance * 2 ? 'DOMINANDO' : 'BUEN FARM';
    } else if (csDiff <= -tolerance) {
      status = 'behind';
      verdictLabel = csDiff <= -(tolerance * 2) ? 'MUY ATRÁS' : 'POR DEBAJO';
    }
  }

  const hasEnemyCs = enemyCs !== null && enemyCs !== undefined && Number.isFinite(Number(enemyCs));
  const enemyCsNum = hasEnemyCs ? Math.max(0, Number(enemyCs)) : null;
  const vsEnemyCsDiff = hasEnemyCs ? myCs - enemyCsNum : null;

  const champDisplay = championName || 'Yasuo';
  const benchmarkLabel = `${league.short} · ${roleSpec.label}${enemyLaner ? ` ${matchup.tag}` : ` · ${champDisplay}`}`;

  return {
    championName: champDisplay,
    roleCode: role,
    roleLabel: roleSpec.label,
    enemyLaner: enemyLaner || '',
    leagueKey: league.key,
    leagueLabel: league.label,
    leagueShort: league.short,
    phaseKey: phase.key,
    phaseLabel: phase.label,
    matchupTag: matchup.tag,
    matchupSeverity: matchup.severity,
    cs: myCs,
    myCsPerMin,
    expectedCsPerMin,
    diamondCsPerMin: expectedCsPerMin || Number((roleSpec.peakRate * league.mult).toFixed(1)),
    benchmarkLabel,
    benchmarkNote: `${league.label} (${phase.label}) · ${matchup.note}`,
    expectedCsNow,
    csDiff,
    status,
    verdictLabel,
    enemyCs: enemyCsNum,
    vsEnemyCsDiff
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
    const universalPlan = getChampionSkillOrderPlan(championName, enemyLaner);
    order18 = universalPlan.order18;
    earlyRuleSummary = universalPlan.earlyRuleSummary;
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

// Pure Inventory Item Gold Sum (exact total item gold from Data Dragon, matching Blitz TAB overlay)
function calcInventoryGold(player, itemCatalog = {}) {
  const rawItems = player?.items;
  const items = Array.isArray(rawItems)
    ? rawItems
    : (rawItems && typeof rawItems === 'object' ? Object.values(rawItems) : []);

  let itemGold = 0;
  for (const it of items) {
    const id = String(it?.itemID ?? it?.id ?? '');
    const count = Math.max(1, Number(it?.count || 1));
    // Data Dragon gold.total has the full item value (whereas liveclientdata item.price is often base/combine cost)
    const ddTotal = itemCatalog?.[id]?.gold;
    const unitGold = typeof ddTotal === 'number' ? ddTotal : Number(it?.price || 0);
    itemGold += unitGold * count;
  }

  return {
    totalGold: Math.round(itemGold),
    itemGold: Math.round(itemGold),
    cs: Number(player?.scores?.creepScore || 0),
    kills: Number(player?.scores?.kills || 0),
    deaths: Number(player?.scores?.deaths || 0),
    assists: Number(player?.scores?.assists || 0)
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

export function computeTabGoldDiff({ allPlayers = [], activePlayer = null, itemCatalog = {} }) {
  if (!allPlayers.length) return null;
  const apName = activePlayer?.summonerName || '';
  const apRiotId = activePlayer?.riotId || '';
  const me = allPlayers.find(p => (apRiotId && p.riotId === apRiotId) || (apName && p.summonerName === apName)) || allPlayers[0];
  const myTeam = me?.team || 'ORDER';
  const myPos = normPosTag(me?.position);

  const allies = allPlayers.filter(p => p.team === myTeam);
  const enemies = allPlayers.filter(p => p.team !== myTeam);

  const statsOf = p => calcInventoryGold(p, itemCatalog);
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
      direction: diff > 0 ? 'me' : diff < 0 ? 'enemy' : 'even',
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
      teamDirection: myTeamGold > 0 ? 'me' : 'even',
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
    direction: goldDiff > 0 ? 'me' : goldDiff < 0 ? 'enemy' : 'even',
    itemGoldDiff,
    myTeamGold,
    enemyTeamGold,
    teamGoldDiff,
    teamAbsDiff: Math.abs(teamGoldDiff),
    teamDirection: teamGoldDiff > 0 ? 'me' : teamGoldDiff < 0 ? 'enemy' : 'even',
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

// ============================================================================
// 5. LIVE ADAPTIVE IN-GAME BUILD ENGINE (Responds to Who Gets Fed in Real Time)
// ============================================================================
function extractPlayerItemIds(player) {
  const raw = Array.isArray(player?.items)
    ? player.items
    : (player?.items && typeof player.items === 'object' ? Object.values(player.items) : []);
  return raw.map(it => String(it?.itemID ?? it?.id ?? '')).filter(Boolean);
}

// Fallbacks matching the 3 Draft Builds when ChampSelect wasn't opened before launching a match
const ADAPTIVE_DRAFT_PRESETS = {
  yasuo: {
    comp: { mode: 'comp', label: '2. Más Común', itemIds: ['3153', '3172', '6673', '3031', '6333', '3036'] },
    lane: { mode: 'lane', label: '1. Mayor Winrate', itemIds: ['6673', '3172', '3031', '3153', '6333', '3036'] },
    snowball: { mode: 'snowball', label: '3. Contra Matchup', itemIds: ['3032', '3172', '6673', '3031', '6333', '3036'] },
    offmeta: { mode: 'offmeta', label: '4. HoB · Yun Tal', itemIds: ['3032', '3172', '6673', '3031', '6333', '3036'] }
  },
  yone: {
    comp: { mode: 'comp', label: '2. Más Común', itemIds: ['3153', '3172', '6673', '3031', '6333', '3036'] },
    lane: { mode: 'lane', label: '1. Mayor Winrate', itemIds: ['6673', '3172', '3031', '3153', '6333', '3036'] },
    snowball: { mode: 'snowball', label: '3. Contra Matchup', itemIds: ['3032', '3172', '6673', '3031', '6333', '3036'] },
    offmeta: { mode: 'offmeta', label: '4. HoB · Yun Tal', itemIds: ['3032', '3172', '6673', '3031', '6333', '3036'] }
  },
  akali: {
    comp: { mode: 'comp', label: '2. Más Común', itemIds: ['3146', '3175', '4645', '3135', '3157', '3089'] },
    lane: { mode: 'lane', label: '1. Mayor Winrate', itemIds: ['3146', '3175', '6653', '3135', '3157', '3089'] },
    snowball: { mode: 'snowball', label: '3. Contra Matchup', itemIds: ['4646', '3175', '3041', '4645', '3135', '3089'] },
    offmeta: { mode: 'offmeta', label: '4. Rojas + Amarillas', itemIds: ['3146', '3175', '3041', '4645', '3135', '3089'] }
  }
};

const BOOT_ITEM_IDS = new Set([
  '3006', '3008', '3168', '3172', '3047', '3174',
  '3111', '3173', '3020', '3175', '3158', '3171', '3009', '3170', '3176'
]);
const CRIT_25_ITEM_IDS = new Set(['3032', '6673', '3031', '3036', '3033', '3046', '3094', '6676']);

function inferDraftModeFromLiveState({ myKey, ownedIdSet, activePlayer, presetMap }) {
  const keystoneId = Number(activePlayer?.fullRunes?.keystone?.id || activePlayer?.fullRunes?.generalRunes?.[0]?.id || 0);
  if (myKey === 'akali') {
    if (presetMap?.offmeta && (ownedIdSet.has('3041') || (keystoneId === 8112 && ownedIdSet.has('1082')))) {
      return 'offmeta';
    }
    if (ownedIdSet.has('6653') || ownedIdSet.has('3147')) return 'lane';
    return 'comp';
  }
  if ((myKey === 'yasuo' || myKey === 'yone') && presetMap?.offmeta && (keystoneId === 9923 || ownedIdSet.has('3032') || ownedIdSet.has('3144'))) {
    return 'offmeta';
  }
  return 'comp';
}

export function computeAdaptiveInGameBuild({
  championName = 'Yasuo',
  level = 1,
  currentGold = 0,
  myItems = [],
  allPlayers = [],
  activePlayer = null,
  itemCatalog = {},
  ddragonVersion = '16.23.1',
  draftBuildContext = null,
  allChampions = []
}) {
  const myKey = normChampKey(championName).toLowerCase();
  const apName = String(activePlayer?.summonerName || activePlayer?.riotIdGameName || '').trim().toLowerCase();
  const apRiot = String(activePlayer?.riotId || (activePlayer?.riotIdGameName && activePlayer?.riotIdTagLine ? `${activePlayer.riotIdGameName}#${activePlayer.riotIdTagLine}` : '')).trim().toLowerCase();
  const me = allPlayers.find(p => {
    const pRiot = String(p?.riotId || (p?.riotIdGameName && p?.riotIdTagLine ? `${p.riotIdGameName}#${p.riotIdTagLine}` : '')).trim().toLowerCase();
    const pSum = String(p?.summonerName || p?.riotIdGameName || '').trim().toLowerCase();
    return (apRiot && pRiot && pRiot === apRiot) || (apName && pSum && pSum === apName);
  }) || allPlayers[0] || null;
  const myTeam = me?.team || 'ORDER';
  const enemies = allPlayers.filter(p => p.team !== myTeam);

  const ownedIdSet = new Set([
    ...extractPlayerItemIds({ items: myItems }),
    ...(me ? extractPlayerItemIds(me) : [])
  ]);

  const matchedMeta = (allChampions || []).find(c =>
    c.ddKey.toLowerCase() === myKey || c.name.replace(/[^A-Za-z0-9]/g, '').toLowerCase() === myKey
  ) || null;

  const ddItem = id => {
    const k = String(id);
    const known = Object.values(ITEMS_DB).find(x => x.id === k);
    const cat = itemCatalog[k];
    if (known || cat) {
      return {
        id: k,
        name: known?.name || cat?.nameEs || cat?.nameEn || `Item ${k}`,
        gold: cat?.gold || known?.gold || 0,
        icon: known?.icon || cat?.icon || `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/${k}.png`
      };
    }
    return {
      id: k,
      name: `Item ${k}`,
      gold: 0,
      icon: `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/${k}.png`
    };
  };

  const myPos = normPosTag(me?.position) || 'MID';
  let preAdCount = 0;
  let preApCount = 0;
  for (const en of enemies) {
    const eKey = normChampKey(en?.championName);
    const eArch = ENEMY_ARCHETYPES[eKey];
    const eDmg = (eArch?.dmg && eArch.dmg !== 'MIX')
      ? eArch.dmg
      : (classifyUniversalChampion({ ddKey: eKey, name: en?.championName || eKey })?.dmg || eArch?.dmg || 'AD');
    if (eDmg === 'AP') preApCount += 1;
    else if (eDmg === 'AD') preAdCount += 1;
  }

  const isCoreWind = myKey === 'yasuo' || myKey === 'yone';
  const isCoreAkali = myKey === 'akali';
  const mirrorEnemy = enemies.find(en => normPosTag(en?.position) === myPos) || null;
  const universalPresets = getUniversalInGamePresets(matchedMeta?.ddKey || championName, itemCatalog, matchedMeta || { name: championName, ddKey: championName }, {
    position: myPos,
    enemyAdCount: preAdCount,
    enemyApCount: preApCount,
    enemyLanerDdKey: mirrorEnemy?.championName || '',
    enemyLanerName: mirrorEnemy?.championName || ''
  });
  const isApBuildUser = isCoreAkali || universalPresets?.dmgType === 'AP';
  const fallbackPresets = universalPresets?.fromLolalytics
    ? universalPresets
    : (ADAPTIVE_DRAFT_PRESETS[myKey] || universalPresets);
  const modesPool = {
    comp: draftBuildContext?.allModes?.comp || fallbackPresets.comp,
    lane: draftBuildContext?.allModes?.lane || fallbackPresets.lane,
    snowball: draftBuildContext?.allModes?.snowball || fallbackPresets.snowball
  };
  if (isCoreWind || isCoreAkali) {
    modesPool.offmeta = draftBuildContext?.allModes?.offmeta || ADAPTIVE_DRAFT_PRESETS[myKey]?.offmeta || null;
  }
  let selectedMode = universalPresets?.singleCarryMode
    ? 'comp'
    : (draftBuildContext?.explicit && modesPool[draftBuildContext.selectedMode]
        ? draftBuildContext.selectedMode
        : inferDraftModeFromLiveState({ myKey, ownedIdSet, activePlayer, presetMap: modesPool }));
  if (!modesPool[selectedMode]) selectedMode = 'comp';

  const activeDraftSpec = (draftBuildContext?.selectedMode === selectedMode && draftBuildContext?.itemIds?.length)
    ? draftBuildContext
    : modesPool[selectedMode];
  const draftModeTag = universalPresets?.singleCarryMode
    ? '1v9'
    : (selectedMode === 'offmeta'
        ? (isCoreAkali ? 'Rojas+Amarillas' : 'HoB+YunTal')
        : selectedMode === 'snowball' ? 'Vs Matchup' : selectedMode === 'lane' ? 'Mayor WR' : 'Más Común');
  const draftItemIds = Array.isArray(activeDraftSpec?.itemIds) && activeDraftSpec.itemIds.length
    ? activeDraftSpec.itemIds.map(String)
    : [...(fallbackPresets[selectedMode] || fallbackPresets.comp).itemIds];

  // Detect live fed enemy carries & team threats
  const threats = [];
  let fedApThreat = null;
  let fedAdThreat = null;
  let fedHealThreat = null;
  let fedHardCcThreat = null;
  let armorStackers = 0;

  const AP_BURST_IDS = new Set(['3041', '3089', '3100', '4645', '4646', '3152', '6655', '3118']);
  const CRIT_AD_IDS = new Set(['3031', '6676', '3032', '6672', '3094', '3046']);
  const ARMOR_IDS = new Set(['3047', '3110', '3075', '3143', '3068', '6662', '3190']);

  for (const en of enemies) {
    const k = Number(en?.scores?.kills || 0);
    const d = Number(en?.scores?.deaths || 0);
    const a = Number(en?.scores?.assists || 0);
    const lv = Number(en?.level || 1);
    const eKey = normChampKey(en?.championName);
    const arch = ENEMY_ARCHETYPES[eKey] || {};
    const eIds = extractPlayerItemIds(en);
    const itemVal = calcInventoryGold(en, itemCatalog).itemGold;
    const isFed = (k >= 4 && k - d >= 2) || k >= 6 || (itemVal >= 6800 && k >= 3);

    const hasApBurstItems = eIds.some(id => AP_BURST_IDS.has(id));
    const hasCritItems = eIds.some(id => CRIT_AD_IDS.has(id));
    if (eIds.filter(id => ARMOR_IDS.has(id)).length >= 1) armorStackers++;

    const dmgType = arch.dmg || (hasApBurstItems ? 'AP' : 'AD');
    const threatScore = k * 2.2 + a * 0.6 - d * 1.1 + itemVal / 1600 + (lv - Number(level || 1)) * 0.8;

    if (isFed && dmgType === 'AP' && (!fedApThreat || threatScore > fedApThreat.threatScore)) {
      fedApThreat = { championName: en.championName, icon: `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${eKey}.png`, kda: `${k}/${d}/${a}`, lv, threatScore };
    }
    if (isFed && (dmgType === 'AD' || hasCritItems) && (!fedAdThreat || threatScore > fedAdThreat.threatScore)) {
      fedAdThreat = { championName: en.championName, icon: `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${eKey}.png`, kda: `${k}/${d}/${a}`, lv, threatScore, hasCrit: hasCritItems };
    }
    if (((arch.heal || 0) >= 2 && (k >= 2 || itemVal >= 3000)) && (!fedHealThreat || threatScore > fedHealThreat.threatScore)) {
      fedHealThreat = { championName: en.championName, icon: `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${eKey}.png`, kda: `${k}/${d}/${a}`, lv, threatScore };
    }
    if ((arch.cc || 0) >= 2.2 && (k >= 3 || a >= 6) && (!fedHardCcThreat || threatScore > fedHardCcThreat.threatScore)) {
      fedHardCcThreat = { championName: en.championName, icon: `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${eKey}.png`, kda: `${k}/${d}/${a}`, lv, threatScore };
    }
  }

  if (fedApThreat) {
    threats.push({
      ...fedApThreat,
      tag: 'AP BURST FEDEADO',
      badgeColor: '#c084fc',
      reason: `${fedApThreat.championName} (${fedApThreat.kda}) mete mucho burst mágico: prioriza MR reactiva antes de seguir glass-cannon.`
    });
  }
  if (fedAdThreat) {
    threats.push({
      ...fedAdThreat,
      tag: fedAdThreat.hasCrit ? 'CRIT ADC FEDEADO' : 'AD FEDEADO',
      badgeColor: '#f87171',
      reason: `${fedAdThreat.championName} (${fedAdThreat.kda}) está escalando en daño físico: ajusta mitigación/armadura.`
    });
  }
  if (fedHealThreat) {
    threats.push({
      ...fedHealThreat,
      tag: 'CURACIÓN ALTA',
      badgeColor: '#34d399',
      reason: `${fedHealThreat.championName} (${fedHealThreat.kda}) sostiene demasiado: corta curaciones con 800G temprano.`
    });
  }
  if (fedHardCcThreat) {
    threats.push({
      ...fedHardCcThreat,
      tag: 'CC CRÍTICO',
      badgeColor: '#fbbf24',
      reason: `${fedHardCcThreat.championName} (${fedHardCcThreat.kda}) amenaza con lock-down: considera Fajín (1,300G).`
    });
  }

  // Construct real-time adaptive 6-item build sequence anchored to the chosen Draft Build
  const draftModePrefix = draftModeTag;
  const routeBaseDesc = activeDraftSpec?.label || `${draftModePrefix} Base`;
  let threatSuffix = '';
  let urgentComponent = null;

  const baseSix = [...draftItemIds];
  while (baseSix.length < 6) {
    const fb = fallbackPresets[selectedMode]?.itemIds || fallbackPresets.comp.itemIds;
    const nextFb = fb.find(id => !baseSix.includes(id)) || (isApBuildUser ? '3089' : '3036');
    baseSix.push(nextFb);
  }

  const slotMeta = (id, idx) => {
    if (id === '3008' || id === '3168') return { id, tag: 'BOTAS OMNIVAMP', reason: 'Grebas Glotonas: +4%–10% Omnivamp para carrilear en Mid.' };
    if (BOOT_ITEM_IDS.has(id)) return { id, tag: 'BOTAS DRAFT', reason: 'Botas del plan de Draft seleccionado.' };
    if (idx === 0) return { id, tag: `${draftModePrefix.toUpperCase()} #1`, reason: 'Primer pico elegido en tu build.' };
    if (id === '6672') return { id, tag: 'CORE MATAKRAKENS', reason: 'Spike temprano de Matakrakens para dominar trades en línea.' };
    if (id === '6676') return { id, tag: 'CRIT + LETALIDAD', reason: 'El Coleccionista: burst + ejecución <5% HP + oro extra.' };
    if (id === '6692') return { id, tag: 'CORE ECLIPSE', reason: 'Eclipse: AD + AH + Escudo cada 6s estilo Riven/AD Caster.' };
    if (id === '6610') return { id, tag: 'CIELO DESGARRADO', reason: 'Crítico garantizado + curación en cada pelea.' };
    if (id === '3071') return { id, tag: 'CUCHILLA OSCURA', reason: '-30% Armadura + 400 HP + 20 AH (AD Caster Bruiser).' };
    if (id === '2517') return { id, tag: 'OMNIVAMP + TEN.', reason: 'Hambre Infinita: +65 AD + Omnivamp + Tenacidad + Haste.' };
    if (id === '3100') return { id, tag: 'CORE LICHE', reason: 'Maldición del Liche: burst inmediato en básico + 6% MS.' };
    if (id === '3115') return { id, tag: 'NASHOR ON-HIT', reason: 'Diente de Nashor: +80 AP + 50% AS + On-Hit para resets.' };
    if (id === '3302') return { id, tag: 'TERMINUS ON-HIT', reason: 'Terminus: doble penetración + Armadura/MR acumulable.' };
    if (id === '2503') return { id, tag: 'CORE ANTORCHA', reason: 'Antorcha de Fuegoscuro: maná + quemadura + %AP.' };
    if (id === '3084') return { id, tag: 'CORAZÓN ACERO', reason: 'Corazón de Acero: +900 HP y daño colosal acumulable.' };
    if (id === '2502') return { id, tag: 'DESESPERACIÓN', reason: 'Desesperación Eterna: drenaje curativo AoE + 50 Armadura.' };
    if (id === '2501') return { id, tag: 'COTA SANGRIENTA', reason: 'Cota Sangrienta del Soberano: transforma toda tu HP en AD.' };
    if (id === '6694') return { id, tag: 'PEN ARMOR', reason: 'Rencor de Serylda: +35% Penetración + Haste + Slow.' };
    if (id === '3032') return { id, tag: 'YUN TAL 1v9', reason: 'Core Off-Meta AS + 50% Crit escalable.' };
    if (id === '4646') return { id, tag: 'TORMENTA 1v9', reason: 'Rush explosivo de movilidad y burst (+6% MS).' };
    if (id === '3041') return { id, tag: 'MEJAI 1v9', reason: 'Multiplica AP y +10% MS para carrilear solo.' };
    if (id === '3153') return { id, tag: 'CORE BORK', reason: 'Velocidad de ataque, robo de vida y %HP actual.' };
    if (id === '3146') return { id, tag: 'CORE GUNBLADE', reason: 'Sustain + spike híbrido inmediato.' };
    if (id === '6673') return { id, tag: 'CRIT + ESCUDO', reason: '50% Crítico + Salvavidas contra burst.' };
    if (id === '3031') return { id, tag: '100% CRIT', reason: 'Multiplica el daño crítico al máximo.' };
    if (id === '6653') return { id, tag: 'CORE HÍBRIDO', reason: '+300 HP y quemadura sostenida de tu ruta.' };
    if (id === '4645') return { id, tag: 'BURST <40%', reason: 'Críticos mágicos para rematar objetivos.' };
    if (id === '3135') return { id, tag: 'PENETRACIÓN', reason: '+40% Penetración mágica.' };
    if (id === '3157') return { id, tag: 'ESTASIS', reason: 'Zhonya cubre la ventana R1→R2.' };
    if (id === '3089') return { id, tag: 'ESCALADO AP', reason: '+30% AP total en late game.' };
    if (id === '6333') return { id, tag: 'ANTI-BURST', reason: '30% daño diferido ideal en peleas.' };
    if (id === '3036') return { id, tag: 'PEN ARMOR', reason: '+40% Penetración de armadura.' };
    if (id === '3033') return { id, tag: 'CORTACURAS', reason: '40% Heridas Graves + Penetración.' };
    if (id === '6665') return { id, tag: 'TANQUEO JAK', reason: 'Resistencia mixta para aguantar focus.' };
    return { id, tag: `DRAFT #${idx + 1}`, reason: `Objeto #${idx + 1} de tu build de Draft (${draftModePrefix}).` };
  };

  let slots = baseSix.slice(0, 6).map((id, idx) => slotMeta(id, idx));

  const replaceOrPivotSlot = (candidateIndices, newObj, keepIfOwnedIds = new Set()) => {
    const existingIdx = slots.findIndex(st => st.id === newObj.id);
    if (existingIdx !== -1) {
      slots[existingIdx] = { ...slots[existingIdx], tag: newObj.tag, reason: newObj.reason };
      return true;
    }
    for (const idx of candidateIndices) {
      const cur = slots[idx];
      if (!cur) continue;
      if (ownedIdSet.has(cur.id) || keepIfOwnedIds.has(cur.id) || BOOT_ITEM_IDS.has(cur.id)) continue;
      slots[idx] = newObj;
      return true;
    }
    return false;
  };

  if (isApBuildUser) {
    const bootIdx = slots.findIndex(st => BOOT_ITEM_IDS.has(st.id));
    if (bootIdx !== -1) {
      const bootsId = fedApThreat && (!fedAdThreat || fedApThreat.threatScore > fedAdThreat.threatScore + 2) && !ownedIdSet.has('3175')
        ? '3111'
        : (ownedIdSet.has('3175') ? '3175' : slots[bootIdx].id);
      slots[bootIdx] = {
        id: bootsId,
        tag: bootsId === '3111' ? 'BOTAS MR' : 'BOTAS PEN',
        reason: bootsId === '3111' ? `MR + Tenacidad ante ${fedApThreat?.championName || 'AP'}.` : 'Botas óptimas de tu build.'
      };
    }

    const coreProtect = new Set([slots[0]?.id, selectedMode === 'snowball' ? '3041' : (isCoreAkali ? '3146' : slots[1]?.id)].filter(Boolean));
    if (fedApThreat && (!fedAdThreat || fedApThreat.threatScore >= fedAdThreat.threatScore)) {
      threatSuffix = `Anti-AP (${fedApThreat.championName} ${fedApThreat.kda})`;
      replaceOrPivotSlot([2, 3, 4], {
        id: '3102',
        tag: `PIVOTE ${fedApThreat.championName.toUpperCase()}`,
        reason: `Velo protege tu build (${draftModePrefix}) frente al burst de ${fedApThreat.championName}.`
      }, coreProtect);
      if (!ownedIdSet.has('3102')) {
        urgentComponent = { id: '4632', name: 'Barrera Frondosa (1,600G MR + Escudo)', gold: 1600, reason: `Aguanta el burst mágico de ${fedApThreat.championName}.` };
      }
    } else if (fedAdThreat) {
      threatSuffix = `Anti-AD (${fedAdThreat.championName} ${fedAdThreat.kda})`;
      replaceOrPivotSlot([2, 3, 4], {
        id: '3157',
        tag: 'PIVOTE ZHONIA',
        reason: `Estasis temprana para frenar a ${fedAdThreat.championName} sin romper tu plan ${draftModePrefix}.`
      }, coreProtect);
      if (!ownedIdSet.has('3157')) {
        urgentComponent = { id: '2421', name: 'Brazalete Quebrado (Estasis)', gold: 1600, reason: `Te salva del focus de ${fedAdThreat.championName}.` };
      }
    }

    if (fedHealThreat) {
      threatSuffix = threatSuffix ? `${threatSuffix} + Cortacuras` : `Corta-Curas (${fedHealThreat.championName})`;
      replaceOrPivotSlot([4, 5, 3], {
        id: '3165',
        tag: 'CORTACURAS',
        reason: `40% Heridas Graves vs ${fedHealThreat.championName}.`
      }, coreProtect);
      if (!ownedIdSet.has('3165') && !ownedIdSet.has('3916') && !urgentComponent) {
        urgentComponent = { id: '3916', name: 'Orbe del Olvido (800G)', gold: 800, reason: `Aplica 40% Heridas Graves vs ${fedHealThreat.championName}.` };
      }
    }
  } else {
    const bootIdx = slots.findIndex(st => BOOT_ITEM_IDS.has(st.id));
    if (bootIdx !== -1 && isCoreWind) {
      const hasAsCore = ownedIdSet.has('3153') || ownedIdSet.has('3032') || slots[0]?.id === '3153' || slots[0]?.id === '3032';
      const wantSteelcaps = fedAdThreat && (!fedApThreat || fedAdThreat.threatScore > fedApThreat.threatScore + 3) && hasAsCore && !ownedIdSet.has('3172');
      const bootsId = wantSteelcaps ? '3047' : (ownedIdSet.has('3172') ? '3172' : slots[bootIdx].id);
      slots[bootIdx] = {
        id: bootsId,
        tag: bootsId === '3047' ? 'BOTAS AD' : 'BOTAS AS',
        reason: bootsId === '3047' ? `Mitiga básicos de ${fedAdThreat.championName}.` : 'Mantiene Q Cap (1.33s) de tu build de Draft.'
      };
    }

    const protectedCoreIds = new Set();
    let nonBootKept = 0;
    for (const st of slots) {
      if (BOOT_ITEM_IDS.has(st.id)) continue;
      if (nonBootKept < 3) {
        protectedCoreIds.add(st.id);
        nonBootKept++;
      }
    }
    const critSlots = slots.filter(st => CRIT_25_ITEM_IDS.has(st.id));
    if ((isCoreWind && critSlots.length <= 2) || (universalPresets?.blueprintKey === 'kraken_crit_carry' && preApCount < 4 && critSlots.length <= 4)) {
      for (const st of critSlots) protectedCoreIds.add(st.id);
    }

    if (fedHealThreat) {
      threatSuffix = `Corta-Curas (${fedHealThreat.championName})`;
      const ldrIdx = slots.findIndex(st => st.id === '3036');
      if (ldrIdx !== -1 && !ownedIdSet.has('3036')) {
        slots[ldrIdx] = {
          id: '3033',
          tag: 'CORTACURAS',
          reason: `Cambia LDR por Recordatorio Mortal (40% GW vs ${fedHealThreat.championName}).`
        };
      } else {
        replaceOrPivotSlot([5, 4, 3], {
          id: '3033',
          tag: 'CORTACURAS',
          reason: `40% Heridas Graves + Penetración vs ${fedHealThreat.championName}.`
        }, protectedCoreIds);
      }
      if (!ownedIdSet.has('3033') && !ownedIdSet.has('3123')) {
        urgentComponent = {
          id: '3123',
          name: 'Llamada del Verdugo (800G)',
          gold: 800,
          reason: `Corta 40% la curación de ${fedHealThreat.championName} (${fedHealThreat.kda}) sin frenar tu build ${draftModePrefix}.`
        };
      }
    }

    if (fedApThreat && (!fedAdThreat || fedApThreat.threatScore >= fedAdThreat.threatScore - 1)) {
      threatSuffix = threatSuffix ? `Anti-AP (${fedApThreat.championName}) + GW` : `Anti-AP (${fedApThreat.championName} ${fedApThreat.kda})`;
      const apDefId = ownedIdSet.has('3155') ? '3156' : '2504';
      replaceOrPivotSlot([4, 5, 3], {
        id: apDefId,
        tag: `ANTI-${fedApThreat.championName.toUpperCase()}`,
        reason: `Mitigación AP para proteger tu build ${draftModePrefix} ante ${fedApThreat.championName}.`
      }, protectedCoreIds);
      if (!ownedIdSet.has('2504') && !ownedIdSet.has('3156')) {
        urgentComponent = {
          id: '3155',
          name: 'Sorbohechizos (1,300G)',
          gold: 1300,
          reason: `Escudo mágico rápido contra ${fedApThreat.championName} (${fedApThreat.kda}) sin retrasar tu core.`
        };
      }
    } else if (fedAdThreat?.hasCrit) {
      threatSuffix = threatSuffix ? `${threatSuffix} + Anti-Crit` : `Anti-Crit (${fedAdThreat.championName} ${fedAdThreat.kda})`;
      replaceOrPivotSlot([4, 3, 5], {
        id: '6333',
        tag: `ANTI-${fedAdThreat.championName.toUpperCase()}`,
        reason: `+50 Armadura y 30% daño diferido frente a ${fedAdThreat.championName}.`
      }, protectedCoreIds);
      if (isCoreWind && armorStackers < 2 && !fedHealThreat) {
        replaceOrPivotSlot([5, 4], {
          id: '3143',
          tag: 'ANTI-CRIT',
          reason: `Presagio de Randuin (-30% daño crítico) vs ${fedAdThreat.championName}.`
        }, new Set([...protectedCoreIds, '6333']));
      }
    } else if (fedHardCcThreat) {
      threatSuffix = threatSuffix || `Anti-CC (${fedHardCcThreat.championName})`;
      if (!ownedIdSet.has('3139') && !ownedIdSet.has('3140') && !urgentComponent) {
        urgentComponent = {
          id: '3140',
          name: 'Fajín de Mercurio (1,300G)',
          gold: 1300,
          reason: `Limpia el CC mortal de ${fedHardCcThreat.championName} (${fedHardCcThreat.kda}).`
        };
      }
    }
  }

  const routeLabel = threatSuffix ? `${draftModePrefix} · ${threatSuffix}` : `${draftModePrefix} · Plan Draft`;

  let foundNext = false;
  const items = slots.map((s, idx) => {
    const info = ddItem(s.id);
    const owned = ownedIdSet.has(s.id)
      || (s.id === '3006' && ownedIdSet.has('3172'))
      || (s.id === '3008' && ownedIdSet.has('3168'))
      || (s.id === '3020' && ownedIdSet.has('3175'));
    const isNext = !owned && !foundNext;
    if (isNext) foundNext = true;
    return {
      slot: idx + 1,
      ...info,
      owned,
      isNext,
      pivotTag: s.tag,
      reason: s.reason
    };
  });

  const nextSlot = items.find(i => i.isNext) || items[items.length - 1];
  const goldNum = Math.round(Number(currentGold || 0));
  const nextBuy = urgentComponent
    ? {
        id: urgentComponent.id,
        name: urgentComponent.name,
        icon: ddItem(urgentComponent.id).icon,
        gold: urgentComponent.gold,
        goldNeeded: Math.max(0, urgentComponent.gold - goldNum),
        readyNow: goldNum >= urgentComponent.gold,
        reason: urgentComponent.reason,
        isUrgentPivot: true
      }
    : nextSlot
      ? {
          id: nextSlot.id,
          name: nextSlot.name,
          icon: nextSlot.icon,
          gold: nextSlot.gold,
          goldNeeded: Math.max(0, nextSlot.gold - goldNum),
          readyNow: goldNum >= nextSlot.gold,
          reason: nextSlot.reason,
          isUrgentPivot: false
        }
      : null;

  return {
    championName,
    selectedMode,
    selectedModeLabel: activeDraftSpec?.label || fallbackPresets[selectedMode]?.label || draftModePrefix,
    modeTag: draftModePrefix,
    draftBaseLabel: routeBaseDesc,
    routeLabel,
    availableModes: universalPresets?.singleCarryMode
      ? []
      : ['lane', 'comp', 'snowball', ...(modesPool.offmeta ? ['offmeta'] : [])].map(m => ({
          mode: m,
          shortTag: m === 'lane'
            ? '1. Mayor Winrate'
            : m === 'comp'
              ? '2. Más Común'
              : m === 'snowball'
                ? '3. Vs Matchup'
                : (isCoreAkali ? '4. Rojas+Amarillas' : '4. HoB · Yun Tal'),
          label: modesPool[m]?.label || m
        })),
    threats: threats.slice(0, 3),
    nextBuy,
    items
  };
}

// ============================================================================
// 6. ALLY ULT & ENEMY TAB SUMMONER/ULT COOLDOWN TRACKER
//    (Accounts for Level, Ability Haste, Summoner Haste, Runes, Items & Quests)
// ============================================================================
const SUMMONER_SPELL_CATALOG = {
  flash:    { id: 4,  key: 'flash',    name: 'Destello',      baseCd: 300, file: 'SummonerFlash.png' },
  teleport: { id: 12, key: 'teleport', name: 'Teleportación', baseCd: 360, file: 'SummonerTeleport.png' },
  ignite:   { id: 14, key: 'ignite',   name: 'Ignición',      baseCd: 180, file: 'SummonerDot.png' },
  heal:     { id: 7,  key: 'heal',     name: 'Curación',      baseCd: 240, file: 'SummonerHeal.png' },
  exhaust:  { id: 3,  key: 'exhaust',  name: 'Extenuación',   baseCd: 240, file: 'SummonerExhaust.png' },
  barrier:  { id: 21, key: 'barrier',  name: 'Barrera',       baseCd: 180, file: 'SummonerBarrier.png' },
  cleanse:  { id: 1,  key: 'cleanse',  name: 'Purificación',  baseCd: 240, file: 'SummonerBoost.png' },
  ghost:    { id: 6,  key: 'ghost',    name: 'Fantasma',      baseCd: 240, file: 'SummonerHaste.png' },
  smite:    { id: 11, key: 'smite',    name: 'Castigo',       baseCd: 90,  file: 'SummonerSmite.png' },
  snowball: { id: 32, key: 'snowball', name: 'Marca',         baseCd: 80,  file: 'SummonerSnowball.png' },
  clarity:  { id: 13, key: 'clarity',  name: 'Claridad',      baseCd: 240, file: 'SummonerMana.png' }
};

function resolveLiveSpellInfo(spellObj, level = 1, gameTimeSec = 0) {
  const raw = String(spellObj?.rawDisplayName || spellObj?.rawDescription || spellObj?.displayName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  let spec = SUMMONER_SPELL_CATALOG.flash;
  if (raw.includes('teleport') || raw.includes('teletrans')) spec = SUMMONER_SPELL_CATALOG.teleport;
  else if (raw.includes('dot') || raw.includes('ignite') || raw.includes('prender') || raw.includes('ignic')) spec = SUMMONER_SPELL_CATALOG.ignite;
  else if (raw.includes('heal') || raw.includes('curar') || raw.includes('curaci')) spec = SUMMONER_SPELL_CATALOG.heal;
  else if (raw.includes('exhaust') || raw.includes('extenuar') || raw.includes('extenua')) spec = SUMMONER_SPELL_CATALOG.exhaust;
  else if (raw.includes('barrier') || raw.includes('barrera')) spec = SUMMONER_SPELL_CATALOG.barrier;
  else if (raw.includes('boost') || raw.includes('cleanse') || raw.includes('limpiar') || raw.includes('purific')) spec = SUMMONER_SPELL_CATALOG.cleanse;
  else if (raw.includes('haste') || raw.includes('ghost') || raw.includes('fantasma')) spec = SUMMONER_SPELL_CATALOG.ghost;
  else if (raw.includes('smite') || raw.includes('aplastar') || raw.includes('castigo')) spec = SUMMONER_SPELL_CATALOG.smite;
  else if (raw.includes('snowball') || raw.includes('mark') || raw.includes('marca') || raw.includes('disporo') || raw.includes('porothrow')) spec = SUMMONER_SPELL_CATALOG.snowball;
  else if (raw.includes('mana') || raw.includes('clarity') || raw.includes('claridad')) spec = SUMMONER_SPELL_CATALOG.clarity;

  let baseCd = spec.baseCd;
  let questTag = '';
  if (spec.key === 'teleport') {
    if (gameTimeSec >= 600) {
      // Unleashed Teleport at 10:00 (scales down by level 10 -> 18+, min 240s)
      baseCd = Math.max(240, Math.round(330 - Math.max(0, Number(level || 10) - 10) * 11));
      questTag = 'TP Liberado';
    } else {
      baseCd = 360;
    }
  }
  return { ...spec, baseCd, questTag };
}

function normRuneSlug(name) {
  return String(name || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

function getPlayerRuneTreeIds(player) {
  const pId = Number(player?.runes?.primaryRuneTree?.id || 0);
  const sId = Number(player?.runes?.secondaryRuneTree?.id || 0);
  const pRaw = String(player?.runes?.primaryRuneTree?.rawDisplayName || '').toLowerCase();
  const sRaw = String(player?.runes?.secondaryRuneTree?.rawDisplayName || '').toLowerCase();
  const trees = new Set([pId, sId].filter(Boolean));
  if (pRaw.includes('8000') || sRaw.includes('8000') || pRaw.includes('precis') || sRaw.includes('precis')) trees.add(8000);
  if (pRaw.includes('8100') || sRaw.includes('8100') || pRaw.includes('domin') || sRaw.includes('domin')) trees.add(8100);
  if (pRaw.includes('8200') || sRaw.includes('8200') || pRaw.includes('sorcer') || sRaw.includes('bruj')) trees.add(8200);
  if (pRaw.includes('8300') || sRaw.includes('8300') || pRaw.includes('inspir') || sRaw.includes('inspir')) trees.add(8300);
  if (pRaw.includes('8400') || sRaw.includes('8400') || pRaw.includes('resolv') || sRaw.includes('valor')) trees.add(8400);
  return trees;
}

const ULTIMATE_HUNTER_FALLBACK = new Set([
  'karthus', 'nocturne', 'malphite', 'lux', 'shen', 'twistedfate', 'kennen',
  'fiddlesticks', 'amumu', 'qiyana', 'zed', 'ahri', 'neeko', 'syndra',
  'lissandra', 'orianna', 'viktor', 'annie', 'brand', 'zyra', 'bard',
  'rakan', 'pyke', 'katarina', 'samira', 'vi', 'jarvaniv', 'rengar', 'blitzcrank'
]);

const CASTER_ADC_COSMIC = new Set(['ezreal', 'lucian', 'varus', 'smolder', 'jhin', 'corki', 'missfortune', 'ziggs']);
const AH_SHARD_FALLBACK = new Set([
  'lulu', 'karma', 'nami', 'sona', 'janna', 'soraka', 'milio', 'seraphine',
  'renata', 'rakan', 'nautilus', 'thresh', 'blitzcrank', 'bard', 'taric',
  'zilean', 'orianna', 'syndra', 'viktor', 'azir', 'taliyah', 'hwei',
  'gragas', 'riven', 'aatrox', 'jayce', 'ksante'
]);

function resolveAutomaticPlayerRunesAndHaste({ player, isMe, activePlayer, runeMetaMap = {}, pref = {} }) {
  const slug = normRuneSlug(player?.championName);
  const pos = normPosTag(player?.position);
  const opggPos = pos === 'SUP' ? 'SUPPORT' : pos === 'JGL' ? 'JUNGLE' : pos;
  const meta = runeMetaMap?.[`${slug}:${opggPos}`] || runeMetaMap?.[slug] || null;
  const hasValidMeta = Boolean(meta && Number(meta.primaryPageId || 0) > 0);

  // 1. Exact Riot Live Client API data for activePlayer (your champion)
  if (isMe && Array.isArray(activePlayer?.fullRunes?.generalRunes) && activePlayer.fullRunes.generalRunes.length) {
    const genIds = new Set(activePlayer.fullRunes.generalRunes.map(r => Number(r?.id || 0)).filter(Boolean));
    const statIds = new Set((activePlayer.fullRunes.statRunes || []).map(r => Number(r?.id || 0)).filter(Boolean));
    const exactClientAH = Number.isFinite(Number(activePlayer?.championStats?.abilityHaste))
      ? Math.round(Number(activePlayer.championStats.abilityHaste))
      : null;

    return {
      cosmicInsight: typeof pref.cosmicInsight === 'boolean' ? pref.cosmicInsight : genIds.has(8347),
      ultimateHunter: typeof pref.ultimateHunter === 'boolean' ? pref.ultimateHunter : genIds.has(8106),
      transcendence: typeof pref.transcendence === 'boolean' ? pref.transcendence : genIds.has(8210),
      legendHaste: genIds.has(9105),
      ahShard: typeof pref.ahShard === 'boolean' ? pref.ahShard : statIds.has(5007),
      exactClientAH,
      runeSource: 'exact'
    };
  }

  // 2. Automatic resolution for all other 9 players: live trees/keystone + OP.GG Champion Meta
  const trees = getPlayerRuneTreeIds(player);
  const keystoneId = Number(player?.runes?.keystone?.id || 0);
  const metaHasTree = id => hasValidMeta && (Number(meta.primaryPageId) === id || Number(meta.secondaryPageId) === id);

  let autoCosmic = false;
  if (trees.has(8300)) {
    if (metaHasTree(8300)) {
      autoCosmic = Boolean(meta.cosmicInsight);
    } else {
      autoCosmic = pos === 'SUP' || pos === 'JGL'
        || (pos === 'MID' && [8214, 8229, 8351, 8369].includes(keystoneId))
        || (pos === 'ADC' && CASTER_ADC_COSMIC.has(slug));
    }
  }

  let autoUltHunter = false;
  if (trees.has(8100)) {
    if (metaHasTree(8100)) {
      autoUltHunter = Boolean(meta.ultimateHunter);
    } else {
      autoUltHunter = ULTIMATE_HUNTER_FALLBACK.has(slug);
    }
  }

  let autoTranscendence = false;
  if (trees.has(8200)) {
    if (metaHasTree(8200)) {
      autoTranscendence = Boolean(meta.transcendence);
    } else {
      autoTranscendence = pos === 'SUP' || pos === 'MID' || [8214, 8229, 8230].includes(keystoneId);
    }
  }

  const autoAhShard = hasValidMeta ? Boolean(meta.ahShard) : AH_SHARD_FALLBACK.has(slug);
  const autoLegendHaste = Boolean(trees.has(8000) && metaHasTree(8000) && meta.legendHaste);

  return {
    cosmicInsight: typeof pref.cosmicInsight === 'boolean' ? pref.cosmicInsight : autoCosmic,
    ultimateHunter: typeof pref.ultimateHunter === 'boolean' ? pref.ultimateHunter : autoUltHunter,
    transcendence: typeof pref.transcendence === 'boolean' ? pref.transcendence : autoTranscendence,
    legendHaste: autoLegendHaste,
    ahShard: typeof pref.ahShard === 'boolean' ? pref.ahShard : autoAhShard,
    exactClientAH: null,
    runeSource: hasValidMeta ? 'opgg' : 'auto'
  };
}

export function computeLiveCooldownBoard({
  allPlayers = [],
  activePlayer = null,
  events = [],
  gameTimeSec = 0,
  itemCatalog = {},
  champUltCds = {},
  ddragonVersion = '16.23.1',
  cooldownState = {},
  runeMetaMap = {},
  skipDragons = false
}) {
  if (!allPlayers.length) return null;
  const nowMs = Date.now();
  const apName = activePlayer?.summonerName || '';
  const apRiot = activePlayer?.riotId || '';
  const me = allPlayers.find(p => (apRiot && p.riotId === apRiot) || (apName && p.summonerName === apName)) || allPlayers[0];
  const myTeam = me?.team || 'ORDER';

  // Count Cloud (Air) Dragons killed per team from live events (skipped on Map 12 ARAM/Mayhem)
  const cloudByTeam = { ORDER: 0, CHAOS: 0 };
  if (!skipDragons && Array.isArray(events) && events.length) {
    const playerTeamByName = new Map(allPlayers.map(p => [String(p.summonerName || '').toLowerCase(), p.team]));
    for (const ev of events) {
      if (ev?.EventName === 'DragonKill' && String(ev?.DragonType || '').toLowerCase() === 'air') {
        const killerTeam = playerTeamByName.get(String(ev.KillerName || '').toLowerCase());
        if (killerTeam) cloudByTeam[killerTeam] = (cloudByTeam[killerTeam] || 0) + 1;
      }
    }
  }

  const activeTimers = cooldownState?.activeTimers || {};
  const runePrefs = cooldownState?.runePrefs || {};

  const buildUnit = (p, isEnemy) => {
    const cKey = normChampKey(p.championName, p.rawChampionName);
    const lv = Math.max(1, Number(p.level || 1));
    const playerKey = `${isEnemy ? 'E' : 'A'}:${cKey || p.summonerName}`;
    const itemIds = extractPlayerItemIds(p);
    const hasT3Lucidity = itemIds.includes('3171');
    const hasT2Lucidity = itemIds.includes('3158');

    let itemAH = 0;
    let itemSumHaste = 0;
    let itemUltHaste = 0;
    for (const id of itemIds) {
      const cat = itemCatalog[id];
      if (cat) {
        itemAH += Number(cat.ah || 0);
        itemSumHaste += Number(cat.sumHaste || 0);
        itemUltHaste += Number(cat.ultHaste || 0);
      }
      if (id === '3158' && !cat?.sumHaste) itemSumHaste += 10;
      if (id === '3171' && !cat?.sumHaste) itemSumHaste += 20;
      if (id === '3118' && !cat?.ultHaste) itemUltHaste += 20;
      if (id === '3073' && !cat?.ultHaste) itemUltHaste += 30;
    }

    const pref = runePrefs[playerKey] || {};
    const autoRunes = resolveAutomaticPlayerRunesAndHaste({
      player: p,
      isMe: p === me,
      activePlayer,
      runeMetaMap,
      pref
    });
    const { cosmicInsight, ultimateHunter, transcendence, legendHaste, ahShard, exactClientAH, runeSource } = autoRunes;

    const sumRuneHaste = cosmicInsight ? 18 : 0;
    const totalSumHaste = itemSumHaste + sumRuneHaste;

    const takedowns = Number(p.scores?.kills || 0) + Number(p.scores?.assists || 0);
    const uhStacks = ultimateHunter ? Math.min(5, Math.max(1, Math.ceil(takedowns / 2))) : 0;
    const runeUltHaste = ultimateHunter ? (6 + uhStacks * 5) : 0;
    const transcendenceAH = transcendence ? (lv >= 8 ? 10 : lv >= 5 ? 5 : 0) : 0;
    const shardAH = ahShard ? 8 : 0;
    const cloudStacks = cloudByTeam[p.team] || 0;
    const cloudUltHaste = cloudStacks * 7;

    const computedAH = itemAH + transcendenceAH + shardAH;
    const totalAH = exactClientAH !== null ? exactClientAH : computedAH;
    const totalUltHaste = totalAH + itemUltHaste + runeUltHaste + cloudUltHaste;

    const ultRank = lv >= 16 ? 3 : lv >= 11 ? 2 : lv >= 6 ? 1 : 0;
    const ultArray = champUltCds[cKey.toLowerCase()] || champUltCds[String(p.championName || '').toLowerCase()] || [110, 90, 70];
    const baseUltCd = ultArray[Math.max(0, ultRank - 1)] || ultArray[0] || 100;
    const effectiveUltCd = Math.max(4, Math.round(baseUltCd * (100 / (100 + totalUltHaste))));

    const timerState = key => {
      const t = activeTimers[key];
      if (!t || !t.expiresAtMs) return { active: false, remainingSec: 0, expiresAtMs: 0, durationSec: 0 };
      const rem = Math.max(0, Math.ceil((t.expiresAtMs - nowMs) / 1000));
      return rem > 0
        ? { active: true, remainingSec: rem, expiresAtMs: t.expiresAtMs, durationSec: t.durationSec }
        : { active: false, remainingSec: 0, expiresAtMs: 0, durationSec: 0 };
    };

    const sp1 = resolveLiveSpellInfo(p.summonerSpells?.summonerSpellOne, lv, gameTimeSec);
    const sp2 = resolveLiveSpellInfo(p.summonerSpells?.summonerSpellTwo, lv, gameTimeSec);
    const sp1Cd = Math.max(10, Math.round(sp1.baseCd * (100 / (100 + totalSumHaste))));
    const sp2Cd = Math.max(10, Math.round(sp2.baseCd * (100 / (100 + totalSumHaste))));

    const dKey = `${playerKey}:D`;
    const fKey = `${playerKey}:F`;
    const rKey = `${playerKey}:R`;

    const quests = [];
    if (gameTimeSec >= 600 && (sp1.key === 'teleport' || sp2.key === 'teleport')) quests.push('TP Liberado');
    if (hasT3Lucidity) quests.push('Botas T3 (+20 SH)');
    else if (hasT2Lucidity) quests.push('Lucidez (+10 SH)');
    if (lv > 18) quests.push(`Misión Top Nv.${lv}`);
    if (cloudStacks > 0) quests.push(`Nube ×${cloudStacks}`);

    const autoRuneTags = [];
    if (cosmicInsight) autoRuneTags.push('Persp (+18 SH)');
    if (ultimateHunter) autoRuneTags.push(`CazR ×${uhStacks} (+${runeUltHaste} UH)`);
    if (transcendence && transcendenceAH > 0) autoRuneTags.push(`Trasc (+${transcendenceAH} AH)`);
    if (ahShard) autoRuneTags.push('+8 AH');
    if (legendHaste) autoRuneTags.push('Leyenda AH');

    return {
      playerKey,
      isMe: p === me,
      isEnemy,
      championName: p.championName,
      champKey: cKey,
      champIcon: `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${cKey}.png`,
      position: normPosTag(p.position) || 'FLEX',
      level: lv,
      ultUnlocked: ultRank > 0,
      ultRank,
      baseUltCd,
      effectiveUltCd,
      totalAH,
      totalUltHaste,
      totalSumHaste,
      quests,
      runeSource,
      autoRuneTags,
      runes: { cosmicInsight, ultimateHunter, transcendence, legendHaste, ahShard, uhStacks, runeUltHaste, transcendenceAH, shardAH },
      ult: {
        timerKey: rKey,
        unlocked: ultRank > 0,
        cdSec: effectiveUltCd,
        icon: `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${cKey}.png`,
        ...timerState(rKey)
      },
      spellD: {
        timerKey: dKey,
        slot: 'D',
        name: sp1.name,
        icon: `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/spell/${sp1.file}`,
        cdSec: sp1Cd,
        ...timerState(dKey)
      },
      spellF: {
        timerKey: fKey,
        slot: 'F',
        name: sp2.name,
        icon: `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/spell/${sp2.file}`,
        cdSec: sp2Cd,
        ...timerState(fKey)
      }
    };
  };

  const ROLE_IDX = { TOP: 0, JGL: 1, MID: 2, ADC: 3, SUP: 4, FLEX: 5 };
  const sortUnits = arr => [...arr].sort((a, b) => (ROLE_IDX[a.position] ?? 5) - (ROLE_IDX[b.position] ?? 5));

  const allies = sortUnits(allPlayers.filter(p => p.team === myTeam).map(p => buildUnit(p, false)));
  const enemies = sortUnits(allPlayers.filter(p => p.team !== myTeam).map(p => buildUnit(p, true)));

  return {
    gameTimeSec: Math.round(Number(gameTimeSec || 0)),
    allies,
    enemies,
    allyTeammateUlts: allies.filter(a => !a.isMe)
  };
}

// Simulated Live Data Helper for Previewing Adaptive Build & TAB Cooldown Trackers Offline
export function buildSimulatedInGamePreviewData({ championName = 'Yasuo', enemyLaner = 'Jax', gameTimeSec = 980, itemCatalog = {}, champUltCds = {}, cooldownState = {}, runeMetaMap = {}, draftBuildContext = null }) {
  const simPlayers = [
    { team: 'ORDER', position: 'TOP', championName: 'Ornn', level: 11, summonerName: 'OrnnTop', riotId: 'OrnnTop#EUW', scores: { kills: 2, deaths: 2, assists: 5, creepScore: 140 }, items: [{ itemID: 3068 }, { itemID: 3111 }], runes: { primaryRuneTree: { id: 8400 }, secondaryRuneTree: { id: 8300 } }, summonerSpells: { summonerSpellOne: { rawDisplayName: 'SummonerTeleport' }, summonerSpellTwo: { rawDisplayName: 'SummonerFlash' } } },
    { team: 'ORDER', position: 'JGL', championName: 'Diana', level: 10, summonerName: 'DianaJgl', riotId: 'DianaJgl#EUW', scores: { kills: 4, deaths: 3, assists: 6, creepScore: 120 }, items: [{ itemID: 3152 }, { itemID: 3020 }], runes: { primaryRuneTree: { id: 8100 }, secondaryRuneTree: { id: 8200 } }, summonerSpells: { summonerSpellOne: { rawDisplayName: 'SummonerSmite' }, summonerSpellTwo: { rawDisplayName: 'SummonerFlash' } } },
    { team: 'ORDER', position: 'MIDDLE', championName: championName || 'Yasuo', level: 12, summonerName: 'MidCarry', riotId: 'MidCarry#EUW', scores: { kills: 5, deaths: 2, assists: 3, creepScore: 162 }, items: [{ itemID: 3153 }, { itemID: 3006 }], runes: { primaryRuneTree: { id: 8000 }, secondaryRuneTree: { id: 8400 } }, summonerSpells: { summonerSpellOne: { rawDisplayName: 'SummonerDot' }, summonerSpellTwo: { rawDisplayName: 'SummonerFlash' } } },
    { team: 'ORDER', position: 'BOTTOM', championName: 'Jinx', level: 10, summonerName: 'JinxBot', riotId: 'JinxBot#EUW', scores: { kills: 3, deaths: 4, assists: 4, creepScore: 148 }, items: [{ itemID: 3032 }, { itemID: 3006 }], runes: { primaryRuneTree: { id: 8000 }, secondaryRuneTree: { id: 8300 } }, summonerSpells: { summonerSpellOne: { rawDisplayName: 'SummonerBarrier' }, summonerSpellTwo: { rawDisplayName: 'SummonerFlash' } } },
    { team: 'ORDER', position: 'UTILITY', championName: 'Nautilus', level: 8, summonerName: 'NautSup', riotId: 'NautSup#EUW', scores: { kills: 0, deaths: 3, assists: 11, creepScore: 22 }, items: [{ itemID: 3158 }, { itemID: 3190 }], runes: { primaryRuneTree: { id: 8400 }, secondaryRuneTree: { id: 8300 } }, summonerSpells: { summonerSpellOne: { rawDisplayName: 'SummonerDot' }, summonerSpellTwo: { rawDisplayName: 'SummonerFlash' } } },

    { team: 'CHAOS', position: 'TOP', championName: enemyLaner || 'Aatrox', level: 12, summonerName: 'EnemyTop', riotId: 'EnemyTop#EUW', scores: { kills: 5, deaths: 2, assists: 2, creepScore: 155 }, items: [{ itemID: 6692 }, { itemID: 3047 }], runes: { primaryRuneTree: { id: 8000 }, secondaryRuneTree: { id: 8400 } }, summonerSpells: { summonerSpellOne: { rawDisplayName: 'SummonerTeleport' }, summonerSpellTwo: { rawDisplayName: 'SummonerFlash' } } },
    { team: 'CHAOS', position: 'JUNGLE', championName: 'Evelynn', level: 12, summonerName: 'EveFed', riotId: 'EveFed#EUW', scores: { kills: 8, deaths: 1, assists: 4, creepScore: 138 }, items: [{ itemID: 3100 }, { itemID: 3041 }, { itemID: 3020 }], runes: { primaryRuneTree: { id: 8100 }, secondaryRuneTree: { id: 8200 } }, summonerSpells: { summonerSpellOne: { rawDisplayName: 'SummonerSmite' }, summonerSpellTwo: { rawDisplayName: 'SummonerFlash' } } },
    { team: 'CHAOS', position: 'MIDDLE', championName: 'Syndra', level: 11, summonerName: 'SyndraMid', riotId: 'SyndraMid#EUW', scores: { kills: 3, deaths: 4, assists: 3, creepScore: 144 }, items: [{ itemID: 6655 }, { itemID: 3158 }], runes: { primaryRuneTree: { id: 8200 }, secondaryRuneTree: { id: 8300 } }, summonerSpells: { summonerSpellOne: { rawDisplayName: 'SummonerTeleport' }, summonerSpellTwo: { rawDisplayName: 'SummonerFlash' } } },
    { team: 'CHAOS', position: 'BOTTOM', championName: 'Jinx', level: 11, summonerName: 'JinxEnemy', riotId: 'JinxEnemy#EUW', scores: { kills: 6, deaths: 2, assists: 3, creepScore: 168 }, items: [{ itemID: 3031 }, { itemID: 3006 }], runes: { primaryRuneTree: { id: 8000 }, secondaryRuneTree: { id: 8300 } }, summonerSpells: { summonerSpellOne: { rawDisplayName: 'SummonerHeal' }, summonerSpellTwo: { rawDisplayName: 'SummonerFlash' } } },
    { team: 'CHAOS', position: 'UTILITY', championName: 'Lulu', level: 9, summonerName: 'LuluSup', riotId: 'LuluSup#EUW', scores: { kills: 1, deaths: 3, assists: 10, creepScore: 18 }, items: [{ itemID: 3171 }, { itemID: 3504 }], runes: { primaryRuneTree: { id: 8200 }, secondaryRuneTree: { id: 8300 } }, summonerSpells: { summonerSpellOne: { rawDisplayName: 'SummonerExhaust' }, summonerSpellTwo: { rawDisplayName: 'SummonerFlash' } } }
  ];

  const simActive = {
    riotId: 'MidCarry#EUW',
    summonerName: 'MidCarry',
    level: 12,
    currentGold: 1380,
    championStats: { abilityHaste: 0 },
    fullRunes: {
      generalRunes: [{ id: 8008 }, { id: 9111 }, { id: 9104 }, { id: 8299 }, { id: 8473 }, { id: 8242 }],
      statRunes: [{ id: 5005 }, { id: 5008 }, { id: 5001 }]
    }
  };
  const simMode = draftBuildContext?.selectedMode || 'comp';
  const simKeyLower = normChampKey(championName).toLowerCase();
  if (simMode === 'snowball') {
    simPlayers[2].items = simKeyLower === 'akali' ? [{ itemID: 4646 }, { itemID: 3020 }] : [{ itemID: 3032 }, { itemID: 3006 }];
  } else if (simMode === 'lane' && simKeyLower !== 'akali') {
    simPlayers[2].items = [{ itemID: 6673 }, { itemID: 3006 }];
  } else if (simKeyLower === 'akali') {
    simPlayers[2].items = [{ itemID: 3146 }, { itemID: 3020 }];
  }

  const adaptiveBuild = computeAdaptiveInGameBuild({
    championName,
    level: 12,
    currentGold: 1380,
    myItems: simPlayers[2].items,
    allPlayers: simPlayers,
    activePlayer: simActive,
    itemCatalog,
    draftBuildContext
  });
  const cooldownBoard = computeLiveCooldownBoard({
    allPlayers: simPlayers,
    activePlayer: simActive,
    events: [{ EventName: 'DragonKill', DragonType: 'Air', KillerName: 'EveFed' }],
    gameTimeSec,
    itemCatalog,
    champUltCds,
    cooldownState,
    runeMetaMap
  });
  return { adaptiveBuild, cooldownBoard };
}
