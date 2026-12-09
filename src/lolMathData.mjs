// Verified Mathematical Build Dataset (LoLMath Patch 26.23 + Riot Data Dragon 16.23.1 HD Assets)
// Core Pool: Yasuo, Yone, Akali + Tactical Playbooks & 5v5 Archetype Matrix

const DD = 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item';
const RUNE_DD = 'https://ddragon.leagueoflegends.com/cdn/img/perk-images/Styles';

export const ITEMS_DB = {
  dbow: { id: '1086', name: 'Arco de Doran', en: "Doran's Bow", gold: 400, icon: `${DD}/1086.png`, stats: '+7 AD · +15% Velocidad de Ataque · +1.5% Omnisucción' },
  dring: { id: '1056', name: 'Sortija de Doran', en: "Doran's Ring", gold: 400, icon: `${DD}/1056.png`, stats: '+18 AP · +90 HP · Drenaje (cura sin maná) · +5 daño a súbditos' },
  dblade: { id: '1055', name: 'Espada de Doran', en: "Doran's Blade", gold: 450, icon: `${DD}/1055.png`, stats: '+10 AD · +80 HP · +3% Robo de vida' },
  dshield: { id: '1054', name: 'Escudo de Doran', en: "Doran's Shield", gold: 450, icon: `${DD}/1054.png`, stats: '+110 HP · Regeneración anti-poke post-daño' },
  boots: { id: '1001', name: 'Botas', en: 'Boots', gold: 300, icon: `${DD}/1001.png`, stats: '+25 Velocidad de Movimiento' },
  dagger: { id: '1042', name: 'Daga', en: 'Dagger', gold: 250, icon: `${DD}/1042.png`, stats: '+10% Velocidad de Ataque' },
  longsword: { id: '1036', name: 'Espada Larga', en: 'Long Sword', gold: 350, icon: `${DD}/1036.png`, stats: '+10 AD' },
  cloak: { id: '1018', name: 'Capa de Agilidad', en: 'Cloak of Agility', gold: 600, icon: `${DD}/1018.png`, stats: '+15% Probabilidad de Crítico (30% en Yasuo/Yone)' },
  pickaxe: { id: '1037', name: 'Picacha', en: 'Pickaxe', gold: 875, icon: `${DD}/1037.png`, stats: '+25 AD' },
  bfsword: { id: '1038', name: 'Espadón', en: 'B.F. Sword', gold: 1300, icon: `${DD}/1038.png`, stats: '+40 AD' },
  slingshot: { id: '3144', name: 'Honda del Explorador', en: "Scout's Slingshot", gold: 600, icon: `${DD}/3144.png`, stats: '+20% Velocidad de Ataque · Daño extra de ráfaga' },
  recurve: { id: '1043', name: 'Arco Recurvado', en: 'Recurve Bow', gold: 700, icon: `${DD}/1043.png`, stats: '+15% AS · +15 daño físico al impacto' },
  vamp: { id: '1053', name: 'Cetro Vampírico', en: 'Vampiric Scepter', gold: 900, icon: `${DD}/1053.png`, stats: '+15 AD · +7% Robo de vida' },
  noonquiver: { id: '6670', name: 'Carcaj de Mediodía', en: 'Noonquiver', gold: 1300, icon: `${DD}/6670.png`, stats: '+25 AD · +20% Crítico' },
  exec: { id: '3123', name: 'El Llamado del Verdugo', en: "Executioner's Calling", gold: 800, icon: `${DD}/3123.png`, stats: '+15 AD · 40% Heridas Graves' },
  qss: { id: '3140', name: 'Fajín de Mercurio', en: 'Quicksilver Sash', gold: 1300, icon: `${DD}/3140.png`, stats: '+30 MR · Activa: Limpia CC' },

  // Boots T2 & T3 (Patch 26.23)
  berserkers: { id: '3006', name: 'Grebas del Berserker', en: "Berserker's Greaves", gold: 1100, icon: `${DD}/3006.png`, stats: '+25% AS · +45 MS (Tier 2)' },
  gunmetal: { id: '3172', name: 'Grebas de Armacero (T3)', en: 'Gunmetal Greaves', gold: 1100, icon: `${DD}/3172.png`, stats: '+45% AS · +5% Lifesteal · +45 MS (Tier 3 Nv.11)' },
  immortalPath: { id: '3168', name: 'Camino Inmortal (T3)', en: 'Immortal Path', gold: 1100, icon: `${DD}/3168.png`, stats: 'Botas T3 Defensivas (0% AS — rompe cap Q)' },
  armoredAdv: { id: '3174', name: 'Blindadas de Avance (T3)', en: 'Armored Advance', gold: 1200, icon: `${DD}/3174.png`, stats: 'Armadura + Reducción AA + Escudo físico T3' },
  steelcaps: { id: '3047', name: 'Punteras de Acero Revestidas', en: 'Plated Steelcaps', gold: 1200, icon: `${DD}/3047.png`, stats: '+25 Armadura · Reduce daño de ataques básicos (Tier 2)' },
  chainlaced: { id: '3173', name: 'Trituradoras Aceradas (T3)', en: 'Chainlaced Crushers', gold: 1250, icon: `${DD}/3173.png`, stats: 'MR + Tenacidad + Escudo mágico T3' },
  mercs: { id: '3111', name: 'Botas de Mercurio', en: "Mercury's Treads", gold: 1250, icon: `${DD}/3111.png`, stats: '+20 MR · +30% Tenacidad (Tier 2)' },
  sorcs: { id: '3020', name: 'Botas del Hechicero', en: "Sorcerer's Shoes", gold: 1100, icon: `${DD}/3020.png`, stats: '+12 Penetración Mágica · +45 MS (Tier 2)' },
  spellslingers: { id: '3175', name: 'Zapatos de Lanzahechizos (T3)', en: "Spellslinger's Shoes", gold: 1100, icon: `${DD}/3175.png`, stats: '+20 MPen plana · +8% MPen · +45 MS (Tier 3 Nv.11)' },

  // AD / Skirmisher Legendaries
  bork: { id: '3153', name: 'Espada del Rey Arruinado', en: 'Blade of The Ruined King', gold: 3200, icon: `${DD}/3153.png`, stats: '+40 AD · +25% AS · +10% Lifesteal · %HP actual on-hit' },
  shieldbow: { id: '6673', name: 'Arcoescudo Inmortal', en: 'Immortal Shieldbow', gold: 3000, icon: `${DD}/6673.png`, stats: '+55 AD · +25% Crit (50% Yasuo/Yone) · Escudo Salvavidas' },
  ie: { id: '3031', name: 'Filo del Infinito', en: 'Infinity Edge', gold: 3500, icon: `${DD}/3031.png`, stats: '+65 AD · +25% Crit (50% Yasuo/Yone) · +40% Daño Crítico' },
  dd: { id: '6333', name: 'Danza de la Muerte', en: "Death's Dance", gold: 3300, icon: `${DD}/6333.png`, stats: '+60 AD · +50 Armadura · 30% Daño físico/mágico diferido' },
  ldr: { id: '3036', name: 'Recuerdos de Lord Dominik', en: "Lord Dominik's Regards", gold: 3300, icon: `${DD}/3036.png`, stats: '+35 AD · +25% Crit · +40% Penetración de Armadura' },
  mortal: { id: '3033', name: 'Recordatorio Mortal', en: 'Mortal Reminder', gold: 3000, icon: `${DD}/3033.png`, stats: '+35 AD · +25% Crit · +35% Pen Armadura · 40% Cortacuras' },
  jaksho: { id: '6665', name: "Jak'Sho, el Proteico", en: "Jak'Sho, The Protean", gold: 3200, icon: `${DD}/6665.png`, stats: '+350 HP · +45 Armadura · +45 MR · +30% Resistencias bonus en combate' },
  bt: { id: '3072', name: 'La Sanguinaria', en: 'Bloodthirster', gold: 3400, icon: `${DD}/3072.png`, stats: '+80 AD · +15% Robo de vida · Escudo por sobrecuración' },
  hubris: { id: '6697', name: 'Arrogancia', en: 'Hubris', gold: 2800, icon: `${DD}/6697.png`, stats: '+60 AD · +18 Letalidad · AD escalable tras derribos' },
  pd: { id: '3046', name: 'Bailarín Espectral', en: 'Phantom Dancer', gold: 2650, icon: `${DD}/3046.png`, stats: '+60% AS · +25% Crit · +10% Velocidad de Movimiento (Fantasmal)' },
  kraken: { id: '6672', name: 'Matakrakens', en: 'Kraken Slayer', gold: 3000, icon: `${DD}/6672.png`, stats: '+45 AD · +40% AS · +4% MS · Daño cada 3er impacto' },
  yuntal: { id: '3032', name: 'Flechas Salvajes de Yun Tal', en: 'Yun Tal Wildarrows', gold: 3000, icon: `${DD}/3032.png`, stats: '+50 AD · +45% AS · +25% Crit escalable (50% Yasuo/Yone) · +30% AS Ráfaga' },
  collector: { id: '6676', name: 'El Coleccionista', en: 'The Collector', gold: 3000, icon: `${DD}/6676.png`, stats: '+50 AD · +10 Letalidad · +25% Crit · Ejecución <5% HP · +25G por kill' },
  mejai: { id: '3041', name: 'Robaalmas de Mejai', en: "Mejai's Soulstealer", gold: 1500, icon: `${DD}/3041.png`, stats: '+20 AP · +100 HP · Hasta +125 AP y +10% MS por cargas de Gloria' },
  wits: { id: '3091', name: 'Al Filo de la Cordura', en: "Wit's End", gold: 2800, icon: `${DD}/3091.png`, stats: '+50% AS · +45 MR · +20% Tenacidad · On-hit mágico' },
  ga: { id: '3026', name: 'Ángel Guardián', en: 'Guardian Angel', gold: 3200, icon: `${DD}/3026.png`, stats: '+55 AD · +45 Armadura · Renacimiento en estasis' },
  kaenic: { id: '2504', name: 'Rukerno Kaénico', en: 'Kaenic Rookern', gold: 2900, icon: `${DD}/2504.png`, stats: '+400 HP · +80 MR · Escudo anti-magia del 18% HP máx' },
  mercurial: { id: '3139', name: 'Cimitarra Mercurial', en: 'Mercurial Scimitar', gold: 3200, icon: `${DD}/3139.png`, stats: '+40 AD · +40 MR · +10% Lifesteal · Activa QSS + MS' },

  // AP / Akali Components & Legendaries
  darkseal: { id: '1082', name: 'El Sello de la Oscuridad', en: 'Dark Seal', gold: 350, icon: `${DD}/1082.png`, stats: '+15 AP · +50 HP · Hasta +40 AP por cargas de gloria' },
  amptome: { id: '1052', name: 'Libro Amplificador', en: 'Amplifying Tome', gold: 400, icon: `${DD}/1052.png`, stats: '+20 AP' },
  blasting: { id: '1026', name: 'Varita Explosiva', en: 'Blasting Wand', gold: 850, icon: `${DD}/1026.png`, stats: '+45 AP' },
  alternator: { id: '3145', name: 'Alternador Hextech', en: 'Hextech Alternator', gold: 1100, icon: `${DD}/3145.png`, stats: '+45 AP · Impacto relámpago cada 40s' },
  aether: { id: '3113', name: 'Brisa de Éter', en: 'Aether Wisp', gold: 900, icon: `${DD}/3113.png`, stats: '+30 AP · +4% Velocidad de Movimiento' },
  oblivion: { id: '3916', name: 'Orbe del Olvido', en: 'Oblivion Orb', gold: 800, icon: `${DD}/3916.png`, stats: '+25 AP · 40% Heridas Graves' },
  morello: { id: '3165', name: 'Morellonomicón', en: 'Morellonomicon', gold: 2850, icon: `${DD}/3165.png`, stats: '+75 AP · +350 HP · +15 AH · 40% Heridas Graves' },
  guise: { id: '3147', name: 'Antifaz Embrujado', en: 'Haunting Guise', gold: 1300, icon: `${DD}/3147.png`, stats: '+30 AP · +200 HP · +6% daño amplificado en combate' },
  armguard: { id: '2421', name: 'Guardabrazo Fragmentado', en: 'Shattered Armguard', gold: 1600, icon: `${DD}/2421.png`, stats: '+40 AP · +25 Armadura · 1 uso de Estasis' },
  gunblade: { id: '3146', name: 'Sablepistola Hextech', en: 'Hextech Gunblade', gold: 3000, icon: `${DD}/3146.png`, stats: 'AD+AP Híbrido · +10% Omnivamp · Activa Relámpago + Slow (#1 Spike Akali)' },
  shadowflame: { id: '4645', name: 'Lumbría', en: 'Shadowflame', gold: 3200, icon: `${DD}/4645.png`, stats: '+110 AP · +15 MPen plana · Críticos mágicos bajo 40% HP' },
  voidstaff: { id: '3135', name: 'Báculo del Vacío', en: 'Void Staff', gold: 3000, icon: `${DD}/3135.png`, stats: '+95 AP · +40% Penetración Mágica porcentual (Obligatorio Slot 4)' },
  zhonya: { id: '3157', name: 'Reloj de Arena de Zhonya', en: "Zhonya's Hourglass", gold: 3250, icon: `${DD}/3157.png`, stats: '+105 AP · +50 Armadura · Activa: 2.5s Estasis (cubre ventana R1→R2)' },
  rabadon: { id: '3089', name: 'Sombrero Mortífero de Rabadon', en: "Rabadon's Deathcap", gold: 3500, icon: `${DD}/3089.png`, stats: '+130 AP · +30% AP Total' },
  liandry: { id: '6653', name: 'El Tormento de Liandry', en: "Liandry's Torment", gold: 3000, icon: `${DD}/6653.png`, stats: '+70 AP · +300 HP · Quemadura %HP + +6% daño en peleas largas' },
  lichbane: { id: '3100', name: 'Maldición del Liche', en: 'Lich Bane', gold: 2900, icon: `${DD}/3100.png`, stats: '+100 AP · +10 AH · +6% MS · Hoja Encantada (Reemplazo de botas Min 40+)' },
  stormsurge: { id: '4646', name: 'Descarga Tormentosa', en: 'Stormsurge', gold: 2800, icon: `${DD}/4646.png`, stats: '+90 AP · +15 MPen · +6% MS · Descarga explosiva' },
  banshee: { id: '3102', name: 'Velo de la Banshee', en: "Banshee's Veil", gold: 3000, icon: `${DD}/3102.png`, stats: '+105 AP · +40 MR · Escudo de hechizos anti-CC de iniciación' }
};

