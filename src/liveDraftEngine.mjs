// Real-Time 0.0–10.0 Champion Pool Scoring Engine (Yasuo / Yone / Akali)
// Evaluates Position (MID/TOP), Blind vs Counter Pick, Ally Knockups & AD/AP Mix, Enemy Counters/CC/Healing,
// and Outputs Exact LoLMath 26.23 Mathematical Build + Dynamic Pivots + Runes + Summoner Spells + Riot ItemSet JSON

import { ITEMS_DB, CHAMPIONS_MATH, ENEMY_ARCHETYPES } from './lolMathData.mjs';
import { resolveSpell, resolveSpellsFlashOnF } from './opggClient.mjs';
import { getLolalyticsPairSync, getLolalyticsMatchupSync } from './lolalyticsClient.mjs';
import { CANONICAL_ROLES, normalizeRoleCode, predictTeamRoles } from './rolePredictor.mjs';
import {
  classifyUniversalChampion,
  evaluateUniversalChampion,
  getChampionCounters,
  resolveUniversalItem,
  selectLolalyticsCarryBoots,
  adaptLolalyticsIdsToCompo,
  resolveLolalyticsRunePayload,
  resolveLolalyticsStarter,
  buildSmartBacksFromItem1,
  buildSafeLateModeSpec,
  buildPureLolalyticsThreeModes,
  makeUniversalItemSet,
  enrichSummonersRiftItemSet
} from './universalChampEngine.mjs';

const RUNE_IMG_BASE_CORE = 'https://ddragon.leagueoflegends.com/cdn/img/';

/**
 * 4th Custom Carry Build preserved strictly for Yasuo, Yone (HoB + Yun Tal) and Akali (Rojas + Amarillas).
 */
function buildCoreCustomFourthBuild({
  cKey,
  math,
  pos = 'MID',
  enemyLanerObj = null,
  highEnemyHeal = false,
  itemCatalog = {},
  ddragonVersion = '16.23.1',
  scorePct = 80
}) {
  if (cKey !== 'yasuo' && cKey !== 'yone' && cKey !== 'akali') return null;

  const isWind = cKey === 'yasuo' || cKey === 'yone';
  const starterKey = isWind ? 'dblade' : 'dring';
  const starterItem = resolveUniversalItem(starterKey, itemCatalog, ddragonVersion);
  const starterItems = [starterItem, resolveUniversalItem('2003', itemCatalog, ddragonVersion)];
  const spells = pos === 'JGL' ? [resolveSpell(11), resolveSpell(4)] : [resolveSpell(14), resolveSpell(4)];

  let itemKeys;
  let notes;
  let runes;
  let label;
  let lolalyticsStats;
  let selectedRouteName;
  let routeReason;
  let bootReason;
  let spellReason;
  let dmgTag;

  if (isWind) {
    const sbPenKey = highEnemyHeal ? 'mortal' : 'ldr';
    itemKeys = ['yuntal', 'gunmetal', 'shieldbow', 'ie', 'dd', sbPenKey];
    notes = [
      '1.º Rush: +50 AD + 45% AS + 50% Crit escalable + Ráfaga 30% AS',
      'Nv.11: +45% AS + 5% Robo de vida (domina duelos desde early)',
      '2.º: 100% Crit con Yun Tal + Escudo Salvavidas',
      '3.º: Filo del Infinito (+65 AD + 40% Daño Crítico masivo en HoB)',
      '4.º: Danza de la Muerte (+60 AD + 50 Arm + Daño Diferido)',
      highEnemyHeal ? 'Último: 40% Cortacuras + Penetración' : 'Último: +40% Penetración Armadura'
    ];
    runes = {
      name: `[MAVA COACH] ${math.name} Lluvia de Espadas + Yun Tal`,
      keystoneName: 'Lluvia de Espadas',
      shortSubLabel: 'HoB · Impacto Súbito · Tesoros | Linaje + Corte',
      keystoneIcon: `${RUNE_IMG_BASE_CORE}perk-images/Styles/Domination/HailOfBlades/HailOfBlades.png`,
      primaryStyleIcon: `${RUNE_IMG_BASE_CORE}perk-images/Styles/7200_Domination.png`,
      subStyleIcon: `${RUNE_IMG_BASE_CORE}perk-images/Styles/7201_Precision.png`,
      primaryStyleId: 8100,
      subStyleId: 8000,
      selectedPerkIds: [9923, 8143, 8140, 8135, 9103, 8017, 5005, 5008, 5011],
      summary: 'Lluvia de Espadas + Impacto Súbito + Recuerdos Macabros + Cazador de Tesoros | Linaje + Corte · Frag: +10% AS · +9 Adaptable · +65 Salud Plana'
    };
    label = 'HoB · Yun Tal';
    lolalyticsStats = 'Lluvia de Espadas + Salud plana';
    selectedRouteName = '🔥 4.ª CUSTOM · LLUVIA DE ESPADAS + YUN TAL';
    routeReason = `Build HoB + Yun Tal (Lluvia de Espadas + Impacto Súbito + Tesoros + Linaje + Corte + +65 Salud Plana)${enemyLanerObj ? ` vs ${enemyLanerObj.name}` : ''}: Yun Tal → Arcoescudo → Filo del Infinito para solo-kill temprana.`;
    bootReason = 'Grebas de Armacero (T3) · +45% AS + 5% Robo de vida.';
    spellReason = 'Ignición (D) + Destello (F): máxima letalidad Nv.2–6 para cobrar Cazador de Tesoros.';
    dmgTag = 'HoB + Yun Tal 1v9';
  } else {
    itemKeys = ['gunblade', 'spellslingers', 'mejai', 'shadowflame', 'voidstaff', 'rabadon'];
    notes = [
      '1.º Spike híbrido + Omnivamp + Activa lenta (3,000G)',
      'Nv.11: +20 MPen + 8% MPen para borrar objetivos',
      'Snowball 1v9 (1,500G): hasta +145 AP + +10% MS',
      'Críticos mágicos <40% HP para rematar en E1-E2-Q',
      '+40% Pen Mágica en mid/late',
      '+30% AP Total (techo >850 AP con Mejai)'
    ];
    runes = {
      name: `[MAVA COACH] ${math.name} Electrocutar Rojas + Amarillas`,
      keystoneName: 'Electrocutar',
      shortSubLabel: 'Electrocutar · Impacto Súbito · Tesoros | Conc. Profunda + Corte',
      keystoneIcon: `${RUNE_IMG_BASE_CORE}perk-images/Styles/Domination/Electrocute/Electrocute.png`,
      primaryStyleIcon: `${RUNE_IMG_BASE_CORE}perk-images/Styles/7200_Domination.png`,
      subStyleIcon: `${RUNE_IMG_BASE_CORE}perk-images/Styles/7201_Precision.png`,
      primaryStyleId: 8100,
      subStyleId: 8000,
      selectedPerkIds: [8112, 8143, 8140, 8135, 8009, 8017, 5008, 5008, 5011],
      summary: 'Electrocutar + Impacto Súbito + Recuerdos Macabros + Cazador de Tesoros | Concentración Profunda + Corte · Frag: Adaptable · Adaptable · +65 Salud Plana'
    };
    label = 'Rojas + Amarillas';
    lolalyticsStats = 'Electrocutar + Salud plana';
    selectedRouteName = '🔥 4.ª CUSTOM · ROJAS + AMARILLAS (SABLEPISTOLA)';
    routeReason = `Runas Rojas + Amarillas (Electrocutar + Impacto Súbito + Tesoros | Conc. Profunda + Corte + +65 Salud Plana)${enemyLanerObj ? ` vs ${enemyLanerObj.name}` : ''}: Sablepistola → Mejai → Lumbría para snowball 1v9.`;
    bootReason = 'Zapatos de Lanzahechizos (T3) · +20 MPen plana + 8% MPen.';
    spellReason = 'Ignición (D) + Destello (F): asegura kill temprana en Nv.3–6 para cargar Sello y Tesoros.';
    dmgTag = 'Burst / Snowball AP';
  }

  const buildItems = itemKeys.map((k, idx) => ({
    slot: idx + 1,
    key: k,
    ...ITEMS_DB[k],
    note: notes[idx]
  }));
  const totalGold = `${buildItems.reduce((acc, it) => acc + Number(it.gold || 0), 0).toLocaleString('en-US')}G`;
  const itemSetJson = makeUniversalItemSet({
    champMeta: { id: math.id, name: math.name },
    pos,
    modeTitle: `4.ª ${label}`,
    buildBlockPrefix: 'Build Personalizada',
    starter: starterItem,
    bestBacks: [],
    buildItems,
    situationalList: [],
    superBuild: null,
    extraEarlyIds: [],
    dmg: isWind ? 'AD' : 'AP'
  });

  return {
    mode: 'offmeta',
    label,
    targetEnemyName: enemyLanerObj?.name || null,
    selectedRouteName,
    routeReason,
    bootReason,
    lolalyticsStats,
    hasMatchupData: false,
    skillMax: 'Q > E > W',
    routeMetrics: { dmg: dmgTag, ehp40: isWind ? '100% Crit Snowball' : 'Asesino Snowball', score: `${scorePct}% Match` },
    totalGold,
    starterItem,
    starterItems,
    bestBacks: [],
    firstBackCart: null,
    buildItems,
    situationalPivots: [],
    superBuild: null,
    summonerSpells: spells,
    spellReason,
    runes,
    itemSetJson
  };
}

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

const ENEMY_ARCHETYPES_CI = new Map(
  Object.entries(ENEMY_ARCHETYPES).map(([key, val]) => [key.toLowerCase(), val])
);

function getEnemyArch(champ) {
  const k = normKey(champ);
  if (!k) return null;
  return ENEMY_ARCHETYPES[k] || ENEMY_ARCHETYPES_CI.get(k.toLowerCase()) || null;
}

