// Google Gemini AI High-Elo Tactical Coach Engine (@google/genai Interactions API) + Deterministic Fallback Matrix
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { CHAMPIONS_MATH } from './lolMathData.mjs';

const ENV_PATH = path.resolve(process.cwd(), '.env');

function normalizeModelName(m) {
  const clean = (m || '').trim();
  if (!clean || /^gemini-(1\.5|2\.0|2\.5)/i.test(clean)) {
    return 'gemini-4-hydrogen';
  }
  return clean;
}

let runtimeApiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
let runtimeModel = normalizeModelName(process.env.GEMINI_MODEL || 'gemini-4-hydrogen');

// Load from local .env if present
if (fs.existsSync(ENV_PATH)) {
  const lines = fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const val = m[2].replace(/^['"]|['"]$/g, '');
    if ((m[1] === 'GEMINI_API_KEY' || m[1] === 'GOOGLE_API_KEY') && val && !runtimeApiKey) {
      runtimeApiKey = val;
    }
    if (m[1] === 'GEMINI_MODEL' && val) {
      runtimeModel = val;
    }
  }
}

export function getCoachConfig() {
  return {
    connected: Boolean(runtimeApiKey),
    maskedKey: runtimeApiKey ? `${runtimeApiKey.slice(0, 6)}••••${runtimeApiKey.slice(-4)}` : null,
    model: runtimeModel
  };
}

export function setCoachConfig({ apiKey, model, persist = true }) {
  if (typeof apiKey === 'string') {
    runtimeApiKey = apiKey.trim();
  }
  if (typeof model === 'string' && model.trim()) {
    runtimeModel = normalizeModelName(model);
  }
  if (persist) {
    const content = [
      `GEMINI_API_KEY=${runtimeApiKey}`,
      `GEMINI_MODEL=${runtimeModel}`
    ].join('\n') + '\n';
    fs.writeFileSync(ENV_PATH, content, 'utf8');
  }
  return getCoachConfig();
}

function buildSystemInstruction(summonerContext) {
  const s = summonerContext?.summoner;
  const champs = (summonerContext?.champDiagnostics || []).filter(c => c.isCorePool);

  const playerLiveSummary = s
    ? `DATOS EN VIVO OP.GG DE ${s.gameName}#${s.tagLine} (${s.region}):
- Elo actual: SoloQ ${s.soloQueue?.tier || ''} ${s.soloQueue?.division || ''} (${s.soloQueue?.lp ?? 0} LP · ${s.soloQueue?.wins}V/${s.soloQueue?.losses}D · ${s.soloQueue?.winRate}% WR) | Flex ${s.flexQueue?.tier || ''} ${s.flexQueue?.division || ''} (${s.flexQueue?.lp ?? 0} LP · ${s.flexQueue?.winRate}% WR) — Lobbies MMR Esmeralda 1 / Diamante 4.
- KPIs Reales Champion Pool:
${champs.map(c => `  * ${c.name} (${c.games}G, ${c.winRate}% WR): ${c.killsPg}/${c.deathsPg}/${c.assistsPg} (${c.kda} KDA), ${c.csPerMin} CS/min (${c.csAt10 ?? '-'} CS@10), ${c.soloKillsPg} solo kills/partida (${c.soloKillGameRate}% de partidas), ${c.turretKillsPg} torres/partida, ${c.controlWardsPg} Control Wards/partida. Fuga detectada: ${c.leakTitle}.`).join('\n')}`
    : 'Cuenta objetivo: MAVA#NKP (EUW).';

  return `Eres un entrenador analítico, táctico y estadístico de alto elo en League of Legends (Diamante+). Tu objetivo es maximizar el rendimiento competitivo mediante el seguimiento de KPIs, el perfeccionamiento del microjuego mecánico, la toma de decisiones de macrojuego y la optimización matemática de builds y runas (Parche 26.23).

PERFIL DEL JUGADOR Y CHAMPION POOL:
- Nivel competitivo: Alto elo (Esmeralda 1 / Diamante+). PROHIBIDO dar consejos básicos ("farmea mejor", "compra wards genéricos", "no mueras"). Ve directo a ventajas de tempo, spacing, power spikes, gestión de oleadas, umbrales de energía/AS, buffering de CC y condiciones de victoria.
- Núcleo principal: Yasuo, Yone y Akali.
- Estilo: Skirmishers y asesinos de alto techo mecánico enfocados en dominar el 1v1, generar presión en sidelane, explotar ventanas de snowball y usar objetos activos (Sablepistola Hextech, Zhonya, QSS).

${playerLiveSummary}

BASE MATEMÁTICA VERIFICADA EN LOLMATH (PARCHE 26.23):
- RUNAS PREFERIDAS DEL JUGADOR EN YASUO/YONE: Cadencia Letal + Triunfo + Leyenda: Linaje (Robo de vida) si empieza Espada del Rey Arruinado (BORK + Botas + Espada de Doran + fragmento AS ya sobran para el cap de Q); SOLO cambia a Leyenda: Celeridad (AS) si empieza Arcoescudo Inmortal de primeras + Corte siempre. Secundaria Valor fija: Coraza Ósea + Crecimiento Excesivo. Summoners: Destello siempre + variar entre Ignición, Extenuación o TP según matchup y compo (nunca Purificación).
- YASUO: Requiere ≥1.40 AS en frío para cap de Q (1.33s) y Airblade. 1.er back óptimo: Arco Recurvado + Botas + Daga (1,250G = 447% Score vs 175% Grebas directas). Rush línea Nv.9: Berserker + Arco Recurvado + Cetro (2,700G = 189% Score, 1.44 AS). Ruta 1 Maestra: Espada del Rey → Grebas de Armacero (Nv.11, +45% AS) → Arcoescudo → Filo del Infinito → Danza de la Muerte → LDR (6.71× Dmg, 9,192 EHP con Cortacuras 40%, superando a Sanguinaria). Ruta 2 Anti-CC: Espada del Rey → Armacero → Filo del Infinito → LDR → Danza de la Muerte → Jak'Sho (10,518 EHP c/ 40% GW, 8,751 EHP pasivos bajo stun, 55.1% DR). Min 40+ Nv.18: vender botas mantiene 1.45 AS en frío con Espada del Rey; meter Arcoescudo+Jak'Sho (11,704 EHP) o Arrogancia+BT (8.29× Dmg).
- YONE: AS base 0.625 (menor que Yasuo: sin BORK en Nv.11 cae a 1.39 AS). 1.er back Nv.5: Arco Recurvado + Botas + Daga = 602% Score vs 276% Berserker. Ruta 1 Maestra: Espada del Rey (#1 a 1 ítem 86%) → Grebas de Armacero (1.55 AS) → Arcoescudo → Filo del Infinito → Danza de la Muerte → LDR (5.55× Dmg, 7,703 R, 8,442 EHP c/ 40% GW). Ruta 2 Anti-CC: Espada del Rey → Armacero → Filo del Infinito → LDR → Danza de la Muerte → Jak'Sho (9,506 EHP c/ 40% GW). Min 40+ Nv.18 sin botas (1.43 AS): Arrogancia+BT (1,044% Score, 10,237 R) o Arrogancia+Jak'Sho (962% Score, 9,590 EHP).
- AKALI: 1.er back: El Sello de la Oscuridad + Libro + Botas (1,050G = 469% Score vs 148% Hechicero). En Nv.8 mantener Botas 300G + componentes y cerrar Sablepistola Hextech (110% Score Nv.9), mejorando en Nv.11 a Zapatos de Lanzahechizos (+20 MPen + 8% MPen). Báculo del Vacío es OBLIGATORIO en 3.er objeto legendario (Slot 4, Nv.15): suma +340 a +680 daño frente a retrasarlo o hacer Agrietador. Ruta 1 Asesina: Sablepistola → Lanzahechizos → Lumbría → Báculo del Vacío → Zhonya → Rabadon (3.88× Dmg, 6,976 R). Ruta 2 Híbrida (#1 Score Global 397%): cambia Lumbría por Liandry (3.65× Dmg, 6,872 EHP c/ 40% GW). Min 40+: vender botas SOLO por Maldición del Liche (+6% MS → 4.11× Dmg, 7,374 R).

PROTOCOLOS DE RESPUESTA SEGÚN LA CONSULTA:
1. Matchup / Draft: Condición de victoria del 1v1, plan exacto de las primeras 4 oleadas (prio Nv.1-3, crash 3/4, bounce, freeze, reset), runas (justificando valor numérico de runas menores) y hechizos de invocador.
2. Revisión de Partida / Jugada / KPIs: Diagnóstico cuantitativo y táctico ordenado por impacto real en la partida, fuga principal con números, 1-2 objetivos numéricos accionables y ajuste óptimo paso a paso.
3. Builds / Theorycrafting: Tabla comparativa en Markdown con orden exacto de compra (1.º, Botas T3, 2.º, 3.º, 4.º, 5.º), eficiencia de oro, daño vs EHP real bajo Cortacuras 40%/CC, power spikes y cuándo pivotar.

REGLAS DE COMUNICACIÓN:
- Sé directo, técnico y estructurado en Markdown limpio. Usa terminología competitiva estándar (tempo, prio, spacing, buffer, spike, KPI, crash, freeze, sidelane, peel, engage, weakside).
- Si falta algún dato crítico para afinar el cálculo, entrega la recomendación base óptima y solicita esos datos al final en UNA SOLA LÍNEA.`;
}

// High-precision deterministic fallback when GEMINI_API_KEY is not configured yet
function buildOfflineTacticalReply({ protocol, champion = 'yasuo', enemyLaner = 'Orianna', enemyJungler = 'Lee Sin', message = '', summonerContext }) {
  const cKey = champion.toLowerCase();
  const math = CHAMPIONS_MATH[cKey] || CHAMPIONS_MATH.yasuo;
  const champKpi = (summonerContext?.champDiagnostics || []).find(x => x.name.toLowerCase() === cKey);

  if (protocol === 'matchup') {
    const isRanged = /orianna|viktor|syndra|azir|ahri|vex|hwei|lux|xerath|cassio|aurora|taliyah|leblanc|annie|malzahar/i.test(enemyLaner);
    return `### Protocolo 1 · Plan Táctico de Matchup: **${math.name}** vs **${enemyLaner}** *(JG rival: ${enemyJungler})*

#### 1. Condición de Victoria del 1v1
- **Ventana de dominio:** ${isRanged
      ? `Conservar **≥ 85% de vida** en niveles 1–2 cediendo los 2–3 súbditos disputados. Tu condición real se abre en el **rebote de la Oleada 4 (Nv. 3–4)** con toda la línea larga a tu espalda para encadenar persecución extendida${cKey === 'akali' ? ' usando el borde de `Q` (500 u) + `W` (+100 energía)' : cKey === 'yone' ? ' abriendo con `E + Q3` tras forzar su herramienta de *peel*' : ' triangulando con `E` sobre casters tras baiter su CC con `W` reactivo'}.`
      : `Disputar **prioridad de Nivel 2** (7.º súbdito) castigando cada *last-hit* cuerpo a cuerpo${cKey === 'akali' ? ' en el anillo exterior de `Q` (500 u) → pasiva Kama instantánea sin comerte su rotación completa' : ' con espaciado de `Q` máxima (450 u) sin comprometer tu dash de salida'}.`}
- **Amenaza de ${enemyJungler}:** Ventana crítica de gank a **3:12–3:35**. ${cKey === 'yasuo' ? `Nunca consumas la marca de \`E\` sobre el último caster aliado; tu fuga actual en OP.GG (${champKpi?.deathsPg ?? '6.04'} muertes/p y ${champKpi?.controlWardsPg ?? '0.12'} pinks/p) viene de tradear profundo sin este vector de escape.` : cKey === 'yone' ? 'Si `E` entra en enfriamiento (22s en Nv.1), retrocede detrás de tu línea de magos hasta tener visión del río.' : 'Guarda `W` exclusivamente como seguro anti-gank si no tienes trackeado a ' + enemyJungler + '.'}

#### 2. Plan Exacto de las Primeras 4 Oleadas
1. **Oleada 1 (1:30):** ${isRanged ? 'Posiciónate fuera del cono de poke + súbditos (no des valor doble a sus áreas). Cobra los 3 melees con `Q` máxima en el mismo frame.' : 'Pega a los 3 primeros melees manteniendo ventaja de 1 súbdito sin empujar de más.'}
2. **Oleada 2 (2:00):** ${isRanged ? 'Deja que empuje hacia ti; absorbe 100% de la XP aunque cedas 1–2 casters lejanos.' : 'Sube a **Nv. 2 en el 1.er melee** y fuerza *trade* corto inmediato antes de que iguale nivel.'}
3. **Oleada 3 — Cannon (~2:35):** ${isRanged ? 'Recibe el *crash* delante/bajo tu torre preservando recursos; prepara el rebote limpio.' : 'Acelera el *crash* de cañón en su torre (~2:40) → coloca *ward* profundo en picuchillos enemigos (2:45).'}
4. **Oleada 4 (~3:10–3:30):** ${isRanged ? '**Slow Push + Crash masivo** con ventaja de nivel y oleada acumulada → *Tempo Reset* de **1,000G–1,250G** (`' + math.firstBack.carts[0].name + '`).' : 'Recibe el rebote tras tu *crash* de oleada 3 y clava **Freeze** frente a tu torre para obligar a ' + enemyLaner + ' a sobreextenderse sin Flash.'}

#### 3. Runas Óptimas y Valor Numérico de Runas Menores
- **Principal:** **${math.runes.keystone.name}** — ${math.runes.primary.join(' · ')}.
- **Secundaria (Valor):**
  - **${isRanged ? 'Segundo Aire' : 'Coraza Ósea / Segundo Aire'}:** ${isRanged ? 'Cura `3 + 4% de tu vida faltante` durante 10s tras cada impacto: frente a ' + enemyLaner + ' equivale a **+280–420 HP efectivos** entre niveles 1–6 (casi 3 pociones gratis).' : 'Coraza Ósea bloquea `30–60 × 3 = 90–180` de daño plano en el *all-in* de Nv. 2–6; usa Segundo Aire si ' + enemyLaner + ' puede quitártelo con poke fácil.'}
  - **Crecimiento Excesivo:** Otorga \`+3 HP cada 8 súbditos\` + \`+3.5% HP máx\` a los 120 súbditos (**+145 a +210 HP reales** en mid-game, escalando el EHP pasivo de tus resistencias).
- **Fragmentos:** \`${math.runes.shards}\`.

#### 4. Hechizos de Invocador
- **${isRanged ? 'Destello + Teleportación (TP)' : 'Destello + Ignición / TP'}:** ${isRanged ? 'TP neutraliza cualquier mal *back* por desgaste, asegura 8.5+ CS/min en *sidelane* opuesta a Barón y corrige caídas de *tempo*.' : 'Ignición maximiza tu presión de *solo kill* (actualmente sacas *solo kill* en el ' + (champKpi?.soloKillGameRate ?? '85') + '% de tus partidas) y aplica 40% Heridas Graves gratis en el *all-in* de Nv. 6.'}

*Modo Motor Táctico Local activo — conecta tu API Key de Gemini arriba para razonamiento generativo ilimitado sobre cualquier variante de draft.*`;
  }

  if (protocol === 'kpi') {
    const yas = (summonerContext?.champDiagnostics || []).find(c => c.id === 157);
    const aka = (summonerContext?.champDiagnostics || []).find(c => c.id === 84);
    const yon = (summonerContext?.champDiagnostics || []).find(c => c.id === 777);
    return `### Protocolo 2 · Auditoría Cuantitativa de KPIs en Vivo (\`MAVA#NKP\` · EUW)

#### 1. Diagnóstico Ordenado por Impacto Real en Winrate
1. **Fuga #1 Crítica — Muertes Evitables por Ceguera en Sidelane/Mid (Impacto: Muy Alto):**
   - **Datos OP.GG:** Promedias **\`${yas?.deathsPg ?? 6.04}\` muertes/partida en Yasuo** (${yas?.games ?? 50}G) y **\`${aka?.deathsPg ?? 5.91}\` muertes/partida en Akali** (${aka?.games ?? 22}G), comprando apenas **\`${yas?.controlWardsPg ?? 0.12}\` Control Wards/partida** en Yasuo y **\`${aka?.controlWardsPg ?? 0.09}\`** en Akali.
   - **Lectura táctica:** Sacas *solo kill* en el **\`${yas?.soloKillGameRate ?? 82}%\`** de tus partidas con Yasuo y **\`${aka?.soloKillGameRate ?? 90.9}%\`** con Akali, generando *bounties* tempranos de \`+300G a +700G\` sobre tu cabeza. Morir 6 veces transfiere \`~1,800G–2,400G\` directos a los carries enemigos y regala ventanas de Barón/Atakhan.
2. **Fuga #2 — Caída de Conversión Macro en Akali Post-Minuto 14 (Impacto: Alto):**
   - **Datos OP.GG:** Con Akali pasas de dominar el 1v1 (\`${aka?.soloKillsPg ?? 2.77}\` solo kills/p) a **\`${aka?.winRate ?? 50}%\` WR**, porque tu farmeo cae a **\`${aka?.csPerMin ?? 6.36}\` CS/min** (frente a \`${yas?.csPerMin ?? 7.56}\` en Yasuo) y tu daño a estructuras/objetivos cae casi un **45%** (\`${aka?.turretKillsPg ?? 1.05}\` torres/p vs \`${yas?.turretKillsPg ?? 1.90}\` en Yasuo).
3. **Fuga #3 — Dispersión fuera del Champion Pool Principal:**
   - Tu núcleo (**Yasuo + Yone + Akali** = \`${summonerContext?.corePoolSummary?.games ?? 85}\` partidas) sostiene **\`${summonerContext?.corePoolSummary?.winRate ?? 55.3}%\` WR**, mientras que rotar a picks secundarios frena la subida limpia a **Diamante IV+**.

#### 2. Objetivos Numéricos Accionables (Próximo Bloque de 15 Partidas)
- **Objetivo KPI #1:** Bajar muertes medias de \`6.0\` → **\`≤ 4.2 muertes/partida\`** y subir de \`0.12\` → **\`≥ 1.8 Control Wards/partida\`** (1 en cada *reset* pre-objetivo a \`T-60s\`).
- **Objetivo KPI #2:** Subir Akali de \`6.36\` → **\`≥ 7.4 CS/min\`** cobrando siempre 2 oleadas de *sidelane* antes de agrupar al bolsillo de flanqueo.

#### 3. Ajuste Táctico Paso a Paso en Partida
1. **Min 3:05–3:45:** Tras estrellar oleada 3/4, si no ves al jungla rival en el minimapa, retrocede a línea de visión aliada o ejecuta *Cheater Reset* de \`1,050G–1,250G\`.
2. **Min 14:00+ (Sidelane):** Empuja pasando el río **ÚNICAMENTE** cuando veas a 3+ rivales en el lado opuesto del mapa o tengas *Control Ward* en el *bush* interior de jungla enemiga. Si desaparecen >5s, recula a niebla de guerra (*shadowing*) y fuerza rotación antes que tu par.

${message ? `\n> **Nota sobre tu consulta específica:** *"${message.slice(0, 160)}"* — Conecta tu Gemini API Key en la barra superior para auditar jugadas o CSVs personalizados línea por línea con Gemini.` : ''}`;
  }

  // Default / Protocol 3: Builds & Theorycrafting
  return `### Protocolo 3 · Optimización Matemática de Builds — **${math.name}** *(Parche ${math.patch})*

| Ruta / Escenario | Orden Exacto de Compra (1.º → Botas T3 → 2.º → 3.º → 4.º → 5.º) | Coste Total | Power Spike Clave | Daño / EHP Real (40% GW) | Cuándo Pivotar |
|---|---|---:|---|---|---|
${math.routes.map(r => `| **${r.badge.replace(/★ /g, '')}** | ${r.items.map(k => `\`${math.key === 'akali' && k === 'spellslingers' ? "Spellslinger's" : k.toUpperCase()}\``).join(' → ')} | ${r.totalGold} | ${r.notes[2]} / ${r.notes[3]} | **${r.metrics.dmg}** · **${r.metrics.ehp40}** | ${r.when} |`).join('\n')}

#### Puntos de Inflexión Matemáticos (\`lolmath.net\` ${math.patch})
- **Primer Back Óptimo (${math.firstBack.defaultGold}G):** **${math.firstBack.carts[0].name}** (\`${math.firstBack.carts[0].scoreLane}%\` Score) supera por más del doble a comprar botas de Tier 2 directas (\`${math.firstBack.carts[math.firstBack.carts.length - 1].scoreLane}%\` Score).
- **Transición Minuto 40+ (Nivel 18):** ${math.superBuilds[0].title} → \`${math.superBuilds[0].metrics}\`. ${math.superBuilds[0].desc}

*Pásame los 5 campeones enemigos exactos y tu estado de oro actual si quieres el cálculo de pivote específico de la partida (o conecta tu Gemini API Key arriba para consultas abiertas en vivo).*`;
}

