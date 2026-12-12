// Universal Lolalytics-Backed 3-Mode Carry Engine (All LoL Champions)
// Produces 3 non-invented builds sourced strictly from LoLalytics (1Trick, with D+ fallback on low-sample matchups):
//   1. Mayor Winrate (lane)      -> summary.win from Lolalytics 1Trick
//   2. Más Común (comp)          -> summary.pick from Lolalytics 1Trick
//   3. Contra el Matchup (snow)  -> /lol/<champ>/vs/<enemy>/build/?tier=1trick (D+ fallback if <10 games)

import { ITEMS_DB, ENEMY_ARCHETYPES } from './lolMathData.mjs';
import { resolveSpell, resolveSpellsFlashOnF } from './opggClient.mjs';
import { getLolalyticsPairSync, getLolalyticsMatchupSync } from './lolalyticsClient.mjs';

const DD_VER = '16.23.1';
const RUNE_IMG_BASE = 'https://ddragon.leagueoflegends.com/cdn/img/';

// ============================================================================
// 1. UNIVERSAL ITEM RESOLVER (Curated IDs + Live Data Dragon 16.23.1 Fallback)
// ============================================================================
const EXTENDED_ITEMS = {
  // Starters & Components
  dblade: { id: '1055', name: 'Espada de Doran', gold: 450, stats: '+10 AD · +80 HP · +3% Robo de vida' },
  dshield: { id: '1054', name: 'Escudo de Doran', gold: 450, stats: '+110 HP · Regeneración anti-poke' },
  dring: { id: '1056', name: 'Sortija de Doran', gold: 400, stats: '+18 AP · +90 HP · Sustain de maná/HP' },
  dbow: { id: '1086', name: 'Arco de Doran', gold: 400, stats: '+7 AD · +15% AS · +1.5% Omnivamp' },
  darkseal: { id: '1082', name: 'El Sello de la Oscuridad', gold: 350, stats: '+15 AP · +50 HP · Gloria acumulable' },
  jg_scorch: { id: '1101', name: 'Cachorro de Rasgafuegos', gold: 450, fallbacks: ['1102', '1103'], stats: 'Compañero de jungla · Daño y slow extra' },
  jg_gust: { id: '1102', name: 'Cría de Trotabrisas', gold: 450, fallbacks: ['1101', '1103'], stats: 'Compañero de jungla · +MS por maleza y ganks' },
  jg_moss: { id: '1103', name: 'Retoño de Pisamusgo', gold: 450, fallbacks: ['1101', '1102'], stats: 'Compañero de jungla · Escudo + Tenacidad' },
  atlas: { id: '3865', name: 'Mapamundi', gold: 400, fallbacks: ['1056'], stats: 'Objeto inicial de Support' },
  dirk: { id: '3134', name: 'Puñal Serrado', gold: 1000, fallbacks: ['1036'], stats: '+20 AD · +10 Letalidad (spike temprano)' },
  tiamat: { id: '3077', name: 'Tiamat', gold: 1200, fallbacks: ['1037'], stats: '+20 AD · Cleave + Activa Media Luna (reset AA)' },
  phage: { id: '3044', name: 'Bacteriófago', gold: 1100, fallbacks: ['1036'], stats: '+15 AD · +200 HP · Velocidad al golpear' },
  sheen: { id: '3057', name: 'Brillo', gold: 900, fallbacks: ['1052'], stats: '+10 AH · Hoja Encantada (+100% AD base)' },
  lostchapter: { id: '3802', name: 'Capítulo Perdido', gold: 1200, fallbacks: ['3145', '1026'], stats: '+40 AP · +300 Maná · +10 AH' },
  noonquiver: { id: '6670', name: 'Carcaj de Mediodía', gold: 1300, fallbacks: ['1037'], stats: '+25 AD · +20% Crítico' },
  recurve: { id: '1043', name: 'Arco Recurvado', gold: 700, fallbacks: ['1042'], stats: '+15% AS · +15 daño mágico on-hit' },
  slingshot: { id: '3144', name: 'Honda del Explorador', gold: 600, fallbacks: ['1042'], stats: '+20% AS · Daño extra de ráfaga' },
  vamp: { id: '1053', name: 'Cetro Vampírico', gold: 900, fallbacks: ['1036'], stats: '+15 AD · +7% Robo de vida' },
  pickaxe: { id: '1037', name: 'Picacha', gold: 875, stats: '+25 AD' },
  bfsword: { id: '1038', name: 'Espadón', gold: 1300, stats: '+40 AD' },
  longsword: { id: '1036', name: 'Espada Larga', gold: 350, stats: '+10 AD' },
  dagger: { id: '1042', name: 'Daga', gold: 250, stats: '+10% Velocidad de Ataque' },
  boots: { id: '1001', name: 'Botas', gold: 300, stats: '+25 Velocidad de Movimiento' },
  cloak: { id: '1018', name: 'Capa de Agilidad', gold: 600, stats: '+15% Crítico' },
  alternator: { id: '3145', name: 'Alternador Hextech', gold: 1100, stats: '+45 AP · Impacto relámpago' },
  blasting: { id: '1026', name: 'Varita Explosiva', gold: 850, stats: '+45 AP' },
  amptome: { id: '1052', name: 'Libro Amplificador', gold: 400, stats: '+20 AP' },
  exec: { id: '3123', name: 'El Llamado del Verdugo', gold: 800, stats: '+15 AD · 40% Heridas Graves' },
  oblivion: { id: '3916', name: 'Orbe del Olvido', gold: 800, stats: '+25 AP · 40% Heridas Graves' },
  bramble: { id: '3076', name: 'Vesta Espinosa', gold: 800, fallbacks: ['1031'], stats: '+30 Armadura · 40% Heridas Graves al recibir AA' },
  qss: { id: '3140', name: 'Fajín de Mercurio', gold: 1300, stats: '+30 MR · Limpia CC' },
  hexdrinker: { id: '3155', name: 'Sorbechizos', gold: 1300, fallbacks: ['3156'], stats: '+25 AD · +25 MR · Escudo anti-magia' },

  // Boots T2 / T3
  gluttonous: { id: '3008', name: 'Grebas Glotonas', gold: 1100, fallbacks: ['3168', '3006'], stats: '+45 MS · +4% Omnivamp (+0.6% por derribo hasta 10%)' },
  immortalpath: { id: '3168', name: 'Camino Inmortal', gold: 1100, fallbacks: ['3008'], stats: '+45 MS · +4%–10% Omnivamp · +4% Daño (>50% HP) / +12% Curación (<50% HP)' },
  berserkers: { id: '3006', name: 'Grebas del Berserker', gold: 1100, stats: '+30% AS · +45 MS' },
  gunmetal: { id: '3172', name: 'Grebas de Armacero', gold: 1100, fallbacks: ['3006'], stats: '+45% AS · +5% Lifesteal · +45 MS' },
  sorcs: { id: '3020', name: 'Botas del Hechicero', gold: 1100, stats: '+12 Penetración Mágica · +45 MS' },
  spellslingers: { id: '3175', name: 'Zapatos de Lanzahechizos', gold: 1100, fallbacks: ['3020'], stats: '+20 MPen plana · +8% MPen · +45 MS' },
  lucidity: { id: '3158', name: 'Botas Jonias de la Lucidez', gold: 900, fallbacks: ['3171', '3020'], stats: '+10 AH · +10 Summoner Haste · +45 MS' },
  steelcaps: { id: '3047', name: 'Punteras de Acero Revestidas', gold: 1200, fallbacks: ['3174'], stats: '+25 Armadura · Reduce daño de autoataques' },
  mercs: { id: '3111', name: 'Botas de Mercurio', gold: 1250, fallbacks: ['3173'], stats: '+20 MR · +30% Tenacidad' },
  swifties: { id: '3009', name: 'Botas de Rapidez', gold: 1000, fallbacks: ['3006'], stats: '+55 MS · Resistencia a ralentizaciones' },

  // On-Hit / Crit / ADC
  bork: { id: '3153', name: 'Espada del Rey Arruinado', gold: 3200, stats: '+40 AD · +25% AS · +10% Lifesteal · %HP on-hit' },
  kraken: { id: '6672', name: 'Matakrakens', gold: 3000, stats: '+45 AD · +40% AS · +4% MS · Ráfaga cada 3er golpe' },
  guinsoo: { id: '3124', name: 'Espadafuria de Guinsoo', gold: 3000, fallbacks: ['3091', '6672'], stats: '+30 AD · +30 AP · +25% AS · Doble golpe fantasma on-hit' },
  terminus: { id: '3302', name: 'Terminus', gold: 3000, fallbacks: ['3036', '3091'], stats: '+30 AD · +35% AS · On-hit + Pen Armadura/MR + Arm/MR por stacks' },
  wits: { id: '3091', name: 'Al Filo de la Cordura', gold: 2800, stats: '+50% AS · +45 MR · +20% Tenacidad · On-hit mágico' },
  yuntal: { id: '3032', name: 'Flechas Salvajes de Yun Tal', gold: 3000, stats: '+50 AD · +45% AS · Crit escalable' },
  ie: { id: '3031', name: 'Filo del Infinito', gold: 3500, stats: '+75 AD · +25% Crit · +30% Daño Crítico' },
  shieldbow: { id: '6673', name: 'Arcoescudo Inmortal', gold: 3000, stats: '+55 AD · +25% Crit · Escudo Salvavidas' },
  collector: { id: '6676', name: 'El Coleccionista', gold: 3000, stats: '+50 AD · +10 Letalidad · +25% Crit · Ejecución <5% HP' },
  hexoptics: { id: '2523', name: 'Hexóptica C44', gold: 2800, fallbacks: ['3094', '3031'], stats: '+55 AD · +25% Crit · +10% Daño por distancia' },
  ldr: { id: '3036', name: 'Recuerdos de Lord Dominik', gold: 3300, stats: '+35 AD · +25% Crit · +35% Pen Armadura + +15% daño vs HP' },
  mortal: { id: '3033', name: 'Recordatorio Mortal', gold: 3000, stats: '+35 AD · +25% Crit · +30% Pen · 40% Cortacuras' },
  pd: { id: '3046', name: 'Bailarín Espectral', gold: 2650, stats: '+65% AS · +25% Crit · +10% MS' },
  rfc: { id: '3094', name: 'Cañón de Fuego Rápido', gold: 2650, fallbacks: ['3046'], stats: '+35% AS · +25% Crit · +150 Rango Energizado' },
  runaan: { id: '3085', name: 'Huracán de Runaan', gold: 2650, fallbacks: ['3046'], stats: '+40% AS · +25% Crit · Proyectiles múltiples' },
  navori: { id: '6675', name: 'Cuchilla Rauda de Navori', gold: 2650, fallbacks: ['3046'], stats: '+40% AS · +25% Crit · Reduce CD básico al impactar' },
  essence: { id: '3508', name: 'Saqueador de Esencias', gold: 3050, fallbacks: ['6676', '3031'], stats: '+50 AD · +20 AH · +25% Crit · Hoja Encantada' },
  bt: { id: '3072', name: 'La Sanguinaria', gold: 3400, stats: '+80 AD · +15% Robo de vida · Escudo de sobrecuración' },

  // Raidboss / Riven All-Rounder / Bruiser / Reset / Omnivamp / Lethality
  endless: { id: '2517', name: 'Hambre Infinita', gold: 3100, fallbacks: ['6333', '3074'], stats: '+65 AD · +5% Omnivamp · +20% Tenacidad · +AH por AD · Omnivamp en derribos' },
  hubris: { id: '6697', name: 'Arrogancia', gold: 2800, stats: '+60 AD · +18 Letalidad · AD infinito acumulable tras bajas' },
  eclipse: { id: '6692', name: 'Eclipse', gold: 2900, fallbacks: ['6697', '6333'], stats: '+60 AD · +15 AH · %HP daño + Escudo cada 6s en trades' },
  sundered: { id: '6610', name: 'Cielo Desgarrado', gold: 3100, fallbacks: ['3078', '3071'], stats: '+40 AD · +400 HP · +10 AH · Crítico + Curación por target' },
  trinity: { id: '3078', name: 'Fuerza de la Trinidad', gold: 3333, fallbacks: ['6631', '6610'], stats: '+36 AD · +30% AS · +333 HP · +15 AH · 200% Hoja Encantada' },
  stride: { id: '6631', name: 'Rompeavances', gold: 3300, fallbacks: ['3074', '3078'], stats: '+40 AD · +25% AS · +450 HP · Activa Slow AoE + MS' },
  ravenous: { id: '3074', name: 'Hidra Voraz', gold: 3300, fallbacks: ['3153', '6631'], stats: '+65 AD · +15 AH · +12% Robo de Vida · Activa Media Luna AoE' },
  profane: { id: '6698', name: 'Hidra Profana', gold: 3200, fallbacks: ['6697', '3074'], stats: '+55 AD · +18 Letalidad · +15 AH · Activa de ejecución AoE' },
  titanic: { id: '3748', name: 'Hidra Titánica', gold: 3300, fallbacks: ['3053', '6631'], stats: '+40 AD · +600 HP · Reset AA + Daño %HP máx on-hit' },
  cleaver: { id: '3071', name: 'Cuchilla Oscura', gold: 3000, fallbacks: ['3036'], stats: '+40 AD · +400 HP · +20 AH · Reduce hasta 30% Armadura enemiga' },
  shojin: { id: '3161', name: 'Lanza de Shojin', gold: 3100, fallbacks: ['3071', '6610'], stats: '+45 AD · +450 HP · +25 Basic AH · +12% Daño de habilidades' },
  sterak: { id: '3053', name: 'Guantelete de Sterak', gold: 3200, fallbacks: ['6333', '6665'], stats: '+400 HP · +45% AD Base · Escudo masivo + +20% Tenacidad' },
  dd: { id: '6333', name: 'Danza de la Muerte', gold: 3300, stats: '+60 AD · +50 Armadura · +15 AH · 30% diferido + Cura reset en baja' },
  maw: { id: '3156', name: 'Fauces de Malmortius', gold: 3100, fallbacks: ['2504'], stats: '+60 AD · +40 MR · +15 AH · Escudo anti-AP + +10% Omnivamp' },
  ga: { id: '3026', name: 'Ángel Guardián', gold: 3200, stats: '+55 AD · +45 Armadura · Renacimiento' },
  youmuu: { id: '3142', name: 'Espada Fantasma de Youmuu', gold: 2800, fallbacks: ['6697'], stats: '+55 AD · +18 Letalidad · +4% MS · Activa de caza' },
  opportunity: { id: '6701', name: 'Oportunidades', gold: 2700, fallbacks: ['3142', '6697'], stats: '+55 AD · +15 Letalidad · Burst al entrar + Reset MS al matar' },
  serylda: { id: '6694', name: 'Rencor de Serylda', gold: 3000, fallbacks: ['3036'], stats: '+45 AD · +35% Penetración Armadura · +15 AH · Slow <50% HP' },
  edgeofnight: { id: '3814', name: 'Filo de la Noche', gold: 3000, fallbacks: ['6697'], stats: '+50 AD · +250 HP · +15 Letalidad · Escudo anti-hechizo' },
  axiom: { id: '6696', name: 'Arco Axiomático', gold: 3000, fallbacks: ['6697'], stats: '+55 AD · +18 Letalidad · +20 AH · Devuelve CD de R en derribo' },
  chempunk: { id: '6609', name: 'Sierraespada Quimpunk', gold: 3100, fallbacks: ['3033'], stats: '+45 AD · +450 HP · +15 AH · 40% Heridas Graves' },
  mercurial: { id: '3139', name: 'Cimitarra Mercurial', gold: 3200, stats: '+40 AD · +40 MR · +10% Lifesteal · Limpia CC' },

  // AP / Omnivamp / Pen / Reset / Raidboss AP
  gunblade: { id: '3146', name: 'Sablepistola Hextech', gold: 3000, stats: 'AD+AP Híbrido · +10% Omnivamp · Activa Relámpago + Slow' },
  riftmaker: { id: '4633', name: 'Agrietador', gold: 3100, fallbacks: ['3146', '6653'], stats: '+70 AP · +350 HP · +15 AH · +8% Daño + 10% Omnivamp en combate' },
  shadowflame: { id: '4645', name: 'Lumbría', gold: 3200, stats: '+110 AP · +15 MPen plana · Críticos mágicos <40% HP' },
  stormsurge: { id: '4646', name: 'Descarga Tormentosa', gold: 2800, stats: '+90 AP · +15 MPen · +6% MS · Descarga AoE' },
  voidstaff: { id: '3135', name: 'Báculo del Vacío', gold: 3000, stats: '+95 AP · +40% Penetración Mágica' },
  zhonya: { id: '3157', name: 'Reloj de Arena de Zhonya', gold: 3250, stats: '+105 AP · +50 Armadura · Estasis 2.5s' },
  rabadon: { id: '3089', name: 'Sombrero Mortífero de Rabadon', gold: 3500, stats: '+130 AP · +30% AP Total' },
  liandry: { id: '6653', name: 'El Tormento de Liandry', gold: 3000, stats: '+70 AP · +300 HP · Quemadura %HP + +6% daño' },
  lichbane: { id: '3100', name: 'Maldición del Liche', gold: 2900, stats: '+100 AP · +10 AH · +6% MS · Hoja Encantada' },
  rocketbelt: { id: '3152', name: 'Cinturón Cohete Hextech', gold: 2650, fallbacks: ['4646', '3100'], stats: '+70 AP · +300 HP · +20 AH · Dash + descarga de proyectiles' },
  nashor: { id: '3115', name: 'Diente de Nashor', gold: 2900, fallbacks: ['3100'], stats: '+80 AP · +50% AS · +15 AH · On-hit mágico' },
  luden: { id: '6655', name: 'Eco de Luden', gold: 2850, fallbacks: ['2503', '4646'], stats: '+100 AP · +600 Maná · +10 AH · Disparo burst' },
  blackfire: { id: '2503', name: 'Antorcha de Fuegoscuro', gold: 2800, fallbacks: ['6655', '6653'], stats: '+80 AP · +600 Maná · +20 AH · Quemadura + %AP por objetivo' },
  malignance: { id: '3118', name: 'Maldad', gold: 2700, fallbacks: ['6655'], stats: '+85 AP · +600 Maná · +20 Ultimate Haste · Reduce MR bajo R' },
  archangel: { id: '3003', name: 'Báculo del Arcángel', gold: 2900, fallbacks: ['6655'], stats: '+70 AP · +600 Maná · +25 AH · Escudo salvavidas Serafín' },
  cosmic: { id: '4629', name: 'Impulso Cósmico', gold: 3000, fallbacks: ['3100'], stats: '+70 AP · +350 HP · +25 AH · +4% MS + kiting' },
  rylai: { id: '3116', name: 'Cetro de Cristal de Rylai', gold: 2600, fallbacks: ['6653'], stats: '+65 AP · +400 HP · 30% Slow constante en hechizos' },
  morello: { id: '3165', name: 'Morellonomicón', gold: 2850, stats: '+75 AP · +350 HP · +15 AH · 40% Cortacuras' },
  banshee: { id: '3102', name: 'Velo de la Banshee', gold: 3000, stats: '+105 AP · +40 MR · Escudo anti-hechizo' },
  mejai: { id: '3041', name: 'Robaalmas de Mejai', gold: 1500, stats: '+20 AP · +100 HP · Hasta +145 AP + 10% MS por resets' },

  // Tank / Raidboss Frontline / Support / Season 26 Carries
  overlord: { id: '2501', name: 'Cota Sangrienta del Soberano', gold: 3300, fallbacks: ['3748', '3053'], stats: '+40 AD · +550 HP · AD extra según HP bonus' },
  fiendhunter: { id: '2512', name: 'Proyectiles Cazademonios', gold: 2650, fallbacks: ['3046', '3094'], stats: '+45% AS · +25% Crit · +4% MS · +30 Ultimate Haste' },
  bastionbreaker: { id: '2520', name: 'Rompebastiones', gold: 3000, fallbacks: ['6697', '6701'], stats: '+55 AD · +18 Letalidad · +15 AH · Daño extra verdadero' },
  jaksho: { id: '6665', name: "Jak'Sho, el Proteico", gold: 3200, stats: '+350 HP · +45 Arm · +45 MR · +30% Resistencias' },
  kaenic: { id: '2504', name: 'Rukerno Kaénico', gold: 2900, stats: '+400 HP · +80 MR · Escudo mágico 18% HP máx' },
  randuin: { id: '3143', name: 'Presagio de Randuin', gold: 2700, stats: '+350 HP · +75 Arm · -30% Daño Crítico' },
  thornmail: { id: '3075', name: 'Cota de Espinas', gold: 2450, fallbacks: ['3143'], stats: '+150 HP · +75 Arm · 40% Cortacuras al recibir golpes' },
  sunfire: { id: '3068', name: 'Égida de Fuego Solar', gold: 2700, fallbacks: ['6664'], stats: '+350 HP · +50 Arm · Quemadura AoE' },
  iceborn: { id: '6662', name: 'Guantelete del Hijo del Hielo', gold: 2900, fallbacks: ['3068'], stats: '+300 HP · +50 Arm · +15 AH · Slow Hoja Encantada' },
  visage: { id: '3065', name: 'Apariencia Espiritual', gold: 2700, fallbacks: ['2504'], stats: '+400 HP · +50 MR · +25% Curaciones y Escudos recibidos' },
  heartsteel: { id: '3084', name: 'Corazón de Acero', gold: 3000, fallbacks: ['6665'], stats: '+900 HP · Golpe colosal + HP infinito acumulable' },
  unending: { id: '2502', name: 'Desesperación Eterna', gold: 2800, fallbacks: ['6665'], stats: '+400 HP · +25 Arm · +25 MR · Drenaje AoE curativo Raidboss' },
  locket: { id: '3190', name: 'Relicario de los Solari de Hierro', gold: 2200, fallbacks: ['6665'], stats: '+200 HP · +25 Arm/MR · Activa escudo AoE de equipo' },
  moonstone: { id: '6617', name: 'Renovador de Piedra Lunar', gold: 2200, fallbacks: ['3107', '3504'], stats: '+25 AP · +200 HP · +20 AH · Encadena curaciones y escudos' },
  staffwater: { id: '6616', name: 'Báculo de Agua Fluyente', gold: 2250, fallbacks: ['3504', '3107'], stats: '+35 AP · +10% Curación/Escudos · +45 AP y MS al curar/escudar' },
  ardent: { id: '3504', name: 'Pebetero Ardiente', gold: 2200, fallbacks: ['3165'], stats: '+45 AP · +10% Poder Curación/Escudos · Buff AS/On-hit aliado' },
  redemption: { id: '3107', name: 'Redención', gold: 2300, fallbacks: ['3190'], stats: '+200 HP · +10% Curación/Escudos · Curación AoE global' },

  // Common Lolalytics 1Trick / Diamond+ items
  voltaic: { id: '6699', name: 'Cicloespada Voltaica', gold: 2900, stats: '+55 AD · +18 Letalidad · +15 AH · Ralentización + ráfaga cargada' },
  stormrazor: { id: '3095', name: 'Filo de la Tormenta', gold: 3100, stats: '+50 AD · +25% AS · +25% Crit · Energía + velocidad al golpear' },
  statikk: { id: '3087', name: 'Navaja de Statikk', gold: 2700, stats: '+45 AD · +30% AS · +4% MS · Rayo en cadena para waveclear' },
  umbral: { id: '3179', name: 'Espada de la Penumbra', gold: 2600, stats: '+50 AD · +15 Letalidad · +15 AH · Limpia visión enemiga al instante' },
  serpent: { id: '6695', name: 'Colmillo de Serpiente', gold: 2500, stats: '+55 AD · +15 Letalidad · Reduce un 50% todos los escudos rivales' },
  cryptbloom: { id: '3137', name: 'Criptorretoño', gold: 2850, stats: '+60 AP · +30% Penetración Mágica · +15 AH · Cura AoE en derribos' },
  roa: { id: '6657', name: 'Vara de las Edades', gold: 2600, stats: '+45 AP · +350 HP · +400 Maná · Escala HP/Maná/AP cada minuto' },
  frozenheart: { id: '3110', name: 'Corazón de Hielo', gold: 2500, stats: '+75 Armadura · +400 Maná · +20 AH · Reduce AS rival en área' },
  zeke: { id: '3050', name: 'Convergencia de Zeke', gold: 2200, stats: '+300 HP · +25 Arm · +25 MR · Tormenta congelante tras lanzar R' },
  knightsvow: { id: '3109', name: 'Promesa del Caballero', gold: 2200, stats: '+200 HP · +40 Arm · Redirige daño del carry aliado y te cura' },
  mikael: { id: '3222', name: 'Bendición de Mikael', gold: 2300, stats: '+250 HP · +12% Curación/Escudos · Limpia CC de tu carry aliado' },
  dreammaker: { id: '3870', name: 'Tejesueños', gold: 400, stats: 'Evolución Support · Añade daño y mitigación al curar/escudar' },
  celestial: { id: '3869', name: 'Oposición Celestial', gold: 400, stats: 'Evolución Support · Escudo anti-burst + ralentización AoE' },
  zazzak: { id: '3871', name: 'Espina Dimensional de Zaz\'Zak', gold: 400, stats: 'Evolución Support · Explosión %HP mágica con habilidades' },
  solstice: { id: '3876', name: 'Trineo del Solsticio', gold: 400, stats: 'Evolución Support · Curación y +MS para ti y tu aliado tras CC' },
  bloodsong: { id: '3877', name: 'Canción de Sangre', gold: 400, stats: 'Evolución Support · Marca Hoja Encantada (+daño recibido al rival)' },
  trailblazer: { id: '3002', name: 'Abrecaminos', gold: 2500, stats: '+250 HP · +40 Armadura · +4% MS · Estela de velocidad para tu equipo' },
  symbiotic: { id: '3010', name: 'Botas Simbióticas', gold: 900, stats: '+40 MS · Recall mejorado y movilidad alta por mapa' },
  synchronized: { id: '3013', name: 'Botas Sincronizadas', gold: 900, stats: '+45 MS fuera de combate · +Recall rápido para roaming' },
  fatedashes: { id: '2508', name: 'Cenizas Predestinadas', gold: 900, stats: '+30 AP · Quemadura mágica temprana en oleada/jungla' },
  potion: { id: '2003', name: 'Poción de Vida', gold: 50, stats: 'Restaura 120 HP en 15s' },
  refillable: { id: '2031', name: 'Poción Reutilizable', gold: 150, stats: '2 cargas que se recargan en base (100 HP c/u)' }
};

