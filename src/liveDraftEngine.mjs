// Real-Time 0.0–10.0 Champion Pool Scoring Engine (Yasuo / Yone / Akali)
// Evaluates Position (MID/TOP), Blind vs Counter Pick, Ally Knockups & AD/AP Mix, Enemy Counters/CC/Healing,
// and Outputs Exact LoLMath 26.23 Mathematical Build + Dynamic Pivots + Runes + Summoner Spells + Riot ItemSet JSON

import { ITEMS_DB, CHAMPIONS_MATH, ENEMY_ARCHETYPES } from './lolMathData.mjs';
import { resolveSpell } from './opggClient.mjs';
import { CANONICAL_ROLES, normalizeRoleCode, predictTeamRoles } from './rolePredictor.mjs';

// Reliable Ally Knockup Champions for Yasuo R (Last Breath)
const ALLY_KNOCKUPS = {
  Diana: 1.5, Gragas: 1.4, Malphite: 1.6, Nautilus: 1.3, Alistar: 1.4,
  Rakan: 1.3, Wukong: 1.4, JarvanIV: 1.3, Zac: 1.4, Yone: 1.3,
  Vi: 1.1, LeeSin: 0.9, Ornn: 1.2, Rell: 1.2, Janna: 0.8,
  Nami: 0.9, Thresh: 0.7, Blitzcrank: 0.8, Pyke: 0.6, Chogath: 0.9,
  Sion: 0.9, Aatrox: 0.7, XinZhao: 0.8, Lulu: 0.7, Braum: 0.9,
  Poppy: 0.6, KSante: 0.8, Ksante: 0.8, Galio: 1.1, Reksai: 0.8,
  Velkoz: 0.6, Zyra: 0.7, Taliyah: 0.8
};

// Enemy Key Projectiles neutralized by Yasuo's Wind Wall (W)
const WINDWALL_VALUE_ENEMIES = new Set([
  'Ornn', 'Nami', 'Renata', 'MissFortune', 'TwistedFate', 'Ahri', 'Syndra',
  'Ashe', 'Varus', 'Ezreal', 'Caitlyn', 'Smolder', 'Hwei', 'Lillia',
  'Maokai', 'Braum', 'Seraphine', 'Sejuani', 'Jinx', 'Draven', 'Lucian'
]);

// Anti-Dash / Point-and-Click Lockdowns
const HARD_ANTI_DASH = new Set([
  'Vex', 'Poppy', 'Taliyah', 'Cassiopeia', 'Lissandra', 'Malzahar',
  'Pantheon', 'Annie', 'Rammus', 'Renekton'
]);

// True Sight / Reveal Champions that counter Akali's W Shroud
const TRUE_SIGHT_REVEAL = new Set([
  'LeeSin', 'TwistedFate', 'Kled', 'Karma', 'Rengar', 'Lulu', 'Caitlyn', 'Morgana', 'Fiddlesticks'
]);

// Auto-Attack Heavy Champions punished hard by Akali's W Shroud
const AA_RELIANT_ENEMIES = new Set([
  'Jax', 'Camille', 'Tryndamere', 'Irelia', 'Vayne', 'Kayle', 'Gwen',
  'Yone', 'Yasuo', 'MasterYi', 'Kindred', 'Jinx', 'Twitch', 'Tristana', 'Fiora'
]);

// Direct Lane Matchup Modifiers (-2.0 to +2.0) for MID and TOP
const LANE_MATCHUPS = {
  yasuo: {
    // Hard counters (- pts)
    Renekton: -2.0, Pantheon: -1.8, Jax: -1.6, Vex: -1.5, Lissandra: -1.3,
    Malzahar: -1.1, Annie: -1.2, Darius: -1.6, Sett: -1.5, Riven: -1.3,
    Malphite: -1.4, Cassiopeia: -1.2,Leblanc: -0.9, Akali: -0.7, Rumble: -1.2,
    // Favorable / Skill+ (+ pts)
    Orianna: 0.8, Viktor: 0.7, Syndra: 0.7, Ahri: 1.1, TwistedFate: 1.4,
    Lux: 1.5, Xerath: 1.5, Veigar: 1.4, Hwei: 1.0, Katarina: 1.3,
    Gnar: 1.3, Kayle: 1.2, Vayne: 1.1, Irelia: 0.4, Sylas: 0.5, Yone: 0.4
  },
  yone: {
    // Hard counters (- pts)
    Renekton: -1.8, Pantheon: -1.5,Jax: -1.3, Vex: -1.3,Leblanc: -1.2,
    Akali: -1.1, Cassiopeia: -1.1, Sett: -1.2, Darius: -1.2, Irelia: -0.9,
    // Favorable (+ pts)
    Orianna: 1.0, Viktor: 1.0, AurelionSol: 1.6, Kassadin: 1.5, Veigar: 1.4,
    Lux: 1.3, Hwei: 1.1, Sion: 1.4, Ornn: 1.2, Mundo: 1.3, DrMundo: 1.3,
    Lissandra: 0.6, Zoe: 1.2, Syndra: 0.7, Kayle: 1.3, Aatrox: 0.8
  },
  akali: {
    // Hard counters (- pts)
    Galio: -1.8, Vex: -1.5, Pantheon: -1.3, Malzahar: -1.2, Lissandra: -1.1,
    LeeSin: -0.9, TwistedFate: -0.8, Kled: -1.4, Leblanc: -0.8,Jayce: -0.7,
    // Favorable (+ pts)
    Yasuo: 0.9, Yone: 1.2, Jax: 1.3, Gwen: 1.2, Camille: 1.1, Tryndamere: 1.5,
    Kayle: 1.5, Katarina: 1.2, Sylas: 0.8, Zed: 0.9, Ambessa: 0.9,
    Viktor: 0.7, Orianna: 0.6, Azir: 0.9, Irelia: 1.0, Qiyana: 0.9
  }
};

function normKey(champ) {
  if (typeof champ === 'string') return champ.replace(/[^A-Za-z]/g, '');
  return String(champ?.ddKey || champ?.name || '').replace(/[^A-Za-z]/g, '');
}

function inferChampDamageType(champ, allChampions) {
  const k = normKey(champ);
  if (!k) return null;
  const arch = ENEMY_ARCHETYPES[k];
  if (arch) return arch.dmg; // 'AD' | 'AP' | 'MIX'
  const dd = (allChampions || []).find(c => c.ddKey.toLowerCase() === k.toLowerCase() || c.name.toLowerCase() === String(champ.name || '').toLowerCase());
  const tags = dd?.tags || [];
  if (tags.includes('Mage')) return 'AP';
  if (tags.includes('Marksman') || tags.includes('Fighter') || tags.includes('Assassin')) {
    return (dd?.info?.magic || 0) >= 7 ? 'AP' : 'AD';
  }
  if (tags.includes('Tank') || tags.includes('Support')) return 'AP';
  return 'AD';
}

function clampScore(v) {
  return Math.max(1.0, Math.min(9.9, Number(v.toFixed(1))));
}

// Role-filtered hard counters for core pool & class archetypes for Ban Recommendations
const ROLE_BAN_PRIORITY = {
  yasuo: {
    MID: ['Vex', 'Pantheon', 'Annie', 'Lissandra', 'Malzahar', 'Leblanc', 'Renekton', 'Akali', 'Cassiopeia'],
    TOP: ['Renekton', 'Jax', 'Pantheon', 'Darius', 'Sett', 'Malphite', 'Riven', 'Vex'],
    ADC: ['Draven', 'Samira', 'Nilah', 'Nautilus', 'Pantheon', 'Caitlyn']
  },
  yone: {
    MID: ['Vex', 'Akali', 'Pantheon', 'Leblanc', 'Irelia', 'Cassiopeia', 'Renekton', 'Yasuo'],
    TOP: ['Renekton', 'Jax', 'Pantheon', 'Darius', 'Sett', 'Irelia', 'Akali'],
    ADC: ['Caitlyn', 'Draven', 'Tristana', 'Nautilus']
  },
  akali: {
    MID: ['Galio', 'Vex', 'Malzahar', 'Lissandra', 'Pantheon', 'TwistedFate', 'Leblanc', 'Annie'],
    TOP: ['Galio', 'Pantheon', 'Kled', 'Jayce', 'Renekton', 'Malzahar', 'Darius'],
    ADC: ['Caitlyn', 'Lulu', 'Janna', 'Nautilus']
  }
};

const BAN_REASONS_ES = {
  Vex: 'Pasiva corta todos tus dashes + fear instantáneo en trade.',
  Pantheon: 'Stun point-and-click (W) + escudo bloquea burst en Nv.1–6.',
  Renekton: 'W rompe escudos (pasiva Yasuo) y te borra en all-in temprano.',
  Jax: 'E bloquea básicos/Q y te outscalea en sidelane 1v1.',
  Lissandra: 'W + R point-and-click anulan tu movilidad en ganks y teamfights.',
  Malzahar: 'Supresión R te obliga a gastar 1,300G en QSS y frena tu snowball.',
  Annie: 'Stun instantáneo + burst imposible de esquivar con W.',
  Galio: 'MR gratis + W taunt en área y R global cortan tu kill pressure.',
  Darius: 'Castiga cuerpo a cuerpo desde Nv.1 y corta oleadas en Top.',
  Sett: 'Gana el all-in temprano cuerpo a cuerpo con W escudo verdadero.',
  Leblanc: 'Demasiada movilidad y burst antes de que cierres 1.er ítem.',
  Akali: 'W humo anula tus Q/básicos en trade corto y te burstee a Nv.6.',
  Kled: 'Su Q/E revelan sigilo (True Sight) dentro de tu W.',
  TwistedFate: 'R revela tu W y su tarjeta dorada fija tu caída en sidelane.',
  Cassiopeia: 'W miasma desactiva todos tus dashes en el suelo.',
  Irelia: 'Te supera en trade de oleada con stacks y movilidad por minions.',
  Malphite: 'Stackea armadura barata y arruina composiciones pesadas en AD.',
  Jayce: 'Abusa de rango + martillo en niveles 1–5 en calle larga.'
};

const SOLO_META_OP_BANS = [
  { key: 'Mel', tag: 'META OP S+', reason: 'Refleja proyectiles/ults y domina prioridad en Mid/Sup.' },
  { key: 'Ambessa', tag: 'META S+', reason: 'Movilidad infinita en sidelane y teamfight, pick muy disputado.' },
  { key: 'Viktor', tag: 'META MID', reason: 'Control total de oleada post-mejora y burst seguro en late.' },
  { key: 'Viego', tag: 'META JGL', reason: 'Snowball descontrolado por resets en escaramuzas de Esmeralda/Diamante.' },
  { key: 'Lulu', tag: 'ANTI-CARRY', reason: 'Polimorfia + R anulan asesinos/skirmishers al lanzarse.' },
  { key: 'Skarner', tag: 'META JGL', reason: 'Demasiado aguante, ganks por muro y pick asegurado con R.' },
  { key: 'Syndra', tag: 'META MID', reason: 'Prio constante de línea y ejecución en carry sin margen de error.' },
  { key: 'Caitlyn', tag: 'META BOT', reason: 'Castiga placas temprano y controla zonas con trampas.' },
  { key: 'Aurora', tag: 'FLEX META', reason: 'Flex peligroso Mid/Top con burst + movilidad en R.' },
  { key: 'Graves', tag: 'CARRY JGL', reason: 'Invade fuerte y escala rápido en SoloQ desorganizado.' },
  { key: 'Darius', tag: 'STOMP TOP', reason: 'Snowball brutal en Top si consigue mínima ventaja early.' }
];