export const CHAMPIONS_MATH = {
  yasuo: {
    key: 'yasuo',
    id: 157,
    name: 'Yasuo',
    title: 'Skirmisher de Fluidez ≥ 1.40 AS & Presión Lateral',
    patch: '26.23',
    splash: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Yasuo_0.jpg',
    portrait: 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/Yasuo.png',
    accent: '#38bdf8',
    laws: [
      { label: 'Umbral Q Cap (1.33s)', value: '≥ 1.40 AS en frío', detail: 'Obligatorio para Airblade (E-Q+R) y Beyblade sin depender de cargar Cadencia Letal.' },
      { label: 'Rush Línea Nv.9 (2,700G)', value: '189% Score (#1)', detail: 'Berserker + Arco Recurvado + Cetro alcanza 1.44 AS en frío; duplica eficiencia vs ítem directo.' },
      { label: 'Defensa Real Anti-CC', value: '55.1% DR (DD+Jak)', detail: 'Con Cortacuras 40% o bajo stun, Death\'s Dance + Jak\'Sho aplasta a La Sanguinaria.' }
    ],
    runes: {
      keystone: { name: 'Cadencia Letal', icon: `${RUNE_DD}/Precision/LethalTempo/LethalTempoTemp.png` },
      primary: ['Triunfo (curación en derribos + 20G)', 'Leyenda: Linaje (Robo de vida · con Espada del Rey+Botas ya sobra AS) — usa Celeridad SOLO si vas Arcoescudo de 1.º', 'Corte (+8% daño por encima del 60% HP)'],
      secondaryTree: { name: 'Valor', icon: `${RUNE_DD}/7204_Resolve.png` },
      secondary: ['Coraza Ósea (mitiga 90–180 de burst en trades clave)', 'Crecimiento Excesivo (+3.5% HP máx a 120 súbditos)'],
      shards: '+10% Velocidad de Ataque · +9 Fuerza Adaptable · +65 Vida Plana',
      skillOrder: 'Q > E > W (Nv.1 Q, Nv.2 E, Nv.3 W · Max Q Nv.9 → Max E Nv.13)'
    },
    routes: [
      {
        id: 'balanced',
        badge: '★ RUTA 1 · MAESTRA EQUILIBRADA (85% PARTIDAS)',
        name: 'BORK + Gunmetal + Shieldbow + IE + DD + LDR',
        when: 'Composición enemiga mixta estándar. Equilibrio perfecto entre 1.44–1.59 AS temprano, escudo anti-burst, daño diferido y 40% penetración.',
        totalGold: '17,400G',
        metrics: { asCold: '1.59 AS (Nv.11)', dmg: '6.71× (5,661 R)', ehp40: '9,192 EHP', passiveEhp: '7,575 EHP', score: '888% (40% GW)' },
        items: ['bork', 'gunmetal', 'shieldbow', 'ie', 'dd', 'ldr'],
        notes: ['Nv.9: 1.44 AS en frío', 'Nv.11: Mejora T3 +45% AS', 'Nv.13: Escudo Lifeline + 50% Crit', 'Nv.15: 100% Crit (4.30× Dmg)', 'Nv.16: 108 Arm + 30% diferido', 'Nv.18: +40% Pen (supera a BT)']
      },
      {
        id: 'bruiser',
        badge: '★ RUTA 2 · BRUISER DEFENSA REAL ANTI-CC',
        name: 'BORK + Gunmetal + IE + LDR + DD + Jak\'Sho',
        when: 'Contra mucho CC duro (Leona, Vi, Annie, Lissandra), asesinos y Cortacuras 40%. Máximo aguante pasivo estando stuneado sin perder 100% Crit + Pen.',
        totalGold: '17,600G',
        metrics: { asCold: '1.59 AS (Nv.11)', dmg: '5.65× c/ Pen', ehp40: '10,518 EHP', passiveEhp: '8,751 EHP', score: '846% (40% GW)' },
        items: ['bork', 'gunmetal', 'ie', 'ldr', 'dd', 'jaksho'],
        notes: ['Nv.9: Duelista + %HP', 'Nv.11: 1.59 AS en frío', 'Nv.13: Salto AD + Crit', 'Nv.15: 100% Crit + Pen (4.95×)', 'Nv.16: Anti-burst diferido', 'Nv.18: 149 Arm / 97 MR (55.1% DR)']
      },
      {
        id: 'tank',
        badge: 'RUTA 3 · TANQUEO FRONTLINE EXTREMO',
        name: 'BORK + Gunmetal + Shieldbow + IE + DD + Jak\'Sho',
        when: 'Tu equipo no tiene frontline y enfrente NO acumulan armadura pesada. Récord de supervivencia (6.0s de foco directo).',
        totalGold: '17,300G',
        metrics: { asCold: '1.59 AS (Nv.11)', dmg: '4.59×', ehp40: '11,893 EHP', passiveEhp: '10,128 EHP', score: '785% (40% GW)' },
        items: ['bork', 'gunmetal', 'shieldbow', 'ie', 'dd', 'jaksho'],
        notes: ['Nv.9: Sustain + AS', 'Nv.11: T3 AS + Lifesteal', 'Nv.13: Escudo Lifeline', 'Nv.15: 100% Crítico', 'Nv.16: 30% Daño diferido', 'Nv.18: 10,128 EHP sin pegar']
      },
      {
        id: 'snowball',
        badge: 'RUTA 4 · SNOWBALL EXPLOSIVO 100% CRIT NV.13',
        name: 'Shieldbow (+Daga) + Gunmetal + IE + BORK + BT + LDR',
        when: 'Vas muy por delante contra 5 squishies sin CC puntual ni Cortacuras. Añade 1 Daga suelta (250G) temprano para asegurar ≥1.42 AS en Nv.11.',
        totalGold: '17,500G',
        metrics: { asCold: '1.42 AS (Nv.11)', dmg: '7.04× (#1 c/ Botas)', ehp40: '8,996 EHP', passiveEhp: '6,394 EHP', score: '347% Pico Nv.13' },
        items: ['shieldbow', 'gunmetal', 'ie', 'bork', 'bt', 'ldr'],
        notes: ['Nv.9: #1 Score 1 ítem (80%)', 'Nv.11: 1.42 AS en frío', 'Nv.13: 100% Crit (3.41× Récord)', 'Nv.15: Cierra Daga en BORK', 'Nv.16: Solo si 0% Cortacuras', 'Nv.18: Techo DPS con botas']
      }
    ],
    firstBack: {
      starter: 'dbow',
      minGold: 1000,
      maxGold: 1300,
      defaultGold: 1250,
      carts: [
        { name: '★ Arco Recurvado + Botas + Daga', gold: 1250, items: ['recurve', 'boots', 'dagger'], as5: '1.18', harass: 490, allIn6: 1018, scoreLane: 447, scorePure: 385, tag: '#1 ÓPTIMO ESTÁNDAR', desc: '100% piezas hacia Berserker + BORK; casi triplica el Score de comprar Berserker directas.' },
        { name: 'Arco Recurvado + Espada Larga + Daga (s/ botas)', gold: 1300, items: ['recurve', 'longsword', 'dagger'], as5: '1.18', harass: 523, allIn6: 1084, scoreLane: 414, scorePure: 376, tag: 'DUELO MELEE PURO', desc: 'Máximo all-in cuerpo a cuerpo contra Yone/Sylas/Irelia cuando no necesitas esquivar skillshots.' },
        { name: '★ Arco Recurvado + Botas (Económico)', gold: 1000, items: ['recurve', 'boots'], as5: '1.11', harass: 485, allIn6: 968, scoreLane: 327, scorePure: 284, tag: '#1 A 1,000G', desc: 'Ahorras 100G frente a Berserker directas (+ Pink/Poción) y metes +41 más de daño en tradeo corto.' },
        { name: 'Cetro Vampírico + Botas (Anti-Poke)', gold: 1200, items: ['vamp', 'boots'], as5: '1.00', harass: 479, allIn6: 924, scoreLane: 311, scorePure: 274, tag: 'ANTI-MAGO POKE', desc: 'Duplica tu curación en línea (224.5 Recov) contra Viktor/Orianna/Syndra manteniendo MS.' },
        { name: 'Grebas del Berserker directas (Trampa)', gold: 1100, items: ['berserkers'], as5: '1.21', harass: 444, allIn6: 962, scoreLane: 175, scorePure: 128, tag: 'EVITAR (#ÚLTIMA)', desc: 'Pagas 300G de receta por +0 daño on-hit (+12.6 daño total tras gastar 1,100G).' }
      ],
      shieldbowCarts: [
        { name: '★ Pico + Botas + Daga (Arcoescudo 1.º)', gold: 1425, items: ['pickaxe', 'boots', 'dagger'], as5: '1.08', harass: 515, allIn6: 1095, scoreLane: 462, scorePure: 420, tag: '#1 ARCOESCUDO 1.º', desc: '+25 AD hacia Arcoescudo + Botas + la Daga necesaria para no caer de 1.42 AS en Nv.11.' },
        { name: '★ Carcaj del Mediodía (40% Crit directo)', gold: 1300, items: ['noonquiver'], as5: '0.98', harass: 530, allIn6: 1110, scoreLane: 448, scorePure: 432, tag: 'SPIKE 1,300G', desc: '+25 AD y +20% Crit (40% real por pasiva de Yasuo) en un solo componente de Arcoescudo.' },
        { name: 'Capa de Agilidad + Espada Larga + Botas', gold: 1250, items: ['cloak', 'longsword', 'boots'], as5: '0.98', harass: 498, allIn6: 1035, scoreLane: 412, scorePure: 375, tag: '1,250G CRÍTICO', desc: 'Adelanta Carcaj (+30% Crit real + 10 AD) manteniendo movilidad para esquivar en línea.' },
        { name: 'Pico + Daga (1,125G Duelo)', gold: 1125, items: ['pickaxe', 'dagger'], as5: '1.08', harass: 505, allIn6: 1060, scoreLane: 390, scorePure: 365, tag: '1,125G ECONÓMICO', desc: 'Pieza principal de Arcoescudo + velocidad de ataque de la Q si vuelves con poco oro.' }
      ]
    },
    ehpComparison: [
      { name: 'Tanqueo Extremo (DD + Jak\'Sho)', dmg: '4.59×', dr: '55.1% DR (149 Arm / 97 MR)', passive: 10128, gw40: 11893, gw12: 13073 },
      { name: '★ Bruiser 100% Crit+Pen (LDR + DD + Jak)', dmg: '5.65×', dr: '55.1% DR (149 Arm / 97 MR)', passive: 8751, gw40: 10518, gw12: 11704 },
      { name: '★ Maestra Equilibrada (SB + DD + LDR)', dmg: '6.71×', dr: '44.8% DR + 30% DD', passive: 7575, gw40: 9192, gw12: 10270 },
      { name: 'Drenaje Sanguinaria (SB + BT + LDR)', dmg: '7.04×', dr: '38.7% DR (Papel bajo CC)', passive: 6394, gw40: 8996, gw12: 10316 }
    ],
    asCurve: {
      levels: ['Nv. 6', 'Nv. 9', 'Nv. 11', 'Nv. 13', 'Nv. 18'],
      threshold: 1.40,
      series: [
        { name: 'Gunmetal Greaves + BORK', color: '#34d399', cold: [1.47, 1.54, 1.59, 1.64, 1.76], combat: [1.51, 1.61, 1.71, 1.77, 1.91] },
        { name: 'Berserker\'s + BORK', color: '#38bdf8', cold: [1.37, 1.44, 1.49, 1.54, 1.66], combat: [1.41, 1.51, 1.61, 1.66, 1.81] },
        { name: 'Gunmetal + Shieldbow', color: '#f59e0b', cold: [1.30, 1.37, 1.42, 1.47, 1.59], combat: [1.34, 1.44, 1.54, 1.60, 1.74] },
        { name: 'Immortal Path + Shieldbow (0% AS)', color: '#ef4444', cold: [1.00, 1.07, 1.12, 1.17, 1.28], combat: [1.03, 1.13, 1.23, 1.29, 1.42] }
      ]
    },
    scalingCurve: {
      stages: ['2 Ítems (Nv.11)', '3 Ítems (Nv.13)', '4 Ítems (Nv.15)', '5 Ítems (Nv.16)', '6 Ítems (Nv.18)'],
      series: [
        { name: 'Maestra Equilibrada', color: '#38bdf8', ehp40: [3693, 5434, 6954, 8355, 9192], dmg: [1.97, 2.73, 4.30, 4.73, 6.71], score40: [155, 305, 524, 607, 888] },
        { name: 'Bruiser Anti-CC (Jak\'Sho)', color: '#34d399', ehp40: [3693, 4763, 6049, 7285, 10518], dmg: [1.97, 3.07, 4.95, 5.65, 5.65], score40: [155, 276, 512, 624, 846] },
        { name: 'Snowball Crit (SB→IE)', color: '#f59e0b', ehp40: [4039, 4973, 6954, 8077, 8996], dmg: [1.98, 3.41, 4.30, 4.99, 7.04], score40: [194, 347, 524, 613, 862] }
      ]
    },
    superBuilds: [
      { title: '★ 1. Todo-en-Uno: Vender Botas → Shieldbow + Jak\'Sho', items: ['bork', 'ie', 'ldr', 'dd', 'shieldbow', 'jaksho'], metrics: '1.45 AS frío · 6.45× Dmg · 11,704 EHP (40% GW) · 938% Score', desc: 'Tienes Escudo + 40% Pen + DD + 216 Arm / 117 MR a la vez sin perder el cap de 1.33s de la Q en Nv.18.' },
      { title: '★ 2. Ofensiva + Tanqueo Real: Hubris + Jak\'Sho', items: ['bork', 'ie', 'ldr', 'dd', 'hubris', 'jaksho'], metrics: '1.45 AS frío · 7.16× Dmg · 10,350 EHP (40% GW) · 945% Score', desc: 'Ganas +0.45× más daño y +1,158 EHP frente a llevar botas, conservando 2.23× de reducción de daño real.' },
      { title: '★ 3. Techo de Duelo (Poco CC): Hubris + Sanguinaria', items: ['bork', 'ie', 'ldr', 'dd', 'hubris', 'bt'], metrics: '1.45 AS frío · 8.29× Dmg (7,103 R) · 999% Score (#1)', desc: 'Récord absoluto de DPS cuando el enemigo no tiene cadenas de CC para impedirte pegar.' },
      { title: '4. Anti-Kiteo (+10% MS): Phantom Dancer + Jak\'Sho/SB', items: ['bork', 'ie', 'ldr', 'dd', 'pd', 'jaksho'], metrics: '1.75+ AS · +10% MS · 10,137 EHP (40% GW)', desc: 'Mantiene la velocidad alta del dash de tu E contra composiciones de rango.' }
    ],
    evidence: [
      { src: '/evidence/yasuo_superbuilds_gw40.png', caption: 'LoLMath Compare: Super Builds Nv.18 de Yasuo con Cortacuras 40%' },
      { src: '/evidence/yasuo_compare_lvl18.png', caption: 'LoLMath Compare: Multiplicadores de Daño y Score en Igualdad de Oro' }
    ]
  },

  yone: {
    key: 'yone',
    id: 777,
    name: 'Yone',
    title: 'Skirmisher-Asesino de Ventanas E, Buffer CC & Escalado Mixto',
    patch: '26.23',
    splash: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Yone_0.jpg',
    portrait: 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/Yone.png',
    accent: '#fb7185',
    laws: [
      { label: 'Ratio AS Base (0.625)', value: 'BORK + Gunmetal = 1.55 AS', detail: 'Yone tiene menor AS base que Yasuo (0.625 vs 0.697): sin BORK en Nv.11 cae a 1.39 AS y pierde fluidez en Q y W.' },
      { label: '1.er Back Nv.5 (1,250G)', value: '602% Score (#1)', detail: 'Arco Recurvado + Botas + Daga (602%) aplasta a Grebas del Berserker directas (276% Score).' },
      { label: 'Super Build Nv.18 s/ Botas', value: '1.43 AS · 10,237 Ult', detail: 'En Nv.18 BORK mantiene 1.43 AS sin botas; venderlas por Hubris+BT o Jak\'Sho sube el Score a 962%–1044%.' }
    ],
    runes: {
      keystone: { name: 'Cadencia Letal', icon: `${RUNE_DD}/Precision/LethalTempo/LethalTempoTemp.png` },
      primary: ['Triunfo (curación en derribos + 20G)', 'Leyenda: Linaje (Robo de vida · con Espada del Rey+Botas ya sobra AS) — usa Celeridad SOLO si vas Arcoescudo de 1.º', 'Corte (+8% daño en apertura E+Q3+R >60% HP)'],
      secondaryTree: { name: 'Valor', icon: `${RUNE_DD}/7204_Resolve.png` },
      secondary: ['Coraza Ósea (protege tus intercambios con E)', 'Crecimiento Excesivo (+HP que escala con el escudo de W y Jak\'Sho)'],
      shards: '+10% Velocidad de Ataque · +9 Fuerza Adaptable · +65 Vida Plana',
      skillOrder: 'Q > E > W (Max Q Nv.9 → Max E Nv.13 para bajar CD de 22s a 10s y subir marca al 35%)'
    },
    routes: [
      {
        id: 'balanced',
        badge: '★ RUTA 1 · MAESTRA EQUILIBRADA (ESTÁNDAR)',
        name: 'BORK + Gunmetal + Shieldbow + IE + DD + LDR',
        when: 'Ruta principal de SoloQ: asegura 1.55 AS ya en Nv.11 (Q y W al mínimo), #1 Score a 1 objeto (86% BORK) y 7,703 All-Out Ult al Nv.18.',
        totalGold: '17,400G',
        metrics: { asCold: '1.55 AS (Nv.11)', dmg: '5.55× (7,703 R)', ehp40: '8,442 EHP', passiveEhp: '6,758 EHP', score: '815% (40% GW)' },
        items: ['bork', 'gunmetal', 'shieldbow', 'ie', 'dd', 'ldr'],
        notes: ['Nv.9: #1 Score 1 ítem (86%)', 'Nv.11: 1.55 AS (Q+W cap)', 'Nv.13: 5,058 EHP + 50% Crit', 'Nv.15: 100% Crit (6,001 R)', 'Nv.16: 1.82× DR + diferido', 'Nv.18: 7,703 Combo R']
      },
      {
        id: 'bruiser',
        badge: '★ RUTA 2 · BRUISER ANTI-CC / SIDELANE 1V2',
        name: 'BORK + Gunmetal + IE + LDR + DD + Jak\'Sho',
        when: 'Contra equipos con CC pesado o cuando eres el iniciador primario con E+R. Alcanza 4.99× daño en Nv.16 y cierra con 2.23× reducción real.',
        totalGold: '17,600G',
        metrics: { asCold: '1.55 AS (Nv.11)', dmg: '4.67× (6,524 R)', ehp40: '9,506 EHP', passiveEhp: '7,671 EHP', score: '757% (40% GW)' },
        items: ['bork', 'gunmetal', 'ie', 'ldr', 'dd', 'jaksho'],
        notes: ['Nv.9: Sustain + %HP', 'Nv.11: 1.55 AS fluido', 'Nv.13: 4,208 All-Out', 'Nv.15: Pico 6,831 R (4.59×)', 'Nv.16: 6,856 R + DD', 'Nv.18: 9,506 EHP c/ 40% GW']
      },
      {
        id: 'tank',
        badge: 'RUTA 3 · TANQUEO FRONTLINE / ENGAGE',
        name: 'BORK + Gunmetal + Shieldbow + IE + DD + Jak\'Sho',
        when: 'Contra composiciones de burst mixto sin grandes tanques de armadura. Récord de 10,933 EHP (40% GW) y 9,044 EHP pasivos.',
        totalGold: '17,300G',
        metrics: { asCold: '1.55 AS (Nv.11)', dmg: '3.86× (5,412 R)', ehp40: '10,933 EHP', passiveEhp: '9,044 EHP', score: '733% (40% GW)' },
        items: ['bork', 'gunmetal', 'shieldbow', 'ie', 'dd', 'jaksho'],
        notes: ['Nv.9: BORK #1 rush', 'Nv.11: 1.55 AS', 'Nv.13: Escudo 906 HP', 'Nv.15: 100% Crit', 'Nv.16: DD anti-burst', 'Nv.18: 147% Durabilidad']
      },
      {
        id: 'snowball',
        badge: 'RUTA 4 · SNOWBALL 100% CRIT NV.13 (+DAGA)',
        name: 'Shieldbow (+Daga) + Gunmetal + IE + BORK + BT + LDR',
        when: 'Snowball temprano contra rivales blandos sin CC duro. Añade 1 Daga (250G) porque sin ella te quedas en 1.39 AS al Nv.11.',
        totalGold: '17,500G',
        metrics: { asCold: '1.39 AS (s/ Daga)', dmg: '5.84× (8,093 R)', ehp40: '8,471 EHP', passiveEhp: '5,735 EHP', score: '852% (414% Nv.13)' },
        items: ['shieldbow', 'gunmetal', 'ie', 'bork', 'bt', 'ldr'],
        notes: ['Nv.9: 2,865 EHP c/ escudo', 'Nv.11: Compra +1 Daga suelta', 'Nv.13: 4,900 R (414% Score)', 'Nv.15: Sube a 1.65 AS', 'Nv.16: Alto robo de vida', 'Nv.18: 8,093 R (frágil a CC)']
      }
    ],
    firstBack: {
      starter: 'dbow',
      minGold: 1000,
      maxGold: 1300,
      defaultGold: 1250,
      carts: [
        { name: '★ Arco Recurvado + Botas + Daga', gold: 1250, items: ['recurve', 'boots', 'dagger'], as5: '1.09', harass: 821, allIn6: 1437, scoreLane: 602, scorePure: 523, tag: '#1 RÉCORD (602%)', desc: 'Verificado en LoLMath Yone: 602% Score vs solo 276% de comprar Grebas del Berserker directas.' },
        { name: '★ Arco Recurvado + Botas (Económico)', gold: 1000, items: ['recurve', 'boots'], as5: '1.03', harass: 771, allIn6: 1344, scoreLane: 378, scorePure: 330, tag: '#1 A 1,000G', desc: 'Te ahorra 100G frente a Berserker y supera su Score por +102 puntos mientras adelanta BORK.' },
        { name: 'Cetro Vampírico + Botas (Sustain)', gold: 1200, items: ['vamp', 'boots'], as5: '0.94', harass: 758, allIn6: 1295, scoreLane: 352, scorePure: 310, tag: 'ANTI-POKE MID', desc: 'Para sobrevivir líneas de control pesado (Azir/Hwei/Orianna) antes de tu Nv.6.' },
        { name: 'Grebas del Berserker directas (Trampa)', gold: 1100, items: ['berserkers'], as5: '1.12', harass: 790, allIn6: 1383, scoreLane: 276, scorePure: 212, tag: 'BAJA EFICIENCIA', desc: 'Pierde contra Arco Recurvado + Botas + Daga en tradeo corto (790 vs 821), All-In y Score (276% vs 602%).' }
      ],
      shieldbowCarts: [
        { name: '★ Pico + Botas + Daga (Arcoescudo 1.º)', gold: 1425, items: ['pickaxe', 'boots', 'dagger'], as5: '1.01', harass: 835, allIn6: 1480, scoreLane: 584, scorePure: 515, tag: '#1 ARCOESCUDO 1.º', desc: '+25 AD hacia Arcoescudo + Botas + Daga (imprescindible porque Yone sin BORK cae a 1.39 AS).' },
        { name: '★ Carcaj del Mediodía (40% Crit directo)', gold: 1300, items: ['noonquiver'], as5: '0.92', harass: 848, allIn6: 1505, scoreLane: 565, scorePure: 530, tag: 'SPIKE 1,300G', desc: '40% Crítico instantáneo en Yone con un solo back de 1,300G directo hacia Arcoescudo.' },
        { name: 'Capa de Agilidad + Espada Larga + Botas', gold: 1250, items: ['cloak', 'longsword', 'boots'], as5: '0.92', harass: 802, allIn6: 1410, scoreLane: 510, scorePure: 460, tag: '1,250G CRÍTICO', desc: 'Piezas exactas de Carcaj + Botas para trades largos con E.' },
        { name: 'Pico + Daga (1,125G Económico)', gold: 1125, items: ['pickaxe', 'dagger'], as5: '1.01', harass: 812, allIn6: 1430, scoreLane: 470, scorePure: 440, tag: '1,125G ECONÓMICO', desc: 'Si reseteas temprano: AD puro hacia Arcoescudo + Daga suelta para tu Q.' }
      ]
    },
    ehpComparison: [
      { name: 'Tanqueo Sidelane (SB + DD + Jak\'Sho)', dmg: '3.86×', dr: '2.23× DR (55.1% Reducción)', passive: 9044, gw40: 10933, gw12: 12111 },
      { name: '★ Bruiser Anti-CC (LDR + DD + Jak\'Sho)', dmg: '4.67×', dr: '2.23× DR (55.1% Reducción)', passive: 7671, gw40: 9506, gw12: 10670 },
      { name: '★ Maestra Equilibrada (SB + DD + LDR)', dmg: '5.55×', dr: '1.82× DR + 30% DD', passive: 6758, gw40: 8442, gw12: 9511 },
      { name: 'Snowball Sanguinaria (SB + BT + LDR)', dmg: '5.84×', dr: '1.64× DR (Vulnerable a CC)', passive: 5735, gw40: 8471, gw12: 9887 }
    ],
    asCurve: {
      levels: ['Nv. 9', 'Nv. 11', 'Nv. 13', 'Nv. 15', 'Nv. 18'],
      threshold: 1.40,
      series: [
        { name: 'BORK + Gunmetal Greaves', color: '#34d399', cold: [1.38, 1.45, 1.50, 1.55, 1.62], combat: [1.46, 1.55, 1.60, 1.65, 1.72] },
        { name: 'Shieldbow + Gunmetal Greaves', color: '#f59e0b', cold: [1.22, 1.30, 1.35, 1.40, 1.47], combat: [1.30, 1.39, 1.44, 1.50, 1.57] },
        { name: 'Nv.18 Sin Botas (Solo BORK)', color: '#fb7185', cold: [1.14, 1.20, 1.25, 1.31, 1.37], combat: [1.21, 1.27, 1.32, 1.37, 1.43] },
        { name: '0 AS Ítems (Solo Runas)', color: '#ef4444', cold: [0.98, 1.03, 1.08, 1.13, 1.20], combat: [1.05, 1.11, 1.16, 1.22, 1.28] }
      ]
    },
    scalingCurve: {
      stages: ['2 Ítems (Nv.11)', '3 Ítems (Nv.13)', '4 Ítems (Nv.15)', '5 Ítems (Nv.16)', '6 Ítems (Nv.18)'],
      series: [
        { name: 'Maestra Equilibrada', color: '#fb7185', ehp40: [3348, 5058, 6599, 7389, 8442], dmg: [1.87, 2.62, 4.03, 4.29, 5.55], score40: [163, 341, 585, 626, 815] },
        { name: 'Bruiser Anti-CC (Jak\'Sho)', color: '#34d399', ehp40: [3348, 4398, 5639, 6318, 9506], dmg: [1.87, 2.96, 4.59, 4.99, 4.67], score40: [163, 311, 548, 608, 757] },
        { name: 'Snowball Crit (SB→IE)', color: '#f59e0b', ehp40: [3689, 4577, 6599, 7323, 8471], dmg: [1.99, 3.44, 4.03, 4.54, 5.84], score40: [230, 414, 585, 650, 852] }
      ]
    },
    superBuilds: [
      { title: '★ 1. Nuclear Duelo: Vender Botas → Hubris + Sanguinaria', items: ['bork', 'ie', 'ldr', 'dd', 'hubris', 'bt'], metrics: '1.43 AS · 7.30× Dmg (10,237 Ult) · 9,282 EHP · 1,044% Score (#1)', desc: 'Supera los 10,200 de daño en combo de E+R amplificando la marca de ejecución de tu E2.' },
      { title: '★ 2. Equilibrio Élite: Hubris + Jak\'Sho', items: ['bork', 'ie', 'ldr', 'dd', 'hubris', 'jaksho'], metrics: '1.43 AS · 6.38× Dmg (8,978 Ult) · 9,590 EHP · 962% Score', desc: '+1,275 más daño en R y +1,148 más EHP que la build con botas, con 2.23× DR anti-CC.' },
      { title: '★ 3. Inmortal Teamfight: Shieldbow + Jak\'Sho', items: ['bork', 'ie', 'ldr', 'dd', 'shieldbow', 'jaksho'], metrics: '1.43 AS · 5.34× Dmg (7,548 Ult) · 10,756 EHP · 869% Score', desc: 'Para iniciar 5v5 sin morir jamás antes de volver al cuerpo de tu E.' }
    ],
    evidence: [
      { src: '/evidence/yone_compare_lvl5_18.png', caption: 'LoLMath Compare: Verificación de Yone Parche 26.23 (1.er Back y Escalado)' }
    ]
  },

  akali: {
    key: 'akali',
    id: 84,
    name: 'Akali',
    title: 'Asesina AP de Ventana 2.5s (R1→R2), Gestión de Energía & Activas',
    patch: '26.23',
    splash: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Akali_0.jpg',
    portrait: 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/Akali.png',
    accent: '#34d399',
    laws: [
      { label: 'Hueco Exacto Báculo del Vacío', value: '3.er Legendario (Nv.15)', detail: 'Meter Báculo del Vacío en el 4.º slot total (+Lanzahechizos + Lumbría/Liandry) suma +340 a +680 daño instantáneo.' },
      { label: 'Regla de Botas Nv.8', value: 'Mantener Botas 300G', detail: 'Hechicero bajó a +12 MPen: cierra primero Sablepistola Hextech (110% Score) y mejora en Nv.11 a Lanzahechizos (+20 MPen + 8%).' },
      { label: 'Super Build Min 40+', value: 'Liche (+6% MS)', detail: 'Vende Lanzahechizos SOLO por Maldición del Liche (+6% MS): sube a 4.11× daño (7,374 combo) sin quedarte a 345 MS.' }
    ],
    runes: {
      keystone: { name: 'Electrocutar / Conquistador', icon: `${RUNE_DD}/Domination/Electrocute/Electrocute.png` },
      primary: ['Electrocutar (Ruta 1 Asesina: +241 a +577 burst en E-Q) o Conquistador (Ruta 2 Híbrida vs 2+ bruisers/tanks)', 'Impacto Súbito (activado por E1, E2, R1, R2 y W)', 'Recuerdos Macabros / Sexto Sentido + Cazador Definitivo (reduce CD de R para forzar tempo)'],
      secondaryTree: { name: 'Valor', icon: `${RUNE_DD}/7204_Resolve.png` },
      secondary: ['Segundo Aire (obligatorio vs magos de control; inicio con Sortija de Doran 400G)', 'Crecimiento Excesivo (+HP real para sobrevivir los 2.5s entre R1 y R2)'],
      shards: '+9 Fuerza Adaptable · +9 Fuerza Adaptable · +65 Vida Plana (o Escalar)',
      skillOrder: 'Q > E > W (Nv.1 Q, Nv.2 W vs rango / E vs melee, Nv.3 E · Max Q Nv.9 → Max E Nv.13)'
    },
    routes: [
      {
        id: 'assassin',
        badge: '★ RUTA 1 · ASESINA LETAL PURA (#1 BURST 3.88×)',
        name: 'Gunblade + Spellslinger\'s + Shadowflame + Void + Zhonya + Rabadon',
        when: 'Contra 3+ objetivos blandos o carries prioritarios sin peel excesivo. Ignoras 44.8% MR porcentual + 35 MR plana ya en Nivel 15.',
        totalGold: '17,050G',
        metrics: { asCold: '390 MS · Activa Hex', dmg: '3.88× (6,976 R)', ehp40: '6,266 EHP', passiveEhp: '5,480 EHP + Estasis', score: '321% (#1 Asesina)' },
        items: ['gunblade', 'spellslingers', 'shadowflame', 'voidstaff', 'zhonya', 'rabadon'],
        notes: ['Nv.9: #1 Spike (110% Score + Activa)', 'Nv.11: +20 MPen + 8% MPen', 'Nv.13: 2,058 daño solo E-Q', 'Nv.15: Daño casi verdadero', 'Nv.16: 2.5s Estasis p/ R2', 'Nv.18: 6,976 All-Out R']
      },
      {
        id: 'hybrid',
        badge: '★ RUTA 2 · HÍBRIDA EQUILIBRADA (#1 SCORE GLOBAL 397%)',
        name: 'Gunblade + Spellslinger\'s + Liandry + Void + Zhonya + Rabadon',
        when: 'Contra composiciones mixtas (Bruisers + Tanque + Carries) con Conquistador. Pierdes solo 0.23× daño, ganas +606 EHP y sacas el #1 Score de toda la web.',
        totalGold: '16,850G',
        metrics: { asCold: '390 MS · +6% Amp', dmg: '3.65× (6,592 R)', ehp40: '6,872 EHP', passiveEhp: '6,040 EHP + Estasis', score: '397% (#1 Global)' },
        items: ['gunblade', 'spellslingers', 'liandry', 'voidstaff', 'zhonya', 'rabadon'],
        notes: ['Nv.9: Omnivamp + Slow', 'Nv.11: Botas T3 Penetración', 'Nv.13: +300 HP + Quemadura', 'Nv.15: +680 Dmg vs Riftmaker', 'Nv.16: Armadura + Estasis', 'Nv.18: 6,592 R · 7,293 EHP']
      },
      {
        id: 'antifocus',
        badge: 'RUTA 3 · ANTI-FOCUS / DIVE TEMPRANO',
        name: 'Gunblade + Spellslinger\'s + Shadowflame + Zhonya + Void + Rabadon',
        when: 'Cuando eres la única amenaza AP o te tiran foco puntual letal (Vi, Nautilus, Malzahar, Zed) y necesitas Estasis ya en Nivel 15.',
        totalGold: '17,050G',
        metrics: { asCold: 'Estasis Nv.15', dmg: '3.88× (6,976 R)', ehp40: '6,266 EHP', passiveEhp: 'Estasis Temprana', score: '379% Nv.18' },
        items: ['gunblade', 'spellslingers', 'shadowflame', 'zhonya', 'voidstaff', 'rabadon'],
        notes: ['Nv.9: Gunblade rush', 'Nv.11: Spellslinger\'s T3', 'Nv.13: Pico burst E-Q', 'Nv.15: Adelanta Zhonya', 'Nv.16: Cierra 40% MPen', 'Nv.18: Converge en 3.88×']
      },
      {
        id: 'superlich',
        badge: 'RUTA 4 · SUPER BUILD MIN 40+ (LICH BANE +6% MS)',
        name: 'Gunblade + Shadowflame + Void + Zhonya + Rabadon + Lich Bane',
        when: 'Minuto 38–40+ con 2,200G+ sobrantes: vendes Spellslinger\'s por Maldición del Liche (+6% MS + Hoja Encantada con pasiva de Akali).',
        totalGold: '18,850G',
        metrics: { asCold: '+6% MS + W', dmg: '4.11× (7,374 R)', ehp40: '6,445 EHP', passiveEhp: '5,610 EHP + Estasis', score: '375% (#1 6-Leg)' },
        items: ['gunblade', 'shadowflame', 'voidstaff', 'zhonya', 'rabadon', 'lichbane'],
        notes: ['Core 1: Activa + Omnivamp', 'Core 2: Crítico mágico <40%', 'Core 3: 40% Pen Mágica', 'Core 4: Estasis 2.5s', 'Core 5: +30% AP Total', 'Slot Botas: +398 Dmg + 6% MS']
      }
    ],
    firstBack: {
      starter: 'dring',
      minGold: 1050,
      maxGold: 1300,
      defaultGold: 1200,
      carts: [
        { name: '★ Sello Oscuro + Tomo Amp. + Botas', gold: 1050, items: ['darkseal', 'amptome', 'boots'], as5: '370 MS', harass: 562, allIn6: 1185, scoreLane: 469, scorePure: 412, tag: '#1 RÉCORD (469%)', desc: '+35 AP base, +50 HP, +25 MS y potencial de +40 AP extra por cargas de snowball.' },
        { name: '★ Vara Explosiva + Botas', gold: 1150, items: ['blasting', 'boots'], as5: '370 MS', harass: 590, allIn6: 1230, scoreLane: 438, scorePure: 392, tag: 'RUSH GUNBLADE', desc: '+45 AP directos hacia Sablepistola Hextech sin retrasar el spike de Nivel 9.' },
        { name: 'Alternador Hextech + Sello Oscuro (s/ botas)', gold: 1450, items: ['alternator', 'darkseal'], as5: '345 MS', harass: 675, allIn6: 1390, scoreLane: 425, scorePure: 450, tag: 'ALL-IN NV.6 MELEE', desc: 'Burst instantáneo con proc del Alternador cuando tienes prio contra melee.' },
        { name: 'Botas de Hechicero directas (Trampa)', gold: 1100, items: ['sorcs'], as5: '390 MS', harass: 340, allIn6: 890, scoreLane: 148, scorePure: 110, tag: 'EVITAR (#ÚLTIMA)', desc: 'En 26.23 Sorcerer\'s tiene solo +12 MPen: queda última en poke de Q (340) y retrasa Gunblade 800G.' }
      ]
    },
    ehpComparison: [
      { name: 'Super Build Anti-Focus (+Lich + Jak\'Sho)', dmg: '3.12× (5,600 R)', dr: '2.16× DR (198 Arm / 117 MR)', passive: 7920, gw40: 8365, gw12: 8892 },
      { name: '★ Ruta 2 Híbrida (Gunblade + Liandry + Void + Zh)', dmg: '3.65× (6,592 R)', dr: '1.81× DR + 300 HP + Estasis', passive: 6040, gw40: 6872, gw12: 7293 },
      { name: '★ Super Build Liche (+Lich + SF + Void + Zh)', dmg: '4.11× (7,374 R)', dr: '1.81× DR + Estasis', passive: 5610, gw40: 6445, gw12: 6938 },
      { name: '★ Ruta 1 Asesina Pura (Gunblade + SF + Void + Zh)', dmg: '3.88× (6,976 R)', dr: '1.81× DR + Estasis', passive: 5480, gw40: 6266, gw12: 6667 }
    ],
    asCurve: {
      levels: ['Nv. 9 (1 Ítem)', 'Nv. 11 (+Botas T3)', 'Nv. 13 (3 Ítems)', 'Nv. 15 (4 Ítems)', 'Nv. 18 (6 Ítems)'],
      threshold: 2.50,
      isDamageCurve: true,
      thresholdLabel: 'Umbral One-Shot Carry (2.50×)',
      series: [
        { name: 'Ruta 1: SF + Void 3.º (Óptima Burst)', color: '#34d399', cold: [1.45, 1.72, 2.32, 2.77, 3.88], combat: [1.45, 1.72, 2.32, 2.77, 4.11] },
        { name: 'Ruta 2: Liandry + Void 3.º (#1 Global)', color: '#38bdf8', cold: [1.45, 1.72, 2.11, 2.68, 3.65], combat: [1.45, 1.72, 2.11, 2.68, 3.70] },
        { name: 'Sin Void (Liandry + Riftmaker Antiguo)', color: '#ef4444', cold: [1.45, 1.72, 2.11, 2.36, 3.15], combat: [1.45, 1.72, 2.11, 2.36, 3.39] }
      ]
    },
    scalingCurve: {
      stages: ['Nv.11 (2 Ítems)', 'Nv.13 (3 Ítems)', 'Nv.15 (4 Ítems · Void)', 'Nv.16 (5 Ítems)', 'Nv.18 (6 Ítems)'],
      series: [
        { name: 'Ruta 2 Híbrida (Liandry+Void)', color: '#38bdf8', ehp40: [3580, 4890, 5620, 6410, 6872], dmg: [1.72, 2.11, 2.68, 3.05, 3.65], score40: [152, 218, 286, 334, 371] },
        { name: 'Ruta 1 Asesina (SF+Void)', color: '#34d399', ehp40: [3580, 4210, 4950, 5810, 6266], dmg: [1.72, 2.32, 2.77, 3.18, 3.88], score40: [152, 212, 274, 321, 355] },
        { name: 'Antigua Sin Void (Liandry+Rift)', color: '#ef4444', ehp40: [3580, 4890, 5980, 6820, 7280], dmg: [1.72, 2.11, 2.36, 2.71, 3.15], score40: [152, 218, 255, 298, 318] }
      ]
    },
    superBuilds: [
      { title: '★ 1. El Mejor Cambio Real: Vender Botas → Lich Bane (+6% MS)', items: ['gunblade', 'shadowflame', 'voidstaff', 'zhonya', 'rabadon', 'lichbane'], metrics: '4.11× Dmg (7,374 R / 3,878 E-Q) · 6,445 EHP · +6% MS', desc: 'Tu pasiva de Kama aplica Hoja Encantada con AP de Rabadon y omnivamp de Gunblade (+398 daño neto).' },
      { title: '★ 2. Bruiser Élite: Liandry + Void + Lich Bane', items: ['gunblade', 'liandry', 'voidstaff', 'zhonya', 'rabadon', 'lichbane'], metrics: '3.70× Dmg (6,678 R) · 7,034 EHP (40% GW) · +6% MS', desc: 'Para teamfights largas contra frontlines pesadas manteniendo movilidad y one-shot a carries.' },
      { title: '3. Nuclear Doble %MS (+12% MS): Lich Bane + Stormsurge', items: ['lichbane', 'stormsurge', 'shadowflame', 'voidstaff', 'zhonya', 'rabadon'], metrics: '4.42× Dmg (7,929 R / 4,208 E-Q) · 386 MS (igual que con botas)', desc: 'Récord absoluto de daño explosivo si vendes también Gunblade (0% omnivamp, pura ejecución).' }
    ],
    evidence: [
      { src: '/evidence/akali_compare_gw40.png', caption: 'LoLMath Compare: Durabilidad y Daño Real de Akali Nv.18 con Cortacuras 40%' }
    ]
  }
};