const ID_TO_ITEM_KEY = {};
for (const [k, v] of Object.entries(ITEMS_DB)) {
  if (v?.id) ID_TO_ITEM_KEY[String(v.id)] = k;
}
for (const [k, v] of Object.entries(EXTENDED_ITEMS)) {
  if (v?.id) ID_TO_ITEM_KEY[String(v.id)] = k;
}

export function resolveUniversalItem(keyOrId, itemCatalog = {}, ddragonVersion = DD_VER) {
  const strArg = String(keyOrId ?? '');
  const isNumId = /^\d+$/.test(strArg);
  const mappedKey = isNumId ? ID_TO_ITEM_KEY[strArg] : strArg;
  const base = mappedKey ? (EXTENDED_ITEMS[mappedKey] || ITEMS_DB[mappedKey]) : null;

  if (isNumId) {
    const catEntry = itemCatalog?.[strArg];
    if (catEntry || base) {
      return {
        id: strArg,
        name: catEntry?.nameEs || base?.name || catEntry?.nameEn || `Item ${strArg}`,
        en: catEntry?.nameEn || base?.en || base?.name || `Item ${strArg}`,
        gold: catEntry?.gold || base?.gold || 0,
        icon: catEntry?.icon || `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/${strArg}.png`,
        stats: base?.stats || catEntry?.plaintext || ''
      };
    }
  }

  if (!base) {
    return ITEMS_DB.ie;
  }
  const hasCatalog = itemCatalog && Object.keys(itemCatalog).length > 50;
  const candidateIds = [base.id, ...(Array.isArray(base.fallbacks) ? base.fallbacks : [])].map(String);
  let chosenId = String(base.id);
  let catEntry = itemCatalog?.[chosenId];

  if (hasCatalog) {
    for (const cid of candidateIds) {
      if (itemCatalog[cid]) {
        chosenId = cid;
        catEntry = itemCatalog[cid];
        break;
      }
    }
  }

  return {
    id: chosenId,
    name: catEntry?.nameEs || base.name || catEntry?.nameEn || `Item ${chosenId}`,
    en: catEntry?.nameEn || base.en || base.name,
    gold: catEntry?.gold || base.gold || 0,
    icon: catEntry?.icon || `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/${chosenId}.png`,
    stats: base.stats || catEntry?.plaintext || ''
  };
}

// ============================================================================
// 2. HIGH-RISK HIGH-REWARD CARRY RUNES (16.23.1 IDs)
//    - Amarillas (Precisión): SIEMPRE Triunfo (9111) + Celeridad/AS (9104) + Corte (8017)
//    - Rojas (Dominación): SIEMPRE Impacto Súbito (8143) + Cazador de Tesoros / Oro (8135)
//    - Fragmentos: SIEMPRE Daño (+9) · Daño (+9) · Vida escalable (5001) o Salud Plana (5011)
// ============================================================================
const RUNE_SETS = {
  pta_carry: {
    keystoneName: 'Estrategia Ofensiva',
    keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/PressTheAttack/PressTheAttack.png`,
    primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
    subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
    primaryStyleId: 8000,
    subStyleId: 8100,
    selectedPerkIds: [8005, 9111, 9104, 8017, 8143, 8135, 5008, 5008, 5001],
    shortSubLabel: 'Triunfo · Celeridad (AS) · Corte | Impacto Súbito + Tesoros',
    summary: 'Estrategia Ofensiva + Triunfo + Leyenda: Celeridad (+AS) + Corte | Impacto Súbito + Cazador de Tesoros (Oro) · Frag: Daño · Daño · Vida escalable'
  },
  lt_carry: {
    keystoneName: 'Cadencia Letal',
    keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/LethalTempo/LethalTempoTemp.png`,
    primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
    subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
    primaryStyleId: 8000,
    subStyleId: 8100,
    selectedPerkIds: [8008, 9111, 9104, 8017, 8143, 8135, 5008, 5008, 5001],
    shortSubLabel: 'Triunfo · Celeridad (AS) · Corte | Impacto Súbito + Tesoros',
    summary: 'Cadencia Letal + Triunfo + Leyenda: Celeridad (+AS) + Corte | Impacto Súbito + Cazador de Tesoros (Oro) · Frag: Daño · Daño · Vida escalable'
  },
  conq_carry: {
    keystoneName: 'Conquistador',
    keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/Conqueror/Conqueror.png`,
    primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
    subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
    primaryStyleId: 8000,
    subStyleId: 8100,
    selectedPerkIds: [8010, 9111, 9104, 8017, 8143, 8135, 5008, 5008, 5001],
    shortSubLabel: 'Triunfo · Celeridad (AS) · Corte | Impacto Súbito + Tesoros',
    summary: 'Conquistador + Triunfo + Leyenda: Celeridad (+AS) + Corte | Impacto Súbito + Cazador de Tesoros (Oro) · Frag: Daño · Daño · Vida escalable'
  },
  conq_haste_carry: {
    keystoneName: 'Conquistador',
    keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/Conqueror/Conqueror.png`,
    primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
    subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
    primaryStyleId: 8000,
    subStyleId: 8100,
    selectedPerkIds: [8010, 9111, 9105, 8017, 8143, 8135, 5008, 5008, 5001],
    shortSubLabel: 'Triunfo · Aceleración (AH) · Corte | Impacto Súbito + Tesoros',
    summary: 'Conquistador + Triunfo + Leyenda: Aceleración (+AH AD Caster) + Corte | Impacto Súbito + Cazador de Tesoros (Oro) · Frag: Daño · Daño · Vida escalable'
  },
  conq_bloodline_carry: {
    keystoneName: 'Conquistador',
    keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Precision/Conqueror/Conqueror.png`,
    primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
    subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
    primaryStyleId: 8000,
    subStyleId: 8100,
    selectedPerkIds: [8010, 9111, 9103, 8017, 8143, 8135, 5008, 5008, 5001],
    shortSubLabel: 'Triunfo · Linaje (Robo) · Corte | Impacto Súbito + Tesoros',
    summary: 'Conquistador + Triunfo + Leyenda: Linaje (+Robo de vida) + Corte | Impacto Súbito + Cazador de Tesoros (Oro) · Frag: Daño · Daño · Vida escalable'
  },
  elec_carry: {
    keystoneName: 'Electrocutar',
    keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Domination/Electrocute/Electrocute.png`,
    primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
    subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
    primaryStyleId: 8100,
    subStyleId: 8000,
    selectedPerkIds: [8112, 8143, 8140, 8135, 9111, 8017, 5008, 5008, 5001],
    shortSubLabel: 'Impacto Súbito · Rec. Macabros · Tesoros | Triunfo + Corte',
    summary: 'Electrocutar + Impacto Súbito + Recuerdos Macabros + Cazador de Tesoros (Oro) | Triunfo + Corte · Frag: Daño · Daño · Vida escalable'
  },
  hob_carry: {
    keystoneName: 'Lluvia de Espadas',
    keystoneIcon: `${RUNE_IMG_BASE}perk-images/Styles/Domination/HailOfBlades/HailOfBlades.png`,
    primaryStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
    subStyleIcon: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
    primaryStyleId: 8100,
    subStyleId: 8000,
    selectedPerkIds: [9923, 8143, 8140, 8135, 9111, 8017, 5008, 5008, 5001],
    shortSubLabel: 'HoB · Impacto Súbito · Tesoros | Triunfo + Corte',
    summary: 'Lluvia de Espadas + Impacto Súbito + Recuerdos Macabros + Cazador de Tesoros (Oro) | Triunfo + Corte · Frag: Daño · Daño · Vida escalable'
  }
};

function customizeRunePayload(baseKey, champName, labelSuffix = 'Carry 1v9') {
  const base = RUNE_SETS[baseKey] || RUNE_SETS.conq_carry;
  return {
    name: `[MAVA COACH] ${champName} · ${labelSuffix}`,
    keystoneName: base.keystoneName,
    shortSubLabel: base.shortSubLabel,
    keystoneIcon: base.keystoneIcon,
    primaryStyleIcon: base.primaryStyleIcon,
    subStyleIcon: base.subStyleIcon,
    primaryStyleId: base.primaryStyleId,
    subStyleId: base.subStyleId,
    selectedPerkIds: [...base.selectedPerkIds],
    summary: base.summary
  };
}