function buildBanRecommendations({
  intendedChamp,
  position,
  activeAllies = [],
  activeEnemies = [],
  bannedKeys = new Set(),
  pickedKeys = new Set(),
  allyAd = 0,
  allyAp = 0,
  allyKnockups = [],
  allChampions = []
}) {
  const unavailable = new Set([...bannedKeys, ...pickedKeys].map(x => String(x || '').toLowerCase()));
  const pos = ['MID', 'TOP', 'ADC'].includes(String(position || '').toUpperCase())
    ? String(position).toUpperCase()
    : 'MID';

  const findDd = k => (allChampions || []).find(c =>
    c.ddKey.toLowerCase() === String(k || '').toLowerCase()
    || c.name.toLowerCase() === String(k || '').toLowerCase()
  );

  const intendedKey = String(intendedChamp?.ddKey || intendedChamp?.name || '').toLowerCase();
  const forMyPick = [];
  const usedBanKeys = new Set();

  // 1. Direct counters against intended pick
  let counterList = ROLE_BAN_PRIORITY[intendedKey]?.[pos] || ROLE_BAN_PRIORITY[intendedKey]?.MID || [];
  if (!counterList.length) {
    // Fallback by archetype / tags for non-pool champions
    const ddIntended = findDd(intendedChamp?.ddKey || intendedChamp?.name);
    const tags = ddIntended?.tags || [];
    if (tags.includes('Assassin')) counterList = ['Lissandra', 'Malzahar', 'Pantheon', 'Lulu', 'Poppy'];
    else if (tags.includes('Marksman')) counterList = ['Draven', 'Caitlyn', 'Nautilus', 'Blitzcrank', 'Yasuo'];
    else if (tags.includes('Mage')) counterList = ['Yasuo', 'Irelia', 'Fizz', 'Kassadin', 'Naafiri'];
    else counterList = ['Vex', 'Pantheon', 'Renekton', 'Jax', 'Fiora'];
  }

  for (const ck of counterList) {
    const dd = findDd(ck);
    if (!dd) continue;
    const norm = dd.ddKey.replace(/[^A-Za-z]/g, '').toLowerCase();
    if (unavailable.has(norm) || usedBanKeys.has(norm)) continue;
    usedBanKeys.add(norm);
    const mod = LANE_MATCHUPS[intendedKey]?.[dd.ddKey];
    const severity = (mod !== undefined && mod <= -1.4) || forMyPick.length < 2 ? 'COUNTER DURO' : 'COUNTER';
    forMyPick.push({
      id: dd.id,
      ddKey: dd.ddKey,
      name: dd.name,
      icon: dd.icon,
      severity,
      reason: BAN_REASONS_ES[dd.ddKey] || `Matchup muy desfavorable en ${pos} contra ${intendedChamp?.name || 'tu pick'}.`
    });
    if (forMyPick.length >= 4) break;
  }

  // 2. General Meta + Team-Comp Protection Bans
  const generalMeta = [];
  const pushMeta = (key, tag, reason) => {
    if (generalMeta.length >= 4) return;
    const dd = findDd(key);
    if (!dd) return;
    const norm = dd.ddKey.replace(/[^A-Za-z]/g, '').toLowerCase();
    if (unavailable.has(norm) || usedBanKeys.has(norm)) return;
    usedBanKeys.add(norm);
    generalMeta.push({ id: dd.id, ddKey: dd.ddKey, name: dd.name, icon: dd.icon, tag, reason });
  };

  if (allyAd >= 2 && allyAp === 0) {
    pushMeta('Malphite', 'PROTEGER COMPO', 'Tenéis mucho daño AD: si queda abierto castiga toda la compo con Armadura.');
    pushMeta('Rammus', 'ANTI FULL-AD', 'Destruye composiciones sin AP en escaramuzas y mid-game.');
  }
  const hasResetDiveAlly = activeAllies.some(a => ['Diana', 'Yone', 'Yasuo', 'Akali', 'Katarina', 'Viego', 'MasterYi', 'Samira'].includes(a.ddKey))
    || ['yasuo', 'yone', 'akali'].includes(intendedKey);
  if (hasResetDiveAlly) {
    pushMeta('Lulu', 'ANTI-DIVE', 'Polimorfia + R frenan vuestro engage y resets en teamfight.');
    pushMeta('Poppy', 'ANTI-DASH', 'Su W bloquea entradas de ' + (intendedChamp?.name || 'vuestros carries') + (allyKnockups.length ? ' y aliados de engage' : '') + '.');
  }
  const enemiesHaveHeal = activeEnemies.some(e => ['Aatrox', 'Sylas', 'Soraka', 'Briar', 'Vladimir'].includes(e.ddKey));
  if (!enemiesHaveHeal) {
    pushMeta('Aatrox', 'SUSTAIN TOP', 'Domina peleas largas si vuestro Top no tiene presión temprana.');
  }

  for (const m of SOLO_META_OP_BANS) {
    pushMeta(m.key, m.tag, m.reason);
  }

  return {
    forChampName: intendedChamp?.name || 'Tu Pick',
    forChampDdKey: intendedChamp?.ddKey || '',
    forMyPick,
    generalMeta
  };
}