function inferChampDamageType(champ, allChampions) {
  const k = normKey(champ);
  if (!k) return null;
  const arch = getEnemyArch(champ);
  if (arch && arch.dmg !== 'MIX') return arch.dmg; // 'AD' | 'AP'
  const dd = (allChampions || []).find(c => c.ddKey.toLowerCase() === k.toLowerCase() || c.name.toLowerCase() === String(champ?.name || '').toLowerCase());
  const cls = classifyUniversalChampion(dd || { ddKey: k, name: champ?.name || k, tags: dd?.tags || [], info: dd?.info || {} });
  if (cls?.dmg === 'AP' || cls?.dmg === 'AD') return cls.dmg;
  return arch?.dmg || 'AD';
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
  const pos = normalizeRoleCode(position) || 'MID';

  const findDd = k => (allChampions || []).find(c =>
    c.ddKey.toLowerCase() === String(k || '').toLowerCase()
    || c.name.toLowerCase() === String(k || '').toLowerCase()
  );

  const intendedKey = String(intendedChamp?.ddKey || intendedChamp?.name || '').toLowerCase();
  const forMyPick = [];
  const usedBanKeys = new Set();

  // 1. Direct counters against intended pick
  let counterList = ROLE_BAN_PRIORITY[intendedKey]?.[pos] || ROLE_BAN_PRIORITY[intendedKey]?.MID || getChampionCounters(intendedKey) || [];
  if (!counterList.length) {
    // Fallback by archetype / tags for non-pool champions
    const ddIntended = findDd(intendedChamp?.ddKey || intendedChamp?.name);
    const tags = ddIntended?.tags || [];
    if (pos === 'JGL') counterList = ['Rammus', 'Graves', 'Viego', 'Elise', 'Poppy'];
    else if (pos === 'SUP') counterList = ['Lulu', 'Nautilus', 'Pyke', 'Thresh', 'Morgana'];
    else if (tags.includes('Assassin')) counterList = ['Lissandra', 'Malzahar', 'Pantheon', 'Lulu', 'Poppy'];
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

const ROLE_CARRY_POOL = {
  MID: ['Sylas', 'Ahri', 'Aurora', 'Viktor', 'Syndra', 'Kassadin', 'Ekko', 'Zed', 'Akshan', 'Katarina', 'Lux', 'Brand', 'TwistedFate', 'Locke'],
  TOP: ['Ambessa', 'Riven', 'Aatrox', 'Darius', 'Jax', 'Fiora', 'Camille', 'Gwen', 'Mordekaiser', 'Ornn', 'KSante', 'Malphite', 'Kayle', 'Irelia'],
  JGL: ['Viego', 'Khazix', 'LeeSin', 'Diana', 'Evelynn', 'Amumu', 'Zac', 'Nocturne', 'JarvanIV', 'Briar', 'MasterYi', 'Belveth'],
  ADC: ['Jinx', 'Kaisa', 'Caitlyn', 'Lucian', 'Vayne', 'Draven', 'Ashe', 'MissFortune', 'Yunara', 'Ezreal', 'Samira', 'Twitch'],
  SUP: ['Nautilus', 'Thresh', 'Lulu', 'Lux', 'Brand', 'Zyra', 'Rakan', 'Leona', 'Morgana', 'Pyke', 'Senna', 'Bard']
};

const HOW_TO_PLAY_TIPS = {
  Ahri: [
    'Su Encanto (E) inicia todo su combo: mantén súbditos entre tú y ella en línea.',
    'Tras gastar R (3 cargas) o Q en oleada, tienes 8-12s para castigar agresivo o forzar all-in.',
    'Suele pushear y roamear rápido; pon ward en el río en minuto 3:30 y avisa con pings si desaparece.'
  ],
  Lux: [
    'Esquiva su Q (atadura) lateralmente y castiga el cooldown de 10s inmediatamente.',
    'Nunca te pongas dentro de los minions magos cuando su E esté disponible para evitar poke doble.',
    'Sin Q disponible es papel puro: busca all-in desde Nv.3–6 con Ignición / Extenuación.'
  ],
  Syndra: [
    'Su E (Empujar bolas) es su única defensa; si la falla tienes ventana libre de kill.',
    'Mantente móvil en ángulo diagonal respecto a sus esferas en el suelo para no comerte stun largo.',
    'Respeta su burst de ejecución con R por debajo del 35% HP.'
  ],
  Zed: [
    'Su sombra W tiene ~18–20s de CD en early: en cuanto la use para pokear, abusa de la línea.',
    'Al usar R siempre aparece detrás de tu campeón respecto a donde lanzó la sombra.',
    'Equipa Extenuación o Zhonya/Armadura temprana si toma ventaja y no le regales kills en río.'
  ],
  Yasuo: [
    'Rompe su escudo pasivo con un toque rápido antes de comprometer tu combo fuerte.',
    'No pelees dentro de tu oleada de súbditos donde tiene dashes infinitos con E.',
    'Pide gank o baitea su Muro de Viento (W · 25s CD) antes de usar tu skill clave.'
  ],
  Yone: [
    'Castiga su retorno de E: su cuerpo real queda marcado y predecible al acabarse el alma.',
    'Esquiva su Q3 cargado lateralmente y respeta su all-in de Nv.6.',
    'Su early Nv.1–3 es vulnerable a trades cortos antes de que cierre velocidades de ataque.'
  ],
  Akali: [
    'Si su Velo (W) está activo no te quedes dentro peleando: aléjate 4 segundos y retoma cuando se vaya.',
    'Esquiva su E1 para negarle la entrada gratis de R1→E2→R2.',
    'Corta su robo de vida de Sablepistola/Omnivamp en escaramuzas medias con Ignición o Cortacuras.'
  ],
  Viktor: [
    'Castiga su early antes de que evolucione su E; su cooldown inicial es alto.',
    'Sal rápido de su campo gravitatorio W para evitar el stun en pelea.',
    'Cuidado con sus trades cortos Q + básico potenciado en Nv.1–4.'
  ],
  Fizz: [
    'Nunca gastes tu habilidad principal mientras conserve su E (salto invulnerable).',
    'Presiónale oleada en Nv.1–2 cuando solo tiene cuerpo a cuerpo para forzarle a farmear bajo torre.',
    'Esquiva su tiburón (R) a larga distancia y mantén distancia en Nv.6.'
  ],
  Sylas: [
    'Compra Cortacuras (800G) o guarda Ignición para reducir la curación masiva de su W.',
    'Su cadena E2 pasa por encima de ti si te quedas quieto sin minions delante.',
    'Vigila qué Ultimate aliada puede robarte antes de iniciar teamfight.'
  ],
  Aatrox: [
    'Cortacuras obligatorio en early: anula su curación en peleas extendidas.',
    'Esquiva los bordes de Q1/Q2 entrando hacia su cuerpo en lugar de correr hacia atrás en línea recta.',
    'Sal lateralmente de su W (cadenas) para que no te devuelva al centro.'
  ],
  Darius: [
    'Nunca le regales 5 marcas de hemorragia en Nv.1–5; mantén trades cortos.',
    'Cuando cargue su Q, entra pegado a él (mango) para evitar el filo exterior y su curación.',
    'Si gasta E (gancho · 24s CD), tienes ventaja clara para tradear.'
  ],
  Ambessa: [
    'Castiga sus huecos de energía tras encadenar 3–4 habilidades.',
    'Esquiva su R en línea recta lateralmente y respeta su escudo de Eclipse + Cielo Desgarrado.',
    'No dejes que encadene resets en peleas divididas; agrupa con CC.'
  ],
  Jax: [
    'Respeta completamente su Contraataque (E · esquiva básicos 2s + stun) antes de tradear a autoataques.',
    'En cuanto pierda su E en top, tienes 12–15s de superioridad absoluta.',
    'No alargues el duelo cuerpo a cuerpo cuando su pasiva de AS esté al máximo.'
  ],
  Pantheon: [
    'Su stun point-and-click W + escudo E gana todos los trades cortos Nv.1–5.',
    'Espera a que use su E o quédate detrás de su escudo para colar el daño real.',
    'Pingea siempre en Nv.6 cuando desaparezca: su R cae rápido sobre Mid/Bot.'
  ],
  Katarina: [
    'Nunca pises las dagas en el suelo; aléjate del círculo antes de que caigan.',
    'Guarda tu CC duro exclusivamente para cancelar su R (Loto Mortal) al instante.',
    'Pingea sus roams al río; si no saca kills en Bot se queda muy atrás.'
  ]
};

function buildHowToPlayTips({ champName, champDmg, enemyLanerObj, enemyLanerKey, activeEnemies, highEnemyHeal, highEnemyCC, compBurstThreats, enemyJunglerObj, pos }) {
  if (!enemyLanerObj || !enemyLanerKey) {
    return [
      `Blind Pick (${pos}): controla el centro de la oleada en Nv.1–3 y no uses tu escape sin visión del jungla rival${enemyJunglerObj ? ` (${enemyJunglerObj.name})` : ''}.`,
      'Haz tu primer reset con oro exacto del Carrito #1 + Control Ward (75G) para dominar el primer objetivo.',
      `Escala hacia tu build Carry 1v9 (${champDmg === 'AP' ? 'Penetración + Burst' : 'Daño + Omnivamp/Defensa'}) buscando picks aislados o flancos en minuto 14+.`
    ];
  }
  const baseTips = HOW_TO_PLAY_TIPS[enemyLanerKey] ? [...HOW_TO_PLAY_TIPS[enemyLanerKey]] : [
    `Aprovecha los cooldowns principales de ${enemyLanerObj.name} tras limpiar oleada para forzar intercambios favorables.`,
    `Controla la ola 3–4 para tener prioridad hacia río${enemyJunglerObj ? ` y evitar el gank de ${enemyJunglerObj.name}` : ''}.`,
    `Con ${champName}, busca trades en tu pico de nivel/ítems y castiga cualquier mala posición de ${enemyLanerObj.name}.`
  ];
  if (highEnemyHeal && !baseTips.some(t => /cortacuras|curaci/i.test(t))) {
    baseTips.push('Compra El Llamado del Verdugo / Orbe del Olvido (800G) en cuanto acabe la fase de líneas para frenar su curación.');
  } else if (compBurstThreats >= 2 && !baseTips.some(t => /burst|zhonya|extenuar|extenuaci/i.test(t))) {
    baseTips.push(`Ojo al burst combinado rival (${compBurstThreats} amenazas): guarda flash/defensiva o adelanta Zhonya/Danza de la Muerte.`);
  } else if (highEnemyCC && !baseTips.some(t => /cc|tenacidad|mercurio/i.test(t))) {
    baseTips.push('Composición rival con mucho CC: evita entrar el primero sin ver gastar sus stuns clave.');
  }
  return baseTips.slice(0, 4);
}

function computeTeamNeeds({ activeAllies, allChampions, allyAd, allyAp, allyKnockups, highEnemyHeal, pos }) {
  const needs = [];
  if (allyAd >= 2 && allyAp <= 0.5) needs.push({ key: 'ap', label: 'Daño Mágico', tone: 'gold' });
  else if (allyAp >= 2 && allyAd <= 0.5) needs.push({ key: 'ad', label: 'Daño Físico', tone: 'gold' });

  let frontlineScore = 0;
  let ccScore = 0;
  for (const al of activeAllies) {
    const k = normKey(al);
    const dd = (allChampions || []).find(c => c.ddKey.toLowerCase() === k.toLowerCase() || c.name.toLowerCase() === String(al.name || '').toLowerCase());
    const tags = dd?.tags || [];
    const arch = getEnemyArch(al);
    if (tags.includes('Tank') || (arch?.tank || 0) >= 2) frontlineScore += 1;
    else if (tags.includes('Fighter') || (arch?.tank || 0) >= 1) frontlineScore += 0.5;
    ccScore += (arch?.cc || (tags.includes('Tank') || tags.includes('Support') ? 1.5 : 0.6));
  }

  if (frontlineScore < 1.2 && pos !== 'ADC') needs.push({ key: 'frontline', label: 'Frontline', tone: 'amber' });
  if (ccScore < 3.6) needs.push({ key: 'cc', label: 'Control de Masas', tone: 'cyan' });
  if (!allyKnockups.length && (pos === 'TOP' || pos === 'JGL' || pos === 'SUP')) {
    needs.push({ key: 'engage', label: 'Engage', tone: 'emerald' });
  }
  if (highEnemyHeal) needs.push({ key: 'gw', label: 'Cortacuras', tone: 'crimson' });
  if (!needs.length) needs.push({ key: 'carry', label: 'Carry / Daño Mixto', tone: 'emerald' });
  return needs.slice(0, 4);
}

function buildMatchupVerdict({ champName, champScore, laneMod = 0, enemyLanerObj, pos, personal = null, isBlindPick = false }) {
  const baseWr = 50 + (champScore - 7.3) * 2.1 + laneMod * 1.1;
  const personalWr = personal && personal.games >= 8 ? Number(personal.winRate || 0) : null;
  const wr = Math.max(44.5, Math.min(57.8, Number((personalWr ? (baseWr * 0.65 + personalWr * 0.35) : baseWr).toFixed(1))));

  if (isBlindPick || !enemyLanerObj) {
    return {
      code: 'BLIND',
      headline: champScore >= 7.6 ? 'SÓLIDO EN BLIND' : 'BLIND PICK',
      subtitle: 'Sin rival confirmado en tu línea',
      bars: champScore >= 7.8 ? 3 : 2,
      color: 'cyan',
      winRatePct: wr,
      gamesLabel: personal && personal.games ? `${personal.games} partidas propias` : `Meta ${pos} · Parche 26.23`,
      summaryLine: `${champName} puede abrir fase de líneas con seguridad; mantén control de oleadas y evita regalar información temprana.`
    };
  }
  if (laneMod >= 0.6 || champScore >= 8.2) {
    return {
      code: 'FAVORABLE',
      headline: 'FAVORABLE',
      subtitle: `Ventaja clara vs ${enemyLanerObj.name}`,
      bars: 4,
      color: 'emerald',
      winRatePct: wr,
      gamesLabel: personal && personal.games ? `${personal.games} partidas propias` : `Matchup ${pos} · 26.23`,
      summaryLine: `${champName} domina los intercambios contra ${enemyLanerObj.name}: busca presión de línea, prioridad de río y snowball.`
    };
  }
  if (laneMod <= -1.1 || champScore <= 6.2) {
    return {
      code: 'HARD',
      headline: 'EXIGENTE',
      subtitle: `Matchup difícil vs ${enemyLanerObj.name}`,
      bars: 1,
      color: 'crimson',
      winRatePct: wr,
      gamesLabel: personal && personal.games ? `${personal.games} partidas propias` : `Matchup ${pos} · 26.23`,
      summaryLine: `Prioriza farmear seguro hasta tu Back #1 y castiga solo cuando ${enemyLanerObj.name} gaste su cooldown clave.`
    };
  }
  return {
    code: 'EVEN',
    headline: 'IGUALADO',
    subtitle: 'Matchup de habilidad (Skill)',
    bars: 3,
    color: 'gold',
    winRatePct: wr,
    gamesLabel: personal && personal.games ? `${personal.games} partidas propias` : `Matchup ${pos} · 26.23`,
    summaryLine: `Toma intercambios limpios aprovechando los cooldowns de ${enemyLanerObj.name} y escala hacia tus core items.`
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
  championPool = null,
  summonerBundle = null,
  allChampions = [],
  itemCatalog = {},
  runeById = {},
  ddragonVersion = '16.23.1',
  roleRates = null,
  autoPredictRoles = true,
  draftCompleted = null,
  timerPhase = '',
  inGame = null
}) {
  const pos = normalizeRoleCode(position) || 'MID';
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
  const bannedKeys = new Set((bans || []).map(b => normKey(b).toLowerCase()).filter(Boolean));

  // Resolve what champion the local player is currently hovering/picking right now (Itero-style)
  const rawPickKey = normKey(myPick);
  const matchedDdPick = (rawPickKey || myPick?.championId)
    ? (allChampions || []).find(c =>
        (myPick?.championId && c.id === Number(myPick.championId)) ||
        (rawPickKey && c.ddKey.toLowerCase() === rawPickKey.toLowerCase()) ||
        (myPick?.name && c.name.toLowerCase() === String(myPick.name).toLowerCase())
      )
    : null;
  const resolvedPickName = matchedDdPick?.name || myPick?.name || '';
  const resolvedPickDdKey = matchedDdPick?.ddKey || myPick?.ddKey || '';
  const resolvedPickIcon = matchedDdPick?.icon || myPick?.icon || '';
  const corePoolMatch = ['yasuo', 'yone', 'akali'].find(k => k === resolvedPickDdKey.toLowerCase()) || null;
  const poolMatch = corePoolMatch || (resolvedPickDdKey ? resolvedPickDdKey.toLowerCase() : null);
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
    poolKey: poolMatch,
    isCorePool: Boolean(corePoolMatch)
  };

  const pickedKeys = new Set([
    ...activeAllies.map(a => normKey(a).toLowerCase()),
    ...activeEnemies.map(e => normKey(e).toLowerCase())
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
  let enemyAd = 0, enemyAp = 0, enemyAdCount = 0, enemyApCount = 0, enemyCc = 0, enemyHeal = 0, enemyTank = 0;
  let windwallHits = 0, antiDashCount = 0, trueSightCount = 0, aaReliantCount = 0;
  const windwallNames = [], antiDashNames = [], trueSightNames = [], healNames = [];

  for (const en of activeEnemies) {
    const k = normKey(en);
    const arch = getEnemyArch(en);
    const dmg = (arch?.dmg && arch.dmg !== 'MIX') ? arch.dmg : (inferChampDamageType(en, allChampions) || 'AD');
    if (dmg === 'AD') { enemyAd += 1; enemyAdCount += 1; }
    else if (dmg === 'AP') { enemyAp += 1; enemyApCount += 1; }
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

  // Evaluate each of the 3 Core Champions: Yasuo, Yone, Akali
  const poolKeys = ['yasuo', 'yone', 'akali'];
  const recommendations = poolKeys.map(cKey => {
    const math = CHAMPIONS_MATH[cKey];
    const capKey = math.name; // 'Yasuo' | 'Yone' | 'Akali'
    const isBanned = bannedKeys.has(capKey.toLowerCase());
    const isTaken = pickedKeys.has(capKey.toLowerCase());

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
            ? 'Blind Pick #1 en Mid: E segura + W/Segundo Aire aguanta cualquier rango y escala sin depender de aliados.'
            : cKey === 'akali'
              ? 'Blind Pick sólido en Mid con Escudo de Doran + Segundo Aire + W anti-gank.'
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
    } else if (pos === 'ADC') {
      // ADC / Bot
      rawScore = cKey === 'yasuo' ? 8.4 : cKey === 'yone' ? 6.2 : 4.2;
      factors.push({
        delta: Number((rawScore - 7.0).toFixed(1)),
        text: cKey === 'yasuo' ? 'Dominante en Bot gracias a Muro de Viento (W) anulando al ADC rival.' : 'Fuera de rol óptimo en Bot.'
      });
    } else {
      // JGL / SUP
      rawScore = 4.6;
      factors.push({
        delta: -2.4,
        text: `Rol ${pos} no es principal para ${math.name}: considera elegir un campeón específico de ${pos} arriba.`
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
        factors.push({ delta: -0.4, text: 'Mucha frontline enemiga: requiere jugar Ruta 2 (Conquistador + Liandry + Báculo del Vacío).' });
      }
    }

    // 5. Personal Mastery Comfort from linked OP.GG profile
    const personal = (summonerBundle?.champDiagnostics || []).find(d => d.id === math.id);
    if (personal && personal.games >= 10) {
      const comfortBonus = personal.winRate >= 56 ? 0.4 : personal.winRate >= 52 ? 0.2 : 0.0;
      if (comfortBonus > 0) {
        rawScore += comfortBonus;
        const playerName = summonerBundle?.summoner?.gameName || 'OP.GG';
        factors.push({ delta: comfortBonus, text: `Confort personal (${playerName}): ${personal.winRate}% WR en ${personal.games} partidas clasificatorias.` });
      }
    }

    const finalScore = (isBanned || isTaken) ? 0.0 : clampScore(rawScore);
    const scorePct = Math.round(finalScore * 10);

    // ==================== SELECT OPTIMAL MATHEMATICAL BUILD, RUNES & SUMMONERS ====================
    // 1. Optimal Summoner Spells (Flash ALWAYS + Smite 11 in JGL / Ignite 14 / Exhaust 3 / TP 12 — adapted to Matchup + Enemy Comp)
    let spell2Id = 12;
    let spellReason = '';
    if (pos === 'JGL') {
      spell2Id = 11; // Smite
      spellReason = 'Castigo (D) + Destello (F): obligatorio para Jungla y control de objetivos.';
    } else if (pos === 'TOP') {
      spell2Id = 12; // TP
      spellReason = 'Teleportación en Top: asegura tempo de oleadas, reset en oleada 4 y presión dividida 1v1/1v2 antes de Barón.';
    } else if (!effectiveBlind && (isBurstMeleeAllIn || compBurstThreats >= 2) && !/Sylas|Galio|Vladimir|Swain/i.test(enemyLanerKey)) {
      spell2Id = 3; // Exhaust
      spellReason = isBurstMeleeAllIn
        ? `Extenuación (-35% daño): anula el all-in explosivo de ${enemyLanerObj?.name || 'su asesino'} y protege en escaramuzas (${compBurstThreats} amenazas de burst).`
        : `Extenuación (-35% daño): la compo rival tiene ${compBurstThreats} amenazas de burst/dive; te salva la ventana de entrada en 2v2/5v5.`;
    } else if (!effectiveBlind && (!isRangedPokeLane || highEnemyHeal) && enemyLanerObj && !/Orianna|Viktor|Syndra|Azir|Lux|Xerath|Hwei|Anivia/i.test(enemyLanerKey)) {
      spell2Id = 14; // Ignite
      spellReason = highEnemyHeal
        ? `Ignición: aplica 40% Cortacuras gratis en línea y en escaramuzas contra su curación (${healNames.join('/') || 'sustain'}), sumando kill presión sobre ${enemyLanerObj.name}.`
        : `Ignición: maximiza tu letalidad de solo-kill 1v1 desde Nv.3–6 contra ${enemyLanerObj.name}.`;
    } else {
      spell2Id = 12; // TP
      spellReason = effectiveBlind
        ? 'Teleportación en Blind Pick: blinda tu fase de línea ante cualquier rango/counter y asegura sidelane en mid-game.'
        : `Teleportación contra ${enemyLanerObj?.name || 'mago de rango'}: neutraliza el poke tras estrellar oleada 4 y da ventaja de flanqueo.`;
    }

    const summonerSpells = [resolveSpell(spell2Id), resolveSpell(4)]; // D = Ignite/Exhaust/TP, F = Flash

    // 2. Optimal Mathematical Build Route + Dynamic Situational Substitutions
    let selectedRouteIdx = 0;
    let routeReason = '';
    if (cKey === 'yasuo' || cKey === 'yone') {
      if (highEnemyCC || (highEnemyTank && antiDashCount >= 1)) {
        selectedRouteIdx = 1; // Ruta 2: Bruiser Anti-CC (BORK -> Armacero -> IE -> LDR -> DD -> Jak'Sho)
        routeReason = `Ruta 2 (Bruiser Anti-CC · 55.1% Reducción Real) por alto CC/Frontline rival (${enemyCc.toFixed(0)} pts CC).`;
      } else if (highEnemyTank && allyKnockupBonus >= 1.2 && activeEnemies.length >= 3 && enemyTank >= 6) {
        selectedRouteIdx = 0;
        routeReason = 'Ruta 1 Maestra Equilibrada con 40% Penetración + Escudo Salvavidas para derretir frontline.';
      } else if (!highEnemyCC && !highEnemyTank && activeEnemies.length >= 3 && enemyTank <= 2) {
        selectedRouteIdx = 3; // Ruta 4 Snowball 100% Crit Nv.13
        routeReason = '5 rivales blandos y poco CC: explota 100% Crítico ya en Nv.13 (+1 Daga suelta de 250G).';
      } else {
        selectedRouteIdx = 0; // Ruta 1 Maestra Equilibrada
        routeReason = `Ruta 1 Maestra Equilibrada: asegura ≥${cKey === 'yasuo' ? '1.59' : '1.55'} AS con Armacero + Escudo + Daño Diferido.`;
      }
    } else {
      if (highEnemyTank || (activeEnemies.length >= 2 && enemyTank >= 3.5)) {
        selectedRouteIdx = 1;
        routeReason = 'Ruta 2 Híbrida (#1 Score Global 397%): Liandry + Báculo del Vacío 3.º + Conquistador contra frontline.';
      } else if (highEnemyCC || antiDashCount >= 2) {
        selectedRouteIdx = 2;
        routeReason = 'Ruta 3 Anti-Focus: adelanta Zhonya al 4.º slot para garantizar tus 2.5s entre R1 y R2.';
      } else {
        selectedRouteIdx = 0;
        routeReason = 'Ruta 1 Asesina Pura (3.88× Daño · 6,976 R): Lumbría + Báculo del Vacío en Nv.15.';
      }
    }

    const baseRoute = math.routes[selectedRouteIdx];
    const dynamicItemsKeys = [...baseRoute.items];
    const dynamicNotes = [...baseRoute.notes];
    const appliedSwaps = [];

    if (cKey === 'akali') {
      // Boots rule: out of MID or vs 4+ AD/AP -> defensive boots instead of penetration
      const bootIdx = dynamicItemsKeys.findIndex(k => ['sorcs', 'spellslinger', 'spellslingers'].includes(k));
      if (bootIdx !== -1 && (pos !== 'MID' || enemyAdCount >= 4 || enemyApCount >= 4)) {
        const useMercs = enemyApCount >= 4 || (enemyAdCount < 4 && (highEnemyCC || enemyApRatio >= 50 || enemyApCount > enemyAdCount));
        dynamicItemsKeys[bootIdx] = useMercs ? 'mercs' : 'steelcaps';
        dynamicNotes[bootIdx] = enemyAdCount >= 4
          ? '4+ enemigos AD → Punteras de Acero Revestidas obligatorias'
          : enemyApCount >= 4
            ? '4+ enemigos AP → Botas de Mercurio obligatorias'
            : `Fuera de Mid (${pos}) → ${useMercs ? 'Botas de Mercurio defensivas' : 'Punteras de Acero Revestidas defensivas'}`;
        appliedSwaps.push(dynamicItemsKeys[bootIdx]);
      }
      if ((enemyApCount >= 4 || hasSuppression) && !dynamicItemsKeys.includes('banshee')) {
        const zIdx = dynamicItemsKeys.indexOf('zhonya');
        const targetIdx = zIdx !== -1 ? zIdx : 5;
        dynamicItemsKeys[targetIdx] = 'banshee';
        dynamicNotes[targetIdx] = 'Sustitución: Velo de la Banshee (MR + Escudo anti-hechizos)';
        appliedSwaps.push('banshee');
      }
    }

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
      return enrichSummonersRiftItemSet({
        title: `[MAVA COACH] ${math.name} (${pos}) · ${modeTitle} 26.23`,
        associatedChampions: [math.id],
        associatedMaps: [11],
        preferredItemSlots: cKey === 'akali'
          ? [{ id: '3146', preferredSlot: 0 }, { id: '3157', preferredSlot: 1 }]
          : [{ id: '3140', preferredSlot: 1 }, { id: '3139', preferredSlot: 1 }],
        blocks: [
          {
            type: `1. Inicio (${starter.name} ${starter.gold}G) + Reutilizable + Control Ward`,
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
      }, { dmg: cKey === 'akali' ? 'AP' : 'AD', starterId: starter.id });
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
            ? 'Cambia Danza de la Muerte o compra Fajín (1,300G) ante Malzahar, Skarner, Lissandra o Ashe.'
            : 'Sustituye 5.º/6.º slot ante Malzahar, Skarner, Mordekaiser, Lissandra o Ashe.'
        },
        {
          key: 'ga',
          ...ITEMS_DB.ga,
          tag: 'ANTI-BURST AD',
          applied: appliedList.includes('ga'),
          reason: contextMode === 'snowball'
            ? 'Alternativa a Danza de la Muerte si vas con gran bounty contra asesinos AD para proteger shutdown.'
            : 'Sustituye 6.º slot contra Full AD / asesinos para proteger tu shutdown.'
        },
        antiApActive
          ? {
              key: 'kaenic',
              ...ITEMS_DB.kaenic,
              tag: 'ANTI-DOBLE AP',
              applied: true,
              reason: 'Sustituye Danza de la Muerte (4.º/5.º) ante doble/triple mago AP explosivo (+80 MR + escudo).'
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
                  ? 'Opción en Super Build o sobre Danza de la Muerte cuando hay poco CC duro y 0 Cortacuras.'
                  : 'Sustituye Danza de la Muerte cuando hay poco CC duro y 0 Cortacuras rival.'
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
          { key: 'banshee', ...ITEMS_DB.banshee, tag: 'ESCUDO ANTI-CC', applied: hasSuppression || cleanseableCcCount >= 2, reason: 'Sustituye Lumbría si tienen Malzahar/Vi/Annie/TF y necesitas proteger tu Mejai.' },
          { key: 'oblivion', ...ITEMS_DB.oblivion, tag: 'ANTI-CURA 800G', applied: highEnemyHeal, reason: 'Compra barata (800G) en línea si tienen Aatrox, Sylas, Vladimir o Soraka.' },
          { key: 'liandry', ...ITEMS_DB.liandry, tag: 'VS FRONTLINE', applied: highEnemyTank, reason: 'Sustituye Lumbría cuando el equipo rival tiene 2+ tanques/bruisers con mucha vida.' }
        ];
      }
      return [
        { key: 'banshee', ...ITEMS_DB.banshee, tag: 'ESCUDO ANTI-CC', applied: hasSuppression, reason: 'Cambia por Lumbría/Liandry si tienen iniciación puntual (Malzahar/Vi/Annie).' },
        { key: 'liandry', ...ITEMS_DB.liandry, tag: 'VS FRONTLINE', applied: activeKeys.includes('liandry'), reason: 'Mejor que Lumbría contra 2+ tanques/bruisers (+300 HP y #1 Score).' },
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
      const resolveSlot2Name = resolveBonePlating ? 'Coraza Ósea' : 'Segundo Aire';
      const resolveSlot3Id = highEnemyCC ? 8242 : 8451;
      const resolveSlot3Name = highEnemyCC ? 'Inquebrantable' : 'Crecimiento Excesivo';
      runePayload = {
        name: `[MAVA COACH] Akali Conquistador vs Frontline`,
        keystoneName: 'Conquistador',
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/Conqueror/Conqueror.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`,
        primaryStyleId: 8000,
        subStyleId: 8400,
        selectedPerkIds: [8010, 8009, 9105, 8017, resolveSlot2Id, resolveSlot3Id, 5008, 5008, 5011],
        summary: `Conquistador + Concentración Profunda + Leyenda: Aceleración + Corte | ${resolveSlot2Name} + ${resolveSlot3Name}`
      };
    } else if (cKey === 'akali') {
      const resolveBonePlating = isBurstMeleeAllIn && !isRangedPokeLane;
      const resolveSlot2Id = resolveBonePlating ? 8473 : 8444;
      const resolveSlot2Name = resolveBonePlating ? 'Coraza Ósea' : 'Segundo Aire';
      const resolveSlot3Id = highEnemyCC ? 8242 : 8451;
      const resolveSlot3Name = highEnemyCC ? 'Inquebrantable' : 'Crecimiento Excesivo';
      runePayload = {
        name: `[MAVA COACH] Akali Electrocutar Burst`,
        keystoneName: 'Electrocutar',
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Domination/Electrocute/Electrocute.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`,
        primaryStyleId: 8100,
        subStyleId: 8400,
        selectedPerkIds: [8112, 8143, 8140, 8106, resolveSlot2Id, resolveSlot3Id, 5008, 5008, 5011],
        summary: `Electrocutar (+241–577 burst E-Q) + Impacto Súbito + Cazador Definitivo | ${resolveSlot2Name} + ${resolveSlot3Name}`
      };
    } else {
      // Yasuo / Yone player rule:
      // - Precision: Lethal Tempo (8008) + Triumph (9111) + Bloodline (9103 w/ BORK) OR Alacrity (9104 w/ Shieldbow 1st) + Cut Down (8017)
      // - Secondary Resolve: Bone Plating (8473) + Overgrowth (8451)
      const isShieldbowFirst = selectedRouteIdx === 3;
      const legendId = isShieldbowFirst ? 9104 : 9103;
      const legendLabel = isShieldbowFirst
        ? 'Leyenda: Celeridad (+18% AS · Arcoescudo 1.º)'
        : 'Leyenda: Linaje (Robo de vida · BORK+Botas cubren AS)';
      runePayload = {
        name: `[MAVA COACH] ${math.name} Triunfo + Corte (${isShieldbowFirst ? 'Celeridad' : 'Linaje'})`,
        keystoneName: 'Cadencia Letal',
        shortSubLabel: isShieldbowFirst ? 'Triunfo · Celeridad · Corte | Coraza/Crecimiento' : 'Triunfo · Linaje · Corte | Coraza/Crecimiento',
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/LethalTempo/LethalTempoTemp.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`,
        primaryStyleId: 8000,
        subStyleId: 8400,
        selectedPerkIds: [8008, 9111, legendId, 8017, 8473, 8451, 5005, 5008, 5011],
        summary: `Cadencia Letal + Triunfo + ${legendLabel} + Corte | Coraza Ósea + Crecimiento Excesivo`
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
              title: '★ Vender Botas → Arrogancia [Snowball Crit]',
              items: ['shieldbow', 'ie', 'bork', 'bt', compPenKey, 'hubris'],
              metrics: '1.43+ AS frío · 7.95×+ Dmg · 100% Crit + AD infinito',
              desc: 'Conserva BORK+BT+Shieldbow+IE y cambia botas por Arrogancia (+60 AD + 18 Letalidad) al Min 40+.'
            })
          : selectedRouteIdx === 1
            ? resolveSuperBuild({
                title: '★ Vender Botas → Arrogancia [Bruiser Anti-CC]',
                items: ['bork', 'ie', compPenKey, 'dd', 'hubris', 'jaksho'],
                metrics: math.superBuilds[1]?.metrics || '1.43+ AS frío · 6.38×+ Dmg · 2.23× DR',
                desc: 'Mantiene BORK + IE + LDR + DD + Jak\'Sho y sustituye botas por Arrogancia (+60 AD + 18 Letalidad) al Min 40+.'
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

    let compBuild = {
      mode: 'comp',
      label: 'Óptima vs Compo Enemiga',
      selectedRouteName: baseRoute.badge,
      routeReason,
      routeMetrics: baseRoute.metrics,
      totalGold: baseRoute.totalGold,
      starterItem,
      starterItems: [starterItem, resolveUniversalItem('2003', itemCatalog, ddragonVersion)],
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

    // Pure non-invented LoLalytics 3-mode output (1. Mayor Winrate | 2. Más Común | 3. Contra Matchup)
    const coreLolaPair = getLolalyticsPairSync(capKey, pos);
    const coreMatchupEntry = enemyLanerObj
      ? getLolalyticsMatchupSync(capKey, enemyLanerObj.ddKey || enemyLanerObj.name, pos)
      : null;
    const coreThreeModes = buildPureLolalyticsThreeModes({
      champMeta: {
        id: math.id,
        ddKey: capKey,
        name: math.name,
        portrait: math.portrait,
        splash: math.splash,
        tags: cKey === 'akali' ? ['Assassin'] : ['Fighter', 'Assassin']
      },
      pos,
      dmg: cKey === 'akali' ? 'AP' : 'AD',
      lolaPair: coreLolaPair,
      matchupEntry: coreMatchupEntry,
      enemyLanerObj,
      itemCatalog,
      runeById,
      ddragonVersion,
      fallbackSetKey: cKey === 'akali' ? 'elec_carry' : 'lt_carry',
      scorePct,
      starterFallbackKey: starterKey,
      skillFallback: 'Q > E > W'
    });
    const offmetaBuild = buildCoreCustomFourthBuild({
      cKey,
      math,
      pos,
      enemyLanerObj,
      highEnemyHeal,
      itemCatalog,
      ddragonVersion,
      scorePct
    });

    if (coreThreeModes) {
      const { laneBuild: pureLane, compBuild: pureComp, snowballBuild: pureSnow, lolalyticsMeta, chosenSkillMax } = coreThreeModes;
      const defaultActive = pureSnow.hasMatchupData ? pureSnow : pureComp;
      return {
        key: cKey,
        id: math.id,
        name: math.name,
        ddKey: capKey,
        portrait: math.portrait,
        splash: math.splash,
        accent: math.accent,
        singleCarryMode: false,
        skillMax: chosenSkillMax,
        lolalyticsMeta,
        available: !isBanned && !isTaken,
        unavailableReason: isBanned ? 'BANEADO EN DRAFT' : isTaken ? 'YA PICKEADO' : null,
        isMyCurrentPick: myCurrentPick.poolKey === cKey,
        myPickStatus: myCurrentPick.poolKey === cKey ? myCurrentPick.status : null,
        score: finalScore,
        scorePct,
        tierLabel: finalScore >= 8.5 ? 'S+ PICK IDEAL' : finalScore >= 7.5 ? 'S MUY FUERTE' : finalScore >= 6.5 ? 'A JUGABLE' : finalScore > 0 ? 'B RIESGO ALTO' : 'BLOQUEADO',
        factors: factors.map(f => ({ ...f, deltaPct: Math.round(f.delta * 10) })),
        summonerSpells: defaultActive.summonerSpells,
        spellReason: defaultActive.spellReason,
        selectedRouteName: defaultActive.selectedRouteName,
        routeReason: defaultActive.routeReason,
        routeMetrics: defaultActive.routeMetrics,
        totalGold: defaultActive.totalGold,
        starterItem: defaultActive.starterItem,
        starterItems: defaultActive.starterItems,
        bestBacks: defaultActive.bestBacks,
        firstBackCart: defaultActive.firstBackCart,
        buildItems: defaultActive.buildItems,
        situationalPivots: defaultActive.situationalPivots,
        superBuild: defaultActive.superBuild,
        runes: defaultActive.runes,
        itemSetJson: defaultActive.itemSetJson,
        compBuild: pureComp,
        laneBuild: pureLane,
        snowballBuild: pureSnow,
        offmetaBuild
      };
    }

    // Fallback (only if Lolalytics cache not yet available)
    const coreHe = coreLolaPair?.highElo || coreLolaPair?.oneTrick || null;
    if (coreLolaPair?.oneTrick?.items6?.length) {
      const coreOt = coreLolaPair.oneTrick;
      const coreDmg = cKey === 'akali' ? 'AP' : 'AD';
      const otBootId = coreOt.items6.find(id => [3006, 3008, 3020, 3158, 3047, 3111, 3009].includes(Number(id))) || (cKey === 'akali' ? 3020 : 3006);
      const otBootSel = selectLolalyticsCarryBoots({
        ddKey: capKey,
        pos,
        dmg: coreDmg,
        defaultBootId: otBootId,
        enemyAdCount,
        enemyApCount,
        highEnemyCC,
        enemyApRatio,
        enemyIsAp: isRangedPokeLane && cKey === 'akali'
      });
      const otAdapted = adaptLolalyticsIdsToCompo(coreOt.items6, {
        ddKey: capKey,
        pos,
        dmg: coreDmg,
        bootId: otBootSel.bootId,
        highEnemyHeal,
        highEnemyTank,
        enemyTank,
        compBurstThreats,
        enemyApRatio,
        enemyAdRatio,
        enemyApCount,
        enemyAdCount,
        enemyCount: activeEnemies.length,
        hasSuppression
      });
      const otRunes = resolveLolalyticsRunePayload({
        runeData: coreOt.runes,
        runeById,
        fallbackSetKey: cKey === 'akali' ? 'elec_carry' : 'lt_carry',
        champName: math.name,
        labelSuffix: '1Trick Lolalytics',
        preferredDmg: coreDmg
      });
      const otSt = resolveLolalyticsStarter(coreOt.start?.set, pos, coreDmg, starterKey, itemCatalog, ddragonVersion);
      const otBuildItems = otAdapted.ids.map((id, idx) => ({
        slot: idx + 1,
        key: String(id),
        ...resolveUniversalItem(String(id), itemCatalog, ddragonVersion),
        note: idx === 1 ? otBootSel.reason : (idx >= 3 ? 'Ajustado vs compo enemiga' : 'Core Most Common 1Trick')
      }));
      const otTotalGold = `${otBuildItems.reduce((s, it) => s + (it.gold || 0), 0).toLocaleString('en-US')}G`;
      const otNames = otBuildItems.filter(it => ![3006, 3008, 3020, 3158, 3047, 3111, 3009].includes(Number(it.id))).slice(0, 3).map(it => it.name).join(' → ');
      const otBacks = buildSmartBacksFromItem1(otAdapted.ids[0], otBootSel.bootId, coreDmg, highEnemyHeal, itemCatalog, ddragonVersion);
      const otSpells = coreOt.spells?.ids?.length >= 2
        ? resolveSpellsFlashOnF(coreOt.spells.ids, pos === 'JGL' ? 11 : 14)
        : summonerSpells;
      compBuild = {
        ...compBuild,
        label: 'Balanceada · LoLalytics',
        selectedRouteName: `⚖️ BALANCEADA LOLALYTICS 1TRICK (${coreOt.n.toLocaleString('es-MX')} PART. · ${coreOt.wr}% WR)`,
        lolalyticsStats: `${coreOt.n.toLocaleString('es-MX')} part. · ${coreOt.wr}% WR`,
        routeReason: `Build y runas más comunes 1Trick (${coreOt.n.toLocaleString('es-MX')}p · ${coreOt.wr}% WR · D+ ${(coreHe?.n || 0).toLocaleString('es-MX')}p): ${otNames}. ${otBootSel.reason}.`,
        bootReason: otBootSel.reason,
        totalGold: otTotalGold,
        starterItem: otSt.starterItem,
        starterItems: otSt.starterItems,
        bestBacks: otBacks,
        firstBackCart: otBacks[0],
        buildItems: otBuildItems,
        summonerSpells: pos === 'JGL' ? [resolveSpell(11), resolveSpell(4)] : otSpells,
        spellReason: `Hechizos más comunes en 1Trick (${coreOt.spells?.wr || coreOt.wr}% WR).`,
        runes: otRunes
      };
      compBuild.itemSetJson = enrichSummonersRiftItemSet({
        ...compItemSetJson,
        title: `[MAVA COACH] ${math.name} (${pos}) · 1Trick Lolalytics 26.23`,
        blocks: [
          { type: `1. Inicio (${otSt.starterItem.name}) + Reutilizable + Pink`, items: otSt.starterItems.map(s => ({ id: String(s.id), count: 1 })).concat([{ id: '2055', count: 1 }]) },
          ...otBacks.map((b, idx) => ({ type: `${idx + 2}. Back #${idx + 1} (${b.gold}G)`, items: (b.resolvedItems || []).map(it => ({ id: String(it.id), count: 1 })) })),
          { type: `5. Build Core 1Trick (${otTotalGold})`, items: otBuildItems.map(it => ({ id: String(it.id), count: 1 })) },
          ...compItemSetJson.blocks.slice(-2)
        ]
      }, { dmg: coreDmg, starterId: otSt.starterItem.id });
    }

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
        laneSpellReason = `Extenuación en 1v1 contra ${targetName}: corta su ráfaga de all-in y te deja voltear cualquier trade corto desde Nv.3.`;
      } else {
        laneSpell2Id = 14;
        laneSpellReason = `Ignición para dominar línea vs ${targetName}: +daño verdadero temprano y 40% Heridas Graves para forzar solo-kill en Nv.3–6.`;
      }

      const laneLegendId = laneIsShieldbow ? 9104 : 9103;
      const laneLegendTxt = laneIsShieldbow
        ? 'Leyenda: Celeridad (+18% AS · Arcoescudo 1.º)'
        : 'Leyenda: Linaje (Sustain 1v1 · Espada del Rey 1.º)';
      const laneResolve2Id = (isRangedPokeLane && !laneMeleeDuel) ? 8444 : 8473;
      const laneResolve2Name = laneResolve2Id === 8444 ? 'Segundo Aire' : 'Coraza Ósea';
      laneRunes = {
        name: `[MAVA COACH] ${math.name} Dominar Línea (${laneIsShieldbow ? 'Celeridad' : 'Linaje'})`,
        keystoneName: 'Cadencia Letal',
        shortSubLabel: `Triunfo · ${laneIsShieldbow ? 'Celeridad' : 'Linaje'} · Corte | ${laneResolve2Name}`,
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/LethalTempo/LethalTempoTemp.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`,
        primaryStyleId: 8000,
        subStyleId: 8400,
        selectedPerkIds: [8008, 9111, laneLegendId, 8017, laneResolve2Id, 8451, 5005, 5008, 5011],
        summary: `Cadencia Letal + Triunfo + ${laneLegendTxt} + Corte | ${laneResolve2Name} + Crecimiento Excesivo`
      };

      if (laneHealThreat) {
        laneExtraEarlyItems.push({ id: '3123', count: 1 });
      }
    } else {
      const targetName = enemyLanerObj?.name || 'rival de línea';
      laneRouteIdx = laneAdAssassin ? 2 : 0;
      laneReason = laneAdAssassin
        ? `Dominar Línea vs ${targetName}: Electrocutar + Sablepistola → Lumbría + Zhonya temprano para ganar cada all-in AD sin ceder kill.`
        : `Dominar Línea vs ${targetName}: Electrocutar + Sablepistola → Lumbría (máxima penetración plana y burst E-Q para snowball desde Nv.6).`;

      const akCarts = math.firstBack.carts.filter(ct => !ct.items.includes('sorcs'));
      laneRawBacks = laneMeleeDuel
        ? [akCarts[2] || akCarts[0], akCarts[0], akCarts[1]].filter(Boolean)
        : akCarts.slice(0, 3);

      if (/Renekton|Pantheon|Zed|Talon|Qiyana/i.test(enemyLanerKey) && pos !== 'TOP') {
        laneSpell2Id = 3;
        laneSpellReason = `Extenuación vs ${targetName}: neutraliza su ventana de burst para castigar con Electrocutar + R1-R2.`;
      } else {
        laneSpell2Id = 14;
        laneSpellReason = `Ignición vs ${targetName}: maximiza la ejecución temprana de Electrocutar + R2 antes del primer back enemigo.`;
      }

      const akaliResolve2Id = (laneMeleeDuel && !isRangedPokeLane) ? 8473 : 8444;
      const akaliResolve2Name = akaliResolve2Id === 8473 ? 'Coraza Ósea' : 'Segundo Aire';
      laneRunes = {
        name: `[MAVA COACH] Akali Dominar Línea (Electrocutar)`,
        keystoneName: 'Electrocutar',
        shortSubLabel: `Electrocutar · Impacto Súbito | ${akaliResolve2Name}`,
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Domination/Electrocute/Electrocute.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`,
        primaryStyleId: 8100,
        subStyleId: 8400,
        selectedPerkIds: [8112, 8143, 8140, 8106, akaliResolve2Id, 8451, 5008, 5008, 5011],
        summary: `Electrocutar (+241–577 burst E-Q) + Impacto Súbito + Cazador Definitivo | ${akaliResolve2Name} + Crecimiento Excesivo`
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
              title: '★ Vender Botas → Danza de la Muerte (100% Crit + Sustain)',
              items: ['shieldbow', 'ie', 'bork', 'bt', lanePenKey, 'dd'],
              metrics: '1.43+ AS frío · 6.45× Dmg + 30% Daño Diferido + Doble Robo de Vida',
              desc: 'Tu build de Dominar Línea (Arcoescudo + Filo + Espada del Rey + Sanguinaria) sin botas al Min 40+ sumando mitigación anti-burst de Danza de la Muerte.'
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

    let laneBuild = {
      mode: 'lane',
      label: enemyLanerObj ? `Dominar Línea vs ${enemyLanerObj.name}` : 'Dominar Línea (Early Snowball)',
      targetEnemyName: enemyLanerObj?.name || null,
      selectedRouteName: laneBaseRoute.badge,
      routeReason: laneReason,
      routeMetrics: laneBaseRoute.metrics,
      totalGold: laneBaseRoute.totalGold,
      starterItem,
      starterItems: [starterItem, resolveUniversalItem('2003', itemCatalog, ddragonVersion)],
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

    // ==================== 5. BUILD #1 (lane): AGRESIVA · CARRILEAR (HoB / ELECTRO + SALUD PLANA + IGNITE) ====================
    const aggStarter = cKey === 'akali' ? resolveUniversalItem('dring', itemCatalog, ddragonVersion) : resolveUniversalItem('dblade', itemCatalog, ddragonVersion);
    const aggStarterItems = [aggStarter, resolveUniversalItem('2003', itemCatalog, ddragonVersion)];

    if (cKey === 'yasuo' || cKey === 'yone') {
      const sbPenKey = highEnemyHeal ? 'mortal' : 'ldr';
      const sbItemKeys = ['yuntal', 'gunmetal', 'shieldbow', 'ie', 'dd', sbPenKey];
      const sbNotes = [
        '1.º Rush: +50 AD + 45% AS + 50% Crit escalable + Ráfaga 30% AS',
        'Nv.11: +45% AS + 5% Robo de vida (domina duelos desde early)',
        '2.º: 100% Crit con Yun Tal + Escudo Salvavidas',
        '3.º: Filo del Infinito (+65 AD + 40% Daño Crítico masivo en HoB)',
        '4.º: Danza de la Muerte (+60 AD + 50 Arm + Daño Diferido)',
        highEnemyHeal ? 'Último: 40% Cortacuras + Penetración' : 'Último: +40% Penetración Armadura'
      ];
      const aggItems = sbItemKeys.map((k, idx) => ({ slot: idx + 1, key: k, ...ITEMS_DB[k], note: sbNotes[idx] }));
      const aggTotalGold = `${aggItems.reduce((acc, it) => acc + (it.gold || 0), 0).toLocaleString('en-US')}G`;
      const aggBacks = resolveBackList([
        { name: '★ Espadón (Yun Tal 1.º)', gold: 1300, items: ['bfsword'], scoreLane: 495, desc: '+40 AD directo hacia Yun Tal: burst máximo en tus 3 golpes de Lluvia de Espadas.' },
        { name: '★ Honda + Espada Larga + Botas', gold: 1250, items: ['slingshot', 'longsword', 'boots'], scoreLane: 468, desc: '+20% AS + 10 AD + +25 MS para presionar kill temprana.' },
        { name: 'Honda + Espada Larga (950G)', gold: 950, items: ['slingshot', 'longsword'], scoreLane: 418, desc: 'Back temprano directo hacia Yun Tal pre-Nv.5.' }
      ]);
      const aggRunes = {
        name: `[MAVA COACH] ${math.name} Agresiva HoB + Salud Plana`,
        keystoneName: 'Lluvia de Espadas',
        shortSubLabel: 'HoB · Impacto Súbito · Tesoros | Linaje + Corte',
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Domination/HailOfBlades/HailOfBlades.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
        primaryStyleId: 8100,
        subStyleId: 8000,
        selectedPerkIds: [9923, 8143, 8140, 8135, 9103, 8017, 5005, 5008, 5011],
        summary: 'Lluvia de Espadas + Impacto Súbito + Recuerdos Macabros + Cazador de Tesoros | Linaje + Corte · Frag: +10% AS · +9 Adaptable · +65 Salud Plana'
      };
      const aggSpells = pos === 'JGL' ? [resolveSpell(11), resolveSpell(4)] : [resolveSpell(14), resolveSpell(4)];
      const aggSituational = buildYasuoYoneSituational(sbPenKey === 'mortal' ? ['mortal'] : [], 'snowball');
      const aggSuper = resolveSuperBuild({
        title: '★ Vender Botas → Arrogancia [Carry HoB 1v9]',
        items: ['yuntal', 'shieldbow', 'ie', 'dd', sbPenKey, 'hubris'],
        metrics: 'Q Cap + HoB Burst · 8.10×+ Dmg · Escudo + DD + AD infinito',
        desc: 'Yun Tal mantiene tu Q cap sin botas en Nv.18: vende botas por Arrogancia para rematar 1v9.'
      });
      laneBuild = {
        ...laneBuild,
        mode: 'lane',
        label: 'Agresiva · Carrilear',
        lolalyticsStats: 'Salud plana +65 HP · Lluvia de Espadas',
        selectedRouteName: '🔥 AGRESIVA · CARRILEAR (LLUVIA DE ESPADAS + SALUD PLANA)',
        routeReason: `Runas agresivas de burst (HoB + Impacto Súbito + Tesoros + +65 Salud Plana)${enemyLanerObj ? ` vs ${enemyLanerObj.name}` : ''}: Yun Tal → Arcoescudo → Filo del Infinito para solo-kill temprana.`,
        totalGold: aggTotalGold,
        starterItem: aggStarter,
        starterItems: aggStarterItems,
        bestBacks: aggBacks,
        firstBackCart: aggBacks[0],
        buildItems: aggItems,
        situationalPivots: aggSituational,
        superBuild: aggSuper,
        summonerSpells: aggSpells,
        spellReason: 'Ignición (D) + Destello (F): máxima letalidad Nv.2–6 para cobrar Cazador de Tesoros.',
        runes: aggRunes
      };
    } else {
      const sbItemKeys = ['gunblade', 'spellslingers', 'mejai', 'shadowflame', 'voidstaff', 'rabadon'];
      const sbNotes = [
        '1.º Spike híbrido + Omnivamp + Activa lenta (3,000G)',
        'Nv.11: +20 MPen + 8% MPen para borrar objetivos',
        'Snowball 1v9 (1,500G): hasta +145 AP + +10% MS',
        'Críticos mágicos <40% HP para rematar en E1-E2-Q',
        '+40% Pen Mágica en mid/late',
        '+30% AP Total (techo >850 AP con Mejai)'
      ];
      const aggItems = sbItemKeys.map((k, idx) => ({ slot: idx + 1, key: k, ...ITEMS_DB[k], note: sbNotes[idx] }));
      const aggTotalGold = `${aggItems.reduce((acc, it) => acc + (it.gold || 0), 0).toLocaleString('en-US')}G`;
      const aggBacks = resolveBackList([
        { name: '★ Alternador Hextech + El Sello de la Oscuridad', gold: 1450, items: ['alternator', 'darkseal'], scoreLane: 492, desc: '+60 AP + Descarga + Gloria acumulable desde min 5.' },
        { name: '★ Brisa / Libro + Botas', gold: 1200, items: ['aether', 'boots'], scoreLane: 460, desc: '+AP y movilidad para roamear y matar en línea.' },
        { name: 'El Sello de la Oscuridad + Libro + Botas (1,050G)', gold: 1050, items: ['darkseal', 'amptome', 'boots'], scoreLane: 445, desc: 'Back económico ideal hacia Sablepistola + Mejai.' }
      ]);
      const aggRunes = {
        name: `[MAVA COACH] ${math.name} Agresiva Electrocutar + Salud Plana`,
        keystoneName: 'Electrocutar',
        shortSubLabel: 'Electrocutar · Impacto Súbito · Tesoros | Conc. Profunda + Corte',
        keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Domination/Electrocute/Electrocute.png`,
        primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
        subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
        primaryStyleId: 8100,
        subStyleId: 8000,
        selectedPerkIds: [8112, 8143, 8140, 8135, 8009, 8017, 5008, 5008, 5011],
        summary: 'Electrocutar + Impacto Súbito + Recuerdos Macabros + Cazador de Tesoros | Concentración Profunda + Corte · Frag: Adaptable · Adaptable · +65 Salud Plana'
      };
      const aggSpells = pos === 'JGL' ? [resolveSpell(11), resolveSpell(4)] : [resolveSpell(14), resolveSpell(4)];
      const aggSituational = buildAkaliSituational(sbItemKeys, 'snowball');
      const aggSuper = resolveSuperBuild({
        title: '★ Vender Botas → Maldición del Liche (+>950 AP)',
        items: ['gunblade', 'mejai', 'shadowflame', 'voidstaff', 'rabadon', 'lichbane'],
        metrics: '4.45×+ Dmg (>8,000 R / >950 AP) · +MS',
        desc: 'Al vender botas por Maldición del Liche conservas +16% MS con Mejai y borras de E-Q-Pasiva.'
      });
      laneBuild = {
        ...laneBuild,
        mode: 'lane',
        label: 'Agresiva · Carrilear',
        lolalyticsStats: 'Salud plana +65 HP · Electrocutar',
        selectedRouteName: '🔥 AGRESIVA · CARRILEAR (ELECTROCUTAR + SALUD PLANA)',
        routeReason: `Runas agresivas (Electrocutar + Impacto Súbito + Tesoros + +65 Salud Plana)${enemyLanerObj ? ` vs ${enemyLanerObj.name}` : ''}: Sablepistola → Mejai → Lumbría para snowball 1v9.`,
        totalGold: aggTotalGold,
        starterItem: aggStarter,
        starterItems: aggStarterItems,
        bestBacks: aggBacks,
        firstBackCart: aggBacks[0],
        buildItems: aggItems,
        situationalPivots: aggSituational,
        superBuild: aggSuper,
        summonerSpells: aggSpells,
        spellReason: 'Ignición (D) + Destello (F): asegura kill temprana en Nv.3–6 para cargar Sello y Tesoros.',
        runes: aggRunes
      };
    }

    // ==================== 6. BUILD #3 (snowball): SEGURA · ESCALAR LATE (VIDA ESCALABLE + VALOR + LATE ITEMS) ====================
    const safeCoreDmg = cKey === 'akali' ? 'AP' : 'AD';
    const safeSpec = buildSafeLateModeSpec({
      champMeta: { id: math.id, ddKey: capKey, name: math.name, tags: cKey === 'akali' ? ['Assassin'] : ['Fighter', 'Assassin'] },
      otData: coreOt || { items6: compBuild.buildItems.map(i => Number(i.id)) },
      compIds: compBuild.buildItems.map(i => Number(i.id)),
      effectiveDmg: safeCoreDmg,
      pos,
      runeById,
      enemyAdCount,
      enemyApCount,
      highEnemyCC,
      highEnemyHeal,
      enemyApRatio,
      enemyAdRatio,
      hasSuppression,
      enemyLanerObj
    });
    const safeBuildItems = safeSpec.items6.map((id, idx) => ({
      slot: idx + 1,
      key: String(id),
      ...resolveUniversalItem(String(id), itemCatalog, ddragonVersion),
      note: idx === 1 ? safeSpec.bootReason : 'Supervivencia + escalado de late game'
    }));
    const safeTotalGold = `${safeBuildItems.reduce((s, it) => s + (it.gold || 0), 0).toLocaleString('en-US')}G`;
    const safeNames = safeBuildItems.filter(it => ![3006, 3008, 3020, 3158, 3047, 3111, 3009].includes(Number(it.id))).slice(0, 3).map(it => it.name).join(' → ');
    const safeSt = resolveLolalyticsStarter(safeSpec.starterIds, pos, safeCoreDmg, 'dshield', itemCatalog, ddragonVersion);
    const safeBacks = buildSmartBacksFromItem1(safeSpec.items6[0], safeSpec.bootId, safeCoreDmg, laneHealThreat, itemCatalog, ddragonVersion);
    const safeSpells = resolveSpellsFlashOnF(safeSpec.spellIds, pos === 'JGL' ? 11 : 14);
    const safeSuper = resolveSuperBuild({
      title: cKey === 'akali' ? '★ Vender Botas → Sombrero Mortífero de Rabadon / Zhonya' : '★ Vender Botas → Jak\'Sho / Sanguinaria [Full Late]',
      items: safeBuildItems.slice(0, 5).map(i => i.key).concat(cKey === 'akali' ? ['3089'] : ['3072']).slice(0, 6),
      metrics: 'Supervivencia máxima + Daño completo Min 40+',
      desc: 'Conserva tu núcleo defensivo-scaling y sustituye botas al Min 40+ para cerrar teamfights sin caer en un solo combo.'
    });
    const safeItemSetJson = enrichSummonersRiftItemSet({
      ...compItemSetJson,
      title: `[MAVA COACH] ${math.name} (${pos}) · Segura Late 26.23`,
      blocks: [
        { type: `1. Inicio Seguro (${safeSt.starterItem.name}) + Reutilizable + Pink`, items: safeSt.starterItems.map(s => ({ id: String(s.id), count: 1 })).concat([{ id: '2055', count: 1 }]) },
        ...safeBacks.map((b, idx) => ({ type: `${idx + 2}. Back #${idx + 1} (${b.gold}G)`, items: (b.resolvedItems || []).map(it => ({ id: String(it.id), count: 1 })) })),
        { type: `5. Build Segura Late (${safeTotalGold})`, items: safeBuildItems.map(it => ({ id: String(it.id), count: 1 })) },
        ...compItemSetJson.blocks.slice(-2)
      ]
    }, { dmg: safeCoreDmg, starterId: safeSt.starterItem.id });
    const snowballBuild = {
      mode: 'snowball',
      label: 'Segura · Escalar Late',
      lolalyticsStats: 'Vida escalable · Late Game',
      selectedRouteName: `🛡️ SEGURA · ESCALAR LATE (${safeSpec.runes.keystoneName} + VIDA ESCALABLE)`,
      routeReason: safeSpec.routeReasonFn(safeNames),
      bootReason: safeSpec.bootReason,
      routeMetrics: { dmg: 'Escalado Late', ehp40: 'Máx Supervivencia', score: `${scorePct}% Match` },
      totalGold: safeTotalGold,
      starterItem: safeSt.starterItem,
      starterItems: safeSt.starterItems,
      bestBacks: safeBacks,
      firstBackCart: safeBacks[0],
      buildItems: safeBuildItems,
      situationalPivots: compBuild.situationalPivots,
      superBuild: safeSuper,
      summonerSpells: safeSpells,
      spellReason: safeSpec.spellReason,
      runes: safeSpec.runes,
      itemSetJson: safeItemSetJson
    };

    return {
      key: cKey,
      id: math.id,
      name: math.name,
      ddKey: capKey,
      portrait: math.portrait,
      splash: math.splash,
      accent: math.accent,
      singleCarryMode: false,
      skillMax: coreOt?.skillPriority && /^[QEW]{3}$/i.test(coreOt.skillPriority) ? coreOt.skillPriority.toUpperCase().split('').join(' > ') : 'Q > E > W',
      lolalyticsMeta: coreOt ? {
        source: 'Lolalytics Most Common',
        lane: coreOt.lane,
        oneTrickGames: coreOt.n || 0,
        oneTrickWr: coreOt.wr || 50,
        highEloGames: coreHe?.n || coreOt.n || 0,
        highEloWr: coreHe?.wr || coreOt.wr || 50
      } : null,
      available: !isBanned && !isTaken,
      unavailableReason: isBanned ? 'BANEADO EN DRAFT' : isTaken ? 'YA PICKEADO' : null,
      isMyCurrentPick: myCurrentPick.poolKey === cKey,
      myPickStatus: myCurrentPick.poolKey === cKey ? myCurrentPick.status : null,
      score: finalScore,
      scorePct,
      tierLabel: finalScore >= 8.5 ? 'S+ PICK IDEAL' : finalScore >= 7.5 ? 'S MUY FUERTE' : finalScore >= 6.5 ? 'A JUGABLE' : finalScore > 0 ? 'B RIESGO ALTO' : 'BLOQUEADO',
      factors: factors.map(f => ({ ...f, deltaPct: Math.round(f.delta * 10) })),
      summonerSpells: compBuild.summonerSpells,
      spellReason: compBuild.spellReason,
      selectedRouteName: compBuild.selectedRouteName,
      routeReason: compBuild.routeReason,
      routeMetrics: compBuild.routeMetrics,
      totalGold: compBuild.totalGold,
      starterItem: compBuild.starterItem,
      starterItems: compBuild.starterItems,
      bestBacks: compBuild.bestBacks,
      firstBackCart: compBuild.firstBackCart,
      buildItems: compBuild.buildItems,
      situationalPivots,
      superBuild: compBuild.superBuild,
      runes: compBuild.runes,
      itemSetJson: compBuild.itemSetJson,
      compBuild,
      laneBuild,
      snowballBuild,
      offmetaBuild
    };
  });

  // Evaluate user's Champion Pool Mains (Yasuo/Yone/Akali classic 3-builds + any custom Mains) + Outside-Pool Meta Carries
  const normSearchSlug = s => String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toLowerCase();

  const rawPoolMains = Array.isArray(championPool?.mains) && championPool.mains.length
    ? championPool.mains
    : [
        { ddKey: 'Yasuo', roles: ['MID', 'TOP'], tier: 'MAIN' },
        { ddKey: 'Yone', roles: ['MID', 'TOP'], tier: 'MAIN' },
        { ddKey: 'Akali', roles: ['MID', 'TOP'], tier: 'MAIN' }
      ];
  const poolMainBySlug = new Map();
  for (const m of rawPoolMains) {
    const sk = normSearchSlug(typeof m === 'string' ? m : (m?.ddKey || m?.name || ''));
    if (!sk) continue;
    poolMainBySlug.set(sk, {
      ddKey: String(typeof m === 'string' ? m : (m.ddKey || m.name)).replace(/[^A-Za-z0-9]/g, ''),
      roles: Array.isArray(m?.roles) && m.roles.length ? m.roles.map(r => String(r).toUpperCase()) : ['MID', 'TOP', 'JGL', 'ADC', 'SUP'],
      tier: String(m?.tier || 'MAIN').toUpperCase() === 'POCKET' ? 'POCKET' : 'MAIN'
    });
  }

  const teamNeeds = computeTeamNeeds({ activeAllies, allChampions, allyAd, allyAp, allyKnockups: knockupAlliesNames, highEnemyHeal, pos });
  const enemyJunglerObj = activeEnemies.find(e => normalizeRoleCode(e.role) === 'JGL') || null;
  const prefSlug = normSearchSlug(preferredChampKey);
  const extraMetas = [];
  const seenExtraSlugs = new Set(['yasuo', 'yone', 'akali']);

  const pushExtraMeta = (meta, metaKind = 'extra') => {
    if (!meta) return;
    const slug = normSearchSlug(meta.ddKey || meta.name);
    if (!slug || seenExtraSlugs.has(slug)) return;
    seenExtraSlugs.add(slug);
    extraMetas.push({ meta, metaKind });
  };

  if (matchedDdPick && !corePoolMatch) {
    pushExtraMeta(matchedDdPick, poolMainBySlug.has(normSearchSlug(matchedDdPick.ddKey)) ? 'main' : 'pick');
  } else if (hasPickChamp && !corePoolMatch) {
    pushExtraMeta({
      id: myCurrentPick.championId,
      ddKey: resolvedPickDdKey || resolvedPickName.replace(/[^A-Za-z]/g, ''),
      name: resolvedPickName || resolvedPickDdKey,
      icon: resolvedPickIcon,
      tags: []
    }, poolMainBySlug.has(normSearchSlug(resolvedPickDdKey)) ? 'main' : 'pick');
  }

  if (prefSlug && !seenExtraSlugs.has(prefSlug)) {
    const prefMeta = (allChampions || []).find(c =>
      normSearchSlug(c.ddKey) === prefSlug ||
      normSearchSlug(c.name) === prefSlug
    ) || null;
    pushExtraMeta(prefMeta, poolMainBySlug.has(prefSlug) ? 'main' : 'pref');
  }

  // Add all configured user Mains that aren't in yasuo/yone/akali core
  for (const [mSlug, mCfg] of poolMainBySlug.entries()) {
    if (seenExtraSlugs.has(mSlug)) continue;
    const ddMatch = (allChampions || []).find(c =>
      normSearchSlug(c.ddKey) === mSlug || normSearchSlug(c.name) === mSlug
    );
    if (ddMatch) pushExtraMeta(ddMatch, 'main');
  }

  // Add up to 6 Carry Recommendations OUTSIDE user's Main Pool tailored to role & team needs
  if (championPool?.suggestOutsidePool !== false) {
    const rolePool = ROLE_CARRY_POOL[pos] || ROLE_CARRY_POOL.MID;
    let addedMeta = 0;
    for (const cKey of rolePool) {
      if (addedMeta >= 6) break;
      const slug = normSearchSlug(cKey);
      if (seenExtraSlugs.has(slug) || poolMainBySlug.has(slug)) continue;
      if (bannedKeys.has(cKey.toLowerCase()) || pickedKeys.has(cKey.toLowerCase())) continue;
      const ddMatch = (allChampions || []).find(c =>
        normSearchSlug(c.ddKey) === slug || normSearchSlug(c.name) === slug
      );
      if (ddMatch) {
        pushExtraMeta(ddMatch, 'metaCarry');
        addedMeta++;
      }
    }
  }

  for (const entry of extraMetas) {
    const extraChampMeta = entry.meta;
    const extraNormKey = normKey(extraChampMeta).toLowerCase();
    const extraIsMyPick = Boolean(hasPickChamp && (
      extraNormKey === resolvedPickDdKey.toLowerCase() ||
      (myCurrentPick.championId > 0 && Number(extraChampMeta.id) === myCurrentPick.championId)
    ));
    const universalRec = evaluateUniversalChampion({
      champMeta: extraChampMeta,
      position: pos,
      effectiveBlind,
      enemyLanerObj,
      activeAllies,
      activeEnemies,
      isBanned: bannedKeys.has(extraNormKey),
      isTaken: !extraIsMyPick && pickedKeys.has(extraNormKey),
      isMyCurrentPick: extraIsMyPick,
      myPickStatus,
      allyAd,
      allyAp,
      enemyAdCount,
      enemyApCount,
      enemyAdRatio,
      enemyApRatio,
      compBurstThreats,
      highEnemyCC,
      highEnemyHeal,
      highEnemyTank,
      hasSuppression,
      enemyCc,
      enemyTank,
      itemCatalog,
      runeById,
      ddragonVersion,
      roleRates,
      summonerBundle
    });
    const slug = normSearchSlug(universalRec.ddKey || universalRec.key);
    const poolInfo = poolMainBySlug.get(slug);
    universalRec.isUserMain = Boolean(poolInfo);
    universalRec.userPoolTier = poolInfo?.tier || null;
    universalRec.userPoolRoles = poolInfo?.roles || [];
    universalRec.isMetaCarrySuggestion = !poolInfo && entry.metaKind === 'metaCarry';
    // Boost picks matching critical team needs (AP / AD / Frontline)
    if (poolInfo && !poolInfo.roles.includes(pos) && !extraIsMyPick) {
      universalRec.score = Math.max(4.5, Number((universalRec.score - 0.6).toFixed(1)));
      universalRec.scorePct = Math.round(universalRec.score * 10);
    }
    recommendations.push(universalRec);
  }

  // Enrich ALL recommendations (including Yasuo/Yone/Akali) with Pool badge, Matchup Verdict & How To Play tips
  for (const r of recommendations) {
    const slug = normSearchSlug(r.ddKey || r.key);
    const poolInfo = poolMainBySlug.get(slug);
    if (poolInfo) {
      r.isUserMain = true;
      r.userPoolTier = poolInfo.tier;
      r.userPoolRoles = poolInfo.roles;
      r.isMetaCarrySuggestion = false;
    } else {
      r.isUserMain = false;
      r.userPoolTier = null;
      r.userPoolRoles = [];
      if (typeof r.isMetaCarrySuggestion !== 'boolean') r.isMetaCarrySuggestion = !r.isMyCurrentPick;
    }

    const rDmg = r.key === 'akali' ? 'AP' : (r.key === 'yasuo' || r.key === 'yone') ? 'AD' : (inferChampDamageType(r, allChampions) || 'AD');
    const laneMod = (r.isUniversalFlex ? 0 : (LANE_MATCHUPS[r.key]?.[enemyLanerKey] || 0));
    const personal = (summonerBundle?.champDiagnostics || []).find(d => Number(d.id) === Number(r.id));
    r.matchupVerdict = buildMatchupVerdict({
      champName: r.name,
      champScore: r.score,
      laneMod,
      enemyLanerObj,
      pos,
      personal,
      isBlindPick: effectiveBlind
    });
    r.howToPlayTips = buildHowToPlayTips({
      champName: r.name,
      champDmg: rDmg,
      enemyLanerObj,
      enemyLanerKey,
      activeEnemies,
      highEnemyHeal,
      highEnemyCC,
      compBurstThreats,
      enemyJunglerObj,
      pos
    });
    const topNeedsAdded = [];
    if (rDmg === 'AP' && allyAd >= 2 && allyAp <= 0.5) topNeedsAdded.push('aporta daño mágico');
    if (rDmg === 'AD' && allyAp >= 2 && allyAd <= 0.5) topNeedsAdded.push('aporta daño físico');
    const ddRec = (allChampions || []).find(c => Number(c.id) === Number(r.id));
    if (ddRec?.tags?.includes('Tank') && teamNeeds.some(n => n.key === 'frontline')) topNeedsAdded.push('aporta frontline');
    if (getEnemyArch(r)?.cc >= 1.8 && teamNeeds.some(n => n.key === 'cc')) topNeedsAdded.push('aporta CC');
    if (r.isUserMain) topNeedsAdded.unshift(poolInfo?.tier === 'POCKET' ? 'Pocket Pool' : 'Tu Main');
    else if (r.isMetaCarrySuggestion) topNeedsAdded.unshift('Carry Meta');
    r.teamFitSummary = `${enemyLanerObj ? `vs ${enemyLanerObj.name}` : `Blind ${pos}`} · ${topNeedsAdded.join(' · ') || 'Carry 1v9'}`;
  }

  // Sort by: Current Pick first -> Preferred search -> Available -> User Mains boost (+0.35) -> Score
  recommendations.sort((a, b) => {
    if (a.isMyCurrentPick !== b.isMyCurrentPick) return a.isMyCurrentPick ? -1 : 1;
    if (prefSlug && (normSearchSlug(a.ddKey) === prefSlug) !== (normSearchSlug(b.ddKey) === prefSlug)) {
      return normSearchSlug(a.ddKey) === prefSlug ? -1 : 1;
    }
    if (a.available !== b.available) return a.available ? -1 : 1;
    const scoreA = a.score + (a.isUserMain ? 0.35 : 0);
    const scoreB = b.score + (b.isUserMain ? 0.35 : 0);
    return scoreB - scoreA;
  });

  const bestMainPicks = recommendations.filter(r => r.isUserMain).slice(0, 6);
  const bestMetaCarryPicks = recommendations.filter(r => !r.isUserMain && r.available).slice(0, 6);

  // Live In-Game Real-Time Next-Buy Advisor (when port 2999 is active!)
  let liveInGameAdvice = null;
  if (inGame) {
    const gold = inGame.currentGold || 0;
    const ownedIds = new Set((inGame.myItems || []).map(i => String(i.id)));
    const igSlug = normSearchSlug(inGame.championDdKey || inGame.championName);
    const activeChampRec = recommendations.find(r =>
      r.key === igSlug ||
      normSearchSlug(r.ddKey) === igSlug ||
      r.name.toLowerCase() === String(inGame.championName || '').toLowerCase()
    ) || recommendations[0];

    // Check if any enemy already bought healing or heavy armor/MR in real-time
    const nextCoreItem = activeChampRec.buildItems.find(it => !ownedIds.has(String(it.id)));
    let pocketAction = '';
    if (inGame.level <= 6 && gold >= 1000 && gold < 1600 && activeChampRec.firstBackCart?.name) {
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
    : (recommendations.find(r => r.key === prefSlug || normSearchSlug(r.ddKey) === prefSlug) || recommendations[0]);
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
      highEnemyTank,
      teamNeeds,
      championPool: {
        mains: rawPoolMains,
        suggestOutsidePool: championPool?.suggestOutsidePool !== false
      }
    },
    bestPick: recommendations[0],
    recommendations,
    bestMainPicks,
    bestMetaCarryPicks,
    banRecommendations,
    liveInGameAdvice
  };
}