// ============================================================================
// 3. ARCHETYPE BLUEPRINTS + SIGNATURE CHAMPIONS (SINGLE HIGH-CARRY BUILD)
// ============================================================================
const ARCHETYPE_BLUEPRINTS = {
  kraken_crit_carry: {
    label: 'Kraken + 100% Crítico 1v9',
    dmg: 'AD',
    starter: 'dblade',
    core: ['kraken', 'gluttonous', 'collector', 'ie', 'ldr', 'shieldbow'],
    tag: '⚡ MATAKRAKENS + 100% CRÍTICO (LÍNEA + CARRY 1v9)',
    desc: 'Matakrakens para abusar en línea + El Coleccionista + Filo del Infinito + Lord Dominik + Arcoescudo Inmortal (100% Crítico + Penetración + Escudo).',
    runes: 'pta_carry',
    superItems: ['kraken', 'collector', 'ie', 'ldr', 'shieldbow', 'bt'],
    superTitle: '★ Vender Botas → La Sanguinaria (100% Crit + Robo de Vida)',
    superDesc: 'Conserva 100% Crítico + Matakrakens + Penetración y sustituye botas por La Sanguinaria (+80 AD + 15% Robo de vida + Escudo) al Min 40+.',
    backs: [
      { name: '★ Carcaj de Mediodía (1,300G)', gold: 1300, items: ['noonquiver'], scoreLane: 486, desc: '+25 AD + 20% Crítico para acelerar Coleccionista / Filo.' },
      { name: '★ Honda + Espada Larga + Botas (1,250G)', gold: 1250, items: ['slingshot', 'longsword', 'boots'], scoreLane: 472, desc: 'Piezas directas de Matakrakens + movilidad para dominar trades tempranos.' },
      { name: 'Picacha + Botas (1,175G)', gold: 1175, items: ['pickaxe', 'boots'], scoreLane: 440, desc: '+25 AD + +25 MS para presionar y esquivar skillshots.' }
    ],
    skillMax: 'Q > E > W'
  },
  onhit_shred: {
    label: 'AD On-Hit + Resets (Arco Recurvado → BORK · Kraken · Terminus · DD · Hambre)',
    dmg: 'AD',
    starter: 'dblade',
    core: ['bork', 'gluttonous', 'kraken', 'terminus', 'dd', 'endless'],
    tag: '⚡ ON-HIT + RESETS (ESPADA DEL REY + MATAKRAKENS + TERMINUS + DD + HAMBRE)',
    desc: 'Arco Recurvado en 1.er back → Espada del Rey Arruinado + Matakrakens + Terminus + Danza de la Muerte + Hambre Infinita (Omnivamp + Tenacidad) para derretir 1v9.',
    runes: 'lt_carry',
    superItems: ['bork', 'kraken', 'terminus', 'dd', 'endless', 'guinsoo'],
    superTitle: '★ Vender Botas → Guinsoo / Al Filo de la Cordura (DPS Infinito)',
    superDesc: 'Conserva Espada del Rey + Matakrakens + Terminus + Danza de la Muerte + Hambre Infinita y suma Guinsoo al Min 40+.',
    backs: [
      { name: '★ Arco Recurvado + Botas (1,000G)', gold: 1000, items: ['recurve', 'boots'], scoreLane: 492, desc: 'Primer back prioritario: +15% AS + daño on-hit hacia Espada del Rey.' },
      { name: '★ Arco Recurvado + Espada Larga + Daga (1,300G)', gold: 1300, items: ['recurve', 'longsword', 'dagger'], scoreLane: 478, desc: '+15% AS + 10 AD + velocidad de ataque directa.' },
      { name: 'Cetro Vampírico + Arco Recurvado (1,600G)', gold: 1600, items: ['vamp', 'recurve'], scoreLane: 462, desc: 'Sustain + on-hit para dominar trades largos.' }
    ],
    skillMax: 'Q > E > W'
  },
  hypercarry_crit: {
    label: 'Hypercarry Crit + AS (Yun Tal · Bailarín · IE · LDR · Arcoescudo)',
    dmg: 'AD',
    starter: 'dblade',
    core: ['yuntal', 'gluttonous', 'pd', 'ie', 'ldr', 'shieldbow'],
    tag: '⚡ HYPERCARRY 100% CRIT + AS (YUN TAL + BAILARÍN + IE + LDR + ARCOESCUDO)',
    desc: 'Flechas Salvajes de Yun Tal + Bailarín Espectral (o Huracán) + Filo del Infinito + Lord Dominik + Arcoescudo Inmortal (100% Crítico + Escudo + Resets).',
    runes: 'lt_carry',
    superItems: ['yuntal', 'pd', 'ie', 'ldr', 'shieldbow', 'bt'],
    superTitle: '★ Vender Botas → La Sanguinaria (100% Crit + Robo de Vida)',
    superDesc: 'Conserva Yun Tal + Bailarín + IE + LDR + Arcoescudo y cambia botas por La Sanguinaria (+80 AD + Escudo).',
    backs: [
      { name: '★ Espadón (1,300G · Yun Tal)', gold: 1300, items: ['bfsword'], scoreLane: 494, desc: '+40 AD puro de primer back para acelerar Yun Tal al máximo.' },
      { name: '★ Honda + Espada Larga + Botas (1,250G)', gold: 1250, items: ['slingshot', 'longsword', 'boots'], scoreLane: 468, desc: 'Piezas de velocidad de ataque y movilidad tempranas.' },
      { name: 'Picacha + Daga + Botas (1,425G)', gold: 1425, items: ['pickaxe', 'dagger', 'boots'], scoreLane: 445, desc: 'Buen equilibrio de AD y kiting en fase de líneas.' }
    ],
    skillMax: 'Q > W > E'
  },
  skirmisher_raidboss: {
    label: 'AD Caster Bruiser (Eclipse · Cielo Desgarrado · Cuchilla · DD · Hambre)',
    dmg: 'AD',
    starter: 'dblade',
    core: ['eclipse', 'steelcaps', 'sundered', 'cleaver', 'dd', 'endless'],
    tag: '⚔️ AD CASTER BRUISER (ECLIPSE + CIELO DESGARRADO + CUCHILLA + DD + HAMBRE)',
    desc: 'Eclipse + Cielo Desgarrado + Cuchilla Oscura + Danza de la Muerte + Hambre Infinita (Omnivamp + Tenacidad + AH) para ganar duelos largos y peleas frontales.',
    runes: 'conq_haste_carry',
    superItems: ['eclipse', 'sundered', 'cleaver', 'dd', 'endless', 'maw'],
    superTitle: '★ Vender Botas → Fauces / Sterak (AD Caster Full Build)',
    superDesc: 'Conserva Eclipse + Cielo Desgarrado + Cuchilla Oscura + Danza de la Muerte + Hambre Infinita y suma Fauces al Min 40+.',
    backs: [
      { name: '★ Picacha + Espada Larga + Botas (1,525G)', gold: 1525, items: ['pickaxe', 'longsword', 'boots'], scoreLane: 488, desc: '+35 AD + movilidad directa hacia Eclipse.' },
      { name: '★ 2× Espada Larga + Botas (1,000G)', gold: 1000, items: ['longsword', 'longsword', 'boots'], scoreLane: 456, desc: '+20 AD + velocidad para forzar ventaja temprana hacia Eclipse / Cielo Desgarrado.' },
      { name: '★ Bacteriófago (1,100G)', gold: 1100, items: ['phage'], scoreLane: 432, desc: '+15 AD + 200 HP + MS al golpear para tradear largo en línea.' }
    ],
    skillMax: 'Q > E > W'
  },
  ad_caster_assassin: {
    label: 'AD Caster Asesino (Cielo Desgarrado · Eclipse · LDR · DD · Hambre)',
    dmg: 'AD',
    starter: 'dblade',
    core: ['sundered', 'gluttonous', 'eclipse', 'ldr', 'dd', 'endless'],
    tag: '💀 AD CASTER ASESINO (ELECTROCUTAR + CIELO DESGARRADO + ECLIPSE + LDR)',
    desc: 'Cielo Desgarrado (crítico garantizado) + Eclipse + Lord Dominik (% Pen) + Danza de la Muerte + Hambre Infinita (Omnivamp) para explotar carries con Electrocutar.',
    runes: 'elec_carry',
    superItems: ['sundered', 'eclipse', 'ldr', 'dd', 'endless', 'hubris'],
    superTitle: '★ Vender Botas → Arrogancia Full AD Caster Asesino',
    superDesc: 'Mantiene Cielo Desgarrado + Eclipse + LDR + Danza de la Muerte + Hambre Infinita y suma Arrogancia para snowball infinito.',
    backs: [
      { name: '★ Picacha + Espada Larga + Botas (1,525G)', gold: 1525, items: ['pickaxe', 'longsword', 'boots'], scoreLane: 492, desc: '+35 AD hacia Cielo Desgarrado + Eclipse.' },
      { name: '★ Bacteriófago + Espada Larga (1,450G)', gold: 1450, items: ['phage', 'longsword'], scoreLane: 472, desc: 'AD + HP + tempo para ganar trades cortos con Electrocutar.' },
      { name: '★ Puñal Serrado + Espada Larga (1,350G)', gold: 1350, items: ['dirk', 'longsword'], scoreLane: 455, desc: 'Ráfaga temprana letal en Nv.6.' }
    ],
    skillMax: 'Q > E > W'
  },
  ad_onhit_kata: {
    label: 'AD On-Hit Resets (Arco Recurvado → BORK · Kraken · Terminus · DD · Hambre)',
    dmg: 'AD',
    starter: 'dblade',
    core: ['bork', 'gluttonous', 'kraken', 'terminus', 'dd', 'endless'],
    tag: '⚡ AD ON-HIT TIPO KATA (ESPADA DEL REY + MATAKRAKENS + TERMINUS + DD + HAMBRE)',
    desc: 'Rush de Arco Recurvado → Espada del Rey Arruinado + Matakrakens + Terminus + Danza de la Muerte + Hambre Infinita para derretir con R + resets.',
    runes: 'conq_bloodline_carry',
    superItems: ['bork', 'kraken', 'terminus', 'dd', 'endless', 'gunblade'],
    superTitle: '★ Vender Botas → Sablepistola Hextech (Full 6 Ítems On-Hit)',
    superDesc: 'Conserva Espada del Rey + Matakrakens + Terminus + Danza de la Muerte + Hambre Infinita y cierra con Sablepistola Hextech sin botas.',
    backs: [
      { name: '★ Arco Recurvado + Botas (1,000G)', gold: 1000, items: ['recurve', 'boots'], scoreLane: 492, desc: 'Primer back prioritario: Arco Recurvado dispara tu daño on-hit de Q/E/R desde el minuto 5.' },
      { name: '★ Arco Recurvado + Espada Larga + Daga (1,300G)', gold: 1300, items: ['recurve', 'longsword', 'dagger'], scoreLane: 482, desc: 'Vel. de ataque + daño directo hacia Espada del Rey Arruinado.' },
      { name: '★ Cetro Vampírico + Arco Recurvado (1,600G)', gold: 1600, items: ['vamp', 'recurve'], scoreLane: 468, desc: 'Sustain + on-hit total para abusar en línea antes de terminar Espada del Rey.' }
    ],
    skillMax: 'Q > E > W'
  },
  ap_onhit_kata: {
    label: 'AP On-Hit Resets (Sablepistola · Pen/Def · Nashor · Rabadon/Vacío/Zhonya)',
    dmg: 'AP',
    starter: 'dring',
    core: ['gunblade', 'sorcs', 'nashor', 'rabadon', 'voidstaff', 'zhonya'],
    tag: '💀 AP ON-HIT KATA (SABLEPISTOLA + PEN + NASHOR + RABADON/VACÍO/ZHONYA)',
    desc: 'Sablepistola Hextech (+10% Omnivamp) + Botas Penetración (Mid) o Defensivas (otra línea) + Diente de Nashor + Rabadon / Báculo del Vacío / Zhonya / Banshee dinámicos.',
    runes: 'elec_carry',
    superItems: ['gunblade', 'nashor', 'rabadon', 'voidstaff', 'zhonya', 'shadowflame'],
    superTitle: '★ Vender Botas → Lumbría (Máximo Burst AP On-Hit)',
    superDesc: 'Sablepistola + Nashor + Rabadon + Báculo del Vacío + Zhonya + Lumbría al Min 40+.',
    backs: [
      { name: '★ Alternador Hextech + El Sello de la Oscuridad (1,450G)', gold: 1450, items: ['alternator', 'darkseal'], scoreLane: 490, desc: '+60 AP + Descarga eléctrica + cargas de Gloria temprano.' },
      { name: '★ Varita Explosiva + Libro (1,250G)', gold: 1250, items: ['blasting', 'amptome'], scoreLane: 462, desc: '+65 AP directo hacia Sablepistola Hextech.' },
      { name: 'Arco Recurvado + Varita Explosiva (1,550G)', gold: 1550, items: ['recurve', 'blasting'], scoreLane: 448, desc: 'Componentes directos hacia Diente de Nashor tras Sablepistola.' }
    ],
    skillMax: 'Q > E > W'
  },
  ap_assassin_skirmisher: {
    label: 'Asesino / Skirmisher AP (Liche · Pen/Def · Lumbría · Rabadon/Vacío/Zhonya)',
    dmg: 'AP',
    starter: 'dring',
    core: ['lichbane', 'sorcs', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    tag: '💀 ASESINO / SKIRMISHER AP (LICHE + PEN/DEF + LUMBRÍA + RABADON/VACÍO/ZHONYA)',
    desc: 'Maldición del Liche + Botas del Hechicero (Mid) o Defensivas (fuera de Mid / 4+ AD-AP) + Lumbría + Rabadon (sin MR) / Báculo del Vacío (con MR o tanques) / Zhonya (mucho burst) / Banshee.',
    runes: 'elec_carry',
    superItems: ['lichbane', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya', 'banshee'],
    superTitle: '★ Vender Botas → Velo de la Banshee / Descarga (Full AP 1v9)',
    superDesc: 'Conserva Liche + Lumbría + Rabadon + Báculo del Vacío + Zhonya y añade Velo de la Banshee al Min 40+.',
    backs: [
      { name: '★ Alternador Hextech + El Sello de la Oscuridad (1,450G)', gold: 1450, items: ['alternator', 'darkseal'], scoreLane: 492, desc: 'Burst inmediato para cobrar kills en Nv.6 con Electrocutar + Ignición.' },
      { name: '★ Brillo + Varita Explosiva (1,750G)', gold: 1750, items: ['sheen', 'blasting'], scoreLane: 478, desc: 'Hoja Encantada + AP para cerrar Maldición del Liche rápido.' },
      { name: '★ El Sello de la Oscuridad + Libro + Botas (1,050G)', gold: 1050, items: ['darkseal', 'amptome', 'boots'], scoreLane: 445, desc: 'Tempo para roamear y acumular Cazador de Tesoros.' }
    ],
    skillMax: 'Q > E > W'
  },
  lethality_reset: {
    label: 'Letalidad + Penetración + Resets (Electrocutar)',
    dmg: 'AD',
    starter: 'dblade',
    core: ['hubris', 'gluttonous', 'profane', 'serylda', 'edgeofnight', 'dd'],
    tag: '💀 LETALIDAD + PENETRACIÓN + RESETS',
    desc: 'Arrogancia (AD infinito por baja) + Hidra Profana + Rencor de Serylda (% Pen) + Filo de la Noche + Danza de la Muerte para borrar y encadenar resets.',
    runes: 'elec_carry',
    superItems: ['hubris', 'profane', 'opportunity', 'serylda', 'edgeofnight', 'dd'],
    superTitle: '★ Vender Botas → Oportunidades / Axiomático (Full Letalidad + DD)',
    superDesc: 'Arrogancia + Hidra Profana + Oportunidades + Serylda + Filo de la Noche + Danza de la Muerte para rematar cualquier partida.',
    backs: [
      { name: '★ Puñal Serrado + Espada Larga (1,350G)', gold: 1350, items: ['dirk', 'longsword'], scoreLane: 495, desc: '+30 AD + 10 Letalidad: one-shot en Nv.6 contra cualquier squishy.' },
      { name: '★ Puñal Serrado (1,000G)', gold: 1000, items: ['dirk'], scoreLane: 465, desc: 'Primer spike más eficiente del juego en Letalidad.' },
      { name: '2× Espada Larga + Botas (1,000G)', gold: 1000, items: ['longsword', 'longsword', 'boots'], scoreLane: 408, desc: 'Tempo para roamear y cobrar Cazador de Tesoros.' }
    ],
    skillMax: 'Q > E > W'
  },
  hybrid_raidboss: {
    label: 'Híbrido AP + Omnivamp + Penetración (Sablepistola)',
    dmg: 'AP',
    starter: 'dring',
    core: ['gunblade', 'sorcs', 'shadowflame', 'zhonya', 'voidstaff', 'rabadon'],
    tag: '💀 HÍBRIDO OMNIVAMP + PENETRACIÓN',
    desc: 'Sablepistola Hextech (+10% Omnivamp + Activa) + Lumbría + Zhonya + Báculo del Vacío (+40% Pen) + Rabadon para curar y borrar en cada reset.',
    runes: 'elec_carry',
    superItems: ['gunblade', 'lichbane', 'shadowflame', 'zhonya', 'voidstaff', 'rabadon'],
    superTitle: '★ Vender Botas → Maldición del Liche (+6% MS + >850 AP)',
    superDesc: 'Sustituye botas por Liche manteniendo Sablepistola + Lumbría + Zhonya + 40% Penetración + Rabadon.',
    backs: [
      { name: '★ Alternador Hextech + El Sello de la Oscuridad (1,450G)', gold: 1450, items: ['alternator', 'darkseal'], scoreLane: 488, desc: '+60 AP + Descarga eléctrica + cargas de Gloria temprano.' },
      { name: '★ Varita Explosiva + Libro (1,250G)', gold: 1250, items: ['blasting', 'amptome'], scoreLane: 455, desc: '+65 AP directo hacia Sablepistola / Lumbría.' },
      { name: 'Alternador Hextech (1,100G)', gold: 1100, items: ['alternator'], scoreLane: 425, desc: 'Spike limpio de daño explosivo en Nv.5.' }
    ],
    skillMax: 'Q > E > W'
  },
  ap_raidboss_omnivamp: {
    label: 'AP Raidboss · Omnivamp · Penetración (Agrietador · Liandry · Rabadon/Vacío/Zhonya)',
    dmg: 'AP',
    starter: 'dring',
    core: ['riftmaker', 'sorcs', 'liandry', 'rabadon', 'voidstaff', 'zhonya'],
    tag: '👹 AP RAIDBOSS (AGRIETADOR + LIANDRY + RABADON/VACÍO/ZHONYA)',
    desc: 'Agrietador (+Omnivamp) + Botas Pen (Mid) o Defensivas (otra línea / 4+ AD-AP) + Liandry (%HP) + orden dinámico Rabadon / Báculo del Vacío / Zhonya / Banshee.',
    runes: 'conq_haste_carry',
    superItems: ['riftmaker', 'liandry', 'cosmic', 'rabadon', 'voidstaff', 'zhonya'],
    superTitle: '★ Vender Botas → Impulso Cósmico (+MS + AH + AP)',
    superDesc: 'Impulso Cósmico reemplaza botas sin perder movilidad sumando Agrietador + Liandry + Rabadon + Báculo del Vacío + Zhonya.',
    backs: [
      { name: '★ Varita Explosiva + El Sello de la Oscuridad (1,200G)', gold: 1200, items: ['blasting', 'darkseal'], scoreLane: 472, desc: '+60 AP + gloria acumulable hacia Agrietador.' },
      { name: '★ Antifaz Embrujado (1,300G)', gold: 1300, items: ['guise'], scoreLane: 454, desc: '+30 AP + +200 HP + 6% amplificación en duelos largos.' },
      { name: 'Varita Explosiva + Libro (1,250G)', gold: 1250, items: ['blasting', 'amptome'], scoreLane: 430, desc: '+65 AP limpio para dominar oleada y daño.' }
    ],
    skillMax: 'Q > E > W'
  },
  ap_dot_mage: {
    label: 'Mago DoT / Control Carry (Antorcha · Pen/Def · Liandry · Rabadon/Vacío/Zhonya)',
    dmg: 'AP',
    starter: 'dring',
    core: ['blackfire', 'sorcs', 'liandry', 'rabadon', 'voidstaff', 'zhonya'],
    tag: '🔥 MAGO DOT / QUEMADURA 1v9 (ANTORCHA + LIANDRY + RABADON/VACÍO/ZHONYA)',
    desc: 'Antorcha de Fuegoscuro + Botas Pen (Mid) o Defensivas + El Tormento de Liandry (%HP) + orden dinámico Rabadon / Báculo del Vacío / Zhonya / Banshee.',
    runes: 'elec_carry',
    superItems: ['blackfire', 'liandry', 'rabadon', 'voidstaff', 'zhonya', 'shadowflame'],
    superTitle: '★ Vender Botas → Lumbría (Máximo Daño DoT)',
    superDesc: 'Conserva Antorcha + Liandry + Rabadon + Báculo del Vacío + Zhonya y añade críticos mágicos <40% HP con Lumbría.',
    backs: [
      { name: '★ Capítulo Perdido + El Sello de la Oscuridad (1,550G)', gold: 1550, items: ['lostchapter', 'darkseal'], scoreLane: 486, desc: 'Maná infinito + AP acumulable hacia Antorcha.' },
      { name: '★ Capítulo Perdido (1,200G)', gold: 1200, items: ['lostchapter'], scoreLane: 462, desc: 'Control total de oleada y quemadura constante.' },
      { name: 'Antifaz Embrujado (1,300G)', gold: 1300, items: ['guise'], scoreLane: 444, desc: 'HP + daño sostenido para derretir peleas largas.' }
    ],
    skillMax: 'Q > W > E'
  },
  ap_onhit_carry: {
    label: 'AP On-Hit Carry (Nashor · Pen/Def · Lumbría · Rabadon/Vacío/Zhonya)',
    dmg: 'AP',
    starter: 'dring',
    core: ['nashor', 'sorcs', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    tag: '⚡ AP ON-HIT CARRY (NASHOR + LUMBRÍA + RABADON/VACÍO/ZHONYA)',
    desc: 'Diente de Nashor (+50% AS + On-Hit AP) + Botas Pen (Mid) o Defensivas (Top/otra línea) + Lumbría + Rabadon / Báculo del Vacío / Zhonya / Banshee dinámicos.',
    runes: 'pta_carry',
    superItems: ['nashor', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya', 'riftmaker'],
    superTitle: '★ Vender Botas → Agrietador (Omnivamp + Daño Infinito)',
    superDesc: 'Suma Agrietador (+10% Omnivamp + +8% daño) manteniendo Nashor + Lumbría + Rabadon + Báculo del Vacío + Zhonya.',
    backs: [
      { name: '★ Arco Recurvado + Varita Explosiva (1,550G)', gold: 1550, items: ['recurve', 'blasting'], scoreLane: 482, desc: 'Velocidad de ataque + AP directo hacia Diente de Nashor.' },
      { name: '★ Arco Recurvado + El Sello + Libro (1,450G)', gold: 1450, items: ['recurve', 'darkseal', 'amptome'], scoreLane: 468, desc: 'DPS on-hit temprano + cargas de Gloria.' },
      { name: 'Varita Explosiva + Libro (1,250G)', gold: 1250, items: ['blasting', 'amptome'], scoreLane: 438, desc: '+65 AP para acelerar spike de 1 ítem.' }
    ],
    skillMax: 'Q > E > W'
  },
  ap_burst_carry: {
    label: 'Mago Burst AP · Electrocutar (Luden · Pen/Def · Lumbría · Rabadon/Vacío/Zhonya)',
    dmg: 'AP',
    starter: 'dring',
    core: ['luden', 'sorcs', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    tag: '💀 MAGO BURST AP (LUDEN + PEN/DEF + LUMBRÍA + RABADON/VACÍO/ZHONYA)',
    desc: 'Eco de Luden + Botas del Hechicero (Mid) o Defensivas (fuera de Mid / 4+ AD-AP) + Lumbría + orden dinámico Rabadon / Báculo del Vacío / Zhonya / Banshee.',
    runes: 'elec_carry',
    superItems: ['luden', 'stormsurge', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    superTitle: '★ Vender Botas → Descarga Tormentosa (+6% MS + MPen)',
    superDesc: 'Sustituye botas por Descarga Tormentosa (+90 AP + 15 MPen + 6% MS) para alcanzar techo máximo de burst.',
    backs: [
      { name: '★ Capítulo Perdido + El Sello de la Oscuridad (1,550G)', gold: 1550, items: ['lostchapter', 'darkseal'], scoreLane: 486, desc: 'Maná infinito + AP acumulable temprano.' },
      { name: '★ Capítulo Perdido (1,200G)', gold: 1200, items: ['lostchapter'], scoreLane: 462, desc: 'Control total de oleada y poke constante.' },
      { name: 'Alternador + El Sello de la Oscuridad (1,450G)', gold: 1450, items: ['alternator', 'darkseal'], scoreLane: 478, desc: 'Spike puro de burst con Electrocutar + Ignición.' }
    ],
    skillMax: 'Q > E > W'
  },
  tank_raidboss: {
    label: 'Tanque / Coloso Carry (Corazón de Acero · Desesperación · Cota Sangrienta · Jak\'Sho)',
    dmg: 'AD',
    starter: 'dblade',
    core: ['heartsteel', 'steelcaps', 'unending', 'overlord', 'jaksho', 'kaenic'],
    tag: '👹 TANQUE CARRY 1v9 (CORAZÓN + DESESPERACIÓN + COTA SANGRIENTA + JAK\'SHO)',
    desc: 'Corazón de Acero (+HP infinito) + Botas Defensivas + Desesperación Eterna (drenaje AoE) + Cota Sangrienta del Soberano (+AD por HP) + Jak\'Sho + Rukerno / Randuin / Cota adaptativo.',
    runes: 'conq_haste_carry',
    superItems: ['heartsteel', 'unending', 'overlord', 'jaksho', 'kaenic', 'randuin'],
    superTitle: '★ Vender Botas → Presagio de Randuin / Rukerno (Inmortal)',
    superDesc: 'Conserva Corazón de Acero + Desesperación + Cota Sangrienta + Jak\'Sho con doble resistencia pura.',
    backs: [
      { name: '★ Bacteriófago + Espada Larga (1,450G)', gold: 1450, items: ['phage', 'longsword'], scoreLane: 462, desc: 'AD + Vida + MS al golpear para dominar trades en Top.' },
      { name: '★ Botas Defensivas (Acero Revestidas / Mercurio 1,200G)', gold: 1200, items: ['steelcaps'], scoreLane: 438, desc: 'Mitigación directa en línea para no perder ningún 1v1.' },
      { name: 'Tiamat (1,200G)', gold: 1200, items: ['tiamat'], scoreLane: 430, desc: 'Limpieza rápida para ganar prio y placas.' }
    ],
    skillMax: 'Q > W > E'
  },
  ap_tank_carry: {
    label: 'Tanque AP Carry (Fuego Solar · Botas Def · Liandry · Desesperación · Jak\'Sho)',
    dmg: 'AP',
    starter: 'dshield',
    core: ['sunfire', 'steelcaps', 'liandry', 'unending', 'jaksho', 'kaenic'],
    tag: '🔥 TANQUE AP CARRY (FUEGO SOLAR + LIANDRY + DESESPERACIÓN + JAK\'SHO)',
    desc: 'Égida de Fuego Solar + Botas Defensivas (o Hechicero en Mid) + El Tormento de Liandry (%HP) + Desesperación Eterna + Jak\'Sho + Rukerno / Zhonya / Vacío adaptativos.',
    runes: 'conq_haste_carry',
    superItems: ['sunfire', 'liandry', 'unending', 'jaksho', 'zhonya', 'kaenic'],
    superTitle: '★ Vender Botas → Reloj de Arena de Zhonya (Aguante + Daño %HP)',
    superDesc: 'Mantiene Fuego Solar + Liandry + Desesperación + Jak\'Sho y suma Zhonya para ganar teamfights 1v5.',
    backs: [
      { name: '★ Antifaz Embrujado (1,300G)', gold: 1300, items: ['guise'], scoreLane: 465, desc: '+30 AP + 200 HP + 6% daño sostenido para pelear temprano.' },
      { name: '★ El Sello de la Oscuridad + Botas (650G)', gold: 650, items: ['darkseal', 'boots'], scoreLane: 440, desc: 'Gloria acumulable barata + movilidad.' },
      { name: 'Botas Defensivas (1,200G)', gold: 1200, items: ['steelcaps'], scoreLane: 425, desc: 'Control físico/mágico en línea o ganks.' }
    ],
    skillMax: 'Q > E > W'
  },
  support_mage_carry: {
    label: 'Support Mago Carry (Mapamundi · Pen/Def · Tormentosa · Lumbría · Vacío/Zhonya)',
    dmg: 'AP',
    starter: 'atlas',
    core: ['atlas', 'sorcs', 'stormsurge', 'shadowflame', 'voidstaff', 'zhonya'],
    tag: '💀 SUPPORT MAGO CARRY (ELECTROCUTAR + PENETRACIÓN + BURST)',
    desc: 'Mapamundi + Botas del Hechicero (o Defensivas si 4+ AD/AP) + Descarga Tormentosa + Lumbría + Báculo del Vacío / Zhonya / Rabadon / Banshee para carrilear en daño.',
    runes: 'elec_carry',
    superItems: ['stormsurge', 'mejai', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    superTitle: '★ Vender Mapamundi → Sombrero de Rabadon (Máximo Escalado AP)',
    superDesc: 'Techo máximo de daño mágico para borrar objetivos en peleas tardías.',
    backs: [
      { name: '★ Alternador + El Sello de la Oscuridad (1,450G)', gold: 1450, items: ['alternator', 'darkseal'], scoreLane: 482, desc: 'Burst letal en Nv.6 sobre la botlane enemiga.' },
      { name: '★ Alternador Hextech (1,100G)', gold: 1100, items: ['alternator'], scoreLane: 458, desc: 'Spike inmediato de Electrocutar + Ignición.' },
      { name: 'Botas del Hechicero (1,100G)', gold: 1100, items: ['sorcs'], scoreLane: 430, desc: '+12 Penetración Mágica para roamear y hacer daño real.' }
    ],
    skillMax: 'Q > E > W'
  },
  support_carry: {
    label: 'Support Enchanter / Peel (Mapamundi · Def/Lucidez · Piedra Lunar · Pebetero · Redención)',
    dmg: 'AP',
    starter: 'atlas',
    core: ['atlas', 'mercs', 'moonstone', 'ardent', 'redemption', 'zhonya'],
    tag: '✨ SUPPORT PEEL / BUFF (PIEDRA LUNAR + PEBETERO + REDENCIÓN + ZHONYA)',
    desc: 'Mapamundi + Botas Defensivas (Acero Revestidas/Mercurio según compo) + Renovador de Piedra Lunar + Pebetero Ardiente / Báculo de Agua Fluyente + Redención + Zhonya para proteger y habilitar al carry.',
    runes: 'elec_carry',
    superItems: ['moonstone', 'ardent', 'staffwater', 'redemption', 'zhonya', 'rabadon'],
    superTitle: '★ Vender Mapamundi → Sombrero de Rabadon / Zhonya (Escudos Masivos)',
    superDesc: 'Multiplica AP y poder de curación/escudos en peleas de Min 40+.',
    backs: [
      { name: '★ El Sello de la Oscuridad + Libro + Botas (1,050G)', gold: 1050, items: ['darkseal', 'amptome', 'boots'], scoreLane: 462, desc: 'AP temprano + roaming para presionar todo el mapa.' },
      { name: '★ Botas Defensivas (1,200G)', gold: 1200, items: ['mercs'], scoreLane: 440, desc: 'Sobrevive engage enemigo en botlane.' },
      { name: 'Libro + Amuleto (800G)', gold: 800, items: ['amptome'], scoreLane: 410, desc: 'Componentes baratos hacia Piedra Lunar.' }
    ],
    skillMax: 'Q > E > W'
  }
};

// Signature Overrides (Single Unified Carry Build per Champion)
const SIGNATURE_CHAMPS = {
  akshan: {
    blueprint: 'kraken_crit_carry',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    roles: { TOP: 0.25, JGL: 0.02, MID: 0.65, ADC: 0.08, SUP: 0.0 },
    counters: ['Yasuo', 'Irelia', 'Zed', 'Pantheon', 'Syndra', 'Anivia'],
    core: ['kraken', 'gluttonous', 'collector', 'ie', 'ldr', 'shieldbow'],
    runes: 'pta_carry',
    tag: '⚡ AKSHAN CARRY 1v9 (MATAKRAKENS + 100% CRÍTICO)',
    desc: 'Matakrakens 1.º + Grebas Glotonas (Omnivamp en Mid, o Acero Revestidas/Mercurio si 4+ AD/AP u otra línea) + El Coleccionista + Filo del Infinito + Lord Dominik + Arcoescudo Inmortal (100% Crit).'
  },
  riven: {
    blueprint: 'skirmisher_raidboss',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    roles: { TOP: 0.80, JGL: 0.08, MID: 0.12, ADC: 0.0, SUP: 0.0 },
    counters: ['Renekton', 'Poppy', 'Jax', 'Malphite', 'Quinn'],
    core: ['eclipse', 'steelcaps', 'sundered', 'cleaver', 'dd', 'endless'],
    runes: 'conq_haste_carry',
    tag: '⚔️ RIVEN AD CASTER BRUISER (ECLIPSE + CIELO DESGARRADO + CUCHILLA + DD + HAMBRE)',
    desc: 'Build AD Caster Bruiser completa: Eclipse + Cielo Desgarrado + Cuchilla Oscura + Danza de la Muerte + Hambre Infinita (Omnivamp + Tenacidad + AH).'
  },
  locke: {
    blueprint: 'ap_assassin_skirmisher',
    dmg: 'AP',
    skillMax: 'Q > E > W',
    roles: { TOP: 0.14, JGL: 0.28, MID: 0.50, ADC: 0.06, SUP: 0.02 },
    counters: ['Pantheon', 'Lissandra', 'Vex', 'Malzahar', 'Poppy', 'Renekton'],
    core: ['lichbane', 'sorcs', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'elec_carry',
    tag: '💀 LOCKE ASESINO AP (LICHE + PEN/DEF + LUMBRÍA + RABADON/VACÍO/ZHONYA)',
    desc: 'Electrocutar + Impacto Súbito + Oro | Triunfo + Corte: Maldición del Liche + Hechicero (Mid) o Defensivas (otra línea / 4+ AD-AP) + Lumbría + Rabadon/Vacío/Zhonya.'
  },
  aatrox: {
    blueprint: 'skirmisher_raidboss',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Irelia', 'Fiora', 'Camille', 'Kled', 'Jax'],
    core: ['eclipse', 'steelcaps', 'sundered', 'cleaver', 'dd', 'endless'],
    runes: 'conq_haste_carry',
    tag: '👹 AATROX AD CASTER BRUISER (ECLIPSE + CIELO DESGARRADO + CUCHILLA + DD + HAMBRE)'
  },
  ambessa: {
    blueprint: 'skirmisher_raidboss',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Renekton', 'Warwick', 'Irelia', 'Poppy', 'Trundle'],
    core: ['eclipse', 'steelcaps', 'sundered', 'cleaver', 'dd', 'endless'],
    runes: 'conq_haste_carry',
    tag: '⚔️ AMBESSA AD CASTER (BRUISER / ASESINA SEGÚN COMPO)'
  },
  pantheon: {
    blueprint: 'ad_caster_assassin',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Malphite', 'Poppy', 'Fiora', 'Kled', 'Orianna'],
    core: ['sundered', 'gluttonous', 'eclipse', 'ldr', 'dd', 'endless'],
    runes: 'elec_carry',
    tag: '💀 PANTHEON AD CASTER ASESINO (CIELO DESGARRADO + ECLIPSE + LDR + DD + HAMBRE)'
  },
  viego: {
    blueprint: 'skirmisher_raidboss',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Rammus', 'Elise', 'Jax', 'Poppy', 'Lulu'],
    core: ['kraken', 'steelcaps', 'sundered', 'collector', 'dd', 'ldr'],
    runes: 'conq_carry',
    tag: '💀 VIEGO RESETS 1v9 (MATAKRAKENS + CIELO DESGARRADO + CRIT + DD)'
  },
  irelia: {
    blueprint: 'onhit_shred',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Jax', 'Warwick', 'Sett', 'Renekton', 'Poppy', 'Volibear'],
    core: ['bork', 'gluttonous', 'kraken', 'terminus', 'dd', 'endless'],
    runes: 'conq_carry',
    tag: '⚔️ IRELIA ON-HIT 1v9 (ESPADA DEL REY + MATAKRAKENS + TERMINUS + DD + HAMBRE)'
  },
  masteryi: {
    blueprint: 'onhit_shred',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Jax', 'Rammus', 'Pantheon', 'Lulu', 'Lissandra'],
    core: ['bork', 'steelcaps', 'kraken', 'terminus', 'dd', 'endless'],
    runes: 'lt_carry',
    tag: '⚡ YI ON-HIT + RESETS (ESPADA DEL REY + MATAKRAKENS + TERMINUS + DD + HAMBRE)'
  },
  katarina: {
    blueprint: 'ap_onhit_kata',
    dmg: 'AP',
    skillMax: 'Q > E > W',
    counters: ['Kassadin', 'Diana', 'Pantheon', 'Vex', 'Galio', 'Malzahar'],
    core: ['gunblade', 'sorcs', 'nashor', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'elec_carry',
    tag: '💀 KATARINA AP ON-HIT (SABLEPISTOLA + PEN + NASHOR + RABADON/VACÍO/ZHONYA)'
  },
  samira: {
    blueprint: 'kraken_crit_carry',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Nautilus', 'Alistar', 'Draven', 'Caitlyn', 'Lulu'],
    core: ['collector', 'steelcaps', 'ie', 'shieldbow', 'ldr', 'bt'],
    runes: 'conq_carry',
    tag: '💀 SAMIRA 100% CRIT + RESETS (EL COLECCIONISTA + IE + ARCOESCUDO)'
  },
  kaisa: {
    blueprint: 'onhit_shred',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Draven', 'Caitlyn', 'Ashe', 'MissFortune'],
    core: ['bork', 'steelcaps', 'kraken', 'terminus', 'dd', 'endless'],
    runes: 'pta_carry',
    tag: '⚡ KAI\'SA ON-HIT 1v9 (ESPADA DEL REY + MATAKRAKENS + TERMINUS + DD + HAMBRE)'
  },
  vayne: {
    blueprint: 'onhit_shred',
    dmg: 'AD',
    skillMax: 'W > Q > E',
    counters: ['Caitlyn', 'Draven', 'Malphite', 'Teemo', 'Ashe'],
    core: ['bork', 'steelcaps', 'kraken', 'terminus', 'dd', 'endless'],
    runes: 'pta_carry',
    tag: '⚡ VAYNE ON-HIT SHRED (ESPADA DEL REY + MATAKRAKENS + TERMINUS + DD + HAMBRE)'
  },
  belveth: {
    blueprint: 'onhit_shred',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Rammus', 'Jax', 'Poppy', 'Trundle'],
    core: ['bork', 'steelcaps', 'kraken', 'terminus', 'dd', 'endless'],
    runes: 'conq_carry',
    tag: '⚡ BEL\'VETH ON-HIT + RESETS (ESPADA DEL REY + MATAKRAKENS + TERMINUS + DD + HAMBRE)'
  },
  darius: {
    blueprint: 'skirmisher_raidboss',
    dmg: 'AD',
    skillMax: 'Q > W > E',
    counters: ['Vayne', 'Quinn', 'Jax', 'Kennen', 'Yorick'],
    core: ['stride', 'steelcaps', 'sundered', 'cleaver', 'dd', 'endless'],
    runes: 'conq_haste_carry',
    tag: '👹 DARIUS AD CASTER / COLOSO (ROMPEAVANCES + CIELO DESGARRADO + CUCHILLA + DD + HAMBRE)'
  },
  mordekaiser: {
    blueprint: 'ap_raidboss_omnivamp',
    dmg: 'AP',
    skillMax: 'Q > E > W',
    counters: ['Fiora', 'Vayne', 'Olaf', 'Gwen', 'Gangplank'],
    core: ['riftmaker', 'steelcaps', 'liandry', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'conq_haste_carry',
    tag: '👹 MORDEKAISER AP RAIDBOSS (AGRIETADOR + LIANDRY + RABADON/VACÍO/ZHONYA)'
  },
  gwen: {
    blueprint: 'ap_onhit_carry',
    dmg: 'AP',
    skillMax: 'Q > E > W',
    counters: ['Jax', 'Fiora', 'Tryndamere', 'Akali', 'Kayle'],
    core: ['nashor', 'steelcaps', 'riftmaker', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'conq_carry',
    tag: '⚔️ GWEN AP ON-HIT (NASHOR + AGRIETADOR + RABADON/VACÍO/ZHONYA)'
  },
  azir: {
    blueprint: 'ap_onhit_carry',
    dmg: 'AP',
    skillMax: 'Q > W > E',
    counters: ['Xerath', 'Viktor', 'Syndra', 'Kassadin', 'Yone'],
    core: ['nashor', 'sorcs', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'lt_carry',
    tag: '⚡ AZIR AP ON-HIT CARRY (NASHOR + PEN/DEF + LUMBRÍA + RABADON/VACÍO/ZHONYA)'
  },
  kayle: {
    blueprint: 'ap_onhit_carry',
    dmg: 'AP',
    skillMax: 'E > Q > W',
    counters: ['Jax', 'Irelia', 'Tryndamere', 'Nasus', 'Pantheon'],
    core: ['nashor', 'steelcaps', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'lt_carry',
    tag: '⚡ KAYLE AP ON-HIT CARRY (NASHOR + DEF/PEN + LUMBRÍA + RABADON/VACÍO/ZHONYA)'
  },
  teemo: {
    blueprint: 'ap_onhit_carry',
    dmg: 'AP',
    skillMax: 'E > Q > W',
    counters: ['Ryze', 'Cassiopeia', 'Malphite', 'Sion', 'Aatrox'],
    core: ['nashor', 'steelcaps', 'liandry', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'pta_carry',
    tag: '🔥 TEEMO AP ON-HIT / QUEMADURA (NASHOR + LIANDRY + RABADON/VACÍO/ZHONYA)'
  },
  twistedfate: {
    blueprint: 'ap_assassin_skirmisher',
    dmg: 'AP',
    skillMax: 'Q > W > E',
    counters: ['Fizz', 'Yasuo', 'Sylas', 'Zed', 'Kassadin'],
    core: ['lichbane', 'sorcs', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'elec_carry',
    tag: '💀 TWISTED FATE ASESINO AP (LICHE + PEN/DEF + LUMBRÍA + RABADON/VACÍO/ZHONYA)'
  },
  tryndamere: {
    blueprint: 'hypercarry_crit',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Malphite', 'Nasus', 'Jax', 'Poppy', 'Teemo'],
    core: ['yuntal', 'steelcaps', 'pd', 'ie', 'ldr', 'dd'],
    runes: 'lt_carry',
    tag: '⚔️ TRYNDAMERE HYPERCARRY 100% CRIT (YUN TAL + BAILARÍN + IE + LDR + DD)'
  },
  senna: {
    blueprint: 'kraken_crit_carry',
    dmg: 'AD',
    skillMax: 'Q > W > E',
    counters: ['Nautilus', 'Blitzcrank', 'Pyke', 'Draven', 'Xerath'],
    core: ['kraken', 'steelcaps', 'collector', 'ie', 'ldr', 'rfc'],
    runes: 'pta_carry',
    tag: '⚡ SENNA CRIT + RANGO 1v9 (MATAKRAKENS + COLECCIONISTA + IE + LDR + CAÑÓN)'
  },
  sylas: {
    blueprint: 'ap_assassin_skirmisher',
    dmg: 'AP',
    skillMax: 'W > Q > E',
    counters: ['Cassiopeia', 'Vex', 'Heimerdinger', 'Taliyah', 'Galio'],
    core: ['lichbane', 'sorcs', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'elec_carry',
    tag: '💀 SYLAS ASESINO AP (LICHE + PEN/DEF + LUMBRÍA + RABADON/VACÍO/ZHONYA)'
  },
  zed: {
    blueprint: 'ad_caster_assassin',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Lissandra', 'Malphite', 'Pantheon', 'Garen', 'Vex'],
    core: ['sundered', 'gluttonous', 'eclipse', 'ldr', 'dd', 'endless'],
    runes: 'elec_carry',
    tag: '💀 ZED AD CASTER ASESINO (ELECTROCUTAR + CIELO DESGARRADO + ECLIPSE + LDR)'
  },
  ahri: {
    blueprint: 'ap_assassin_skirmisher',
    dmg: 'AP',
    skillMax: 'Q > W > E',
    counters: ['Yasuo', 'Kassadin', 'Fizz', 'Syndra', 'Irelia'],
    core: ['lichbane', 'sorcs', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'elec_carry',
    tag: '💀 AHRI ASESINA AP (LICHE + PEN/DEF + LUMBRÍA + RABADON/VACÍO/ZHONYA)'
  },
  mel: {
    blueprint: 'ap_burst_carry',
    dmg: 'AP',
    skillMax: 'Q > E > W',
    counters: ['Yasuo', 'Kassadin', 'Fizz', 'Zed', 'Irelia'],
    core: ['luden', 'sorcs', 'shadowflame', 'rabadon', 'voidstaff', 'zhonya'],
    runes: 'elec_carry',
    tag: '💀 MEL ELECTROCUTAR + PENETRACIÓN MÁGICA'
  },
  yunara: {
    blueprint: 'hypercarry_crit',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Draven', 'Nautilus', 'Caitlyn', 'Ashe', 'Pantheon'],
    core: ['yuntal', 'steelcaps', 'pd', 'ie', 'ldr', 'shieldbow'],
    runes: 'lt_carry',
    tag: '⚡ YUNARA HYPERCARRY 100% CRÍTICO (YUN TAL + BAILARÍN + IE + LDR + ARCOESCUDO)'
  },
  zaahen: {
    blueprint: 'skirmisher_raidboss',
    dmg: 'AD',
    skillMax: 'Q > E > W',
    counters: ['Jax', 'Renekton', 'Poppy', 'Malphite', 'Vayne'],
    core: ['eclipse', 'steelcaps', 'sundered', 'cleaver', 'dd', 'endless'],
    runes: 'conq_haste_carry',
    tag: '⚔️ ZAAHEN AD CASTER BRUISER (ECLIPSE + CIELO DESGARRADO + CUCHILLA + DD + HAMBRE)'
  }
};

// Broad classification sets covering all 173 LoL champions
const ONHIT_SHRED_SET = new Set([
  'MasterYi', 'Belveth', 'Irelia', 'Warwick',
  'Vayne', 'KogMaw', 'Varus', 'Kaisa', 'Kalista'
]);
const HYPERCARRY_CRIT_SET = new Set([
  'Jinx', 'Aphelios', 'Sivir', 'Xayah', 'Ashe', 'Twitch', 'Zeri', 'Yunara', 'Tryndamere'
]);
const KRAKEN_CRIT_SET = new Set([
  'Akshan', 'Kindred', 'Caitlyn', 'Tristana', 'Lucian', 'Draven',
  'MissFortune', 'Ezreal', 'Samira', 'Jhin', 'Smolder', 'Nilah', 'Corki', 'Quinn', 'Senna'
]);
const RAIDBOSS_AD_SET = new Set([
  'Aatrox', 'Darius', 'Sett', 'Renekton', 'Olaf', 'Riven', 'Fiora', 'Camille',
  'Jax', 'Briar', 'Trundle', 'Hecarim', 'Vi', 'JarvanIV', 'LeeSin', 'Wukong', 'MonkeyKing',
  'XinZhao', 'Urgot', 'Yorick', 'Illaoi', 'Kled', 'Ambessa', 'Kayn', 'Garen', 'Zaahen',
  'RekSai', 'Gnar', 'Gangplank', 'Viego'
]);
const LETHALITY_CHAMP_SET = new Set([
  'Pantheon', 'Zed', 'Talon', 'Qiyana', 'Naafiri', 'Khazix', 'Rengar', 'Pyke', 'Graves', 'Shaco', 'Jayce', 'Nocturne'
]);
const AP_ONHIT_SET = new Set(['Azir', 'Kayle', 'Teemo', 'Gwen', 'Shyvana']);
const AP_DOT_MAGE_SET = new Set([
  'Brand', 'Malzahar', 'Zyra', 'Karthus', 'AurelionSol', 'Anivia', 'Cassiopeia', 'Lillia', 'Taliyah', 'Morgana'
]);
const AP_RAIDBOSS_SET = new Set([
  'Mordekaiser', 'Vladimir', 'Swain', 'Rumble', 'Singed', 'Ryze', 'Udyr', 'Volibear', 'Gragas', 'Heimerdinger'
]);
const AP_BURST_ASSASSIN_SET = new Set([
  'Locke', 'Sylas', 'Diana', 'Fizz', 'Ekko', 'Evelynn', 'Leblanc', 'Kassadin', 'Aurora', 'Ahri', 'Elise', 'Nidalee', 'TwistedFate'
]);
const AP_TANK_SET = new Set(['Amumu', 'Zac', 'Malphite', 'Nunu', 'Sejuani', 'Maokai', 'Galio', 'Chogath']);
const AD_TANK_SET = new Set([
  'Ornn', 'KSante', 'Sion', 'DrMundo', 'TahmKench', 'Poppy', 'Shen', 'Skarner',
  'Leona', 'Nautilus', 'Alistar', 'Braum', 'Rell', 'Thresh', 'Blitzcrank', 'Taric', 'Rammus'
]);
const SUP_MAGE_SET = new Set(['Lux', 'Brand', 'Zyra', 'Xerath', 'Velkoz', 'Morgana', 'Karma', 'Seraphine', 'Bard', 'Zilean']);
const ENCHANTER_SUP_SET = new Set(['Lulu', 'Janna', 'Nami', 'Milio', 'Sona', 'Soraka', 'Yuumi', 'Renata', 'Rakan', 'Ivern']);
const HYBRID_OMNIVAMP_SET = new Set(['Katarina']);

function normSlug(name = '') {
  return String(name || '').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
}

const ARCHETYPE_BY_SLUG = Object.fromEntries(
  Object.entries(ENEMY_ARCHETYPES).map(([k, v]) => [k.toLowerCase(), v])
);

export function getChampionCounters(champName = '') {
  const slug = normSlug(champName);
  return SIGNATURE_CHAMPS[slug]?.counters || null;
}

export function classifyUniversalChampion(champMeta, position = 'MID') {
  const ddKey = String(champMeta?.ddKey || champMeta?.name || '').replace(/[^A-Za-z]/g, '');
  const slug = normSlug(ddKey || champMeta?.name);
  const pos = String(position || 'MID').toUpperCase();
  const sig = SIGNATURE_CHAMPS[slug];
  if (sig && !(pos === 'SUP' && (SUP_MAGE_SET.has(ddKey) || ENCHANTER_SUP_SET.has(ddKey)))) {
    return {
      slug,
      ddKey: ddKey || champMeta?.name || '',
      sig,
      blueprintKey: sig.blueprint,
      blueprint: ARCHETYPE_BLUEPRINTS[sig.blueprint],
      dmg: sig.dmg || 'AD',
      skillMax: sig.skillMax || ARCHETYPE_BLUEPRINTS[sig.blueprint].skillMax
    };
  }

  const tags = champMeta?.tags || [];
  const info = champMeta?.info || {};
  const arch = ENEMY_ARCHETYPES[ddKey] || ARCHETYPE_BY_SLUG[slug];

  let blueprintKey = 'skirmisher_raidboss';
  let dmg = arch?.dmg || ((tags.includes('Mage') || (Number(info.magic || 0) >= 7 && Number(info.magic || 0) > Number(info.attack || 0))) ? 'AP' : 'AD');

  if (HYBRID_OMNIVAMP_SET.has(ddKey)) {
    blueprintKey = 'ap_onhit_kata';
    dmg = 'AP';
  } else if (pos === 'SUP' && ENCHANTER_SUP_SET.has(ddKey)) {
    blueprintKey = 'support_carry';
    dmg = 'AP';
  } else if (pos === 'SUP' && SUP_MAGE_SET.has(ddKey)) {
    blueprintKey = 'support_mage_carry';
    dmg = 'AP';
  } else if (ONHIT_SHRED_SET.has(ddKey)) {
    blueprintKey = 'onhit_shred';
    dmg = 'AD';
  } else if (HYPERCARRY_CRIT_SET.has(ddKey)) {
    blueprintKey = 'hypercarry_crit';
    dmg = 'AD';
  } else if (KRAKEN_CRIT_SET.has(ddKey)) {
    blueprintKey = 'kraken_crit_carry';
    dmg = 'AD';
  } else if (AP_ONHIT_SET.has(ddKey)) {
    blueprintKey = 'ap_onhit_carry';
    dmg = 'AP';
  } else if (AP_BURST_ASSASSIN_SET.has(ddKey)) {
    blueprintKey = 'ap_assassin_skirmisher';
    dmg = 'AP';
  } else if (AP_DOT_MAGE_SET.has(ddKey)) {
    blueprintKey = 'ap_dot_mage';
    dmg = 'AP';
  } else if (LETHALITY_CHAMP_SET.has(ddKey)) {
    blueprintKey = 'ad_caster_assassin';
    dmg = 'AD';
  } else if (RAIDBOSS_AD_SET.has(ddKey)) {
    blueprintKey = 'skirmisher_raidboss';
    dmg = 'AD';
  } else if (AP_RAIDBOSS_SET.has(ddKey)) {
    blueprintKey = 'ap_raidboss_omnivamp';
    dmg = 'AP';
  } else if (AP_TANK_SET.has(ddKey)) {
    blueprintKey = 'ap_tank_carry';
    dmg = 'AP';
  } else if (AD_TANK_SET.has(ddKey)) {
    blueprintKey = 'tank_raidboss';
    dmg = 'AD';
  } else if (ENCHANTER_SUP_SET.has(ddKey)) {
    // Played outside SUP (Mid/Top): high-damage AP burst carry
    blueprintKey = 'ap_burst_carry';
    dmg = 'AP';
  } else if (pos === 'SUP' && (tags.includes('Support') || tags.includes('Tank'))) {
    blueprintKey = tags.includes('Tank') ? 'tank_raidboss' : 'support_mage_carry';
  } else if (tags.includes('Marksman')) {
    blueprintKey = 'kraken_crit_carry';
    dmg = 'AD';
  } else if (tags.includes('Assassin')) {
    blueprintKey = dmg === 'AP' ? 'ap_assassin_skirmisher' : 'ad_caster_assassin';
  } else if (tags.includes('Mage')) {
    blueprintKey = (tags.includes('Fighter') || Number(info.defense || 0) >= 6) ? 'ap_raidboss_omnivamp' : 'ap_burst_carry';
    dmg = 'AP';
  } else if (tags.includes('Tank') && !tags.includes('Fighter')) {
    blueprintKey = dmg === 'AP' ? 'ap_tank_carry' : 'tank_raidboss';
  } else if (tags.includes('Fighter')) {
    blueprintKey = dmg === 'AP' ? 'ap_raidboss_omnivamp' : 'skirmisher_raidboss';
  } else if (tags.includes('Support')) {
    blueprintKey = pos === 'SUP' ? 'support_carry' : 'ap_burst_carry';
    dmg = 'AP';
  }

  const bp = ARCHETYPE_BLUEPRINTS[blueprintKey] || ARCHETYPE_BLUEPRINTS.skirmisher_raidboss;
  return {
    slug,
    ddKey: ddKey || champMeta?.name || '',
    sig: sig || null,
    blueprintKey,
    blueprint: bp,
    dmg: dmg || bp.dmg,
    skillMax: bp.skillMax
  };
}

export function getChampionSkillOrderPlan(championName = '', enemyLaner = '') {
  const clean = String(championName || '').replace(/[^A-Za-z]/g, '');
  const slug = clean.toLowerCase();
  const sig = SIGNATURE_CHAMPS[slug];
  let maxOrder = sig?.skillMax;
  if (!maxOrder) {
    if ((ONHIT_SHRED_SET.has(clean) || KRAKEN_CRIT_SET.has(clean) || HYPERCARRY_CRIT_SET.has(clean)) && !['Vayne'].includes(clean)) maxOrder = 'Q > E > W';
    else if (AP_BURST_ASSASSIN_SET.has(clean) || HYBRID_OMNIVAMP_SET.has(clean)) maxOrder = 'Q > E > W';
    else if (LETHALITY_CHAMP_SET.has(clean)) maxOrder = 'Q > E > W';
    else maxOrder = 'Q > W > E';
  }

  const parts = maxOrder.split('>').map(s => s.trim().toUpperCase()).filter(k => ['Q', 'W', 'E'].includes(k));
  const [p1, p2, p3] = parts.length === 3 ? parts : ['Q', 'W', 'E'];
  const order18 = [
    p1, p2, p3, p1, p1, 'R',
    p1, p2, p1, p2, 'R', p2,
    p2, p3, p3, 'R', p3, p3
  ];
  return {
    order18,
    earlyRuleSummary: `Max ${p1} → ${p2} → ${p3} para ${championName || 'Campeón'}${enemyLaner ? ` vs ${enemyLaner}` : ''}.`
  };
}

const BOOT_KEYS = new Set([
  'gluttonous', 'immortalpath', 'berserkers', 'gunmetal',
  'sorcs', 'spellslingers', 'lucidity', 'steelcaps', 'mercs', 'swifties',
  'symbiotic', 'synchronized'
]);

const BOOT_ID_SET = new Set([3006, 3008, 3168, 3020, 3158, 3047, 3111, 3009, 3010, 3013]);
const AP_INDICATOR_IDS = new Set([3146, 4645, 4646, 3100, 3152, 4633, 3089, 3135, 3157, 2503, 3118, 6655, 6653, 3115, 6657, 3003, 3116, 4629, 3102, 3137, 3504, 6617, 6616, 3870, 3871]);
const AD_INDICATOR_IDS = new Set([6676, 3031, 3036, 3033, 6672, 3153, 6673, 3032, 2523, 6692, 6696, 6697, 6698, 6699, 3071, 3161, 6610, 6333, 3078, 6631, 3074, 3748, 2517, 3302, 3046, 3085, 3094, 3095]);
const STARTER_ITEM_ID_TO_NAME = { 1055: 'Espada de Doran', 1054: 'Escudo de Doran', 1056: 'Sortija de Doran', 1082: 'El Sello de la Oscuridad', 1086: 'Arco de Doran', 1101: 'Cachorro de Rasgafuegos', 1102: 'Cría de Trotabrisas', 1103: 'Retoño de Pisamusgo', 3865: 'Mapamundi', 2003: 'Poción de Vida', 2031: 'Poción Reutilizable' };
const SHARD_NAMES_ES = { 5008: '+9 Adaptable', 5005: '+10% AS', 5007: '+8 AH', 5001: 'Vida escalable', 5011: '+65 HP', 5013: '+10% Tenacidad', 5010: '+2% MS' };

function selectCarryBoots({
  pos = 'MID',
  dmg = 'AD',
  enemyAdCount = 0,
  enemyApCount = 0,
  highEnemyCC = false,
  enemyApRatio = 45,
  enemyIsAp = false
}) {
  if (enemyAdCount >= 4) {
    return { bootKey: 'steelcaps', reason: '4+ enemigos AD → Punteras de Acero Revestidas obligatorias' };
  }
  if (enemyApCount >= 4) {
    return { bootKey: 'mercs', reason: '4+ enemigos AP → Botas de Mercurio obligatorias' };
  }
  if (pos === 'MID') {
    if (dmg === 'AP') {
      return { bootKey: 'sorcs', reason: 'Mid AP → Botas del Hechicero (Penetración Mágica)' };
    }
    return { bootKey: 'gluttonous', reason: 'Mid AD → Grebas Glotonas (Omnivamp para carrilear)' };
  }
  if (highEnemyCC || enemyApCount > enemyAdCount || (enemyIsAp && enemyApRatio >= 50)) {
    return { bootKey: 'mercs', reason: `Otra línea (${pos}) → Botas de Mercurio defensivas (MR + Tenacidad)` };
  }
  return { bootKey: 'steelcaps', reason: `Otra línea (${pos}) → Punteras de Acero Revestidas defensivas (Armadura + Anti-AA)` };
}

export function inferLolalyticsDamageType(items6 = [], fallbackDmg = 'AD') {
  let apHits = 0;
  let adHits = 0;
  for (const rawId of items6 || []) {
    const id = Number(rawId || 0);
    if (AP_INDICATOR_IDS.has(id)) apHits++;
    if (AD_INDICATOR_IDS.has(id)) adHits++;
  }
  if (apHits > adHits && apHits >= 1) return 'AP';
  if (adHits > apHits && adHits >= 1) return 'AD';
  return fallbackDmg;
}

export function selectLolalyticsCarryBoots({
  ddKey = '',
  pos = 'MID',
  dmg = 'AD',
  defaultBootId = 3020,
  enemyAdCount = 0,
  enemyApCount = 0,
  highEnemyCC = false,
  enemyApRatio = 45,
  enemyIsAp = false
}) {
  if (String(ddKey).toLowerCase() === 'yuumi' || !defaultBootId) {
    return { bootId: 0, reason: 'Sin botas (Yuumi optimiza objetos de soporte/AP directos)' };
  }
  const bootName = EXTENDED_ITEMS[ID_TO_ITEM_KEY[String(defaultBootId)]]?.name || 'Botas 1Trick';
  if (enemyAdCount >= 4) {
    return { bootId: 3047, reason: '4+ enemigos AD → Punteras de Acero Revestidas obligatorias (sobre Lolalytics)' };
  }
  if (enemyApCount >= 4) {
    return { bootId: 3111, reason: '4+ enemigos AP → Botas de Mercurio obligatorias (sobre Lolalytics)' };
  }
  if (highEnemyCC && enemyApRatio >= 48 && pos !== 'ADC') {
    return { bootId: 3111, reason: 'Mucho CC + daño mágico rival → Botas de Mercurio' };
  }
  if (pos !== 'MID' && pos !== 'ADC' && (Number(defaultBootId) === 3020 || Number(defaultBootId) === 3008)) {
    const useMercs = enemyIsAp || highEnemyCC || enemyApRatio >= 50;
    return {
      bootId: useMercs ? 3111 : 3047,
      reason: `Fuera de MID (${pos}) → ${useMercs ? 'Mercurio' : 'Acero Revestidas'} defensivas en lugar de ${bootName}`
    };
  }
  return {
    bootId: Number(defaultBootId),
    reason: `Base Lolalytics (${pos} · ${dmg}): ${bootName}`
  };
}

export function adaptLolalyticsIdsToCompo(rawItems6 = [], {
  ddKey = '',
  pos = 'MID',
  dmg = 'AD',
  bootId = 3020,
  highEnemyHeal = false,
  highEnemyTank = false,
  enemyTank = 0,
  compBurstThreats = 0,
  enemyApRatio = 45,
  enemyAdRatio = 55,
  enemyApCount = 0,
  enemyAdCount = 0,
  enemyCount = 5,
  hasSuppression = false
} = {}) {
  const ids = rawItems6.map(Number).filter(n => n > 0 && n !== 9999);
  const applied = [];
  const isYuumi = String(ddKey).toLowerCase() === 'yuumi';
  const isSupport = pos === 'SUP' && (isYuumi || ids.some(id => id >= 3869 && id <= 3877));
  const isTankBuild = ids.some(id => [3084, 3068, 2504, 6665, 2502, 6662].includes(id)) && !ids.some(id => [3031, 6676, 3089, 4645].includes(id));

  // Boots replacement (preserve non-boot champions like Yuumi)
  const bIdx = ids.findIndex(id => BOOT_ID_SET.has(id));
  if (isYuumi && bIdx !== -1) {
    ids.splice(bIdx, 1);
  } else if (bootId > 0 && !isYuumi) {
    if (bIdx !== -1 && ids[bIdx] !== bootId) {
      ids[bIdx] = bootId;
      applied.push(String(bootId));
    } else if (bIdx === -1 && ids.length >= 2) {
      ids.splice(1, 0, bootId);
      while (ids.length > 6) ids.pop();
    }
  }

  if (dmg === 'AP' && !isSupport && !isTankBuild && ids.length >= 5) {
    // Reorder AP slots 4-6 using user rules (Rabadon before Void if no MR; Void before if tank/MR; Zhonya if burst; Banshee if 4+ AP)
    // Preserve Cryptbloom (3137) as %MPen item instead of stacking Void Staff (3135) + Cryptbloom!
    const existingMpenId = ids.find(id => id === 3137 || id === 3135) || 3135;
    const needsVoid = Boolean(enemyTank >= 5.5 || (highEnemyTank && enemyTank === 0));
    const needsZhonya = Boolean(compBurstThreats >= 2 || (enemyCount >= 2 && enemyAdRatio >= 65));
    const needsBanshee = Boolean(enemyApCount >= 4 || (enemyCount >= 3 && enemyApRatio >= 58) || hasSuppression);

    const earlyLocked = new Set(ids.slice(0, 3));
    let apPool = [];
    if (needsVoid && needsZhonya) apPool = [3157, existingMpenId, 3089];
    else if (needsVoid) apPool = [existingMpenId, 3089, 3157];
    else if (needsZhonya) apPool = [3157, 3089, existingMpenId];
    else apPool = [3089, 3157, existingMpenId];

    if (highEnemyHeal && !earlyLocked.has(3165)) {
      apPool[2] = 3165;
      applied.push('morello');
    } else if (needsBanshee && !earlyLocked.has(3102)) {
      apPool[2] = 3102;
      applied.push('banshee');
    }

    // Preserve non-standard core items (e.g. Liandry / Riftmaker / Nashor) while avoiding duplicate %MPen
    const existingLate = ids.slice(3).filter(id => ![3089, 3135, 3137, 3157, 3102, 3165].includes(id));
    const mergedLate = [];
    for (const id of existingLate) {
      if (!earlyLocked.has(id) && !mergedLate.includes(id)) mergedLate.push(id);
    }
    for (const id of apPool) {
      if (!earlyLocked.has(id) && !mergedLate.includes(id)) mergedLate.push(id);
    }
    while (ids.length < 6) ids.push(0);
    for (let i = 0; i < 3 && i < mergedLate.length; i++) {
      ids[3 + i] = mergedLate[i];
    }
    if (needsVoid) applied.push('voidstaff');
    if (needsZhonya) applied.push('zhonya');
    return { ids: ids.filter(Boolean).slice(0, 6), applied };
  }

  if (isTankBuild) {
    if (highEnemyHeal && !ids.includes(3075)) {
      ids[ids.length - 1] = 3075; // Thornmail
      applied.push('thornmail');
    } else if (enemyCount >= 2 && enemyAdRatio >= 65 && enemyApCount <= 1 && !ids.includes(3143)) {
      ids[ids.length - 1] = 3143; // Randuin
      applied.push('randuin');
    } else if (enemyCount >= 2 && enemyApRatio >= 62 && !ids.includes(2504)) {
      ids[ids.length - 1] = 2504; // Kaenic
      applied.push('kaenic');
    }
    return { ids: ids.slice(0, 6), applied };
  }

  if (dmg === 'AD' && !isSupport) {
    if (highEnemyHeal) {
      const ldrIdx = ids.indexOf(3036);
      const serIdx = ids.indexOf(6694);
      const clvIdx = ids.indexOf(3071);
      if (ldrIdx !== -1) { ids[ldrIdx] = 3033; applied.push('mortal'); }
      else if (serIdx !== -1 && ids.some(id => [3031, 6676, 3032, 2523, 6673].includes(id))) { ids[serIdx] = 3033; applied.push('mortal'); }
      else if (clvIdx !== -1 && !ids.includes(6609) && highEnemyHeal) { applied.push('chempunk'); }
      else applied.push('mortal');
    }
    if (hasSuppression && !ids.includes(3139) && ids.length >= 6) {
      ids[5] = 3139;
      applied.push('mercurial');
    } else if ((enemyApCount >= 4 || (enemyCount >= 3 && enemyApRatio >= 68)) && !ids.some(id => [3156, 3091, 2504, 3139].includes(id)) && ids.length >= 6) {
      ids[5] = ids.some(id => [3153, 3124, 3302].includes(id)) ? 3091 : 3156;
      applied.push(ids[5] === 3091 ? 'wits' : 'maw');
    } else if ((enemyAdCount >= 4 || (enemyCount >= 3 && enemyAdRatio >= 75)) && !ids.some(id => [6333, 3026, 3143, 3047].includes(id)) && ids.length >= 6) {
      ids[5] = 6333;
      applied.push('dd');
    }
  }

  // Deduplicate cleanly while enforcing mutual-exclusivity for MPen / AD-Pen groups
  const seen = new Set();
  const deduped = [];
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    if ((id === 3135 || id === 3137) && (seen.has(3135) || seen.has(3137))) continue;
    if ([3036, 3033, 6694].includes(id) && [3036, 3033, 6694].some(p => seen.has(p))) continue;
    seen.add(id);
    deduped.push(id);
  }
  const padCandidates = isYuumi
    ? [3504, 6616, 6617, 3222, 3107, 3109]
    : dmg === 'AP'
      ? [3089, 3135, 3157, 3102, 4645]
      : [6333, 3026, 3072, 3036, 3156];
  for (const pad of padCandidates) {
    if (deduped.length >= 6) break;
    if (seen.has(pad)) continue;
    if ((pad === 3135 || pad === 3137) && (seen.has(3135) || seen.has(3137))) continue;
    if ([3036, 3033, 6694].includes(pad) && [3036, 3033, 6694].some(p => seen.has(p))) continue;
    seen.add(pad);
    deduped.push(pad);
  }
  return { ids: deduped.slice(0, 6), applied };
}

export function resolveLolalyticsRunePayload({
  runeData = null,
  fallbackRuneData = null,
  runeById = {},
  fallbackSetKey = 'conq_carry',
  champName = '',
  labelSuffix = '1Trick Lolalytics',
  forceCarrySecondary = false,
  forceKeystoneId = 0,
  preferredDmg = 'AD'
}) {
  const effectiveRuneData = (runeData && Array.isArray(runeData.pri) && runeData.pri.length >= 4)
    ? runeData
    : ((fallbackRuneData && Array.isArray(fallbackRuneData.pri) && fallbackRuneData.pri.length >= 4) ? fallbackRuneData : null);
  if (!effectiveRuneData) {
    return customizeRunePayload(fallbackSetKey, champName, labelSuffix);
  }

  let pri = [...effectiveRuneData.pri.slice(0, 4).map(Number)];
  let sec = Array.isArray(effectiveRuneData.sec) && effectiveRuneData.sec.length >= 2
    ? [...effectiveRuneData.sec.slice(0, 2).map(Number)]
    : (Array.isArray(fallbackRuneData?.sec) && fallbackRuneData.sec.length >= 2 ? [...fallbackRuneData.sec.slice(0, 2).map(Number)] : [8143, 8135]);
  let mod = Array.isArray(effectiveRuneData.mod) && effectiveRuneData.mod.length >= 3
    ? [...effectiveRuneData.mod.slice(0, 3).map(Number)]
    : (Array.isArray(fallbackRuneData?.mod) && fallbackRuneData.mod.length >= 3 ? [...fallbackRuneData.mod.slice(0, 3).map(Number)] : [5005, 5008, 5001]);

  if (forceKeystoneId > 0 && pri[0] !== forceKeystoneId) {
    const newKsTree = runeById?.[forceKeystoneId]?.treeId;
    const oldKsTree = runeById?.[pri[0]]?.treeId;
    if (newKsTree === oldKsTree) {
      pri[0] = forceKeystoneId;
    } else if (forceKeystoneId === 8010) {
      pri = [8010, 9111, 9104, 8299];
    } else if (forceKeystoneId === 8112) {
      pri = [8112, 8143, 8140, 8135];
    } else if (forceKeystoneId === 8005) {
      pri = [8005, 9111, 9104, 8017];
    } else if (forceKeystoneId === 9923) {
      pri = [9923, 8143, 8140, 8135];
    }
  }

  if (forceCarrySecondary) {
    const priTree = runeById?.[pri[0]]?.treeId || (pri[0] < 8100 ? 8000 : pri[0] < 8200 ? 8100 : pri[0] < 8300 ? 8200 : pri[0] < 8400 ? 8300 : 8400);
    if (priTree === 8000) {
      sec = [8143, 8135]; // Sudden Impact + Treasure Hunter
      if (![8017, 8299].includes(pri[3])) pri[3] = 8017;
    } else if (priTree === 8100) {
      sec = [preferredDmg === 'AP' ? 8009 : 9111, 8017]; // PoM/Triumph + Cut Down
      pri[1] = 8143;
      pri[3] = 8135;
    } else {
      sec = [8143, 8135]; // Sudden Impact + Treasure Hunter for 1v9 gold snowball
    }
    mod = [mod[0] === 5005 && preferredDmg === 'AD' ? 5005 : 5008, 5008, 5001];
  }

  const ksMeta = runeById?.[pri[0]] || {};
  const secMeta = runeById?.[sec[0]] || {};
  const priTreeId = ksMeta.treeId || (pri[0] < 8100 ? 8000 : pri[0] < 8200 ? 8100 : pri[0] < 8300 ? 8200 : pri[0] < 8400 ? 8300 : 8400);
  const secTreeId = secMeta.treeId || (sec[0] < 8100 ? 8000 : sec[0] < 8200 ? 8100 : sec[0] < 8300 ? 8200 : sec[0] < 8400 ? 8300 : 8400);

  const TREE_FALLBACK_ICONS = {
    8000: `${RUNE_IMG_BASE}perk-images/Styles/7201_Precision.png`,
    8100: `${RUNE_IMG_BASE}perk-images/Styles/7200_Domination.png`,
    8200: `${RUNE_IMG_BASE}perk-images/Styles/7202_Sorcery.png`,
    8300: `${RUNE_IMG_BASE}perk-images/Styles/7203_Whimsy.png`,
    8400: `${RUNE_IMG_BASE}perk-images/Styles/7204_Resolve.png`
  };
  const fallbackBase = RUNE_SETS[fallbackSetKey] || RUNE_SETS.conq_carry;
  const rName = id => runeById?.[id]?.name || SHARD_NAMES_ES[id] || String(id);

  const selectedPerkIds = [...pri, ...sec, ...mod];
  return {
    name: `[MAVA COACH] ${champName} · ${labelSuffix}`,
    keystoneName: ksMeta.name || fallbackBase.keystoneName,
    shortSubLabel: `${rName(pri[1])} · ${rName(pri[2])} · ${rName(pri[3])} | ${rName(sec[0])} + ${rName(sec[1])}`,
    keystoneIcon: ksMeta.icon || fallbackBase.keystoneIcon,
    primaryStyleIcon: ksMeta.treeIcon || TREE_FALLBACK_ICONS[priTreeId] || fallbackBase.primaryStyleIcon,
    subStyleIcon: secMeta.treeIcon || TREE_FALLBACK_ICONS[secTreeId] || fallbackBase.subStyleIcon,
    primaryStyleId: priTreeId,
    subStyleId: secTreeId,
    selectedPerkIds,
    summary: `${rName(pri[0])} + ${rName(pri[1])} + ${rName(pri[2])} + ${rName(pri[3])} | ${rName(sec[0])} + ${rName(sec[1])} · Frag: ${rName(mod[0])} · ${rName(mod[1])} · ${rName(mod[2])}`
  };
}

export function resolveLolalyticsStarter(startIds = [], pos = 'MID', dmg = 'AD', fallbackKey = 'dblade', itemCatalog = {}, ddragonVersion = DD_VER) {
  let cleanIds = Array.isArray(startIds) ? startIds.map(Number).filter(n => n > 0 && n !== 9999) : [];
  if (!cleanIds.length) {
    const defId = pos === 'JGL' ? (dmg === 'AP' ? 1102 : 1101) : pos === 'SUP' ? 3865 : (EXTENDED_ITEMS[fallbackKey]?.id ? Number(EXTENDED_ITEMS[fallbackKey].id) : 1055);
    cleanIds = [defId, 2003];
  } else if (cleanIds.length === 1 && cleanIds[0] !== 2003 && cleanIds[0] !== 2031) {
    cleanIds.push(2003);
  }
  const starterItems = cleanIds.slice(0, 2).map(id => resolveUniversalItem(String(id), itemCatalog, ddragonVersion));
  return {
    starterItem: starterItems[0] || resolveUniversalItem(fallbackKey, itemCatalog, ddragonVersion),
    starterItems
  };
}

export function buildSmartBacksFromItem1(item1IdOrKey, bootIdOrKey, effectiveDmg = 'AD', laneHasHeal = false, itemCatalog = {}, ddragonVersion = DD_VER) {
  const id = Number(/^\d+$/.test(String(item1IdOrKey)) ? item1IdOrKey : (EXTENDED_ITEMS[item1IdOrKey]?.id || 0));
  let rawBacks;
  if ([6676, 6692, 6696, 6697, 6698, 6699, 3142, 6701, 3179, 6695, 2520].includes(id)) {
    rawBacks = [
      { name: '★ Puñal Serrado + Botas (1,300G)', gold: 1300, items: ['dirk', 'boots'], scoreLane: 492, desc: '+20 AD + 10 Letalidad + movilidad para dominar intercambios.' },
      { name: '★ Puñal Serrado (1,000G)', gold: 1000, items: ['dirk'], scoreLane: 470, desc: 'Primer back letal directo hacia tu 1.º ítem.' },
      { name: 'Picacha / 2× Espada Larga + Botas (1,175G)', gold: 1175, items: ['pickaxe', 'boots'], scoreLane: 448, desc: '+25 AD constante si vuelves antes de completar Letalidad.' }
    ];
  } else if ([3146, 4645, 4646, 3152, 3100, 4633].includes(id)) {
    rawBacks = [
      { name: '★ Alternador Hextech + El Sello de la Oscuridad (1,450G)', gold: 1450, items: ['alternator', 'darkseal'], scoreLane: 494, desc: 'Burst de impacto + cargas de Gloria desde el minuto 5.' },
      { name: '★ Alternador Hextech / Varita + Botas (1,150G)', gold: 1150, items: ['alternator'], scoreLane: 470, desc: '+45 AP + daño extra de hechizo al volver a línea.' },
      { name: 'El Sello de la Oscuridad + Libro Amp. + Botas (1,050G)', gold: 1050, items: ['darkseal', 'amptome', 'boots'], scoreLane: 446, desc: 'Back económico ideal para no perder ola y escalar AP.' }
    ];
  } else if ([2503, 3118, 6655, 3003, 6657, 6653].includes(id)) {
    rawBacks = [
      { name: '★ Capítulo Perdido / Cenizas + Sello (1,250G)', gold: 1250, items: [id === 6653 ? 'fatedashes' : 'lostchapter', 'darkseal'], scoreLane: 492, desc: 'Maná/quemadura infinita para empujar oleadas y roamear.' },
      { name: '★ Capítulo Perdido (1,200G)', gold: 1200, items: ['lostchapter'], scoreLane: 472, desc: '+40 AP + 300 Maná + 10 AH de primer back clásico.' },
      { name: 'El Sello de la Oscuridad + Libro Amp. + Botas (1,050G)', gold: 1050, items: ['darkseal', 'amptome', 'boots'], scoreLane: 445, desc: 'Reset temprano si tu rival fuerza trade antes de 1,200G.' }
    ];
  } else if ([6672, 3153, 3124, 3115, 3302].includes(id)) {
    rawBacks = [
      { name: '★ Arco Recurvado + Honda / Botas (1,300G)', gold: 1300, items: ['recurve', 'slingshot'], scoreLane: 490, desc: '+35% AS + daño on-hit inmediato hacia Matakrakens/Espada del Rey.' },
      { name: '★ Arco Recurvado + Botas (1,000G)', gold: 1000, items: ['recurve', 'boots'], scoreLane: 468, desc: '+15% AS + on-hit + movilidad temprana.' },
      { name: 'Cetro Vampírico / Espada Larga + Botas (900–1,200G)', gold: 1200, items: ['vamp', 'boots'], scoreLane: 445, desc: 'Sustain constante contra poke o trades largos.' }
    ];
  } else if ([2523, 3031, 3032, 6673, 3095, 3508].includes(id)) {
    rawBacks = [
      { name: '★ Espadón / Carcaj (1,300G)', gold: 1300, items: ['bfsword'], scoreLane: 495, desc: '+40 AD directo para dominar last-hit y all-ins de crítico.' },
      { name: '★ Picacha + Botas (1,175G)', gold: 1175, items: ['pickaxe', 'boots'], scoreLane: 466, desc: '+25 AD + movilidad en trades.' },
      { name: 'Capa de Agilidad + Espada Larga + Botas (1,250G)', gold: 1250, items: ['cloak', 'longsword', 'boots'], scoreLane: 442, desc: '+15% Crítico + AD + velocidad de línea.' }
    ];
  } else if ([3078, 6610, 3071, 6631, 3074, 3748, 2517].includes(id)) {
    rawBacks = [
      { name: '★ Tiamat / Bacteriófago + Botas (1,200–1,400G)', gold: 1350, items: [id === 3074 || id === 3748 || id === 6631 ? 'tiamat' : 'phage', 'boots'], scoreLane: 490, desc: 'Control de oleada, HP y AD de primer back bruiser.' },
      { name: '★ Brillo / Picacha + Botas (1,175G)', gold: 1175, items: [id === 3078 ? 'sheen' : 'pickaxe', 'boots'], scoreLane: 465, desc: 'Intercambio corto y empuje limpio en línea.' },
      { name: '2× Espada Larga + Botas (1,000G)', gold: 1000, items: ['longsword', 'longsword', 'boots'], scoreLane: 440, desc: 'Back estable temprano sin ceder oleada.' }
    ];
  } else {
    rawBacks = [
      { name: '★ Primer componente + Botas (1,150G)', gold: 1150, items: [effectiveDmg === 'AP' ? 'amptome' : 'pickaxe', 'boots'], scoreLane: 480, desc: 'Acelera tu pico de 1.º ítem sin sacrificar tempo de línea.' },
      { name: '★ Reset temprano + Botas (900G)', gold: 900, items: [effectiveDmg === 'AP' ? 'darkseal' : 'longsword', 'boots'], scoreLane: 452, desc: 'Movilidad + stats base tras crash en oleada 4.' },
      { name: 'Control Ward + Poción / Daga (650G)', gold: 650, items: [effectiveDmg === 'AP' ? 'amptome' : 'longsword'], scoreLane: 425, desc: 'Vuelta rápida si fuerzas pelea nivel 3–4.' }
    ];
  }
  if (laneHasHeal && rawBacks[2]) {
    rawBacks[2] = {
      name: `★ Anti-Curas (${effectiveDmg === 'AP' ? 'Orbe 800G' : 'Verdugo 800G'}) + Botas`,
      gold: 1100,
      items: [effectiveDmg === 'AP' ? 'oblivion' : 'exec', 'boots'],
      scoreLane: 486,
      desc: 'Corta un 40% la curación de tu rival de línea desde el primer reset.'
    };
  }
  return rawBacks.slice(0, 3).map((b, idx) => ({
    rank: idx + 1,
    ...b,
    resolvedItems: (b.items || []).map(k => resolveUniversalItem(k, itemCatalog, ddragonVersion))
  }));
}

function buildOption3MetaVariant({ otData, heData, compIds, effectiveDmg, pos, ddKey }) {
  // Look for genuine 2nd popular core in Lolalytics (builtBootSet3 or item1[1] >= 5% PR or item2[1])
  const baseFirst = compIds[0];
  let altCore = [];

  const altBootSet = [...(otData?.builtBootSet3 || []), ...(heData?.builtBootSet3 || [])].find(s => {
    const nonBoots = (s?.items || []).filter(id => !BOOT_ID_SET.has(id) && id !== 9999);
    return (s?.pr >= 4 || s?.n >= 20) && nonBoots.length >= 2 && nonBoots[0] !== baseFirst;
  });

  if (altBootSet?.items?.length) {
    altCore = [...altBootSet.items.filter(id => id !== 9999)];
  } else {
    const secondItem1 = [...(otData?.item1Top || []), ...(heData?.item1Top || [])].find(it => it.id && it.id !== baseFirst && !BOOT_ID_SET.has(it.id) && it.pr >= 5);
    if (secondItem1) {
      altCore = [secondItem1.id, compIds[1], compIds[2]].filter(Boolean);
    }
  }

  // Fallback variant adjustments applying user's 1v9 snowball philosophy when Champion has one dominant core
  const isSupport = pos === 'SUP' && compIds.some(id => id >= 3869 && id <= 3877);
  const items = altCore.length >= 2 ? [...altCore] : [...compIds];
  const variantDmg = inferLolalyticsDamageType(items, effectiveDmg);

  // Put Greedy Omnivamp Boots in MID AD snowball if carry auto-attacks, or Sorcs in AP snowball
  const bootIdx = items.findIndex(id => BOOT_ID_SET.has(id));
  if (String(ddKey).toLowerCase() !== 'yuumi' && !isSupport && bootIdx !== -1) {
    if (pos === 'MID' && variantDmg === 'AD' && [3006, 3158, 3047, 3111].includes(items[bootIdx])) {
      items[bootIdx] = 3008; // Grebas codiciosas (Omnivamp)
    } else if (pos === 'MID' && variantDmg === 'AP' && items[bootIdx] === 3158) {
      items[bootIdx] = 3020; // Sorcs penetración
    }
  } else if (String(ddKey).toLowerCase() !== 'yuumi' && !isSupport && bootIdx === -1 && items.length >= 1) {
    items.splice(1, 0, variantDmg === 'AP' ? 3020 : (pos === 'MID' ? 3008 : 3006));
  }

  // Fill remaining items up to 6 ONLY with matching damage-profile items & unique pen groups
  for (const cId of compIds) {
    if (items.length >= 6) break;
    if (!cId || BOOT_ID_SET.has(cId) || items.includes(cId)) continue;
    if (variantDmg === 'AD' && AP_INDICATOR_IDS.has(cId) && cId !== 3146) continue;
    if (variantDmg === 'AP' && AD_INDICATOR_IDS.has(cId) && cId !== 3146) continue;
    if ((cId === 3135 || cId === 3137) && (items.includes(3135) || items.includes(3137))) continue;
    if ([3036, 3033, 6694].includes(cId) && [3036, 3033, 6694].some(p => items.includes(p))) continue;
    items.push(cId);
  }
  const isOnHitVariant = variantDmg === 'AD' && items.some(id => [3153, 3302, 6672, 3124].includes(id)) && !items.some(id => [3031, 6676, 3032].includes(id));
  const snowballCloser = isSupport
    ? [3504, 6616, 6617, 3107]
    : variantDmg === 'AP'
      ? [4645, 3089, 3135, 3041]
      : isOnHitVariant
        ? [3153, 3302, 6333, 2517, 3091, 3026]
        : items.some(id => [3031, 6676, 3032, 2523, 6673].includes(id))
          ? [6697, 3072, 6333, 3036]
          : [2517, 6697, 6333, 3036];

  if (!isSupport && items.length >= 6 && !isOnHitVariant) {
    const fin = snowballCloser.find(id => !items.includes(id) && !((id === 3135 || id === 3137) && (items.includes(3135) || items.includes(3137))) && !([3036, 3033, 6694].includes(id) && [3036, 3033, 6694].some(p => items.includes(p))));
    if (fin) items[5] = fin;
  }
  while (items.length < 6) {
    const extra = snowballCloser.find(id => !items.includes(id) && !((id === 3135 || id === 3137) && (items.includes(3135) || items.includes(3137))) && !([3036, 3033, 6694].includes(id) && [3036, 3033, 6694].some(p => items.includes(p))));
    if (!extra) break;
    items.push(extra);
  }

  return {
    items: items.slice(0, 6),
    usedAltCore: altCore.length >= 2,
    variantDmg
  };
}

const LIFELINE_UNIQUE_GROUP = new Set([6673, 3053, 3156, 3003]);
const MPEN_GROUP = new Set([3135, 3137]);
const AD_PEN_GROUP = new Set([3036, 3033, 6694]);
const HYDRA_GROUP = new Set([3074, 3748, 6698, 6631]);

function conflictsUniqueBuildGroup(existingIds, candidateId) {
  const id = Number(candidateId || 0);
  if (MPEN_GROUP.has(id) && existingIds.some(x => MPEN_GROUP.has(Number(x)))) return true;
  if (AD_PEN_GROUP.has(id) && existingIds.some(x => AD_PEN_GROUP.has(Number(x)))) return true;
  if (LIFELINE_UNIQUE_GROUP.has(id) && existingIds.some(x => LIFELINE_UNIQUE_GROUP.has(Number(x)))) return true;
  if (HYDRA_GROUP.has(id) && existingIds.some(x => HYDRA_GROUP.has(Number(x)))) return true;
  return false;
}

function dedupeStrictItems(rawIds = [], fallbackPool = [], isYuumi = false) {
  const seen = new Set();
  const out = [];
  for (const raw of rawIds) {
    const id = Number(raw || 0);
    if (!id || id === 9999 || seen.has(id)) continue;
    if (isYuumi && BOOT_ID_SET.has(id)) continue;
    if (conflictsUniqueBuildGroup(out, id)) continue;
    seen.add(id);
    out.push(id);
  }
  for (const raw of fallbackPool) {
    if (out.length >= 6) break;
    const id = Number(raw || 0);
    if (!id || id === 9999 || seen.has(id)) continue;
    if (isYuumi && BOOT_ID_SET.has(id)) continue;
    if (conflictsUniqueBuildGroup(out, id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.slice(0, 6);
}

const HOB_FRIENDLY_SLUGS = new Set([
  'yasuo', 'yone', 'tristana', 'draven', 'kaisa', 'akshan', 'kalista', 'varus', 'twitch',
  'vi', 'xinzhao', 'briar', 'reksai', 'rengar', 'shaco', 'pyke', 'pantheon', 'darius',
  'sett', 'tahmkench', 'chogath', 'ekko', 'fizz', 'diananew'
]);
const MANA_MAGE_ITEMS = new Set([2503, 3118, 6655, 3003, 6657]);

export function classifyChampionKitStyle({ champMeta = {}, otItems6 = [], effectiveDmg = 'AD', pos = 'MID' }) {
  const slug = String(champMeta?.ddKey || champMeta?.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const tags = Array.isArray(champMeta?.tags) ? champMeta.tags : [];
  const isSupport = pos === 'SUP' && (tags.includes('Support') || otItems6.some(id => id >= 3869 && id <= 3877) || slug === 'yuumi');
  if (slug === 'yuumi') return { slug, style: 'enchanter_sup', isSupport: true, isYuumi: true, usesMana: true };
  if (isSupport) {
    if (tags.includes('Tank') || otItems6.some(id => [3190, 3109, 3050, 3876, 3869].includes(Number(id)))) {
      return { slug, style: 'tank_sup', isSupport: true, isYuumi: false, usesMana: true };
    }
    if (effectiveDmg === 'AP' && (tags.includes('Mage') || otItems6.some(id => [2503, 6653, 4645, 3157].includes(Number(id))))) {
      return { slug, style: 'mage_sup', isSupport: true, isYuumi: false, usesMana: true };
    }
    return { slug, style: 'enchanter_sup', isSupport: true, isYuumi: false, usesMana: true };
  }

  const isTankBuild = otItems6.some(id => [3084, 3068, 2504, 6665, 2502, 6662].includes(Number(id))) && !otItems6.some(id => [3031, 6676, 3089, 4645].includes(Number(id)));
  if (isTankBuild || (tags[0] === 'Tank' && effectiveDmg !== 'AP' && !otItems6.some(id => [6692, 6676, 3031].includes(Number(id))))) {
    return { slug, style: 'tank', isSupport: false, isYuumi: false, usesMana: true };
  }

  if (['yasuo', 'yone', 'tryndamere', 'masteryi', 'belveth', 'nilah', 'viego', 'irelia'].includes(slug)) {
    return { slug, style: 'crit_skirmisher_melee', isSupport: false, isYuumi: false, usesMana: !['yasuo', 'yone', 'tryndamere', 'belveth', 'viego'].includes(slug) };
  }

  if (tags.includes('Marksman') && effectiveDmg === 'AD') {
    const isBurstMarksman = ['akshan', 'tristana', 'draven', 'lucian', 'missfortune', 'caitlyn', 'samira', 'kaisa', 'graves', 'kindred', 'quinn'].includes(slug);
    return { slug, style: isBurstMarksman ? 'marksman_burst' : 'marksman_hyper', isSupport: false, isYuumi: false, usesMana: true };
  }

  if (effectiveDmg === 'AP') {
    const isMeleeOrAssassinAp = tags.includes('Assassin') || ['akali', 'katarina', 'sylas', 'ekko', 'fizz', 'diana', 'leblanc', 'elise', 'evelynn', 'kassadin', 'ahri', 'aurora', 'nidalee', 'gwen', 'kennen', 'mordekaiser', 'lillia', 'shyvana'].includes(slug);
    return {
      slug,
      style: isMeleeOrAssassinAp ? 'ap_assassin_skirmisher' : 'ap_mage_control',
      isSupport: false,
      isYuumi: false,
      usesMana: !['akali', 'katarina', 'kennen', 'mordekaiser', 'vladimir', 'rumble', 'shyvana'].includes(slug)
    };
  }

  const isLethalityCore = otItems6.some(id => [6696, 6697, 6698, 6699, 3142, 6701, 6676].includes(Number(id)));
  if (tags.includes('Assassin') || (isLethalityCore && pos !== 'TOP')) {
    return { slug, style: 'ad_assassin_caster', isSupport: false, isYuumi: false, usesMana: !['zed', 'renekton', 'riven', 'rengar', 'briar', 'aatrox'].includes(slug) };
  }
  return { slug, style: 'ad_bruiser', isSupport: false, isYuumi: false, usesMana: !['riven', 'aatrox', 'garen', 'sett', 'renekton', 'briar', 'ambessa', 'gnar', 'kled'].includes(slug) };
}

export function buildAggressiveModeSpec({
  champMeta = {},
  otData = {},
  heData = null,
  compIds = [],
  effectiveDmg = 'AD',
  pos = 'MID',
  runeById = {},
  enemyAdCount = 0,
  enemyApCount = 0,
  highEnemyHeal = false,
  laneHasHeal = false,
  enemyLanerObj = null
} = {}) {
  const kit = classifyChampionKitStyle({ champMeta, otItems6: otData?.items6 || compIds, effectiveDmg, pos });
  const baseSource = (heData?.items6?.length ? heData : otData) || {};
  const alt2Items = buildOption3MetaVariant({ otData, heData, compIds, effectiveDmg, pos, ddKey: champMeta.ddKey }).items;

  // 1. Class-sensible Aggressive Keystone + Minor Runes + Mandatory Flat HP Shard (5011)!
  let pri; let sec; let mod;
  if (kit.style === 'crit_skirmisher_melee') {
    const useHob = HOB_FRIENDLY_SLUGS.has(kit.slug);
    pri = useHob ? [9923, 8143, 8140, 8135] : [8005, 9111, 9104, 8014];
    sec = useHob ? [9111, 8017] : [8143, 8135];
    mod = [5005, 5008, 5011]; // AS + Adaptable + Salud Plana
  } else if (kit.style === 'marksman_burst') {
    const useHob = ['tristana', 'draven', 'kaisa', 'akshan', 'kalista', 'twitch'].includes(kit.slug);
    pri = useHob ? [9923, 8143, 8140, 8135] : [8005, 9111, 9104, 8017];
    sec = useHob ? [9111, 8017] : [8143, 8135];
    mod = [5005, 5008, 5011];
  } else if (kit.style === 'marksman_hyper') {
    pri = [8005, 9111, 9104, 8017]; // PTA + Triunfo + Presteza + Derribado
    sec = [8143, 8135]; // Impacto + Tesoros
    mod = [5005, 5008, 5011];
  } else if (kit.style === 'ad_assassin_caster') {
    const useHob = ['pantheon', 'rengar', 'reksai', 'shaco', 'vi', 'pyke'].includes(kit.slug);
    pri = [useHob ? 9923 : 8112, 8143, 8140, 8135]; // HoB / Electrocute + Sudden Impact + Grisly + Treasure
    sec = [9111, 8014]; // Triumph + Coup de Grace
    mod = [5008, 5008, 5011];
  } else if (kit.style === 'ad_bruiser') {
    const useHob = HOB_FRIENDLY_SLUGS.has(kit.slug);
    if (useHob) {
      pri = [9923, 8143, 8140, 8135];
      sec = [9111, 8299];
    } else if (['riven', 'ambessa', 'aatrox', 'camille', 'fiora', 'renekton', 'kled'].includes(kit.slug)) {
      pri = [8010, 9111, 9104, 8014]; // Conquistador + Triunfo + Golpe de gracia
      sec = [8143, 8135]; // Impacto + Tesoros
    } else {
      pri = [8005, 9111, 9104, 8017]; // PTA burst bruiser
      sec = [8143, 8135];
    }
    mod = [5008, 5008, 5011];
  } else if (kit.style === 'ap_assassin_skirmisher') {
    const useHob = ['ekko', 'fizz'].includes(kit.slug);
    pri = [useHob ? 9923 : 8112, 8143, 8140, 8135]; // Electrocute / HoB + Sudden Impact + Treasure
    sec = [kit.usesMana ? 8009 : 9111, 8017]; // PoM/Triumph + Cut Down
    mod = [5008, 5008, 5011];
  } else if (kit.style === 'ap_mage_control') {
    const useElec = ['syndra', 'lux', 'zoe', 'veigar', 'lissandra', 'annie', 'neeko', 'mel', 'leblanc', 'twistedfate'].includes(kit.slug);
    if (useElec) {
      pri = [8112, 8126, 8140, 8135]; // Electrocute + Cheap Shot + Treasure
      sec = [8226, 8237]; // Manaflow + Scorch
    } else {
      const hasDft = (otData?.runes?.altKeystones || []).some(k => k.id === 8992 && k.pr >= 12);
      pri = [hasDft ? 8992 : 8229, 8233, 8210, 8237]; // Comet / DFT + Absolute Focus + Scorch!
      sec = [8126, 8135]; // Cheap Shot + Treasure Hunter
    }
    mod = [5008, 5008, 5011];
  } else if (kit.style === 'mage_sup') {
    pri = [8112, 8126, 8140, 8135];
    sec = [8226, 8237];
    mod = [5008, 5008, 5011];
  } else if (kit.style === 'tank_sup') {
    pri = [8439, 8401, 8473, 8451];
    sec = [8126, 8135]; // Golpe bajo + Tesoros
    mod = [5008, 5008, 5011];
  } else if (kit.style === 'enchanter_sup') {
    pri = [8214, 8226, 8233, 8237]; // Aery + Absolute Focus + Scorch
    sec = [8126, 8135];
    mod = [5008, 5008, 5011];
  } else {
    // Tank top/jgl aggressive
    pri = [8437, 8401, 8473, 8451];
    sec = [8126, 8135];
    mod = [5005, 5008, 5011];
  }

  const runes = resolveLolalyticsRunePayload({
    runeData: { pri, sec, mod },
    runeById,
    fallbackSetKey: effectiveDmg === 'AP' ? 'elec_carry' : 'hob_carry',
    champName: champMeta.name || kit.slug,
    labelSuffix: '1. Agresiva · Carrilear',
    preferredDmg: effectiveDmg
  });

  // 2. Aggressive Items: Lolalytics base -> drop passive Tear/GA early, boost snowball/burst spikes & aggressive boots
  const items = [...(baseSource.items6 || compIds)].map(Number).filter(Boolean);
  const bIdx = items.findIndex(id => BOOT_ID_SET.has(id));
  if (!kit.isYuumi && bIdx !== -1) {
    if (enemyAdCount >= 4) items[bIdx] = 3047;
    else if (enemyApCount >= 4) items[bIdx] = 3111;
    else if (kit.style === 'crit_skirmisher_melee' || kit.style.startsWith('marksman')) items[bIdx] = pos === 'MID' && kit.slug === 'akshan' ? 3008 : 3006;
    else if (effectiveDmg === 'AP' && !kit.isSupport) items[bIdx] = 3020; // Sorcs
    else if (pos === 'MID' && effectiveDmg === 'AD') items[bIdx] = 3008; // Grebas codiciosas omnivamp
  }

  // Replace defensive/passive scaling slots with early burst carry spikes
  if (effectiveDmg === 'AP' && !kit.isSupport && kit.style !== 'tank') {
    const swapOut = new Set([6657, 3003, 3116, 3102, 3110]);
    const burstIn = [4645, 4646, 3089, 3041, 3157];
    for (let i = 0; i < items.length; i++) {
      if (swapOut.has(items[i])) {
        const rep = burstIn.find(c => !items.includes(c) && !conflictsUniqueBuildGroup(items, c));
        if (rep) items[i] = rep;
      }
    }
    if (items.length >= 6 && ![3089, 4645, 3041].includes(items[5])) {
      const fin = [3089, 3041, 4646].find(c => !items.includes(c) && !conflictsUniqueBuildGroup(items, c));
      if (fin && !MPEN_GROUP.has(items[5])) items[5] = fin;
    }
  } else if (effectiveDmg === 'AD' && !kit.isSupport && kit.style !== 'tank') {
    const swapOut = new Set([3026, 3143, 6665, 2504, 3065]);
    const aggIn = kit.style === 'ad_assassin_caster' || kit.style === 'ad_bruiser'
      ? [6697, 6699, 6698, 2517, 6333, 3036]
      : [6697, 6676, 3031, 3072, 3036];
    for (let i = 0; i < items.length; i++) {
      if (swapOut.has(items[i])) {
        const rep = aggIn.find(c => !items.includes(c) && !conflictsUniqueBuildGroup(items, c));
        if (rep) items[i] = rep;
      }
    }
    if (highEnemyHeal || laneHasHeal) {
      const ldrIdx = items.indexOf(3036);
      if (ldrIdx !== -1) items[ldrIdx] = 3033;
    }
    // Inject hubris or collector on carry snowball slot 6 if missing defense requirement
    if (items.length >= 6 && ![3031, 3036, 3033, 6694, 6697, 2517].includes(items[5])) {
      const fin = aggIn.find(c => !items.includes(c) && !conflictsUniqueBuildGroup(items, c));
      if (fin) items[5] = fin;
    }
  }
  const cleanIds = dedupeStrictItems(items, alt2Items, kit.isYuumi);

  // 3. Aggressive Starter & Spells
  const starterIds = pos === 'JGL'
    ? [effectiveDmg === 'AP' ? 1102 : 1101, 2003]
    : pos === 'SUP'
      ? [3865, 2003]
      : [effectiveDmg === 'AP' ? 1056 : 1055, 2003];
  const spellIds = pos === 'JGL' ? [11, 4] : [14, 4]; // Ignite + Flash in lane!
  const topNames = cleanIds.filter(id => !BOOT_ID_SET.has(id)).slice(0, 3).map(id => ID_TO_ITEM_KEY[String(id)] ? EXTENDED_ITEMS[ID_TO_ITEM_KEY[String(id)]]?.name : `#${id}`).join(' → ');
  return {
    items6: cleanIds,
    runes,
    starterIds,
    spellIds,
    bootId: cleanIds.find(id => BOOT_ID_SET.has(id)) || 0,
    bootReason: `Botas ofensivas de línea (${pos}): prioriza daño/movilidad temprana`,
    spellReason: pos === 'JGL'
      ? 'Castigo + Destello para invadir y forzar objetivos.'
      : `Ignición + Destello: máxima presión de solo-kill Nv.1–6${enemyLanerObj ? ` vs ${enemyLanerObj.name}` : ''}.`,
    routeReasonFn: resolvedNames => `Runas agresivas (${runes.keystoneName} + ${runes.shortSubLabel.split('|')[1]?.trim() || 'Tesoros'} + Salud Plana +65 HP): ${resolvedNames}.`,
    topNamesPreview: topNames
  };
}

export function buildSafeLateModeSpec({
  champMeta = {},
  otData = {},
  compIds = [],
  effectiveDmg = 'AD',
  pos = 'MID',
  runeById = {},
  enemyAdCount = 0,
  enemyApCount = 0,
  highEnemyCC = false,
  highEnemyHeal = false,
  enemyApRatio = 45,
  enemyAdRatio = 55,
  hasSuppression = false,
  enemyLanerObj = null
} = {}) {
  const kit = classifyChampionKitStyle({ champMeta, otItems6: otData?.items6 || compIds, effectiveDmg, pos });
  const enemyKey = String(enemyLanerObj?.ddKey || enemyLanerObj?.name || '');
  const isMeleeBurstLane = /Renekton|Pantheon|Zed|Talon|Qiyana|Fizz|Yasuo|Yone|Rengar|Khazix|Ambessa|Diana|Akali|Irelia/i.test(enemyKey);

  // 1. Class-sensible Safe + Scaling Runes + Mandatory Scaling HP Shard (5001)!
  let pri; let sec; let mod;
  const resolveSlot2 = isMeleeBurstLane && enemyApRatio < 52 ? 8473 : 8444; // Bone Plating vs melee burst, Second Wind vs poke/general
  const resolveSlot3 = highEnemyCC ? 8242 : 8451; // Unflinching vs heavy CC, else Overgrowth scaling HP!

  if (kit.style === 'crit_skirmisher_melee' || kit.style === 'marksman_burst' || kit.style === 'marksman_hyper') {
    const useFleet = kit.slug === 'yasuo' || kit.slug === 'yone' || kit.slug === 'akshan' || kit.style === 'marksman_burst' || ['vayne', 'caitlyn', 'jhin', 'smolder', 'sivir'].includes(kit.slug);
    pri = [useFleet ? 8021 : 8008, kit.slug === 'yasuo' || kit.slug === 'yone' ? 9101 : 8009, 9103, 8299]; // Fleet / LT + Sustain + Bloodline + Last Stand
    if (!useFleet && kit.style === 'marksman_hyper') pri = [8008, 9101, 9103, 8017];
    sec = [resolveSlot2, resolveSlot3]; // Second Wind/Bone Plating + Overgrowth
    mod = [5005, 5008, 5001]; // AS + Adaptable + Vida por Escalado!
  } else if (kit.style === 'ad_assassin_caster') {
    pri = [8010, 9111, 9105, 8299]; // Conqueror scaling survivability (instead of Electrocute glass cannon)
    sec = [resolveSlot2, resolveSlot3];
    mod = [5008, 5008, 5001];
  } else if (kit.style === 'ad_bruiser') {
    pri = [kit.slug === 'ambessa' || kit.slug === 'camille' || kit.slug === 'fiora' ? 8437 : 8010, 9111, 9105, 8299];
    sec = pri[0] === 8437 ? [9111, 8299] : [resolveSlot2, resolveSlot3];
    mod = [5008, 5008, 5001];
  } else if (kit.style === 'ap_assassin_skirmisher') {
    const useFleet = ['akali', 'kassadin'].includes(kit.slug);
    pri = [useFleet ? 8021 : 8010, kit.usesMana ? 8009 : 9111, 9105, 8299]; // Fleet or Conq sustain + Overgrowth/Second Wind!
    sec = [resolveSlot2, resolveSlot3];
    mod = [5008, 5008, 5001];
  } else if (kit.style === 'ap_mage_control') {
    const usePhase = ['cassiopeia', 'ryze', 'vladimir', 'orianna', 'viktor', 'taliyah', 'syndra'].includes(kit.slug);
    pri = [usePhase ? 8230 : 8214, 8226, 8210, 8236]; // Phase Rush / Aery + Manaflow + Transcendence + Gathering Storm!
    sec = [resolveSlot2, resolveSlot3];
    mod = [5007, 5008, 5001]; // AH + Adaptable + Vida por Escalado!
  } else if (kit.isSupport) {
    pri = kit.style === 'tank_sup' ? [8465, 8463, 8473, 8451] : [8214, 8226, 8210, 8236];
    sec = kit.style === 'tank_sup' ? [8345, 8347] : [8444, 8453];
    mod = [5007, 5008, 5001];
  } else {
    pri = [8437, 8401, 8444, 8451];
    sec = [8345, 8347];
    mod = [5005, 5008, 5001];
  }

  const runes = resolveLolalyticsRunePayload({
    runeData: { pri, sec, mod },
    runeById,
    fallbackSetKey: 'conq_carry',
    champName: champMeta.name || kit.slug,
    labelSuffix: '3. Segura · Escalar Late',
    preferredDmg: effectiveDmg
  });

  // 2. Late-Scaling + Defensive Items (Def Boots + RoA/Seraph/Zhonya/Riftmaker OR Cleaver/Shojin/Sterak/DD/Shieldbow/BT/Jak'Sho)
  const items = [...(otData?.items6 || compIds)].map(Number).filter(Boolean);
  let defBootId = 0;
  if (!kit.isYuumi) {
    const preferMercs = enemyApCount >= enemyAdCount || highEnemyCC || enemyApRatio >= 48 || hasSuppression;
    defBootId = preferMercs ? 3111 : 3047;
    if (enemyAdCount >= 4) defBootId = 3047;
    else if (enemyApCount >= 4) defBootId = 3111;
    const bIdx = items.findIndex(id => BOOT_ID_SET.has(id));
    if (bIdx !== -1) items[bIdx] = defBootId;
    else items.splice(1, 0, defBootId);
  }

  if (effectiveDmg === 'AP' && !kit.isSupport && kit.style !== 'tank') {
    const manaMage = kit.usesMana && kit.style === 'ap_mage_control';
    // Inject RoA (6657) or Seraph (3003) in place of burst/snowball for Mana Control Mages
    if (manaMage) {
      if (!items.includes(3003) && !items.includes(6657)) {
        const earlySwapIdx = items.findIndex(id => [4646, 6655, 4645].includes(id));
        if (earlySwapIdx !== -1) items[earlySwapIdx] = 3003; // Arcángel (escudo + late AH/AP)
        else if (items.length >= 3) items[2] = 6657; // Vara de las edades
      }
    } else if (kit.style === 'ap_assassin_skirmisher') {
      // Skirmisher AP safe: Riftmaker / Liandry + Zhonya + Banshee
      if (!items.includes(4633) && !items.includes(6653)) {
        const idx2 = items.findIndex((id, i) => i >= 2 && [4646, 3041, 3100].includes(id));
        if (idx2 !== -1) items[idx2] = 4633; // Creagrietas (HP + Omnivamp)
      }
    }
    // Remove Mejai (snowball trap when playing safe!) and put Zhonya + Banshee + Rabadon/MPen late
    const mejaiIdx = items.indexOf(3041);
    if (mejaiIdx !== -1) items[mejaiIdx] = 3157;
    const ensureLateAp = [3157, 3102, 3089, 3137];
    for (const req of ensureLateAp.slice(0, 2)) {
      if (!items.includes(req) && !conflictsUniqueBuildGroup(items, req) && items.length >= 5) {
        const replacePos = req === 3157 ? 4 : 5;
        if (!MPEN_GROUP.has(items[replacePos]) && items[replacePos] !== 3089) items[replacePos] = req;
      }
    }
    if (highEnemyHeal && !items.includes(3165) && items.length >= 6) items[5] = 3165;
  } else if (effectiveDmg === 'AD' && !kit.isSupport && kit.style !== 'tank') {
    if (kit.style === 'crit_skirmisher_melee' || kit.style.startsWith('marksman')) {
      // Ensure Immortal Shieldbow (if no Lifeline), Bloodthirster/DD, GA/Jak'Sho
      const lethalOut = [6697, 6701, 3179, 3142];
      for (let i = 0; i < items.length; i++) {
        if (lethalOut.includes(items[i])) {
          const safeIn = [6673, 3072, 6333, 3026].find(c => !items.includes(c) && !conflictsUniqueBuildGroup(items, c));
          if (safeIn) items[i] = safeIn;
        }
      }
      if (!items.includes(6673) && !conflictsUniqueBuildGroup(items, 6673) && items.length >= 4 && items[0] !== 6673) {
        const targetS = items.findIndex((id, i) => i >= 2 && [3094, 3085, 3046, 2523].includes(id));
        if (targetS !== -1) items[targetS] = 6673;
      }
      const lateSafePool = hasSuppression ? [3139, 3072, 6333, 3026] : (enemyApRatio >= 58 || enemyApCount >= 3) ? [2504, 3091, 3072, 6333] : [6333, 3026, 3072, 6665];
      if (items.length >= 6 && ![6333, 3026, 3139, 6665, 2504, 3072].includes(items[5])) {
        const fin = lateSafePool.find(c => !items.includes(c) && !conflictsUniqueBuildGroup(items, c));
        if (fin) items[5] = fin;
      }
    } else {
      // AD Bruiser / Caster -> drop lethality traps (Hubris/Opportunity/Voltaic) for Shojin/Cleaver/Sterak/DD/Jak'Sho!
      const lethalOut = [6697, 6701, 3179, 6699];
      const bruiserLate = [3071, 3161, 6610, 6333, (enemyApRatio >= 55 ? 3156 : 3053), 6665];
      for (let i = 0; i < items.length; i++) {
        if (lethalOut.includes(items[i])) {
          const rep = bruiserLate.find(c => !items.includes(c) && !conflictsUniqueBuildGroup(items, c));
          if (rep) items[i] = rep;
        }
      }
      if (items.length >= 6 && ![6665, 3053, 3156, 6333, 3026, 3139].includes(items[5])) {
        const fin = [6665, 6333, enemyApRatio >= 55 ? 3156 : 3053, 3026].find(c => !items.includes(c) && !conflictsUniqueBuildGroup(items, c));
        if (fin) items[5] = fin;
      }
    }
    if (highEnemyHeal) {
      const ldrIdx = items.indexOf(3036);
      if (ldrIdx !== -1) items[ldrIdx] = 3033;
    }
  }

  const safeFallbackPool = kit.isYuumi
    ? [3504, 6616, 6617, 3222, 3107, 3109]
    : effectiveDmg === 'AP'
      ? [3157, 3102, 3089, 3135, 6653]
      : [6333, 3026, 6665, 3072, 3036];
  const cleanIds = dedupeStrictItems(items, safeFallbackPool, kit.isYuumi);

  // 3. Defensive Starter & Spells
  const starterIds = pos === 'JGL'
    ? [1103, 2003] // Plántula Musgolomo (escudo + tenacidad!)
    : pos === 'SUP'
      ? [3865, 2003]
      : (kit.style === 'ap_mage_control' ? [1056, 2003] : [1054, 2003]); // Escudo de Doran!

  let spellIds;
  let spellReason;
  if (pos === 'JGL') {
    spellIds = [11, 4];
    spellReason = 'Castigo + Destello con Retoño de Pisamusgo para tenacidad y teamfight.';
  } else if (pos === 'ADC') {
    spellIds = hasSuppression ? [1, 4] : [21, 4];
    spellReason = hasSuppression
      ? 'Purificación + Destello: rompe CC puntual rival para seguir haciendo DPS en late.'
      : 'Barrera + Destello: maximiza supervivencia en línea y peleas de late.';
  } else if (pos === 'SUP') {
    spellIds = [3, 4];
    spellReason = 'Extenuación + Destello: protege a tu carry ante cualquier asesino.';
  } else if (isMeleeBurstLane) {
    spellIds = [3, 4];
    spellReason = `Extenuación + Destello: corta el all-in burst de ${enemyLanerObj?.name || 'tu rival'} para escalar seguro.`;
  } else {
    spellIds = [12, 4];
    spellReason = 'Teleportación + Destello: evita perder oleadas, resetea gratis y domina el macro de late.';
  }

  return {
    items6: cleanIds,
    runes,
    starterIds,
    spellIds,
    bootId: defBootId,
    bootReason: defBootId === 3111 ? 'Botas de Mercurio defensivas (Segura · Escalar)' : defBootId === 3047 ? 'Punteras de Acero Revestidas defensivas (Segura · Escalar)' : 'Sin botas',
    spellReason,
    routeReasonFn: resolvedNames => `Runas defensivas/late (${runes.keystoneName} + Valor/Scaling + Vida escalable +10–180 HP): ${resolvedNames}.`
  };
}

// ============================================================================
// 4. UNIVERSAL ADAPTIVE PRESETS FOR IN-GAME OVERLAY ENGINE
// ============================================================================
export function getUniversalInGamePresets(championName = '', itemCatalog = {}, champMetaOverride = null, opts = {}) {
  const meta = champMetaOverride || { name: championName, ddKey: championName };
  const pos = String(opts.position || 'MID').toUpperCase();
  const cls = classifyUniversalChampion(meta, pos);
  const bp = cls.blueprint;
  const lolaPair = getLolalyticsPairSync(meta.ddKey || championName, pos);
  const enemyKey = opts.enemyLanerDdKey || opts.enemyLaner || '';
  const matchupEntry = enemyKey ? getLolalyticsMatchupSync(meta.ddKey || championName, enemyKey, pos) : null;
  const threeModes = buildPureLolalyticsThreeModes({
    champMeta: meta,
    pos,
    dmg: cls.dmg,
    lolaPair,
    matchupEntry,
    enemyLanerObj: opts.enemyLanerName ? { name: opts.enemyLanerName, ddKey: enemyKey } : (enemyKey ? { name: enemyKey, ddKey: enemyKey } : null),
    itemCatalog
  });

  if (threeModes) {
    return {
      singleCarryMode: false,
      fromLolalytics: true,
      dmgType: threeModes.effectiveDmg,
      blueprintKey: cls.blueprintKey,
      bootReason: threeModes.compBuild.bootReason,
      comp: { mode: 'comp', label: `2. ${threeModes.compBuild.label}`, itemIds: threeModes.compBuild.buildItems.map(i => String(i.id)) },
      lane: { mode: 'lane', label: `1. ${threeModes.laneBuild.label}`, itemIds: threeModes.laneBuild.buildItems.map(i => String(i.id)) },
      snowball: { mode: 'snowball', label: `3. ${threeModes.snowballBuild.label}`, itemIds: threeModes.snowballBuild.buildItems.map(i => String(i.id)) }
    };
  }

  let coreKeys = [...(cls.sig?.core || bp.core)];
  if ((cls.blueprintKey === 'ad_caster_assassin' || cls.blueprintKey === 'lethality_reset') && opts.highEnemyTank) {
    coreKeys = [...ARCHETYPE_BLUEPRINTS.skirmisher_raidboss.core];
  } else if (cls.slug === 'katarina' && (opts.highEnemyTank || Number(opts.allyAp || 0) >= 2)) {
    coreKeys = [...ARCHETYPE_BLUEPRINTS.ad_onhit_kata.core];
  }
  const bootSel = selectCarryBoots({
    pos,
    dmg: cls.dmg,
    enemyAdCount: Number(opts.enemyAdCount || 0),
    enemyApCount: Number(opts.enemyApCount || 0),
    highEnemyCC: Boolean(opts.highEnemyCC),
    enemyApRatio: Number(opts.enemyApRatio ?? 45),
    enemyIsAp: Boolean(opts.enemyIsAp)
  });
  const bIdx = coreKeys.findIndex(k => BOOT_KEYS.has(k));
  if (bIdx !== -1) coreKeys[bIdx] = bootSel.bootKey;

  const toIds = keys => keys.map(k => resolveUniversalItem(k, itemCatalog).id);
  const compIds = toIds(coreKeys);
  return {
    singleCarryMode: false,
    dmgType: cls.dmg,
    blueprintKey: cls.blueprintKey,
    bootReason: bootSel.reason,
    comp: { mode: 'comp', label: '2. Más Común', itemIds: compIds },
    lane: { mode: 'lane', label: '1. Mayor Winrate', itemIds: compIds },
    snowball: { mode: 'snowball', label: '3. Contra Matchup', itemIds: compIds }
  };
}

// ============================================================================
// 5. FULL ITERO-STYLE SINGLE CARRY EVALUATION FOR ANY CHAMPION
// ============================================================================
function orderApEndgameSlots({ highEnemyTank, enemyTank = 0, compBurstThreats = 0, enemyAdRatio = 45, enemyApCount = 0, enemyApRatio = 45, hasSuppression = false }) {
  // Void Staff before Rabadon when enemies stack heavy frontline/MR (2+ real tanks, enemyTank >= 5.8)
  const needsVoidEarly = Boolean(enemyTank >= 5.8 || (highEnemyTank && enemyTank === 0));
  const needsZhonyaEarly = Boolean(compBurstThreats >= 2 || enemyAdRatio >= 65);
  const needsBanshee = Boolean(enemyApCount >= 4 || enemyApRatio >= 55 || hasSuppression);

  let order;
  if (needsVoidEarly && needsZhonyaEarly) {
    order = ['voidstaff', 'zhonya', 'rabadon'];
  } else if (needsVoidEarly) {
    order = ['voidstaff', 'rabadon', 'zhonya'];
  } else if (needsZhonyaEarly) {
    order = ['zhonya', 'rabadon', 'voidstaff'];
  } else {
    // No MR / no tanks / sin burst extremo -> Rabadon 4.º antes que Void y Zhonya
    order = ['rabadon', 'voidstaff', 'zhonya'];
  }

  if (needsBanshee) {
    order[2] = 'banshee';
  }
  return order;
}

function adaptCoreToCompo(baseKeys, { dmg, blueprintKey, bootKey, highEnemyHeal, highEnemyTank, enemyTank = 0, compBurstThreats = 0, enemyApRatio, enemyAdRatio, enemyApCount = 0, hasSuppression }) {
  const keys = [...baseKeys];
  const applied = [];

  const bootIdx = keys.findIndex(k => BOOT_KEYS.has(k));
  if (bootIdx !== -1 && bootKey) {
    keys[bootIdx] = bootKey;
  }

  if (dmg === 'AP') {
    const apLateSlots = orderApEndgameSlots({
      highEnemyTank,
      enemyTank,
      compBurstThreats,
      enemyAdRatio,
      enemyApCount,
      enemyApRatio,
      hasSuppression
    });
    if (['ap_assassin_skirmisher', 'ap_onhit_kata', 'ap_onhit_carry', 'ap_burst_carry', 'ap_dot_mage', 'ap_raidboss_omnivamp', 'hybrid_raidboss'].includes(blueprintKey)) {
      keys[3] = apLateSlots[0];
      keys[4] = apLateSlots[1];
      keys[5] = apLateSlots[2];
      for (const k of apLateSlots) {
        if (k === 'voidstaff' && enemyTank >= 5.8) applied.push('voidstaff');
        if (k === 'zhonya' && (compBurstThreats >= 2 || enemyAdRatio >= 65)) applied.push('zhonya');
        if (k === 'banshee') applied.push('banshee');
      }
    } else if (blueprintKey === 'support_mage_carry') {
      keys[4] = apLateSlots[1] === 'rabadon' ? 'voidstaff' : apLateSlots[1];
      keys[5] = apLateSlots[2] === 'banshee' ? 'banshee' : 'zhonya';
    } else if (blueprintKey === 'ap_tank_carry') {
      if (enemyAdRatio >= 62) { keys[5] = highEnemyHeal ? 'thornmail' : 'randuin'; applied.push(keys[5]); }
      else if (compBurstThreats >= 2) { keys[4] = 'zhonya'; applied.push('zhonya'); }
    } else if (blueprintKey === 'support_carry') {
      if (highEnemyHeal) { keys[5] = 'morello'; applied.push('morello'); }
    }
    if (highEnemyHeal) {
      applied.push('morello');
    }
    return { keys, applied };
  }

  if (blueprintKey === 'tank_raidboss') {
    if (highEnemyHeal) {
      keys[5] = 'thornmail';
      applied.push('thornmail');
    } else if (enemyAdRatio >= 60 && enemyApCount < 3) {
      keys[5] = 'randuin';
      applied.push('randuin');
    }
    if (highEnemyTank && !keys.includes('cleaver') && enemyAdRatio < 70) {
      // Overlord (2501) stays slot 3 unless swapping for utility
    }
    return { keys, applied };
  }

  if (highEnemyHeal) {
    if (blueprintKey === 'kraken_crit_carry' || blueprintKey === 'hypercarry_crit' || blueprintKey === 'ad_caster_assassin') {
      const ldrIdx = keys.indexOf('ldr');
      if (ldrIdx !== -1) { keys[ldrIdx] = 'mortal'; applied.push('mortal'); }
    } else if (blueprintKey === 'skirmisher_raidboss') {
      const cIdx = keys.indexOf('cleaver');
      if (cIdx !== -1) { keys[cIdx] = 'chempunk'; applied.push('chempunk'); }
    } else if (blueprintKey !== 'ad_onhit_kata' && blueprintKey !== 'onhit_shred') {
      const ldrIdx = keys.indexOf('ldr');
      const serIdx = keys.indexOf('serylda');
      if (ldrIdx !== -1) { keys[ldrIdx] = 'mortal'; applied.push('mortal'); }
      else if (serIdx !== -1) { keys[serIdx] = 'mortal'; applied.push('mortal'); }
    } else {
      applied.push('mortal');
    }
  }

  if (highEnemyTank && blueprintKey !== 'ad_onhit_kata' && blueprintKey !== 'onhit_shred') {
    if (!keys.some(k => ['ldr', 'mortal', 'terminus', 'cleaver', 'serylda'].includes(k))) {
      const penSlot = (blueprintKey === 'kraken_crit_carry' || blueprintKey === 'hypercarry_crit') ? 4 : 3;
      keys[penSlot] = (blueprintKey === 'kraken_crit_carry' || blueprintKey === 'hypercarry_crit') ? 'ldr' : 'cleaver';
      applied.push(keys[penSlot]);
    }
  }

  const apThreshold = (blueprintKey === 'kraken_crit_carry' || blueprintKey === 'hypercarry_crit' || blueprintKey === 'ad_caster_assassin' || blueprintKey === 'skirmisher_raidboss' || blueprintKey === 'ad_onhit_kata' || blueprintKey === 'onhit_shred') ? 70 : 55;
  const needReactiveMaw = (enemyApCount >= 4 || enemyApRatio >= apThreshold) && !keys.some(k => ['maw', 'wits', 'kaenic', 'banshee', 'visage'].includes(k));

  if (hasSuppression) {
    keys[5] = 'mercurial';
    applied.push('mercurial');
  } else if (needReactiveMaw) {
    keys[5] = (blueprintKey === 'onhit_shred' || blueprintKey === 'ad_onhit_kata') ? 'wits' : 'maw';
    applied.push(keys[5]);
  } else if (enemyAdRatio >= 75 && !keys.some(k => ['dd', 'zhonya', 'ga', 'randuin', 'steelcaps'].includes(k))) {
    keys[5] = 'dd';
    applied.push('dd');
  }

  return { keys, applied };
}

function buildUniversalSituational({ dmg, blueprintKey, highEnemyHeal, hasSuppression, enemyApRatio, applied }) {
  if (dmg === 'AP') {
    return [
      { key: 'voidstaff', ...resolveUniversalItem('voidstaff'), tag: 'PEN 40%', applied: applied.includes('voidstaff'), reason: 'Obligatorio si acumulan Resistencia Mágica.' },
      { key: 'zhonya', ...resolveUniversalItem('zhonya'), tag: 'ANTI-BURST AD', applied: applied.includes('zhonya'), reason: 'Estasis 2.5s contra asesinos AD para sobrevivir y seguir carreando.' },
      { key: 'banshee', ...resolveUniversalItem('banshee'), tag: 'ESCUDO ANTI-CC', applied: applied.includes('banshee') || hasSuppression, reason: 'Bloquea iniciación puntual (Malzahar, Vi, Blitz, Syndra).' },
      { key: 'morello', ...resolveUniversalItem('morello'), tag: 'CORTACURAS 40%', applied: highEnemyHeal || applied.includes('morello'), reason: 'Compra Orbe del Olvido (800G) temprano si curan (Aatrox/Sylas/Soraka).' }
    ];
  }
  return [
    { key: 'mortal', ...resolveUniversalItem(blueprintKey === 'skirmisher_raidboss' ? 'chempunk' : 'mortal'), tag: 'ANTI-CURAS 40%', applied: highEnemyHeal || applied.includes('mortal') || applied.includes('chempunk'), reason: 'Compra Verdugo (800G) temprano si tienen Aatrox, Briar, Sylas o Soraka.' },
    { key: 'dd', ...resolveUniversalItem('dd'), tag: 'ANTI-BURST / RESETS', applied: applied.includes('dd'), reason: 'Difiere el 30% del burst y te cura tras cada baja para seguir en 1v5.' },
    { key: enemyApRatio >= 50 ? 'maw' : 'sundered', ...resolveUniversalItem(enemyApRatio >= 50 ? 'maw' : 'sundered'), tag: enemyApRatio >= 50 ? 'ANTI-AP + OMNIVAMP' : 'BRUISER TODO-EN-UNO', applied: applied.includes('maw'), reason: enemyApRatio >= 50 ? 'Escudo anti-magia + Omnivamp al activarse.' : 'Crítico + Curación + Vida estilo Riven para aguantar peleas.' },
    { key: hasSuppression ? 'mercurial' : 'endless', ...resolveUniversalItem(hasSuppression ? 'mercurial' : 'endless'), tag: hasSuppression ? 'QSS ANTI-CC' : 'OMNIVAMP + TENACIDAD', applied: hasSuppression || applied.includes('mercurial'), reason: hasSuppression ? 'Limpia Malzahar / Skarner / Mordekaiser al instante.' : '+65 AD + Omnivamp + 20% Tenacidad + Haste para carrilear.' }
  ];
}

const AP_EXTENDED_INDICATOR_IDS = new Set([
  ...AP_INDICATOR_IDS, 3041, 1082, 3165, 3020, 1056
]);
const AD_EXTENDED_INDICATOR_IDS = new Set([
  ...AD_INDICATOR_IDS, 1083, 1055, 3006, 3008
]);

/**
 * Ensures every Summoner's Rift Item Set includes Refillable Potion (2031), Control Wards (2055),
 * trinkets (3340/3364/3363), Dark Seal (1082) + Mejai's (3041) for AP/Hybrid builds, and Cull (1083) for AD builds.
 */
export function enrichSummonersRiftItemSet(itemSet, { dmg = '', starterId = '' } = {}) {
  if (!itemSet || !Array.isArray(itemSet.blocks) || !itemSet.blocks.length) return itemSet;
  const uidSuffix = String(itemSet.uidSuffix || '').toLowerCase();
  const isAramOrMayhem =
    uidSuffix.startsWith('mayhem') ||
    itemSet.map === 'HA' ||
    (Array.isArray(itemSet.associatedMaps) && itemSet.associatedMaps.length === 1 && Number(itemSet.associatedMaps[0]) === 12) ||
    /\[MAVA MAYHEM\]/i.test(String(itemSet.title || ''));
  if (isAramOrMayhem) return itemSet;

  const dedup = arr => (arr || []).filter((v, i, list) => v?.id && list.findIndex(x => String(x.id) === String(v.id)) === i);

  const allIds = [];
  for (const b of itemSet.blocks) {
    for (const it of (b?.items || [])) {
      if (it?.id) allIds.push(Number(it.id));
    }
  }
  let apHits = 0;
  let adHits = 0;
  for (const id of allIds) {
    if (AP_EXTENDED_INDICATOR_IDS.has(id)) apHits++;
    if (AD_EXTENDED_INDICATOR_IDS.has(id)) adHits++;
  }

  const normDmg = String(dmg || '').toUpperCase();
  const detectedDmg = inferLolalyticsDamageType(allIds, normDmg || (apHits > adHits ? 'AP' : 'AD'));
  const isAp = detectedDmg === 'AP' || (normDmg === 'AP' && adHits === 0) || String(starterId) === '1056';
  const isHybrid = apHits >= 2 && adHits >= 2;
  const includeApSnowball = isAp || isHybrid;
  const includeAdSnowball = !isAp || isHybrid;

  const earlyExtras = [
    { id: '2031', count: 1 }, // Poción Reutilizable
    { id: '2055', count: 1 }, // Centinela de Control
    ...(includeApSnowball ? [{ id: '1082', count: 1 }] : []), // El Sello de la Oscuridad
    ...(includeAdSnowball ? [{ id: '1083', count: 1 }] : []), // Sacrificar (Cull)
    { id: '3340', count: 1 } // Centinela Invisible
  ];

  const blocks = itemSet.blocks.map((b, idx) => {
    const cleanItems = dedup(b?.items || []);
    if (idx === 0) {
      return { ...b, items: dedup([...cleanItems, ...earlyExtras]) };
    }
    return { ...b, items: cleanItems };
  });

  const extrasItems = dedup([
    { id: '2031', count: 1 },
    { id: '2055', count: 2 },
    ...(includeApSnowball ? [{ id: '1082', count: 1 }, { id: '3041', count: 1 }] : []),
    ...(includeAdSnowball ? [{ id: '1083', count: 1 }] : []),
    { id: '3340', count: 1 },
    { id: '3364', count: 1 },
    { id: '3363', count: 1 }
  ]);
  const snowballTag = includeApSnowball && includeAdSnowball
    ? 'Sello / Mejai / Cull'
    : includeApSnowball
      ? 'Sello / Mejai'
      : 'Cull';
  const extrasBlock = {
    type: `Consumibles · Reutilizable, Control Wards y ${snowballTag}`,
    items: extrasItems
  };

  const existingExtrasIdx = blocks.findIndex(b => /consumibles\s*·/i.test(String(b?.type || '')));
  if (existingExtrasIdx !== -1) {
    blocks[existingExtrasIdx] = extrasBlock;
  } else {
    const coreIdx = blocks.findIndex(b => /build\s*(core|lolalytics|personalizada)/i.test(String(b?.type || '')));
    const insertAt = coreIdx !== -1 ? coreIdx + 1 : Math.min(1, blocks.length);
    blocks.splice(insertAt, 0, extrasBlock);
  }

  return { ...itemSet, blocks };
}

export function makeUniversalItemSet({ champMeta, pos, modeTitle, starter, bestBacks = [], buildItems = [], situationalList = [], superBuild = null, extraEarlyIds = [], buildBlockPrefix = 'Build LoLalytics', dmg = '' }) {
  const dedup = arr => arr.filter((v, i, list) => v?.id && list.findIndex(x => String(x.id) === String(v.id)) === i);
  const startItems = dedup([
    { id: String(starter.id), count: 1 },
    { id: '2003', count: 1 },
    { id: '2031', count: 1 },
    { id: '2055', count: 1 },
    ...extraEarlyIds.map(id => ({ id: String(id), count: 1 }))
  ]);
  const backBlocks = (bestBacks || []).map((b, idx) => ({
    type: `${idx + 2}. Back #${idx + 1} (${b.gold}G) — ${b.name.replace(/★\s*/g, '')}`,
    items: dedup((b.resolvedItems || []).map(it => ({ id: String(it.id), count: 1 })))
  }));
  const blocks = [
    { type: `1. Inicio (${starter.name} ${starter.gold}G) + Reutilizable + Pink`, items: startItems },
    ...backBlocks,
    { type: `${backBlocks.length ? 5 : 2}. ${buildBlockPrefix} · ${modeTitle}`, items: dedup(buildItems.map(it => ({ id: String(it.id), count: 1 }))) }
  ];
  if (Array.isArray(situationalList) && situationalList.length) {
    blocks.push({ type: `6. Situacionales (${modeTitle})`, items: dedup([...situationalList.map(it => ({ id: String(it.id), count: 1 })), { id: '2055', count: 2 }]) });
  }
  if (superBuild && superBuild.title) {
    blocks.push({ type: `7. Super Build Min 40+ (${superBuild.title.replace(/★\s*/g, '')})`, items: dedup((superBuild.resolvedItems || []).map(it => ({ id: String(it.id), count: 1 }))) });
  }
  return enrichSummonersRiftItemSet({
    title: `[MAVA COACH] ${champMeta.name} (${pos}) · ${modeTitle} 26.23`,
    associatedChampions: [Number(champMeta.id || 0)].filter(Boolean),
    associatedMaps: [11],
    preferredItemSlots: [],
    blocks
  }, { dmg, starterId: starter.id });
}

/**
 * Shared non-invented 3-mode LoLalytics builder used by BOTH Yasuo/Yone/Akali and all other 170+ champions:
 *   - laneBuild ('lane'):        1. Mayor Winrate (summary.win from tier=1trick)
 *   - compBuild ('comp'):        2. Más Común (summary.pick from tier=1trick)
 *   - snowballBuild ('snowball'):3. Contra el Matchup (/vs/<enemy>/build/?tier=1trick, D+ fallback if <10 games)
 */
export function buildPureLolalyticsThreeModes({
  champMeta,
  pos = 'MID',
  dmg = 'AD',
  lolaPair = null,
  matchupEntry = null,
  enemyLanerObj = null,
  itemCatalog = {},
  runeById = {},
  ddragonVersion = DD_VER,
  fallbackSetKey = 'conq_carry',
  scorePct = 80,
  starterFallbackKey = 'dblade',
  skillFallback = 'Q > E > W'
}) {
  const otData = lolaPair?.oneTrick || null;
  const heData = lolaPair?.highElo || otData || null;
  if (!otData?.items6?.length) return null;

  const effectiveDmg = inferLolalyticsDamageType(otData.items6, dmg);
  const winData = otData.win?.items6?.length ? otData.win : (heData?.win?.items6?.length ? heData.win : otData);
  const fmtNum = n => Number(n || 0).toLocaleString('es-MX');
  const fmtSkill = (prio, fb = skillFallback) => (/^[QEW]{3}$/i.test(String(prio || '')) ? String(prio).toUpperCase().split('').join(' > ') : fb);
  const otSkillMax = fmtSkill(otData.skillPriority, skillFallback);

  const lolalyticsMeta = {
    source: 'Lolalytics 1Trick',
    lane: otData.lane,
    isExactLane: Boolean(lolaPair.isExactLane),
    oneTrickGames: otData.n || 0,
    oneTrickWr: otData.wr || 50,
    highEloGames: heData?.n || otData.n || 0,
    highEloWr: heData?.wr || otData.wr || 50,
    hasMatchupData: Boolean(matchupEntry?.data?.items6?.length)
  };

  const buildPureBundle = ({
    mode,
    label,
    selectedRouteName,
    routeReason,
    lolalyticsStats,
    bootReason,
    spellReason,
    profile,
    hasMatchupData = false,
    matchupTierUsed = null,
    matchupGames = 0,
    matchupWr = null
  }) => {
    const rawIds = (profile?.items6 || otData.items6 || []).map(Number).filter(n => n > 0 && n !== 9999);
    const buildItems = rawIds.map((id, idx) => ({
      slot: idx + 1,
      key: ID_TO_ITEM_KEY[String(id)] || String(id),
      ...resolveUniversalItem(String(id), itemCatalog, ddragonVersion),
      note: BOOT_ID_SET.has(id) ? `Botas (${label})` : `${idx + 1}.º Ítem · ${label}`
    }));
    const totalGold = `${buildItems.reduce((s, it) => s + (it.gold || 0), 0).toLocaleString('en-US')}G`;
    const stIds = profile?.start?.set?.length ? profile.start.set : otData.start?.set;
    const stObj = resolveLolalyticsStarter(stIds, pos, effectiveDmg, starterFallbackKey, itemCatalog, ddragonVersion);
    const rawSpellIds = profile?.spells?.ids?.length >= 2
      ? profile.spells.ids
      : (otData.spells?.ids?.length >= 2 ? otData.spells.ids : (pos === 'JGL' ? [11, 4] : [14, 4]));
    const summonerSpells = resolveSpellsFlashOnF(rawSpellIds, pos === 'JGL' ? 11 : 14);
    const runePayload = resolveLolalyticsRunePayload({
      runeData: profile?.runes,
      fallbackRuneData: otData.runes,
      runeById,
      fallbackSetKey,
      champName: champMeta.name,
      labelSuffix: label,
      preferredDmg: effectiveDmg
    });
    const skillMax = fmtSkill(profile?.skillPriority, otSkillMax);
    const itemSetJson = makeUniversalItemSet({
      champMeta,
      pos,
      modeTitle: label,
      starter: stObj.starterItem,
      bestBacks: [],
      buildItems,
      situationalList: [],
      superBuild: null,
      extraEarlyIds: [],
      dmg: effectiveDmg
    });
    return {
      mode,
      label,
      targetEnemyName: enemyLanerObj?.name || null,
      selectedRouteName,
      routeReason,
      bootReason,
      lolalyticsStats,
      hasMatchupData,
      matchupTierUsed,
      matchupGames,
      matchupWr,
      skillMax,
      routeMetrics: {
        dmg: effectiveDmg === 'AP' ? 'Daño AP' : 'Daño AD',
        ehp40: pos === 'MID' ? 'Carry 1Trick' : `${pos} 1Trick`,
        score: `${scorePct}% Match`
      },
      totalGold,
      starterItem: stObj.starterItem,
      starterItems: stObj.starterItems,
      bestBacks: [],
      firstBackCart: null,
      buildItems,
      situationalPivots: [],
      superBuild: null,
      summonerSpells,
      spellReason,
      runes: runePayload,
      itemSetJson
    };
  };

  const formatNames = ids => (ids || [])
    .filter(id => !BOOT_ID_SET.has(Number(id)))
    .slice(0, 3)
    .map(id => resolveUniversalItem(String(id), itemCatalog, ddragonVersion).name)
    .join(' → ');

  // 1. Mayor Winrate (lane slot 1) -> LoLalytics 1Trick summary.win
  const winCoreWr = Number(winData.coreWr || otData.wr || 50);
  const winCoreN = Number(winData.coreN || 0);
  const winTopNames = formatNames(winData.items6);
  const winSpellsWr = Number(winData.spells?.wr || winCoreWr);
  const laneBuild = buildPureBundle({
    mode: 'lane',
    label: 'Mayor Winrate',
    selectedRouteName: `🏆 MAYOR WINRATE LOLALYTICS 1TRICK (${winCoreWr}% WR${winCoreN > 0 ? ` · ${fmtNum(winCoreN)} PART.` : ''})`,
    routeReason: `Build y runas con mayor porcentaje de victorias en LoLalytics 1Trick${winCoreN > 0 ? ` (${fmtNum(winCoreN)} part. · ${winCoreWr}% WR)` : ` (${winCoreWr}% WR)`}: ${winTopNames}.`,
    lolalyticsStats: winCoreN > 0 ? `${fmtNum(winCoreN)} part. · ${winCoreWr}% WR` : `${fmtNum(otData.n)} part. · ${winCoreWr}% WR`,
    bootReason: 'Botas exactas de LoLalytics 1Trick Mayor Winrate.',
    spellReason: `Hechizos de mayor winrate en 1Trick (${winSpellsWr}% WR${winData.spells?.n ? ` · ${fmtNum(winData.spells.n)}p` : ''}).`,
    profile: winData
  });

  // 2. Más Común (comp slot 2) -> LoLalytics 1Trick summary.pick
  const pickTopNames = formatNames(otData.items6);
  const pickSpellsWr = Number(otData.spells?.wr || otData.wr || 50);
  const compBuild = buildPureBundle({
    mode: 'comp',
    label: 'Más Común',
    selectedRouteName: `📊 MÁS COMÚN LOLALYTICS 1TRICK (${fmtNum(otData.n)} PART. · ${otData.wr}% WR)`,
    routeReason: `Build y runas más jugadas en LoLalytics 1Trick (${fmtNum(otData.n)} part. · ${otData.wr}% WR · D+ ${fmtNum(heData?.n || 0)}p): ${pickTopNames}.`,
    lolalyticsStats: `${fmtNum(otData.n)} part. · ${otData.wr}% WR`,
    bootReason: 'Botas más jugadas en LoLalytics 1Trick.',
    spellReason: `Hechizos más jugados en 1Trick (${pickSpellsWr}% WR${otData.spells?.n ? ` · ${fmtNum(otData.spells.n)}p` : ''}).`,
    profile: otData
  });

  // 3. Contra el Matchup (snowball slot 3) -> /lol/<champ>/vs/<enemy>/build/?tier=1trick (D+ fallback if <10p)
  let snowballBuild;
  const enemyName = enemyLanerObj?.name || '';
  if (enemyName && matchupEntry?.data?.items6?.length) {
    const mData = matchupEntry.data;
    const isDPlus = matchupEntry.tierUsed === 'diamond_plus';
    const tierShort = isDPlus ? 'D+' : '1Trick';
    const tierLong = isDPlus ? 'Diamond+ (muestra 1Trick <10p)' : '1Trick';
    const mTopNames = formatNames(mData.items6);
    const mSpellsWr = Number(mData.spells?.wr || mData.wr || 50);
    snowballBuild = buildPureBundle({
      mode: 'snowball',
      label: `Vs ${enemyName}`,
      selectedRouteName: `⚔️ VS ${enemyName.toUpperCase()} LOLALYTICS ${tierShort.toUpperCase()} (${fmtNum(mData.n)} PART. · ${mData.wr}% WR)`,
      routeReason: `Build y runas específicas contra ${enemyName} en LoLalytics ${tierLong} (${fmtNum(mData.n)} part. · ${mData.wr}% WR): ${mTopNames}.`,
      lolalyticsStats: `${fmtNum(mData.n)} part. (${tierShort}) · ${mData.wr}% WR`,
      bootReason: `Botas más jugadas vs ${enemyName} en LoLalytics ${tierShort}.`,
      spellReason: `Hechizos más usados vs ${enemyName} en ${tierLong} (${mSpellsWr}% WR${mData.spells?.n ? ` · ${fmtNum(mData.spells.n)}p` : ''}).`,
      profile: mData,
      hasMatchupData: true,
      matchupTierUsed: matchupEntry.tierUsed,
      matchupGames: Number(mData.n || 0),
      matchupWr: Number(mData.wr || 50)
    });
  } else if (enemyName) {
    snowballBuild = buildPureBundle({
      mode: 'snowball',
      label: `Vs ${enemyName}`,
      selectedRouteName: `⚔️ VS ${enemyName.toUpperCase()} · BASE 1TRICK (${fmtNum(otData.n)} PART.)`,
      routeReason: `Muestra insuficiente en LoLalytics para vs ${enemyName} (${pos}); mostrando build Más Común 1Trick real (${fmtNum(otData.n)} part. · ${otData.wr}% WR): ${pickTopNames}.`,
      lolalyticsStats: `Sin muestra vs ${enemyName} · Base 1Trick`,
      bootReason: 'Botas más jugadas en LoLalytics 1Trick.',
      spellReason: `Hechizos más jugados en 1Trick (${pickSpellsWr}% WR).`,
      profile: otData,
      hasMatchupData: false
    });
  } else {
    snowballBuild = buildPureBundle({
      mode: 'snowball',
      label: 'Contra Matchup',
      selectedRouteName: '⚔️ CONTRA MATCHUP · ELIGE RIVAL',
      routeReason: `Selecciona un rival en tu línea (${pos}) para cargar su build específica de LoLalytics vs Matchup (mostrando Más Común 1Trick mientras tanto): ${pickTopNames}.`,
      lolalyticsStats: 'Elige rival · Base 1Trick',
      bootReason: 'Botas más jugadas en LoLalytics 1Trick.',
      spellReason: `Hechizos más jugados en 1Trick (${pickSpellsWr}% WR).`,
      profile: otData,
      hasMatchupData: false
    });
  }

  return {
    effectiveDmg,
    lolalyticsMeta,
    chosenSkillMax: otSkillMax,
    laneBuild,
    compBuild,
    snowballBuild
  };
}

/**
 * Generates full Itero-style Draft evaluation + ONE optimal High-Risk High-Reward Carry Build
 * (Win Lane + Carry 1v9) for any non-core League of Legends champion.
 */
export function evaluateUniversalChampion({
  champMeta,
  position = 'MID',
  effectiveBlind = true,
  enemyLanerObj = null,
  activeAllies = [],
  activeEnemies = [],
  isBanned = false,
  isTaken = false,
  isMyCurrentPick = false,
  myPickStatus = 'NONE',
  allyAd = 0,
  allyAp = 0,
  enemyAdCount = 0,
  enemyApCount = 0,
  enemyAdRatio = 55,
  enemyApRatio = 45,
  compBurstThreats = 0,
  highEnemyCC = false,
  highEnemyHeal = false,
  highEnemyTank = false,
  hasSuppression = false,
  enemyCc = 0,
  enemyTank = 0,
  itemCatalog = {},
  runeById = {},
  ddragonVersion = DD_VER,
  roleRates = null,
  summonerBundle = null
}) {
  const pos = String(position || 'MID').toUpperCase();
  const cls = classifyUniversalChampion(champMeta, pos);
  const bp = cls.blueprint;
  const champId = Number(champMeta.id || 0);

  // 1. Score Computation (0-100 Itero scale)
  const factors = [];
  let rawScore = 7.4;

  // Role Fit (Meraki real role rates when available)
  const roleMap = (champId > 0 && roleRates?.byId?.get(champId)) || cls.sig?.roles || null;
  if (roleMap) {
    const roleShare = Number(roleMap[pos] || 0);
    if (roleShare >= 0.45) {
      rawScore += 0.6;
      factors.push({ delta: +0.6, text: `Rol principal óptimo (${Math.round(roleShare * 100)}% playrate en ${pos}).` });
    } else if (roleShare >= 0.15) {
      rawScore += 0.2;
      factors.push({ delta: +0.2, text: `Flex viable en ${pos} (${Math.round(roleShare * 100)}% uso Meta).` });
    } else if (roleShare > 0) {
      rawScore -= 0.7;
      factors.push({ delta: -0.7, text: `Pick exótico fuera de su línea estándar (${Math.round(roleShare * 100)}% en ${pos}).` });
    }
  }

  // Damage Balance with Allies
  if (cls.dmg === 'AP') {
    if (allyAd >= 3 && allyAp <= 0.5) {
      rawScore += 1.4;
      factors.push({ delta: +1.4, text: `Balancea perfecto tu compo Full AD (${allyAd} AD aliados): obliga a comprar MR.` });
    } else if (allyAp >= 2.5) {
      rawScore -= 1.0;
      factors.push({ delta: -1.0, text: 'Exceso de daño mágico en equipo: el rival acumulará Rookern / MR barata.' });
    }
  } else {
    if (allyAd >= 3 && allyAp === 0) {
      rawScore -= 0.9;
      factors.push({ delta: -0.9, text: 'Composición pesada en AD: prioriza Penetración (Lord Dominik / Serylda / Cuchilla).' });
    } else if (allyAp >= 2) {
      rawScore += 0.8;
      factors.push({ delta: +0.8, text: 'Aporta presión física ideal junto a vuestros aliados AP.' });
    }
  }

  // Matchup & Carry Fit
  const enemyKey = String(enemyLanerObj?.ddKey || enemyLanerObj?.name || '').replace(/[^A-Za-z]/g, '');
  const sigCounters = cls.sig?.counters || [];
  if (enemyLanerObj) {
    if (sigCounters.some(c => c.toLowerCase() === enemyKey.toLowerCase())) {
      rawScore -= 1.1;
      factors.push({ delta: -1.1, text: `Matchup exigente vs ${enemyLanerObj.name}: exige Ignite/Exhaust y primer back preciso.` });
    } else {
      rawScore += 0.5;
      factors.push({ delta: +0.5, text: `Línea favorable/jugable vs ${enemyLanerObj.name} con runas de máximo daño.` });
    }
  }

  if (highEnemyTank && (cls.blueprintKey === 'kraken_crit_carry' || cls.blueprintKey === 'ap_raidboss_omnivamp' || cls.blueprintKey === 'skirmisher_raidboss')) {
    rawScore += 0.6;
    factors.push({ delta: +0.6, text: 'Derrite frontline rival con Corte + Penetración % y sustain.' });
  }
  if (!highEnemyCC && activeEnemies.length >= 2) {
    rawScore += 0.6;
    factors.push({ delta: +0.6, text: `Poco CC puntual rival (${enemyCc.toFixed(0)} pts): vía libre para carrilear 1v9.` });
  } else if (highEnemyCC) {
    rawScore -= 0.4;
    factors.push({ delta: -0.4, text: `Mucho CC rival (${enemyCc.toFixed(0)} pts): botas defensivas/Mercurio o Hambre Infinita.` });
  }

  const personal = (summonerBundle?.champDiagnostics || []).find(d => Number(d.id) === champId);
  if (personal && personal.games >= 5) {
    const bonus = personal.winRate >= 56 ? 0.5 : personal.winRate >= 52 ? 0.2 : 0;
    if (bonus > 0) {
      rawScore += bonus;
      factors.push({ delta: bonus, text: `Maestría personal OP.GG: ${personal.winRate}% WR en ${personal.games} partidas.` });
    }
  }

  const finalScore = (isBanned || isTaken) ? 0.0 : Math.max(1.0, Math.min(9.8, Number(rawScore.toFixed(1))));
  const scorePct = Math.round(finalScore * 10);

  // 2. Matchup & Class Variant Selection (AD Caster Bruiser vs Assassin / Kata AD vs AP On-Hit)
  const isMeleeBurstEnemy = /Renekton|Pantheon|Zed|Riven|Tryndamere|Darius|Qiyana|Talon|Fizz|Yasuo|Yone|Irelia|Diana|Katarina|Naafiri|Akali|Locke|Ambessa/i.test(enemyKey);
  const enemyIsAp = Boolean(enemyKey && (ENEMY_ARCHETYPES[enemyKey]?.dmg === 'AP' || ARCHETYPE_BY_SLUG[enemyKey.toLowerCase()]?.dmg === 'AP'));
  const laneHasHeal = /Aatrox|Vladimir|Sylas|Warwick|Briar|Swain|Fiora|DrMundo|Mundo|Nasus|Zac|TahmKench|Renekton|Chogath|Yone|Irelia|Soraka|Nami/i.test(enemyKey);

  let effectiveBlueprintKey = cls.blueprintKey;
  let effectiveDmg = cls.dmg;
  let activeBp = bp;
  let rawCoreKeys = [...(cls.sig?.core || bp.core)];
  let runeSetKey = cls.sig?.runes || bp.runes;
  let variantBanner = null;

  const squishiesOnly = !highEnemyTank && activeEnemies.length >= 3 && enemyTank <= 2.2;
  if (cls.slug === 'katarina') {
    const preferAdKata = (allyAp >= 2 && allyAd <= 2) || highEnemyTank || enemyApRatio >= 55;
    effectiveBlueprintKey = preferAdKata ? 'ad_onhit_kata' : 'ap_onhit_kata';
    activeBp = ARCHETYPE_BLUEPRINTS[effectiveBlueprintKey];
    effectiveDmg = activeBp.dmg;
    rawCoreKeys = [...activeBp.core];
    runeSetKey = activeBp.runes;
    variantBanner = preferAdKata
      ? '⚡ KATARINA AD ON-HIT (ARCO RECURVADO → ESPADA DEL REY + MATAKRAKENS + TERMINUS + DD + HAMBRE)'
      : '💀 KATARINA AP ON-HIT (SABLEPISTOLA + PEN + NASHOR + RABADON/VACÍO/ZHONYA)';
  } else if (effectiveBlueprintKey === 'ad_caster_assassin' && (highEnemyTank || enemyTank >= 4.0)) {
    effectiveBlueprintKey = 'skirmisher_raidboss';
    activeBp = ARCHETYPE_BLUEPRINTS.skirmisher_raidboss;
    rawCoreKeys = [...activeBp.core];
    runeSetKey = activeBp.runes;
    variantBanner = `⚔️ ${champMeta.name.toUpperCase()} AD CASTER BRUISER (VS FRONTLINE / TANQUES)`;
  } else if (cls.slug === 'ambessa' && (pos === 'MID' || squishiesOnly)) {
    effectiveBlueprintKey = 'ad_caster_assassin';
    activeBp = ARCHETYPE_BLUEPRINTS.ad_caster_assassin;
    rawCoreKeys = [...activeBp.core];
    runeSetKey = activeBp.runes;
    variantBanner = '💀 AMBESSA AD CASTER ASESINA (ELECTROCUTAR + CIELO DESGARRADO + ECLIPSE + LDR)';
  }

  const lolaPair = getLolalyticsPairSync(champMeta.ddKey || cls.ddKey, pos);
  const otData = lolaPair?.oneTrick || null;
  const heData = lolaPair?.highElo || otData || null;

  // Build Super item helper works with keys or numeric IDs seamlessly
  const buildSuper = (coreKeysOrIds, title, metrics, desc) => {
    const cleanCore = [...new Set(coreKeysOrIds.map(String))].filter(k => !BOOT_KEYS.has(k) && !BOOT_ID_SET.has(Number(k)));
    const finisherCandidates = [...(activeBp.superItems || []), 'bt', 'dd', 'maw', 'rabadon', 'jaksho'];
    const finisher = finisherCandidates.find(fk => {
      const fId = String(resolveUniversalItem(fk, itemCatalog, ddragonVersion).id);
      return !BOOT_KEYS.has(fk) && !cleanCore.includes(fk) && !cleanCore.includes(fId);
    });
    const finalKeys = [...cleanCore.slice(0, 5), ...(finisher ? [finisher] : [])].slice(0, 6);
    while (finalKeys.length < 6) {
      const extra = finisherCandidates.find(fk => {
        const fId = String(resolveUniversalItem(fk, itemCatalog, ddragonVersion).id);
        return !BOOT_KEYS.has(fk) && !finalKeys.includes(fk) && !finalKeys.includes(fId);
      });
      if (!extra) break;
      finalKeys.push(extra);
    }
    return {
      title,
      items: finalKeys,
      metrics,
      desc,
      resolvedItems: finalKeys.map(k => resolveUniversalItem(k, itemCatalog, ddragonVersion))
    };
  };

  // Pure non-invented LoLalytics 3-mode output (1. Mayor Winrate | 2. Más Común | 3. Contra Matchup)
  const matchupEntry = enemyLanerObj
    ? getLolalyticsMatchupSync(champMeta.ddKey || cls.ddKey, enemyLanerObj.ddKey || enemyLanerObj.name, pos)
    : null;
  const threeModes = buildPureLolalyticsThreeModes({
    champMeta,
    pos,
    dmg: effectiveDmg,
    lolaPair,
    matchupEntry,
    enemyLanerObj,
    itemCatalog,
    runeById,
    ddragonVersion,
    fallbackSetKey: runeSetKey,
    scorePct,
    starterFallbackKey: activeBp.starter || 'dblade',
    skillFallback: cls.skillMax
  });
  if (threeModes) {
    const { laneBuild, compBuild, snowballBuild, lolalyticsMeta, chosenSkillMax, effectiveDmg: lolaDmg } = threeModes;
    const defaultActive = snowballBuild.hasMatchupData ? snowballBuild : compBuild;
    return {
      key: cls.slug,
      id: champId,
      name: champMeta.name,
      ddKey: champMeta.ddKey || cls.ddKey,
      portrait: champMeta.icon || `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${champMeta.ddKey}.png`,
      splash: champMeta.splash || `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${champMeta.ddKey}_0.jpg`,
      accent: lolaDmg === 'AP' ? '#c084fc' : effectiveBlueprintKey === 'kraken_crit_carry' ? '#f59e0b' : '#ff385c',
      isUniversalFlex: true,
      singleCarryMode: false,
      lolalyticsMeta,
      archetypeTag: activeBp.label,
      bootReason: defaultActive.bootReason,
      skillMax: chosenSkillMax,
      available: !isBanned && !isTaken,
      unavailableReason: isBanned ? 'BANEADO EN DRAFT' : isTaken ? 'YA PICKEADO' : null,
      isMyCurrentPick,
      myPickStatus: isMyCurrentPick ? myPickStatus : null,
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
      compBuild,
      laneBuild,
      snowballBuild
    };
  }

  // Offline / Uncached Fallback (Deterministic 3 builds from heuristic archetype)
  const starterKey = pos === 'JGL'
    ? (effectiveDmg === 'AP' ? 'jg_gust' : 'jg_scorch')
    : pos === 'SUP'
      ? 'atlas'
      : (activeBp.starter || cls.sig?.starter || 'dblade');
  const starterItem = resolveUniversalItem(starterKey, itemCatalog, ddragonVersion);

  const resolveItemsList = (keys, notes = []) => keys.map((k, idx) => ({
    slot: idx + 1,
    key: k,
    ...resolveUniversalItem(k, itemCatalog, ddragonVersion),
    note: notes[idx] || ''
  }));

  const resolvedBacks = (activeBp.backs || []).slice(0, 3).map((b, idx) => ({
    rank: idx + 1,
    ...b,
    resolvedItems: (b.items || []).map(k => resolveUniversalItem(k, itemCatalog, ddragonVersion))
  }));

  // 3. Summoner Spells (ALWAYS Ignite or Exhaust in lanes, Smite in JGL; Flash on F)
  const useExhaust = pos !== 'JGL' && !effectiveBlind && (isMeleeBurstEnemy || compBurstThreats >= 2);
  const spellData = pos === 'JGL'
    ? {
        spells: [resolveSpell(11), resolveSpell(4)],
        reason: 'Castigo (D) + Destello (F): obligatorio en Jungla para control de objetivos.'
      }
    : useExhaust
      ? {
          spells: [resolveSpell(3), resolveSpell(4)],
          reason: isMeleeBurstEnemy
            ? `Extenuación (D) + Destello (F): anula el all-in explosivo de ${enemyLanerObj?.name || 'tu rival'} y protege tu carry.`
            : `Extenuación (D) + Destello (F): frena ${compBurstThreats} amenazas de burst enemigas para ganar 1v2.`
        }
      : {
          spells: [resolveSpell(14), resolveSpell(4)],
          reason: `Ignición (D) + Destello (F): máxima presión de solo-kill en línea + 40% Cortacuras${enemyLanerObj ? ` vs ${enemyLanerObj.name}` : ''}.`
        };

  // 4. Boots Rule (Exact: Mid AD -> Omnivamp; Mid AP -> Pen; 4+ AD -> Blindadas; 4+ AP -> Mercurio; Other Lane -> Defensive)
  const bootSel = selectCarryBoots({
    pos,
    dmg: effectiveDmg,
    enemyAdCount,
    enemyApCount,
    highEnemyCC,
    enemyApRatio,
    enemyIsAp
  });

  // 5. Fallback 3 Options when Lolalytics offline
  const adapted = adaptCoreToCompo(rawCoreKeys, {
    dmg: effectiveDmg,
    blueprintKey: effectiveBlueprintKey,
    bootKey: bootSel.bootKey,
    highEnemyHeal: highEnemyHeal || laneHasHeal,
    highEnemyTank,
    enemyTank,
    compBurstThreats,
    enemyApRatio,
    enemyAdRatio,
    enemyApCount,
    hasSuppression
  });

  const itemNotes = [
    '1.º Pico principal para ganar línea desde early',
    bootSel.reason,
    '2.º Spike multiplicador de daño/crítico/bruiser',
    '3.º Escalado clave de mitad de partida',
    'Penetración / Sustitución reactiva vs compo',
    '6.º Cierre defensivo-ofensivo para carrilear 1v9'
  ];
  const buildItems = resolveItemsList(adapted.keys, itemNotes);
  const totalGold = `${buildItems.reduce((s, it) => s + (it.gold || 0), 0).toLocaleString('en-US')}G`;
  const runes = customizeRunePayload(runeSetKey, champMeta.name, 'Carry 1v9');
  const situationalPivots = buildUniversalSituational({
    dmg: effectiveDmg,
    blueprintKey: effectiveBlueprintKey,
    highEnemyHeal: highEnemyHeal || laneHasHeal,
    hasSuppression,
    enemyApRatio,
    applied: adapted.applied
  });
  const superBuild = buildSuper(adapted.keys, activeBp.superTitle, 'Super Build Min 40+ · Máximo Carry', activeBp.superDesc);
  const extraEarlyIds = [
    ...((effectiveBlueprintKey === 'ad_onhit_kata' || effectiveBlueprintKey === 'onhit_shred') ? ['1043'] : []),
    ...((highEnemyHeal || laneHasHeal) ? [effectiveDmg === 'AP' ? '3916' : '3123'] : []),
    ...(hasSuppression && effectiveDmg !== 'AP' ? ['3140'] : [])
  ];
  const itemSetJson = makeUniversalItemSet({
    champMeta,
    pos,
    modeTitle: 'Build Carry 1v9',
    starter: starterItem,
    bestBacks: resolvedBacks,
    buildItems,
    situationalList: situationalPivots,
    superBuild,
    extraEarlyIds,
    dmg: effectiveDmg
  });

  const selectedRouteName = variantBanner || cls.sig?.tag || activeBp.tag;
  const routeReason = `${(variantBanner ? activeBp.desc : (cls.sig?.desc || activeBp.desc))} · Botas: ${bootSel.reason}.`;
  const compFallback = {
    mode: 'comp',
    label: 'Más Común (Sin caché)',
    targetEnemyName: enemyLanerObj?.name || null,
    selectedRouteName,
    routeReason,
    bootReason: bootSel.reason,
    lolalyticsStats: 'Sin caché LoLalytics',
    hasMatchupData: false,
    skillMax: cls.skillMax,
    routeMetrics: { dmg: 'Máx Daño 1v9', ehp40: pos === 'MID' ? 'Carry Alto Riesgo' : 'Bruiser Todo-en-Uno', score: `${scorePct}% Match` },
    totalGold,
    starterItem,
    starterItems: [starterItem, resolveUniversalItem('2003', itemCatalog, ddragonVersion)],
    bestBacks: resolvedBacks,
    firstBackCart: resolvedBacks[0],
    buildItems,
    situationalPivots,
    superBuild,
    summonerSpells: spellData.spells,
    spellReason: spellData.reason,
    runes,
    itemSetJson
  };
  const laneFallback = { ...compFallback, mode: 'lane', label: 'Mayor Winrate (Sin caché)' };
  const snowballFallback = { ...compFallback, mode: 'snowball', label: enemyLanerObj ? `Vs ${enemyLanerObj.name}` : 'Contra Matchup' };

  return {
    key: cls.slug,
    id: champId,
    name: champMeta.name,
    ddKey: champMeta.ddKey || cls.ddKey,
    portrait: champMeta.icon || `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${champMeta.ddKey}.png`,
    splash: champMeta.splash || `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${champMeta.ddKey}_0.jpg`,
    accent: effectiveDmg === 'AP' ? '#c084fc' : effectiveBlueprintKey === 'kraken_crit_carry' ? '#f59e0b' : '#ff385c',
    isUniversalFlex: true,
    singleCarryMode: false,
    archetypeTag: activeBp.label,
    bootReason: bootSel.reason,
    skillMax: cls.skillMax,
    available: !isBanned && !isTaken,
    unavailableReason: isBanned ? 'BANEADO EN DRAFT' : isTaken ? 'YA PICKEADO' : null,
    isMyCurrentPick,
    myPickStatus: isMyCurrentPick ? myPickStatus : null,
    score: finalScore,
    scorePct,
    tierLabel: finalScore >= 8.5 ? 'S+ PICK IDEAL' : finalScore >= 7.5 ? 'S MUY FUERTE' : finalScore >= 6.5 ? 'A JUGABLE' : finalScore > 0 ? 'B RIESGO ALTO' : 'BLOQUEADO',
    factors: factors.map(f => ({ ...f, deltaPct: Math.round(f.delta * 10) })),
    summonerSpells: spellData.spells,
    spellReason: spellData.reason,
    selectedRouteName,
    routeReason,
    routeMetrics: compFallback.routeMetrics,
    totalGold,
    starterItem,
    starterItems: compFallback.starterItems,
    bestBacks: resolvedBacks,
    firstBackCart: resolvedBacks[0],
    buildItems,
    situationalPivots,
    superBuild,
    runes,
    itemSetJson,
    compBuild: compFallback,
    laneBuild: laneFallback,
    snowballBuild: snowballFallback
  };
}