// Tactical Micro & Macro Playbook (Pilar 2 & Pilar 3 — Diamante+)
export const TACTICAL_PLAYBOOK = {
  micro: {
    yasuo: [
      {
        title: 'Geometría Vectorial con E y Spacing en Oleada',
        badge: 'VECTORES E',
        points: [
          'La E tiene distancia fija (475 u): entra en diagonal sobre un melee lateral para quedar a 175–225 u del rival, insertar Q de punta (450 u) sin entrar en rango de su autoataque/CC corto y salir por un caster trasero.',
          'Nunca consumas la marca de E sobre el súbdito de escape antes de confirmar la posición del jungla rival (deja siempre 1 caster "virgen" hacia tu torre).'
        ]
      },
      {
        title: 'Tejido de Autoataques y Combo Óptimo a ≥ 1.40 AS en Frío',
        badge: 'AIRBLADE / DPS',
        points: [
          'Secuencia estándar de tradeo corto: E (súbdito) → AA → Q → E (salida). Cancelas el backswing del AA con Q.',
          'Secuencia máxima post-Q3 a ≥ 1.40 AS: Q3 impacto lejano → AA (si estás a rango) → E-Q sobre objetivo/súbdito → R en el último frame del knockup (Airblade: transfiere 1 carga de Tormenta Creciente a post-R y resetea escudo de Flujo al instante).',
          'No pulses R al instante del knockup: mete siempre 1 AA + Q (o E-Q) antes de R para sumar +380–650 de daño gratis y activar +50% Penetración de Armadura de bonificación en los críticos posteriores.'
        ]
      },
      {
        title: 'Gestión de Flujo y Muro de Viento Reactivo (W)',
        badge: 'REACTIVO W',
        points: [
          'Inicia el tradeo SOLO a 92–100% de Flujo: absorbes el primer hechizo de respuesta gratis y tras pulsar R obtienes un segundo escudo completo inmediato (doble barra efectiva en 1v1).',
          'Tira W en el frame de salida del proyectil clave (Ahri E, Syndra E sobre esferas, TF Carta Amarilla, Ornn R2, Renata R), usando E-W para ocultar la animación.'
        ]
      }
    ],
    yone: [
      {
        title: 'Optimización de Ventanas de E y Tiempos de Salida',
        badge: 'VENTANA E',
        points: [
          'Ancla el cuerpo de tu E detrás de tu propia línea de casters (en rebote hacia ti), nunca en mitad del río o bajo visión enemiga sin cobertura.',
          'Disciplina de snap-back (E2): contra campeones de counter-engage (Jax E, Sett W, Lissandra W/R, Gragas E), reactiva E2 ANTES de que termine su canalización, no apures los 5s completos por 1 básico extra.',
          'Durante los 18–14s de CD de la E en fase de línea, concede 2 pasos de espacio y farmea con Q máxima (450 u) y W (600 u).'
        ]
      },
      {
        title: 'Buffering Imparable de CC con Q3 y R',
        badge: 'CC BUFFER',
        points: [
          'El lanzamiento de R (0.75s windup) y el desplazamiento de E2 (regreso al alma) limpian o ignoran desplazamientos/inmovilizaciones si inicias el casteo ~0.2s antes del impacto.',
          'Buffer clave en Diamante+: pulsa R justo cuando ves la animación de Camille E2, Syndra E, Lee Sin R, Tristana R o Zoe E (dormir se consume durante el casteo de R/E2).'
        ]
      },
      {
        title: 'Secuencia de Ejecución E-Q3-W-AA-R',
        badge: 'COMBO MARCA',
        points: [
          'Abre con E1 → Q3 → AA en el aire → R (encadena knockup de 1.75s sin hueco para Flash enemigo si solapas R a los 0.55s del Q3) → W → AA → Q → E2.',
          'Recuerda que E2 repite el 25%–35% del daño POST-MITIGACIÓN como daño verdadero: por eso LDR en Ruta 1/2 multiplica también el estallido final de E2.'
        ]
      }
    ],
    akali: [
      {
        title: 'Umbrales Estrictos de Energía y Timing de la W',
        badge: 'ENERGÍA',
        points: [
          'Coste de Q por nivel: Nv.1 = 110 · Nv.3 = 100 · Nv.5 = 90 · Nv.7 = 80 · Nv.9 = 70 energía. En Nv.1–4 NO puedes tirar 2 Q seguidas sin usar W.',
          'Regla de oro de la W (+100 energía instantánea + +100 cap máximo): lanza SIEMPRE Q1 PRIMERO (bajas de 200 → 90/110) y acto seguido pulsa W para recuperar a 190–210 energía sin desperdiciar energía por sobre-cap.'
        ]
      },
      {
        title: 'Spacing en el Borde de la Q (500 u) y Reinicio de Aggro',
        badge: 'BORDE Q',
        points: [
          'Golpear en la punta exacta de la Q (480–500 u) ralentiza al instante y te deja a 1 paso atrás de cruzar el anillo de pasiva: obtienes el Kama potenciado (+rango AA + energía) en 0.25s en vez de tardar 1.2s caminando hacia atrás.',
          'Usa el humo de W perpendicular a la línea para romper el aggro de súbditos entre intercambios y puentea los 2.5s obligatorios entre R1 y R2 (R1 → Q → W → reposición → E1). '
        ]
      },
      {
        title: 'Cancelaciones Limpias con E1-E2, R2 y Sablepistola Hextech',
        badge: 'ACTIVAS + R2',
        points: [
          'Combo estándar garantizado: R1 → E1 (durante el aterrizaje de R1, imposible de fallar a quemarropa) → AA pasiva → E2 → Q en pleno vuelo de E2 + Activa de Sablepistola Hextech → W → AA → R2 ejecutora (<30% HP enemigo para daño máximo).',
          'En teamfights tardías con Ruta 1/3: entra con E2/R1 sobre carry → Q + Gunblade → Zhonya (2.5s exactos) → sales de Estasis con R2 disponible al milisegundo.'
        ]
      }
    ]
  },
  macro: {
    earlyWaves: [
      {
        scenario: 'Escenario A · Melee vs Mago de Control / Rango (Orianna, Viktor, Syndra, Azir)',
        prio: 'Conceder Prio Nv.1–2 preservando ≥85% HP',
        plan: [
          'Oleadas 1–2: No toques los melees si implica comer AA+Hechizo+Aery. Concede 2–3 CS si están disputados, deja que el rival empuje hacia ti cobrando XP del 100% de los 12 primeros súbditos.',
          'Oleada 3 (Cannon crash en tu torre ~2:35): Limpia bajo torre usando pasiva/Q/W, rebota la Oleada 4 con ventaja de súbditos y nivel 3 completo.',
          'Oleada 4 (~3:15–3:30): Construye Slow Push grande + Crash completo en torre enemiga → ventana de Todo-In en el rebote o Cheater/Tempo Reset de 1,000G–1,250G (Arco Recurvado + Botas / El Sello de la Oscuridad + Libro + Botas).'
        ]
      },
      {
        scenario: 'Escenario B · Melee vs Skirmisher / Asesino Volátil (Sylas, Zed, Katarina, Fizz, Irelia)',
        prio: 'Disputar Nivel 2 (1.ª oleada + 1.er melee de la 2.ª)',
        plan: [
          'Oleada 1: Posiciónate agresivo con Q nivel 1 (Yasuo/Yone LT supera a casi cualquier melee Nv.1; Akali espacia punta de Q a 500 u). Consigue ventaja de 1–2 súbditos sin pushear rápido.',
          'Oleada 2: Sube a Nivel 2 en el 7.º súbdito y fuerza trade inmediato mientras el rival sigue Nv.1.',
          'Oleada 3: Acelera (Fast Push) la oleada de cañón para estrellarla ~2:40 → ward profundo en raptors enemigos (2:45) + deja que la Oleada 4 rebote hacia ti para clavar Freeze en tu tercio de línea y negar oro/XP o forzar gank aliado.'
        ]
      },
      {
        scenario: 'Escenario C · Weakside (Jungla Rival Pathing Hacia Ti 3:10–3:35)',
        prio: 'Control de Riesgo Anti-Gank Min 3:15',
        plan: [
          'Identifica dónde empezó el jungla rival mirando qué línea llegó tarde o gastó maná a 1:38.',
          'Si pathea hacia ti: o estancas en Oleada 3 rápido (2:40) y retrocedes, o dejas que te empujen para recibir la oleada delante de tu torre a 3:15. PROHIBIDO tradear con E hacia delante entre 3:05 y 3:45 sin ver al jungla rival.'
        ]
      }
    ],
    midLateTimeline: [
      { time: 'T - 60s', phase: 'Reset Sincronizado & Compra de Spike', detail: 'Vuelve a base 60s antes de Dragón/Barón. Cierra componente clave o ítem completo + compra 1–2 Control Wards (corrige la fuga de 0.12 pinks/partida de MAVA#NKP).' },
      { time: 'T - 45s', phase: 'Push de Sidelane Asignada + Visión Profunda', detail: 'Con TP disponible: ve a la línea OPUESTA al objetivo y empuja más allá del río obligando a responder. Con Ignite (sin TP): ve a la línea del MISMO LADO del objetivo y empuja hasta T2.' },
      { time: 'T - 25s', phase: ' Decisión First Move vs Presión 1v2', detail: 'Si el rival envía a 1 blando a recoger la oleada y no puede frenarte → divea o tira T2 (+700G local). Si el rival agrupa 5 en río → usa tus 15s de tempo de ventaja para rotar PRIMERO y tomar bolsillo de flanqueo sin visión (Akali W / Yone E+R / Yasuo R sobre engage aliado).' },
      { time: 'T - 05s', phase: 'Ejecución de Condición de Victoria', detail: 'Nunca entres el 1.º de frente salvo Yone con Jak\'Sho/DD: entra en segunda oleada (1.5s después de que salten los CC puntuales enemigos) directo sobre el ADC/Mago rival.' }
    ]
  }
};