export function evaluateLiveDraft({
  position = 'MID',
  isBlindPick = true,
  allies = [],
  enemies = [],
  bans = [],
  myPick = null,
  preferredChampKey = null,
  summonerBundle = null,
  allChampions = [],
  roleRates = null,
  autoPredictRoles = true,
  draftCompleted = null,
  timerPhase = '',
  inGame = null
}) {
  const pos = ['MID', 'TOP', 'ADC'].includes(position.toUpperCase()) ? position.toUpperCase() : 'MID';
  const activeAllies = (allies || []).filter(a => a && ((typeof a === 'string' && a.trim()) || a.ddKey || a.name) && !a.isLocalPlayer);

  // Normalize enemy entries (supports strings, raw unroled objects, or already-predicted slots)
  const normalizeChampInput = raw => {
    if (!raw) return null;
    if (typeof raw === 'string') {
      const clean = raw.trim();
      if (!clean) return null;
      const dd = (allChampions || []).find(c =>
        c.ddKey.toLowerCase() === clean.replace(/[^A-Za-z]/g, '').toLowerCase() ||
        c.name.toLowerCase() === clean.toLowerCase()
      );
      return dd
        ? { championId: dd.id, name: dd.name, ddKey: dd.ddKey, icon: dd.icon }
        : { championId: 0, name: clean, ddKey: clean.replace(/[^A-Za-z]/g, ''), icon: '' };
    }
    if (!raw.ddKey && !raw.name && !raw.championId) return null;
    const dd = (allChampions || []).find(c =>
      (raw.championId && Number(c.id) === Number(raw.championId)) ||
      (raw.ddKey && c.ddKey.toLowerCase() === String(raw.ddKey).toLowerCase()) ||
      (raw.name && c.name.toLowerCase() === String(raw.name).toLowerCase())
    );
    return {
      ...raw,
      championId: Number(raw.championId || raw.id || dd?.id || 0),
      name: raw.name || dd?.name || '',
      ddKey: raw.ddKey || dd?.ddKey || '',
      icon: raw.icon || dd?.icon || ''
    };
  };

  const normalizedEnemyInputs = (enemies || []).map(normalizeChampInput).filter(Boolean);
  const alreadyHasPred = normalizedEnemyInputs.length > 0 && normalizedEnemyInputs.every(e => Boolean(e.predictedRole && e.roleConfidence > 0));
  const needsRolePrediction = normalizedEnemyInputs.some(e => !normalizeRoleCode(e.role)) || (autoPredictRoles && !alreadyHasPred);

  const predictedEnemySlots = needsRolePrediction
    ? predictTeamRoles(normalizedEnemyInputs, roleRates, allChampions)
    : (() => {
        const slotMap = new Map(CANONICAL_ROLES.map(r => [r, { role: r, predictedRole: r, roleConfidence: 0, flexRoles: [], isFlex: false, name: '', ddKey: '', id: 0, championId: 0, icon: '' }]));
        const fallback = predictTeamRoles(normalizedEnemyInputs.map(e => ({ ...e, fixedRole: e.fixedRole || e.role })), roleRates, allChampions);
        for (const s of fallback) slotMap.set(s.role, s);
        return CANONICAL_ROLES.map(r => slotMap.get(r));
      })();

  const activeEnemies = predictedEnemySlots.filter(e => e && (e.ddKey || e.name || e.championId > 0));
  const bannedKeys = new Set((bans || []).map(normKey).filter(Boolean));

  // Resolve what champion the local player is currently hovering/picking right now (Itero-style)
  const rawPickKey = normKey(myPick);
  const matchedDdPick = rawPickKey
    ? (allChampions || []).find(c =>
        c.ddKey.toLowerCase() === rawPickKey.toLowerCase() ||
        c.id === Number(myPick?.championId)
      )
    : null;
  const resolvedPickName = matchedDdPick?.name || myPick?.name || '';
  const resolvedPickDdKey = matchedDdPick?.ddKey || myPick?.ddKey || '';
  const resolvedPickIcon = matchedDdPick?.icon || myPick?.icon || '';
  const poolMatch = ['yasuo', 'yone', 'akali'].find(k => k === resolvedPickDdKey.toLowerCase()) || null;
  const hasPickChamp = Boolean(resolvedPickDdKey || resolvedPickName);
  const myPickStatus = myPick?.myPickCompleted
    ? 'LOCKED'
    : hasPickChamp
      ? 'HOVERING'
      : myPick?.isMyTurnNow
        ? 'PICKING_NOW'
        : 'NONE';

  const myCurrentPick = {
    championId: matchedDdPick?.id || Number(myPick?.championId || 0),
    name: resolvedPickName,
    ddKey: resolvedPickDdKey,
    icon: resolvedPickIcon,
    isHovered: Boolean(myPick?.isHovered),
    isMyTurnNow: Boolean(myPick?.isMyTurnNow),
    myPickCompleted: Boolean(myPick?.myPickCompleted),
    status: myPickStatus,
    poolKey: poolMatch
  };

  const pickedKeys = new Set([
    ...activeAllies.map(normKey),
    ...activeEnemies.map(normKey)
  ].filter(Boolean));

  // Strictly match direct enemy laner by predicted/assigned role (NEVER fall back to activeEnemies[0]!)
  const enemyLanerObj = activeEnemies.find(e => normalizeRoleCode(e.role) === pos) || null;
  const effectiveBlind = !enemyLanerObj;

  // Analyze Ally Team Composition (AD/AP balance & Knockups)
  let allyAd = 0, allyAp = 0, allyKnockupBonus = 0;
  const knockupAlliesNames = [];
  for (const al of activeAllies) {
    const k = normKey(al);
    const dmg = inferChampDamageType(al, allChampions);
    if (dmg === 'AD') allyAd += 1;
    else if (dmg === 'AP') allyAp += 1;
    else if (dmg === 'MIX') { allyAd += 0.5; allyAp += 0.5; }

    if (ALLY_KNOCKUPS[k]) {
      allyKnockupBonus += ALLY_KNOCKUPS[k];
      knockupAlliesNames.push(al.name || k);
    }
  }

  // Analyze Enemy Composition revealed so far
  let enemyAd = 0, enemyAp = 0, enemyCc = 0, enemyHeal = 0, enemyTank = 0;
  let windwallHits = 0, antiDashCount = 0, trueSightCount = 0, aaReliantCount = 0;
  const windwallNames = [], antiDashNames = [], trueSightNames = [], healNames = [];

  for (const en of activeEnemies) {
    const k = normKey(en);
    const arch = ENEMY_ARCHETYPES[k];
    const dmg = arch?.dmg || inferChampDamageType(en, allChampions) || 'AD';
    if (dmg === 'AD') enemyAd += 1;
    else if (dmg === 'AP') enemyAp += 1;
    else { enemyAd += 0.5; enemyAp += 0.5; }

    enemyCc += arch?.cc ?? 1.0;
    enemyHeal += arch?.heal ?? 0.3;
    enemyTank += arch?.tank ?? 0.3;
    if ((arch?.heal ?? 0) >= 2) healNames.push(en.name || k);

    if (WINDWALL_VALUE_ENEMIES.has(k)) { windwallHits++; windwallNames.push(en.name || k); }
    if (HARD_ANTI_DASH.has(k)) { antiDashCount++; antiDashNames.push(en.name || k); }
    if (TRUE_SIGHT_REVEAL.has(k)) { trueSightCount++; trueSightNames.push(en.name || k); }
    if (AA_RELIANT_ENEMIES.has(k)) { aaReliantCount++; }
  }

  const totalEnemyKnown = Math.max(1, activeEnemies.length);
  const enemyApRatio = activeEnemies.length ? Math.round((enemyAp / totalEnemyKnown) * 100) : 45;
  const enemyAdRatio = 100 - enemyApRatio;
  const highEnemyCC = enemyCc >= 6.5;
  const highEnemyHeal = enemyHeal >= 4.0;
  const highEnemyTank = enemyTank >= 4.5;

  // Evaluate each of the 3 Core Champions: Yasuo, Yone, Akali
  const poolKeys = ['yasuo', 'yone', 'akali'];
  const recommendations = poolKeys.map(cKey => {
    const math = CHAMPIONS_MATH[cKey];
    const capKey = math.name; // 'Yasuo' | 'Yone' | 'Akali'
    const isBanned = bannedKeys.has(capKey);
    const isTaken = pickedKeys.has(capKey);

    const factors = [];
    let rawScore = 7.0;

    // 1. Base Position & Blind-Pick / Counter-Pick Viability
    if (pos === 'MID') {
      if (effectiveBlind) {
        const blindBase = cKey === 'yone' ? 8.0 : cKey === 'akali' ? 7.5 : 6.7;
        rawScore = blindBase;
        factors.push({
          delta: Number((blindBase - 7.0).toFixed(1)),
          text: cKey === 'yone'
            ? 'Blind Pick #1 en Mid: E segura + W/Segundo Aliento aguanta cualquier rango y escala sin depender de aliados.'
            : cKey === 'akali'
              ? 'Blind Pick sólido en Mid con Escudo de Doran + Segundo Aliento + W anti-gank.'
              : 'Blind Pick arriesgado si no tienes knockups aliados y el rival responde con Vex/Lissandra/Renekton.'
        });
      } else {
        rawScore = 7.3;
      }
    } else if (pos === 'TOP') {
      if (effectiveBlind) {
        const blindTop = cKey === 'yone' ? 7.7 : cKey === 'akali' ? 7.3 : 4.9;
        rawScore = blindTop;
        factors.push({
          delta: Number((blindTop - 7.0).toFixed(1)),
          text: cKey === 'yasuo'
            ? '¡Alerta Blind Top! Línea larga sin escape frente a bruisers (Renekton/Jax/Darius/Pantheon).'
            : cKey === 'yone'
              ? 'Mejor Blind Pick del pool en Top: daño mixto, BORK temprano y E para tradear sin comprometer posición.'
              : 'Velo W anula a casi todos los melees de autoataques en Top.'
        });
      } else {
        rawScore = cKey === 'yasuo' ? 6.4 : 7.4;
      }
    } else {
      // ADC / Bot
      rawScore = cKey === 'yasuo' ? 8.4 : cKey === 'yone' ? 6.2 : 4.2;
      factors.push({
        delta: Number((rawScore - 7.0).toFixed(1)),
        text: cKey === 'yasuo' ? 'Dominante en Bot gracias a Muro de Viento (W) anulando al ADC rival.' : 'Fuera de rol óptimo en Bot.'
      });
    }

    // 2. Ally Damage Balance (Full AD vs Full AP prevention)
    if (cKey === 'yasuo' || cKey === 'yone') {
      if (allyAd >= 3 && allyAp === 0) {
        rawScore -= 1.4;
        factors.push({ delta: -1.4, text: `Riesgo Full AD (${allyAd} aliados físicos): el enemigo acumulará Tabis + Corazón de Hielo + Randuin.` });
      } else if (allyAp >= 2.5) {
        rawScore += 1.1;
        factors.push({ delta: +1.1, text: 'Excelente balance de daño físico junto a tus aliados AP.' });
      }
    } else if (cKey === 'akali') {
      if (allyAd >= 3 && allyAp <= 0.5) {
        rawScore += 1.9;
        factors.push({ delta: +1.9, text: `¡Pick AP Obligatorio! Tus otros aliados son AD (${allyAd}); Akali impide que el rival apile armadura gratis.` });
      } else if (allyAp >= 2.5) {
        rawScore -= 1.4;
        factors.push({ delta: -1.4, text: 'Exceso de daño mágico aliado: fuerza al rival a comprar Rookern Kaénico / Fuerza de la Naturaleza.' });
      }
    }

    // 3. Champion-Specific Ally Synergies (Knockups for Yasuo, Self-Engage for Yone)
    if (cKey === 'yasuo') {
      if (allyKnockupBonus > 0) {
        const capBonus = Math.min(2.1, Number(allyKnockupBonus.toFixed(1)));
        rawScore += capBonus;
        factors.push({ delta: capBonus, text: `Sinergia brutal de R (Último Aliento) con knockups aliados: ${knockupAlliesNames.join(', ')}.` });
      } else if (activeAllies.length >= 3) {
        rawScore -= 0.7;
        factors.push({ delta: -0.7, text: '0 knockups aliados detectados: dependes 100% de cargar tu propia Q3 en 5v5.' });
      }
    } else if (cKey === 'yone' && allyKnockupBonus === 0 && activeAllies.length >= 2) {
      rawScore += 0.6;
      factors.push({ delta: +0.6, text: 'Aporta la iniciación primaria en área (E+Q3+R) que le falta a tu composición.' });
    }

    // 4. Direct Enemy Laner Matchup & Enemy Team Counters/Targets
    if (enemyLanerObj) {
      const eKey = normKey(enemyLanerObj);
      const laneMod = LANE_MATCHUPS[cKey]?.[eKey] ?? 0;
      if (laneMod !== 0) {
        rawScore += laneMod;
        factors.push({
          delta: laneMod,
          text: laneMod > 0
            ? `Matchup de línea favorable contra ${enemyLanerObj.name} (+ventaja de prio/kill presión).`
            : `Matchup de línea exigente contra ${enemyLanerObj.name}: requiere disciplina de oleadas 1–4.`
        });
      }
    }

    if (cKey === 'yasuo') {
      if (windwallHits > 0) {
        const wwBonus = Math.min(1.5, Number((windwallHits * 0.5).toFixed(1)));
        rawScore += wwBonus;
        factors.push({ delta: wwBonus, text: `Alto valor de Muro de Viento (W) bloqueando proyectiles clave de: ${windwallNames.join(', ')}.` });
      }
      if (antiDashCount > 0) {
        const pen = -Math.min(1.6, Number((antiDashCount * 0.65).toFixed(1)));
        rawScore += pen;
        factors.push({ delta: pen, text: `CC puntual / anti-dash enemigo (${antiDashNames.join(', ')}) castiga tus entradas con E.` });
      }
    } else if (cKey === 'yone') {
      if (highEnemyTank) {
        rawScore += 0.8;
        factors.push({ delta: +0.8, text: 'W (%HP mixto) + BORK + marca verdadera de E2 tritura su frontline.' });
      }
      if (antiDashCount >= 2) {
        rawScore -= 0.6;
        factors.push({ delta: -0.6, text: `Cuidado con cadenas de CC (${antiDashNames.join(', ')}): exige bufferear con R / E2.` });
      }
    } else if (cKey === 'akali') {
      if (aaReliantCount > 0) {
        const aaBonus = Math.min(1.4, Number((aaReliantCount * 0.55).toFixed(1)));
        rawScore += aaBonus;
        factors.push({ delta: aaBonus, text: `Tu Velo (W) inutiliza a sus campeones de autoataques (${aaReliantCount} detectados).` });
      }
      if (trueSightCount > 0) {
        const tsPen = -Math.min(1.3, Number((trueSightCount * 0.55).toFixed(1)));
        rawScore += tsPen;
        factors.push({ delta: tsPen, text: `Visión Verdadera / Revelación enemiga (${trueSightNames.join(', ')}) expone tu humo W.` });
      }
      if (highEnemyTank && activeEnemies.length >= 3) {
        rawScore -= 0.4;
        factors.push({ delta: -0.4, text: 'Mucha frontline enemiga: requiere jugar Ruta 2 (Conquistador + Liandry + Bastón del Vacío).' });
      }
    }

    // 5. Personal Mastery Comfort from MAVA#NKP OP.GG
    const personal = (summonerBundle?.champDiagnostics || []).find(d => d.id === math.id);
    if (personal && personal.games >= 10) {
      const comfortBonus = personal.winRate >= 56 ? 0.4 : personal.winRate >= 52 ? 0.2 : 0.0;
      if (comfortBonus > 0) {
        rawScore += comfortBonus;
        factors.push({ delta: comfortBonus, text: `Confort personal MAVA#NKP: ${personal.winRate}% WR en ${personal.games} partidas clasificatorias.` });
      }
    }

    const finalScore = (isBanned || isTaken) ? 0.0 : clampScore(rawScore);
    const scorePct = Math.round(finalScore * 10);

    // ==================== SELECT OPTIMAL MATHEMATICAL BUILD, RUNES & SUMMONERS ====================
    const enemyLanerKey = normKey(enemyLanerObj);
    const enemyAllKeysStr = activeEnemies.map(normKey).join(' ');
    const isRangedPokeLane = /Orianna|Viktor|Syndra|Azir|Ahri|Hwei|Lux|Xerath|Cassiopeia|Vex|Zoe|Taliyah|Leblanc|Malzahar|Teemo|Quinn|Vayne|Gnar|Jayce|Anivia|Aurora/i.test(enemyLanerKey);
    const isBurstMeleeAllIn = /Renekton|Pantheon|Zed|Riven|Tryndamere|Darius|Qiyana|Talon|Fizz|Yasuo|Yone|Irelia|Diana|Katarina|Naafiri|Akali/i.test(enemyLanerKey);
    const compBurstThreats = activeEnemies.filter(e =>
      /Zed|Fizz|Talon|Qiyana|Katarina|Naafiri|Evelynn|Rengar|Khazix|Diana|Briar|Tristana|Samira|Draven|Leblanc|Riven/i.test(normKey(e))
    ).length;
    const hasSuppression = /Malzahar|Skarner|Warwick|Mordekaiser/i.test(enemyAllKeysStr);
    const cleanseableCcCount = activeEnemies.filter(e =>
      /Malzahar|Skarner|Warwick|Mordekaiser|Lissandra|TwistedFate|Annie|Ashe|Varus|Morgana|Lux|Leona|Amumu|Sejuani|Veigar|Zoe/i.test(normKey(e))
    ).length;

    // 1. Optimal Summoner Spells (Flash ALWAYS + Ignite 14 / Exhaust 3 / TP 12 — adapted to Matchup + Enemy Comp)
    let spell2Id = 12;
    let spellReason = '';
    if (pos === 'TOP') {
      spell2Id = 12; // TP
      spellReason = 'Teleportar en Top: asegura tempo de oleadas, reset en oleada 4 y presión dividida 1v1/1v2 antes de Barón.';
    } else if (!effectiveBlind && (isBurstMeleeAllIn || compBurstThreats >= 2) && !/Sylas|Galio|Vladimir|Swain/i.test(enemyLanerKey)) {
      spell2Id = 3; // Exhaust
      spellReason = isBurstMeleeAllIn
        ? `Extenuar (-35% daño): anula el all-in explosivo de ${enemyLanerObj?.name || 'su asesino'} y protege en escaramuzas (${compBurstThreats} amenazas de burst).`
        : `Extenuar (-35% daño): la compo rival tiene ${compBurstThreats} amenazas de burst/dive; te salva la ventana de entrada en 2v2/5v5.`;
    } else if (!effectiveBlind && (!isRangedPokeLane || highEnemyHeal) && enemyLanerObj && !/Orianna|Viktor|Syndra|Azir|Lux|Xerath|Hwei|Anivia/i.test(enemyLanerKey)) {
      spell2Id = 14; // Ignite
      spellReason = highEnemyHeal
        ? `Prender: aplica 40% Cortacuras gratis en línea y en escaramuzas contra su curación (${healNames.join('/') || 'sustain'}), sumando kill presión sobre ${enemyLanerObj.name}.`
        : `Prender: maximiza tu letalidad de solo-kill 1v1 desde Nv.3–6 contra ${enemyLanerObj.name}.`;
    } else {
      spell2Id = 12; // TP
      spellReason = effectiveBlind
        ? 'Teleportar en Blind Pick: blinda tu fase de línea ante cualquier rango/counter y asegura sidelane en mid-game.'
        : `Teleportar contra ${enemyLanerObj?.name || 'mago de rango'}: neutraliza el poke tras estrellar oleada 4 y da ventaja de flanqueo.`;
    }

    const summonerSpells = [resolveSpell(spell2Id), resolveSpell(4)]; // D = Ignite/Exhaust/TP, F = Flash

    // 2. Optimal Mathematical Build Route + Dynamic Situational Substitutions
    let selectedRouteIdx = 0;
    let routeReason = '';
    if (cKey === 'yasuo' || cKey === 'yone') {
      if (highEnemyCC || (highEnemyTank && antiDashCount >= 1)) {
        selectedRouteIdx = 1; // Ruta 2: Bruiser Anti-CC (BORK -> Gunmetal -> IE -> LDR -> DD -> Jak'Sho)
        routeReason = `Ruta 2 (Bruiser Anti-CC · 55.1% Reducción Real) por alto CC/Frontline rival (${enemyCc.toFixed(0)} pts CC).`;
      } else if (highEnemyTank && allyKnockupBonus >= 1.2 && activeEnemies.length >= 3 && enemyTank >= 6) {
        selectedRouteIdx = 0;
        routeReason = 'Ruta 1 Maestra Equilibrada con 40% Penetración + Escudo Salvavidas para derretir frontline.';
      } else if (!highEnemyCC && !highEnemyTank && activeEnemies.length >= 3 && enemyTank <= 2) {
        selectedRouteIdx = 3; // Ruta 4 Snowball 100% Crit Nv.13
        routeReason = '5 rivales blandos y poco CC: explota 100% Crítico ya en Nv.13 (+1 Daga suelta de 250G).';
      } else {
        selectedRouteIdx = 0; // Ruta 1 Maestra Equilibrada
        routeReason = `Ruta 1 Maestra Equilibrada: asegura ≥${cKey === 'yasuo' ? '1.59' : '1.55'} AS con Gunmetal + Escudo + Daño Diferido.`;
      }
    } else {
      if (highEnemyTank || (activeEnemies.length >= 2 && enemyTank >= 3.5)) {
        selectedRouteIdx = 1;
        routeReason = 'Ruta 2 Híbrida (#1 Score Global 397%): Liandry + Bastón del Vacío 3.º + Conquistador contra frontline.';
      } else if (highEnemyCC || antiDashCount >= 2) {
        selectedRouteIdx = 2;
        routeReason = 'Ruta 3 Anti-Focus: adelanta Zhonya al 4.º slot para garantizar tus 2.5s entre R1 y R2.';
      } else {
        selectedRouteIdx = 0;
        routeReason = 'Ruta 1 Asesina Pura (3.88× Daño · 6,976 R): Shadowflame + Bastón del Vacío en Nv.15.';
      }
    }

    const baseRoute = math.routes[selectedRouteIdx];
    const dynamicItemsKeys = [...baseRoute.items];
    const dynamicNotes = [...baseRoute.notes];
    const appliedSwaps = [];

    if (cKey === 'yasuo' || cKey === 'yone') {
      // A) Recordatorio Letal (Mortal Reminder) vs high healing
      if (highEnemyHeal) {
        const ldrIdx = dynamicItemsKeys.indexOf('ldr');
        if (ldrIdx !== -1) {
          dynamicItemsKeys[ldrIdx] = 'mortal';
          dynamicNotes[ldrIdx] = `Sustitución: Cortacuras 40% vs ${healNames.join('/') || 'curación'}`;
          appliedSwaps.push('mortal');
        }
      }

      // B) Cimitarra Mercurial (QSS) vs Suppression / heavy AP lockdown
      if (hasSuppression || (cleanseableCcCount >= 2 && enemyApRatio >= 45)) {
        const jakIdx = dynamicItemsKeys.indexOf('jaksho');
        const ddIdx = dynamicItemsKeys.indexOf('dd');
        const swapIdx = jakIdx !== -1 ? jakIdx : ddIdx;
        if (swapIdx !== -1) {
          dynamicItemsKeys[swapIdx] = 'mercurial';
          dynamicNotes[swapIdx] = `Sustitución: Limpia ${hasSuppression ? 'supresión' : 'CC duro'} + 40 MR`;
          appliedSwaps.push('mercurial');
        }
      } else if (enemyAdRatio >= 75 && compBurstThreats >= 2) {
        // C) Ángel de la Guarda (GA) vs heavy AD burst/assassins
        const jakIdx = dynamicItemsKeys.indexOf('jaksho');
        const btIdx = dynamicItemsKeys.indexOf('bt');
        const swapIdx = jakIdx !== -1 ? jakIdx : btIdx;
        if (swapIdx !== -1) {
          dynamicItemsKeys[swapIdx] = 'ga';
          dynamicNotes[swapIdx] = 'Sustitución: Armadura + Renacimiento vs Full AD Burst';
          appliedSwaps.push('ga');
        }
      } else if (!highEnemyCC && !highEnemyHeal && enemyTank <= 3.5 && activeEnemies.length >= 3) {
        // D) La Sanguinaria (BT) when enemy has low CC & low healing cut -> max duel sustain
        const ddIdx = dynamicItemsKeys.indexOf('dd');
        if (ddIdx !== -1) {
          dynamicItemsKeys[ddIdx] = 'bt';
          dynamicNotes[ddIdx] = 'Sustitución: +80 AD + 15% Robo de vida (bajo CC/GW)';
          appliedSwaps.push('bt');
        }
      }
    }

    const dedupIds = list => list.filter((v, i, arr) => arr.findIndex(x => x.id === v.id) === i);
    const resolveBackList = list => list.slice(0, 3).map((cart, idx) => ({
      rank: idx + 1,
      ...cart,
      resolvedItems: cart.items.map(k => ITEMS_DB[k]).filter(Boolean)
    }));
    const resolveSuperBuild = sb => ({
      ...sb,
      resolvedItems: sb.items.map(k => ITEMS_DB[k]).filter(Boolean)
    });
    const makeSingleBuildItemSet = ({
      modeTitle,
      starter,
      bestBacks,
      buildItems,
      totalGold,
      routeDmg,
      extraEarlyItems = [],
      situationalList = [],
      superBuild
    }) => {
      const startItems = dedupIds([
        { id: starter.id, count: 1 },
        { id: '2003', count: 1 },
        { id: '2055', count: 1 },
        ...extraEarlyItems
      ]);
      const backBlocks = bestBacks.map((b, idx) => ({
        type: `${idx + 2}. Back #${idx + 1} (${b.gold}G) — ${b.name.replace(/★\s*/g, '')}`,
        items: dedupIds(b.items.map(k => ({ id: ITEMS_DB[k].id, count: 1 })).filter(x => x.id))
      }));
      const sitItems = dedupIds([
        ...situationalList.map(pv => ({ id: pv.id, count: 1 })),
        { id: '2055', count: 2 }
      ]);
      return {
        title: `[MAVA COACH] ${math.name} (${pos}) · ${modeTitle} 26.23`,
        associatedChampions: [math.id],
        associatedMaps: [11],
        preferredItemSlots: cKey === 'akali'
          ? [{ id: '3146', preferredSlot: 0 }, { id: '3157', preferredSlot: 1 }]
          : [{ id: '3140', preferredSlot: 1 }, { id: '3139', preferredSlot: 1 }],
        blocks: [
          {
            type: `1. Inicio (${starter.name} ${starter.gold}G) + Poción + Control Ward`,
            items: startItems
          },
          ...backBlocks,
          {
            type: `5. Build Core · ${modeTitle} (${totalGold} · ${routeDmg})`,
            items: buildItems.map(it => ({ id: it.id, count: 1 }))
          },
          {
            type: `6. Situacionales (${modeTitle} · Adapta según partida)`,
            items: sitItems
          },
          {
            type: `7. Super Build Min 40+ (${superBuild.title.replace(/★\s*/g, '')})`,
            items: dedupIds(superBuild.items.map(k => ({ id: ITEMS_DB[k].id, count: 1 })))
          }
        ]
      };
    };

    const buildYasuoYoneSituational = (appliedList, contextMode) => {
      const antiCureFirst = highEnemyHeal || appliedList.includes('mortal');
      const antiApActive = enemyApRatio >= 50;
      const list = [
        {
          key: 'mortal',
          ...ITEMS_DB.mortal,
          tag: 'ANTI-CURACIÓN',
          applied: antiCureFirst,
          reason: contextMode === 'snowball'
            ? 'Sustituye Lord Dominik (último) o compra Verdugo (800G) temprano si curan (Aatrox/Sylas/Soraka).'
            : 'Sustituye Lord Dominik si tienen Aatrox, Sylas, Soraka, Briar o doble curación.'
        },
        {
          key: 'mercurial',
          ...ITEMS_DB.mercurial,
          tag: 'ANTI-CC / QSS',
          applied: appliedList.includes('mercurial') || hasSuppression,
          reason: contextMode === 'snowball'
            ? 'Cambia Baile de la Muerte o compra Fajín (1,300G) ante Malzahar, Skarner, Lissandra o Ashe.'
            : 'Sustituye 5.º/6.º slot ante Malzahar, Skarner, Mordekaiser, Lissandra o Ashe.'
        },
        {
          key: 'ga',
          ...ITEMS_DB.ga,
          tag: 'ANTI-BURST AD',
          applied: appliedList.includes('ga'),
          reason: contextMode === 'snowball'
            ? 'Alternativa a Baile de la Muerte si vas con gran bounty contra asesinos AD para proteger shutdown.'
            : 'Sustituye 6.º slot contra Full AD / asesinos para proteger tu shutdown.'
        },
        antiApActive
          ? {
              key: 'kaenic',
              ...ITEMS_DB.kaenic,
              tag: 'ANTI-DOBLE AP',
              applied: true,
              reason: 'Sustituye Baile de la Muerte (4.º/5.º) ante doble/triple mago AP explosivo (+80 MR + escudo).'
            }
          : contextMode === 'lane'
            ? {
                key: 'dd',
                ...ITEMS_DB.dd,
                tag: 'ANTI-BURST / 1v2',
                applied: false,
                reason: 'Sustituye La Sanguinaria si el equipo rival tiene burst mixto o mucho Cortacuras.'
              }
            : {
                key: 'bt',
                ...ITEMS_DB.bt,
                tag: 'SUSTAIN 1v9',
                applied: appliedList.includes('bt'),
                reason: contextMode === 'snowball'
                  ? 'Opción en Super Build o sobre Baile de la Muerte cuando hay poco CC duro y 0 Cortacuras.'
                  : 'Sustituye Baile de la Muerte cuando hay poco CC duro y 0 Cortacuras rival.'
              }
      ];
      if (highEnemyHeal && !list.some(x => x.key === 'exec')) {
        list.unshift({
          key: 'exec',
          ...ITEMS_DB.exec,
          tag: 'COMP. ANTI-CURA',
          applied: true,
          reason: 'Compra temprana de 800G en línea antes de terminar tu 2.º ítem si tu rival se cura.'
        });
      }
      return list;
    };

    const buildAkaliSituational = (activeKeys, contextMode) => {
      if (contextMode === 'snowball') {
        return [
          { key: 'zhonya', ...ITEMS_DB.zhonya, tag: 'ANTI-FOCUS', applied: false, reason: 'Sustituye Robaalmas de Mejai si te hacen focus duro para proteger cargas entre R1→R2.' },
          { key: 'banshee', ...ITEMS_DB.banshee, tag: 'ESCUDO ANTI-CC', applied: hasSuppression || cleanseableCcCount >= 2, reason: 'Sustituye Llamasombría si tienen Malzahar/Vi/Annie/TF y necesitas proteger tu Mejai.' },
          { key: 'oblivion', ...ITEMS_DB.oblivion, tag: 'ANTI-CURA 800G', applied: highEnemyHeal, reason: 'Compra barata (800G) en línea si tienen Aatrox, Sylas, Vladimir o Soraka.' },
          { key: 'liandry', ...ITEMS_DB.liandry, tag: 'VS FRONTLINE', applied: highEnemyTank, reason: 'Sustituye Llamasombría cuando el equipo rival tiene 2+ tanques/bruisers con mucha vida.' }
        ];
      }
      return [
        { key: 'banshee', ...ITEMS_DB.banshee, tag: 'ESCUDO ANTI-CC', applied: hasSuppression, reason: 'Cambia por Shadowflame/Liandry si tienen iniciación puntual (Malzahar/Vi/Annie).' },
        { key: 'liandry', ...ITEMS_DB.liandry, tag: 'VS FRONTLINE', applied: activeKeys.includes('liandry'), reason: 'Mejor que Shadowflame contra 2+ tanques/bruisers (+300 HP y #1 Score).' },
        { key: 'zhonya', ...ITEMS_DB.zhonya, tag: 'ESTASIS TEMPRANA', applied: activeKeys.includes('zhonya'), reason: 'Adelanta al 4.º slot si te focusean antes de poder lanzar R2.' },
        ...(highEnemyHeal ? [{ key: 'oblivion', ...ITEMS_DB.oblivion, tag: 'ANTI-CURA 800G', applied: true, reason: 'Orbe 800G (y Morellonomicón si hace falta) contra doble curación.' }] : [])
      ];
    };

    const situationalPivots = (cKey === 'yasuo' || cKey === 'yone')
      ? buildYasuoYoneSituational(appliedSwaps, 'comp')
      : buildAkaliSituational(dynamicItemsKeys, 'comp');

    const resolvedBuildItems = dynamicItemsKeys.map((k, idx) => ({
      slot: idx + 1,
      key: k,
      ...ITEMS_DB[k],
      note: dynamicNotes[idx] || ''
    }));

    // 3. Exact Rune Page Payload (ready for 1-click LCU injection!)
    const RUNE_IMG_BASE = 'https://ddragon.leagueoflegends.com/cdn/img/';
    let runePayload;
    if (cKey === 'akali' && selectedRouteIdx === 1) {
      const resolveBonePlating = isBurstMeleeAllIn && !isRangedPokeLane;
      const resolveSlot2Id = resolveBonePlating ? 8473 : 8444;
      const resolveSlot2Name = resolveBonePlating ? 'Revestimiento de Huesos' : 'Segundo Aliento';
      const resolveSlot3Id = highEnemyCC ? 8242 : 8451;
      const resolveSlot3Name = highEnemyCC ? 'Inquebrantable' : 'Sobrecrecimiento';
      runePayload = {
        name: `[MAVA COACH] Akali Conquistador vs Frontline`,
        keystoneName: 'Conquistador',
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/Conqueror/Conqueror.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`,
        primaryStyleId: 8000,
        subStyleId: 8400,
        selectedPerkIds: [8010, 8009, 9105, 8017, resolveSlot2Id, resolveSlot3Id, 5008, 5008, 5011],
        summary: `Conquistador + Claridad Mental + Leyenda: Celeridad + Derribado (Cut Down) | ${resolveSlot2Name} + ${resolveSlot3Name}`
      };
    } else if (cKey === 'akali') {
      const resolveBonePlating = isBurstMeleeAllIn && !isRangedPokeLane;
      const resolveSlot2Id = resolveBonePlating ? 8473 : 8444;
      const resolveSlot2Name = resolveBonePlating ? 'Revestimiento de Huesos' : 'Segundo Aliento';
      const resolveSlot3Id = highEnemyCC ? 8242 : 8451;
      const resolveSlot3Name = highEnemyCC ? 'Inquebrantable' : 'Sobrecrecimiento';
      runePayload = {
        name: `[MAVA COACH] Akali Electrocutar Burst`,
        keystoneName: 'Electrocutar',
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Domination/Electrocute/Electrocute.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`,
        primaryStyleId: 8100,
        subStyleId: 8400,
        selectedPerkIds: [8112, 8143, 8140, 8106, resolveSlot2Id, resolveSlot3Id, 5008, 5008, 5011],
        summary: `Electrocutar (+241–577 burst E-Q) + Impacto Repentino + Cazador Definitivo | ${resolveSlot2Name} + ${resolveSlot3Name}`
      };
    } else {
      // Yasuo / Yone player rule:
      // - Precision: Lethal Tempo (8008) + Triumph (9111) + Bloodline (9103 w/ BORK) OR Alacrity (9104 w/ Shieldbow 1st) + Cut Down (8017)
      // - Secondary Resolve: Bone Plating (8473) + Overgrowth (8451)
      const isShieldbowFirst = selectedRouteIdx === 3;
      const legendId = isShieldbowFirst ? 9104 : 9103;
      const legendLabel = isShieldbowFirst
        ? 'Leyenda: Presteza (+18% AS · Arcoescudo 1.º)'
        : 'Leyenda: Linaje (Robo de vida · BORK+Botas cubren AS)';
      runePayload = {
        name: `[MAVA COACH] ${math.name} Triunfo + Cut Down (${isShieldbowFirst ? 'Presteza' : 'Linaje'})`,
        keystoneName: 'Compás Letal',
        shortSubLabel: isShieldbowFirst ? 'Triunfo · Presteza · Cut Down | Huesos/Sobrecrec.' : 'Triunfo · Linaje · Cut Down | Huesos/Sobrecrec.',
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/LethalTempo/LethalTempoTemp.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`,
        primaryStyleId: 8000,
        subStyleId: 8400,
        selectedPerkIds: [8008, 9111, legendId, 8017, 8473, 8451, 5005, 5008, 5011],
        summary: `Compás Letal + Triunfo + ${legendLabel} + Derribado (Cut Down) | Revestimiento de Huesos + Sobrecrecimiento`
      };
    }

    // 4. COMP BUILD — Top 3 Backs, Super Build específica y Set individual
    const starterKey = cKey === 'akali' ? 'dring' : 'dbow';
    const starterItem = ITEMS_DB[starterKey];
    const compUsesShieldbowFirst = (cKey === 'yasuo' || cKey === 'yone') && selectedRouteIdx === 3;
    const compRawBacks = cKey === 'akali'
      ? math.firstBack.carts.filter(ct => !ct.items.includes('sorcs')).slice(0, 3)
      : compUsesShieldbowFirst && math.firstBack.shieldbowCarts?.length
        ? math.firstBack.shieldbowCarts.slice(0, 3)
        : [
            math.firstBack.carts[0],
            math.firstBack.carts.find(ct => ct.gold === 1000) || math.firstBack.carts[1],
            math.firstBack.carts.find(ct => ct.items.includes('vamp')) || math.firstBack.carts[1]
          ].filter(Boolean);
    const compBestBacks = resolveBackList(compRawBacks);
    const compFirstBackCart = compBestBacks[0];

    const compPenKey = highEnemyHeal ? 'mortal' : 'ldr';
    const compSuperBuild = (cKey === 'yasuo' || cKey === 'yone')
      ? (selectedRouteIdx === 3
          ? resolveSuperBuild({
              title: '★ Vender Botas → Soberbia (Hubris) [Snowball Crit]',
              items: ['shieldbow', 'ie', 'bork', 'bt', compPenKey, 'hubris'],
              metrics: '1.43+ AS frío · 7.95×+ Dmg · 100% Crit + AD infinito',
              desc: 'Conserva BORK+BT+Shieldbow+IE y cambia botas por Soberbia (+60 AD + 18 Letalidad) al Min 40+.'
            })
          : selectedRouteIdx === 1
            ? resolveSuperBuild({
                title: '★ Vender Botas → Soberbia (Hubris) [Bruiser Anti-CC]',
                items: ['bork', 'ie', compPenKey, 'dd', 'hubris', 'jaksho'],
                metrics: math.superBuilds[1]?.metrics || '1.43+ AS frío · 6.38×+ Dmg · 2.23× DR',
                desc: 'Mantiene BORK + IE + LDR + DD + Jak\'Sho y sustituye botas por Soberbia (+60 AD + 18 Letalidad) al Min 40+.'
              })
            : resolveSuperBuild({
                title: '★ Vender Botas → Jak\'Sho, el Proteico [Todo-en-Uno]',
                items: ['bork', 'ie', compPenKey, 'dd', 'shieldbow', 'jaksho'],
                metrics: cKey === 'yasuo' ? math.superBuilds[0].metrics : '1.43 AS frío · 5.34×–6.45× Dmg · 10,756+ EHP (Escudo + DD + Jak\'Sho)',
                desc: 'Mantiene tu core Shieldbow + DD + LDR + IE + BORK y vende botas por Jak\'Sho para aguantar cualquier foco en Min 40+.'
              }))
      : (selectedRouteIdx === 1
          ? resolveSuperBuild(math.superBuilds[1])
          : resolveSuperBuild(math.superBuilds[0]));

    const compExtraEarly = [
      ...(highEnemyHeal ? [{ id: cKey === 'akali' ? '3916' : '3123', count: 1 }] : []),
      ...(hasSuppression && cKey !== 'akali' ? [{ id: '3140', count: 1 }] : [])
    ];

    const compItemSetJson = makeSingleBuildItemSet({
      modeTitle: '1. Óptima vs Compo',
      starter: starterItem,
      bestBacks: compBestBacks,
      buildItems: resolvedBuildItems,
      totalGold: baseRoute.totalGold,
      routeDmg: baseRoute.metrics.dmg,
      extraEarlyItems: compExtraEarly,
      situationalList: situationalPivots,
      superBuild: compSuperBuild
    });

    const compBuild = {
      mode: 'comp',
      label: 'Óptima vs Compo Enemiga',
      selectedRouteName: baseRoute.badge,
      routeReason,
      routeMetrics: baseRoute.metrics,
      totalGold: baseRoute.totalGold,
      starterItem,
      bestBacks: compBestBacks,
      firstBackCart: compFirstBackCart,
      buildItems: resolvedBuildItems,
      situationalPivots,
      superBuild: compSuperBuild,
      summonerSpells,
      spellReason,
      runes: runePayload,
      itemSetJson: compItemSetJson
    };

    // ==================== 5. LANE DOMINANCE / EARLY ADVANTAGE BUILD (VS DIRECT OPPONENT) ====================
    const laneHealThreat = /Aatrox|Vladimir|Sylas|Warwick|Briar|Swain|Fiora|DrMundo|Mundo|Nasus|Zac|TahmKench|Renekton|Chogath|Yone|Irelia/i.test(enemyLanerKey);
    const laneMeleeDuel = /Yasuo|Yone|Irelia|Sylas|Zed|Talon|Qiyana|Fizz|Katarina|Riven|Camille|Jax|Renekton|Pantheon|Darius|Sett|Akali|Diana|Naafiri/i.test(enemyLanerKey);
    const laneExtremePoke = /Teemo|Quinn|Vayne|Jayce|Heimerdinger|Kennen|Azir|Orianna|Viktor|Hwei/i.test(enemyLanerKey);
    const laneBruiserTank = /Renekton|Pantheon|Jax|Darius|Sett|Riven|Irelia|Camille|Malphite|Ornn|Sion|Ksante|Garen|Mordekaiser|Aatrox|TahmKench|DrMundo|Chogath/i.test(enemyLanerKey);
    const laneAdAssassin = /Zed|Talon|Qiyana|Pantheon|Renekton|Riven|Yasuo|Yone|Naafiri|Irelia/i.test(enemyLanerKey);

    let laneRouteIdx = 0;
    let laneReason = '';
    let laneRawBacks = [];
    let laneSpell2Id = 14;
    let laneSpellReason = '';
    let laneRunes = runePayload;
    let laneExtraEarlyItems = [];

    if (cKey === 'yasuo' || cKey === 'yone') {
      const targetName = enemyLanerObj?.name || 'rival de línea';
      if (laneBruiserTank) {
        laneRouteIdx = 0;
        laneReason = `Ventaja Early vs ${targetName}: BORK 1.º (%HP + robo de vida) + ${laneHealThreat ? 'Cortacuras temprano' : '1.er back agresivo'} para ganar cada 1v1 extendido.`;
      } else {
        laneRouteIdx = 3;
        laneReason = enemyLanerObj
          ? `Dominar Línea vs ${targetName}: Shieldbow (+Daga 250G) → IE alcanza 100% Crítico en Nv.13 (3.41×–3.44× Daño) para snowball temprano.`
          : 'Dominar Línea (Early Snowball): Shieldbow (+Daga) → IE maximiza tu pico de 1v1 y 100% Crítico en Nv.13.';
      }

      const laneIsShieldbow = laneRouteIdx === 3;
      if (laneIsShieldbow && math.firstBack.shieldbowCarts?.length) {
        laneRawBacks = math.firstBack.shieldbowCarts.slice(0, 3);
      } else if (laneExtremePoke && !laneMeleeDuel) {
        laneRawBacks = [
          math.firstBack.carts.find(ct => ct.items.includes('vamp')) || math.firstBack.carts[0],
          math.firstBack.carts[0],
          math.firstBack.carts.find(ct => ct.gold === 1000) || math.firstBack.carts[1]
        ].filter(Boolean);
      } else if (laneMeleeDuel && cKey === 'yasuo') {
        laneRawBacks = [
          math.firstBack.carts[1] || math.firstBack.carts[0],
          math.firstBack.carts[0],
          math.firstBack.carts.find(ct => ct.gold === 1000) || math.firstBack.carts[2]
        ].filter(Boolean);
      } else {
        laneRawBacks = math.firstBack.carts.filter(ct => !ct.items.includes('berserkers')).slice(0, 3);
      }

      if (/Renekton|Pantheon|Zed|Riven|Talon|Qiyana/i.test(enemyLanerKey) && pos !== 'TOP') {
        laneSpell2Id = 3;
        laneSpellReason = `Extenuar en 1v1 contra ${targetName}: corta su ráfaga de all-in y te deja voltear cualquier trade corto desde Nv.3.`;
      } else {
        laneSpell2Id = 14;
        laneSpellReason = `Prender para dominar línea vs ${targetName}: +daño verdadero temprano y 40% Heridas Graves para forzar solo-kill en Nv.3–6.`;
      }

      const laneLegendId = laneIsShieldbow ? 9104 : 9103;
      const laneLegendTxt = laneIsShieldbow
        ? 'Leyenda: Presteza (+18% AS · Arcoescudo 1.º)'
        : 'Leyenda: Linaje (Sustain 1v1 · BORK 1.º)';
      const laneResolve2Id = (isRangedPokeLane && !laneMeleeDuel) ? 8444 : 8473;
      const laneResolve2Name = laneResolve2Id === 8444 ? 'Segundo Aliento' : 'Revestimiento de Huesos';
      laneRunes = {
        name: `[MAVA COACH] ${math.name} Dominar Línea (${laneIsShieldbow ? 'Presteza' : 'Linaje'})`,
        keystoneName: 'Compás Letal',
        shortSubLabel: `Triunfo · ${laneIsShieldbow ? 'Presteza' : 'Linaje'} · Cut Down | ${laneResolve2Name}`,
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/LethalTempo/LethalTempoTemp.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`,
        primaryStyleId: 8000,
        subStyleId: 8400,
        selectedPerkIds: [8008, 9111, laneLegendId, 8017, laneResolve2Id, 8451, 5005, 5008, 5011],
        summary: `Compás Letal + Triunfo + ${laneLegendTxt} + Derribado | ${laneResolve2Name} + Sobrecrecimiento`
      };

      if (laneHealThreat) {
        laneExtraEarlyItems.push({ id: '3123', count: 1 });
      }
    } else {
      const targetName = enemyLanerObj?.name || 'rival de línea';
      laneRouteIdx = laneAdAssassin ? 2 : 0;
      laneReason = laneAdAssassin
        ? `Dominar Línea vs ${targetName}: Electrocutar + Gunblade → Shadowflame + Zhonya temprano para ganar cada all-in AD sin ceder kill.`
        : `Dominar Línea vs ${targetName}: Electrocutar + Gunblade → Shadowflame (máxima penetración plana y burst E-Q para snowball desde Nv.6).`;

      const akCarts = math.firstBack.carts.filter(ct => !ct.items.includes('sorcs'));
      laneRawBacks = laneMeleeDuel
        ? [akCarts[2] || akCarts[0], akCarts[0], akCarts[1]].filter(Boolean)
        : akCarts.slice(0, 3);

      if (/Renekton|Pantheon|Zed|Talon|Qiyana/i.test(enemyLanerKey) && pos !== 'TOP') {
        laneSpell2Id = 3;
        laneSpellReason = `Extenuar vs ${targetName}: neutraliza su ventana de burst para castigar con Electrocutar + R1-R2.`;
      } else {
        laneSpell2Id = 14;
        laneSpellReason = `Prender vs ${targetName}: maximiza la ejecución temprana de Electrocutar + R2 antes del primer back enemigo.`;
      }

      const akaliResolve2Id = (laneMeleeDuel && !isRangedPokeLane) ? 8473 : 8444;
      const akaliResolve2Name = akaliResolve2Id === 8473 ? 'Revestimiento de Huesos' : 'Segundo Aliento';
      laneRunes = {
        name: `[MAVA COACH] Akali Dominar Línea (Electrocutar)`,
        keystoneName: 'Electrocutar',
        shortSubLabel: `Electrocutar · Impacto Repentino | ${akaliResolve2Name}`,
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Domination/Electrocute/Electrocute.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`,
        primaryStyleId: 8100,
        subStyleId: 8400,
        selectedPerkIds: [8112, 8143, 8140, 8106, akaliResolve2Id, 8451, 5008, 5008, 5011],
        summary: `Electrocutar (+241–577 burst E-Q) + Impacto Repentino + Cazador Definitivo | ${akaliResolve2Name} + Sobrecrecimiento`
      };

      if (laneHealThreat) laneExtraEarlyItems.push({ id: '3916', count: 1 });
      if (laneAdAssassin) laneExtraEarlyItems.push({ id: '2421', count: 1 });
    }

    const laneBaseRoute = math.routes[laneRouteIdx];
    const laneItemKeys = [...laneBaseRoute.items];
    const laneNotes = [...laneBaseRoute.notes];
    const lanePenKey = (laneHealThreat || highEnemyHeal) ? 'mortal' : 'ldr';
    if ((cKey === 'yasuo' || cKey === 'yone') && (laneHealThreat || highEnemyHeal)) {
      const ldrIdx = laneItemKeys.indexOf('ldr');
      if (ldrIdx !== -1) {
        laneItemKeys[ldrIdx] = 'mortal';
        laneNotes[ldrIdx] = `Early Cortacuras vs ${enemyLanerObj?.name || 'sustain'}`;
      }
    }
    const resolvedLaneItems = laneItemKeys.map((k, idx) => ({
      slot: idx + 1,
      key: k,
      ...ITEMS_DB[k],
      note: laneNotes[idx] || ''
    }));
    const laneBestBacks = resolveBackList(laneRawBacks);
    const laneFirstBackCart = laneBestBacks[0];
    const laneSummoners = [resolveSpell(laneSpell2Id), resolveSpell(4)];
    const laneSituational = (cKey === 'yasuo' || cKey === 'yone')
      ? buildYasuoYoneSituational(lanePenKey === 'mortal' ? ['mortal'] : [], 'lane')
      : buildAkaliSituational(laneItemKeys, 'lane');

    const laneSuperBuild = (cKey === 'yasuo' || cKey === 'yone')
      ? (laneRouteIdx === 3
          ? resolveSuperBuild({
              title: '★ Vender Botas → Baile de la Muerte (100% Crit + Sustain)',
              items: ['shieldbow', 'ie', 'bork', 'bt', lanePenKey, 'dd'],
              metrics: '1.43+ AS frío · 6.45× Dmg + 30% Daño Diferido + Doble Robo de Vida',
              desc: 'Tu build de Dominar Línea (Shieldbow + IE + BORK + BT) sin botas al Min 40+ sumando mitigación anti-burst de Baile de la Muerte.'
            })
          : resolveSuperBuild({
              title: math.superBuilds[0].title,
              items: ['bork', 'shieldbow', 'ie', 'dd', lanePenKey, 'jaksho'],
              metrics: math.superBuilds[0].metrics,
              desc: 'Cierra Jak\'Sho vendiendo botas sobre tu core anti-bruiser BORK + Shieldbow + DD.'
            }))
      : resolveSuperBuild(math.superBuilds[0]);

    const laneModeLabel = enemyLanerObj ? `2. Línea vs ${enemyLanerObj.name}` : '2. Dominar Línea';
    const laneItemSetJson = makeSingleBuildItemSet({
      modeTitle: laneModeLabel,
      starter: starterItem,
      bestBacks: laneBestBacks,
      buildItems: resolvedLaneItems,
      totalGold: laneBaseRoute.totalGold,
      routeDmg: laneBaseRoute.metrics.dmg,
      extraEarlyItems: laneExtraEarlyItems,
      situationalList: laneSituational,
      superBuild: laneSuperBuild
    });

    const laneBuild = {
      mode: 'lane',
      label: enemyLanerObj ? `Dominar Línea vs ${enemyLanerObj.name}` : 'Dominar Línea (Early Snowball)',
      targetEnemyName: enemyLanerObj?.name || null,
      selectedRouteName: laneBaseRoute.badge,
      routeReason: laneReason,
      routeMetrics: laneBaseRoute.metrics,
      totalGold: laneBaseRoute.totalGold,
      starterItem,
      bestBacks: laneBestBacks,
      firstBackCart: laneFirstBackCart,
      buildItems: resolvedLaneItems,
      situationalPivots: laneSituational,
      superBuild: laneSuperBuild,
      summonerSpells: laneSummoners,
      spellReason: laneSpellReason,
      runes: laneRunes,
      itemSetJson: laneItemSetJson
    };

    // ==================== 6. BUILD #3: OFF-META SNOWBALL 1v9 (LLUVIA DE CUCHILLAS / CAZATESOROS) ====================
    let snowballBuild;
    if (cKey === 'yasuo' || cKey === 'yone') {
      const sbPenKey = highEnemyHeal ? 'mortal' : 'ldr';
      const sbItemKeys = ['yuntal', 'gunmetal', 'shieldbow', 'ie', 'dd', sbPenKey];
      const sbNotes = [
        '1.º Rush: +50 AD + 45% AS + 50% Crit escalable + Ráfaga 30% AS',
        'Nv.11: +45% AS + 5% Robo de vida (sobra AS con Yun Tal sin usar Presteza)',
        '2.º: 100% Crit con Yun Tal + Escudo Salvavidas para duelos 1v9',
        '3.º: Filo Infinito (+65 AD + 40% Daño Crítico masivo en HoB + E-Q-R)',
        '4.º: Baile de la Muerte (+60 AD + 50 Arm + 30% Daño Diferido anti-burst)',
        highEnemyHeal ? 'Último: 40% Cortacuras + Penetración' : 'Último: +40% Penetración Armadura para derretir todo'
      ];
      const sbResolvedItems = sbItemKeys.map((k, idx) => ({ slot: idx + 1, key: k, ...ITEMS_DB[k], note: sbNotes[idx] }));
      const sbGoldNum = sbResolvedItems.reduce((acc, it) => acc + (it.gold || 0), 0);
      const sbTotalGold = `${sbGoldNum.toLocaleString('en-US')}G`;

      const sbBestBacks = resolveBackList([
        {
          name: '★ Espadón (Yun Tal 1.º)',
          gold: 1300,
          items: ['bfsword'],
          scoreLane: 495,
          desc: '+40 AD directo hacia Yun Tal: burst máximo en tus 3 golpes de Lluvia de Cuchillas.'
        },
        {
          name: '★ Honda de Explorador + Espada Larga + Botas',
          gold: 1250,
          items: ['slingshot', 'longsword', 'boots'],
          scoreLane: 468,
          desc: '+20% AS + 10 AD + +25 MS: piezas directas de Yun Tal + movilidad para cazar en línea.'
        },
        {
          name: 'Honda de Explorador + Espada Larga (Reset 950G)',
          gold: 950,
          items: ['slingshot', 'longsword'],
          scoreLane: 418,
          desc: 'Back temprano con 100% componentes de Yun Tal cuando te fuerzan reset pre-Nv.5.'
        }
      ]);

      const sbRunes = {
        name: `[MAVA COACH] ${math.name} Off-Meta HoB + Tesoros`,
        keystoneName: 'Lluvia de cuchillas',
        shortSubLabel: 'HoB · Impacto · Tesoros | Linaje + Derribado',
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Domination/HailOfBlades/HailOfBlades.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
        primaryStyleId: 8100,
        subStyleId: 8000,
        // Bloodline (9103) + Cut Down (8017): lifesteal + max HP sin AS extra porque Yun Tal + Graves cubren el AS!
        selectedPerkIds: [9923, 8143, 8140, 8135, 9103, 8017, 5005, 5008, 5011],
        summary: 'Lluvia de cuchillas + Impacto repentino + Recuerdo macabro + Cazador de tesoros (+450G) | Leyenda: Linaje (Robo de vida) + Derribado (Cut Down) — sin Presteza porque Yun Tal + Graves cubren el AS'
      };
      const sbSummoners = [resolveSpell(14), resolveSpell(4)]; // D = Prender, F = Destello
      const sbSituational = buildYasuoYoneSituational(sbPenKey === 'mortal' ? ['mortal'] : [], 'snowball');
      const sbSuperBuild = resolveSuperBuild({
        title: '★ Vender Botas → Soberbia (Hubris) [Off-Meta Yun Tal 1v9]',
        items: ['yuntal', 'shieldbow', 'ie', 'dd', sbPenKey, 'hubris'],
        metrics: 'Q Cap mantenido (Yun Tal +45%/+30% AS) · 8.10×+ Dmg · Escudo + DD + AD infinito',
        desc: 'Yun Tal mantiene la fluidez de la Q sin botas en Nv.18: vende Gunmetal por Soberbia (+60 AD, +18 Letalidad y estatuas infinitas) para rematar 1v9.'
      });

      const sbItemSetJson = makeSingleBuildItemSet({
        modeTitle: '3. Off-Meta Snowball 1v9',
        starter: starterItem,
        bestBacks: sbBestBacks,
        buildItems: sbResolvedItems,
        totalGold: sbTotalGold,
        routeDmg: '7.55×+ (1v9 Bruiser-Crit)',
        extraEarlyItems: highEnemyHeal ? [{ id: '3123', count: 1 }] : [],
        situationalList: sbSituational,
        superBuild: sbSuperBuild
      });

      snowballBuild = {
        mode: 'snowball',
        label: 'Snowball Off-Meta 1v9 (HoB + Tesoros)',
        selectedRouteName: '★ RUTA OFF-META · LLUVIA DE CUCHILLAS + YUN TAL + ARCOESCUDO → IE',
        routeReason: 'HoB + Impacto + Cazador de Tesoros (+450G) + Linaje (Robo de vida)/Derribado: Yun Tal + Graves cubren el AS y Arcoescudo → IE → Baile de la Muerte → Lord Dominik cierran 1v9.',
        routeMetrics: { dmg: '7.55×+ (All-In HoB)', ehp40: '9,150 EHP (SB + DD)', score: 'Snowball Máximo' },
        totalGold: sbTotalGold,
        starterItem,
        bestBacks: sbBestBacks,
        firstBackCart: sbBestBacks[0],
        buildItems: sbResolvedItems,
        situationalPivots: sbSituational,
        superBuild: sbSuperBuild,
        summonerSpells: sbSummoners,
        spellReason: 'Prender (D) + Destello (F): asegura solo-kill temprana para cobrar Cazador de Tesoros y escalar Linaje.',
        runes: sbRunes,
        itemSetJson: sbItemSetJson
      };
    } else {
      // Akali Snowball 1v9 (Electrocutar + Impacto + Cazador de Tesoros | Claridad Mental + Derribado)
      const sbItemKeys = ['stormsurge', 'spellslingers', 'mejai', 'shadowflame', 'voidstaff', 'rabadon'];
      const sbNotes = [
        '1.º Rush barato (2,800G): +90 AP + 15 MPen + +6% MS + Descarga',
        'Nv.11: +20 MPen + 8% MPen (daño casi verdadero)',
        'Snowball 1v9 (1,500G): hasta +145 AP + +10% MS',
        'Críticos mágicos <40% HP para borrar en E1-E2-Q',
        '+40% Pen Mágica obligatoria en mid/late',
        '+30% AP Total (techo >850 AP con Mejai)'
      ];
      const sbBestBacks = resolveBackList([
        {
          name: '★ Alternador Hextech + Sello Oscuro',
          gold: 1450,
          items: ['alternator', 'darkseal'],
          scoreLane: 492,
          desc: '+60 AP + +50 HP + Descarga del Alternador y cargas de Gloria desde el minuto 5.'
        },
        {
          name: '★ Brisa de Éter + Botas',
          gold: 1200,
          items: ['aether', 'boots'],
          scoreLane: 460,
          desc: '+30 AP + +25 MS + +4% MS hacia Sobrecarga Tormentosa para roamear bot/top.'
        },
        {
          name: 'Sello Oscuro + Tomo Amp. + Botas (Reset 1,050G)',
          gold: 1050,
          items: ['darkseal', 'amptome', 'boots'],
          scoreLane: 445,
          desc: 'Back económico ideal hacia Alternador + Mejai sin perder ritmo de oleada.'
        }
      ]);
      const sbResolvedItems = sbItemKeys.map((k, idx) => ({ slot: idx + 1, key: k, ...ITEMS_DB[k], note: sbNotes[idx] }));
      const sbGoldNum = sbResolvedItems.reduce((acc, it) => acc + (it.gold || 0), 0);
      const sbTotalGold = `${sbGoldNum.toLocaleString('en-US')}G`;
      const sbRunes = {
        name: '[MAVA COACH] Akali Off-Meta 1v9 Tesoros + Mejai',
        keystoneName: 'Electrocutar',
        shortSubLabel: 'Electrocutar · Impacto · Tesoros | Claridad + Derribado',
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Domination/Electrocute/Electrocute.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
        primaryStyleId: 8100,
        subStyleId: 8000,
        selectedPerkIds: [8112, 8143, 8140, 8135, 8009, 8017, 5008, 5008, 5011],
        summary: 'Electrocutar + Impacto repentino + Recuerdo macabro + Cazador de tesoros (+450G) | Claridad mental + Derribado (Cut Down +8%)'
      };
      const sbSummoners = [resolveSpell(14), resolveSpell(4)]; // D = Prender, F = Destello
      const sbSituational = buildAkaliSituational(sbItemKeys, 'snowball');
      const sbSuperBuild = resolveSuperBuild({
        title: '★ Vender Botas → Maldición del Liche (+12% MS + >1,000 AP)',
        items: ['stormsurge', 'mejai', 'shadowflame', 'voidstaff', 'rabadon', 'lichbane'],
        metrics: '4.45×+ Dmg (>8,000 R / >1,000 AP con Mejai) · +22% MS combinado',
        desc: 'Al vender Spellslinger\'s por Maldición del Liche sumas +6% MS sobre Stormsurge (+6%) y Mejai (+10%), borrando a un carry de R1-Q-Pasiva sin necesitar botas.'
      });

      const sbItemSetJson = makeSingleBuildItemSet({
        modeTitle: '3. Off-Meta Snowball 1v9',
        starter: starterItem,
        bestBacks: sbBestBacks,
        buildItems: sbResolvedItems,
        totalGold: sbTotalGold,
        routeDmg: '4.35×+ (7,800+ R)',
        extraEarlyItems: highEnemyHeal ? [{ id: '3916', count: 1 }] : [],
        situationalList: sbSituational,
        superBuild: sbSuperBuild
      });

      snowballBuild = {
        mode: 'snowball',
        label: 'Snowball Off-Meta 1v9 (Tesoros + Mejai)',
        selectedRouteName: '★ RUTA OFF-META · TORMENTA + MEJAI + LLAMASOMBRÍA',
        routeReason: 'Electrocutar + Impacto + Cazador de Tesoros (+450G) + Claridad Mental/Derribado: aceleración extrema con Mejai y +16% MS para carrilear solo.',
        routeMetrics: { dmg: '4.35×+ (7,800+ R)', ehp40: '5,650 EHP (Asesina 1v9)', score: 'Snowball Máximo' },
        totalGold: sbTotalGold,
        starterItem,
        bestBacks: sbBestBacks,
        firstBackCart: sbBestBacks[0],
        buildItems: sbResolvedItems,
        situationalPivots: sbSituational,
        superBuild: sbSuperBuild,
        summonerSpells: sbSummoners,
        spellReason: 'Prender (D) + Destello (F): máxima presión de solo-kill en Nv.3–6 para cargar Sello Oscuro y Cazador de Tesoros.',
        runes: sbRunes,
        itemSetJson: sbItemSetJson
      };
    }

    return {
      key: cKey,
      id: math.id,
      name: math.name,
      ddKey: capKey,
      portrait: math.portrait,
      splash: math.splash,
      accent: math.accent,
      available: !isBanned && !isTaken,
      unavailableReason: isBanned ? 'BANEADO EN DRAFT' : isTaken ? 'YA PICKEADO' : null,
      isMyCurrentPick: myCurrentPick.poolKey === cKey,
      myPickStatus: myCurrentPick.poolKey === cKey ? myCurrentPick.status : null,
      score: finalScore,
      scorePct,
      tierLabel: finalScore >= 8.5 ? 'S+ PICK IDEAL' : finalScore >= 7.5 ? 'S MUY FUERTE' : finalScore >= 6.5 ? 'A JUGABLE' : finalScore > 0 ? 'B RIESGO ALTO' : 'BLOQUEADO',
      factors: factors.map(f => ({ ...f, deltaPct: Math.round(f.delta * 10) })),
      summonerSpells,
      spellReason,
      selectedRouteName: baseRoute.badge,
      routeReason,
      routeMetrics: baseRoute.metrics,
      totalGold: baseRoute.totalGold,
      starterItem,
      bestBacks: compBestBacks,
      firstBackCart: compFirstBackCart,
      buildItems: resolvedBuildItems,
      situationalPivots,
      superBuild: compSuperBuild,
      runes: runePayload,
      itemSetJson: compItemSetJson,
      compBuild,
      laneBuild,
      snowballBuild
    };
  });

  // Sort by score descending
  recommendations.sort((a, b) => b.score - a.score);

  // Live In-Game Real-Time Next-Buy Advisor (when port 2999 is active!)
  let liveInGameAdvice = null;
  if (inGame) {
    const gold = inGame.currentGold || 0;
    const ownedIds = new Set((inGame.myItems || []).map(i => String(i.id)));
    const activeChampRec = recommendations.find(r => r.name.toLowerCase() === String(inGame.championName || '').toLowerCase()) || recommendations[0];

    // Check if any enemy already bought healing or heavy armor/MR in real-time
    const nextCoreItem = activeChampRec.buildItems.find(it => !ownedIds.has(String(it.id)));
    let pocketAction = '';
    if (inGame.level <= 6 && gold >= 1000 && gold < 1600) {
      pocketAction = `Tienes ${gold}G en bolsillo (Nv.${inGame.level}): compra tu carrito #1 (${activeChampRec.firstBackCart.name}) + 1 Control Ward (75G). ¡NO compres botas Tier 2 directas!`;
    } else if (nextCoreItem && gold >= nextCoreItem.gold) {
      pocketAction = `¡Tienes ${gold}G! Busca crash de oleada inmediato y resetea para cerrar ${nextCoreItem.name} (${nextCoreItem.gold}G) antes del próximo objetivo.`;
    } else if (nextCoreItem) {
      pocketAction = `Próximo pico objetivo: ${nextCoreItem.name} (te faltan ${Math.max(0, nextCoreItem.gold - gold)}G). ${gold >= 75 && !ownedIds.has('2055') ? 'Reserva 75G para Control Ward en sidelane.' : ''}`;
    }

    liveInGameAdvice = {
      ...inGame,
      nextCoreItem,
      pocketAction,
      kpiAlert: inGame.deaths >= 4
        ? `⚠ Alerta KPI Riesgo: Llevas ${inGame.deaths} muertes (límite objetivo ≤ 4.2). Juega estrictamente alrededor de visión aliada y no empujes T2 sin ver al jungla rival.`
        : `✅ Ritmo KPI Muertes bajo control (${inGame.deaths}/4) · CS actual: ${inGame.csPerMin}/min.`
    };
  }

  const allyTotalKnown = allyAd + allyAp;
  const allyAdRatio = allyTotalKnown > 0 ? Math.round((allyAd / allyTotalKnown) * 100) : 0;
  const allyDamageSplit = allyTotalKnown > 0 ? `${allyAdRatio}% AD / ${100 - allyAdRatio}% AP` : 'Sin datos';
  const computedDraftCompleted = Boolean(inGame) ||
    (typeof draftCompleted === 'boolean' ? draftCompleted : activeEnemies.length >= 5) ||
    String(timerPhase || '').toUpperCase() === 'FINALIZATION';
  const flexAlerts = activeEnemies
    .filter(e => e.isFlex && Array.isArray(e.flexRoles) && e.flexRoles.length > 1)
    .map(e => ({
      name: e.name,
      assignedRole: e.role,
      confidence: e.roleConfidence,
      alternatives: e.flexRoles.slice(1).map(f => `${f.role} ${f.pct}%`).join(' / ')
    }));

  const intendedChamp = (myCurrentPick.ddKey || myCurrentPick.name)
    ? myCurrentPick
    : (recommendations.find(r => r.key === String(preferredChampKey || '').toLowerCase()) || recommendations[0]);
  const banRecommendations = buildBanRecommendations({
    intendedChamp,
    position: pos,
    activeAllies,
    activeEnemies,
    bannedKeys,
    pickedKeys,
    allyAd,
    allyAp,
    allyKnockups: knockupAlliesNames,
    allChampions
  });

  return {
    context: {
      position: pos,
      isBlindPick: effectiveBlind,
      enemyLaner: enemyLanerObj?.name || null,
      enemyLanerConfidence: enemyLanerObj?.roleConfidence || (enemyLanerObj ? 100 : 0),
      enemyLanerFlex: enemyLanerObj?.flexRoles || [],
      myCurrentPick,
      alliesCount: activeAllies.length,
      enemiesCount: activeEnemies.length,
      teamsCompleted: activeEnemies.length >= 5 && activeAllies.length >= 4,
      draftCompleted: computedDraftCompleted,
      buildsReady: computedDraftCompleted,
      timerPhase: String(timerPhase || ''),
      predictedEnemies: predictedEnemySlots,
      flexAlerts,
      allyAdCount: allyAd,
      allyApCount: allyAp,
      allyDamageSplit,
      allyKnockups: knockupAlliesNames,
      enemyDamageSplit: `${enemyAdRatio}% AD / ${enemyApRatio}% AP`,
      highEnemyCC,
      highEnemyHeal,
      highEnemyTank
    },
    bestPick: recommendations[0],
    recommendations,
    banRecommendations,
    liveInGameAdvice
  };
}