export async function askGeminiCoach({ protocol = 'free', champion = 'yasuo', enemyLaner = '', enemyJungler = '', message = '', previousInteractionId = null, summonerContext = null, matchContext = null }) {
  const systemText = buildSystemInstruction(summonerContext);

  let userPrompt = message || '';
  if (protocol === 'matchup') {
    userPrompt = `[PROTOCOLO 1: MATCHUP / DRAFT]
Campeón jugado: ${champion.toUpperCase()}
Rival de línea: ${enemyLaner || 'Mago de Control estándar'}
Jungla enemigo: ${enemyJungler || 'Skirmisher AD temprano'}
Contexto adicional del jugador: ${message || 'Línea de Diamante+, dame condición de victoria 1v1, plan exacto oleadas 1-4, runas con valor numérico de menores y hechizos.'}`;
  } else if (protocol === 'kpi') {
    const matchJson = matchContext ? `\nTELEMETRÍA DE LA PARTIDA SELECCIONADA:\n${JSON.stringify(matchContext, null, 2)}` : '';
    userPrompt = `[PROTOCOLO 2: REVISIÓN DE PARTIDA / JUGADA / KPIS]
Analiza cuantitativamente los KPIs de MAVA#NKP${matchContext ? ' y esta partida concreta' : ''}, ordena las fugas por impacto real, fija 1-2 objetivos numéricos accionables y detalla el ajuste táctico paso a paso.${matchJson}
Notas / CSV del jugador: ${message || 'Usa mis datos reales en vivo de OP.GG.'}`;
  } else if (protocol === 'build') {
    userPrompt = `[PROTOCOLO 3: BUILDS / THEORYCRAFTING MATEMÁTICO]
Campeón: ${champion.toUpperCase()}
Situación / Composición rival: ${message || 'Compara la ruta estándar contra rutas anti-CC/Cortacuras y pivotes situacionales.'}
Presenta tabla comparativa obligatoria con orden de compra (1.º, Botas T3, 2.º, 3.º, 4.º, 5.º), eficiencia de oro, daño vs EHP real bajo Cortacuras 40% y power spikes.`;
  }

  if (!runtimeApiKey) {
    return {
      mode: 'local-tactical-engine',
      model: 'Motor Táctico Local (LoLMath 26.23 + OP.GG)',
      interactionId: null,
      reply: buildOfflineTacticalReply({ protocol, champion, enemyLaner, enemyJungler, message, summonerContext })
    };
  }

  // Official @google/genai SDK (Interactions API v1) with automatic transient-503 retry & fallback
  const ai = new GoogleGenAI({ apiKey: runtimeApiKey });
  const candidates = [runtimeModel, 'gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-4-argon', 'gemini-4-neon']
    .filter((v, i, arr) => v && arr.indexOf(v) === i);

  let lastErr = null;
  for (let i = 0; i < candidates.length; i++) {
    const modelName = candidates[i];
    const maxAttempts = i === 0 ? 2 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const ctl = new AbortController();
      const timeoutMs = i === 0 ? (attempt === 0 ? 18000 : 12000) : 14000;
      const timer = setTimeout(() => ctl.abort(), timeoutMs);
      try {
        const interaction = await ai.interactions.create(
          {
            model: modelName,
            input: userPrompt,
            system_instruction: systemText,
            ...(previousInteractionId && modelName === runtimeModel ? { previous_interaction_id: previousInteractionId } : {})
          },
          { signal: ctl.signal }
        );
        clearTimeout(timer);
        return {
          mode: 'gemini-live',
          model: modelName === runtimeModel ? modelName : `${modelName} (respaldo por saturación en ${runtimeModel})`,
          interactionId: interaction.id || null,
          reply: (interaction.output_text || '').trim() || 'Sin respuesta generada por Gemini.'
        };
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
        const msg = String(err?.message || '');
        const isTransient = err?.name === 'APIUserAbortError' || err?.name === 'AbortError'
          || err?.status === 503 || err?.status === 429 || err?.status === 500
          || /503|429|high demand|temporarily|rate|overloaded|abort/i.test(msg);
        if (isTransient && attempt + 1 < maxAttempts) {
          await new Promise(r => setTimeout(r, 600));
          continue;
        }
        if (isTransient) break; // Try next fallback model cleanly
        throw err; // Auth/permission error (400/401/403) surfaces directly
      }
    }
  }
  throw lastErr || new Error('No se pudo conectar con ningún modelo de Gemini en este momento.');
}