// Archetype Profiles for the 5v5 Enemy Composition Mathematical Optimizer
export const ENEMY_ARCHETYPES = {
  // Tanks & Armor Stackers
  Malphite: { dmg: 'AP', role: 'Tank', cc: 3, heal: 1, tank: 3 },
  Ornn: { dmg: 'AP', role: 'Tank', cc: 3, heal: 0, tank: 3 },
  Sion: { dmg: 'AD', role: 'Tank', cc: 2, heal: 1, tank: 3 },
  Ksante: { dmg: 'AD', role: 'Tank', cc: 3, heal: 1, tank: 3 },
  Sejuani: { dmg: 'AP', role: 'Tank', cc: 3, heal: 0, tank: 3 },
  Zac: { dmg: 'AP', role: 'Tank', cc: 3, heal: 3, tank: 3 },
  DrMundo: { dmg: 'AD', role: 'Tank', cc: 0, heal: 3, tank: 3 },
  Leona: { dmg: 'AP', role: 'Tank', cc: 3, heal: 0, tank: 2 },
  Nautilus: { dmg: 'AP', role: 'Tank', cc: 3, heal: 0, tank: 2 },
  Rammus: { dmg: 'AP', role: 'Tank', cc: 3, heal: 0, tank: 3 },
  TahmKench: { dmg: 'AP', role: 'Tank', cc: 2, heal: 3, tank: 3 },
  // Bruisers & Healers
  Aatrox: { dmg: 'AD', role: 'Bruiser', cc: 2, heal: 3, tank: 2 },
  Renekton: { dmg: 'AD', role: 'Bruiser', cc: 2, heal: 2, tank: 2 },
  Jax: { dmg: 'MIX', role: 'Bruiser', cc: 2, heal: 1, tank: 2 },
  Darius: { dmg: 'AD', role: 'Bruiser', cc: 1, heal: 2, tank: 2 },
  Camille: { dmg: 'AD', role: 'Bruiser', cc: 2, heal: 1, tank: 2 },
  Fiora: { dmg: 'AD', role: 'Bruiser', cc: 1, heal: 3, tank: 1 },
  Irelia: { dmg: 'MIX', role: 'Bruiser', cc: 1, heal: 2, tank: 1 },
  Sylas: { dmg: 'AP', role: 'Bruiser', cc: 2, heal: 3, tank: 1 },
  Warwick: { dmg: 'MIX', role: 'Bruiser', cc: 2, heal: 3, tank: 2 },
  Briar: { dmg: 'AD', role: 'Bruiser', cc: 2, heal: 3, tank: 2 },
  Vi: { dmg: 'AD', role: 'Bruiser', cc: 3, heal: 0, tank: 2 },
  JarvanIV: { dmg: 'AD', role: 'Bruiser', cc: 2, heal: 0, tank: 2 },
  LeeSin: { dmg: 'AD', role: 'Bruiser', cc: 2, heal: 1, tank: 1 },
  Viego: { dmg: 'AD', role: 'Bruiser', cc: 1, heal: 2, tank: 1 },
  // Control Mages & AP Burst
  Lissandra: { dmg: 'AP', role: 'Mage', cc: 3, heal: 1, tank: 1 },
  Annie: { dmg: 'AP', role: 'Mage', cc: 3, heal: 0, tank: 0 },
  Malzahar: { dmg: 'AP', role: 'Mage', cc: 3, heal: 0, tank: 0 },
  Syndra: { dmg: 'AP', role: 'Mage', cc: 2, heal: 0, tank: 0 },
  Orianna: { dmg: 'AP', role: 'Mage', cc: 2, heal: 1, tank: 0 },
  Viktor: { dmg: 'AP', role: 'Mage', cc: 1, heal: 0, tank: 0 },
  Ahri: { dmg: 'AP', role: 'Mage', cc: 2, heal: 1, tank: 0 },
  Vex: { dmg: 'AP', role: 'Mage', cc: 3, heal: 0, tank: 0 },
  Azir: { dmg: 'AP', role: 'Mage', cc: 2, heal: 0, tank: 1 },
  Cassiopeia: { dmg: 'AP', role: 'Mage', cc: 2, heal: 2, tank: 1 },
  Swain: { dmg: 'AP', role: 'Mage', cc: 2, heal: 3, tank: 2 },
  Vladimir: { dmg: 'AP', role: 'Mage', cc: 0, heal: 3, tank: 1 },
  // Assassins
  Zed: { dmg: 'AD', role: 'Assassin', cc: 0, heal: 0, tank: 0 },
  Talon: { dmg: 'AD', role: 'Assassin', cc: 0, heal: 0, tank: 0 },
  Qiyana: { dmg: 'AD', role: 'Assassin', cc: 2, heal: 0, tank: 0 },
  Naafiri: { dmg: 'AD', role: 'Assassin', cc: 0, heal: 1, tank: 0 },
  Fizz: { dmg: 'AP', role: 'Assassin', cc: 1, heal: 0, tank: 0 },
  Evelynn: { dmg: 'AP', role: 'Assassin', cc: 1, heal: 1, tank: 0 },
  Katarina: { dmg: 'AP', role: 'Assassin', cc: 0, heal: 0, tank: 0 },
  Leblanc: { dmg: 'AP', role: 'Assassin', cc: 2, heal: 0, tank: 0 },
  // Enchanters & Supports
  Soraka: { dmg: 'AP', role: 'Enchanter', cc: 1, heal: 3, tank: 0 },
  Lulu: { dmg: 'AP', role: 'Enchanter', cc: 2, heal: 3, tank: 0 },
  Janna: { dmg: 'AP', role: 'Enchanter', cc: 2, heal: 3, tank: 0 },
  Karma: { dmg: 'AP', role: 'Enchanter', cc: 1, heal: 3, tank: 0 },
  Yuumi: { dmg: 'AP', role: 'Enchanter', cc: 1, heal: 3, tank: 0 },
  Thresh: { dmg: 'AP', role: 'Support', cc: 3, heal: 1, tank: 1 }
};
