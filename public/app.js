// Frontend Application: MAVA LoL Coach (High-Elo Tactical & Mathematical LoL Companion)

const state = {
  staticData: null,
  summonerBundle: null,
  selectedTab: 'live',
  selectedMathChamp: 'yasuo',
  selectedRouteIdx: 0,
  fbGold: 1250,
  gwMode: 'gw40',
  asMode: 'cold',
  scalingMetric: 'ehp40',
  microChamp: 'yasuo',
  akaliLevel: 5,
  selectedTimelineMatchIdx: 0,
  homeRiotId: localStorage.getItem('mava_home_riot_id') || '',
  homeRegion: localStorage.getItem('mava_home_region') || 'euw',
  clientBundleCache: new Map(),
  inflightBundleMap: new Map(),
  profileReqSeq: 0,
  creatorHubReqSeq: 0,
  recentProfiles: (() => {
    try { return JSON.parse(localStorage.getItem('mava_recent_profiles') || '[]') || []; } catch { return []; }
  })(),
  dpmQueueFilter: 'ALL',
  dpmChampFilter: 'ALL',
  dpmSidePoolMode: 'all',
  dpmFlexExpanded: false,
  dpmExpandedMatchIds: {},
  dpmDrawerTabs: {},
  dpmMatchDetailCache: {},
  creatorHubProfile: null,
  champMetaCache: {},
  // 5v5 Optimizer state
  optMyChamp: 'yasuo',
  activeEnemySlot: 0,
  enemyComp: [
    { role: 'TOP', name: 'Jax', ddKey: 'Jax', id: 24 },
    { role: 'JGL', name: 'Vi', ddKey: 'Vi', id: 254 },
    { role: 'MID', name: 'Syndra', ddKey: 'Syndra', id: 134 },
    { role: 'ADC', name: 'Jinx', ddKey: 'Jinx', id: 222 },
    { role: 'SUP', name: 'Leona', ddKey: 'Leona', id: 89 }
  ],
  chatHistory: [],
  previousInteractionId: null,
  matchups: {
    champion: 'Yasuo',
    vsChampion: 'Akali',
    mode: 'playing',
    role: 'ALL',
    region: 'ALL',
    source: 'ALL',
    loading: false,
    loadedOnce: false,
    data: null,
    selectedVodId: null,
    seekSec: 0,
    autoplayOnSeek: false,
    expandedVodIds: {},
    pickerSide: null,
    pickerQuery: '',
    error: null
  },
  ladder: {
    tab: 'soloq',
    region: 'euw',
    otpRegion: 'global',
    role: 'ALL',
    proOnly: false,
    champion: '',
    sortBy: 'rank',
    search: '',
    page: 1,
    pickerOpen: false,
    pickerQuery: '',
    loading: false,
    cache: {},
    data: null,
    error: null
  },
  perf: {
    lastLivePollSig: '',
    overlaysInitDone: false
  },
  music: {
    inited: false,
    bridgeBound: false,
    player: null,
    playerReady: false,
    playerCreatingPromise: null,
    apiLoadingPromise: null,
    query: '',
    searching: false,
    searchResults: [],
    queue: [],
    queueIndex: -1,
    activeTrack: null,
    pendingTrackId: null,
    playing: false,
    currentTime: 0,
    duration: 0,
    volume: Number(localStorage.getItem('mavaMusicVol') || 75),
    muted: false,
    shuffle: false,
    repeat: 'list', // 'off' | 'list' | 'track'
    autoRadio: true,
    playerViewMode: localStorage.getItem('mavaMusicViewMode') || 'video', // 'video' | 'pip' | 'audio'
    sourceFilter: 'all', // 'all' | 'ytm' | 'yt'
    stageObserver: null,
    stageListenersBound: false,
    rightView: 'search', // 'search' | 'queue'
    statusNote: '',
    config: { globalHotkeys: true, overlayMini: true },
    tickTimer: null,
    fallbackTriedIds: new Set(),
    fallbackSourceTrack: null,
    fallbackRetries: 0
  },
  liveDraft: {
    simulatorActive: false,
    pickerLockMode: false,
    position: 'MID',
    isBlindPick: true,
    allies: [
      { role: 'TOP', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'JGL', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'ADC', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'SUP', name: '', ddKey: '', id: 0, icon: '' }
    ],
    enemies: [
      { role: 'TOP', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'JGL', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'MID', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'ADC', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'SUP', name: '', ddKey: '', id: 0, icon: '' }
    ],
    bans: [null, null, null, null, null, null, null, null, null, null],
    myTeamBans: [null, null, null, null, null],
    theirTeamBans: [null, null, null, null, null],
    myPick: { championId: 0, name: '', ddKey: '', icon: '', isHovered: false, isMyTurnNow: false, myPickCompleted: false, canBanNow: false, myActionPhase: 'WAITING', timeLeftSec: 0 },
    lastSyncedPickKey: '',
    buildMode: 'comp',
    pickFilter: 'all',
    autoPredictRoles: true,
    hideProvisionalBuilds: false,
    showProvisionalBuilds: true,
    activeTarget: { group: 'enemies', index: 2 },
    selectedLoadoutKey: null,
    evaluation: null,
    lcuClient: null,
    toast: null
  },
  autoImport: {
    config: {
      enabled: true,
      importBuild: true,
      importRunes: true,
      importSpells: false,
      triggerOn: 'lock',
      preferredBuildMode: 'auto'
    },
    lastSeenEventId: 0,
    lastEvent: null
  },
  appUpdater: null,
  championPool: {
    suggestOutsidePool: true,
    mains: [
      { ddKey: 'Yasuo', roles: ['MID', 'TOP'], tier: 'MAIN' },
      { ddKey: 'Yone', roles: ['MID', 'TOP'], tier: 'MAIN' },
      { ddKey: 'Akali', roles: ['MID', 'TOP'], tier: 'MAIN' }
    ]
  },
  championPoolDraft: null
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const UI_ICON_PATHS = {
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
  prev: '<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" x2="5" y1="19" y2="5"/>',
  next: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/>',
  shuffle: '<path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  volumeMute: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>',
  tv: '<rect width="20" height="15" x="2" y="7" rx="2"/><polyline points="17 2 12 7 7 2"/>',
  pip: '<rect width="20" height="14" x="2" y="5" rx="2"/><rect width="8" height="6" x="12" y="11" rx="1"/>',
  headphones: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z"/><path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3Z"/>',
  infinity: '<path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.33-6 4Z"/>',
  keyboard: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/>',
  window: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/>',
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  diamond: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>',
  swords: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/><path d="M14.5 6.5 18 3h3v3l-3.5 3.5"/><path d="m5 14 4 4"/><path d="m7 17-3 3"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/>',
  clipboard: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  brain: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
  refresh: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  hand: '<polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="22"/>',
  sidebar: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>',
  expand: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" x2="14" y1="3" y2="10"/><line x1="3" x2="10" y1="21" y2="14"/>',
  hexagon: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><circle cx="12" cy="12" r="3"/>',
  chart: '<path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/>',
  swap: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
  flask: '<path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/>',
  film: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M17 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/>'
};

function uiIcon(name, size = 14) {
  const path = UI_ICON_PATHS[name] || UI_ICON_PATHS.bolt;
  return `<svg class="ui-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

// Lightweight Markdown -> HTML renderer (supports tables, headings, lists, code, bold, blockquotes)
function renderMarkdown(md) {
  const lines = String(md || '').split('\n');
  let html = '';
  let inList = false;
  let inTable = false;
  let tableRows = [];

  const fmtInline = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');

  function flushList() {
    if (inList) { html += '</ul>'; inList = false; }
  }
  function flushTable() {
    if (!inTable) return;
    inTable = false;
    if (!tableRows.length) return;
    html += '<table><thead><tr>';
    const headers = tableRows[0];
    headers.forEach(h => { html += `<th>${fmtInline(h)}</th>`; });
    html += '</tr></thead><tbody>';
    for (let i = 1; i < tableRows.length; i++) {
      if (tableRows[i].every(c => /^[-:\s]+$/.test(c))) continue;
      html += '<tr>' + tableRows[i].map(c => `<td>${fmtInline(c)}</td>`).join('') + '</tr>';
    }
    html += '</tbody></table>';
    tableRows = [];
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('|') && line.endsWith('|')) {
      flushList();
      inTable = true;
      tableRows.push(line.slice(1, -1).split('|').map(c => c.trim()));
      continue;
    } else {
      flushTable();
    }

    if (!line) {
      flushList();
      continue;
    }
    if (line.startsWith('#### ')) {
      flushList();
      html += `<h4>${fmtInline(line.slice(5))}</h4>`;
    } else if (line.startsWith('### ')) {
      flushList();
      html += `<h3>${fmtInline(line.slice(4))}</h3>`;
    } else if (line.startsWith('## ')) {
      flushList();
      html += `<h3>${fmtInline(line.slice(3))}</h3>`;
    } else if (line.startsWith('> ')) {
      flushList();
      html += `<blockquote>${fmtInline(line.slice(2))}</blockquote>`;
    } else if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${fmtInline(line.replace(/^([-*]|\d+\.)\s+/, ''))}</li>`;
    } else {
      flushList();
      html += `<p>${fmtInline(line)}</p>`;
    }
  }
  flushList();
  flushTable();
  return `<div class="md-body">${html}</div>`;
}

function getActiveRiotId() {
  const inpVal = document.getElementById('riotIdInput')?.value?.trim() || '';
  if (inpVal) return inpVal;
  const s = state.summonerBundle?.summoner;
  if (s?.gameName && s?.tagLine) return `${s.gameName}#${s.tagLine}`;
  return state.homeRiotId || '';
}

function saveHomeProfile(riotId, region) {
  const cleanId = String(riotId || '').trim();
  const cleanReg = String(region || 'euw').toLowerCase();
  if (!cleanId) return;
  state.homeRiotId = cleanId;
  state.homeRegion = cleanReg;
  localStorage.setItem('mava_home_riot_id', cleanId);
  localStorage.setItem('mava_home_region', cleanReg);
  const inp = document.getElementById('riotIdInput');
  const reg = document.getElementById('regionSelect');
  if (inp && document.activeElement !== inp) inp.value = cleanId;
  if (reg) reg.value = cleanReg;
}

function renderWelcomeOnboardingProfile() {
  const root = document.getElementById('dpmProfileRoot');
  const chip = document.getElementById('titleSummonerChip');
  if (chip) chip.textContent = 'Conecta tu Riot ID';
  if (!root) return;
  const savedReg = state.homeRegion || 'euw';
  root.innerHTML = `
    <div class="dpm-hero-bar" style="flex-direction: column; align-items: stretch; gap: 14px; padding: 20px;">
      <div>
        <div style="font-size: 1.15rem; font-weight: 900; color: #f8fafc;">👋 Bienvenido a MAVA LoL Coach</div>
        <div style="font-size: 0.84rem; color: var(--text-muted); margin-top: 4px; line-height: 1.45;">
          Vincula tu <strong>Riot ID (Nombre#TAG)</strong> para cargar tu rango, historial de partidas y KPIs de OP.GG.<br/>
          Si abres el <strong>Cliente de League of Legends</strong>, tu cuenta se detectará automáticamente. Mientras tanto, todas las pestañas (<strong>En Vivo, Matchups, Clasif., Música, Overlays y Mayhem</strong>) ya funcionan al 100%.
        </div>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
        <input id="onboardRiotInput" type="text" class="input-dark mono" placeholder="TuNombre#TAG (ej. Faker#KR1)" style="flex: 1; min-width: 210px;" />
        <select id="onboardRegionSel" class="select-dark mono">
          ${['euw', 'lan', 'las', 'na', 'br', 'eune', 'kr', 'jp', 'oce', 'tr', 'ru'].map(r =>
            `<option value="${r}" ${r === savedReg ? 'selected' : ''}>${r.toUpperCase()}</option>`
          ).join('')}
        </select>
        <button id="onboardLinkBtn" type="button" class="btn btn-primary">↻ Vincular mi perfil</button>
      </div>
    </div>
  `;
  const triggerLink = () => {
    const val = document.getElementById('onboardRiotInput')?.value?.trim() || '';
    const reg = document.getElementById('onboardRegionSel')?.value || 'euw';
    if (!val) return;
    const parsed = parseOpggSearchInput(val, reg);
    saveHomeProfile(parsed.riotId, parsed.region);
    loadSummonerData(true);
  };
  document.getElementById('onboardLinkBtn')?.addEventListener('click', triggerLink);
  document.getElementById('onboardRiotInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') triggerLink();
  });
}

// ==================== INITIALIZATION ====================
async function init() {
  const rInp = document.getElementById('riotIdInput');
  const rReg = document.getElementById('regionSelect');
  if (rInp && state.homeRiotId) rInp.value = state.homeRiotId;
  if (rReg && state.homeRegion) rReg.value = state.homeRegion;

  bindGlobalEvents();
  bindYtmDesktopBridge();
  initAutoImportAndUpdater();
  try {
    const staticRes = await fetch('/api/static-data').then(r => r.json());
    state.staticData = staticRes;
    if (staticRes.championPool?.mains?.length) {
      state.championPool = staticRes.championPool;
    }
    updateGeminiBadge(staticRes.gemini);
    renderMatchupsTab();
    seedInitialCoachMessage();
    syncLiveModeVisibility();
  } catch (err) {
    console.error('Error loading static data:', err);
  }

  initOverlaysTab();
  initMayhemTab();
  pollLiveLolClient();
  setInterval(pollLiveLolClient, 2500);
  await loadSummonerData(false);
}

function updateGeminiBadge(cfg) {
  const dot = document.getElementById('geminiStatusDot');
  const lbl = document.getElementById('geminiStatusLabel');
  const sub = document.getElementById('coachEngineSubtitle');
  if (cfg?.connected) {
    dot.classList.add('online');
    lbl.textContent = 'IA: Gemini 4';
    if (sub) sub.textContent = `Conectado en vivo a Google ${cfg.model} (${cfg.maskedKey})`;
  } else {
    dot.classList.remove('online');
    lbl.textContent = 'IA: Local';
    if (sub) sub.textContent = 'Motor Táctico Local activo (conecta tu Gemini API Key en Ajustes o en el botón IA)';
  }
}

const REGION_DEFAULT_TAG = {
  euw: 'EUW', na: 'NA1', kr: 'KR1', eune: 'EUNE',
  lan: 'LAN', las: 'LAS', br: 'BR1', jp: 'JP1', tr: 'TR1', oce: 'OCE',
};

function parseOpggSearchInput(raw, fallbackRegion = 'euw') {
  const txt = String(raw || '').trim();
  const baseReg = String(fallbackRegion || 'euw').toLowerCase();
  if (!txt) return { riotId: getActiveRiotId(), region: baseReg };

  // Support pasting full OP.GG URL: https://www.op.gg/summoners/euw/Faker-KR1
  const urlMatch = txt.match(/op\.gg\/summoners\/([a-z0-9]+)\/([^/?#]+)/i);
  if (urlMatch) {
    const uReg = urlMatch[1].toLowerCase();
    const slug = decodeURIComponent(urlMatch[2]);
    const dashIdx = slug.lastIndexOf('-');
    const riotId = dashIdx > 0 ? `${slug.slice(0, dashIdx)}#${slug.slice(dashIdx + 1)}` : `${slug}#${REGION_DEFAULT_TAG[uReg] || uReg.toUpperCase()}`;
    return { riotId, region: REGION_DEFAULT_TAG[uReg] ? uReg : baseReg };
  }

  // Normalize "Name #TAG" spaces around '#'
  const cleaned = txt.replace(/\s*#\s*/, '#');
  if (cleaned.includes('#')) {
    const [gn, tl] = cleaned.split('#');
    return { riotId: `${gn.trim()}#${(tl || REGION_DEFAULT_TAG[baseReg] || 'EUW').trim()}`, region: baseReg };
  }

  // Support "Name-TAG" shorthand
  const dashIdx = cleaned.lastIndexOf('-');
  if (dashIdx > 0 && dashIdx < cleaned.length - 1 && cleaned.slice(dashIdx + 1).length <= 6) {
    return { riotId: `${cleaned.slice(0, dashIdx).trim()}#${cleaned.slice(dashIdx + 1).trim()}`, region: baseReg };
  }

  return { riotId: `${cleaned}#${REGION_DEFAULT_TAG[baseReg] || 'EUW'}`, region: baseReg };
}

function getBundleCacheKey(riotId, region) {
  return `${String(region || 'euw').toLowerCase()}:${String(riotId || '').trim().toLowerCase()}`;
}

function fetchSummonerBundleClient(riotId, region, forceRefresh = false) {
  const key = getBundleCacheKey(riotId, region);
  if (!forceRefresh) {
    const hit = state.clientBundleCache.get(key);
    if (hit && Date.now() - hit.ts < 180_000) {
      return Promise.resolve(hit.data);
    }
    if (state.inflightBundleMap.has(key)) {
      return state.inflightBundleMap.get(key);
    }
  }
  const url = `/api/summoner?riotId=${encodeURIComponent(riotId)}&region=${encodeURIComponent(region)}${forceRefresh ? '&refresh=1' : ''}`;
  const promise = fetch(url)
    .then((r) => r.json())
    .then((data) => {
      if (data?.error) throw new Error(data.error);
      state.clientBundleCache.set(key, { ts: Date.now(), data });
      return data;
    })
    .finally(() => {
      state.inflightBundleMap.delete(key);
    });
  state.inflightBundleMap.set(key, promise);
  return promise;
}

let _prefetchHoverTimer = null;
function prefetchSummonerProfile(riotId, region) {
  if (!riotId || !String(riotId).includes('#')) return;
  clearTimeout(_prefetchHoverTimer);
  _prefetchHoverTimer = setTimeout(() => {
    const key = getBundleCacheKey(riotId, region);
    const hit = state.clientBundleCache.get(key);
    if (hit && Date.now() - hit.ts < 180_000) return;
    fetchSummonerBundleClient(riotId, region, false).catch(() => {});
  }, 90);
}

function recordRecentProfile(bundle) {
  const s = bundle?.summoner;
  if (!s?.gameName || !s?.tagLine) return;
  const riotId = `${s.gameName}#${s.tagLine}`;
  const region = String(s.region || 'euw').toLowerCase();
  const entry = { riotId, region, icon: s.profileIcon || '' };
  const next = [entry, ...state.recentProfiles.filter((x) => x.riotId.toLowerCase() !== riotId.toLowerCase())].slice(0, 8);
  state.recentProfiles = next;
  try { localStorage.setItem('mava_recent_profiles', JSON.stringify(next)); } catch { /* ignore */ }
}

function removeRecentProfile(riotId) {
  state.recentProfiles = state.recentProfiles.filter((x) => x.riotId.toLowerCase() !== riotId.toLowerCase());
  try { localStorage.setItem('mava_recent_profiles', JSON.stringify(state.recentProfiles)); } catch { /* ignore */ }
}

function syncSearchBarState(activeRiotId, activeRegion) {
  const inp = document.getElementById('dpmSearchInput');
  const regSel = document.getElementById('dpmSearchRegion');
  const clearBtn = document.getElementById('dpmSearchClearBtn');
  const homeBtn = document.getElementById('dpmQuickHomeBtn');
  if (inp && document.activeElement !== inp) inp.value = activeRiotId;
  if (regSel && activeRegion) regSel.value = String(activeRegion).toLowerCase();
  if (clearBtn && inp) clearBtn.hidden = !inp.value.trim();
  const isHome = String(activeRiotId || '').toLowerCase() === String(state.homeRiotId || '').toLowerCase();
  if (homeBtn) homeBtn.hidden = isHome;
  renderDpmRecentProfilesBar(activeRiotId, activeRegion);
}

function renderDpmRecentProfilesBar(activeRiotId, activeRegion) {
  const bar = document.getElementById('dpmRecentProfilesBar');
  if (!bar) return;
  const list = [...state.recentProfiles];
  const homeId = state.homeRiotId || '';
  if (homeId && !list.some((x) => x.riotId.toLowerCase() === homeId.toLowerCase())) {
    list.unshift({ riotId: homeId, region: state.homeRegion || 'euw', icon: '' });
  }
  bar.innerHTML = list.map((item) => {
    const isActive = item.riotId.toLowerCase() === String(activeRiotId || '').toLowerCase();
    const isHome = item.riotId.toLowerCase() === homeId.toLowerCase();
    return `
      <div class="dpm-recent-chip ${isActive ? 'active' : ''}" data-recent-riot="${esc(item.riotId)}" data-recent-reg="${esc(item.region || activeRegion || 'euw')}">
        ${item.icon ? `<img src="${esc(item.icon)}" alt="" />` : `<span style="padding-left:5px;">${isHome ? '🏠' : '👤'}</span>`}
        <span>${esc(item.riotId)}</span>
        <span class="mono" style="font-size:0.62rem; color:var(--text-dim);">${esc(String(item.region || 'euw').toUpperCase())}</span>
        ${!isHome ? `<span class="dpm-recent-del" data-del-recent="${esc(item.riotId)}" title="Quitar">✕</span>` : ''}
      </div>
    `;
  }).join('');

  bar.querySelectorAll('.dpm-recent-chip').forEach((chip) => {
    chip.addEventListener('click', () => openSummonerProfile(chip.dataset.recentRiot, chip.dataset.recentReg));
    chip.addEventListener('mouseenter', () => prefetchSummonerProfile(chip.dataset.recentRiot, chip.dataset.recentReg));
  });
  bar.querySelectorAll('[data-del-recent]').forEach((del) => {
    del.addEventListener('click', (ev) => {
      ev.stopPropagation();
      removeRecentProfile(del.dataset.delRecent);
      renderDpmRecentProfilesBar(activeRiotId, activeRegion);
    });
  });
}

function renderDpmLoadingSkeleton(riotId, region, hintMeta = null) {
  const root = document.getElementById('dpmProfileRoot');
  if (!root) return;
  const [gn, tl] = String(riotId || 'Cargando').split('#');
  root.innerHTML = `
    <div class="dpm-hero-bar">
      <div class="dpm-hero-id">
        <div class="dpm-hero-avatar-wrap">
          ${hintMeta?.icon
            ? `<img class="dpm-hero-avatar" src="${esc(hintMeta.icon)}" alt="${esc(gn)}" />`
            : `<div class="dpm-hero-avatar dpm-skel-bar"></div>`
          }
        </div>
        <div>
          <div class="dpm-hero-name-row">
            <span class="dpm-hero-name">${esc(gn)}</span>
            ${tl ? `<span class="dpm-hero-tag mono">#${esc(tl)}</span>` : ''}
            <span class="dpm-region-pill">${esc(String(region || 'EUW').toUpperCase())}</span>
            ${hintMeta?.tierLabel ? `<span class="badge mono">${esc(hintMeta.tierLabel)}</span>` : ''}
          </div>
          <div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">
            Cargando perfil rápido desde OP.GG...
          </div>
        </div>
      </div>
    </div>
    <div class="dpm-layout">
      <div class="dpm-left-col">
        <div class="dpm-skel-bar" style="height:260px;"></div>
        <div class="dpm-skel-bar" style="height:210px;"></div>
      </div>
      <div class="dpm-right-col">
        <div class="dpm-skel-bar" style="height:96px;"></div>
        <div class="dpm-skel-bar" style="height:76px;"></div>
        <div class="dpm-skel-bar" style="height:76px;"></div>
        <div class="dpm-skel-bar" style="height:76px;"></div>
        <div class="dpm-skel-bar" style="height:76px;"></div>
      </div>
    </div>
  `;
}

async function loadSummonerData(forceRefresh = false, hintMeta = null, opts = {}) {
  const silent = Boolean(opts?.silent);
  const riotId = document.getElementById('riotIdInput')?.value.trim() || state.homeRiotId || '';
  const region = document.getElementById('regionSelect')?.value || state.homeRegion || 'euw';
  if (!riotId) {
    renderWelcomeOnboardingProfile();
    renderDpmRecentProfilesBar('', region);
    return;
  }
  const btn = document.getElementById('syncOpggBtn');
  const prevFirstMatchId = state.summonerBundle?.recentMatches?.[0]?.id || null;
  const prevSoloLp = state.summonerBundle?.summoner?.soloQueue?.lp ?? null;
  const prevSoloTier = state.summonerBundle?.summoner?.soloQueue?.tier || '';
  const prevMatchesLen = (state.summonerBundle?.recentMatches || []).length;
  const reqId = ++state.profileReqSeq;
  if (!silent && btn) {
    btn.disabled = true;
    btn.textContent = 'Sincronizando...';
  }
  if (!silent) {
    syncSearchBarState(riotId, region);
  }

  const cacheHit = !forceRefresh ? state.clientBundleCache.get(getBundleCacheKey(riotId, region)) : null;
  if (cacheHit && Date.now() - cacheHit.ts < 180_000) {
    if (silent && (state.creatorHubProfile || Object.values(state.dpmExpandedMatchIds || {}).some(Boolean))) {
      return;
    }
    state.summonerBundle = cacheHit.data;
    document.getElementById('externalOpggLink').href = cacheHit.data.opggUrl;
    recordRecentProfile(cacheHit.data);
    renderSidebarProfile();
    if (!state.creatorHubProfile) {
      renderDpmProfileTab();
    }
    syncSearchBarState(`${cacheHit.data.summoner.gameName}#${cacheHit.data.summoner.tagLine}`, cacheHit.data.summoner.region);
    if (!silent && btn) {
      btn.disabled = false;
      btn.textContent = '↻ Sincronizar OP.GG';
    }
    return;
  }

  if (!silent && state.selectedTab === 'kpis' && !state.creatorHubProfile) {
    renderDpmLoadingSkeleton(riotId, region, hintMeta);
  }

  try {
    const data = await fetchSummonerBundleClient(riotId, region, forceRefresh);
    if (reqId !== state.profileReqSeq) return;
    if (silent && state.creatorHubProfile) return;
    if (silent) {
      const sameMatchTop = (data.recentMatches?.[0]?.id || null) === prevFirstMatchId && (data.recentMatches || []).length === prevMatchesLen;
      const sameRank = (data.summoner?.soloQueue?.lp ?? null) === prevSoloLp && (data.summoner?.soloQueue?.tier || '') === prevSoloTier;
      if (sameMatchTop && sameRank) return;
      if (Object.values(state.dpmExpandedMatchIds || {}).some(Boolean)) return;
    }
    state.summonerBundle = data;
    document.getElementById('externalOpggLink').href = data.opggUrl;
    const syncedId = `${data.summoner.gameName}#${data.summoner.tagLine}`;
    if (!state.homeRiotId || forceRefresh) {
      saveHomeProfile(syncedId, data.summoner.region || region);
    }
    recordRecentProfile(data);
    renderSidebarProfile();
    renderDpmProfileTab();
    syncSearchBarState(syncedId, data.summoner.region);
  } catch (err) {
    if (reqId !== state.profileReqSeq || silent) return;
    const root = document.getElementById('dpmProfileRoot');
    if (root) {
      root.innerHTML = `
        <div class="dpm-hero-bar" style="color: var(--crimson); font-size: 0.85rem;">
          No se pudo cargar OP.GG para <strong>${esc(riotId)}</strong>: ${esc(err.message)}
        </div>`;
    }
  } finally {
    if (reqId === state.profileReqSeq && !silent && btn) {
      btn.disabled = false;
      btn.textContent = '↻ Sincronizar OP.GG';
    }
  }
}

// ==================== BANNER & TAB 1: KPIS ====================
function renderSidebarProfile() {
  const b = state.summonerBundle;
  const sp = document.getElementById('sidebarProfile');
  if (!b || !sp) return;
  const s = b.summoner;
  const solo = s.soloQueue;
  const tierShort = solo?.tier
    ? `${solo.tier[0]}${solo.division || ''} · ${solo.lp}LP`
    : `Nv.${s.level}`;
  sp.innerHTML = `
    <img src="${esc(s.profileIcon)}" alt="${esc(s.gameName)}" />
    <span class="sidebar-profile-tier mono">${esc(tierShort)}</span>
  `;
  sp.onclick = () => switchTab('kpis');

  const chip = document.getElementById('titleSummonerChip');
  if (chip) {
    chip.textContent = solo
      ? `${s.gameName}#${s.tagLine} · ${solo.tier} ${solo.division} · ${solo.lp} LP`
      : `${s.gameName}#${s.tagLine} · ${s.region}`;
  }
}

function scoreToneColor(tone, isMvp = false, numericScore = null) {
  if (isMvp || tone === 'mvp-rainbow') return '#fbbf24';
  if (numericScore != null) {
    const s = Number(numericScore);
    if (s >= 75) return '#f59e0b';
    if (s >= 50) return '#34d399';
    if (s >= 25) return '#f87171';
    return '#94a3b8';
  }
  if (tone === 'gold') return '#f59e0b';
  if (tone === 'green' || tone === 'cyan') return '#34d399';
  if (tone === 'red' || tone === 'crimson' || tone === 'amber') return '#f87171';
  if (tone === 'gray') return '#94a3b8';
  return '#94a3b8';
}

function getWeatherFateSvg(key, size = 16) {
  if (key === 'sun') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="5" fill="#fbbf24"/><g stroke="#fde047" stroke-width="2" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/><line x1="4.9" y1="4.9" x2="7.1" y2="7.1"/><line x1="16.9" y1="16.9" x2="19.1" y2="19.1"/><line x1="19.1" y1="4.9" x2="16.9" y2="7.1"/><line x1="7.1" y1="16.9" x2="4.9" y2="19.1"/></g></svg>`;
  }
  if (key === 'partly_sunny') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="9" r="4" fill="#fbbf24"/><path d="M9 2v2M3 9h2M4.8 4.8l1.4 1.4M13.2 4.8l-1.4 1.4" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/><path d="M7.5 19h9.5a3.5 3.5 0 0 0 .4-6.98A4.8 4.8 0 0 0 8 11.5a3.8 3.8 0 0 0-.5 7.5z" fill="#cbd5e1"/></svg>`;
  }
  if (key === 'cloudy') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><path d="M6.5 18h10.5a3.8 3.8 0 0 0 .5-7.57A5 5 0 0 0 7.7 9.8 4.1 4.1 0 0 0 6.5 18z" fill="#94a3b8"/></svg>`;
  }
  if (key === 'rain') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><path d="M6.5 15h10.5a3.5 3.5 0 0 0 .4-6.98A4.8 4.8 0 0 0 8 7.5a3.8 3.8 0 0 0-.5 7.5z" fill="#94a3b8"/><path d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><path d="M6.5 14h10.5a3.5 3.5 0 0 0 .4-6.98A4.8 4.8 0 0 0 8 6.5a3.8 3.8 0 0 0-.5 7.5z" fill="#64748b"/><path d="M13 13l-2.8 4.5h2.6L11.2 22l4.8-5.5h-2.7L15 13h-2z" fill="#fbbf24" stroke="#ef4444" stroke-width="0.6"/></svg>`;
}

const CLIENT_FATE_TIERS = {
  sun: { key: 'sun', weatherLabel: 'Sol brillante', fateTag: 'Fate Radiante', teamLabel: 'Equipo muy bueno', tone: 'sun', color: '#fbbf24' },
  partly_sunny: { key: 'partly_sunny', weatherLabel: 'Nublado con sol', fateTag: 'Fate Sólido', teamLabel: 'Equipo bueno', tone: 'good', color: '#34d399' },
  cloudy: { key: 'cloudy', weatherLabel: 'Nublado', fateTag: 'Fate Equilibrado', teamLabel: 'Equipo equilibrado', tone: 'mid', color: '#cbd5e1' },
  rain: { key: 'rain', weatherLabel: 'Lluvia', fateTag: 'Fate Malo', teamLabel: 'Equipo malo', tone: 'bad', color: '#fb7185' },
  storm: { key: 'storm', weatherLabel: 'Tormenta', fateTag: 'Fate Tormenta', teamLabel: 'Equipo muy malo', tone: 'storm', color: '#ef4444' },
};

function clientFateKeyFromScore(score, sun = 63, good = 54, rain = 46, storm = 37) {
  if (score >= sun) return 'sun';
  if (score >= good) return 'partly_sunny';
  if (score >= rain) return 'cloudy';
  if (score >= storm) return 'rain';
  return 'storm';
}

function getCalibratedMatchFateClient(m) {
  if (!m) return { ...CLIENT_FATE_TIERS.cloudy, fateScore: 50, teammateAvgScore: 50, enemyAvgScore: null };
  if (m.teamFate?.calibrationVer === 2) return m.teamFate;
  const parts = Array.isArray(m.participants) ? m.participants : [];
  const me = parts.find(p => p?.isTarget);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let fateScore = 50;
  let teammateAvgScore = 0;
  let enemyAvgScore = null;

  if (me && parts.length >= 2) {
    const myKey = me.teamKey ?? me.teamId;
    const sameTeam = p => (me.teamKey != null ? p.teamKey === myKey : p.teamId === myKey);
    const mates = parts.filter(p => p && p !== me && !p.isTarget && sameTeam(p));
    const enemies = parts.filter(p => p && !sameTeam(p));
    teammateAvgScore = mates.length ? mates.reduce((s, t) => s + Number(t.carryScore || 50), 0) / mates.length : 0;
    enemyAvgScore = enemies.length ? enemies.reduce((s, e) => s + Number(e.carryScore || 50), 0) / enemies.length : null;
    if (teammateAvgScore > 0 && enemyAvgScore != null && enemyAvgScore > 0) {
      fateScore = Math.round(clamp(50 + (teammateAvgScore - enemyAvgScore) * 0.32 + (teammateAvgScore - 63.5) * 0.32, 0, 100));
    } else if (teammateAvgScore > 0) {
      fateScore = Math.round(clamp(50 + (teammateAvgScore - 63.5) * 0.65, 0, 100));
    }
  } else {
    const old = m.teamFate || m.teamQuality || {};
    teammateAvgScore = Number(old.teammateAvgScore || 0);
    if (teammateAvgScore > 0) {
      fateScore = Math.round(clamp(50 + (teammateAvgScore - 63.5) * 0.65, 0, 100));
    } else {
      fateScore = (m.isWin || m.win) ? 57 : 43;
      teammateAvgScore = (m.isWin || m.win) ? 66 : 52;
    }
  }
  const key = clientFateKeyFromScore(fateScore);
  const res = {
    ...CLIENT_FATE_TIERS[key],
    fateScore: Math.round(fateScore),
    teammateAvgScore: Math.round(teammateAvgScore || 50),
    enemyAvgScore: enemyAvgScore != null ? Math.round(enemyAvgScore) : null,
    calibrationVer: 2,
  };
  m.teamFate = res;
  m.teamQuality = res;
  return res;
}

function computeClientTeamFateSummary(matches = []) {
  const counts = { sun: 0, partly_sunny: 0, cloudy: 0, rain: 0, storm: 0 };
  const n = Array.isArray(matches) ? matches.length : 0;
  if (!n) return { games: 0, myAvgScore: 0, teammateAvgScore: 50, enemyAvgScore: null, deltaVsEnemy: null, counts, overallFate: CLIENT_FATE_TIERS.cloudy, summaryText: '' };

  let mySum = 0; let mateSum = 0; let enemySum = 0; let enemyGames = 0;
  let fateSum = 0; let wFateSum = 0; let wTot = 0;
  matches.forEach((m, idx) => {
    const myS = Number(m.carryScore ?? 50);
    const fate = getCalibratedMatchFateClient(m);
    const fs = Number(fate.fateScore ?? 50);
    const k = counts[fate.key] !== undefined ? fate.key : 'cloudy';
    counts[k] += 1;
    mySum += myS;
    mateSum += Number(fate.teammateAvgScore ?? 50);
    if (fate.enemyAvgScore != null) {
      enemySum += Number(fate.enemyAvgScore);
      enemyGames += 1;
    }
    const w = idx < 10 ? 1.45 : idx < 25 ? 1.15 : 0.85;
    fateSum += fs;
    wFateSum += fs * w;
    wTot += w;
  });

  const myAvgScore = Math.round(mySum / n);
  const teammateAvgScore = Math.round(mateSum / n);
  const enemyAvgScore = enemyGames > 0 ? Math.round(enemySum / enemyGames) : null;
  const deltaVsEnemy = enemyAvgScore != null ? teammateAvgScore - enemyAvgScore : null;
  const deltaVsTeam = myAvgScore - teammateAvgScore;
  const avgFate = fateSum / n;
  const effFate = n <= 5 ? avgFate : (avgFate * 0.65 + (wFateSum / Math.max(1, wTot)) * 0.35);
  const spreadScale = n <= 1 ? 1.0 : Math.max(0.32, Math.min(1.0, 1.75 / Math.sqrt(n)));

  let overallKey = clientFateKeyFromScore(
    effFate,
    50 + 13 * spreadScale,
    50 + 4 * spreadScale,
    50 - 4 * spreadScale,
    50 - 13 * spreadScale
  );
  if (counts.sun / n >= 0.42 && counts.sun > (counts.rain + counts.storm) && effFate >= 54.5) {
    overallKey = 'sun';
  } else if (counts.storm / n >= 0.42 && counts.storm > (counts.sun + counts.partly_sunny) && effFate <= 45.5) {
    overallKey = 'storm';
  }

  const overallFate = CLIENT_FATE_TIERS[overallKey] || CLIENT_FATE_TIERS.cloudy;
  const cmpTxt = enemyAvgScore != null
    ? `Aliados ${teammateAvgScore} vs Rivales ${enemyAvgScore} (${deltaVsEnemy >= 0 ? `+${deltaVsEnemy}` : deltaVsEnemy})`
    : `Aliados ${teammateAvgScore} de media`;

  let summaryText = '';
  if (overallKey === 'storm' || overallKey === 'rain') {
    summaryText = deltaVsTeam >= 6
      ? `Mala racha de equipos (${overallFate.weatherLabel}): ${cmpTxt} · rindes +${deltaVsTeam} pts sobre tus aliados.`
      : `Equipos por debajo del rival (${overallFate.weatherLabel}): ${cmpTxt}.`;
  } else if (overallKey === 'cloudy') {
    summaryText = deltaVsTeam >= 6
      ? `Emparejamientos parejos (${overallFate.weatherLabel}): ${cmpTxt} · +${deltaVsTeam} pts sobre tu equipo.`
      : `Emparejamientos equilibrados (${overallFate.weatherLabel}): ${cmpTxt} en ${n} partidas.`;
  } else {
    summaryText = `Buena suerte de equipos (${overallFate.weatherLabel}): ${cmpTxt} en ${n} partidas.`;
  }

  return {
    games: n,
    myAvgScore,
    teammateAvgScore,
    enemyAvgScore,
    deltaVsEnemy,
    deltaVsTeam,
    counts,
    overallFate,
    summaryText,
  };
}

function formatScoreBreakdownTooltip(bd, score = null) {
  if (!bd) return score != null ? `AI-Score: ${Math.round(Number(score) || 0)}` : '';
  const head = `AI-Score: ${Math.round(Number(score) || 0)}${bd.primaryLabel ? ` (Peso Principal: ${bd.primaryLabel})` : ''}`;
  const parts = [
    `Combate: ${bd.combat ?? '-'}`,
    `Economía/CS: ${bd.economy ?? '-'}`,
    `Torres: ${bd.structures ?? '-'}`,
    `Objetivos: ${bd.objectives ?? '-'}`,
    `Roam/Línea: ${bd.roamLane ?? '-'}`,
    `Visión/CC: ${bd.visionUtility ?? '-'}`,
  ];
  return `${head}\n${parts.join(' · ')}`;
}

let _ringGradSeq = 0;
function renderScoreRingSvg(score, rankBadge, tone, size = 48, scoreBreakdown = null) {
  const numScore = Math.max(0, Math.round(Number(score) || 0));
  const arcPct = Math.min(100, numScore);
  const isMvp = rankBadge === 'MVP' || tone === 'mvp-rainbow';
  const color = scoreToneColor(tone, isMvp, numScore);
  const stroke = 4;
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ - (arcPct / 100) * circ;
  const gradId = isMvp ? `mvpGrad_${++_ringGradSeq}` : '';
  const rankColor = isMvp ? '#fde047' : (rankBadge === 'ACE' ? '#c084fc' : '#9ca3af');
  const labelText = isMvp ? '👑 MVP' : (rankBadge || '');
  const tipText = formatScoreBreakdownTooltip(scoreBreakdown, numScore);

  return `
    <div class="dpm-ring-wrap ${isMvp ? 'is-mvp-ring' : ''}" style="width:${size}px;height:${size}px;cursor:help;" title="${esc(tipText)}">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform: rotate(-90deg);">
        ${isMvp ? `
          <defs>
            <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#38bdf8"/>
              <stop offset="35%" stop-color="#a855f7"/>
              <stop offset="68%" stop-color="#ec4899"/>
              <stop offset="100%" stop-color="#fbbf24"/>
            </linearGradient>
          </defs>
        ` : ''}
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="#07070b" stroke="rgba(255,255,255,0.1)" stroke-width="${stroke}" />
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${isMvp ? `url(#${gradId})` : color}" stroke-width="${stroke}"
          stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dash.toFixed(1)}" />
      </svg>
      <div class="dpm-ring-text">
        <span class="dpm-ring-score mono ${isMvp ? 'mvp-text-rainbow' : ''}" style="${isMvp ? '' : `color:${color};`}">${numScore}</span>
        ${labelText ? `<span class="dpm-ring-rank" style="color:${rankColor};">${esc(labelText)}</span>` : ''}
      </div>
    </div>
  `;
}

function formatRelTimeEs(iso) {
  const ts = Date.parse(iso || '');
  if (!ts) return '';
  const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 60) return `hace ${diffMin}m`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `hace ${diffH}h`;
  const diffD = Math.round(diffH / 24);
  return `hace ${diffD}d`;
}

function formatDayGroupHeaderEs(iso) {
  const d = new Date(iso || Date.now());
  if (Number.isNaN(d.getTime())) return 'Reciente';
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${d.getDate()} ${months[d.getMonth()]}`;
}

const _tierMedalImgCache = {};
function getTierMedalImage(tierName, onReady) {
  const key = String(tierName || '').toLowerCase();
  if (_tierMedalImgCache[key]) return _tierMedalImgCache[key];
  const img = new Image();
  img.src = `https://opgg-static.akamaized.net/images/medals_new/${key}.png`;
  img.onload = () => onReady?.();
  _tierMedalImgCache[key] = img;
  return img;
}

function openSummonerProfile(riotId, region, hintMeta = null) {
  if (!riotId || !String(riotId).includes('#')) return;
  state.creatorHubReqSeq++;
  state.creatorHubProfile = null;
  const targetRegion = String(region || document.getElementById('regionSelect')?.value || 'euw').toLowerCase();
  const rInput = document.getElementById('riotIdInput');
  const regSelect = document.getElementById('regionSelect');
  if (rInput) rInput.value = riotId;
  if (regSelect) regSelect.value = targetRegion;
  state.dpmExpandedMatchIds = {};
  state.dpmDrawerTabs = {};
  state.dpmQueueFilter = 'ALL';
  state.dpmChampFilter = 'ALL';
  state.dpmFlexExpanded = false;
  switchTab('kpis');
  const mainEl = document.querySelector('.app-main');
  if (mainEl) mainEl.scrollTop = 0;
  loadSummonerData(false, hintMeta);
}

async function openCreatorHub(slugOrRiotId, hintProfile = null) {
  const root = document.getElementById('dpmProfileRoot');
  const hubSeq = ++state.creatorHubReqSeq;
  switchTab('kpis');
  const mainEl = document.querySelector('.app-main');
  if (mainEl) mainEl.scrollTop = 0;

  if (hintProfile && Array.isArray(hintProfile.accounts) && hintProfile.accounts.length) {
    state.creatorHubProfile = hintProfile;
    renderDpmProfileTab();
  } else if (root) {
    root.innerHTML = `<div class="panel-card" style="padding:22px; text-align:center;">Cargando cuentas de <strong>${esc(slugOrRiotId)}</strong>...</div>`;
  }

  try {
    const param = String(slugOrRiotId || '').includes('#')
      ? `riotId=${encodeURIComponent(slugOrRiotId)}`
      : `slug=${encodeURIComponent(slugOrRiotId)}`;
    const res = await fetch(`/api/streamer-profile?${param}`).then(r => r.json());
    if (hubSeq !== state.creatorHubReqSeq) return;
    if (res?.profile) {
      state.creatorHubProfile = res.profile;
      renderDpmProfileTab();
    }
  } catch { /* keep hint if network hiccups */ }
}

function creatorTextCls(cr) {
  if (!cr) return '';
  return cr.isPro ? 'creator-gold-name' : 'creator-streamer-name';
}

function creatorPillCls(cr) {
  if (!cr) return '';
  return cr.isPro ? 'is-pro' : 'is-streamer';
}

function renderCreatorHubView(root) {
  const c = state.creatorHubProfile;
  if (!root || !c) return;
  const accounts = Array.isArray(c.accounts) ? c.accounts : [];
  const vods = Array.isArray(c.recentVods) ? c.recentVods : [];
  const isPro = Boolean(c.isPro);
  const isExPro = Boolean(c.isExPro);
  const nameCls = isPro ? 'creator-gold-name' : 'creator-streamer-name';
  const roleColor = isPro ? '#fbbf24' : '#c084fc';
  const totalGames = accounts.reduce((acc, a) => acc + Number(a.wins || 0) + Number(a.losses || 0), 0);
  const bestAcc = accounts[0] || null;
  const serversList = [...new Set(accounts.map(a => a.server).filter(Boolean))].join(' · ') || 'EUW';
  const topStatusLogo = c.currentTeamLogo || c.displayTeamLogo || '';
  const topStatusLogoHtml = topStatusLogo ? `<img class="creator-team-logo-xs" src="${esc(topStatusLogo)}" onerror="this.style.display='none'" alt="" style="margin-right:4px;" />` : '';
  const topStatusLabel = isPro
    ? `PRO PLAYER ACTIVO${c.currentTeam ? ` · ${c.currentTeam}` : ''}`
    : (isExPro ? `EX-PRO${c.displayTeam ? ` · Ex-${c.displayTeam}` : ''} · STREAMER VERIFICADO` : '📺 STREAMER VERIFICADO');
  const currentTeamName = c.currentTeam || '';
  const currentTeamLogo = c.currentTeamLogo || c.teamLogos?.[currentTeamName] || '';
  const historyRows = (Array.isArray(c.teamHistory) && c.teamHistory.length
    ? c.teamHistory.filter(t => t?.team && (!currentTeamName || !t.isCurrent || t.team.toLowerCase() !== currentTeamName.toLowerCase()))
    : (Array.isArray(c.formerTeams) ? c.formerTeams.map(team => ({ team, period: '' })) : []))
    .map(h => ({ ...h, logo: h.logo || c.teamLogos?.[h.team] || '' }));
  const hasTeamSection = Boolean(currentTeamName || historyRows.length);

  root.innerHTML = `
    <div style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; max-width:960px; margin-left:auto; margin-right:auto;">
      <button id="creatorHubBackBtn" class="btn btn-xs">⬅ Volver al perfil anterior</button>
      <span class="creator-pill ${isPro ? 'is-pro' : 'is-streamer'}" style="cursor:default; display:inline-flex; align-items:center; gap:5px;">${topStatusLogoHtml || (isPro ? '🏆 ' : '')}${esc(topStatusLabel)}</span>
    </div>

    <div class="creator-hub-card ${isPro ? 'is-pro' : ''}">
      <div class="creator-hub-top">
        <div class="creator-hub-identity">
          <img class="creator-hub-avatar" src="${esc(c.avatarUrl || 'https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg')}" onerror="this.onerror=null;this.src='https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg';" alt="${esc(c.name)}" />
          <div style="min-width:0;">
            <div class="${nameCls}" style="font-size:1.4rem; letter-spacing:0.02em; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span>${esc(c.name)}</span>
              ${(isPro || isExPro) && c.displayTeamLogo ? `<img class="creator-team-logo-md" src="${esc(c.displayTeamLogo)}" title="${esc(c.displayTeam || '')}" onerror="this.style.display='none'" alt="${esc(c.displayTeam || '')}" />` : ''}
            </div>
            <div class="mono" style="font-size:0.75rem; color:var(--text-muted); margin-top:2px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span>@${esc(c.slug)}</span>
              <span>·</span>
              ${c.displayTeamLogo ? `<img class="creator-team-logo-xs" src="${esc(c.displayTeamLogo)}" onerror="this.style.display='none'" alt="" />` : ''}
              <strong style="color:${roleColor};">${esc(c.roleBadge || c.kindLabel)}</strong>
              ${c.country ? `<span>· ${esc(c.country)}</span>` : ''}
            </div>
            <div style="display:flex; gap:6px; margin-top:8px; flex-wrap:wrap;">
              ${c.twitchUrl ? `<a href="${esc(c.twitchUrl)}" target="_blank" rel="noopener" class="btn btn-xs" style="border-color:rgba(169,112,255,0.65); color:#e9d5ff; background:rgba(145,70,255,0.2);">📺 Twitch ↗</a>` : ''}
              ${c.twitterUrl ? `<a href="${esc(c.twitterUrl)}" target="_blank" rel="noopener" class="btn btn-xs" style="border-color:rgba(255,255,255,0.2);">𝕏 @${esc(c.twitter)} ↗</a>` : ''}
              ${c.youtubeUrl ? `<a href="${esc(c.youtubeUrl)}" target="_blank" rel="noopener" class="btn btn-xs" style="border-color:rgba(239,68,68,0.45); color:#fca5a5;">▶ YouTube ↗</a>` : ''}
              ${c.kickUrl ? `<a href="${esc(c.kickUrl)}" target="_blank" rel="noopener" class="btn btn-xs" style="border-color:rgba(74,222,128,0.45); color:#86efac;">Kick ↗</a>` : ''}
            </div>
          </div>
        </div>

        <div class="creator-hub-stats-box mono">
          <div class="creator-hub-stat-cell">
            <div style="font-size:0.6rem; color:var(--text-dim);">CUENTAS ACTIVAS</div>
            <div style="font-size:1.05rem; font-weight:900; color:#fff; margin-top:2px;">${accounts.length}</div>
            <div style="font-size:0.6rem; color:var(--text-muted);">${esc(serversList)}</div>
          </div>
          <div class="creator-hub-stat-cell">
            <div style="font-size:0.6rem; color:var(--text-dim);">MEJOR RANGO</div>
            <div style="font-size:0.78rem; font-weight:900; color:${bestAcc?.tierColor || roleColor}; margin-top:3px;">${esc(bestAcc?.rankLabel || '—')}</div>
          </div>
          <div class="creator-hub-stat-cell">
            <div style="font-size:0.6rem; color:var(--text-dim);">PARTIDAS</div>
            <div style="font-size:1.05rem; font-weight:900; color:#fff; margin-top:2px;">${totalGames > 0 ? totalGames : '—'}</div>
            <div style="font-size:0.6rem; color:var(--text-muted);">SoloQ</div>
          </div>
        </div>
      </div>

      ${hasTeamSection ? `
        <div class="creator-teams-row">
          ${currentTeamName ? `
            <div class="creator-team-badge is-current">
              ${currentTeamLogo ? `<img class="creator-team-logo-md" src="${esc(currentTeamLogo)}" onerror="this.style.display='none'" alt="${esc(currentTeamName)}" />` : ''}
              <div style="display:flex; flex-direction:column; line-height:1.15;">
                <span class="mono" style="font-size:0.56rem; color:#fcd34d; opacity:0.85;">EQUIPO ACTUAL</span>
                <strong>${esc(currentTeamName)}</strong>
              </div>
            </div>
          ` : ''}
          ${historyRows.length ? `
            <div class="creator-team-history-wrap">
              <span class="mono" style="font-size:0.6rem; color:var(--text-dim); margin-right:4px;">${currentTeamName ? 'EQUIPOS ANTERIORES:' : 'EX-EQUIPOS:'}</span>
              ${historyRows.map(h => `
                <span class="creator-team-badge is-former" title="${esc(h.period || '')}">
                  ${h.logo ? `<img class="creator-team-logo-sm" src="${esc(h.logo)}" onerror="this.style.display='none'" alt="" />` : ''}
                  <strong>${esc(h.team)}</strong>${h.period ? `<span class="mono" style="font-size:0.58rem; color:var(--text-dim); margin-left:3px;">(${esc(h.period)})</span>` : ''}
                </span>
              `).join('')}
            </div>
          ` : ''}
        </div>
      ` : ''}

      <div class="mono" style="font-size:0.72rem; font-weight:800; color:var(--text-muted); margin-bottom:10px; letter-spacing:0.06em;">
        CUENTAS PRINCIPALES EN USO (${accounts.length})${c.archivedAccountsCount ? ` · <span style="color:var(--text-dim); font-weight:600;">${c.archivedAccountsCount} antiguas/inactivas ocultas</span>` : ''} · CLIC PARA ABRIR PERFIL Y VODS
      </div>

      <div class="creator-acc-grid">
        ${accounts.map(acc => `
          <div class="creator-acc-card" data-hub-open="${esc(acc.riotId)}" data-hub-reg="${esc(acc.regionCode || 'euw')}" data-hub-icon="${esc(acc.profileIcon || '')}" data-hub-tier="${esc(acc.rankLabel || '')}">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
              <div style="display:flex; align-items:center; gap:9px; min-width:0;">
                <img src="${esc(acc.profileIcon || c.avatarUrl || 'https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg')}" onerror="this.onerror=null;this.src='https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg';" style="width:34px; height:34px; border-radius:8px; border:1px solid ${isPro ? 'rgba(251,191,36,0.45)' : 'rgba(192,132,252,0.45)'}; flex-shrink:0;" alt="" />
                <div style="min-width:0;">
                  <div style="display:flex; align-items:center; gap:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                    <strong class="${nameCls}" style="font-size:0.86rem;">${esc(acc.gameName)}</strong>
                    <span class="mono" style="font-size:0.72rem; color:var(--text-muted);">#${esc(acc.tagLine)}</span>
                  </div>
                  <div style="font-size:0.65rem; color:var(--text-dim);">${acc.live ? '<span style="color:#34d399; font-weight:800;">● EN PARTIDA AHORA</span>' : (acc.lastPlayedAt ? `Jugó ${formatRelTimeEs(acc.lastPlayedAt)}` : ((acc.wins + acc.losses) > 0 ? 'SoloQ activa' : 'Cuenta verificada'))}</div>
                </div>
              </div>
              <span class="dpm-ac-reg-pill mono">${esc(acc.server || 'EUW')}</span>
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; padding-top:8px; border-top:1px solid rgba(255,255,255,0.06);">
              <div style="display:flex; align-items:center; gap:7px;">
                ${acc.tierImage ? `<img src="${esc(acc.tierImage)}" style="width:28px; height:28px; object-fit:contain;" alt="" />` : ''}
                <span class="mono" style="font-size:0.78rem; font-weight:800; color:${getTierColor(acc.tier, acc.tierColor) || '#e2e8f0'};">${esc(acc.rankLabel || 'Unranked')}</span>
              </div>
              ${(acc.wins + acc.losses) > 0 ? `<span class="mono" style="font-size:0.66rem; color:var(--text-muted);">${acc.wins}W-${acc.losses}L (${acc.winRate}%)</span>` : `<span class="mono" style="font-size:0.65rem; color:${roleColor};">Abrir ›</span>`}
            </div>
          </div>
        `).join('')}
      </div>

      ${vods.length ? `
        <div style="margin-top:18px; padding-top:14px; border-top:1px solid rgba(255,255,255,0.08);">
          <div class="mono" style="font-size:0.72rem; font-weight:800; color:#e9d5ff; letter-spacing:0.06em;">
            📺 ÚLTIMOS DIRECTOS EN TWITCH (${vods.length})
          </div>
          <div class="creator-vod-grid">
            ${vods.map(v => `
              <a class="creator-vod-card" href="${esc(v.watchUrl || `https://www.twitch.tv/videos/${v.id}`)}" target="_blank" rel="noopener">
                <div style="font-size:0.76rem; font-weight:800; color:#f3e8ff; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">${esc(v.title || 'Stream VOD')}</div>
                <div class="mono" style="display:flex; justify-content:space-between; font-size:0.64rem; color:#c4b5fd;">
                  <span>${formatRelTimeEs(v.createdAt)}</span>
                  <span>${Math.floor((v.lengthSec || 0) / 3600)}h ${Math.floor(((v.lengthSec || 0) % 3600) / 60)}m ↗</span>
                </div>
              </a>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('creatorHubBackBtn')?.addEventListener('click', () => {
    state.creatorHubProfile = null;
    if (state.summonerBundle) renderDpmProfileTab();
    else loadSummonerData(false);
  });

  root.querySelectorAll('[data-hub-open]').forEach(row => {
    row.addEventListener('mouseenter', () => prefetchSummonerProfile(row.dataset.hubOpen, row.dataset.hubReg));
    row.addEventListener('click', () => {
      openSummonerProfile(row.dataset.hubOpen, row.dataset.hubReg, {
        icon: row.dataset.hubIcon || '',
        tierLabel: row.dataset.hubTier || '',
      });
    });
  });
}

function getActiveRankCutoffs() {
  const c = state.summonerBundle?.summoner?.tierCutoffs || state.summonerBundle?.aiRankPrediction?.tierCutoffs || null;
  const regUpper = String(state.summonerBundle?.summoner?.region || 'EUW').toUpperCase();
  const fb = { EUW: [1858, 2479], KR: [1378, 1882], NA: [1378, 1999], EUNE: [950, 1500] }[regUpper] || [1400, 1950];
  const gmLp = Number(c?.gmCutoffLp || fb[0]);
  const chLp = Math.max(gmLp + 50, Number(c?.challCutoffLp || fb[1]));
  return { gmLp, chLp, gmTotal: 2800 + gmLp, chTotal: 2800 + chLp };
}

function lpValToTierName(val, cutoffs = getActiveRankCutoffs()) {
  if (val >= cutoffs.chTotal) return 'challenger';
  if (val >= cutoffs.gmTotal) return 'grandmaster';
  if (val >= 2800) return 'master';
  const names = ['iron', 'bronze', 'silver', 'gold', 'platinum', 'emerald', 'diamond'];
  return names[Math.min(6, Math.max(0, Math.floor(val / 400)))];
}

const TIER_COLORS_CLIENT = {
  IRON: '#9ca3af', BRONZE: '#d97706', SILVER: '#cbd5e1', GOLD: '#f59e0b',
  PLATINUM: '#22d3ee', EMERALD: '#34d399', DIAMOND: '#60a5fa',
  MASTER: '#c084fc', GRANDMASTER: '#f87171', CHALLENGER: '#facc15'
};

function getTierColor(tier, fallback = '#facc15') {
  const key = String(tier || '').trim().toUpperCase().replace(/\s+(I|II|III|IV|[1-4])$/, '').trim();
  return TIER_COLORS_CLIENT[key] || fallback || '#facc15';
}

function lpValToTierColor(val, cutoffs = getActiveRankCutoffs()) {
  if (val >= cutoffs.chTotal) return '#facc15';
  if (val >= cutoffs.gmTotal) return '#f87171';
  if (val >= 2800) return '#c084fc';
  const cols = ['#9ca3af', '#d97706', '#cbd5e1', '#f59e0b', '#22d3ee', '#34d399', '#60a5fa'];
  return cols[Math.min(6, Math.max(0, Math.floor(val / 400)))];
}

function drawLpSparklineCanvas() {
  const canvas = document.getElementById('dpmLpSparkCanvas');
  const tooltip = document.getElementById('dpmLpTooltip');
  const hist = state.summonerBundle?.summoner?.lpSeries || state.summonerBundle?.summoner?.lpHistory || [];
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(250, canvas.getBoundingClientRect().width || 274);
  const h = 172;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  if (!hist.length) {
    ctx.fillStyle = '#6b7280';
    ctx.font = '11px Inter, sans-serif';
    ctx.fillText('Sin historial LP clasificatorio', 40, 86);
    return;
  }

  const cutoffs = getActiveRankCutoffs();
  const rawVals = hist.map((p) => Number(p.totalLp ?? p.eloPoint ?? 2000));
  const dataMin = Math.min(...rawVals);
  const dataMax = Math.max(...rawVals);

  // Tightly zoom Y-axis to 100-LP division boundaries so season swings & climbs fill the chart naturally
  let minY = Math.max(0, Math.floor((dataMin - 28) / 100) * 100);
  let maxY = Math.ceil((dataMax + 34) / 100) * 100;
  if (maxY - minY < 200) {
    maxY = minY + 200;
  }

  const pad = { l: 38, r: 16, t: 16, b: 14 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  // Draw division grid lines & server-accurate Rank Medal Icons (honoring exact GM & Challenger LP cutoffs)
  const tierIconDrawn = new Set();
  const drawnMedalYs = [];
  const yForVal = val => pad.t + plotH - ((val - minY) / Math.max(1, maxY - minY)) * plotH;
  const span = maxY - minY;
  const stepSize = span > 1600 ? 400 : (span > 600 ? 200 : 100);

  const drawRailMedal = (yPos, tierName, fallbackCol, allowDuplicate = false) => {
    if (!allowDuplicate && tierIconDrawn.has(tierName)) return;
    const cy = Math.min(h - pad.b - 8, Math.max(pad.t + 8, yPos));
    if (drawnMedalYs.some(yy => Math.abs(yy - cy) < 22)) return;
    tierIconDrawn.add(tierName);
    drawnMedalYs.push(cy);
    const medalImg = getTierMedalImage(tierName, () => drawLpSparklineCanvas());
    if (medalImg.complete && medalImg.naturalWidth > 0) {
      ctx.drawImage(medalImg, 4, cy - 13, 26, 26);
    } else {
      ctx.fillStyle = fallbackCol;
      ctx.font = 'bold 9px monospace';
      ctx.fillText(tierName.slice(0, 3).toUpperCase(), 4, cy + 3);
    }
  };

  for (let val = minY; val <= maxY; val += stepSize) {
    const y = yForVal(val);
    const isTierBoundary = (val <= 2800 && val % 400 === 0);
    ctx.strokeStyle = isTierBoundary ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.05)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = isTierBoundary ? 1.1 : 0.8;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Priority 1: Exact server Challenger & Grandmaster cutoffs (only if inside chart Y range)
  const drawCutoffLine = (totalVal, tierKey, labelText, strokeCol, textCol) => {
    if (totalVal < minY || totalVal > maxY) return;
    const y = yForVal(totalVal);
    ctx.strokeStyle = strokeCol;
    ctx.setLineDash([5, 3]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = textCol;
    ctx.font = 'bold 8.5px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(labelText, w - pad.r - 2, Math.max(pad.t + 8, y - 3));
    ctx.textAlign = 'left';
    drawRailMedal(y, tierKey, textCol);
  };

  drawCutoffLine(cutoffs.chTotal, 'challenger', `Chall ${cutoffs.chLp} LP`, 'rgba(250, 204, 21, 0.5)', '#facc15');
  drawCutoffLine(cutoffs.gmTotal, 'grandmaster', `GM ${cutoffs.gmLp} LP`, 'rgba(248, 113, 113, 0.45)', '#f87171');

  // Priority 2: Standard division/tier boundaries up to Master (0..2800)
  for (let tb = 2800; tb >= 0; tb -= 400) {
    if (tb >= minY && tb <= maxY) {
      drawRailMedal(yForVal(tb), lpValToTierName(tb, cutoffs), lpValToTierColor(tb, cutoffs));
    }
  }

  // Priority 3: Fallback medal for the active band if no tier boundary crossed inside [minY, maxY]
  for (let val = minY; val <= maxY; val += stepSize) {
    const tName = lpValToTierName(val, cutoffs);
    if (!tierIconDrawn.has(tName)) {
      drawRailMedal(yForVal(val), tName, lpValToTierColor(val, cutoffs));
    }
  }

  const pts = hist.map((p, i) => {
    const val = Number(p.totalLp ?? p.eloPoint ?? minY);
    const x = hist.length === 1 ? pad.l + plotW * 0.5 : pad.l + (i / (hist.length - 1)) * plotW;
    const y = yForVal(val);
    const rawPtTier = p.tier ? String(p.tier).toLowerCase() : '';
    const tierName = (rawPtTier && rawPtTier !== 'unranked') ? rawPtTier : lpValToTierName(val, cutoffs);
    const lpInDiv = val >= 2800 ? `${val - 2800} LP` : `${val % 100} LP`;
    const cleanLabel = p.divisionLabelEs
      ? (/\bLP\b/i.test(p.divisionLabelEs) ? p.divisionLabelEs : `${p.divisionLabelEs} - ${lpInDiv}`)
      : (p.label || `${tierName.toUpperCase()} ${lpInDiv}`.trim());
    return {
      x,
      y,
      val,
      tier: tierName.toUpperCase(),
      tierName,
      color: p.color || lpValToTierColor(val, cutoffs),
      label: cleanLabel,
      date: p.date,
      isWin: p.isWin,
      championName: p.championName || '',
      kda: p.kda || '',
    };
  });

  // Area fill underneath curve + multi-color tier-aware curve segments (dpm.lol style)
  if (pts.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, h - pad.b);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, h - pad.b);
    ctx.closePath();
    const fillGrad = ctx.createLinearGradient(0, pad.t, 0, h - pad.b);
    fillGrad.addColorStop(0, 'rgba(96, 165, 250, 0.25)');
    fillGrad.addColorStop(0.6, 'rgba(52, 211, 153, 0.14)');
    fillGrad.addColorStop(1, 'rgba(15, 23, 42, 0.01)');
    ctx.fillStyle = fillGrad;
    ctx.fill();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.35;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = b.color || '#38bdf8';
      ctx.stroke();
    }

    // Draw mini rank medal icons whenever crossing into a new tier across the season
    for (let i = 1; i < pts.length - 1; i++) {
      if (pts[i].tierName !== pts[i - 1].tierName) {
        const crossImg = getTierMedalImage(pts[i].tierName, () => drawLpSparklineCanvas());
        if (crossImg.complete && crossImg.naturalWidth > 0) {
          ctx.drawImage(crossImg, pts[i].x - 9, pts[i].y - 9, 18, 18);
        }
      }
    }
  }

  // Current Elo Endpoint: always match official current SoloQ rank medal!
  const last = pts[pts.length - 1];
  const liveSoloTier = String(state.summonerBundle?.summoner?.soloQueue?.tier || '').toLowerCase();
  const endTierName = (liveSoloTier && liveSoloTier !== 'unranked') ? liveSoloTier : last.tierName;
  const endColor = state.summonerBundle?.summoner?.soloQueue?.tierColor || last.color;
  const endMedal = getTierMedalImage(endTierName, () => drawLpSparklineCanvas());
  if (endMedal.complete && endMedal.naturalWidth > 0) {
    ctx.save();
    ctx.shadowColor = endColor || '#34d399';
    ctx.shadowBlur = 9;
    ctx.drawImage(endMedal, last.x - 13, last.y - 13, 26, 26);
    ctx.restore();
  } else {
    ctx.fillStyle = endColor || '#34d399';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(endTierName.slice(0, 2).toUpperCase(), last.x - 6, last.y + 3);
  }

  if (tooltip && !canvas.dataset.boundHover) {
    canvas.dataset.boundHover = '1';
    canvas._ptsRef = pts;
    canvas.addEventListener('mousemove', (ev) => {
      const rect = canvas.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const list = canvas._ptsRef || [];
      if (!list.length) return;
      let nearest = list[0];
      let bestDist = Infinity;
      for (const p of list) {
        const d = Math.abs(p.x - mx);
        if (d < bestDist) { bestDist = d; nearest = p; }
      }
      const dStr = nearest.date ? new Date(nearest.date).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }) : '';
      const medalUrl = `https://opgg-static.akamaized.net/images/medals_new/${nearest.tierName}.png`;
      const resTag = nearest.isWin === true
        ? `<span style="color:#34d399;"> · W</span>`
        : nearest.isWin === false
          ? `<span style="color:#f87171;"> · L</span>`
          : '';
      const gameExtra = nearest.championName ? `<br><span style="color:#cbd5e1;">${esc(nearest.championName)}${nearest.kda ? ' ' + esc(nearest.kda) : ''}</span>` : '';
      tooltip.style.display = 'block';
      tooltip.style.left = `${Math.min(rect.width - 155, Math.max(4, nearest.x - 50))}px`;
      tooltip.style.top = `${Math.max(4, nearest.y - 46)}px`;
      tooltip.innerHTML = `<div style="display:flex;align-items:center;gap:5px;"><img src="${medalUrl}" style="width:16px;height:16px;object-fit:contain;" alt="" /><strong>${esc(nearest.label)}</strong>${resTag}</div>${gameExtra}${dStr ? `<div style="color:#9ca3af;font-size:0.6rem;">${esc(dStr)}</div>` : ''}`;
    });
    canvas.addEventListener('mouseleave', () => {
      tooltip.style.display = 'none';
    });
  } else {
    canvas._ptsRef = pts;
  }
}

function recordAndDiffPredictionSnapshot(summoner, pred) {
  if (!summoner || !pred) return null;
  try {
    const key = `mavaAiPredHist:${String(summoner.region || 'EUW').toUpperCase()}:${String(summoner.gameName || '').toLowerCase()}#${String(summoner.tagLine || '').toLowerCase()}`;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(key) || '[]') || []; } catch { list = []; }
    if (!Array.isArray(list)) list = [];

    const curEntry = {
      at: Date.now(),
      sampleSize: Number(pred.sampleSize || pred.soloSampleCount || 0),
      latestMatchId: String(pred.latestMatchId || ''),
      totalLp: Number(pred.currentRank?.totalLp ?? 0),
      predictedDelta: Number(pred.predictedDelta || 0),
      projectedWr: Number(pred.projectedWr || 50),
      weightedAvgAiScore: Number(pred.weightedAvgAiScore ?? pred.avgAiScore ?? 50),
    };

    const last = list[list.length - 1];
    const changed = !last
      || last.latestMatchId !== curEntry.latestMatchId
      || last.sampleSize !== curEntry.sampleSize
      || last.totalLp !== curEntry.totalLp
      || Math.abs(last.weightedAvgAiScore - curEntry.weightedAvgAiScore) >= 0.4;

    if (changed) {
      list.push(curEntry);
      if (list.length > 15) list = list.slice(-15);
      localStorage.setItem(key, JSON.stringify(list));
    }

    // Find most recent previous checkpoint with a different sample/match/LP so user sees change across games
    for (let i = list.length - 2; i >= 0; i--) {
      const prev = list[i];
      if (prev.latestMatchId !== curEntry.latestMatchId || prev.sampleSize !== curEntry.sampleSize || prev.totalLp !== curEntry.totalLp) {
        return {
          prev,
          evDiff: curEntry.predictedDelta - prev.predictedDelta,
          aiDiff: Number((curEntry.weightedAvgAiScore - prev.weightedAvgAiScore).toFixed(1)),
          wrDiff: Number((curEntry.projectedWr - prev.projectedWr).toFixed(1)),
        };
      }
    }
  } catch { /* ignore localStorage errors */ }
  return null;
}

function renderAiRankPredictionCardHtml(b) {
  const p = b?.aiRankPrediction;
  if (!p) return '';
  const tm = p.trendMetrics;
  const snapDiff = recordAndDiffPredictionSnapshot(b.summoner, p);
  const fmtSigned = (v, unit = '') => `${v >= 0 ? '+' : ''}${v}${unit}`;

  const curDivEs = p.currentRank?.divisionLabelEs || p.currentRank?.label || '';
  const targetRank = p.direction === 'FLAT' ? (p.nextUpRank || p.predictedRank) : p.predictedRank;
  const targetDivEs = targetRank?.divisionLabelEs || targetRank?.label || '';
  const horizonRank = p.horizonRank || targetRank;
  const ceilingRank = p.ceilingRank || horizonRank;
  const floorRank = p.floorRank || p.currentRank;
  const lpGapLine = p.direction === 'UP'
    ? `Faltan +${p.lpToUp ?? p.predictedDelta} LP`
    : p.direction === 'DOWN'
      ? `Margen -${p.lpToDown ?? Math.abs(p.predictedDelta)} LP`
      : `A +${p.lpToUp || 50} LP de subir`;
  const probStepLabel = p.direction === 'UP'
    ? `${p.climbBeforeDropPct ?? p.confidencePct}% prob. de subir antes de bajar`
    : p.direction === 'DOWN'
      ? `${p.dropBeforeClimbPct ?? p.confidencePct}% riesgo de caer`
      : `Necesitas ${p.requiredWrToClimb || 52}%+ WR para subir`;
  const lpPerGameVal = Number(p.expectedLpPerGame || 0);
  const lpPerGameTxt = `${lpPerGameVal >= 0 ? '+' : ''}${lpPerGameVal} LP/part.`;
  const lossProb = p.lossProbPct ?? (100 - Number(p.projectedWr || 50)).toFixed(1);

  return `
    <div class="dpm-ai-predict-card">
      <div class="dpm-side-title" style="margin-bottom:8px; flex-wrap:wrap; gap:4px;">
        <span>🤖 IA RANK PREDICTOR (${p.sampleSize || p.soloSampleCount || 0}P ${p.soloSampleCount >= 3 ? 'SOLO' : 'SR'})</span>
        <div style="display:flex; gap:4px; flex-wrap:wrap;">
          ${p.canSkipDivision ? `<span class="badge mono" style="font-size:0.62rem; border-color:var(--gold); color:var(--gold);">⚡ POSIBLE SALTO</span>` : ''}
          ${p.trendStatus && p.trendStatus !== 'INSUFFICIENT' ? `
            <span class="badge mono" style="font-size:0.62rem; border-color:${p.trendColor || '#38bdf8'}; color:${p.trendColor || '#38bdf8'};">${esc(p.trendLabel)}</span>
          ` : ''}
        </div>
      </div>

      <!-- 1. APARTADO: PREDICCIÓN -->
      <div style="padding:8px 9px; border-radius:8px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.09); margin-bottom:7px;">
        <div class="mono" style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:5px;">
          <span style="font-size:0.62rem; font-weight:800; color:var(--text-dim); letter-spacing:0.05em;">1. PREDICCIÓN</span>
          <span class="badge mono" style="font-size:0.63rem; border-color:${p.verdictColor || '#38bdf8'}; color:${p.verdictColor || '#38bdf8'};">${esc(p.verdictLabel || '')} · ${p.confidencePct}% CONF.</span>
        </div>
        <div class="mono" style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:4px; font-size:0.68rem; color:var(--text-muted);">
          <span>Victoria/Derrota: <strong style="color:#fff;">${p.projectedWr}% / ${lossProb}%</strong></span>
          <span>Media LP: <strong style="color:#fff;">+${p.gainPerWin || 20}/-${p.lossPerLoss || 20}</strong> (<strong style="color:${lpPerGameVal >= 0 ? 'var(--emerald)' : 'var(--neon-red)'};">${esc(lpPerGameTxt)}</strong>)</span>
        </div>
        ${p.improvementLabel ? `
          <div class="mono" style="font-size:0.64rem; font-weight:800; margin-top:5px; color:${p.trendColor || '#38bdf8'};">
            Mejoría: ${esc(p.improvementLabel)}
          </div>
        ` : ''}
        ${p.teamLuckLabel ? `
          <div class="mono" style="font-size:0.63rem; margin-top:3px; color:${p.teamLuckStatus === 'UNLUCKY' ? '#fbbf24' : p.teamLuckStatus === 'LUCKY' ? '#34d399' : '#94a3b8'};">
            Equipos: ${esc(p.teamLuckLabel)}
          </div>
        ` : ''}
      </div>

      <!-- 2. APARTADO: PARTIDAS NECESARIAS (PRÓXIMA DIVISIÓN) -->
      <div style="padding:8px 9px; border-radius:8px; background:#060609; border:1px solid ${p.verdictColor || 'rgba(56,189,248,0.35)'}; margin-bottom:7px;">
        <div class="mono" style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:5px;">
          <span style="font-size:0.62rem; font-weight:800; color:${p.verdictColor || '#38bdf8'}; letter-spacing:0.05em;">2. PARTIDAS NECESARIAS</span>
          <span class="mono" style="font-size:0.63rem; color:#cbd5e1;">${esc(lpGapLine)}</span>
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
          <div class="dpm-predict-tier">
            ${p.currentRank?.tierImage ? `<img src="${esc(p.currentRank.tierImage)}" alt="" />` : ''}
            <div>
              <div class="mono" style="font-size:0.74rem; font-weight:900; color:${p.currentRank?.color || '#fff'};">${esc(curDivEs)}</div>
              <div class="mono" style="font-size:0.63rem; color:var(--text-muted);">${Number(p.currentRank?.lp ?? 0)} LP</div>
            </div>
          </div>
          <div style="text-align:center;">
            <div style="color:${p.direction === 'DOWN' ? 'var(--crimson)' : p.direction === 'UP' ? 'var(--emerald)' : '#fbbf24'}; font-weight:900; font-size:0.95rem;">➔</div>
            <div class="mono" style="font-size:0.86rem; font-weight:900; color:${p.verdictColor || '#fbbf24'};">${p.gamesNeeded ? `~${p.gamesNeeded} partidas` : 'Estancado'}</div>
          </div>
          <div class="dpm-predict-tier" style="text-align:right;">
            <div>
              <div class="mono" style="font-size:0.76rem; font-weight:900; color:${targetRank?.color || '#fbbf24'};">${esc(targetDivEs)}</div>
              <div class="mono" style="font-size:0.61rem; color:var(--text-muted);">Siguiente paso</div>
            </div>
            ${targetRank?.tierImage ? `<img src="${esc(targetRank.tierImage)}" alt="" />` : ''}
          </div>
        </div>
        <div class="mono" style="font-size:0.62rem; color:var(--text-muted); margin-top:4px; text-align:center;">
          ${esc(probStepLabel)}
        </div>
      </div>

      <!-- 3. APARTADO: ELO FUTURO -->
      <div style="padding:8px 9px; border-radius:8px; background:rgba(16,185,129,0.08); border:1px solid rgba(52,211,153,0.32); margin-bottom:7px;">
        <div class="mono" style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:5px;">
          <span style="font-size:0.62rem; font-weight:800; color:#34d399; letter-spacing:0.05em;">3. ELO FUTURO (EN ${p.horizonGames || 20} PARTIDAS)</span>
          ${p.multiDivClimbPct >= 15 ? `<span class="mono" style="font-size:0.6rem; font-weight:800; color:var(--gold);">${p.multiDivClimbPct}% prob. +2 div.</span>` : ''}
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
          <div class="dpm-predict-tier">
            ${horizonRank?.tierImage ? `<img src="${esc(horizonRank.tierImage)}" alt="" />` : ''}
            <div>
              <div style="font-size:0.59rem; color:var(--text-muted);">SI SIGUES ASÍ</div>
              <div class="mono" style="font-size:0.84rem; font-weight:900; color:${horizonRank?.color || '#34d399'};">${esc(horizonRank?.divisionLabelEs || '')} (${horizonRank?.lp ?? 0} LP)</div>
            </div>
          </div>
          <div class="mono" style="text-align:right; font-size:0.62rem; color:var(--text-dim);">
            <div>Techo racha: <strong style="color:${ceilingRank?.color || '#fbbf24'};">${esc(ceilingRank?.divisionLabelEs || '')} ${ceilingRank?.lp ?? 0} LP</strong></div>
            <div>Suelo derrotas: <strong style="color:#cbd5e1;">${esc(floorRank?.divisionLabelEs || '')} ${floorRank?.lp ?? 0} LP</strong></div>
          </div>
        </div>
      </div>

      ${tm ? `
        <div style="padding:6px 8px; border-radius:7px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.07); margin-bottom:7px;">
          <div class="mono" style="font-size:0.61rem; color:var(--text-dim); font-weight:800; margin-bottom:4px;">
            EVOLUCIÓN (${p.trendWindowCount}P RECIENTES VS ${p.baselineWindowCount}P PREVIAS)
          </div>
          <div class="mono" style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:4px; font-size:0.66rem;">
            <div>AI-Score: <strong style="color:#fff;">${tm.recentAvgAi}</strong> <span style="color:${tm.aiDelta >= 1 ? 'var(--emerald)' : tm.aiDelta <= -1 ? 'var(--crimson)' : 'var(--text-muted)'};">(${fmtSigned(tm.aiDelta)})</span></div>
            <div>CS/min: <strong style="color:#fff;">${tm.recentCsPerMin}</strong> <span style="color:${tm.csDelta >= 0.2 ? 'var(--emerald)' : tm.csDelta <= -0.2 ? 'var(--crimson)' : 'var(--text-muted)'};">(${fmtSigned(tm.csDelta)})</span></div>
            <div>Muertes: <strong style="color:#fff;">${tm.recentDeaths}/p</strong> <span style="color:${tm.deathsDelta <= -0.3 ? 'var(--emerald)' : tm.deathsDelta >= 0.3 ? 'var(--crimson)' : 'var(--text-muted)'};">(${fmtSigned(tm.deathsDelta)})</span></div>
            <div>WR Rec.: <strong style="color:#fff;">${tm.recentWr}%</strong> <span style="color:${tm.wrDelta >= 2 ? 'var(--emerald)' : tm.wrDelta <= -2 ? 'var(--crimson)' : 'var(--text-muted)'};">(${fmtSigned(tm.wrDelta, '%')})</span></div>
          </div>
        </div>
      ` : ''}

      ${snapDiff ? `
        <div class="mono" style="font-size:0.64rem; padding:4px 7px; border-radius:6px; background:rgba(56,189,248,0.08); border:1px solid rgba(56,189,248,0.22); color:var(--cyan); margin-bottom:7px;">
          Última actualización (${snapDiff.prev.sampleSize}P → ${p.sampleSize}P):
          <strong style="color:${snapDiff.wrDiff >= 0 ? 'var(--emerald)' : 'var(--crimson)'};">${fmtSigned(snapDiff.wrDiff, '% WR')}</strong> ·
          <strong style="color:${snapDiff.aiDiff >= 0 ? 'var(--emerald)' : 'var(--crimson)'};">${fmtSigned(snapDiff.aiDiff, ' AI')}</strong>
        </div>
      ` : ''}

      <div style="display:flex; flex-direction:column; gap:4px; font-size:0.71rem; color:var(--text-muted); margin-bottom:8px;">
        ${(p.reasons || []).map((rs) => `<div>• ${esc(rs)}</div>`).join('')}
      </div>
      <button id="dpmPredictGeminiBtn" class="btn btn-primary btn-xs" style="width:100%;">🧠 Preguntar Plan Exacto a Coach Gemini</button>
    </div>
  `;
}

function renderDpmProfileTab() {
  const root = document.getElementById('dpmProfileRoot');
  if (!root) return;
  if (state.creatorHubProfile) {
    renderCreatorHubView(root);
    return;
  }
  const b = state.summonerBundle;
  if (!b) return;
  renderSidebarProfile();

  const s = b.summoner;
  const solo = s.soloQueue;
  const flex = s.flexQueue;
  const allMatches = b.recentMatches || [];

  // Filter matches by selected queue mode & champion filter (Custom/Practice already removed on backend)
  const queueFiltered = allMatches.filter((m) => {
    if (state.dpmQueueFilter !== 'ALL' && m.queueKey !== state.dpmQueueFilter) return false;
    if (state.dpmChampFilter !== 'ALL' && (m.champion?.name || '').toLowerCase() !== state.dpmChampFilter.toLowerCase()) return false;
    return true;
  });

  // Compute summary block across filtered matches
  const fCount = queueFiltered.length;
  const fWins = queueFiltered.filter((m) => m.isWin || m.win).length;
  const fLosses = fCount - fWins;
  const fWr = fCount ? Math.round((fWins / fCount) * 100) : 0;
  const fKills = fCount ? queueFiltered.reduce((a, m) => a + (m.kills || 0), 0) / fCount : 0;
  const fDeaths = fCount ? queueFiltered.reduce((a, m) => a + (m.deaths || 0), 0) / fCount : 0;
  const fAssists = fCount ? queueFiltered.reduce((a, m) => a + (m.assists || 0), 0) / fCount : 0;
  const fKda = ((fKills + fAssists) / Math.max(1, fDeaths)).toFixed(2);
  const fAvgScore = fCount ? Math.round(queueFiltered.reduce((a, m) => a + (m.carryScore || 50), 0) / fCount) : 0;
  const fMvp = queueFiltered.filter((m) => m.rankBadge === 'MVP').length;
  const fAce = queueFiltered.filter((m) => m.rankBadge === 'ACE').length;
  const activeFateSummary = computeClientTeamFateSummary(queueFiltered);

  // Top 3 champs in filtered sample
  const champAgg = {};
  for (const m of queueFiltered) {
    const cname = m.champion?.name || 'Champ';
    if (!champAgg[cname]) champAgg[cname] = { name: cname, icon: m.champion?.icon, g: 0, w: 0, k: 0, d: 0, a: 0 };
    champAgg[cname].g += 1;
    if (m.isWin || m.win) champAgg[cname].w += 1;
    champAgg[cname].k += m.kills || 0;
    champAgg[cname].d += m.deaths || 0;
    champAgg[cname].a += m.assists || 0;
  }
  const top3RecentChamps = Object.values(champAgg).sort((a, b2) => b2.g - a.g).slice(0, 3);

  // Queue tab counts
  const countQueue = (k) => (k === 'ALL' ? allMatches.length : allMatches.filter((m) => m.queueKey === k).length);
  const modeTabs = [
    { key: 'ALL', label: 'Todas' },
    { key: 'solo', label: 'Solo/Duo' },
    { key: 'flex', label: 'Flex' },
    { key: 'normal', label: 'Normal' },
    { key: 'aram', label: 'ARAM' },
    { key: 'mayhem', label: 'ARAM Mayhem' },
    { key: 'arena', label: 'Arena' },
  ];

  // Sidebar champion pool based on dpmSidePoolMode
  let sideChamps = [];
  if (state.dpmSidePoolMode === 'all' || state.dpmSidePoolMode === 'solo') {
    sideChamps = (b.allChampionsList || []).slice(0, 8);
  } else {
    const sub = allMatches.filter((m) => m.queueKey === state.dpmSidePoolMode);
    const map = {};
    for (const m of sub) {
      const n = m.champion?.name || 'Champ';
      if (!map[n]) map[n] = { name: n, icon: m.champion?.icon, games: 0, wins: 0, losses: 0, k: 0, d: 0, a: 0, cs: 0, min: 0 };
      map[n].games += 1;
      if (m.isWin || m.win) map[n].wins += 1;
      else map[n].losses += 1;
      map[n].k += m.kills || 0;
      map[n].d += m.deaths || 0;
      map[n].a += m.assists || 0;
      map[n].cs += m.cs || 0;
      map[n].min += (m.durationSec || 1200) / 60;
    }
    sideChamps = Object.values(map).map((x) => ({
      name: x.name,
      icon: x.icon,
      games: x.games,
      wins: x.wins,
      losses: x.losses,
      winRate: Math.round((x.wins / Math.max(1, x.games)) * 100),
      kda: Number(((x.k + x.a) / Math.max(1, x.d)).toFixed(2)),
      csPerMin: Number((x.cs / Math.max(1, x.min)).toFixed(1)),
    })).sort((a, b2) => b2.games - a.games).slice(0, 8);
  }

  // Group filtered matches by Day
  const dayGroups = [];
  const groupByKey = new Map();
  for (const m of queueFiltered) {
    const dk = formatDayGroupHeaderEs(m.createdAt);
    if (!groupByKey.has(dk)) {
      const grp = { label: dk, items: [] };
      groupByKey.set(dk, grp);
      dayGroups.push(grp);
    }
    groupByKey.get(dk).items.push(m);
  }

  // Donut arc calculation for Summary
  const donutC = 2 * Math.PI * 28;
  const donutDash = donutC - (fWr / 100) * donutC;
  const lpHist = s.lpHistory || [];
  const lpDelta = lpHist.length >= 2 ? (Number(lpHist[lpHist.length - 1].eloPoint || 0) - Number(lpHist[0].eloPoint || 0)) : 0;

  const currentRiotId = `${s.gameName}#${s.tagLine}`;
  const isHomeProfile = currentRiotId.toLowerCase() === state.homeRiotId.toLowerCase();
  const soloPeak = s.soloPeak;
  const flexPeak = s.flexPeak;
  const mmrObj = s.estimatedMmr;
  const ladder = s.ladderRank;
  const d30 = Number(s.lpDelta30d || 0);
  const d7 = Number(s.lpDelta7d || 0);

  const creator = s.creatorProfile || null;

  root.innerHTML = `
    <div class="dpm-hero-bar">
      <div class="dpm-hero-id">
        <div class="dpm-hero-avatar-wrap">
          <img class="dpm-hero-avatar" src="${esc(creator?.avatarUrl || s.profileIcon)}" alt="${esc(s.gameName)}" style="${creator ? `border-color:${creator.isPro ? '#fbbf24' : '#c084fc'};` : ''}" />
          <span class="lvl-badge mono">${s.level}</span>
        </div>
        <div>
          <div class="dpm-hero-name-row">
            <span class="dpm-hero-name ${creator ? creatorTextCls(creator) : ''}">${esc(s.gameName)}</span>
            <span class="dpm-hero-tag mono">#${esc(s.tagLine)}</span>
            <span class="dpm-region-pill">${esc(s.region)}</span>
            ${creator ? `<button type="button" class="creator-pill ${creatorPillCls(creator)}" id="heroCreatorHubBtn" title="Ver todas las cuentas de ${esc(creator.name)}" style="display:inline-flex; align-items:center; gap:5px;">${creator.displayTeamLogo ? `<img class="creator-team-logo-xs" src="${esc(creator.displayTeamLogo)}" onerror="this.style.display='none'" alt="" />` : (creator.isPro ? '🏆 ' : '📺 ')}${esc(creator.name)} · ${esc(creator.roleBadge)} (${creator.accountsCount || 1} ctas)</button>` : ''}
            ${ladder?.rank ? `<span class="badge badge-gold mono">Top ${Number(ladder.rank).toLocaleString('es-MX')} (${ladder.topPercent}%)</span>` : ''}
          </div>
          <div style="font-size:0.74rem; color:var(--text-muted); margin-top:3px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span>${isHomeProfile ? 'Tu Perfil Base' : 'Perfil Explorado'} · Multi-Modo (Rankeds · Normales · ARAM · ARAM Mayhem · Arena)</span>
            ${creator?.currentTeam ? `<span class="creator-team-inline is-current">${creator.currentTeamLogo ? `<img class="creator-team-logo-xs" src="${esc(creator.currentTeamLogo)}" onerror="this.style.display='none'" alt="" />` : '🏆 '}${esc(creator.currentTeam)}</span>` : ''}
            ${creator?.formerTeams?.length ? `<span class="creator-team-inline">Ex: ${creator.formerTeams.slice(0, 3).map(t => {
              const lg = creator.teamLogos?.[t] || (creator.teamHistory || []).find(h => h.team === t)?.logo || '';
              return `${lg ? `<img class="creator-team-logo-xs" src="${esc(lg)}" onerror="this.style.display='none'" alt="" />` : ''}${esc(t)}`;
            }).join(' · ')}</span>` : ''}
            ${creator?.twitchUrl ? `<a href="${esc(creator.twitchUrl)}" target="_blank" rel="noopener" style="color:#c084fc; font-weight:800;">📺 twitch.tv/${esc(creator.twitch)} ↗</a>` : ''}
          </div>
        </div>
      </div>
      <div class="dpm-hero-actions">
        ${creator ? `<button id="dpmViewCreatorAccountsBtn" class="btn" style="border-color:${creator.isPro ? 'rgba(251,191,36,0.55); color:#fde68a;' : 'rgba(192,132,252,0.55); color:#e9d5ff;'}">👥 Cuentas de ${esc(creator.name)}</button>` : ''}
        ${!isHomeProfile ? `<button id="dpmBackHomeBtn" class="btn btn-primary">⬅ Volver a mi perfil (${esc(state.homeRiotId)})</button>` : ''}
        <button id="dpmSyncBtn" class="btn ${isHomeProfile ? 'btn-primary' : ''}">↻ Actualizar</button>
        <a href="${esc(b.opggUrl)}" target="_blank" rel="noopener" class="btn">OP.GG ↗</a>
      </div>
    </div>

    <div class="dpm-layout">
      <!-- LEFT SIDEBAR: DETAILED RANKED SOLO CARD + LP GRAPH + CHAMPIONS + ROLES -->
      <div class="dpm-left-col">
        ${solo ? `
          <div class="dpm-ranked-card">
            <div class="dpm-ranked-body">
              <div class="dpm-side-title" style="margin-bottom:8px;">
                <span>CLASIFICATORIA SOLO</span>
                <span class="mono" style="color:${solo.tierColor || 'var(--emerald)'};">${esc(solo.tierEs || solo.tier)}</span>
              </div>
              <div class="dpm-rank-top">
                ${solo.tierImage ? `<img class="dpm-rank-emblem-lg" src="${esc(solo.tierImage)}" style="filter:drop-shadow(0 0 12px ${getTierColor(solo.tier, solo.tierColor)}55);" alt="${esc(solo.tier)}" />` : ''}
                <div style="text-align:right;">
                  <div class="mono" style="font-size:1.08rem; font-weight:900; color:${getTierColor(solo.tier, solo.tierColor)};">${esc(solo.tier)} ${esc(solo.division)} - ${solo.lp} LP</div>
                  <div class="mono" style="font-size:0.78rem; font-weight:700; color:var(--text-muted);">${solo.wins}W - ${solo.losses}L (${Math.round(solo.winRate)}%)</div>
                </div>
              </div>

              ${ladder?.rank ? `
                <div class="dpm-ladder-pill">
                  <span style="color:var(--text-muted); font-weight:800; letter-spacing:0.04em;">PUESTO EN LA CLASIFICACIÓN</span>
                  <span class="mono"><strong style="color:var(--emerald);">${Number(ladder.rank).toLocaleString('es-MX')}${esc(String(ladder.ordinal || '').replace(/[0-9]/g, ''))}</strong> <span style="color:var(--text-dim);">(${ladder.topPercent}%)</span></span>
                </div>
              ` : ''}

              <div class="dpm-lp-deltas">
                <span>Últimos 30 d <span class="dpm-delta-chip mono ${d30 < 0 ? 'neg' : ''}">${d30 >= 0 ? '▲' : '▼'} ${Math.abs(d30)} LP</span></span>
                <span>Últimos 7 d <span class="dpm-delta-chip mono ${d7 < 0 ? 'neg' : ''}">${d7 >= 0 ? '▲' : '▼'} ${Math.abs(d7)} LP</span></span>
              </div>
              ${s.tierCutoffs && ['DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(String(solo.tier || '').toUpperCase()) ? `
                <div class="mono" style="display:flex; justify-content:space-between; font-size:0.65rem; color:var(--text-dim); margin:4px 2px 6px; padding:3px 7px; border-radius:6px; background:rgba(255,255,255,0.025); border:1px solid rgba(255,255,255,0.06);">
                  <span>Cortes ${esc(s.region)}</span>
                  <span><strong style="color:#f87171;">GM ${s.tierCutoffs.gmCutoffLp} LP</strong> · <strong style="color:#fde047;">Chall ${s.tierCutoffs.challCutoffLp} LP</strong></span>
                </div>
              ` : ''}

              <div class="dpm-lp-chart-wrap">
                <canvas id="dpmLpSparkCanvas" height="172" style="width:100%; display:block;"></canvas>
                <div id="dpmLpTooltip" class="dpm-lp-tooltip mono"></div>
              </div>
            </div>

            <div class="dpm-peak-mmr-grid">
              <div class="dpm-peak-cell">
                <span style="font-weight:800; color:var(--text-muted); font-size:0.68rem;">MÁXIMO</span>
                ${soloPeak ? `<img src="${esc(soloPeak.tierImage)}" alt="${esc(soloPeak.tier)}" /><strong class="mono" style="color:${soloPeak.color};">${esc(soloPeak.shortLabel)}</strong>` : '<span class="text-dim">—</span>'}
              </div>
              <div class="dpm-peak-cell">
                <span style="font-weight:800; color:var(--text-muted); font-size:0.68rem;">MMR</span>
                ${mmrObj ? `<img src="${esc(mmrObj.tierImage)}" alt="${esc(mmrObj.tier)}" /><strong class="mono" style="color:${mmrObj.color};">${esc(mmrObj.shortLabel)}</strong>` : '<span class="text-dim">—</span>'}
              </div>
            </div>

            ${flex ? `
              <div class="dpm-flex-footer" id="dpmFlexToggleRow">
                <span style="font-weight:800; color:var(--text-muted); letter-spacing:0.04em;">CLASIFICATORIA FLEX</span>
                <div class="dpm-flex-val">
                  ${flex.tierImage ? `<img src="${esc(flex.tierImage)}" alt="${esc(flex.tier)}" />` : ''}
                  <span class="mono" style="color:${flex.tierColor || 'var(--emerald)'};">${esc(flex.division)} - ${flex.lp} LP</span>
                  <span style="color:var(--text-muted);">›</span>
                </div>
              </div>
              <div class="dpm-flex-expand ${state.dpmFlexExpanded ? 'open' : ''}" id="dpmFlexExpandBox">
                <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                  <span>Récord: <strong class="mono">${flex.wins}W - ${flex.losses}L</strong> (${flex.winRate}% WR)</span>
                  ${flexPeak ? `<span>Máximo: <strong class="mono" style="color:${flexPeak.color};">${esc(flexPeak.shortLabel)}</strong></span>` : ''}
                </div>
              </div>
            ` : ''}
          </div>
        ` : `
          <div class="dpm-side-card">
            <div class="dpm-side-title"><span>Clasificatoria Solo/Duo</span></div>
            <div class="text-muted" style="font-size:0.78rem;">Unranked en esta temporada.</div>
          </div>
        `}

        ${renderAiRankPredictionCardHtml(b)}

        <div class="dpm-side-card">
          <div class="dpm-side-title"><span>Rendimiento por Campeón</span></div>
          <div class="dpm-queue-tabs-mini" id="dpmSidePoolTabs">
            <button class="dpm-mini-qbtn ${state.dpmSidePoolMode === 'all' ? 'active' : ''}" data-sp="all">Todas</button>
            <button class="dpm-mini-qbtn ${state.dpmSidePoolMode === 'solo' ? 'active' : ''}" data-sp="solo">Solo</button>
            <button class="dpm-mini-qbtn ${state.dpmSidePoolMode === 'flex' ? 'active' : ''}" data-sp="flex">Flex</button>
            <button class="dpm-mini-qbtn ${state.dpmSidePoolMode === 'aram' ? 'active' : ''}" data-sp="aram">ARAM</button>
            <button class="dpm-mini-qbtn ${state.dpmSidePoolMode === 'mayhem' ? 'active' : ''}" data-sp="mayhem">Mayhem</button>
          </div>
          ${sideChamps.length ? sideChamps.map((c) => `
            <div class="dpm-champ-perf-row" style="cursor:pointer;" data-filter-champ="${esc(c.name)}">
              <div class="dpm-champ-perf-left">
                <img src="${esc(c.icon || '')}" alt="${esc(c.name)}" />
                <div style="min-width:0;">
                  <div style="font-weight:800; font-size:0.78rem; color:#fff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(c.name)}</div>
                  <div class="mono" style="font-size:0.67rem; color:var(--text-muted);">${c.kda} KDA · ${c.csPerMin} CS/m</div>
                </div>
              </div>
              <div style="text-align:right; flex-shrink:0;">
                <div class="mono" style="font-size:0.76rem; font-weight:800; color:${c.winRate >= 53 ? 'var(--emerald)' : c.winRate < 48 ? 'var(--crimson)' : '#e5e7eb'};">${c.winRate}% WR</div>
                <div class="mono" style="font-size:0.66rem; color:var(--text-muted);">${c.wins}W - ${c.losses}L</div>
              </div>
            </div>
          `).join('') : `<div class="text-muted" style="font-size:0.75rem;">Sin partidas en esta cola.</div>`}
        </div>

        <div class="dpm-side-card">
          <div class="dpm-side-title"><span>Rendimiento por Rol</span></div>
          ${(b.rolePerformance || []).length ? b.rolePerformance.map((r) => `
            <div class="dpm-role-perf-row">
              <div>
                <div style="font-weight:800; font-size:0.79rem;">${esc(r.role)}</div>
                <div class="mono" style="font-size:0.67rem; color:var(--text-muted);">${r.games} partidas</div>
              </div>
              <div style="text-align:right;">
                <div class="mono" style="font-size:0.78rem; font-weight:800; color:${r.winRate >= 52 ? 'var(--emerald)' : r.winRate < 48 ? 'var(--crimson)' : '#e5e7eb'};">${r.winRate}% WR</div>
                <div class="mono" style="font-size:0.67rem; color:var(--text-muted);">${r.wins}W - ${r.losses}L</div>
              </div>
            </div>
          `).join('') : `<div class="text-muted" style="font-size:0.74rem;">Datos de rol calculados sobre Grieta del Invocador.</div>`}
        </div>
      </div>

      <!-- RIGHT FEED: SUMMARY + MODE FILTERS + DAILY GROUPED MATCHES -->
      <div class="dpm-right-col">
        <div class="dpm-summary-card">
          <div style="display:flex; align-items:center; gap:12px;">
            <div class="dpm-wr-donut">
              <svg width="74" height="74" viewBox="0 0 74 74" style="transform: rotate(-90deg);">
                <circle cx="37" cy="37" r="28" fill="none" stroke="rgba(255,30,66,0.35)" stroke-width="7" />
                <circle cx="37" cy="37" r="28" fill="none" stroke="#38bdf8" stroke-width="7" stroke-linecap="round"
                  stroke-dasharray="${donutC.toFixed(1)}" stroke-dashoffset="${donutDash.toFixed(1)}" />
              </svg>
              <div class="dpm-wr-donut-center">
                <div class="mono" style="font-size:0.95rem; font-weight:900; color:#fff;">${fWr}%</div>
                <div style="font-size:0.54rem; color:var(--text-muted); font-weight:700;">WINRATE</div>
              </div>
            </div>
            <div>
              <div style="font-size:0.68rem; font-weight:800; color:var(--text-muted); letter-spacing:0.06em;">ÚLTIMAS ${fCount} PARTIDAS</div>
              <div class="mono" style="font-size:0.86rem; font-weight:800; margin-top:2px;">${fWins}W - ${fLosses}L</div>
            </div>
          </div>

          <div class="dpm-summary-champs">
            ${top3RecentChamps.map((c) => `
              <div class="dpm-mini-champ-stat">
                <img src="${esc(c.icon || '')}" alt="${esc(c.name)}" />
                <span class="mono" style="font-weight:800; color:${Math.round((c.w / c.g) * 100) >= 50 ? 'var(--emerald)' : 'var(--crimson)'};">${Math.round((c.w / c.g) * 100)}%</span>
                <span class="mono text-muted">${c.w}W-${c.g - c.w}L</span>
                <span class="mono text-dim">${((c.k + c.a) / Math.max(1, c.d)).toFixed(1)} KDA</span>
              </div>
            `).join('')}
          </div>

          <div style="text-align:center;">
            <div style="font-size:0.68rem; font-weight:800; color:var(--text-muted);">KDA MEDIO</div>
            <div class="mono" style="font-size:1.25rem; font-weight:900; color:#fff;">${fKda}</div>
            <div class="mono" style="font-size:0.71rem; color:var(--text-muted);">${fKills.toFixed(1)} / <span style="color:var(--crimson);">${fDeaths.toFixed(1)}</span> / ${fAssists.toFixed(1)}</div>
          </div>

          <div style="text-align:center;">
            <div style="font-size:0.68rem; font-weight:800; color:var(--text-muted);">AI-SCORE MEDIO (0-100+)</div>
            <div class="mono" style="font-size:1.25rem; font-weight:900; color:${scoreToneColor(null, false, fAvgScore)};">${fAvgScore}<span style="font-size:0.75rem;color:var(--text-dim);"> avg</span></div>
            <div style="display:flex; gap:4px; justify-content:center; margin-top:2px;">
              <span class="badge badge-gold mono">👑 MVP ×${fMvp}</span>
              <span class="badge mono" style="border-color:#c084fc;color:#e9d5ff;">ACE ×${fAce}</span>
            </div>
          </div>
        </div>

        ${activeFateSummary?.games ? `
          <div class="dpm-fate-summary-card">
            <div style="display:flex; align-items:center; gap:10px;">
              ${getWeatherFateSvg(activeFateSummary.overallFate.key, 30)}
              <div>
                <div style="font-size:0.7rem; font-weight:800; color:var(--text-muted); letter-spacing:0.05em;">
                  SUERTE DE EQUIPOS (FATE · ${activeFateSummary.games} PARTIDAS)
                </div>
                <div style="font-size:0.86rem; font-weight:900; color:${activeFateSummary.overallFate.color};">
                  ${esc(activeFateSummary.overallFate.weatherLabel)} — ${esc(activeFateSummary.overallFate.teamLabel)}
                </div>
                <div style="font-size:0.72rem; color:var(--text-muted);">${esc(activeFateSummary.summaryText)}</div>
              </div>
            </div>
            <div class="dpm-fate-weather-strip">
              <div class="dpm-fate-stat-chip mono" title="Sol brillante: Equipo muy bueno (${activeFateSummary.counts.sun})">${getWeatherFateSvg('sun', 14)} ${activeFateSummary.counts.sun}</div>
              <div class="dpm-fate-stat-chip mono" title="Nublado con sol: Equipo bueno (${activeFateSummary.counts.partly_sunny})">${getWeatherFateSvg('partly_sunny', 14)} ${activeFateSummary.counts.partly_sunny}</div>
              <div class="dpm-fate-stat-chip mono" title="Nublado: Equipo equilibrado (${activeFateSummary.counts.cloudy})">${getWeatherFateSvg('cloudy', 14)} ${activeFateSummary.counts.cloudy}</div>
              <div class="dpm-fate-stat-chip mono" title="Lluvia: Equipo malo (${activeFateSummary.counts.rain})">${getWeatherFateSvg('rain', 14)} ${activeFateSummary.counts.rain}</div>
              <div class="dpm-fate-stat-chip mono" title="Tormenta: Equipo muy malo (${activeFateSummary.counts.storm})">${getWeatherFateSvg('storm', 14)} ${activeFateSummary.counts.storm}</div>
              <span class="badge mono" title="Tu AI-Score medio vs tus aliados${activeFateSummary.enemyAvgScore != null ? ' y rivales' : ''}">
                Tú <strong style="color:${scoreToneColor(null, false, activeFateSummary.myAvgScore)};">${activeFateSummary.myAvgScore}</strong> · Team <strong>${activeFateSummary.teammateAvgScore}</strong>${activeFateSummary.enemyAvgScore != null ? ` vs Rival <strong>${activeFateSummary.enemyAvgScore}</strong>` : ''}
              </span>
            </div>
          </div>
        ` : ''}

        <div class="dpm-toolbar">
          <div class="dpm-mode-pills" id="dpmModePills">
            ${modeTabs.map((t) => {
              const cnt = countQueue(t.key);
              if (t.key !== 'ALL' && cnt === 0 && !['solo', 'flex', 'normal', 'aram', 'mayhem'].includes(t.key)) return '';
              return `<button class="dpm-mode-pill ${state.dpmQueueFilter === t.key ? 'active' : ''}" data-q="${t.key}">${esc(t.label)} <span class="mono" style="opacity:0.75;">(${cnt})</span></button>`;
            }).join('')}
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:0.68rem; color:var(--text-muted);">
            <span><span class="dpm-legend-dot" style="background:#f59e0b;"></span> 75-100+</span>
            <span><span class="dpm-legend-dot" style="background:#34d399;"></span> 50-74</span>
            <span><span class="dpm-legend-dot" style="background:#f87171;"></span> 25-49</span>
            <span><span class="dpm-legend-dot" style="background:#94a3b8;"></span> &lt;25</span>
            ${state.dpmChampFilter !== 'ALL' ? `
              <button id="dpmClearChampBtn" class="btn btn-xs" style="border-color:var(--neon-red); color:#fff;">Filtro: ${esc(state.dpmChampFilter)} ✕</button>
            ` : ''}
          </div>
        </div>

        ${dayGroups.length ? dayGroups.map((grp) => {
          const gWins = grp.items.filter((m) => m.isWin || m.win).length;
          const gLoss = grp.items.length - gWins;
          const gAvg = (grp.items.reduce((a, m) => a + (m.carryScore || 50), 0) / grp.items.length).toFixed(1);
          return `
            <div class="dpm-day-group">
              <div class="dpm-day-header">
                <span class="dpm-day-date">${esc(grp.label)}</span>
                <div class="dpm-day-badges">
                  <span class="badge mono" style="border-color:var(--border-bright);">AI-Score: <strong>${gAvg}</strong></span>
                  <span class="badge badge-emerald mono">${gWins} victorias</span>
                  <span class="badge badge-crimson mono">${gLoss} derrotas</span>
                </div>
              </div>

              ${grp.items.map((m) => {
                const isExpanded = Boolean(state.dpmExpandedMatchIds[m.id]);
                const isMvpCard = m.rankBadge === 'MVP';
                const itemsPadded = [...(m.items || []).slice(0, 6)];
                while (itemsPadded.length < 6) itemsPadded.push(null);
                if (m.trinket) itemsPadded.push(m.trinket);
                else itemsPadded.push((m.items || [])[6] || null);

                const kpPct = m.killParticipation > 0 ? `${Math.round(m.killParticipation * 100)}% KP` : '— KP';
                const tq = getCalibratedMatchFateClient(m);
                const tqTip = tq.enemyAvgScore != null
                  ? `${tq.weatherLabel} · ${tq.teamLabel} (Aliados ${tq.teammateAvgScore} vs Rivales ${tq.enemyAvgScore})`
                  : `${tq.weatherLabel} · ${tq.teamLabel} (Aliados ${tq.teammateAvgScore})`;
                return `
                  <div class="dpm-match-card ${m.isWin || m.win ? 'win' : 'lose'} ${isMvpCard ? 'is-mvp' : ''} ${isExpanded ? 'expanded' : ''}" data-match-id="${esc(m.id)}">
                    <div class="dpm-match-row" data-toggle-match="${esc(m.id)}">
                      <div class="dpm-meta-col">
                        <span class="dpm-queue-tag">${esc(m.queueLabel || m.gameType)}</span>
                        <span class="mono text-muted">${esc(m.durationFormatted)} · <span style="opacity:0.75;">${formatRelTimeEs(m.createdAt)}</span></span>
                        <span style="font-weight:800; color:${m.isWin || m.win ? 'var(--cyan)' : 'var(--neon-red)'};">${m.isWin || m.win ? 'VICTORIA' : 'DERROTA'}</span>
                      </div>

                      <div class="dpm-champ-col">
                        <img class="dpm-champ-img" src="${esc(m.champion?.icon || '')}" onerror="this.onerror=null;this.src='${esc(m.champion?.fallbackIcon || '')}';" alt="${esc(m.champion?.name || '')}" />
                        <span class="dpm-champ-lvl mono">${m.champion?.level || 18}</span>
                      </div>

                      <div class="dpm-kda-col">
                        <div class="dpm-kda-numbers mono">${m.kills} / <span style="color:var(--neon-red);">${m.deaths}</span> / ${m.assists}</div>
                        ${m.largestMultiKillLabel ? `<span class="dpm-multikill-pill">${esc(m.largestMultiKillLabel)}</span>` : ''}
                        <span class="dpm-fate-pill ${esc(tq.tone || 'mid')}" title="${esc(tqTip)}">
                          ${getWeatherFateSvg(tq.key || 'cloudy', 13)}
                          <span>${esc(tq.fateTag || tq.label)}</span>
                        </span>
                      </div>

                      <div class="dpm-substats-col mono">
                        <strong style="color:${Number(m.kda) >= 4 ? '#f59e0b' : Number(m.kda) >= 2.5 ? '#34d399' : '#e5e7eb'};">${m.kda} KDA</strong>
                        <span class="text-muted">${m.csPerMin} CS/m</span>
                        <span class="text-muted">${kpPct}</span>
                      </div>

                      <div class="dpm-loadout-col">
                        <div class="dpm-spells-runes">
                          ${(m.spells || []).slice(0, 2).map((sp) => `<img src="${esc(sp?.icon || '')}" title="${esc(sp?.name || '')}" />`).join('')}
                          ${m.keystone?.icon ? `<img src="${esc(m.keystone.icon)}" title="${esc(m.keystone.name || 'Runa')}" />` : '<span></span>'}
                          ${m.subStyle?.icon ? `<img src="${esc(m.subStyle.icon)}" title="${esc(m.subStyle.name || '')}" />` : '<span></span>'}
                        </div>
                        <div class="dpm-items-grid">
                          ${itemsPadded.map((it, idx) => it
                            ? `<div class="dpm-item-slot" style="${idx === 6 ? 'border-color:rgba(245,158,11,0.45);' : ''}"><img src="${esc(it.icon)}" title="${esc(it.name)}" onerror="this.style.opacity='0.2'" /></div>`
                            : `<div class="dpm-item-slot"></div>`
                          ).join('')}
                        </div>
                      </div>

                      <div class="dpm-vs-col">
                        ${m.directOpponent
                          ? (m.directOpponent.riotId
                            ? `<div class="dpm-vs-clickable" data-open-profile="${esc(m.directOpponent.riotId)}" title="Ver perfil de ${esc(m.directOpponent.riotId)}"><span style="font-weight:800;color:var(--text-dim);">vs</span><img src="${esc(m.directOpponent.icon)}" /></div>`
                            : `<span style="font-weight:800;color:var(--text-dim);">vs</span><img src="${esc(m.directOpponent.icon)}" title="Vs ${esc(m.directOpponent.name)}" />`)
                          : `<span class="badge mono" style="font-size:0.62rem;">${esc(m.role || m.position || 'FLEX')}</span>`
                        }
                      </div>

                      <div class="dpm-score-col" style="display:flex; align-items:center; gap:6px;">
                        ${m.vod ? `<button type="button" class="dpm-vod-cam-btn" data-open-vod="${esc(m.id)}" title="Ver partida en Twitch (${esc(m.vod.ownerName)} · ${esc(m.vod.offsetLabel)})">📹</button>` : ''}
                        ${renderScoreRingSvg(m.carryScore, m.rankBadge, m.ringTone, 50, m.scoreBreakdown)}
                      </div>

                      <div class="dpm-expand-chevron">▼</div>
                    </div>

                    ${isExpanded ? `<div class="dpm-drawer" id="dpmDrawer_${esc(m.id)}">Cargando jugadores...</div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `;
        }).join('') : `<div class="panel-card text-muted">No hay partidas registradas para este filtro.</div>`}

        ${b.nextMatchesCursor && b.summonerInternalId ? `
          <div style="display:flex; justify-content:center; padding:8px 0;">
            <button id="dpmLoadMoreBtn" class="btn btn-primary">➕ Cargar 20 partidas más (total actual: ${allMatches.length})</button>
          </div>
        ` : ''}
      </div>
    </div>
  `;

  drawLpSparklineCanvas();

  // Bind events inside DPM Profile
  document.getElementById('heroCreatorHubBtn')?.addEventListener('click', () => creator && openCreatorHub(creator.slug, creator));
  document.getElementById('dpmViewCreatorAccountsBtn')?.addEventListener('click', () => creator && openCreatorHub(creator.slug, creator));
  root.querySelectorAll('[data-open-creator]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openCreatorHub(el.dataset.openCreator);
    });
  });
  root.querySelectorAll('[data-open-vod]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const id = btn.dataset.openVod;
      state.dpmExpandedMatchIds[id] = true;
      state.dpmDrawerTabs[id] = 'vod';
      renderDpmProfileTab();
      const matchObj = allMatches.find((x) => String(x.id) === String(id));
      if (matchObj) populateDpmMatchDrawer(matchObj);
    });
  });
  document.getElementById('dpmBackHomeBtn')?.addEventListener('click', () => openSummonerProfile(state.homeRiotId, state.homeRegion));
  document.getElementById('dpmSyncBtn')?.addEventListener('click', () => loadSummonerData(true));
  document.getElementById('dpmPredictGeminiBtn')?.addEventListener('click', () => {
    const p = b.aiRankPrediction;
    switchTab('coach');
    document.getElementById('coachProtocolSelect').value = 'kpi';
    toggleMatchupFields();
    sendCoachQuery({
      protocol: 'kpi',
      champion: 'yasuo',
      message: `Mi predicción IA actual indica: ${p?.verdictLabel || 'ESTANCADO'} de ${p?.currentRank?.divisionLabelEs || p?.currentRank?.label} (${p?.currentRank?.lp ?? 0} LP) hacia ${p?.predictedRank?.divisionLabelEs || p?.predictedRank?.label} en ~${p?.gamesNeeded || 15} partidas (${p?.confidencePct}% confianza · prob. derrota ${p?.lossProbPct}% · ${p?.improvementLabel || p?.trendLabel || 'Estable'}). Si sigo así a ${p?.horizonGames || 20}P proyecto estar en ${p?.horizonRank?.divisionLabelEs || ''} ${p?.horizonRank?.lp ?? 0} LP (techo racha: ${p?.ceilingRank?.divisionLabelEs || ''}${p?.canSkipDivision ? ' con potencial salto' : ''}). Suerte equipos: ${p?.teamLuckLabel || 'Normal'}. AI-Score ponderado: ${p?.weightedAvgAiScore ?? p?.avgAiScore}, WR est.: ${p?.projectedWr}% (+${p?.gainPerWin}/-${p?.lossPerLoss} LP). Analiza mi mejoría real y dame el plan exacto para llegar al siguiente elo.`,
    });
  });
  document.getElementById('dpmLoadMoreBtn')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Cargando +20 partidas...';
    try {
      const reg = String(s.region || 'euw').toLowerCase();
      const url = `/api/summoner-more-matches?region=${encodeURIComponent(reg)}&summonerId=${encodeURIComponent(b.summonerInternalId)}&riotId=${encodeURIComponent(`${s.gameName}#${s.tagLine}`)}&puuid=${encodeURIComponent(s.puuid || '')}&endedAt=${encodeURIComponent(b.nextMatchesCursor)}`;
      const res = await fetch(url).then((r) => r.json());
      if (Array.isArray(res?.matches) && res.matches.length) {
        const list = Array.isArray(b.recentMatches) ? b.recentMatches : [];
        const normEnd = (m) => {
          const ts = Date.parse(m?.createdAt || '') || 0;
          const durMs = Number(m?.durationSec || m?.durationSeconds || 0) * 1000;
          return m?.source === 'LCU' ? ts + durMs : ts;
        };
        for (const nm of res.matches) {
          const dupIdx = list.findIndex((x) => {
            if (String(x.id) === String(nm.id)) return true;
            const sameChamp = (Number(x.champion?.id) > 0 && Number(x.champion?.id) === Number(nm.champion?.id))
              || (x.champion?.name && x.champion.name.toLowerCase() === (nm.champion?.name || '').toLowerCase());
            const durDiff = Math.abs(Number(x.durationSec || x.durationSeconds || 0) - Number(nm.durationSec || nm.durationSeconds || 0));
            return sameChamp && x.kills === nm.kills && x.deaths === nm.deaths && x.assists === nm.assists
              && durDiff <= 25 && Math.abs(normEnd(x) - normEnd(nm)) <= 300_000;
          });
          if (dupIdx === -1) {
            list.push(nm);
          } else if (list[dupIdx].source === 'LCU' && nm.source !== 'LCU') {
            list[dupIdx] = nm;
          }
        }
        b.recentMatches = list;
        b.nextMatchesCursor = res.nextCursor || null;
        if (res.aiRankPrediction) b.aiRankPrediction = res.aiRankPrediction;
        if (res.teamFateSummary) b.teamFateSummary = res.teamFateSummary;
        renderDpmProfileTab();
      } else {
        b.nextMatchesCursor = null;
        renderDpmProfileTab();
      }
    } catch {
      btn.disabled = false;
      btn.textContent = 'Reintentar cargar más';
    }
  });
  document.getElementById('dpmFlexToggleRow')?.addEventListener('click', () => {
    state.dpmFlexExpanded = !state.dpmFlexExpanded;
    document.getElementById('dpmFlexExpandBox')?.classList.toggle('open', state.dpmFlexExpanded);
  });
  document.getElementById('dpmClearChampBtn')?.addEventListener('click', () => {
    state.dpmChampFilter = 'ALL';
    renderDpmProfileTab();
  });
  document.querySelectorAll('#dpmModePills .dpm-mode-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.dpmQueueFilter = btn.dataset.q;
      renderDpmProfileTab();
    });
  });
  document.querySelectorAll('#dpmSidePoolTabs .dpm-mini-qbtn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.dpmSidePoolMode = btn.dataset.sp;
      renderDpmProfileTab();
    });
  });
  root.querySelectorAll('[data-filter-champ]').forEach((row) => {
    row.addEventListener('click', () => {
      const cName = row.dataset.filterChamp;
      state.dpmChampFilter = state.dpmChampFilter === cName ? 'ALL' : cName;
      renderDpmProfileTab();
    });
  });
  root.querySelectorAll('[data-open-profile]').forEach((el) => {
    el.addEventListener('mouseenter', () => prefetchSummonerProfile(el.dataset.openProfile, s.region));
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openSummonerProfile(el.dataset.openProfile, s.region);
    });
  });
  root.querySelectorAll('[data-toggle-match]').forEach((row) => {
    row.addEventListener('click', () => {
      const id = row.dataset.toggleMatch;
      state.dpmExpandedMatchIds[id] = !state.dpmExpandedMatchIds[id];
      renderDpmProfileTab();
      if (state.dpmExpandedMatchIds[id]) {
        const matchObj = allMatches.find((x) => String(x.id) === String(id));
        if (matchObj) populateDpmMatchDrawer(matchObj);
      }
    });
  });

  // Repopulate any already expanded drawers
  for (const id of Object.keys(state.dpmExpandedMatchIds)) {
    if (state.dpmExpandedMatchIds[id]) {
      const matchObj = allMatches.find((x) => String(x.id) === String(id));
      if (matchObj) populateDpmMatchDrawer(matchObj);
    }
  }
}

function getObjSvgIcon(kind, color) {
  if (kind === 'baron') return `<svg width="13" height="13" viewBox="0 0 16 16" fill="${color}"><path d="M8 1l3 4 4-1-2 5 2 5-4-1-3 2-3-2-4 1 2-5-2-5 4 1z"/></svg>`;
  if (kind === 'dragon') return `<svg width="13" height="13" viewBox="0 0 16 16" fill="${color}"><path d="M13 3L9 5 8 2 5 6 2 5l2 5-1 4 5-2 5 2-1-4 2-5z"/></svg>`;
  if (kind === 'herald') return `<svg width="13" height="13" viewBox="0 0 16 16" fill="${color}"><circle cx="8" cy="8" r="5"/><circle cx="8" cy="8" r="2" fill="#08080c"/></svg>`;
  if (kind === 'grub') return `<svg width="13" height="13" viewBox="0 0 16 16" fill="${color}"><ellipse cx="8" cy="8" rx="6" ry="4"/></svg>`;
  return `<svg width="13" height="13" viewBox="0 0 16 16" fill="${color}"><path d="M4 2h8v3l-1 1v6l2 2H3l2-2V6L4 5V2z"/></svg>`;
}

async function populateDpmMatchDrawer(match) {
  const drawer = document.getElementById(`dpmDrawer_${match.id}`);
  if (!drawer) return;

  const riotId = getActiveRiotId();
  const currentRegion = document.getElementById('regionSelect')?.value || 'euw';
  let detailObj = state.dpmMatchDetailCache[match.id];
  let participants = match.participants || detailObj?.participants;
  if (!detailObj || !detailObj.teams || !participants) {
    if (match.source !== 'LCU') {
      try {
        const url = `/api/match-detail?gameId=${encodeURIComponent(match.id)}&createdAt=${encodeURIComponent(match.createdAt)}&region=${encodeURIComponent(currentRegion)}&riotId=${encodeURIComponent(riotId)}`;
        const det = await fetch(url).then((r) => r.json());
        if (det?.participants?.length) {
          state.dpmMatchDetailCache[match.id] = det;
          detailObj = det;
          participants = det.participants;
        }
      } catch { /* fallback below */ }
    }
  }

  if (!participants || !participants.length) {
    drawer.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <span class="text-muted" style="font-size:0.75rem;">Daño total: <strong class="mono">${Number(match.damage || 0).toLocaleString('es-MX')}</strong> · Oro: <strong class="mono">${Number(match.gold || 0).toLocaleString('es-MX')}</strong> · Control Wards: <strong class="mono">${match.controlWards || 0}</strong></span>
        <button class="btn btn-primary btn-xs drawer-gemini-btn">🧠 Diagnosticar esta partida con Gemini</button>
      </div>
    `;
    drawer.querySelector('.drawer-gemini-btn')?.addEventListener('click', () => sendMatchToCoach(match));
    return;
  }

  const maxDamage = Math.max(1, ...participants.map((p) => Number(p.damage || 0)));
  const bluePlayers = participants.filter((p) => p.teamKey === 'BLUE');
  const redPlayers = participants.filter((p) => p.teamKey !== 'BLUE');
  const teamsMeta = detailObj?.teams || match.teams || [];
  const blueMeta = teamsMeta.find((t) => t.key === 'BLUE') || {
    key: 'BLUE', sideLabel: 'Lado azul', isWin: Boolean(bluePlayers[0]?.win), objectives: {},
  };
  const redMeta = teamsMeta.find((t) => t.key !== 'BLUE') || {
    key: 'RED', sideLabel: 'Lado rojo', isWin: Boolean(redPlayers[0]?.win), objectives: {},
  };

  const myTeamKey = participants.find((p) => p.isTarget)?.teamKey || 'BLUE';
  const enemies = participants.filter((p) => p.teamKey !== myTeamKey);

  const renderTeamBlock = (teamMeta, players, showActions) => {
    const isWin = teamMeta.isWin;
    const obj = teamMeta.objectives || {};
    const accent = isWin ? '#38bdf8' : '#ff385c';
    return `
      <div class="dpm-team-block">
        <div class="dpm-team-head ${isWin ? 'win' : 'lose'}">
          <div class="dpm-team-title-row">
            <div>
              <strong style="font-size:0.86rem; color:${accent};">${isWin ? 'Victoria' : 'Derrota'}</strong>
              <span class="text-muted" style="font-size:0.75rem; margin-left:4px;">(${esc(teamMeta.sideLabel)})</span>
            </div>
            <div class="dpm-obj-row mono">
              <span class="dpm-obj-chip" title="Barón Nashor">${obj.barons || 0} ${getObjSvgIcon('baron', accent)}</span>
              <span class="dpm-obj-chip" title="Dragones">${obj.dragons || 0} ${getObjSvgIcon('dragon', accent)}</span>
              <span class="dpm-obj-chip" title="Heraldo">${obj.heralds || 0} ${getObjSvgIcon('herald', accent)}</span>
              <span class="dpm-obj-chip" title="Vacuolarvas">${obj.grubs || 0} ${getObjSvgIcon('grub', accent)}</span>
              <span class="dpm-obj-chip" title="Torres">${obj.towers || 0} ${getObjSvgIcon('tower', accent)}</span>
            </div>
          </div>
          ${showActions ? `
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button class="btn btn-xs drawer-copy-btn">🔗 Copiar link/resumen</button>
              <button class="btn btn-xs drawer-gemini-btn">🧠 Auditar IA</button>
            </div>
          ` : ''}
        </div>
        <div class="dpm-sb-rows">
          ${players.map((p) => {
            const pScore = p.carryScore ?? Math.round((p.opScore || 5) * 10);
            const isMvpP = p.rankBadge === 'MVP';
            const scoreCol = scoreToneColor(p.ringTone, isMvpP, pScore);
            const placeCls = p.rankBadge === 'MVP' ? 'mvp' : p.rankBadge === 'ACE' ? 'ace' : 'ord';
            const paddedItems = [...(p.items || []).slice(0, 6)];
            while (paddedItems.length < 6) paddedItems.push(null);
            // 4x2 grid: top row [item0, item1, item2, trinket], bottom row [item3, item4, item5, null]
            const grid8 = [paddedItems[0], paddedItems[1], paddedItems[2], p.trinket || null, paddedItems[3], paddedItems[4], paddedItems[5], null];
            const isSup = p.position === 'SUP';
            const kpPct = `${Math.round((p.killParticipation || 0) * 100)}%`;
            const dmgPct = Math.max(4, Math.min(100, Math.round((Number(p.damage || 0) / maxDamage) * 100)));
            const dmgK = `${(Number(p.damage || 0) / 1000).toFixed(1)}K`;
            const canOpen = Boolean(p.riotId && String(p.riotId).includes('#'));

            return `
              <div class="dpm-sb-row ${p.isTarget ? 'is-me' : ''}">
                <div><span class="dpm-place-pill ${placeCls} mono">${esc(p.rankBadge || '—')}</span></div>

                <div class="dpm-sb-champ">
                  <img src="${esc(p.champion?.icon || '')}" onerror="this.onerror=null;this.src='${esc(p.champion?.fallbackIcon || '')}';" alt="${esc(p.champion?.name || '')}" />
                  <span class="dpm-sb-lvl mono">${p.champion?.level || 18}</span>
                </div>

                <div class="dpm-sb-player">
                  <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                    ${canOpen
                      ? `<button class="dpm-profile-link ${p.creator ? creatorTextCls(p.creator) : ''}" data-open-profile="${esc(p.riotId)}" data-hint-tier="${esc(p.tierLabel || '')}" data-hint-icon="${esc(p.champion?.icon || '')}" title="Abrir perfil completo de ${esc(p.riotId)}">${esc(p.gameName || p.riotId)}</button>`
                      : `<div class="${p.creator ? creatorTextCls(p.creator) : ''}" style="font-weight:800; color:#f3f4f6;">${esc(p.gameName || p.riotId)}</div>`
                    }
                    ${p.creator ? `<span class="creator-pill ${creatorPillCls(p.creator)}" data-drawer-creator="${esc(p.creator.slug)}" title="Ver todas las cuentas de ${esc(p.creator.name)}">${p.creator.isPro ? '🏆' : '📺'} ${esc(p.creator.name)}</span>` : ''}
                  </div>
                  <div class="dpm-sb-tier" data-sb-tier-slot="${esc(p.riotId || '')}" style="color:${p.tierColor || '#9ca3af'};">
                    ${p.tierImage ? `<img src="${esc(p.tierImage)}" alt="" />` : ''}
                    <span>${esc(p.tierLabel || p.tier || 'UNRANKED')}</span>
                  </div>
                </div>

                <div class="dpm-sb-spells">
                  ${(p.spells || []).slice(0, 2).map((sp) => `<img src="${esc(sp?.icon || '')}" title="${esc(sp?.name || '')}" />`).join('')}
                  ${p.keystone?.icon ? `<img src="${esc(p.keystone.icon)}" title="${esc(p.keystone.name || 'Runa')}" />` : '<span></span>'}
                  ${p.subStyle?.icon ? `<img src="${esc(p.subStyle.icon)}" title="${esc(p.subStyle.name || '')}" />` : '<span></span>'}
                </div>

                <div class="dpm-sb-items">
                  ${grid8.map((it, idx) => it
                    ? `<div class="dpm-sb-item ${idx === 3 ? 'trinket' : ''}"><img src="${esc(it.icon)}" title="${esc(it.name)}" onerror="this.style.opacity='0.2'" /></div>`
                    : `<div class="dpm-sb-item"></div>`
                  ).join('')}
                </div>

                <div class="dpm-sb-kda mono">
                  ${p.kills} / <span style="color:var(--neon-red);">${p.deaths}</span> / ${p.assists}
                </div>

                <div class="dpm-sb-kpcs">
                  <div>
                    <div class="mono" style="font-weight:800;">${kpPct}</div>
                    <div style="font-size:0.62rem; color:var(--text-muted);">KP</div>
                  </div>
                  <div>
                    <div class="mono" style="font-weight:800; color:${isSup ? '#c084fc' : '#f3f4f6'};">${isSup ? (p.visionPerMin ?? '0.0') : (p.csPerMin ?? '0.0')}</div>
                    <div style="font-size:0.62rem; color:var(--text-muted);">${isSup ? 'vision' : 'CS/min'}</div>
                  </div>
                </div>

                <div class="dpm-sb-dmg-col">
                  <div class="dpm-sb-dmg-bar">
                    <div class="dpm-sb-dmg-fill ${isWin ? '' : 'lose'}" style="width:${dmgPct}%;"></div>
                  </div>
                  <div class="mono" style="font-size:0.69rem;">
                    <strong>${dmgK}</strong> <span style="color:var(--text-muted);">(${p.damagePerMin || 0} /m)</span>
                  </div>
                </div>

                <div class="dpm-sb-score mono ${isMvpP ? 'mvp-text-rainbow' : ''}" style="${isMvpP ? 'cursor:help;' : `color:${scoreCol};cursor:help;`}" title="${esc(formatScoreBreakdownTooltip(p.scoreBreakdown, pScore))}">${pScore}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  };

  const vodMap = new Map();
  for (const v of [match.vod, detailObj?.vod, ...(detailObj?.participantVods || [])]) {
    if (v?.videoId && !vodMap.has(`${v.channel}:${v.videoId}`)) {
      vodMap.set(`${v.channel}:${v.videoId}`, v);
    }
  }
  const vodsList = Array.from(vodMap.values());
  const activeSubTab = (state.dpmDrawerTabs[match.id] === 'vod' && vodsList.length) ? 'vod' : 'overview';
  const activeVod = vodsList[0] || null;

  const drawerTabBarHtml = vodsList.length ? `
    <div class="dpm-drawer-tabs">
      <div class="dpm-drawer-tab-group">
        <button type="button" class="dpm-drawer-tab ${activeSubTab === 'overview' ? 'active' : ''}" data-drawer-tab="overview">📊 Resumen y Equipos</button>
        <button type="button" class="dpm-drawer-tab ${activeSubTab === 'vod' ? 'active' : ''}" data-drawer-tab="vod">📹 Video (${esc(activeVod.ownerName)} · ${esc(activeVod.offsetLabel)})</button>
      </div>
      <a href="${esc(activeVod.watchUrl)}" target="_blank" rel="noopener" class="btn btn-xs" style="border-color:rgba(169,112,255,0.55); color:#e9d5ff;">📺 Abrir en Twitch ↗</a>
    </div>
  ` : '';

  const vodPanelHtml = activeVod ? `
    <div class="dpm-vod-wrap">
      <div class="dpm-vod-head">
        <div style="display:flex; align-items:center; gap:10px; min-width:0;">
          ${activeVod.avatarUrl ? `<img src="${esc(activeVod.avatarUrl)}" style="width:34px; height:34px; border-radius:8px; border:1.5px solid ${activeVod.isPro ? '#fbbf24' : '#c084fc'};" alt="" />` : ''}
          <div style="min-width:0;">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <strong class="${activeVod.isPro ? 'creator-gold-name' : 'creator-streamer-name'}" style="font-size:0.88rem;">${esc(activeVod.ownerName)}</strong>
              <span class="badge mono" style="font-size:0.62rem; border-color:rgba(169,112,255,0.55); color:#e9d5ff;">Inicio partida: ${esc(activeVod.offsetLabel)} / ${esc(activeVod.vodDurationLabel || '')}</span>
            </div>
            <div style="font-size:0.74rem; color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:460px;">${esc(activeVod.title || 'Stream VOD')}</div>
          </div>
        </div>
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          ${vodsList.length > 1 ? `
            <select id="dpmVodChannelSel_${esc(match.id)}" class="form-input mono" style="font-size:0.72rem; padding:3px 8px;">
              ${vodsList.map((v, idx) => `<option value="${idx}">POV: ${esc(v.ownerName)}${v.championName ? ` (${esc(v.championName)})` : ''}</option>`).join('')}
            </select>
          ` : ''}
          <a href="${esc(activeVod.watchUrl)}" target="_blank" rel="noopener" class="btn btn-xs" style="background:rgba(145,70,255,0.28); border-color:rgba(169,112,255,0.7); color:#fff;">Abrir en Twitch (${esc(activeVod.offsetLabel)}) ↗</a>
        </div>
      </div>
      <div class="dpm-vod-player-box">
        <iframe id="dpmVodFrame_${esc(match.id)}" src="${esc(activeVod.embedUrl)}" allowfullscreen scrolling="no"></iframe>
      </div>
    </div>
  ` : '';

  drawer.innerHTML = `
    ${drawerTabBarHtml}
    ${activeSubTab === 'vod' && vodPanelHtml ? vodPanelHtml : `
      <div class="dpm-sb-wrap">
        ${renderTeamBlock(blueMeta, bluePlayers, true)}
        ${renderTeamBlock(redMeta, redPlayers, false)}
      </div>
    `}
  `;

  drawer.querySelectorAll('[data-drawer-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      state.dpmDrawerTabs[match.id] = tabBtn.dataset.drawerTab;
      populateDpmMatchDrawer(match);
    });
  });
  const vodSel = document.getElementById(`dpmVodChannelSel_${match.id}`);
  if (vodSel) {
    vodSel.addEventListener('change', () => {
      const chosen = vodsList[Number(vodSel.value) || 0];
      const frame = document.getElementById(`dpmVodFrame_${match.id}`);
      if (chosen && frame) frame.src = chosen.embedUrl;
    });
  }
  drawer.querySelectorAll('[data-drawer-creator]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openCreatorHub(el.dataset.drawerCreator);
    });
  });

  drawer.querySelectorAll('[data-open-profile]').forEach((btn) => {
    btn.addEventListener('mouseenter', () => prefetchSummonerProfile(btn.dataset.openProfile, currentRegion));
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openSummonerProfile(btn.dataset.openProfile, currentRegion, {
        tierLabel: btn.dataset.hintTier || '',
        icon: btn.dataset.hintIcon || '',
      });
    });
  });

  // Stage 2: Enrich individual SoloQ tiers in background without delaying scoreboard open
  if (match.source !== 'LCU' && detailObj && detailObj.tiersComplete === false) {
    const url2 = `/api/match-detail?gameId=${encodeURIComponent(match.id)}&createdAt=${encodeURIComponent(match.createdAt)}&region=${encodeURIComponent(currentRegion)}&riotId=${encodeURIComponent(riotId)}&tiers=1`;
    fetch(url2)
      .then((r) => r.json())
      .then((fullDet) => {
        if (!fullDet?.participants?.length) return;
        state.dpmMatchDetailCache[match.id] = fullDet;
        const activeDrawer = document.getElementById(`dpmDrawer_${match.id}`);
        if (!activeDrawer) return;
        if (!vodsList.length && fullDet.participantVods?.length) {
          populateDpmMatchDrawer(match);
          return;
        }
        for (const fp of fullDet.participants) {
          const slot = activeDrawer.querySelector(`[data-sb-tier-slot="${CSS.escape(fp.riotId || '')}"]`);
          if (slot && fp.tierLabel) {
            slot.style.color = fp.tierColor || '#9ca3af';
            slot.innerHTML = `${fp.tierImage ? `<img src="${esc(fp.tierImage)}" alt="" />` : ''}<span>${esc(fp.tierLabel)}</span>`;
          }
        }
      })
      .catch(() => {});
  }

  drawer.querySelector('.drawer-copy-btn')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    const summary = `${match.queueLabel || 'LoL'} · ${match.champion?.name} (${match.kills}/${match.deaths}/${match.assists}, Score ${match.carryScore}/100) · https://www.op.gg/summoners/${currentRegion}/${encodeURIComponent(getActiveRiotId().replace('#', '-'))}`;
    try {
      await navigator.clipboard.writeText(summary);
      btn.textContent = '✔ Copiado';
      setTimeout(() => { btn.textContent = '🔗 Copiar link/resumen'; }, 1500);
    } catch { /* ignore */ }
  });

  drawer.querySelector('.drawer-gemini-btn')?.addEventListener('click', () => sendMatchToCoach(match));
}

function sendMatchToCoach(m) {
  switchTab('coach');
  document.getElementById('coachProtocolSelect').value = 'kpi';
  toggleMatchupFields();
  sendCoachQuery({
    protocol: 'kpi',
    champion: ['yasuo', 'yone', 'akali'].includes((m.champion?.name || '').toLowerCase()) ? m.champion.name.toLowerCase() : 'yasuo',
    message: `Audita esta partida (${m.queueLabel || m.gameType}) con ${m.champion?.name}: ${m.isWin ? 'VICTORIA' : 'DERROTA'} en ${m.durationFormatted}, Carry Score ${m.carryScore}/100 (${m.rankBadge}), KDA ${m.kills}/${m.deaths}/${m.assists}, ${m.csPerMin} CS/min, objetos [${(m.items || []).map((i) => i.name).join(', ')}].`,
    matchContext: m,
  });
}

// ==================== TAB 4: MATCHUPS HIGH-ELO (DPM.LOL STYLE) ====================
function formatMuTwitchParam(totalSec) {
  const s = Math.max(0, Math.round(Number(totalSec || 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h${String(m).padStart(2, '0')}m${String(sec).padStart(2, '0')}s`;
}

function buildMatchupEmbedUrl(vod, seekSec = 0, autoplay = false) {
  if (!vod) return '';
  if (vod.provider === 'twitch') {
    const totalSec = Math.max(0, Number(vod.offsetSec || 0) + Number(seekSec || 0));
    const tParam = formatMuTwitchParam(totalSec);
    return `https://player.twitch.tv/?video=${encodeURIComponent(vod.videoId)}&time=${tParam}&parent=localhost&parent=127.0.0.1&autoplay=${autoplay ? 'true' : 'false'}`;
  }
  const start = Math.max(0, Math.round(Number(seekSec || 0)));
  return `https://www.youtube.com/embed/${encodeURIComponent(vod.videoId)}?start=${start}&autoplay=${autoplay ? 1 : 0}&rel=0&modestbranding=1`;
}

function findCatalogChampEntry(rawName) {
  const list = state.staticData?.allChampions || [];
  if (!rawName || !list.length) return null;
  const k = String(rawName).toLowerCase().replace(/[^a-z0-9]/g, '');
  return list.find(c =>
    c.ddKey.toLowerCase().replace(/[^a-z0-9]/g, '') === k
    || c.name.toLowerCase().replace(/[^a-z0-9]/g, '') === k
  ) || null;
}

function ensureMatchupsLoaded() {
  if (!state.matchups.loadedOnce && !state.matchups.loading) {
    loadMatchupVods(false);
  }
}

async function loadMatchupVods(forceRefresh = false) {
  const mu = state.matchups;
  mu.loading = true;
  mu.error = null;
  mu.pickerSide = null;
  renderMatchupsTab();

  try {
    const qs = new URLSearchParams({
      champion: mu.champion || 'Yasuo',
      vs: mu.vsChampion || '',
      mode: mu.mode || 'playing',
      role: mu.role || 'ALL',
      region: mu.region || 'ALL',
      source: 'ALL',
      ...(forceRefresh ? { refresh: '1' } : {})
    });
    const res = await fetch(`/api/matchup-vods?${qs.toString()}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);

    mu.data = json;
    mu.loadedOnce = true;
    const filtered = getFilteredMatchupVods();
    if (!filtered.some(v => v.id === mu.selectedVodId)) {
      mu.selectedVodId = filtered[0]?.id || null;
      mu.seekSec = 0;
      mu.autoplayOnSeek = false;
    }
  } catch (err) {
    mu.error = err.message || 'Error cargando VODs del matchup';
  } finally {
    mu.loading = false;
    renderMatchupsTab();
  }
}

function getFilteredMatchupVods() {
  const mu = state.matchups;
  const all = Array.isArray(mu.data?.vods) ? mu.data.vods : [];
  return all.filter(v => {
    if (mu.source === 'twitch' && v.provider !== 'twitch') return false;
    if (mu.source === 'youtube' && v.provider !== 'youtube') return false;
    return true;
  });
}

function renderMatchupExpandedDrawer(v) {
  if (Array.isArray(v.participants) && v.participants.length >= 6) {
    const blue = v.participants.filter(p => p.teamKey === 'BLUE');
    const red = v.participants.filter(p => p.teamKey === 'RED');
    const renderSide = (title, list, isBlue) => `
      <div class="dpm-sb-team">
        <div class="dpm-sb-team-head ${isBlue ? 'blue' : 'red'}">
          <span>${esc(title)}</span>
          <span class="mono">${list[0]?.win ? 'VICTORIA' : 'DERROTA'}</span>
        </div>
        ${list.map(p => {
          const score = Number(p.carryScore ?? 50);
          const scCol = p.ringTone === 'god' ? '#fde047' : p.ringTone === 'great' ? '#34d399' : '#94a3b8';
          const grid = [...(p.items || []).slice(0, 6)];
          while (grid.length < 6) grid.push(null);
          return `
            <div class="dpm-sb-row ${p.champion?.id === v.playerChamp?.id ? 'is-me' : ''}">
              <div><span class="dpm-place-pill ${p.badgeTone === 'mvp' ? 'mvp' : p.badgeTone === 'ace' ? 'ace' : 'ord'} mono">${esc(p.rankBadge || '—')}</span></div>
              <div class="dpm-sb-champ">
                <img src="${esc(p.champion?.icon || '')}" alt="" />
                <span class="dpm-sb-lvl mono">${p.champion?.level || 18}</span>
              </div>
              <div class="dpm-sb-player">
                <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
                  <button class="dpm-profile-link ${p.creator ? creatorTextCls(p.creator) : ''}" data-mu-open-prof="${esc(p.riotId || '')}" data-mu-reg="${esc(v.opggRegion || 'euw')}">${esc(p.gameName || p.riotId || 'Player')}</button>
                </div>
                <div class="dpm-sb-tier" style="color:${p.tierColor || '#9ca3af'};">
                  ${p.tierImage ? `<img src="${esc(p.tierImage)}" alt="" />` : ''}
                  <span>${esc(p.tierLabel || '')}</span>
                </div>
              </div>
              <div class="dpm-sb-spells">
                ${(p.spells || []).slice(0, 2).map(sp => `<img src="${esc(sp?.icon || '')}" title="${esc(sp?.name || '')}" />`).join('')}
                ${p.keystone?.icon ? `<img src="${esc(p.keystone.icon)}" title="${esc(p.keystone.name || '')}" />` : '<span></span>'}
                ${p.subStyle?.icon ? `<img src="${esc(p.subStyle.icon)}" title="${esc(p.subStyle.name || '')}" />` : '<span></span>'}
              </div>
              <div class="dpm-sb-items">
                ${grid.map(it => it ? `<div class="dpm-sb-item"><img src="${esc(it.icon)}" title="${esc(it.name || '')}" /></div>` : `<div class="dpm-sb-item"></div>`).join('')}
              </div>
              <div class="dpm-sb-kda mono">${p.kills} / <span style="color:var(--neon-red);">${p.deaths}</span> / ${p.assists}</div>
              <div class="dpm-sb-kpcs">
                <div><div class="mono" style="font-weight:800;">${Math.round((p.killParticipation || 0) * 100)}%</div><div style="font-size:0.6rem;color:var(--text-muted);">KP</div></div>
                <div><div class="mono" style="font-weight:800;">${p.csPerMin ?? '0.0'}</div><div style="font-size:0.6rem;color:var(--text-muted);">CS/m</div></div>
              </div>
              <div class="dpm-sb-score mono" style="color:${scCol};">${score}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    return `
      <div class="mu-drawer">
        <div class="dpm-sb-wrap">${renderSide('Lado Azul', blue, true)}${renderSide('Lado Rojo', red, false)}</div>
      </div>
    `;
  }

  return `
    <div class="mu-drawer">
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:8px; margin-bottom:10px;">
        <div class="kpi-cell"><div class="kpi-label">KDA</div><div class="kpi-val mono">${esc(v.kda)}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Farmeo</div><div class="kpi-val mono">${v.cs ? `${v.cs} (${v.csPerMin}/m)` : `${v.csPerMin}/m`}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Oro</div><div class="kpi-val mono" style="color:#fbbf24;">${v.gold ? v.gold.toLocaleString('es-MX') : '—'}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Daño Campeones</div><div class="kpi-val mono" style="color:#f87171;">${v.damage ? v.damage.toLocaleString('es-MX') : '—'}</div></div>
        <div class="kpi-cell"><div class="kpi-label">Duración</div><div class="kpi-val mono">${esc(v.durationLabel || '—')}</div></div>
      </div>

      ${v.items?.length ? `
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <span class="mono" style="font-size:0.68rem; color:var(--text-muted);">BUILD:</span>
          ${v.items.map(it => `
            <span style="display:inline-flex; align-items:center; gap:5px; padding:3px 7px; border-radius:6px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); font-size:0.72rem;">
              <img src="${esc(it.icon)}" style="width:18px; height:18px; border-radius:4px;" alt="" />
              <span>${esc(it.name || '')}</span>
            </span>
          `).join('')}
        </div>
      ` : ''}

      ${v.fullRunesList?.length ? `
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <span class="mono" style="font-size:0.68rem; color:var(--text-muted);">RUNAS:</span>
          ${v.fullRunesList.map(r => `
            <span style="display:inline-flex; align-items:center; gap:4px; font-size:0.71rem; color:#cbd5e1;">
              <img src="${esc(r.icon)}" style="width:16px; height:16px; border-radius:3px;" alt="" />
              <span>${esc(r.name)}</span>
            </span>
          `).join('')}
        </div>
      ` : ''}

      ${v.timelineEvents?.length ? `
        <div style="margin-bottom:8px;">
          <div class="mono" style="font-size:0.68rem; color:var(--text-muted); margin-bottom:5px;">TIMELINE DEL VIDEO (CLIC PARA SALTAR AL MINUTO):</div>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            ${v.timelineEvents.map(ev => `
              <button type="button" class="mu-qbtn" data-mu-seek-vod="${esc(v.id)}" data-mu-sec="${ev.sec}">${esc(ev.time)} · ${esc(ev.text)}</button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        ${v.riotId && String(v.riotId).includes('#') ? `<button type="button" class="btn btn-xs" data-mu-open-prof="${esc(v.riotId)}" data-mu-reg="${esc(v.opggRegion || 'kr')}">${uiIcon('search', 12)} Ver perfil de ${esc(v.riotId)} en la App</button>` : ''}
        <a href="${esc(v.watchUrl)}" target="_blank" rel="noopener" class="btn btn-xs">Abrir original en ${v.provider === 'twitch' ? 'Twitch' : 'YouTube'} ↗</a>
      </div>
    </div>
  `;
}

function renderMatchupsTab() {
  const root = document.getElementById('matchupsRoot');
  if (!root) return;

  const mu = state.matchups;
  const d = mu.data;
  const cFallback = findCatalogChampEntry(mu.champion);
  const vsFallback = findCatalogChampEntry(mu.vsChampion);

  const champInfo = d?.champion || cFallback || {
    name: mu.champion || 'Yasuo',
    icon: 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/Yasuo.png',
    abilities: null
  };
  const vsInfo = mu.vsChampion ? (d?.vsChampion || vsFallback) : null;

  const vods = getFilteredMatchupVods();
  const activeVod = vods.find(v => v.id === mu.selectedVodId) || vods[0] || null;
  if (activeVod && mu.selectedVodId !== activeVod.id) {
    mu.selectedVodId = activeVod.id;
  }

  const allChamps = state.staticData?.allChampions || [];
  const popFilteredChamps = allChamps.filter(c => {
    const q = (mu.pickerQuery || '').trim().toLowerCase();
    return !q || c.name.toLowerCase().includes(q) || c.ddKey.toLowerCase().includes(q);
  });

  const abilities = champInfo.abilities;
  const abList = abilities ? [abilities.passive, ...(abilities.spells || [])].filter(Boolean) : [];
  const embedSrc = activeVod ? buildMatchupEmbedUrl(activeVod, mu.seekSec, mu.autoplayOnSeek) : '';

  const totalCount = d?.vods?.length || 0;
  const twCount = d?.twitchCount ?? (d?.vods?.filter(v => v.provider === 'twitch').length || 0);
  const ytCount = d?.youtubeCount ?? (d?.vods?.filter(v => v.provider === 'youtube').length || 0);

  root.innerHTML = `
    <div class="mu-hero-card">
      <div class="mu-hero-left">
        <img class="mu-hero-portrait" src="${esc(champInfo.icon)}" alt="${esc(champInfo.name)}" />
        <div style="min-width:0;">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <strong style="font-size:1.35rem; color:#fff; font-weight:900;">${esc(champInfo.name)}</strong>
            <span style="font-size:1.15rem; color:#94a3b8; font-weight:700;">Matchups</span>
            ${vsInfo ? `<span class="badge badge-cyan mono">vs ${esc(vsInfo.name)}</span>` : `<span class="badge mono">Todos los rivales</span>`}
          </div>
          <div class="mu-abilities-row">
            ${abList.map(ab => `
              <div class="mu-ab-box" title="${esc(ab.key)}: ${esc(ab.name)}">
                <img src="${esc(ab.icon)}" alt="${esc(ab.key)}" />
                <span class="mu-ab-key mono">${esc(ab.key)}</span>
              </div>
            `).join('')}
            <span style="font-size:0.75rem; color:var(--text-muted); margin-left:4px;">Domina cada matchup aprendiendo de los mejores en Twitch y YouTube.</span>
          </div>
        </div>
      </div>

      <div class="mu-vs-picker-wrap">
        <div class="mu-pick-slot ${mu.pickerSide === 'champ' ? 'active' : ''}" id="muPickChampBtn" title="Cambiar campeón principal">
          <img src="${esc(champInfo.icon)}" alt="${esc(champInfo.name)}" />
          <span style="font-size:0.68rem; font-weight:800; color:#f1f5f9;">${esc(champInfo.name)} ▾</span>
        </div>

        <button type="button" class="mu-swap-btn" id="muSwapBtn" title="Intercambiar campeón y rival">${uiIcon('swap', 14)}</button>

        <div class="mu-pick-slot ${mu.pickerSide === 'vs' ? 'active' : ''}" id="muPickVsBtn" title="Seleccionar rival o ver todos">
          ${vsInfo ? `<img src="${esc(vsInfo.icon)}" alt="${esc(vsInfo.name)}" />` : `<div class="mu-pick-qmark">?</div>`}
          <span style="font-size:0.68rem; font-weight:800; color:${vsInfo ? '#fca5a5' : '#94a3b8'};">${esc(vsInfo ? vsInfo.name : 'Todos')} ▾</span>
        </div>

        ${mu.vsChampion ? `<button type="button" class="btn btn-xs btn-icon" id="muClearVsBtn" title="Ver todos los matchups">${uiIcon('x', 13)}</button>` : ''}

        ${mu.pickerSide ? `
          <div class="mu-champ-popover" id="muChampPopover">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
              <strong style="font-size:0.78rem; color:#fff;">${mu.pickerSide === 'champ' ? 'Elegir campeón principal' : 'Elegir rival (o Todos)'}</strong>
              <button type="button" class="btn btn-xs btn-icon" id="muClosePopoverBtn">${uiIcon('x', 13)}</button>
            </div>
            <input id="muPopSearchInput" type="text" class="input-dark" placeholder="Buscar campeón..." value="${esc(mu.pickerQuery)}" style="width:100%; font-size:0.78rem;" />
            <div class="mu-pop-grid">
              ${mu.pickerSide === 'vs' ? `
                <div class="mu-pop-item" data-mu-pick-name="">
                  <div style="width:34px; height:34px; border-radius:6px; background:#111827; display:flex; align-items:center; justify-content:center; font-weight:900; color:#94a3b8; border:1px solid rgba(255,255,255,0.14);">?</div>
                  <span>Todos</span>
                </div>
              ` : ''}
              ${popFilteredChamps.slice(0, 72).map(ch => `
                <div class="mu-pop-item" data-mu-pick-name="${esc(ch.ddKey)}">
                  <img src="${esc(ch.icon)}" alt="${esc(ch.name)}" loading="lazy" />
                  <span>${esc(ch.name)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    </div>

    ${activeVod ? `
      <div class="mu-player-card">
        <div class="mu-player-top">
          <div style="display:flex; align-items:center; gap:8px; min-width:0; flex-wrap:wrap;">
            <span class="mu-plat-ico ${activeVod.provider === 'twitch' ? 'is-twitch' : 'is-youtube'}">${activeVod.provider === 'twitch' ? uiIcon('tv', 12) : uiIcon('play', 12)}</span>
            <strong class="${activeVod.creator ? creatorTextCls(activeVod.creator) : ''}" style="font-size:0.9rem; cursor:${activeVod.creatorSlug ? 'pointer' : 'default'};" ${activeVod.creatorSlug ? `data-mu-open-hub="${esc(activeVod.creatorSlug)}"` : ''}>${esc(activeVod.playerName)}</strong>
            ${activeVod.tierImage ? `<img src="${esc(activeVod.tierImage)}" style="width:28px; height:28px; object-fit:contain; filter:drop-shadow(0 0 8px ${getTierColor(activeVod.tier, activeVod.tierColor)}55);" title="${esc(activeVod.tierEs)}" />` : ''}
            <span class="mono" style="font-size:0.76rem; color:${getTierColor(activeVod.tier, activeVod.tierColor)}; font-weight:900;">${esc(activeVod.tierEs)}${activeVod.lp ? ` · ${activeVod.lp} LP` : ''}</span>
            <span style="font-size:0.75rem; color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:440px;">${esc(activeVod.title)}</span>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            ${activeVod.riotId && String(activeVod.riotId).includes('#') ? `<button type="button" class="btn btn-xs" data-mu-open-prof="${esc(activeVod.riotId)}" data-mu-reg="${esc(activeVod.opggRegion || 'euw')}">Perfil OP.GG</button>` : ''}
            <a href="${esc(activeVod.watchUrl)}" target="_blank" rel="noopener" class="btn btn-xs" style="${activeVod.provider === 'twitch' ? 'background:rgba(145,70,255,0.24); border-color:rgba(192,132,252,0.65); color:#f3e8ff;' : 'background:rgba(239,68,68,0.2); border-color:rgba(248,113,113,0.65); color:#fee2e2;'}">Abrir en ${activeVod.provider === 'twitch' ? 'Twitch' : 'YouTube'} ↗</a>
          </div>
        </div>

        <div class="mu-video-box">
          <iframe
            id="muMainIframe"
            src="${esc(embedSrc)}"
            referrerpolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowfullscreen
            scrolling="no">
          </iframe>
        </div>

        <div class="mu-quickbar">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="mono" style="font-size:0.72rem; color:var(--text-muted);">${esc(activeVod.relTime)}</span>
            ${activeVod.playerChamp?.icon ? `<img src="${esc(activeVod.playerChamp.icon)}" style="width:22px; height:22px; border-radius:5px;" alt="" />` : ''}
            <span style="color:#64748b; display:inline-flex;">${uiIcon('swords', 13)}</span>
            ${activeVod.enemyChamp?.icon ? `<img src="${esc(activeVod.enemyChamp.icon)}" style="width:22px; height:22px; border-radius:5px;" alt="" />` : ''}
            <span class="mono" style="font-size:0.76rem; font-weight:800; color:${activeVod.isWin === true ? '#34d399' : activeVod.isWin === false ? '#f97316' : '#e2e8f0'};">${esc(activeVod.kda)}</span>
          </div>

          <div class="mu-quick-chips">
            <span class="mono" style="font-size:0.68rem; color:var(--text-dim); margin-right:2px;">Acceso rápido</span>
            ${(activeVod.quickEvents || []).map(ev => `
              <button type="button" class="mu-qbtn ${mu.seekSec === ev.sec ? 'active' : ''}" data-mu-quick-sec="${ev.sec}" style="border-color:${ev.color ? `${ev.color}44` : ''};">${esc(ev.label)}</button>
            `).join('')}
          </div>
        </div>
      </div>
    ` : ''}

    <div class="mu-filter-bar">
      <div class="mu-role-group">
        ${['ALL', 'TOP', 'JGL', 'MID', 'ADC', 'SUP'].map(r => `
          <button type="button" class="mu-role-btn ${mu.role === r ? 'active' : ''}" data-mu-role="${r}">${r === 'ALL' ? 'TODO' : r}</button>
        `).join('')}
      </div>

      <div class="mono" style="font-size:0.68rem; font-weight:700; color:#94a3b8; letter-spacing:0.04em;">
        ${mu.loading ? 'BUSCANDO VODS EN TWITCH Y YOUTUBE...' : 'SELECCIONA UNA PARTIDA PARA VER EL VOD'}
      </div>

      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
        <div class="seg">
          <button type="button" class="seg-btn ${mu.mode === 'playing' ? 'active' : ''}" data-mu-mode="playing">Jugando ${esc(champInfo.name)}</button>
          <button type="button" class="seg-btn ${mu.mode === 'against' ? 'active' : ''}" data-mu-mode="against">Contra ${esc(champInfo.name)}</button>
        </div>

        <select id="muRegionSel" class="select-dark compact-select mono" style="font-size:0.72rem;">
          <option value="ALL" ${mu.region === 'ALL' ? 'selected' : ''}>Todas Regiones</option>
          <option value="EUW" ${mu.region === 'EUW' ? 'selected' : ''}>EUW</option>
          <option value="KR" ${mu.region === 'KR' ? 'selected' : ''}>KR</option>
          <option value="NA" ${mu.region === 'NA' ? 'selected' : ''}>NA</option>
          <option value="TW" ${mu.region === 'TW' ? 'selected' : ''}>TW</option>
        </select>

        <div class="seg">
          <button type="button" class="seg-btn ${mu.source === 'ALL' ? 'active' : ''}" data-mu-source="ALL">Todos (${totalCount})</button>
          <button type="button" class="seg-btn ${mu.source === 'twitch' ? 'active' : ''}" data-mu-source="twitch" style="${mu.source === 'twitch' ? 'color:#e9d5ff;' : ''}">${uiIcon('tv', 12)} Twitch (${twCount})</button>
          <button type="button" class="seg-btn ${mu.source === 'youtube' ? 'active' : ''}" data-mu-source="youtube" style="${mu.source === 'youtube' ? 'color:#fca5a5;' : ''}">${uiIcon('play', 11)} YT (${ytCount})</button>
        </div>

        <button type="button" class="btn btn-xs btn-icon" id="muRefreshBtn" title="Actualizar VODs">${uiIcon('refresh', 13)}</button>
      </div>
    </div>

    ${mu.error ? `<div class="panel-card" style="color:#fca5a5; border-color:rgba(239,68,68,0.45); display:flex; align-items:center; gap:8px;">${uiIcon('alert', 15)} <span>${esc(mu.error)}</span></div>` : ''}

    <div class="mu-list">
      ${mu.loading && !vods.length ? `
        <div class="panel-card mono" style="padding:26px; text-align:center; color:var(--text-muted);">
          Buscando partidas de Elo Alto en <strong>Twitch</strong> y <strong>YouTube</strong> para <strong>${esc(champInfo.name)}${vsInfo ? ` vs ${esc(vsInfo.name)}` : ''}</strong>...
        </div>
      ` : (!vods.length ? `
        <div class="panel-card mono" style="padding:22px; text-align:center; color:var(--text-muted);">
          No hay VODs con estos filtros. Prueba cambiar a «Todos», quitar el filtro de región/rol o elegir «Todos los rivales».
        </div>
      ` : vods.map(v => {
        const isActive = activeVod?.id === v.id;
        const isExpanded = Boolean(mu.expandedVodIds[v.id]);
        const isWinMatch = v.isWin === true;
        const isLossMatch = v.isWin === false;
        const isMvpCard = v.rankBadge === 'MVP';
        const itemsPadded = [...(v.items || []).slice(0, 6)];
        while (itemsPadded.length < 6) itemsPadded.push(null);
        if (v.trinket) itemsPadded.push(v.trinket);
        else itemsPadded.push((v.items || [])[6] || null);

        const kRatio = v.kills != null
          ? Number(((v.kills + (v.assists || 0)) / Math.max(1, v.deaths || 0)).toFixed(2))
          : null;
        const kdaColor = kRatio != null
          ? (kRatio >= 4 ? '#f59e0b' : kRatio >= 2.5 ? '#34d399' : '#e5e7eb')
          : '#e5e7eb';
        const ringTone = v.ringTone || (isMvpCard ? 'mvp-rainbow' : (v.carryScore >= 75 ? 'gold' : v.carryScore >= 50 ? 'green' : 'red'));

        return `
          <div class="dpm-match-card ${isWinMatch ? 'win' : (isLossMatch ? 'lose' : '')} ${isMvpCard ? 'is-mvp' : ''} ${isExpanded ? 'expanded' : ''} mu-match-card ${isActive ? 'is-active' : ''}">
            <div class="mu-row" data-mu-select-vod="${esc(v.id)}">
              <div class="mu-col-meta mono">
                <span style="font-size:0.7rem; color:#94a3b8;">${esc(v.relTime)}</span>
                <div style="display:flex; align-items:center; gap:5px;">
                  <span style="font-size:0.68rem; color:#64748b;">${esc(v.patch)}</span>
                  <span class="mu-srv-pill">${esc(v.server)}</span>
                </div>
                <span style="font-size:0.68rem; font-weight:800; color:${isWinMatch ? 'var(--cyan)' : isLossMatch ? 'var(--neon-red)' : '#94a3b8'};">${isWinMatch ? 'VICTORIA' : isLossMatch ? 'DERROTA' : 'REPLAY'}</span>
              </div>

              <div class="mu-col-champs">
                ${v.playerChamp?.icon ? `<img class="mu-cicon" src="${esc(v.playerChamp.icon)}" title="${esc(v.playerChamp.name)}" />` : ''}
                <span style="color:#64748b; display:inline-flex;">${uiIcon('swords', 12)}</span>
                ${v.enemyChamp?.icon ? `<img class="mu-cicon" src="${esc(v.enemyChamp.icon)}" title="${esc(v.enemyChamp.name)}" />` : `<span class="mono" style="font-size:0.66rem;color:#64748b;">${esc(v.role)}</span>`}
              </div>

              <div class="mu-col-player">
                <span class="mu-plat-ico ${v.provider === 'twitch' ? 'is-twitch' : 'is-youtube'}" title="${v.provider === 'twitch' ? 'Twitch VOD' : 'YouTube VOD'}">${v.provider === 'twitch' ? uiIcon('tv', 12) : uiIcon('play', 11)}</span>
                <div style="min-width:0; display:flex; align-items:center; gap:6px;">
                  <span class="${v.creator ? creatorTextCls(v.creator) : ''}" style="font-size:0.82rem; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" ${v.creatorSlug ? `data-mu-open-hub="${esc(v.creatorSlug)}"` : ''}>${esc(v.playerName)}</span>
                  ${v.tierImage ? `<img src="${esc(v.tierImage)}" style="width:26px; height:26px; object-fit:contain; flex-shrink:0;" title="${esc(v.tierEs)}${v.lp ? ` (${v.lp} LP)` : ''}" />` : ''}
                  ${v.lp ? `<span class="mono" style="font-size:0.7rem; font-weight:800; color:${getTierColor(v.tier, v.tierColor)}; flex-shrink:0;">${v.lp} LP</span>` : ''}
                </div>
              </div>

              <div class="dpm-kda-col">
                <div class="dpm-kda-numbers mono">
                  ${v.kills != null
                    ? `${v.kills} / <span style="color:var(--neon-red);">${v.deaths ?? 0}</span> / ${v.assists ?? 0}`
                    : esc(v.kda)}
                </div>
                <div style="display:flex; align-items:center; gap:6px; font-size:0.7rem;" class="mono">
                  ${kRatio != null ? `<strong style="color:${kdaColor};">${kRatio} KDA</strong>` : ''}
                  ${v.csPerMin ? `<span class="text-muted">${v.csPerMin} CS/m</span>` : ''}
                </div>
              </div>

              <div class="dpm-loadout-col">
                <div class="dpm-spells-runes">
                  ${(v.spells || [])[0]?.icon ? `<img src="${esc(v.spells[0].icon)}" title="${esc(v.spells[0].name || '')}" />` : '<span></span>'}
                  ${(v.spells || [])[1]?.icon ? `<img src="${esc(v.spells[1].icon)}" title="${esc(v.spells[1].name || '')}" />` : '<span></span>'}
                  ${v.primaryKeystone?.icon ? `<img src="${esc(v.primaryKeystone.icon)}" title="${esc(v.primaryKeystone.name || '')}" />` : '<span></span>'}
                  ${v.secondaryTree?.icon ? `<img src="${esc(v.secondaryTree.icon)}" title="${esc(v.secondaryTree.name || '')}" />` : '<span></span>'}
                </div>
                <div class="dpm-items-grid">
                  ${itemsPadded.map((it, idx) => it
                    ? `<div class="dpm-item-slot" style="${idx === 6 ? 'border-color:rgba(245,158,11,0.45);' : ''}"><img src="${esc(it.icon)}" title="${esc(it.name || '')}" onerror="this.style.opacity='0.2'" /></div>`
                    : `<div class="dpm-item-slot"></div>`
                  ).join('')}
                </div>
              </div>

              <div class="dpm-score-col">
                ${renderScoreRingSvg(v.carryScore ?? 72, v.rankBadge || '', ringTone, 48, v.scoreBreakdown)}
                <button type="button" class="mu-expand-btn" data-mu-expand-vod="${esc(v.id)}" title="Ver build, timeline y scoreboard">
                  <span class="dpm-expand-chevron">▼</span>
                </button>
              </div>
            </div>
            ${isExpanded ? renderMatchupExpandedDrawer(v) : ''}
          </div>
        `;
      }).join(''))}
    </div>
  `;

  // Event bindings
  document.getElementById('muPickChampBtn')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    mu.pickerSide = mu.pickerSide === 'champ' ? null : 'champ';
    mu.pickerQuery = '';
    renderMatchupsTab();
    document.getElementById('muPopSearchInput')?.focus();
  });
  document.getElementById('muPickVsBtn')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    mu.pickerSide = mu.pickerSide === 'vs' ? null : 'vs';
    mu.pickerQuery = '';
    renderMatchupsTab();
    document.getElementById('muPopSearchInput')?.focus();
  });
  document.getElementById('muClosePopoverBtn')?.addEventListener('click', () => {
    mu.pickerSide = null;
    renderMatchupsTab();
  });
  document.getElementById('muPopSearchInput')?.addEventListener('input', (e) => {
    mu.pickerQuery = e.target.value;
    const grid = root.querySelector('.mu-pop-grid');
    if (!grid) return;
    const q = mu.pickerQuery.trim().toLowerCase();
    const list = allChamps.filter(c => !q || c.name.toLowerCase().includes(q) || c.ddKey.toLowerCase().includes(q));
    grid.innerHTML = `${mu.pickerSide === 'vs' ? `
      <div class="mu-pop-item" data-mu-pick-name="">
        <div style="width:34px; height:34px; border-radius:6px; background:#111827; display:flex; align-items:center; justify-content:center; font-weight:900; color:#94a3b8; border:1px solid rgba(255,255,255,0.14);">?</div>
        <span>Todos</span>
      </div>` : ''}${list.slice(0, 72).map(ch => `
      <div class="mu-pop-item" data-mu-pick-name="${esc(ch.ddKey)}">
        <img src="${esc(ch.icon)}" alt="${esc(ch.name)}" loading="lazy" />
        <span>${esc(ch.name)}</span>
      </div>`).join('')}`;
    grid.querySelectorAll('[data-mu-pick-name]').forEach(el => {
      el.addEventListener('click', () => {
        const picked = el.dataset.muPickName || '';
        if (mu.pickerSide === 'champ' && picked) mu.champion = picked;
        else if (mu.pickerSide === 'vs') mu.vsChampion = picked;
        mu.pickerSide = null;
        loadMatchupVods(false);
      });
    });
  });
  root.querySelectorAll('[data-mu-pick-name]').forEach(el => {
    el.addEventListener('click', () => {
      const picked = el.dataset.muPickName || '';
      if (mu.pickerSide === 'champ' && picked) mu.champion = picked;
      else if (mu.pickerSide === 'vs') mu.vsChampion = picked;
      mu.pickerSide = null;
      loadMatchupVods(false);
    });
  });

  document.getElementById('muSwapBtn')?.addEventListener('click', () => {
    if (!mu.vsChampion) return;
    const oldC = mu.champion;
    mu.champion = mu.vsChampion;
    mu.vsChampion = oldC;
    loadMatchupVods(false);
  });
  document.getElementById('muClearVsBtn')?.addEventListener('click', () => {
    mu.vsChampion = '';
    loadMatchupVods(false);
  });

  root.querySelectorAll('[data-mu-role]').forEach(btn => {
    btn.addEventListener('click', () => {
      mu.role = btn.dataset.muRole || 'ALL';
      loadMatchupVods(false);
    });
  });
  root.querySelectorAll('[data-mu-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      mu.mode = btn.dataset.muMode || 'playing';
      loadMatchupVods(false);
    });
  });
  document.getElementById('muRegionSel')?.addEventListener('change', (e) => {
    mu.region = e.target.value || 'ALL';
    loadMatchupVods(false);
  });
  root.querySelectorAll('[data-mu-source]').forEach(btn => {
    btn.addEventListener('click', () => {
      mu.source = btn.dataset.muSource || 'ALL';
      const nextList = getFilteredMatchupVods();
      if (!nextList.some(v => v.id === mu.selectedVodId)) {
        mu.selectedVodId = nextList[0]?.id || null;
        mu.seekSec = 0;
        mu.autoplayOnSeek = false;
      }
      renderMatchupsTab();
    });
  });
  document.getElementById('muRefreshBtn')?.addEventListener('click', () => loadMatchupVods(true));

  root.querySelectorAll('[data-mu-quick-sec]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!activeVod) return;
      mu.seekSec = Number(btn.dataset.muQuickSec || 0);
      mu.autoplayOnSeek = true;
      const frame = document.getElementById('muMainIframe');
      if (frame) frame.src = buildMatchupEmbedUrl(activeVod, mu.seekSec, true);
      root.querySelectorAll('[data-mu-quick-sec]').forEach(b => b.classList.toggle('active', b === btn));
    });
  });

  root.querySelectorAll('[data-mu-expand-vod]').forEach(btn => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const id = btn.dataset.muExpandVod;
      mu.expandedVodIds[id] = !mu.expandedVodIds[id];
      renderMatchupsTab();
    });
  });

  root.querySelectorAll('[data-mu-select-vod]').forEach(row => {
    row.addEventListener('click', () => {
      const id = row.dataset.muSelectVod;
      mu.selectedVodId = id;
      mu.seekSec = 0;
      mu.autoplayOnSeek = true;
      renderMatchupsTab();
      const playerCard = root.querySelector('.mu-player-card');
      playerCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });

  root.querySelectorAll('[data-mu-seek-vod]').forEach(btn => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      mu.selectedVodId = btn.dataset.muSeekVod;
      mu.seekSec = Number(btn.dataset.muSec || 0);
      mu.autoplayOnSeek = true;
      renderMatchupsTab();
      const playerCard = root.querySelector('.mu-player-card');
      playerCard?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  root.querySelectorAll('[data-mu-open-hub]').forEach(el => {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (el.dataset.muOpenHub) openCreatorHub(el.dataset.muOpenHub);
    });
  });

  root.querySelectorAll('[data-mu-open-prof]').forEach(btn => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const rid = btn.dataset.muOpenProf;
      const reg = btn.dataset.muReg || 'euw';
      if (rid && rid.includes('#')) {
        switchTab('kpis');
        openSummonerProfile(rid, reg);
      }
    });
  });
}

// ==================== TAB 5: GEMINI COACH CONSOLE ====================
function seedInitialCoachMessage() {
  const stream = document.getElementById('chatStream');
  if (!stream || stream.children.length) return;
  const activeTag = getActiveRiotId();
  appendChatBubble('model', `### Entrenador Analítico Diamante+ Listo${activeTag ? ` (\`${activeTag}\`)` : ''}
Listo para trabajar sobre tus 4 pilares competitivos (**KPIs OP.GG**, **Microjuego**, **Macrojuego de Oleadas/Sidelane** y **Optimización Matemática LoLMath 26.23**).

- Selecciona un **Protocolo** a la izquierda, pulsa cualquiera de las **Consultas Rápidas**, o audita directamente una partida desde la pestaña **Perfil**.`);
}

function appendChatBubble(role, markdownText, metaLabel = '') {
  const stream = document.getElementById('chatStream');
  const div = document.createElement('div');
  div.className = `msg-bubble ${role}`;
  div.innerHTML = (metaLabel ? `<div class="mono" style="font-size: 0.68rem; color: var(--gold); margin-bottom: 0.35rem;">${esc(metaLabel)}</div>` : '') +
    (role === 'model' ? renderMarkdown(markdownText) : `<div>${esc(markdownText)}</div>`);
  stream.appendChild(div);
  stream.scrollTop = stream.scrollHeight;
  return div;
}

async function sendCoachQuery(override = null) {
  const protocol = override?.protocol || document.getElementById('coachProtocolSelect').value;
  const champion = override?.champion || document.getElementById('coachChampSelect').value;
  const enemyLaner = override?.enemyLaner ?? document.getElementById('coachEnemyLaner').value.trim();
  const enemyJungler = override?.enemyJungler ?? document.getElementById('coachEnemyJungler').value.trim();
  const inputEl = document.getElementById('coachMessageInput');
  const message = override?.message ?? inputEl.value.trim();

  const userSummary = protocol === 'matchup'
    ? `[Matchup] ${champion.toUpperCase()} vs ${enemyLaner || '?'} (JG: ${enemyJungler || '?'}) ${message ? '— ' + message : ''}`
    : message || `[Protocolo: ${protocol.toUpperCase()}] ${champion.toUpperCase()}`;

  appendChatBubble('user', userSummary);
  if (!override) inputEl.value = '';

  const loadingBubble = appendChatBubble('model', `Calculando respuesta táctica y cruzando telemetría de \`${getActiveRiotId() || 'tu perfil'}\` + \`LoLMath 26.23\`...`);

  try {
    const sb = state.summonerBundle;
    const compactSummonerContext = sb ? {
      summoner: sb.summoner,
      champDiagnostics: sb.champDiagnostics,
      corePoolSummary: sb.corePoolSummary,
      aiRankPrediction: sb.aiRankPrediction,
      teamFateSummary: sb.teamFateSummary,
      rolePerformance: sb.rolePerformance,
    } : null;

    const httpRes = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        protocol,
        champion,
        enemyLaner,
        enemyJungler,
        message,
        previousInteractionId: state.previousInteractionId,
        riotId: getActiveRiotId(),
        region: document.getElementById('regionSelect').value || 'euw',
        summonerContext: compactSummonerContext,
        matchContext: override?.matchContext || null
      })
    });
    const res = await httpRes.json().catch(() => ({ error: `Error HTTP ${httpRes.status}` }));

    if (!httpRes.ok || res.error) throw new Error(res.error || `Error HTTP ${httpRes.status}`);
    loadingBubble.remove();
    if (res.interactionId) state.previousInteractionId = res.interactionId;
    appendChatBubble('model', res.reply, `MOTOR: ${res.model}`);
    state.chatHistory.push({ role: 'user', text: userSummary }, { role: 'model', text: res.reply });
  } catch (err) {
    loadingBubble.remove();
    appendChatBubble('model', `**Error al consultar Gemini:** ${err.message}. Verifica tu API Key en el botón superior.`);
  }
}

// ==================== TAB 4B: CLASIFICACIÓN (SOLOQ · GLOBAL · OTPS) ====================
const LDR_REGIONS = [
  { id: 'global', label: 'GLOBAL (Major Regions)' },
  { id: 'euw', label: 'EUW' },
  { id: 'kr', label: 'KR' },
  { id: 'na', label: 'NA' },
  { id: 'eune', label: 'EUNE' },
  { id: 'tw', label: 'TW' },
  { id: 'br', label: 'BR' },
  { id: 'lan', label: 'LAN' },
  { id: 'las', label: 'LAS' },
  { id: 'jp', label: 'JP' },
  { id: 'tr', label: 'TR' },
  { id: 'oce', label: 'OCE' }
];

function getLdrActiveRegion() {
  return state.ladder.tab === 'otps' ? state.ladder.otpRegion : state.ladder.region;
}

function setLdrActiveRegion(reg) {
  if (state.ladder.tab === 'otps') state.ladder.otpRegion = reg;
  else state.ladder.region = reg;
}

function ensureLadderLoaded() {
  if (!state.ladder.data && !state.ladder.loading) {
    loadLadderData(false);
  }
}

async function loadLadderData(forceRefresh = false) {
  const ld = state.ladder;
  const activeReg = getLdrActiveRegion();
  const cKey = ld.tab === 'otps'
    ? `otps:${activeReg}:${ld.champion || 'ALL'}:${ld.role}:${ld.sortBy}`
    : `soloq:${activeReg}:${ld.role}:${ld.proOnly ? 1 : 0}:p${ld.page}`;

  if (!forceRefresh && ld.cache[cKey] && (Date.now() - ld.cache[cKey].ts) < 240_000) {
    ld.data = ld.cache[cKey].data;
    ld.loading = false;
    ld.error = null;
    renderLadderTab();
    return;
  }

  ld.loading = true;
  ld.error = null;
  renderLadderTab();

  try {
    const qs = new URLSearchParams({
      tab: ld.tab,
      region: activeReg,
      role: ld.role,
      ...(ld.tab === 'soloq' ? { proOnly: ld.proOnly ? '1' : '0', page: String(ld.page || 1) } : {}),
      ...(ld.tab === 'otps' ? { champion: ld.champion || '', sortBy: ld.sortBy || 'rank' } : {}),
      ...(forceRefresh ? { refresh: '1' } : {})
    });
    const res = await fetch(`/api/ladder?${qs.toString()}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
    ld.data = json;
    ld.cache[cKey] = { ts: Date.now(), data: json };
  } catch (err) {
    ld.error = err.message || 'Error cargando clasificación';
  } finally {
    ld.loading = false;
    renderLadderTab();
  }
}

function filterLadderPlayersClient(players = []) {
  const q = String(state.ladder.search || '').trim().toLowerCase();
  if (!q) return players;
  return players.filter(p =>
    p.riotId?.toLowerCase().includes(q)
    || p.proTeam?.name?.toLowerCase().includes(q)
    || p.proTeam?.acronym?.toLowerCase().includes(q)
    || p.champion?.name?.toLowerCase().includes(q)
    || p.server?.toLowerCase().includes(q)
    || p.topChampions?.some(c => c.name?.toLowerCase().includes(q))
  );
}

function renderLadderPodiumAndTableHtml() {
  const ld = state.ladder;
  const d = ld.data;
  const activeReg = getLdrActiveRegion();
  const isOtp = ld.tab === 'otps';

  if (ld.error) {
    return `<div class="panel-card" style="color:#fca5a5; border-color:rgba(239,68,68,0.45); display:flex; align-items:center; gap:8px;">${uiIcon('alert', 15)} <span>${esc(ld.error)}</span></div>`;
  }
  if (ld.loading && !d?.players?.length) {
    return `
      <div class="panel-card mono" style="padding:30px; text-align:center; color:var(--text-muted);">
        Cargando clasificación ${isOtp ? 'de OTPs' : 'SoloQ'} (${esc(activeReg.toUpperCase())})...
      </div>
    `;
  }

  const allPlayers = filterLadderPlayersClient(d?.players || []);
  if (!allPlayers.length) {
    return `
      <div class="panel-card mono" style="padding:26px; text-align:center; color:var(--text-muted);">
        Sin jugadores para estos filtros. Prueba quitar la búsqueda o cambiar de rol/región.
      </div>
    `;
  }

  const cutoffsHtml = !isOtp && d?.cutoffs ? (
    activeReg === 'global' && d.globalCutoffs ? `
      <div class="ldr-cutoff-grid">
        <div class="ldr-cutoff-card">
          <div style="display:flex; align-items:center; gap:8px;">
            <img src="https://opgg-static.akamaized.net/images/medals_new/challenger.png" alt="Challenger" />
            <span class="mono" style="font-size:0.74rem; font-weight:800; color:#cbd5e1;">CHALLENGER CUT-OFFS</span>
          </div>
          <span class="mono" style="font-size:0.78rem; font-weight:800; color:#facc15;">
            EUW ${d.globalCutoffs.euw?.challCutoffLp || 2480} · KR ${d.globalCutoffs.kr?.challCutoffLp || 1882} · NA ${d.globalCutoffs.na?.challCutoffLp || 1999} LP
          </span>
        </div>
        <div class="ldr-cutoff-card">
          <div style="display:flex; align-items:center; gap:8px;">
            <img src="https://opgg-static.akamaized.net/images/medals_new/grandmaster.png" alt="GM" />
            <span class="mono" style="font-size:0.74rem; font-weight:800; color:#cbd5e1;">GRANDMASTER CUT-OFFS</span>
          </div>
          <span class="mono" style="font-size:0.78rem; font-weight:800; color:#f87171;">
            EUW ${d.globalCutoffs.euw?.gmCutoffLp || 1870} · KR ${d.globalCutoffs.kr?.gmCutoffLp || 1378} · NA ${d.globalCutoffs.na?.gmCutoffLp || 1378} LP
          </span>
        </div>
      </div>
    ` : `
      <div class="ldr-cutoff-grid">
        <div class="ldr-cutoff-card">
          <span class="mono" style="font-size:0.75rem; font-weight:800; color:#cbd5e1;">CHALLENGER CUT-OFF</span>
          <div style="display:flex; align-items:center; gap:10px;">
            <img src="https://opgg-static.akamaized.net/images/medals_new/challenger.png" alt="Challenger" style="filter:drop-shadow(0 0 8px rgba(250,204,21,0.45));" />
            <strong class="mono" style="font-size:1.18rem; color:#facc15;">${d.cutoffs.challCutoffLp} <span style="font-size:0.74rem; opacity:0.82;">LP</span></strong>
          </div>
        </div>
        <div class="ldr-cutoff-card">
          <span class="mono" style="font-size:0.75rem; font-weight:800; color:#cbd5e1;">GRANDMASTER CUT-OFF</span>
          <div style="display:flex; align-items:center; gap:10px;">
            <img src="https://opgg-static.akamaized.net/images/medals_new/grandmaster.png" alt="GM" style="filter:drop-shadow(0 0 8px rgba(248,113,113,0.45));" />
            <strong class="mono" style="font-size:1.18rem; color:#f87171;">${d.cutoffs.gmCutoffLp} <span style="font-size:0.74rem; opacity:0.82;">LP</span></strong>
          </div>
        </div>
      </div>
    `
  ) : '';

  const top3 = allPlayers.slice(0, 3);
  const rest = allPlayers.slice(3);

  const podiumHtml = `
    <div class="ldr-podium-grid">
      ${top3.map((p, idx) => {
        const pos = idx + 1;
        const posColor = pos === 1 ? '#fbbf24' : pos === 2 ? '#93c5fd' : '#fb923c';
        const nameCls = p.creator ? creatorTextCls(p.creator) : '';
        const tierCol = getTierColor(p.tier, p.tierColor);
        if (isOtp) {
          return `
            <div class="ldr-podium-card pos-${pos}" data-ldr-open-prof="${esc(p.riotId)}" data-ldr-reg="${esc(p.regionCode)}" data-ldr-icon="${esc(p.profileIcon)}" data-ldr-tier="${esc(p.tierEs)}">
              <div class="ldr-podium-head">
                <div style="display:flex; align-items:center; gap:7px; min-width:0;">
                  <strong class="mono" style="font-size:1.25rem; color:${posColor};">${p.rank}</strong>
                  <span class="ldr-srv-badge mono">${esc(p.server)}</span>
                  <div class="ldr-podium-id">
                    <img class="ldr-podium-avatar" src="${esc(p.profileIcon || 'https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg')}" alt="" />
                    <div style="min-width:0;">
                      <div class="${nameCls}" style="font-size:0.9rem; font-weight:800; color:#f8fafc; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(p.gameName)}</div>
                      <div class="mono" style="font-size:0.68rem; color:#64748b;">#${esc(p.tagLine)}</div>
                    </div>
                  </div>
                </div>
                ${p.champion ? `
                  <div class="ldr-otp-champ-box" title="${esc(p.champion.name)} · ${p.playRate}% de sus partidas">
                    <img src="${esc(p.champion.icon)}" alt="${esc(p.champion.name)}" />
                    <span class="ldr-otp-play-tag mono">${p.playRate}%</span>
                  </div>
                ` : ''}
              </div>

              <div class="ldr-podium-lp">
                <div class="ldr-podium-lp-main mono" style="color:${tierCol}; text-shadow:0 0 18px ${tierCol}33;">
                  ${p.tierImage ? `<img src="${esc(p.tierImage)}" alt="${esc(p.tier)}" style="filter:drop-shadow(0 0 10px ${tierCol}55);" />` : ''}
                  <span>${p.lp} <span style="font-size:0.95rem; opacity:0.82;">LP</span></span>
                </div>
                ${ld.sortBy === 'otp_score' ? `<span class="badge badge-gold mono" style="font-size:0.64rem;">⭐ OTP Score ${p.otpScore.toLocaleString('es-ES')}</span>` : ''}
              </div>

              <div class="ldr-podium-foot mono">
                <div class="ldr-champ-minis">
                  ${p.champion ? `<img src="${esc(p.champion.icon)}" title="${esc(p.champion.name)}" />` : ''}
                  ${(p.otherChampions || []).slice(0, 2).map(oc => `<img src="${esc(oc.icon)}" title="${esc(oc.name)} (${oc.play}p)" style="opacity:0.75;" />`).join('')}
                </div>
                <div style="text-align:center;"><strong style="color:#60a5fa;">${p.kda}</strong><div style="font-size:0.6rem;color:#64748b;">KDA</div></div>
                <div style="text-align:center;"><strong style="color:${p.champWinRate >= 55 ? '#34d399' : '#f1f5f9'};">${p.champWinRate}%</strong><div style="font-size:0.6rem;color:#64748b;">WR</div></div>
                <div style="text-align:right;"><strong>${p.champPlay}</strong><div style="font-size:0.6rem;color:#64748b;">partidas</div></div>
              </div>
            </div>
          `;
        }
        return `
          <div class="ldr-podium-card pos-${pos}" data-ldr-open-prof="${esc(p.riotId)}" data-ldr-reg="${esc(p.regionCode)}" data-ldr-icon="${esc(p.profileIcon)}" data-ldr-tier="${esc(p.tierEs)}">
            <div class="ldr-podium-head">
              <div style="display:flex; align-items:center; gap:9px; min-width:0;">
                <strong class="mono" style="font-size:1.3rem; color:${posColor};">${p.rank}</strong>
                <div class="ldr-podium-id">
                  <img class="ldr-podium-avatar" src="${esc(p.profileIcon || 'https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg')}" alt="" />
                  <div style="min-width:0;">
                    <div style="display:flex; align-items:center; gap:5px;">
                      <span class="${nameCls}" style="font-size:0.92rem; font-weight:800; color:#f8fafc; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(p.gameName)}</span>
                      ${activeReg === 'global' ? `<span class="ldr-srv-badge mono">${esc(p.server)}</span>` : ''}
                    </div>
                    <div class="mono" style="font-size:0.68rem; color:#64748b;">#${esc(p.tagLine)}${p.proTeam?.acronym ? ` · <strong style="color:#fbbf24;">${esc(p.proTeam.acronym)}</strong>` : ''}</div>
                  </div>
                </div>
              </div>
              <div class="mono" style="text-align:right; flex-shrink:0;">
                <div style="font-size:0.72rem; font-weight:800; color:#cbd5e1;">${esc(p.mainRole)}</div>
                <div style="font-size:0.64rem; color:#64748b;">${p.rolePct}%</div>
              </div>
            </div>

            <div class="ldr-podium-lp">
              <div class="ldr-podium-lp-main mono" style="color:${tierCol}; text-shadow:0 0 18px ${tierCol}33;">
                ${p.tierImage ? `<img src="${esc(p.tierImage)}" alt="${esc(p.tier)}" style="filter:drop-shadow(0 0 10px ${tierCol}55);" />` : ''}
                <span>${p.lp} <span style="font-size:0.95rem; opacity:0.82;">LP</span></span>
              </div>
              <div class="mono" style="font-size:0.76rem; color:#94a3b8;">
                <strong>${p.wins}W</strong> - <strong>${p.losses}L</strong> (${p.winRate}%)
              </div>
            </div>

            <div class="ldr-podium-foot mono">
              <div><strong style="font-size:0.86rem;color:#f1f5f9;">${p.totalGames}</strong><div style="font-size:0.6rem;color:#64748b;">partidas</div></div>
              <div class="ldr-champ-minis">
                ${(p.topChampions || []).map(c => `<img src="${esc(c.icon)}" title="${esc(c.name)} (${c.play}p · ${c.winRate}% WR)" />`).join('')}
              </div>
              <div style="text-align:right;"><strong style="font-size:0.86rem;color:#60a5fa;">${p.kda}</strong><div style="font-size:0.6rem;color:#64748b;">kda</div></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  const tableHtml = rest.length ? `
    <div class="ldr-table">
      ${isOtp ? `
        <div class="ldr-table-head is-otp">
          <span>#</span>
          <span>Región</span>
          <span>Jugador</span>
          <span>Rango</span>
          <span>Campeón · Uso</span>
          <span class="ldr-hide-sm" style="text-align:center;">Partidas</span>
          <span style="text-align:center;">KDA</span>
          <span style="text-align:right;">WR</span>
        </div>
        ${rest.map(p => {
          const nameCls = p.creator ? creatorTextCls(p.creator) : '';
          const tierCol = getTierColor(p.tier, p.tierColor);
          return `
            <div class="ldr-row is-otp" data-ldr-open-prof="${esc(p.riotId)}" data-ldr-reg="${esc(p.regionCode)}" data-ldr-icon="${esc(p.profileIcon)}" data-ldr-tier="${esc(p.tierEs)}">
              <strong class="mono" style="color:#94a3b8;">${p.rank}</strong>
              <span class="ldr-srv-badge mono">${esc(p.server)}</span>
              <div style="display:flex; align-items:center; gap:9px; min-width:0;">
                <img src="${esc(p.profileIcon || 'https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg')}" style="width:32px; height:32px; border-radius:7px; flex-shrink:0;" alt="" loading="lazy" />
                <div style="min-width:0;">
                  <div class="${nameCls}" style="font-size:0.84rem; font-weight:800; color:#f1f5f9; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(p.gameName)}</div>
                  <div class="mono" style="font-size:0.66rem; color:#64748b;">#${esc(p.tagLine)}</div>
                </div>
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                ${p.tierImage ? `<img class="ldr-row-medal" src="${esc(p.tierImage)}" style="filter:drop-shadow(0 0 6px ${tierCol}44);" alt="${esc(p.tier)}" />` : ''}
                <strong class="mono" style="font-size:0.94rem; font-weight:900; color:${tierCol};">${p.lp} <span style="font-size:0.72rem; opacity:0.8;">LP</span></strong>
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                ${p.champion ? `<img src="${esc(p.champion.icon)}" style="width:28px; height:28px; border-radius:6px;" title="${esc(p.champion.name)}" loading="lazy" />` : ''}
                <div>
                  <div class="mono" style="font-size:0.82rem; font-weight:800; color:#f8fafc;">${p.playRate}%</div>
                  <div style="font-size:0.62rem; color:#64748b;">${ld.sortBy === 'otp_score' ? `⭐ ${p.otpScore.toLocaleString('es-ES')}` : 'play rate'}</div>
                </div>
              </div>
              <div class="mono ldr-hide-sm" style="text-align:center;">
                <div style="font-size:0.82rem; font-weight:800;">${p.champPlay}</div>
                <div style="font-size:0.6rem; color:#64748b;">partidas</div>
              </div>
              <div class="mono" style="text-align:center;">
                <div style="font-size:0.82rem; font-weight:800; color:#60a5fa;">${p.kda}</div>
                <div style="font-size:0.6rem; color:#64748b;">KDA</div>
              </div>
              <div class="mono" style="text-align:right;">
                <div style="font-size:0.84rem; font-weight:800; color:${p.champWinRate >= 55 ? '#34d399' : '#f1f5f9'};">${p.champWinRate}%</div>
                <div style="font-size:0.6rem; color:#64748b;">WR</div>
              </div>
            </div>
          `;
        }).join('')}
      ` : `
        <div class="ldr-table-head">
          <span>#</span>
          <span>Jugador</span>
          <span class="ldr-hide-sm" style="text-align:center;">Rol</span>
          <span>Rango</span>
          <span class="ldr-hide-sm">Winrate</span>
          <span style="text-align:center;">KDA</span>
          <span class="ldr-hide-sm" style="text-align:right;">Mejores campeones</span>
        </div>
        ${rest.map(p => {
          const nameCls = p.creator ? creatorTextCls(p.creator) : '';
          const tierCol = getTierColor(p.tier, p.tierColor);
          return `
            <div class="ldr-row" data-ldr-open-prof="${esc(p.riotId)}" data-ldr-reg="${esc(p.regionCode)}" data-ldr-icon="${esc(p.profileIcon)}" data-ldr-tier="${esc(p.tierEs)}">
              <strong class="mono" style="color:#94a3b8;">${p.rank}</strong>
              <div style="display:flex; align-items:center; gap:9px; min-width:0;">
                <img src="${esc(p.profileIcon || 'https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg')}" style="width:32px; height:32px; border-radius:7px; flex-shrink:0;" alt="" loading="lazy" />
                <div style="min-width:0;">
                  <div style="display:flex; align-items:center; gap:5px;">
                    <span class="${nameCls}" style="font-size:0.84rem; font-weight:800; color:#f1f5f9; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(p.gameName)}</span>
                    ${activeReg === 'global' ? `<span class="ldr-srv-badge mono">${esc(p.server)}</span>` : ''}
                  </div>
                  <div class="mono" style="font-size:0.65rem; color:#64748b;">#${esc(p.tagLine)}${p.proTeam?.acronym ? ` · <strong style="color:#fbbf24;">${esc(p.proTeam.acronym)}</strong>` : ''}</div>
                </div>
              </div>
              <div class="mono ldr-hide-sm" style="text-align:center;">
                <div style="font-size:0.74rem; font-weight:800; color:#cbd5e1;">${esc(p.mainRole)}</div>
                <div style="font-size:0.62rem; color:#64748b;">${p.rolePct}%</div>
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                ${p.tierImage ? `<img class="ldr-row-medal" src="${esc(p.tierImage)}" style="filter:drop-shadow(0 0 6px ${tierCol}44);" alt="${esc(p.tier)}" />` : ''}
                <strong class="mono" style="font-size:0.94rem; font-weight:900; color:${tierCol};">${p.lp} <span style="font-size:0.72rem; opacity:0.8;">LP</span></strong>
              </div>
              <div class="ldr-wr-wrap ldr-hide-sm">
                <div class="ldr-wr-track">
                  <div class="ldr-wr-fill" style="width:${Math.min(100, Math.max(0, p.winRate))}%;"></div>
                  <span class="ldr-wr-text mono">${p.wins}W - ${p.losses}L</span>
                </div>
                <span class="ldr-wr-pct mono">${p.winRate}%</span>
              </div>
              <div class="mono" style="text-align:center; font-size:0.84rem; font-weight:800; color:#cbd5e1;">${p.kda}</div>
              <div class="ldr-champ-minis ldr-hide-sm" style="justify-content:flex-end;">
                ${(p.topChampions || []).map(c => `<img src="${esc(c.icon)}" title="${esc(c.name)} (${c.play}p · ${c.winRate}% WR)" loading="lazy" />`).join('')}
              </div>
            </div>
          `;
        }).join('')}
      `}
    </div>
  ` : '';

  return `${cutoffsHtml}${podiumHtml}${tableHtml}`;
}

function bindLadderRowEvents(container) {
  if (!container) return;
  container.querySelectorAll('[data-ldr-open-prof]').forEach(el => {
    el.addEventListener('mouseenter', () => {
      prefetchSummonerProfile(el.dataset.ldrOpenProf, el.dataset.ldrReg);
    });
    el.addEventListener('click', () => {
      switchTab('kpis');
      openSummonerProfile(el.dataset.ldrOpenProf, el.dataset.ldrReg, {
        icon: el.dataset.ldrIcon || '',
        tierLabel: el.dataset.ldrTier || ''
      });
    });
  });
}

function updateLadderBodyOnly() {
  const body = document.getElementById('ldrContentBody');
  if (!body) return;
  body.innerHTML = renderLadderPodiumAndTableHtml();
  bindLadderRowEvents(body);
}

function renderLadderTab() {
  const root = document.getElementById('ladderRoot');
  if (!root) return;
  const ld = state.ladder;
  const d = ld.data;
  const isOtp = ld.tab === 'otps';
  const activeReg = getLdrActiveRegion();
  const roleShares = d?.roleShares || {};
  const allChamps = state.staticData?.allChampions || [];
  const selectedChampEntry = ld.champion ? findCatalogChampEntry(ld.champion) : null;

  root.innerHTML = `
    <div class="ldr-hero-card">
      <div class="ldr-hero-top">
        <div style="max-width:740px;">
          <h2 style="font-size:1.35rem; font-weight:800; color:#fff; margin-bottom:5px; display:flex; align-items:center; gap:9px;">
            <span style="color:${isOtp ? '#38bdf8' : '#fbbf24'}; display:inline-flex;">${uiIcon(isOtp ? 'diamond' : 'trophy', 21)}</span>
            <span>${isOtp ? 'Ránking de OTPs' : 'Ránking SoloQ'}</span>
          </h2>
          ${isOtp ? `
            <ul style="padding-left:18px; font-size:0.78rem; color:#94a3b8; line-height:1.45;">
              <li>Un OTP es un jugador que ha jugado con el mismo campeón más del 50% del tiempo (Diamante+ con ≥10 partidas).</li>
              <li>El modo <strong>Rango</strong> ordena por Elo/LP puro; <strong>Puntuación OTP</strong> premia además el % de dedicación y el volumen de partidas.</li>
            </ul>
          ` : `
            <p style="font-size:0.8rem; color:#94a3b8; line-height:1.45;">
              Explora los mejores jugadores Challenger y Grandmaster por región o en el ránking Global, sus campeones principales, winrates, KDA y roles. Haz clic en cualquier jugador para abrir su perfil dentro de la app.
            </p>
          `}
        </div>
        <img src="https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${isOtp ? 'Annie' : 'Orianna'}.png" style="width:60px; height:60px; border-radius:12px; border:1px solid rgba(255,255,255,0.16);" alt="" />
      </div>

      <div class="ldr-subtabs">
        <button type="button" class="ldr-subtab ${!isOtp ? 'active' : ''}" data-ldr-subtab="soloq">SoloQ</button>
        <button type="button" class="ldr-subtab ${isOtp ? 'active' : ''}" data-ldr-subtab="otps">OTPs</button>
      </div>
    </div>

    <div class="ldr-controls-bar">
      <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
        ${['ALL', 'TOP', 'JGL', 'MID', 'ADC', 'SUP'].map(r => `
          <button type="button" class="ldr-role-btn ${ld.role === r ? 'active' : ''}" data-ldr-role="${r}">
            <span>${r === 'ALL' ? 'TODO' : r}</span>
            ${!isOtp && r !== 'ALL' && roleShares[r] != null ? `<span class="mono" style="font-size:0.58rem; opacity:0.72;">${roleShares[r]}%</span>` : ''}
          </button>
        `).join('')}
      </div>

      <div style="display:flex; align-items:center; gap:8px; flex:1; justify-content:center; min-width:220px; max-width:440px;">
        ${isOtp ? `
          <div class="ldr-champ-picker-anchor" style="display:flex; gap:6px; align-items:center; width:100%;">
            <button type="button" id="ldrChampPickBtn" class="btn" style="flex:1; justify-content:space-between; padding:6px 10px;">
              <span style="display:flex; align-items:center; gap:7px;">
                ${selectedChampEntry ? `<img src="${esc(selectedChampEntry.icon)}" style="width:20px; height:20px; border-radius:4px;" alt="" />` : `<span style="color:var(--text-muted); display:inline-flex;">${uiIcon('search', 14)}</span>`}
                <span>${esc(selectedChampEntry ? selectedChampEntry.name : 'Todos los campeones (OTPs)')}</span>
              </span>
              <span style="color:#64748b;">▾</span>
            </button>
            ${ld.champion ? `<button type="button" id="ldrChampClearBtn" class="btn btn-xs btn-icon">${uiIcon('x', 12)}</button>` : ''}
            ${ld.pickerOpen ? `
              <div class="mu-champ-popover" style="left:0; right:auto;">
                <input id="ldrPopSearchInput" type="text" class="input-dark" placeholder="Busca un campeón..." value="${esc(ld.pickerQuery)}" style="width:100%; font-size:0.78rem;" />
                <div class="mu-pop-grid" id="ldrPopGrid">
                  <div class="mu-pop-item" data-ldr-pick-champ="">
                    <div style="width:34px; height:34px; border-radius:6px; background:#111827; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:0.65rem; color:#94a3b8; border:1px solid rgba(255,255,255,0.14);">ALL</div>
                    <span>Todos</span>
                  </div>
                  ${allChamps.filter(c => !ld.pickerQuery || c.name.toLowerCase().includes(ld.pickerQuery.toLowerCase()) || c.ddKey.toLowerCase().includes(ld.pickerQuery.toLowerCase())).slice(0, 72).map(ch => `
                    <div class="mu-pop-item" data-ldr-pick-champ="${esc(ch.ddKey)}">
                      <img src="${esc(ch.icon)}" alt="${esc(ch.name)}" loading="lazy" />
                      <span>${esc(ch.name)}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        ` : ''}
        <input id="ldrSearchInput" type="text" class="input-dark" placeholder="${isOtp ? 'Filtrar jugador...' : 'Filtrar jugador, equipo o campeón...'}" value="${esc(ld.search)}" style="width:100%; font-size:0.78rem; padding:6px 10px;" />
      </div>

      <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
        <select id="ldrRegionSel" class="select-dark compact-select mono" style="font-size:0.74rem;">
          ${LDR_REGIONS.map(r => `<option value="${r.id}" ${activeReg === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
        </select>

        ${isOtp ? `
          <div class="seg" title="Rango ordena por LP/Elo; Puntuación OTP combina LP + % play rate + volumen de partidas">
            <button type="button" class="seg-btn ${ld.sortBy === 'rank' ? 'active' : ''}" data-ldr-sort="rank">Rango</button>
            <button type="button" class="seg-btn ${ld.sortBy === 'otp_score' ? 'active' : ''}" data-ldr-sort="otp_score">Puntuación OTP</button>
          </div>
        ` : `
          <div class="seg">
            <button type="button" class="seg-btn ${!ld.proOnly ? 'active' : ''}" data-ldr-pro="0">Todos</button>
            <button type="button" class="seg-btn ${ld.proOnly ? 'active' : ''}" data-ldr-pro="1">${uiIcon('trophy', 12)} Pro / Stream</button>
          </div>
        `}

        <button type="button" class="btn btn-xs btn-icon" id="ldrRefreshBtn" title="Actualizar clasificación en vivo">${uiIcon('refresh', 13)}</button>
      </div>
    </div>

    <div id="ldrContentBody" style="display:flex; flex-direction:column; gap:12px;">
      ${renderLadderPodiumAndTableHtml()}
    </div>
  `;

  bindLadderRowEvents(document.getElementById('ldrContentBody'));

  root.querySelectorAll('[data-ldr-subtab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.ldrSubtab;
      if (ld.tab === next) return;
      ld.tab = next;
      ld.pickerOpen = false;
      loadLadderData(false);
    });
  });

  root.querySelectorAll('[data-ldr-role]').forEach(btn => {
    btn.addEventListener('click', () => {
      ld.role = btn.dataset.ldrRole || 'ALL';
      loadLadderData(false);
    });
  });

  document.getElementById('ldrRegionSel')?.addEventListener('change', (e) => {
    setLdrActiveRegion(e.target.value || 'euw');
    loadLadderData(false);
  });

  root.querySelectorAll('[data-ldr-pro]').forEach(btn => {
    btn.addEventListener('click', () => {
      ld.proOnly = btn.dataset.ldrPro === '1';
      loadLadderData(false);
    });
  });

  root.querySelectorAll('[data-ldr-sort]').forEach(btn => {
    btn.addEventListener('click', () => {
      ld.sortBy = btn.dataset.ldrSort || 'rank';
      loadLadderData(false);
    });
  });

  document.getElementById('ldrRefreshBtn')?.addEventListener('click', () => loadLadderData(true));

  const srchInp = document.getElementById('ldrSearchInput');
  let ldrFilterTimer = null;
  srchInp?.addEventListener('input', (e) => {
    ld.search = e.target.value || '';
    clearTimeout(ldrFilterTimer);
    ldrFilterTimer = setTimeout(() => updateLadderBodyOnly(), 45);
  });

  document.getElementById('ldrChampPickBtn')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    ld.pickerOpen = !ld.pickerOpen;
    ld.pickerQuery = '';
    renderLadderTab();
    document.getElementById('ldrPopSearchInput')?.focus();
  });
  document.getElementById('ldrChampClearBtn')?.addEventListener('click', () => {
    ld.champion = '';
    loadLadderData(false);
  });
  document.getElementById('ldrPopSearchInput')?.addEventListener('input', (e) => {
    ld.pickerQuery = e.target.value || '';
    const grid = document.getElementById('ldrPopGrid');
    if (!grid) return;
    const q = ld.pickerQuery.toLowerCase().trim();
    const list = allChamps.filter(c => !q || c.name.toLowerCase().includes(q) || c.ddKey.toLowerCase().includes(q));
    grid.innerHTML = `<div class="mu-pop-item" data-ldr-pick-champ=""><div style="width:34px; height:34px; border-radius:6px; background:#111827; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:0.65rem; color:#94a3b8; border:1px solid rgba(255,255,255,0.14);">ALL</div><span>Todos</span></div>${list.slice(0, 72).map(ch => `<div class="mu-pop-item" data-ldr-pick-champ="${esc(ch.ddKey)}"><img src="${esc(ch.icon)}" alt="${esc(ch.name)}" loading="lazy" /><span>${esc(ch.name)}</span></div>`).join('')}`;
    grid.querySelectorAll('[data-ldr-pick-champ]').forEach(it => {
      it.addEventListener('click', () => {
        ld.champion = it.dataset.ldrPickChamp || '';
        ld.pickerOpen = false;
        loadLadderData(false);
      });
    });
  });
  root.querySelectorAll('[data-ldr-pick-champ]').forEach(it => {
    it.addEventListener('click', () => {
      ld.champion = it.dataset.ldrPickChamp || '';
      ld.pickerOpen = false;
      loadLadderData(false);
    });
  });
}

// Shared duration formatter (used by Music Player)
function fmtRecDur(sec = 0) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
    : `${m}:${String(r).padStart(2, '0')}`;
}

// ==================== TAB 4D: IN-APP YOUTUBE / YOUTUBE MUSIC PLAYER (ZERO EXTERNAL BROWSER) ====================
const BUILTIN_MUSIC_LISTS = [
  { id: 'lol_ranked', name: 'Best Music For Playing LoL Ranked', listId: 'PL3aaaXyZouRle9_spIY_EUU7RCrUjDpa6', icon: 'trophy', builtin: true },
  { id: 'preset_phonk', name: 'Phonk & Tryhard SoloQ Mix', query: 'Best Gaming Phonk Drift Workout Mix', icon: 'bolt', builtin: true },
  { id: 'preset_lol_ost', name: 'League of Legends Worlds & Anthems', query: 'League of Legends Worlds Anthems Playlist', icon: 'swords', builtin: true },
  { id: 'preset_lofi', name: 'Lofi Hip Hop Beats Chill', query: 'lofi hip hop radio beats chill study', icon: 'headphones', builtin: true }
];

function loadSavedMusicPlaylists() {
  try {
    const raw = localStorage.getItem('mavaMusicSavedPlaylistsV2');
    if (raw) {
      const custom = JSON.parse(raw);
      if (Array.isArray(custom)) return [...custom, ...BUILTIN_MUSIC_LISTS];
    }
  } catch {}
  return [...BUILTIN_MUSIC_LISTS];
}

function persistCustomMusicPlaylist(entry) {
  try {
    const raw = localStorage.getItem('mavaMusicSavedPlaylistsV2');
    const cur = raw ? JSON.parse(raw) : [];
    const filtered = (Array.isArray(cur) ? cur : []).filter(x => x.id !== entry.id);
    filtered.unshift(entry);
    localStorage.setItem('mavaMusicSavedPlaylistsV2', JSON.stringify(filtered.slice(0, 30)));
  } catch {}
}

function removeCustomMusicPlaylist(id) {
  try {
    const raw = localStorage.getItem('mavaMusicSavedPlaylistsV2');
    const cur = raw ? JSON.parse(raw) : [];
    localStorage.setItem('mavaMusicSavedPlaylistsV2', JSON.stringify((Array.isArray(cur) ? cur : []).filter(x => x.id !== id)));
  } catch {}
}

function bindYtmDesktopBridge() {
  if (state.music.bridgeBound) return;
  state.music.bridgeBound = true;
  if (window.mavaDesktop?.onMusicHotkey) {
    window.mavaDesktop.onMusicHotkey(act => {
      if (act === 'playPause') toggleMusicPlayPause();
      else if (act === 'next') playNextMusicTrack();
      else if (act === 'prev') playPrevMusicTrack();
    });
  }
  window.mavaDesktop?.musicGetConfig?.().then(cfg => {
    if (cfg) {
      state.music.config = cfg;
      if (state.selectedTab === 'music') renderMusicTab();
    }
  }).catch(() => {});
}

function ensureYtIframeApi() {
  if (window.YT?.Player) return Promise.resolve();
  if (state.music.apiLoadingPromise) return state.music.apiLoadingPromise;
  state.music.apiLoadingPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') try { prevReady(); } catch {}
      resolve();
    };
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => reject(new Error('No se pudo cargar YouTube Player API'));
      document.head.appendChild(s);
    }
    setTimeout(() => {
      if (window.YT?.Player) resolve();
    }, 5000);
  });
  return state.music.apiLoadingPromise;
}

async function ensureMusicPlayerInstance(initialVideoId = '') {
  await ensureYtIframeApi();
  if (state.music.player && state.music.playerReady) return state.music.player;
  if (state.music.playerCreatingPromise) return state.music.playerCreatingPromise;
  state.music.playerCreatingPromise = new Promise(resolve => {
    const mountEl = document.getElementById('ytGlobalPlayerMount');
    if (!mountEl) {
      state.music.playerCreatingPromise = null;
      return resolve(null);
    }
    let settled = false;
    const finish = p => {
      if (settled) return;
      settled = true;
      state.music.playerCreatingPromise = null;
      resolve(p);
    };
    const safetyTimer = setTimeout(() => finish(state.music.player), 8000);
    state.music.player = new YT.Player('ytGlobalPlayerMount', {
      width: 240,
      height: 200,
      host: 'https://www.youtube.com',
      videoId: initialVideoId || undefined,
      playerVars: {
        autoplay: 1,
        controls: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        origin: location.origin
      },
      events: {
        onReady: ev => {
          clearTimeout(safetyTimer);
          state.music.playerReady = true;
          try {
            const ifr = ev.target.getIframe?.();
            if (ifr) {
              ifr.referrerPolicy = 'strict-origin-when-cross-origin';
              ifr.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
            }
            ev.target.setVolume(state.music.volume);
            if (state.music.muted) ev.target.mute();
          } catch {}
          startMusicTickLoop();
          finish(ev.target);
        },
        onStateChange: ev => {
          const stCode = ev.data;
          if (stCode === YT.PlayerState.PLAYING) {
            state.music.playing = true;
            state.music.duration = Math.round(ev.target.getDuration() || state.music.activeTrack?.durationSec || 0);
            state.music.statusNote = '';
            state.music.fallbackRetries = 0;
            state.music.fallbackSourceTrack = null;
            syncMusicOverlaySnapshot();
            updateMusicLiveDom();
          } else if (stCode === YT.PlayerState.PAUSED) {
            state.music.playing = false;
            syncMusicOverlaySnapshot();
            updateMusicLiveDom();
          } else if (stCode === YT.PlayerState.ENDED) {
            handleMusicTrackEnded();
          }
        },
        onError: ev => {
          if (!state.music.playerReady) {
            clearTimeout(safetyTimer);
            state.music.playerReady = true;
            finish(state.music.player);
          }
          handleMusicEmbedError(ev.data);
        }
      }
    });
  });
  return state.music.playerCreatingPromise;
}

function startMusicTickLoop() {
  if (state.music.tickTimer) return;
  state.music.tickTimer = setInterval(() => {
    const p = state.music.player;
    if (!p || !state.music.playerReady || !state.music.playing) return;
    try {
      state.music.currentTime = Math.round(p.getCurrentTime() || 0);
      const d = Math.round(p.getDuration() || 0);
      if (d > 0) state.music.duration = d;
      updateMusicLiveDom();
    } catch {}
  }, 500);
}

function syncMusicOverlaySnapshot() {
  const tr = state.music.activeTrack;
  window.mavaDesktop?.syncMusicState?.({
    title: tr?.title || '',
    artist: tr?.artist || '',
    artwork: tr?.thumb || '',
    playing: Boolean(state.music.playing)
  });
}

async function handleMusicEmbedError(code) {
  const m = state.music;
  const tr = m.activeTrack;
  const sourceTr = m.fallbackSourceTrack || tr;
  if (tr?.id) m.fallbackTriedIds.add(tr.id);

  const isLoopbackIp = location.hostname === '127.0.0.1' && !window.mavaDesktop?.isDesktop;
  const localhostHint = isLoopbackIp
    ? ` (Abre http://localhost:${location.port || 4173} para evitar Error 150 de 127.0.0.1)`
    : '';

  if (sourceTr && !m.fallbackSourceTrack) {
    m.fallbackSourceTrack = sourceTr;
    m.fallbackRetries = 0;
  }

  if (sourceTr && m.fallbackRetries < 2) {
    m.fallbackRetries += 1;
    m.statusNote = `Error ${code} en "${sourceTr.title}" — buscando versión compatible...${localhostHint}`;
    updateMusicLiveDom();
    try {
      const qs = new URLSearchParams({
        videoId: sourceTr.id,
        title: sourceTr.title || '',
        artist: sourceTr.artist || '',
        exclude: [...m.fallbackTriedIds].slice(-30).join(',')
      });
      const res = await fetch(`/api/music/resolve-playable?${qs.toString()}`).then(r => r.json());
      if (res?.ok && res.item && !m.fallbackTriedIds.has(res.item.id)) {
        const replaceIdx = m.queueIndex >= 0 && m.queue[m.queueIndex]?.id === tr?.id ? m.queueIndex : -1;
        m.statusNote = `Reproduciendo versión compatible: ${res.item.title}`;
        await playMusicTrackObject(res.item, false, { replaceIndex, keepFallbackSource: true });
        return;
      }
    } catch {}
  }

  m.fallbackRetries = 0;
  m.fallbackSourceTrack = null;
  const hasPlayableRemaining = m.queue.some(q => q?.id && !m.fallbackTriedIds.has(q.id));
  if (hasPlayableRemaining && m.queue.length > 1) {
    m.statusNote = `Pista bloqueada (Error ${code}) — saltando a la siguiente disponible...${localhostHint}`;
    updateMusicLiveDom();
    await playNextMusicTrack({ skipTriedIds: true });
    return;
  }

  m.playing = false;
  m.statusNote = `YouTube bloqueó este tema (Error ${code}).${localhostHint || ' Prueba otra canción o versión.'}`;
  syncMusicOverlaySnapshot();
  updateMusicLiveDom();
}

async function handleMusicTrackEnded() {
  const m = state.music;
  if (m.repeat === 'track' && m.activeTrack) {
    try {
      m.player?.seekTo(0, true);
      m.player?.playVideo();
      return;
    } catch {}
  }
  await playNextMusicTrack();
}

async function playMusicTrackObject(track, populateRadio = true, opts = {}) {
  if (!track?.id) return;
  const m = state.music;
  if (!opts.keepFallbackSource) {
    m.fallbackSourceTrack = null;
    m.fallbackRetries = 0;
  }
  m.activeTrack = track;
  m.pendingTrackId = track.id;
  m.currentTime = 0;
  m.duration = track.durationSec || 0;
  m.playing = true;

  if (typeof opts.replaceIndex === 'number' && opts.replaceIndex >= 0 && opts.replaceIndex < m.queue.length) {
    m.queue[opts.replaceIndex] = track;
    m.queueIndex = opts.replaceIndex;
  } else {
    let idx = m.queue.findIndex(x => x.id === track.id);
    if (idx === -1) {
      m.queue.unshift(track);
      idx = 0;
    }
    m.queueIndex = idx;
  }

  const wasAlreadyReady = Boolean(m.player && m.playerReady);
  syncMusicOverlaySnapshot();
  updateMusicLiveDom();
  syncMusicPlayerHostLayout();
  const p = await ensureMusicPlayerInstance(track.id);
  if (p && m.playerReady && m.pendingTrackId === track.id && (wasAlreadyReady || p.getVideoData?.()?.video_id !== track.id)) {
    try { p.loadVideoById(track.id); } catch {}
  }

  syncMusicOverlaySnapshot();
  updateMusicLiveDom();
  syncMusicPlayerHostLayout();
  if (state.selectedTab === 'music') renderMusicListsDom();

  if (populateRadio && m.autoRadio && m.queue.length - m.queueIndex <= 2) {
    fetch(`/api/music/radio?videoId=${encodeURIComponent(track.id)}`)
      .then(r => r.json())
      .then(d => {
        const seen = new Set(m.queue.map(x => x.id));
        const added = (d.items || []).filter(x => !seen.has(x.id));
        if (added.length) {
          m.queue.push(...added);
          if (state.selectedTab === 'music') renderMusicListsDom();
        }
      }).catch(() => {});
  }
}

function toggleMusicPlayPause() {
  const p = state.music.player;
  if (!p || !state.music.playerReady) {
    if (state.music.queue.length) {
      playMusicTrackObject(state.music.queue[Math.max(0, state.music.queueIndex)], false);
    }
    return;
  }
  try {
    if (state.music.playing) p.pauseVideo();
    else p.playVideo();
  } catch {}
}

async function playNextMusicTrack(opts = {}) {
  const m = state.music;
  if (!m.queue.length) return;
  let nextIdx = m.queueIndex + 1;
  if (opts.skipTriedIds) {
    const startIdx = m.queueIndex;
    let candidateIdx = -1;
    for (let step = 1; step <= m.queue.length; step++) {
      const idx = (startIdx + step) % m.queue.length;
      if (!m.fallbackTriedIds.has(m.queue[idx]?.id)) {
        candidateIdx = idx;
        break;
      }
    }
    if (candidateIdx === -1) {
      m.playing = false;
      updateMusicLiveDom();
      return;
    }
    nextIdx = candidateIdx;
  } else if (m.shuffle && m.queue.length > 2) {
    do {
      nextIdx = Math.floor(Math.random() * m.queue.length);
    } while (nextIdx === m.queueIndex);
  }
  if (nextIdx >= m.queue.length) {
    if (m.autoRadio && m.activeTrack?.id) {
      try {
        const d = await fetch(`/api/music/radio?videoId=${encodeURIComponent(m.activeTrack.id)}`).then(r => r.json());
        const seen = new Set(m.queue.map(x => x.id));
        const added = (d.items || []).filter(x => !seen.has(x.id));
        if (added.length) {
          m.queue.push(...added);
          nextIdx = m.queueIndex + 1;
        }
      } catch {}
    }
    if (nextIdx >= m.queue.length) {
      if (m.repeat === 'list') nextIdx = 0;
      else {
        m.playing = false;
        updateMusicLiveDom();
        return;
      }
    }
  }
  m.queueIndex = nextIdx;
  await playMusicTrackObject(m.queue[nextIdx], true);
}

async function playPrevMusicTrack() {
  const m = state.music;
  if (m.currentTime > 4 && m.playerReady) {
    try { m.player.seekTo(0, true); return; } catch {}
  }
  if (!m.queue.length) return;
  const prevIdx = m.queueIndex > 0 ? m.queueIndex - 1 : (m.queue.length - 1);
  m.queueIndex = prevIdx;
  await playMusicTrackObject(m.queue[prevIdx], false);
}

function setMusicVolume(vol) {
  const v = Math.max(0, Math.min(100, Number(vol ?? 75)));
  state.music.volume = v;
  state.music.muted = v === 0;
  localStorage.setItem('mavaMusicVol', String(v));
  try {
    if (state.music.playerReady && state.music.player) {
      if (v > 0) state.music.player.unMute();
      state.music.player.setVolume(v);
    }
  } catch {}
  updateMusicLiveDom();
}

function toggleMusicMute() {
  state.music.muted = !state.music.muted;
  try {
    if (state.music.playerReady && state.music.player) {
      if (state.music.muted) state.music.player.mute();
      else {
        state.music.player.unMute();
        state.music.player.setVolume(Math.max(15, state.music.volume));
      }
    }
  } catch {}
  updateMusicLiveDom();
}

let _musicLayoutRaf = 0;

function syncMusicPlayerHostLayout() {
  const host = document.getElementById('ytGlobalAudioHost');
  if (!host) return;
  const m = state.music;
  const resetInlinePos = () => {
    host.style.left = '';
    host.style.top = '';
    host.style.width = '';
    host.style.height = '';
    host.style.right = '';
    host.style.bottom = '';
  };

  const hasMediaLoaded = Boolean(m.activeTrack || m.pendingTrackId);
  if (m.playerViewMode === 'video' && state.selectedTab === 'music' && hasMediaLoaded) {
    const slot = document.getElementById('ytmPlayerStageSlot');
    const r = slot && !slot.hidden ? slot.getBoundingClientRect() : null;
    if (r && r.width >= 180 && r.height >= 120 && r.bottom > 48 && r.top < window.innerHeight - 24) {
      host.classList.remove('show-pip');
      host.classList.add('in-stage');
      host.style.left = `${Math.round(r.left)}px`;
      host.style.top = `${Math.round(r.top)}px`;
      host.style.width = `${Math.round(r.width)}px`;
      host.style.height = `${Math.round(r.height)}px`;
      host.style.right = 'auto';
      host.style.bottom = 'auto';
      return;
    }
  }

  resetInlinePos();
  host.classList.remove('in-stage');
  host.classList.toggle('show-pip', m.playerViewMode === 'pip' && hasMediaLoaded);
}

function scheduleMusicLayoutSync() {
  if (state.selectedTab !== 'music' && state.music.playerViewMode !== 'pip') return;
  if (_musicLayoutRaf) return;
  _musicLayoutRaf = requestAnimationFrame(() => {
    _musicLayoutRaf = 0;
    syncMusicPlayerHostLayout();
  });
}

function applyMusicViewMode(mode) {
  const m = state.music;
  const valid = ['video', 'pip', 'audio'].includes(mode) ? mode : 'video';
  m.playerViewMode = valid;
  localStorage.setItem('mavaMusicViewMode', valid);
  const slot = document.getElementById('ytmPlayerStageSlot');
  const art = document.getElementById('ytmHeroArtWrap');
  if (slot) slot.hidden = (valid !== 'video');
  if (art) art.hidden = (valid === 'video');
  document.querySelectorAll('[data-ytm-vmode]').forEach(b => b.classList.toggle('active', b.dataset.ytmVmode === valid));
  syncMusicPlayerHostLayout();
  updateMusicLiveDom();
  requestAnimationFrame(() => syncMusicPlayerHostLayout());
}

function updateMusicLiveDom() {
  const m = state.music;
  const tr = m.activeTrack;
  const pct = m.duration > 0 ? Math.min(100, Math.max(0, (m.currentTime / m.duration) * 100)) : 0;

  // Mini Dock across all tabs
  const dock = document.getElementById('ytmMiniDock');
  if (dock) {
    dock.hidden = !tr;
    if (tr && !dock.dataset.mounted) {
      dock.dataset.mounted = '1';
      dock.innerHTML = `
        <div class="ytm-dock-track" id="ytmDockGoTab" title="Abrir pestaña Música">
          <img id="ytmDockArt" src="" referrerpolicy="no-referrer" alt="" />
          <div style="min-width:0;">
            <div id="ytmDockTitle" style="font-size:0.78rem; font-weight:800; color:#f8fafc; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">—</div>
            <div id="ytmDockArtist" style="font-size:0.66rem; color:#94a3b8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">—</div>
          </div>
        </div>
        <div class="ytm-dock-controls">
          <button type="button" class="btn btn-xs btn-icon" id="ytmDockPrevBtn" title="Anterior (Ctrl+Alt+←)">${uiIcon('prev', 13)}</button>
          <button type="button" class="btn btn-xs btn-icon" id="ytmDockPlayBtn" title="Play/Pausa (Ctrl+Alt+Espacio)">${uiIcon('play', 13)}</button>
          <button type="button" class="btn btn-xs btn-icon" id="ytmDockNextBtn" title="Siguiente (Ctrl+Alt+→)">${uiIcon('next', 13)}</button>
        </div>
        <div class="ytm-dock-prog">
          <span id="ytmDockCurLbl" class="mono" style="font-size:0.66rem; color:#94a3b8;">0:00</span>
          <div class="ytm-dock-bar" id="ytmDockSeekBar" title="Clic para saltar">
            <div class="ytm-dock-bar-fill" id="ytmDockBarFill" style="width:0%;"></div>
          </div>
          <span id="ytmDockDurLbl" class="mono" style="font-size:0.66rem; color:#94a3b8;">0:00</span>
        </div>
        <div class="ytm-dock-vol">
          <button type="button" class="btn btn-xs btn-icon" id="ytmDockMuteBtn">${uiIcon('volume', 13)}</button>
          <input id="ytmDockVolRange" type="range" min="0" max="100" value="${m.volume}" />
        </div>
      `;
      document.getElementById('ytmDockGoTab')?.addEventListener('click', () => switchTab('music'));
      document.getElementById('ytmDockPrevBtn')?.addEventListener('click', playPrevMusicTrack);
      document.getElementById('ytmDockPlayBtn')?.addEventListener('click', toggleMusicPlayPause);
      document.getElementById('ytmDockNextBtn')?.addEventListener('click', playNextMusicTrack);
      document.getElementById('ytmDockMuteBtn')?.addEventListener('click', toggleMusicMute);
      document.getElementById('ytmDockVolRange')?.addEventListener('input', e => setMusicVolume(Number(e.target.value)));
      document.getElementById('ytmDockSeekBar')?.addEventListener('click', e => {
        if (!m.duration || !m.playerReady) return;
        const r = e.currentTarget.getBoundingClientRect();
        const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width)));
        const targetSec = Math.round(frac * m.duration);
        m.currentTime = targetSec;
        try { m.player.seekTo(targetSec, true); } catch {}
        updateMusicLiveDom();
      });
    }
    if (tr) {
      const a = document.getElementById('ytmDockArt');
      if (a && tr.thumb) {
        const fbThumb = tr.fallbackThumb || `https://i.ytimg.com/vi/${tr.id}/hqdefault.jpg`;
        a.onerror = () => {
          a.onerror = () => { a.style.display = 'none'; };
          if (a.src !== fbThumb) a.src = fbThumb;
          else a.style.display = 'none';
        };
        a.style.display = '';
        if (a.getAttribute('src') !== tr.thumb) a.src = tr.thumb;
      }
      const t = document.getElementById('ytmDockTitle');
      if (t) t.textContent = tr.title;
      const ar = document.getElementById('ytmDockArtist');
      if (ar) ar.textContent = tr.artist;
      const pb = document.getElementById('ytmDockPlayBtn');
      if (pb) pb.innerHTML = uiIcon(m.playing ? 'pause' : 'play', 13);
      const cl = document.getElementById('ytmDockCurLbl');
      if (cl) cl.textContent = fmtRecDur(m.currentTime);
      const dl = document.getElementById('ytmDockDurLbl');
      if (dl) dl.textContent = fmtRecDur(m.duration);
      const bf = document.getElementById('ytmDockBarFill');
      if (bf) bf.style.width = `${pct.toFixed(1)}%`;
      const mb = document.getElementById('ytmDockMuteBtn');
      if (mb) mb.innerHTML = uiIcon(m.muted ? 'volumeMute' : 'volume', 13);
      const vr = document.getElementById('ytmDockVolRange');
      if (vr && document.activeElement !== vr) vr.value = String(m.volume);
    }
  }

  // Hero Player inside Música tab
  if (state.selectedTab !== 'music') return;
  const ht = document.getElementById('ytmHeroTitle');
  const ha = document.getElementById('ytmHeroArtist');
  const him = document.getElementById('ytmHeroArt');
  const hfb = document.getElementById('ytmHeroFallback');
  const hpb = document.getElementById('ytmHeroPlayBtn');
  const hcl = document.getElementById('ytmHeroCurLbl');
  const hdl = document.getElementById('ytmHeroDurLbl');
  const hbf = document.getElementById('ytmHeroBarFill');
  const hnt = document.getElementById('ytmStatusNote');
  const hvr = document.getElementById('ytmHeroVolRange');
  const hmb = document.getElementById('ytmHeroMuteBtn');
  const hsb = document.getElementById('ytmHeroSourceBadge');
  if (hsb) {
    const isYt = tr?.source === 'yt';
    hsb.className = `ytm-src-badge ${isYt ? 'yt' : 'ytm'}`;
    hsb.textContent = isYt ? 'YOUTUBE' : 'YT MUSIC';
  }
  if (ht) ht.textContent = tr?.title || 'Busca una canción o elige una playlist para reproducir';
  if (ha) ha.textContent = tr?.artist || 'Todo integrado en la app · 0 lag GPU en LoL';
  if (him && hfb) {
    if (tr?.thumb) {
      const fbThumb = tr.fallbackThumb || `https://i.ytimg.com/vi/${tr.id}/hqdefault.jpg`;
      him.onerror = () => {
        him.onerror = () => { him.hidden = true; hfb.hidden = false; };
        if (him.src !== fbThumb) him.src = fbThumb;
        else { him.hidden = true; hfb.hidden = false; }
      };
      if (him.getAttribute('src') !== tr.thumb) him.src = tr.thumb;
      him.hidden = false;
      hfb.hidden = true;
    } else {
      him.hidden = true;
      hfb.hidden = false;
    }
  }
  if (hpb) hpb.innerHTML = `${uiIcon(m.playing ? 'pause' : 'play', 13)}<span>${m.playing ? 'Pausa' : 'Play'}</span>`;
  if (hcl) hcl.textContent = fmtRecDur(m.currentTime);
  if (hdl) hdl.textContent = fmtRecDur(m.duration);
  if (hbf) hbf.style.width = `${pct.toFixed(1)}%`;
  if (hnt) { hnt.textContent = m.statusNote || ''; hnt.hidden = !m.statusNote; }
  if (hmb) hmb.innerHTML = uiIcon(m.muted ? 'volumeMute' : 'volume', 14);
  if (hvr && document.activeElement !== hvr) hvr.value = String(m.volume);
}

async function runMusicSearch(query) {
  const q = String(query || '').trim();
  if (!q) return;
  const m = state.music;
  m.query = q;
  m.searching = true;
  m.rightView = 'search';
  renderMusicListsDom();

  // Direct playlist link pasted into search input (including watch?v=...&list=PL... and playlist?list=...)
  if (/^(https?:\/\/)?([\w-]+\.)?(youtube\.com|music\.youtube\.com|youtu\.be)\//i.test(q) && /[?&]list=[A-Za-z0-9_-]+/i.test(q)) {
    try {
      const resp = await fetch(`/api/music/playlist?url=${encodeURIComponent(q)}`).then(r => r.json());
      if (resp.ok && resp.items?.length) {
        const vMatch = q.match(/[?&]v=([A-Za-z0-9_-]{11})/);
        const startIdx = vMatch ? Math.max(0, resp.items.findIndex(x => x.id === vMatch[1])) : 0;
        m.statusNote = `Playlist cargada (${resp.items.length} temas): ${resp.title}`;
        m.searchResults = resp.items;
        m.queue = [...resp.items];
        m.queueIndex = startIdx;
        m.rightView = 'queue';
        m.searching = false;
        renderMusicListsDom();
        await playMusicTrackObject(m.queue[startIdx] || m.queue[0], false);
        return;
      }
      if (/\/playlist\?/i.test(q)) {
        m.statusNote = resp.error || 'No se pudo cargar esa playlist.';
        m.searching = false;
        updateMusicLiveDom();
        renderMusicListsDom();
        return;
      }
    } catch {
      if (/\/playlist\?/i.test(q)) {
        m.statusNote = 'Error cargando enlace de playlist.';
        m.searching = false;
        updateMusicLiveDom();
        renderMusicListsDom();
        return;
      }
    }
  }

  // Direct YouTube / YouTube Music song URL pasted into search input
  if (/^(https?:\/\/)?([\w-]+\.)?(youtube\.com|music\.youtube\.com|youtu\.be)\//i.test(q) && /([?&]v=|youtu\.be\/|\/live\/|\/shorts\/|\/embed\/)/i.test(q)) {
    try {
      const resp = await fetch(`/api/music/track?url=${encodeURIComponent(q)}`).then(r => r.json());
      if (resp.ok && resp.item) {
        m.statusNote = '';
        const existingIdx = m.searchResults.findIndex(x => x.id === resp.item.id);
        if (existingIdx === -1) m.searchResults = [resp.item, ...m.searchResults];
        m.searching = false;
        m.rightView = 'queue';
        renderMusicListsDom();
        await playMusicTrackObject(resp.item, true);
        return;
      }
      m.statusNote = resp.error || 'Ese enlace no corresponde a música reproducible.';
    } catch {
      m.statusNote = 'Error validando enlace de YouTube.';
    }
    m.searching = false;
    updateMusicLiveDom();
    renderMusicListsDom();
    return;
  }

  try {
    const src = m.sourceFilter || 'all';
    const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}&source=${encodeURIComponent(src)}`).then(r => r.json());
    m.searchResults = Array.isArray(res.items) ? res.items : [];
  } catch {
    m.searchResults = [];
  }
  m.searching = false;
  renderMusicListsDom();
}

async function loadSavedPlaylistIntoPlayer(pl) {
  const m = state.music;
  if (pl.tracks?.length) {
    m.queue = [...pl.tracks];
    m.queueIndex = 0;
    m.rightView = 'queue';
    renderMusicListsDom();
    await playMusicTrackObject(m.queue[0], false);
    return;
  }
  if (pl.listId) {
    m.searching = true;
    m.statusNote = `Cargando playlist "${pl.name}"...`;
    updateMusicLiveDom();
    try {
      const res = await fetch(`/api/music/playlist?url=${encodeURIComponent(pl.listId)}`).then(r => r.json());
      if (res.ok && res.items?.length) {
        m.queue = [...res.items];
        m.queueIndex = 0;
        m.rightView = 'queue';
        m.statusNote = '';
        m.searching = false;
        renderMusicListsDom();
        await playMusicTrackObject(m.queue[0], false);
        return;
      }
    } catch {}
    m.searching = false;
    m.statusNote = '';
    updateMusicLiveDom();
    return;
  }
  if (pl.query) {
    await runMusicSearch(pl.query);
    if (m.searchResults.length) {
      m.queue = [...m.searchResults];
      m.queueIndex = 0;
      await playMusicTrackObject(m.queue[0], true);
    }
  }
}

function renderMusicTrackRowHtml(it, idx, isQueue) {
  const isPlaylist = it.kind === 'playlist' && it.listId;
  const isPlaying = !isPlaylist && state.music.activeTrack?.id === it.id;
  const fbThumb = it.fallbackThumb || (it.id && !String(it.id).startsWith('pl:') ? `https://i.ytimg.com/vi/${it.id}/hqdefault.jpg` : '');
  const isYt = it.source === 'yt';
  const badgeCls = isPlaylist ? 'pl' : isYt ? 'yt' : 'ytm';
  const badgeTxt = isPlaylist ? 'PLAYLIST YT' : isYt ? 'YT' : 'YTM';
  return `
    <div class="ytm-track-row ${isPlaying ? 'playing' : ''}" data-ytm-play-id="${esc(it.id)}" data-ytm-src="${isQueue ? 'queue' : 'search'}" data-ytm-idx="${idx}">
      <img src="${esc(it.thumb || fbThumb)}" referrerpolicy="no-referrer" onerror="this.onerror=function(){this.style.opacity='0.2'};if('${esc(fbThumb)}' && this.src!=='${esc(fbThumb)}')this.src='${esc(fbThumb)}';" alt="" loading="lazy" />
      <div style="min-width:0;">
        <div style="font-size:0.8rem; font-weight:700; color:${isPlaying ? '#34d399' : '#f1f5f9'}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:flex; align-items:center; gap:5px;">
          ${isPlaying ? `<span style="color:#34d399; display:inline-flex; flex-shrink:0;">${uiIcon('play', 12)}</span>` : isPlaylist ? `<span style="color:#c084fc; display:inline-flex; flex-shrink:0;">${uiIcon('folder', 12)}</span>` : ''}
          <span style="min-width:0; overflow:hidden; text-overflow:ellipsis;">${esc(it.title)}</span>
        </div>
        <div style="font-size:0.68rem; color:#94a3b8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:flex; align-items:center; gap:6px;">
          <span class="ytm-src-badge ${badgeCls}">${badgeTxt}</span>
          <span style="min-width:0; overflow:hidden; text-overflow:ellipsis;">${esc(it.artist)}${it.durationText && !isPlaylist ? ` · ${esc(it.durationText)}` : ''}</span>
        </div>
      </div>
      <div style="display:flex; gap:5px;">
        ${isPlaylist ? `<button type="button" class="btn btn-xs" data-ytm-open-pl="${esc(it.listId)}" title="Abrir playlist en la cola">${uiIcon('play', 11)} Abrir</button>` : !isQueue ? `<button type="button" class="btn btn-xs" data-ytm-add-q="${esc(it.id)}" title="Añadir a la cola">+ Cola</button>` : `<button type="button" class="btn btn-xs btn-icon" data-ytm-rm-q="${idx}" title="Quitar">${uiIcon('x', 12)}</button>`}
      </div>
    </div>
  `;
}

function renderMusicListsDom() {
  const box = document.getElementById('ytmTracksListBox');
  const qCnt = document.getElementById('ytmQueueCountLbl');
  if (qCnt) qCnt.textContent = String(state.music.queue.length);
  const m = state.music;
  document.querySelectorAll('[data-ytm-rview]').forEach(b => b.classList.toggle('active', b.dataset.ytmRview === m.rightView));
  document.querySelectorAll('[data-ytm-src-filter]').forEach(b => b.classList.toggle('active', b.dataset.ytmSrcFilter === (m.sourceFilter || 'all')));
  if (!box) return;
  if (m.searching) {
    const srcLabel = m.sourceFilter === 'yt' ? 'YouTube' : m.sourceFilter === 'ytm' ? 'YouTube Music' : 'YouTube y YT Music';
    box.innerHTML = `<div class="mono" style="padding:26px; text-align:center; color:#94a3b8;">Buscando música en ${srcLabel} (sin podcasts)...</div>`;
    return;
  }
  const list = m.rightView === 'queue' ? m.queue : m.searchResults;
  if (!list.length) {
    box.innerHTML = `<div style="padding:28px; text-align:center; font-size:0.78rem; color:#64748b;">${m.rightView === 'queue' ? 'La cola está vacía. Busca una canción o carga una playlist.' : 'Sin resultados musicales para esta búsqueda (podcasts y vídeos no musicales ocultos).'}</div>`;
    return;
  }
  box.innerHTML = list.map((it, idx) => renderMusicTrackRowHtml(it, idx, m.rightView === 'queue')).join('');

  box.querySelectorAll('[data-ytm-play-id]').forEach(row => {
    row.addEventListener('click', e => {
      if (e.target.closest('[data-ytm-add-q], [data-ytm-rm-q], [data-ytm-open-pl]')) return;
      const idx = Number(row.dataset.ytmIdx);
      const isQ = row.dataset.ytmSrc === 'queue';
      const item = isQ ? m.queue[idx] : m.searchResults[idx];
      if (!item) return;
      if (item.kind === 'playlist' && item.listId) {
        loadSavedPlaylistIntoPlayer({ name: item.title, listId: item.listId });
        return;
      }
      if (!isQ) {
        m.queue = m.searchResults.filter(x => x.kind !== 'playlist');
        const qIdx = m.queue.findIndex(x => x.id === item.id);
        m.queueIndex = qIdx >= 0 ? qIdx : 0;
      } else {
        m.queueIndex = idx;
      }
      playMusicTrackObject(item, true);
    });
  });

  box.querySelectorAll('[data-ytm-open-pl]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const item = m.searchResults.find(x => x.listId === btn.dataset.ytmOpenPl);
      if (item) loadSavedPlaylistIntoPlayer({ name: item.title, listId: item.listId });
    });
  });

  box.querySelectorAll('[data-ytm-add-q]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const item = m.searchResults.find(x => x.id === btn.dataset.ytmAddQ);
      if (item && !m.queue.some(x => x.id === item.id)) {
        m.queue.push(item);
        renderMusicListsDom();
      }
    });
  });

  box.querySelectorAll('[data-ytm-rm-q]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const i = Number(btn.dataset.ytmRmQ);
      if (i >= 0 && i < m.queue.length) {
        m.queue.splice(i, 1);
        if (m.queueIndex >= m.queue.length) m.queueIndex = m.queue.length - 1;
        renderMusicListsDom();
      }
    });
  });
}

async function ensureMusicTabReady() {
  bindYtmDesktopBridge();
  if (!state.music.stageListenersBound) {
    state.music.stageListenersBound = true;
    window.addEventListener('resize', scheduleMusicLayoutSync, { passive: true });
    document.addEventListener('scroll', scheduleMusicLayoutSync, { capture: true, passive: true });
  }
  if (!state.music.inited) {
    state.music.inited = true;
    renderMusicTab();
    if (!state.music.searchResults.length) {
      runMusicSearch('League of Legends Ranked Phonk Mix');
    }
  } else {
    updateMusicLiveDom();
    requestAnimationFrame(() => syncMusicPlayerHostLayout());
  }
}

function renderMusicTab() {
  const root = document.getElementById('musicRoot');
  if (!root) return;
  const m = state.music;
  const tr = m.activeTrack;
  const cfg = m.config || { globalHotkeys: true, overlayMini: true };
  const isDesk = Boolean(window.mavaDesktop?.isDesktop);
  const playlists = loadSavedMusicPlaylists();
  const pct = m.duration > 0 ? Math.min(100, Math.max(0, (m.currentTime / m.duration) * 100)) : 0;
  const vMode = ['video', 'pip', 'audio'].includes(m.playerViewMode) ? m.playerViewMode : 'video';
  const isYtTrack = tr?.source === 'yt';

  root.innerHTML = `
    <div class="ytm-hero-card">
      <div class="ytm-hero-main">
        <div class="ytm-hero-left">
          <div id="ytmPlayerStageSlot" class="ytm-player-stage-slot" ${vMode !== 'video' ? 'hidden' : ''}>
            <div style="text-align:center; padding:14px; font-size:0.74rem; color:#94a3b8; line-height:1.45;">
              <div style="margin-bottom:6px; color:var(--cyan); display:inline-flex;">${uiIcon('film', 24)}</div>
              <div><strong>Reproductor YouTube</strong></div>
              <div>Elige una canción o pega un enlace para reproducir aquí</div>
            </div>
          </div>
          <div id="ytmHeroArtWrap" class="ytm-hero-art" ${vMode === 'video' ? 'hidden' : ''}>
            <img id="ytmHeroArt" src="${esc(tr?.thumb || '')}" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;border-radius:9px;" ${tr?.thumb ? '' : 'hidden'} alt="" />
            <span id="ytmHeroFallback" ${tr?.thumb ? 'hidden' : ''} style="color:var(--text-dim); display:inline-flex;">${uiIcon('music', 24)}</span>
          </div>
          <div style="min-width:0; flex:1;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span id="ytmHeroSourceBadge" class="ytm-src-badge ${isYtTrack ? 'yt' : 'ytm'}">${isYtTrack ? 'YOUTUBE' : 'YT MUSIC'}</span>
              <span class="badge badge-emerald mono" style="font-size:0.62rem;">100% MÚSICA · SIN PODCASTS</span>
              <span id="ytmStatusNote" class="mono" style="font-size:0.68rem; color:#fde047;" ${m.statusNote ? '' : 'hidden'}>${esc(m.statusNote)}</span>
            </div>
            <div id="ytmHeroTitle" style="font-size:1.05rem; font-weight:900; color:#f8fafc; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:3px;">${esc(tr?.title || 'Busca una canción, mix o pega un enlace de YouTube')}</div>
            <div id="ytmHeroArtist" style="font-size:0.78rem; color:#cbd5e1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(tr?.artist || 'Reproductor integrado YouTube & YT Music · Cero podcasts')}</div>
            <div style="display:flex; align-items:center; gap:8px; margin-top:8px;">
              <span id="ytmHeroCurLbl" class="mono" style="font-size:0.7rem; color:#94a3b8;">${fmtRecDur(m.currentTime)}</span>
              <div class="ytm-dock-bar" id="ytmHeroSeekBar" title="Clic para saltar">
                <div class="ytm-dock-bar-fill" id="ytmHeroBarFill" style="width:${pct.toFixed(1)}%;"></div>
              </div>
              <span id="ytmHeroDurLbl" class="mono" style="font-size:0.7rem; color:#94a3b8;">${fmtRecDur(m.duration)}</span>
            </div>
          </div>
        </div>

        <div class="ytm-hero-controls" style="flex-wrap:wrap;">
          <button type="button" class="btn btn-xs btn-icon ${m.shuffle ? 'active-chip' : ''}" id="ytmHeroShufBtn" title="Aleatorio">${uiIcon('shuffle', 14)}</button>
          <button type="button" class="btn btn-icon" id="ytmHeroPrevBtn" title="Anterior (Ctrl+Alt+←)">${uiIcon('prev', 14)}</button>
          <button type="button" class="btn btn-primary" id="ytmHeroPlayBtn" style="min-width:96px;" title="Play/Pausa (Ctrl+Alt+Espacio)">${uiIcon(m.playing ? 'pause' : 'play', 13)}<span>${m.playing ? 'Pausa' : 'Play'}</span></button>
          <button type="button" class="btn btn-icon" id="ytmHeroNextBtn" title="Siguiente (Ctrl+Alt+→)">${uiIcon('next', 14)}</button>
          <button type="button" class="btn btn-xs ${m.repeat !== 'off' ? 'active-chip' : ''}" id="ytmHeroRepBtn" title="Repetir">${uiIcon('repeat', 13)}${m.repeat === 'track' ? '<span>1</span>' : m.repeat === 'list' ? '<span>Lista</span>' : ''}</button>
          <div class="ytm-dock-vol">
            <button type="button" class="btn btn-xs btn-icon" id="ytmHeroMuteBtn">${uiIcon(m.muted ? 'volumeMute' : 'volume', 14)}</button>
            <input id="ytmHeroVolRange" type="range" min="0" max="100" value="${m.volume}" />
          </div>
        </div>
      </div>

      <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap; font-size:0.72rem; color:#cbd5e1; padding-top:8px; border-top:1px solid rgba(255,255,255,0.06);">
        <div class="seg" title="Modo de visualización del reproductor">
          <button type="button" class="seg-btn ${vMode === 'video' ? 'active' : ''}" data-ytm-vmode="video">${uiIcon('tv', 12)} Reproductor YouTube</button>
          <button type="button" class="seg-btn ${vMode === 'pip' ? 'active' : ''}" data-ytm-vmode="pip">${uiIcon('pip', 12)} Mini-Vídeo</button>
          <button type="button" class="seg-btn ${vMode === 'audio' ? 'active' : ''}" data-ytm-vmode="audio">${uiIcon('headphones', 12)} Solo Audio (0% lag)</button>
        </div>
        <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
          <input type="checkbox" id="ytmAutoRadioCheck" ${m.autoRadio ? 'checked' : ''} />
          ${uiIcon('infinity', 13)} <span>Radio Infinita (añade temas relacionados)</span>
        </label>
        ${isDesk ? `
          <label style="display:flex; align-items:center; gap:5px; cursor:pointer;">
            <input type="checkbox" id="ytmHotkeysCheck" ${cfg.globalHotkeys !== false ? 'checked' : ''} />
            ${uiIcon('keyboard', 13)} <span>Atajos (<code>Ctrl+Alt+←/Espacio/→</code>)</span>
          </label>
          <label style="display:flex; align-items:center; gap:5px; cursor:pointer;">
            <input type="checkbox" id="ytmOverlayCheck" ${cfg.overlayMini !== false ? 'checked' : ''} />
            ${uiIcon('window', 13)} <span>Overlay <code>TAB</code></span>
          </label>
        ` : ''}
      </div>
    </div>

    <div class="ytm-split-grid">
      <div class="ytm-playlists-card">
        <div class="ytm-search-row">
          <input id="ytmSearchInput" type="text" class="input-dark" placeholder="Buscar canción, artista o pegar URL de YouTube / YT Music..." value="${esc(m.query)}" style="flex:1; min-width:210px;" />
          <button type="button" class="btn btn-primary btn-xs" id="ytmSearchBtn">${uiIcon('search', 12)}<span>Buscar</span></button>
          <div class="seg" title="Filtrar origen de canciones (podcasts ocultos siempre)">
            <button type="button" class="seg-btn ${(m.sourceFilter || 'all') === 'all' ? 'active' : ''}" data-ytm-src-filter="all">Todos</button>
            <button type="button" class="seg-btn ${m.sourceFilter === 'ytm' ? 'active' : ''}" data-ytm-src-filter="ytm">YT Music</button>
            <button type="button" class="seg-btn ${m.sourceFilter === 'yt' ? 'active' : ''}" data-ytm-src-filter="yt">YouTube</button>
          </div>
          <div class="seg">
            <button type="button" class="seg-btn ${m.rightView === 'search' ? 'active' : ''}" data-ytm-rview="search">Resultados</button>
            <button type="button" class="seg-btn ${m.rightView === 'queue' ? 'active' : ''}" data-ytm-rview="queue"><span>Cola (<span id="ytmQueueCountLbl">${m.queue.length}</span>)</span></button>
          </div>
        </div>

        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${['League of Legends OST', 'Ranked Phonk Mix', 'Lofi Beats Gaming', 'Electronic Synthwave', 'Anime Openings Rock'].map(mood => `
            <button type="button" class="btn btn-xs" data-ytm-mood="${esc(mood)}">${esc(mood)}</button>
          `).join('')}
        </div>

        <div id="ytmTracksListBox" class="ytm-track-list"></div>
      </div>

      <div class="ytm-playlists-card">
        <strong style="font-size:0.9rem; display:flex; align-items:center; gap:7px;"><span style="color:var(--cyan); display:inline-flex;">${uiIcon('folder', 15)}</span> <span>Tus Playlists de YouTube y YT Music</span></strong>
        <div style="font-size:0.71rem; color:#94a3b8;">
          Pega cualquier enlace de playlist de YouTube / YTM (en visibilidad <strong>Pública</strong> u <strong>Oculta</strong>) y guárdala aquí para escucharla dentro de la app sin iniciar sesión en Google.
        </div>
        <div style="display:flex; flex-direction:column; gap:6px;">
          <input id="ytmAddPlUrl" type="text" class="input-dark" placeholder="https://music.youtube.com/playlist?list=..." />
          <div style="display:flex; gap:6px;">
            <input id="ytmAddPlName" type="text" class="input-dark" placeholder="Nombre opcional..." style="flex:1;" />
            <button type="button" class="btn btn-xs" id="ytmImportPlBtn">${uiIcon('download', 12)}<span>Importar</span></button>
          </div>
          <div id="ytmPlErrMsg" class="mono" style="font-size:0.7rem; color:#fca5a5;" hidden></div>
        </div>

        <div style="display:flex; flex-direction:column; gap:6px; max-height:360px; overflow-y:auto;">
          ${playlists.map(pl => `
            <div class="ytm-pl-tile" data-ytm-load-pl="${esc(pl.id)}">
              <div style="display:flex; align-items:center; gap:9px; min-width:0;">
                <span style="width:28px; height:28px; border-radius:7px; background:rgba(59,130,246,0.12); border:1px solid rgba(59,130,246,0.24); color:#60a5fa; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">${uiIcon(pl.icon && UI_ICON_PATHS[pl.icon] ? pl.icon : 'music', 14)}</span>
                <div style="min-width:0;">
                  <div style="font-size:0.78rem; font-weight:700; color:#f1f5f9; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(pl.name)}</div>
                  <div class="mono" style="font-size:0.64rem; color:#64748b;">${pl.tracks?.length ? `${pl.tracks.length} canciones guardadas` : (pl.listId ? 'Playlist YouTube' : 'Mix dinámico')}</div>
                </div>
              </div>
              ${!pl.builtin ? `<button type="button" class="btn btn-xs btn-icon" data-ytm-del-pl="${esc(pl.id)}" title="Quitar" style="color:#fca5a5;">${uiIcon('x', 12)}</button>` : `<span style="color:#38bdf8; display:inline-flex;">${uiIcon('play', 12)}</span>`}
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  renderMusicListsDom();

  document.getElementById('ytmHeroPlayBtn')?.addEventListener('click', toggleMusicPlayPause);
  document.getElementById('ytmHeroPrevBtn')?.addEventListener('click', playPrevMusicTrack);
  document.getElementById('ytmHeroNextBtn')?.addEventListener('click', playNextMusicTrack);
  document.getElementById('ytmHeroMuteBtn')?.addEventListener('click', toggleMusicMute);
  document.getElementById('ytmHeroVolRange')?.addEventListener('input', e => setMusicVolume(Number(e.target.value)));
  document.getElementById('ytmHeroShufBtn')?.addEventListener('click', () => {
    m.shuffle = !m.shuffle;
    document.getElementById('ytmHeroShufBtn')?.classList.toggle('active-chip', m.shuffle);
  });
  document.getElementById('ytmHeroRepBtn')?.addEventListener('click', () => {
    m.repeat = m.repeat === 'off' ? 'list' : m.repeat === 'list' ? 'track' : 'off';
    const b = document.getElementById('ytmHeroRepBtn');
    if (b) {
      b.classList.toggle('active-chip', m.repeat !== 'off');
      b.innerHTML = `${uiIcon('repeat', 13)}${m.repeat === 'track' ? '<span>1</span>' : m.repeat === 'list' ? '<span>Lista</span>' : ''}`;
    }
  });
  document.getElementById('ytmHeroSeekBar')?.addEventListener('click', e => {
    if (!m.duration || !m.playerReady) return;
    const r = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width)));
    const targetSec = Math.round(frac * m.duration);
    m.currentTime = targetSec;
    try { m.player.seekTo(targetSec, true); } catch {}
    updateMusicLiveDom();
  });

  document.getElementById('ytmAutoRadioCheck')?.addEventListener('change', e => { m.autoRadio = e.target.checked; });
  root.querySelectorAll('[data-ytm-vmode]').forEach(btn => {
    btn.addEventListener('click', () => applyMusicViewMode(btn.dataset.ytmVmode));
  });
  document.getElementById('ytmHotkeysCheck')?.addEventListener('change', e => window.mavaDesktop?.musicSetConfig?.({ globalHotkeys: e.target.checked }));
  document.getElementById('ytmOverlayCheck')?.addEventListener('change', e => window.mavaDesktop?.musicSetConfig?.({ overlayMini: e.target.checked }));

  root.querySelectorAll('[data-ytm-src-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      m.sourceFilter = btn.dataset.ytmSrcFilter || 'all';
      renderMusicListsDom();
      runMusicSearch(document.getElementById('ytmSearchInput')?.value || m.query || 'League of Legends Ranked Phonk Mix');
    });
  });

  if (m.stageObserver) {
    try { m.stageObserver.disconnect(); } catch {}
    m.stageObserver = null;
  }
  const slotEl = document.getElementById('ytmPlayerStageSlot');
  if (slotEl && typeof ResizeObserver !== 'undefined') {
    m.stageObserver = new ResizeObserver(() => scheduleMusicLayoutSync());
    m.stageObserver.observe(slotEl);
  }
  requestAnimationFrame(() => syncMusicPlayerHostLayout());

  document.getElementById('ytmSearchBtn')?.addEventListener('click', () => {
    runMusicSearch(document.getElementById('ytmSearchInput')?.value || '');
  });
  document.getElementById('ytmSearchInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') runMusicSearch(e.target.value || '');
  });
  root.querySelectorAll('[data-ytm-mood]').forEach(btn => {
    btn.addEventListener('click', () => {
      const inp = document.getElementById('ytmSearchInput');
      if (inp) inp.value = btn.dataset.ytmMood;
      runMusicSearch(btn.dataset.ytmMood);
    });
  });
  root.querySelectorAll('[data-ytm-rview]').forEach(btn => {
    btn.addEventListener('click', () => {
      m.rightView = btn.dataset.ytmRview;
      renderMusicListsDom();
    });
  });

  root.querySelectorAll('[data-ytm-load-pl]').forEach(tile => {
    tile.addEventListener('click', e => {
      if (e.target.closest('[data-ytm-del-pl]')) return;
      const pl = loadSavedMusicPlaylists().find(x => x.id === tile.dataset.ytmLoadPl);
      if (pl) loadSavedPlaylistIntoPlayer(pl);
    });
  });
  root.querySelectorAll('[data-ytm-del-pl]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      removeCustomMusicPlaylist(btn.dataset.ytmDelPl);
      renderMusicTab();
    });
  });

  document.getElementById('ytmImportPlBtn')?.addEventListener('click', async () => {
    const urlVal = document.getElementById('ytmAddPlUrl')?.value?.trim() || '';
    const nameVal = document.getElementById('ytmAddPlName')?.value?.trim() || '';
    const errEl = document.getElementById('ytmPlErrMsg');
    if (errEl) errEl.hidden = true;
    const btn = document.getElementById('ytmImportPlBtn');
    if (btn) btn.disabled = true;
    try {
      const resp = await fetch(`/api/music/playlist?url=${encodeURIComponent(urlVal)}`);
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        if (errEl) { errEl.textContent = data.error || 'No se pudo importar la playlist'; errEl.hidden = false; }
      } else {
        const entry = {
          id: `pl_${Date.now()}`,
          name: nameVal || data.title || 'Mi Playlist YTM',
          listId: data.listId,
          tracks: data.items,
          icon: 'music',
          builtin: false
        };
        persistCustomMusicPlaylist(entry);
        renderMusicTab();
        await loadSavedPlaylistIntoPlayer(entry);
      }
    } catch {
      if (errEl) { errEl.textContent = 'Error conectando con el servidor'; errEl.hidden = false; }
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

// ==================== GLOBAL EVENTS ====================
function switchTab(tabId) {
  if (state.selectedTab === tabId) return;
  state.selectedTab = tabId;
  document.querySelectorAll('#mainTabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tabId}`));
  if (tabId === 'live') {
    pollLiveLolClient();
  } else if (tabId === 'overlays') {
    if (!state.perf.overlaysInitDone || state.liveDraft?.lcuClient?.phase === 'InProgress') {
      state.perf.overlaysInitDone = true;
      refreshOverlaysPreview();
    }
  } else if (tabId === 'kpis') {
    requestAnimationFrame(() => drawLpSparklineCanvas());
  } else if (tabId === 'matchups') {
    ensureMatchupsLoaded();
  } else if (tabId === 'ladder') {
    ensureLadderLoaded();
  } else if (tabId === 'music') {
    ensureMusicTabReady();
  } else if (tabId === 'macros') {
    ensureMacroStudioTabReady();
  }
  if (tabId !== 'music') {
    syncMusicPlayerHostLayout();
  }
}

function toggleMatchupFields() {
  const proto = document.getElementById('coachProtocolSelect').value;
  document.getElementById('matchupExtraFields').style.display = proto === 'matchup' ? 'flex' : 'none';
}

function bindGlobalEvents() {
  document.querySelectorAll('#mainTabs .tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('syncOpggBtn').addEventListener('click', () => loadSummonerData(true));
  document.getElementById('riotIdInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') loadSummonerData(true);
  });

  // OP.GG-style top search bar + live PLAYERS autocomplete in Perfil tab
  const dpmForm = document.getElementById('dpmSearchForm');
  const dpmInp = document.getElementById('dpmSearchInput');
  const dpmReg = document.getElementById('dpmSearchRegion');
  const dpmClear = document.getElementById('dpmSearchClearBtn');
  const dpmDropdown = document.getElementById('dpmSearchDropdown');

  let acDebounceTimer = null;
  let acAbort = null;
  let acItems = [];
  let acStreamers = [];
  let acActiveIdx = -1;
  let acLoading = false;

  const closeAcDropdown = () => {
    if (dpmDropdown) dpmDropdown.hidden = true;
    acActiveIdx = -1;
  };

  const getLocalSearchCandidates = (qRaw) => {
    const qLow = String(qRaw || '').trim().toLowerCase();
    if (!qLow) return [];
    const seen = new Set();
    const out = [];
    const pushItem = (riotId, region, icon, extra = {}) => {
      if (!riotId || !riotId.includes('#')) return;
      const [gn, tl] = riotId.split('#');
      if (!gn.toLowerCase().includes(qLow) && !riotId.toLowerCase().includes(qLow)) return;
      const regUp = String(region || 'EUW').toUpperCase();
      const key = `${riotId.toLowerCase()}:${regUp}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        gameName: gn,
        tagLine: tl,
        riotId,
        region: regUp,
        profileIcon: icon || 'https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg',
        level: extra.level || null,
        tierLabel: extra.tierLabel || null,
        tierImage: extra.tierImage || null,
        tierColor: extra.tierColor || '#94a3b8',
        lp: extra.lp ?? null,
      });
    };

    const sCur = state.summonerBundle?.summoner;
    if (sCur?.gameName) {
      pushItem(`${sCur.gameName}#${sCur.tagLine}`, sCur.region, sCur.profileIcon, {
        level: sCur.level,
        tierLabel: sCur.soloQueue ? `${sCur.soloQueue.tierEs || sCur.soloQueue.tier} ${sCur.soloQueue.division || ''}`.trim() : null,
        tierImage: sCur.soloQueue?.tierImage || null,
        tierColor: sCur.soloQueue?.tierColor || null,
        lp: sCur.soloQueue?.lp ?? null,
      });
    }
    for (const rp of state.recentProfiles || []) {
      pushItem(rp.riotId, rp.region, rp.icon);
    }
    for (const m of state.summonerBundle?.recentMatches || []) {
      for (const p of m.participants || []) {
        pushItem(p.riotId, sCur?.region || 'EUW', null, { tierLabel: p.tierLabel, tierImage: p.tierImage, tierColor: p.tierColor });
      }
    }
    return out.slice(0, 5);
  };

  const renderAcDropdown = () => {
    if (!dpmDropdown) return;
    const q = (dpmInp?.value || '').trim();
    if (!q) {
      closeAcDropdown();
      return;
    }
    if (!acItems.length && !acStreamers.length && !acLoading) {
      dpmDropdown.innerHTML = `
        <div class="dpm-ac-header"><span>PLAYERS</span></div>
        <div class="dpm-ac-empty">Sin coincidencias rápidas para «${esc(q)}» — pulsa Enter para buscar directamente en OP.GG</div>
      `;
      dpmDropdown.hidden = false;
      return;
    }
    const streamersHtml = acStreamers.length ? `
      <div class="dpm-ac-header">
        <span>PRO PLAYERS & STREAMERS</span>
        <span style="color:#c084fc;">Morado: Streamer / Ex-Pro · Dorado: Pro</span>
      </div>
      ${acStreamers.map((st, sIdx) => {
        const teamMeta = st.isPro
          ? (st.currentTeam ? `Pro · ${st.currentTeam}` : 'Pro Player')
          : (st.isExPro ? `Ex-Pro${st.formerTeams?.length ? ` (${st.formerTeams.slice(-2).join(', ')})` : ''} · Streamer` : 'Streamer');
        return `
        <div class="dpm-ac-row" data-ac-streamer-idx="${sIdx}">
          <div class="dpm-ac-left">
            <img class="dpm-ac-avatar" src="${esc(st.avatarUrl || 'https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg')}" onerror="this.onerror=null;this.src='https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg';" alt="" style="border:1.5px solid ${st.isPro ? '#fbbf24' : '#c084fc'};" />
            <div class="dpm-ac-names">
              <div class="dpm-ac-top">
                <span class="dpm-ac-gamename ${creatorTextCls(st)}">${esc(st.name)}</span>
                <span class="creator-pill ${creatorPillCls(st)}" style="font-size:0.6rem; display:inline-flex; align-items:center; gap:4px;">${st.displayTeamLogo ? `<img class="creator-team-logo-xs" src="${esc(st.displayTeamLogo)}" onerror="this.style.display='none'" alt="" />` : (st.isPro ? '🏆 ' : '📺 ')}${esc(st.roleBadge)}</span>
              </div>
              <span class="dpm-ac-tag mono">${esc(teamMeta)} · ${st.accountsCount ? (st.accountsCount === 1 ? '1 cuenta activa' : `${st.accountsCount} cuentas activas`) : 'Ver cuentas activas'}${st.twitch ? ` · twitch.tv/${esc(st.twitch)}` : ''}</span>
            </div>
          </div>
          <div class="dpm-ac-right mono" style="color:${st.isPro ? '#fbbf24' : '#c084fc'};">
            <span>Ver cuentas ›</span>
          </div>
        </div>
      `; }).join('')}
    ` : '';

    dpmDropdown.innerHTML = `
      ${streamersHtml}
      <div class="dpm-ac-header">
        <span>PLAYERS</span>
        <span>${acLoading ? 'Buscando...' : `${acItems.length} resultados`}</span>
      </div>
      ${acItems.map((it, idx) => `
        <div class="dpm-ac-row ${idx === acActiveIdx ? 'active' : ''}" data-ac-idx="${idx}">
          <div class="dpm-ac-left">
            <img class="dpm-ac-avatar" src="${esc(it.profileIcon || 'https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg')}" onerror="this.onerror=null;this.src='https://opgg-static.akamaized.net/meta/images/profile_icons/profileIcon29.jpg';" alt="" />
            <div class="dpm-ac-names">
              <div class="dpm-ac-top">
                <span class="dpm-ac-gamename ${it.creator ? creatorTextCls(it.creator) : ''}">${esc(it.gameName)}</span>
                <span class="dpm-ac-reg-pill mono">${esc(it.region)}</span>
                ${it.creator ? `<span class="creator-pill ${creatorPillCls(it.creator)}" style="font-size:0.58rem; display:inline-flex; align-items:center; gap:4px;">${it.creator.displayTeamLogo ? `<img class="creator-team-logo-xs" src="${esc(it.creator.displayTeamLogo)}" onerror="this.style.display='none'" alt="" />` : (it.creator.isPro ? '🏆 ' : '📺 ')}${esc(it.creator.name)}</span>` : ''}
              </div>
              <span class="dpm-ac-tag mono">#${esc(it.tagLine)}</span>
            </div>
          </div>
          <div class="dpm-ac-right mono">
            ${it.tierImage ? `<img src="${esc(it.tierImage)}" alt="" />` : ''}
            ${it.tierLabel ? `<span style="color:${it.tierColor || '#cbd5e1'};">${esc(it.tierLabel)}${it.lp != null ? ` · ${it.lp} LP` : ''}</span>` : (it.level ? `<span>Nv.${it.level}</span>` : '')}
          </div>
        </div>
      `).join('')}
    `;
    dpmDropdown.hidden = false;

    dpmDropdown.querySelectorAll('[data-ac-streamer-idx]').forEach((row) => {
      const st = acStreamers[Number(row.dataset.acStreamerIdx)];
      if (!st) return;
      row.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        closeAcDropdown();
        openCreatorHub(st.slug, st);
      });
    });

    dpmDropdown.querySelectorAll('.dpm-ac-row[data-ac-idx]').forEach((row) => {
      const idx = Number(row.dataset.acIdx);
      const item = acItems[idx];
      if (!item) return;
      row.addEventListener('mouseenter', () => {
        acActiveIdx = idx;
        dpmDropdown.querySelectorAll('.dpm-ac-row[data-ac-idx]').forEach((r, i) => r.classList.toggle('active', i === idx));
        prefetchSummonerProfile(item.riotId, String(item.region || 'euw').toLowerCase());
      });
      row.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        closeAcDropdown();
        openSummonerProfile(item.riotId, String(item.region || dpmReg?.value || 'euw').toLowerCase(), {
          icon: item.profileIcon,
          tierLabel: item.tierLabel || '',
        });
      });
    });
  };

  let acLocalTimer = null;
  const triggerAutocompleteSearch = () => {
    const q = (dpmInp?.value || '').trim();
    clearTimeout(acLocalTimer);
    clearTimeout(acDebounceTimer);
    if (!q) {
      acItems = [];
      acStreamers = [];
      closeAcDropdown();
      return;
    }

    acLocalTimer = setTimeout(() => {
      if ((dpmInp?.value || '').trim() !== q) return;
      const local = getLocalSearchCandidates(q);
      if (local.length) {
        acItems = local;
        acActiveIdx = -1;
      }
      acLoading = true;
      renderAcDropdown();
    }, 40);

    acDebounceTimer = setTimeout(async () => {
      if (acAbort) acAbort.abort();
      acAbort = new AbortController();
      const regVal = dpmReg?.value || 'euw';
      try {
        const res = await fetch(
          `/api/summoner-search?q=${encodeURIComponent(q)}&region=${encodeURIComponent(regVal)}`,
          { signal: acAbort.signal }
        ).then((r) => r.json());
        if ((dpmInp?.value || '').trim() !== q) return;
        const remote = Array.isArray(res?.results) ? res.results : [];
        acStreamers = Array.isArray(res?.streamers) ? res.streamers : [];
        const local = getLocalSearchCandidates(q);
        const merged = new Map();
        for (const r of remote) {
          merged.set(`${r.riotId}:${r.region}`.toLowerCase(), r);
        }
        for (const l of local) {
          const k = `${l.riotId}:${l.region}`.toLowerCase();
          if (!merged.has(k)) merged.set(k, l);
        }
        acItems = Array.from(merged.values()).slice(0, 10);
        acLoading = false;
        if (document.activeElement === dpmInp) {
          renderAcDropdown();
        }
      } catch (err) {
        if (err?.name !== 'AbortError') {
          acLoading = false;
          if (document.activeElement === dpmInp && (dpmInp?.value || '').trim() === q) renderAcDropdown();
        }
      }
    }, 150);
  };

  if (dpmInp && dpmClear) {
    dpmInp.addEventListener('input', () => {
      dpmClear.hidden = !dpmInp.value.trim();
      triggerAutocompleteSearch();
    });
    dpmInp.addEventListener('focus', () => {
      if (dpmInp.value.trim()) triggerAutocompleteSearch();
    });
    dpmInp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAcDropdown();
        return;
      }
      if (!dpmDropdown?.hidden && acItems.length) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          acActiveIdx = (acActiveIdx + 1) % acItems.length;
          renderAcDropdown();
          const activeRow = dpmDropdown.querySelector(`.dpm-ac-row[data-ac-idx="${acActiveIdx}"]`);
          activeRow?.scrollIntoView({ block: 'nearest' });
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          acActiveIdx = acActiveIdx <= 0 ? acItems.length - 1 : acActiveIdx - 1;
          renderAcDropdown();
          const activeRow = dpmDropdown.querySelector(`.dpm-ac-row[data-ac-idx="${acActiveIdx}"]`);
          activeRow?.scrollIntoView({ block: 'nearest' });
          return;
        }
        if (e.key === 'Enter' && acActiveIdx >= 0 && acItems[acActiveIdx]) {
          e.preventDefault();
          const chosen = acItems[acActiveIdx];
          closeAcDropdown();
          openSummonerProfile(chosen.riotId, String(chosen.region || 'euw').toLowerCase(), {
            icon: chosen.profileIcon,
            tierLabel: chosen.tierLabel || '',
          });
          return;
        }
      }
    });
    dpmClear.addEventListener('click', () => {
      dpmInp.value = '';
      dpmClear.hidden = true;
      closeAcDropdown();
      dpmInp.focus();
    });
    document.addEventListener('click', (ev) => {
      if (!ev.target.closest?.('.dpm-search-shell')) {
        closeAcDropdown();
      }
    });
  }
  dpmReg?.addEventListener('change', () => {
    if (dpmInp?.value.trim() && document.activeElement === dpmInp) {
      triggerAutocompleteSearch();
    }
  });
  dpmForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    closeAcDropdown();
    const selReg = dpmReg?.value === 'all' ? 'euw' : (dpmReg?.value || 'euw');
    const parsed = parseOpggSearchInput(dpmInp?.value || '', selReg);
    if (dpmInp) dpmInp.value = parsed.riotId;
    if (dpmReg && dpmReg.value !== 'all') dpmReg.value = parsed.region;
    openSummonerProfile(parsed.riotId, parsed.region);
  });
  document.getElementById('dpmQuickHomeBtn')?.addEventListener('click', () => {
    closeAcDropdown();
    openSummonerProfile(state.homeRiotId, state.homeRegion);
  });

  // Close Matchups & Clasificación champ picker popovers when clicking outside
  document.addEventListener('click', (e) => {
    if (state.matchups?.pickerSide && !e.target.closest?.('.mu-vs-picker-wrap')) {
      state.matchups.pickerSide = null;
      renderMatchupsTab();
    }
    if (state.ladder?.pickerOpen && !e.target.closest?.('.ldr-champ-picker-anchor')) {
      state.ladder.pickerOpen = false;
      renderLadderTab();
    }
  });

  // CSV Audit button (legacy optional guard)
  document.getElementById('runCsvAuditBtn')?.addEventListener('click', () => {
    const txt = document.getElementById('csvAuditInput')?.value?.trim() || '';
    switchTab('coach');
    document.getElementById('coachProtocolSelect').value = 'kpi';
    toggleMatchupFields();
    sendCoachQuery({ protocol: 'kpi', message: txt || 'Audita mis KPIs globales en vivo en OP.GG.' });
  });

  // Coach events
  document.getElementById('coachProtocolSelect').addEventListener('change', toggleMatchupFields);
  document.getElementById('sendCoachBtn').addEventListener('click', () => sendCoachQuery());
  document.getElementById('coachMessageInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendCoachQuery();
    }
  });
  document.getElementById('clearChatBtn').addEventListener('click', () => {
    state.chatHistory = [];
    state.previousInteractionId = null;
    document.getElementById('chatStream').innerHTML = '';
    seedInitialCoachMessage();
  });

  document.querySelectorAll('.quick-prompt-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const proto = btn.dataset.proto;
      const champ = btn.dataset.champ || 'yasuo';
      document.getElementById('coachProtocolSelect').value = proto;
      document.getElementById('coachChampSelect').value = champ;
      if (btn.dataset.laner) document.getElementById('coachEnemyLaner').value = btn.dataset.laner;
      if (btn.dataset.jg) document.getElementById('coachEnemyJungler').value = btn.dataset.jg;
      toggleMatchupFields();
      sendCoachQuery({
        protocol: proto,
        champion: champ,
        enemyLaner: btn.dataset.laner || '',
        enemyJungler: btn.dataset.jg || '',
        message: btn.dataset.msg || ''
      });
    });
  });

  // Gemini Modal
  const modal = document.getElementById('geminiModal');
  document.getElementById('openGeminiModalBtn').addEventListener('click', () => modal.classList.add('open'));
  document.getElementById('closeGeminiModalBtn').addEventListener('click', () => modal.classList.remove('open'));
  document.getElementById('saveGeminiCfgBtn').addEventListener('click', async () => {
    const apiKey = document.getElementById('geminiApiKeyInput').value.trim();
    const model = document.getElementById('geminiModelSelect').value;
    const cfg = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, model, persist: true })
    }).then(r => r.json());
    updateGeminiBadge(cfg);
    modal.classList.remove('open');
  });

  bindLiveDraftEvents();
}

// ==================== LIVE DRAFT (%) & LOL CLIENT IMPORTER ====================
function syncAllyRolesForPosition(pos) {
  const allRoles = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'].filter(r => r !== pos);
  state.liveDraft.allies = allRoles.map((r, idx) => ({
    ...(state.liveDraft.allies[idx] || { name: '', ddKey: '', id: 0, icon: '' }),
    role: r
  }));
}

function syncLiveModeVisibility() {
  const ld = state.liveDraft;
  const idleBox = document.getElementById('liveIdleWaitingState');
  const activeBox = document.getElementById('liveActiveWorkspace');
  const simControls = document.getElementById('liveSimControls');
  const actionPill = document.getElementById('liveLcuActionPill');
  const idlePill = document.getElementById('liveIdleClientPill');

  const phase = ld.lcuClient?.phase || 'Offline';
  const lcuConnected = Boolean(ld.lcuClient?.lcuConnected);
  const hasLiveData = Boolean(ld.lcuClient?.champSelect || ld.lcuClient?.inGame);
  const inLivePhase = (lcuConnected && ['ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(phase)) || hasLiveData;
  const isChampSelect = (lcuConnected && phase === 'ChampSelect') || Boolean(ld.lcuClient?.champSelect);
  const showActive = inLivePhase || Boolean(ld.simulatorActive);

  if (idleBox) {
    idleBox.hidden = showActive;
    idleBox.style.display = showActive ? 'none' : '';
  }
  if (activeBox) {
    activeBox.hidden = !showActive;
    activeBox.style.display = showActive ? '' : 'none';
  }
  if (simControls) simControls.hidden = inLivePhase;

  if (idlePill) {
    if (!lcuConnected) {
      idlePill.textContent = 'ABRE LEAGUE OF LEGENDS O USA EL SIMULADOR';
      idlePill.className = 'badge mono';
    } else if (phase === 'Matchmaking' || phase === 'ReadyCheck') {
      idlePill.textContent = 'BUSCANDO PARTIDA · LISTO PARA CHAMP SELECT';
      idlePill.className = 'badge badge-emerald mono';
    } else {
      idlePill.textContent = `CLIENTE LOL CONECTADO (${phase})`;
      idlePill.className = 'badge badge-cyan mono';
    }
  }

  if (actionPill) {
    if (isChampSelect && ld.myPick?.myActionPhase) {
      const map = {
        BAN_TURN: { txt: 'TU TURNO DE BANEAR', icon: 'ban', cls: 'badge badge-crimson mono' },
        PICK_TURN: { txt: 'TU TURNO DE PICKEAR / LOCKEAR', icon: 'bolt', cls: 'badge badge-emerald mono' },
        HOVER_PHASE: { txt: 'FASE DE PRESELECCIÓN (HOVER)', icon: 'eye', cls: 'badge badge-cyan mono' },
        LOCKED: { txt: 'PICK FIJADO EN CLIENTE', icon: 'check', cls: 'badge badge-emerald mono' },
        WAITING: { txt: 'ESPERANDO TURNO EN DRAFT', icon: 'clock', cls: 'badge badge-gold mono' },
      };
      const cfg = map[ld.myPick.myActionPhase] || map.WAITING;
      actionPill.hidden = false;
      actionPill.className = cfg.cls;
      actionPill.innerHTML = `${uiIcon(cfg.icon, 12)}<span>${cfg.txt}</span>`;
    } else {
      actionPill.hidden = true;
    }
  }
}

let _lcuToastTimer = null;
function showLiveLcuToast(msg, isErr = false) {
  const el = document.getElementById('liveLcuActionToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('is-err', Boolean(isErr));
  el.hidden = false;
  clearTimeout(_lcuToastTimer);
  _lcuToastTimer = setTimeout(() => { el.hidden = true; }, 4500);
}

async function triggerLcuChampSelectAction({ actionType = 'pick', championId = 0, name = '', ddKey = '', icon = '', lockIn = false }) {
  const ld = state.liveDraft;
  const inRealChampSelect = Boolean(ld.lcuClient?.lcuConnected && ld.lcuClient?.phase === 'ChampSelect');

  if (!inRealChampSelect) {
    // Simulator fallback: update simulator draft immediately
    if (actionType === 'ban') {
      const idx = ld.bans.findIndex(b => !b);
      const targetIdx = idx === -1 ? 0 : idx;
      ld.bans[targetIdx] = { id: Number(championId || 0), name: name || ddKey, ddKey: ddKey || name, icon: icon || '' };
      showLiveLcuToast(`Simulador: ${name || ddKey} añadido a Bans (entra a Champ Select para banear en el Cliente LoL).`, false);
    } else {
      ld.myPick = {
        ...ld.myPick,
        championId: Number(championId || 0),
        name: name || ddKey,
        ddKey: ddKey || name,
        icon: icon || '',
        isHovered: !lockIn,
        myPickCompleted: Boolean(lockIn)
      };
      const pickedKey = String(ddKey || name).toLowerCase();
      if (pickedKey) ld.selectedLoadoutKey = pickedKey;
      ld.showProvisionalBuilds = true;
      showLiveLcuToast(`Simulador: ${name || ddKey} ${lockIn ? 'fijado' : 'marcado'} en tu slot.`, false);
    }
    await runLiveDraftEvaluation();
    return;
  }

  try {
    const httpRes = await fetch('/api/live/champ-select-action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actionType, championId: Number(championId), lockIn: Boolean(lockIn) })
    });
    const j = await httpRes.json().catch(() => ({ error: `Error HTTP ${httpRes.status}` }));
    if (!httpRes.ok || j.error) throw new Error(j.error || `Error HTTP ${httpRes.status}`);
    showLiveLcuToast(j.message || `${name || ddKey} enviado al Cliente de LoL.`, false);
    await pollLiveLolClient();
  } catch (err) {
    if (actionType === 'pick' && !lockIn) {
      const pickedKey = String(ddKey || name).toLowerCase();
      if (pickedKey) ld.selectedLoadoutKey = pickedKey;
      ld.hideProvisionalBuilds = false;
      showLiveLcuToast(`Vista Itero de ${name || ddKey} cargada (${err.message}).`, false);
      await runLiveDraftEvaluation();
      return;
    }
    showLiveLcuToast(err.message, true);
  }
}

async function pollLiveLolClient() {
  if (document.hidden && state.selectedTab !== 'live') return;
  try {
    const riotId = getActiveRiotId();
    const region = document.getElementById('regionSelect')?.value || state.homeRegion || 'euw';
    const selKey = String(state.liveDraft?.selectedLoadoutKey || '').trim();
    const selInEval = !selKey || Boolean(state.liveDraft?.evaluation?.recommendations?.some(r =>
      r.key === selKey || String(r.ddKey || '').toLowerCase() === selKey
    ));
    const needsInitialInGameEval = !state.liveDraft?.evaluation?.liveInGameAdvice || !selInEval;
    const liteParam = (
      !needsInitialInGameEval &&
      state.liveDraft?.prevLolPhase === 'InProgress' &&
      (document.hidden || state.selectedTab !== 'live')
    ) ? '&inGameLite=1' : '';
    const prefParam = selKey ? `&preferredChampKey=${encodeURIComponent(selKey)}` : '';
    const data = await fetch(`/api/live/state?riotId=${encodeURIComponent(riotId)}&region=${encodeURIComponent(region)}${liteParam}${prefParam}`).then(r => r.json());
    if (!data?.client) {
      const idlePill = document.getElementById('liveIdleClientPill');
      if (idlePill && data?.error) {
        idlePill.textContent = `Error en vivo: ${data.error}`;
        idlePill.className = 'badge badge-crimson mono';
      }
      if (data?.error) showLiveLcuToast(`Error en vivo: ${data.error}`, true);
      return;
    }

    state.liveDraft.lcuClient = data.client;
    if (data.autoImport) {
      applyAutoImportPublicState(data.autoImport, { notifyInToast: true });
    }
    const prevPhase = state.liveDraft.prevLolPhase || '';
    const nextPhase = data.client.phase || 'Offline';
    state.liveDraft.prevLolPhase = nextPhase;
    const wasPlaying = prevPhase === 'InProgress' || prevPhase === 'Reconnect';
    const matchJustEnded = wasPlaying && (nextPhase === 'EndOfGame' || nextPhase === 'PreEndOfGame' || nextPhase === 'WaitingForStats' || nextPhase === 'None' || nextPhase === 'Lobby');
    if (matchJustEnded && !state.creatorHubProfile && riotId.toLowerCase() === String(state.homeRiotId || '').toLowerCase()) {
      setTimeout(() => { loadSummonerData(true, null, { silent: true }); }, 15000);
      setTimeout(() => { loadSummonerData(true, null, { silent: true }); }, 45000);
    }
    const dot = document.getElementById('lcuStatusDot');
    const lbl = document.getElementById('lcuStatusLabel');
    const badge = document.getElementById('liveModeBadge');
    const lolDirEl = document.getElementById('settingsLolDir');
    const inGameEl = document.getElementById('liveInGameBanner');

    if (lolDirEl && data.client.lolDir) {
      lolDirEl.textContent = data.client.lolDir;
    }

    if (data.client.lcuConnected) {
      if (!state.homeRiotId && data.client.summoner?.displayName && data.client.summoner.displayName.includes('#')) {
        const lcuRegion = data.client.summoner.region || document.getElementById('regionSelect')?.value || 'euw';
        saveHomeProfile(data.client.summoner.displayName, lcuRegion);
        loadSummonerData(true, null, { silent: false });
      }
      if (state.perf) state.perf.lastLivePollSig = '';
      dot.classList.add('online');
      if (data.client.phase === 'GameStart') {
        lbl.textContent = 'LoL: Cargando';
        fetchAndRenderLiveLobbyScout(true);
      } else if (data.client.phase === 'ChampSelect') {
        lbl.textContent = 'LoL: Champ Select';
      } else if (data.client.phase === 'InProgress' || data.client.phase === 'Reconnect') {
        lbl.textContent = 'LoL: En partida';
        fetchAndRenderLiveLobbyScout(!lobbyScoutUiState.lastAutoOpenedKey);
      } else {
        lbl.textContent = 'LoL: Conectado';
      }

      if (data.client.phase === 'ChampSelect' && data.client.champSelect && document.getElementById('autoSyncLcuCheck')?.checked) {
        const cs = data.client.champSelect;
        state.liveDraft.simulatorActive = false;
        state.liveDraft.position = cs.myPosition || 'MID';
        state.liveDraft.isBlindPick = cs.isBlindPick;
        if (cs.enemiesPickedCount === 0 && !cs.draftCompleted && !cs.myChampionId) {
          state.liveDraft.hideProvisionalBuilds = false;
        }
        state.liveDraft.allies = (cs.myTeam || []).filter(p => !p.isLocalPlayer).slice(0, 4);
        const enemyByRole = new Map((cs.theirTeam || []).map(e => [String(e.role || '').toUpperCase(), e]));
        state.liveDraft.enemies = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'].map(r =>
          enemyByRole.get(r) || { role: r, predictedRole: r, roleConfidence: 0, flexRoles: [], isFlex: false, name: '', ddKey: '', id: 0, icon: '' }
        );
        state.liveDraft.myTeamBans = [
          ...(cs.myTeamBans || []).slice(0, 5),
          ...Array(Math.max(0, 5 - (cs.myTeamBans || []).length)).fill(null)
        ];
        state.liveDraft.theirTeamBans = [
          ...(cs.theirTeamBans || []).slice(0, 5),
          ...Array(Math.max(0, 5 - (cs.theirTeamBans || []).length)).fill(null)
        ];
        state.liveDraft.bans = [...state.liveDraft.myTeamBans, ...state.liveDraft.theirTeamBans];
        state.liveDraft.myPick = {
          championId: cs.myChampionId || 0,
          name: cs.myChampionName || '',
          ddKey: cs.myChampionDdKey || '',
          icon: cs.myChampionIcon || '',
          isHovered: Boolean(cs.myHovered),
          isMyTurnNow: Boolean(cs.isMyTurnNow),
          myPickCompleted: Boolean(cs.myPickCompleted),
          canBanNow: Boolean(cs.canBanNow),
          myBanCompleted: Boolean(cs.myBanCompleted),
          myActionPhase: cs.myActionPhase || 'WAITING',
          timeLeftSec: Number(cs.timeLeftSec || 0)
        };
        const syncedPoolKey = data.evaluation?.context?.myCurrentPick?.poolKey || '';
        if (syncedPoolKey && syncedPoolKey !== state.liveDraft.lastSyncedPickKey) {
          state.liveDraft.selectedLoadoutKey = syncedPoolKey;
          state.liveDraft.hideProvisionalBuilds = false;
        } else if (!syncedPoolKey && state.liveDraft.lastSyncedPickKey) {
          state.liveDraft.selectedLoadoutKey = null;
        }
        state.liveDraft.lastSyncedPickKey = syncedPoolKey;
        state.liveDraft.evaluation = data.evaluation;
        if (badge) {
          badge.classList.add('live-active');
          badge.textContent = cs.draftCompleted
            ? `● DRAFT COMPLETO · ${cs.myPosition} · BUILDS LISTAS`
            : `● CHAMP SELECT (${cs.enemiesPickedCount ?? 0}/5) · ${cs.myPosition}`;
        }
        syncLiveModeVisibility();
        renderLiveDraftBoard();
        renderLiveEvaluationOutput();
        handleLiveMayhemClientUpdate(data.client);
      } else if (data.evaluation?.liveInGameAdvice) {
        const ig = data.evaluation.liveInGameAdvice;
        state.liveDraft.simulatorActive = false;
        if (document.getElementById('autoSyncLcuCheck')?.checked) {
          const igDdKey = String(data.client?.inGame?.championDdKey || ig.championName || '').replace(/[^A-Za-z0-9]/g, '');
          const igHit = state.staticData?.allChampions?.find(c => c.ddKey.toLowerCase() === igDdKey.toLowerCase() || c.name.toLowerCase() === String(ig.championName || '').toLowerCase());
          if (data.client?.inGame?.position) state.liveDraft.position = data.client.inGame.position;
          if (Array.isArray(data.client?.inGame?.allies) && data.client.inGame.allies.length) {
            state.liveDraft.allies = data.client.inGame.allies.slice(0, 4).map(a => ({
              id: a.id || 0,
              role: a.role || a.position || 'FLEX',
              name: a.name || a.championName || '',
              ddKey: a.ddKey || '',
              icon: a.icon || ''
            }));
          }
          const evalEnemies = data.evaluation?.context?.predictedEnemies || data.client?.inGame?.enemies || [];
          if (Array.isArray(evalEnemies) && evalEnemies.length) {
            const byRole = new Map();
            const flexPool = [];
            for (const e of evalEnemies) {
              const r = String(e.role || e.position || '').toUpperCase();
              const item = {
                role: r || 'FLEX',
                predictedRole: r || 'FLEX',
                roleConfidence: e.roleConfidence || (r && r !== 'FLEX' ? 95 : 0),
                flexRoles: e.flexRoles || [],
                isFlex: Boolean(e.isFlex),
                id: e.id || 0,
                name: e.name || e.championName || '',
                ddKey: e.ddKey || String(e.championName || '').replace(/[^A-Za-z]/g, ''),
                icon: e.icon || ''
              };
              if (['TOP', 'JGL', 'MID', 'ADC', 'SUP'].includes(r) && !byRole.has(r)) byRole.set(r, item);
              else flexPool.push(item);
            }
            state.liveDraft.enemies = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'].map(r =>
              byRole.get(r) || flexPool.shift() || { role: r, predictedRole: r, roleConfidence: 0, flexRoles: [], isFlex: false, name: '', ddKey: '', id: 0, icon: '' }
            );
          }
          state.liveDraft.myPick = {
            championId: igHit?.id || data.client?.inGame?.championId || 0,
            name: igHit?.name || ig.championName || '',
            ddKey: igHit?.ddKey || igDdKey,
            icon: igHit?.icon || data.client?.inGame?.championIcon || '',
            isHovered: false,
            isMyTurnNow: false,
            myPickCompleted: true,
            canBanNow: false,
            myActionPhase: 'LOCKED'
          };
          const syncedPoolKey = data.evaluation?.context?.myCurrentPick?.poolKey || '';
          if (syncedPoolKey && syncedPoolKey !== state.liveDraft.lastSyncedPickKey) {
            state.liveDraft.selectedLoadoutKey = syncedPoolKey;
          }
          state.liveDraft.lastSyncedPickKey = syncedPoolKey;
          state.liveDraft.evaluation = data.evaluation;
          renderLiveDraftBoard();
          renderLiveEvaluationOutput();
        }
        syncLiveModeVisibility();
        if (badge) {
          badge.classList.add('live-active');
          badge.textContent = data.client.phase === 'GameStart'
            ? `● CARGANDO PARTIDA · ${ig.championName}`
            : `● EN PARTIDA · ${ig.championName} (${ig.gameTimeFormatted})`;
        }
        renderInGameBanner(ig, data.evaluation);
        handleLiveMayhemClientUpdate(data.client);
      } else if (data.client.phase === 'ChampSelect' || data.client.phase === 'GameStart' || data.client.phase === 'InProgress' || data.client.phase === 'Reconnect') {
        state.liveDraft.simulatorActive = false;
        handleLiveMayhemClientUpdate(data.client);
        if (badge) {
          badge.classList.add('live-active');
          badge.textContent = data.client.phase === 'ChampSelect'
            ? '● CONECTANDO CHAMP SELECT...'
            : (data.client.phase === 'GameStart' ? '● CARGANDO PARTIDA · SINCRONIZANDO DRAFT...' : '● EN PARTIDA · SINCRONIZANDO DRAFT...');
        }
        syncLiveModeVisibility();
        if (state.liveDraft.evaluation) {
          renderLiveDraftBoard();
          renderLiveEvaluationOutput();
        }
      } else {
        handleLiveMayhemClientUpdate(data.client);
        if (badge) {
          badge.classList.remove('live-active');
          badge.textContent = state.liveDraft.simulatorActive ? 'SIMULADOR' : 'EN ESPERA';
        }
        if (inGameEl) inGameEl.hidden = true;
        syncLiveModeVisibility();
      }
    } else {
      const offlineSig = `OFF:${Boolean(state.liveDraft.simulatorActive)}`;
      if (state.perf.lastLivePollSig === offlineSig) return;
      state.perf.lastLivePollSig = offlineSig;
      handleLiveMayhemClientUpdate(null);
      dot.classList.remove('online');
      lbl.textContent = 'LoL: Cerrado';
      if (badge) {
        badge.classList.remove('live-active');
        badge.textContent = state.liveDraft.simulatorActive ? 'SIMULADOR' : 'EN ESPERA';
      }
      if (inGameEl) inGameEl.hidden = true;
      syncLiveModeVisibility();
    }
  } catch { /* ignore transient poll errors */ }
}

function fmtCdSec(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, '0')}`;
  }
  return `${s}s`;
}

async function triggerAppCooldownAction(payload) {
  try {
    await fetch('/api/overlays/cooldown', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    });
    if (state.liveDraft.lcuClient?.phase === 'InProgress' || state.liveDraft.lcuClient?.phase === 'Reconnect') {
      await pollLiveLolClient();
    } else {
      await refreshOverlaysPreview();
    }
  } catch { /* ignore */ }
}

function renderAdaptiveAndCooldownPanelHtml(adaptiveBuild, cooldownBoard) {
  const ab = adaptiveBuild;
  const cb = cooldownBoard;
  if (!ab && !cb) return '';

  const renderCdChip = (obj, isUlt = false) => {
    const locked = isUlt && !obj.unlocked;
    const cls = locked ? 'app-cd-locked' : (obj.active ? 'app-cd-down' : 'app-cd-ready');
    const txt = locked ? 'Nv.<6' : (obj.active ? fmtCdSec(obj.remainingSec) : `${obj.cdSec}s`);
    return `
      <button type="button" class="app-cd-chip ${cls}" data-app-cd-trigger="${esc(obj.timerKey)}" data-app-cd-dur="${obj.cdSec}" title="${esc(isUlt ? 'Ultimate R' : obj.name)} · Clic para iniciar/reiniciar">
        <img src="${esc(obj.icon)}" alt="" />
        <span class="mono" data-app-cd-exp="${obj.active ? obj.expiresAtMs : 0}" data-app-cd-idle="${locked ? 'Nv.<6' : `${obj.cdSec}s`}">${esc(txt)}</span>
        ${obj.active ? `<span class="app-cd-trim" data-app-cd-trim="${esc(obj.timerKey)}">-15s</span>` : ''}
      </button>
    `;
  };

  return `
    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 8px; margin-top: 8px;">
      ${ab ? `
        <div class="draft-section-box" style="border-color: rgba(244,63,94,0.3);">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:5px; flex-wrap:wrap;">
            <span class="badge badge-crimson mono">${uiIcon('bolt', 12)} BUILD ADAPTATIVA EN VIVO</span>
            <span class="mono" style="font-size:0.68rem; color:var(--gold); font-weight:800;">${esc(ab.routeLabel)}</span>
          </div>
          ${Array.isArray(ab.availableModes) && ab.availableModes.length ? `
            <div style="display:flex; align-items:center; gap:4px; margin-bottom:6px; flex-wrap:wrap;">
              <span class="mono" style="font-size:0.6rem; color:var(--text-dim);">BASE DRAFT:</span>
              ${ab.availableModes.map(m => `
                <button type="button" class="btn btn-xs ${ab.selectedMode === m.mode ? 'btn-primary' : ''}" data-ab-mode="${esc(m.mode)}" data-ab-champ="${esc(ab.championName || '')}" style="font-size:0.62rem; padding:2px 6px;">
                  ${esc(m.shortTag)}
                </button>
              `).join('')}
            </div>
          ` : ''}
          ${ab.threats?.length ? `
            <div style="display:flex; flex-wrap:wrap; gap:4px; margin-bottom:6px;">
              ${ab.threats.map(t => `<span class="badge mono" style="border-color:${t.badgeColor}; color:${t.badgeColor}; font-size:0.62rem;">${uiIcon('alert', 11)} ${esc(t.championName)} ${esc(t.kda)} · ${esc(t.tag)}</span>`).join('')}
            </div>
          ` : ''}
          ${ab.nextBuy ? `
            <div style="display:flex; align-items:center; gap:8px; padding:6px; border-radius:8px; background:rgba(16,185,129,0.08); border:1px solid rgba(52,211,153,0.35); margin-bottom:6px;">
              <img src="${esc(ab.nextBuy.icon)}" style="width:28px;height:28px;border-radius:6px;" alt="" />
              <div style="min-width:0; flex:1;">
                <div style="font-size:0.74rem; font-weight:800; color:${ab.nextBuy.readyNow ? '#6ee7b7' : '#fde68a'};">
                  ${ab.nextBuy.readyNow ? '✓ Compra ya:' : `Faltan ${ab.nextBuy.goldNeeded}G →`} ${esc(ab.nextBuy.name)}
                </div>
                <div style="font-size:0.65rem; color:var(--text-muted);">${esc(ab.nextBuy.reason)}</div>
              </div>
            </div>
          ` : ''}
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            ${(ab.items || []).map(it => `
              <div title="${esc(it.name)} (${it.pivotTag}) — ${esc(it.reason)}" style="position:relative; opacity:${it.owned ? '1' : it.isNext ? '1' : '0.72'}; border:${it.isNext ? '1.5px solid #34d399' : '1px solid rgba(255,255,255,0.12)'}; border-radius:6px; padding:2px; background:#08080c;">
                <img src="${esc(it.icon)}" style="width:28px;height:28px;border-radius:4px;display:block;" alt="" />
                ${it.owned ? '<span style="position:absolute;bottom:-3px;right:-3px;font-size:9px;background:#10b981;color:#04120c;border-radius:99px;padding:0 3px;font-weight:900;">✓</span>' : ''}
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${cb ? `
        <div class="draft-section-box" style="border-color: rgba(56,189,248,0.35);">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:5px;">
            <span class="badge badge-cyan mono">⏱ COOLDOWNS EN VIVO (CLIC PARA MARCAR)</span>
            <span class="mono" style="font-size:0.63rem; color:var(--text-muted);">Auto: Nv + AH + Runas OP.GG + Misiones</span>
          </div>
          ${cb.allyTeammateUlts?.length ? `
            <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:6px;">
              ${cb.allyTeammateUlts.map(m => {
                const u = m.ult;
                return `
                  <button type="button" class="app-cd-chip ${!u.unlocked ? 'app-cd-locked' : u.active ? 'app-cd-warn' : 'app-cd-ready'}" data-app-cd-trigger="${esc(u.timerKey)}" data-app-cd-dur="${u.cdSec}" title="Ulti R de ${esc(m.championName)} (Total UH: ${m.totalUltHaste}${m.autoRuneTags?.length ? ' · ' + m.autoRuneTags.join(', ') : ''})">
                    <img src="${esc(m.champIcon)}" alt="" />
                    <span class="mono" data-app-cd-exp="${u.active ? u.expiresAtMs : 0}" data-app-cd-idle="${!u.unlocked ? 'Nv.<6' : `R ${u.cdSec}s`}">${esc(!u.unlocked ? 'Nv.<6' : u.active ? fmtCdSec(u.remainingSec) : `R ${u.cdSec}s`)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          ` : ''}
          <div style="display:flex; flex-direction:column; gap:4px;">
            ${(cb.enemies || []).map(en => {
              const autoTxt = en.autoRuneTags?.length ? en.autoRuneTags.join(' · ') : 'Auto · Sin AH runas';
              return `
              <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap; padding:3px 5px; border-radius:6px; background:rgba(16,18,24,0.85);">
                <img src="${esc(en.champIcon)}" style="width:20px;height:20px;border-radius:4px;" alt="" />
                <span class="mono" style="font-size:0.66rem; font-weight:800; min-width:74px;">${esc(en.championName)} Nv.${en.level}</span>
                ${renderCdChip(en.spellD, false)}
                ${renderCdChip(en.spellF, false)}
                ${renderCdChip(en.ult, true)}
                <span class="mono" style="margin-left:auto; font-size:0.6rem; color:#93c5fd;" title="Calculado automáticamente (${esc(en.runeSource === 'opgg' ? 'Árbol real + Meta OP.GG' : 'Árbol real + Heurística')})">AH:${en.totalAH} · SH:${en.totalSumHaste} · UH:${en.totalUltHaste} (${esc(autoTxt)})</span>
              </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function bindAdaptiveCooldownButtons(container) {
  if (!container) return;
  container.querySelectorAll('[data-app-cd-trim]').forEach(el => {
    el.addEventListener('click', e => {
      e.stopPropagation();
      triggerAppCooldownAction({ action: 'trim15', timerKey: el.dataset.appCdTrim });
    });
  });
  container.querySelectorAll('[data-app-cd-trigger]').forEach(btn => {
    btn.addEventListener('click', () => {
      triggerAppCooldownAction({
        action: 'trigger',
        timerKey: btn.dataset.appCdTrigger,
        durationSec: Number(btn.dataset.appCdDur || 60)
      });
    });
  });
  container.querySelectorAll('[data-app-rune-p]').forEach(btn => {
    btn.addEventListener('click', () => {
      const isCurrentlyOn = btn.classList.contains('on');
      triggerAppCooldownAction({
        action: 'toggleRune',
        playerKey: btn.dataset.appRuneP,
        runeKey: btn.dataset.appRuneK,
        value: !isCurrentlyOn
      });
    });
  });
  container.querySelectorAll('[data-ab-mode]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const buildMode = btn.dataset.abMode || 'comp';
      const champDdKey = btn.dataset.abChamp || '';
      state.liveDraft.buildMode = buildMode;
      try {
        await fetch('/api/live/select-build', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ champDdKey, buildMode })
        });
      } catch { /* ignore */ }
      if (state.liveDraft?.evaluation) renderLiveEvaluationOutput();
      if (typeof pollLiveLolClient === 'function') pollLiveLolClient();
      if (typeof refreshOverlaysPreview === 'function') refreshOverlaysPreview();
    });
  });
}

function renderInGameBanner(ig, evaluation = null) {
  const el = document.getElementById('liveInGameBanner');
  if (!el) return;
  el.hidden = false;
  const pct = ig.nextCoreItem?.gold
    ? Math.min(100, Math.round((ig.currentGold / ig.nextCoreItem.gold) * 100))
    : 100;

  el.innerHTML = `
    <div class="ingame-banner" style="flex-direction:column; align-items:stretch;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
        <div style="min-width: 220px; flex: 1;">
          <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span class="badge ${ig.isLoadingScreen ? 'badge-cyan' : 'badge-emerald'} mono">${ig.isLoadingScreen ? '⏳ CARGANDO PARTIDA' : `EN PARTIDA ${esc(ig.gameTimeFormatted)}`}</span>
            <strong style="font-size: 0.88rem;">${esc(ig.championName)}${ig.isLoadingScreen ? '' : ` Nv.${ig.level}`}</strong>
            <span class="mono" style="color: var(--gold); font-weight: 800;">${ig.currentGold}G</span>
            ${ig.isLoadingScreen ? '<span class="mono" style="font-size: 0.72rem; color: var(--text-muted);">Draft completo sincronizado</span>' : `<span class="mono" style="font-size: 0.72rem; color: var(--text-muted);">${ig.kills}/${ig.deaths}/${ig.assists} · ${ig.csPerMin} CS/m</span>`}
          </div>
          <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 3px;">${ig.isLoadingScreen ? 'Revisa tus builds, runas, bans y matchups mientras termina la pantalla de carga.' : esc(ig.kpiAlert)}</div>
        </div>

        ${ig.nextCoreItem ? `
          <div style="display: flex; align-items: center; gap: 8px; background: var(--bg-base); padding: 6px 10px; border-radius: 8px; border: 1px solid var(--border-bright); min-width: 215px;">
            <img src="${esc(ig.nextCoreItem.icon)}" style="width: 34px; height: 34px; border-radius: 6px;" alt="${esc(ig.nextCoreItem.name)}" />
            <div style="flex: 1;">
              <div style="display: flex; justify-content: space-between; font-size: 0.72rem; font-weight: 700;">
                <span class="mono" style="color: var(--emerald);">${pct}%</span>
                <span style="color: var(--text-muted);">para ${esc(ig.nextCoreItem.name)}</span>
              </div>
              <div class="pct-bar" style="margin-top: 4px;">
                <div class="pct-fill" style="width: ${pct}%; background: ${pct >= 100 ? '#34d399' : '#f59e0b'};"></div>
              </div>
            </div>
          </div>
        ` : ''}
      </div>
      ${renderAdaptiveAndCooldownPanelHtml(evaluation?.adaptiveBuild, evaluation?.cooldownBoard)}
    </div>
  `;
  bindAdaptiveCooldownButtons(el);
}

async function runLiveDraftEvaluation() {
  if (!state.staticData) return;
  const ld = state.liveDraft;
  const riotId = getActiveRiotId();
  const region = document.getElementById('regionSelect')?.value || state.homeRegion || 'euw';
  const sb = state.summonerBundle;
  const compactSummonerContext = sb ? {
    summoner: sb.summoner,
    champDiagnostics: sb.champDiagnostics,
    corePoolSummary: sb.corePoolSummary
  } : null;

  const ev = await fetch('/api/live/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      position: ld.position,
      isBlindPick: ld.isBlindPick,
      allies: ld.allies,
      enemies: ld.enemies,
      bans: ld.bans.filter(Boolean),
      myPick: ld.myPick,
      preferredChampKey: ld.selectedLoadoutKey || null,
      championPool: state.championPool,
      autoPredictRoles: ld.autoPredictRoles,
      riotId,
      region,
      summonerContext: compactSummonerContext
    })
  }).then(r => r.json());

  if (ld.autoPredictRoles && Array.isArray(ev?.context?.predictedEnemies) && ev.context.predictedEnemies.length === 5) {
    ld.enemies = ev.context.predictedEnemies;
  }
  ld.isBlindPick = Boolean(ev?.context?.isBlindPick);
  ld.evaluation = ev;
  syncLiveModeVisibility();
  renderLiveDraftBoard();
  renderLiveEvaluationOutput();
}

function openLivePickerForTarget() {
  const ld = state.liveDraft;
  const panel = document.getElementById('livePickerPanel');
  const labelEl = document.getElementById('liveActiveSlotLabel');
  const searchEl = document.getElementById('liveChampSearch');
  const lcuModeRow = document.getElementById('livePickerLcuModeRow');
  if (!panel) return;

  const grpName = ld.activeTarget.group === 'evalChamp'
    ? `EVALUAR BUILDS Y RUNAS (${ld.position})`
    : ld.activeTarget.group === 'myPick'
      ? `TU PICK ACTUAL (${ld.position})`
      : ld.activeTarget.group === 'allies'
        ? `ALIADO ${ld.allies[ld.activeTarget.index]?.role || ''}`
        : ld.activeTarget.group === 'bans'
          ? `BAN #${ld.activeTarget.index + 1}`
          : `RIVAL ${ld.enemies[ld.activeTarget.index]?.role || ''}`;
  if (labelEl) labelEl.textContent = grpName;
  const inRealCs = Boolean(ld.lcuClient?.lcuConnected && ld.lcuClient?.phase === 'ChampSelect');
  if (lcuModeRow) {
    lcuModeRow.hidden = !(inRealCs && (ld.activeTarget.group === 'myPick' || ld.activeTarget.group === 'bans'));
    document.getElementById('pickerModeHoverBtn')?.classList.toggle('active', !ld.pickerLockMode);
    document.getElementById('pickerModeLockBtn')?.classList.toggle('active', Boolean(ld.pickerLockMode));
  }
  panel.hidden = false;
  panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  if (searchEl) {
    searchEl.value = '';
    searchEl.focus();
  }
  renderLivePicker();
}

function normLiveSearchText(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

function renderLivePicker() {
  if (!state.staticData) return;
  const ld = state.liveDraft;
  const rawQ = (document.getElementById('liveChampSearch')?.value || '').toLowerCase().trim();
  const normQ = normLiveSearchText(rawQ);
  const champs = state.staticData.allChampions.filter(c =>
    !rawQ ||
    c.name.toLowerCase().includes(rawQ) ||
    c.ddKey.toLowerCase().includes(rawQ) ||
    (normQ && (normLiveSearchText(c.name).includes(normQ) || normLiveSearchText(c.ddKey).includes(normQ)))
  );
  const grid = document.getElementById('liveChampGrid');
  if (!grid) return;

  grid.innerHTML = champs.map(c => `
    <div class="champ-pick-item live-pick-champ" data-dd="${esc(c.ddKey)}" data-name="${esc(c.name)}" data-id="${c.id}" data-icon="${esc(c.icon)}">
      <img src="${esc(c.icon)}" loading="lazy" alt="${esc(c.name)}" />
      <span>${esc(c.name)}</span>
    </div>
  `).join('');

  grid.querySelectorAll('.live-pick-champ').forEach(el => {
    el.addEventListener('click', async () => {
      const picked = {
        name: el.dataset.name,
        ddKey: el.dataset.dd,
        id: Number(el.dataset.id),
        icon: el.dataset.icon
      };
      const { group, index } = ld.activeTarget;
      const inRealCs = Boolean(ld.lcuClient?.lcuConnected && ld.lcuClient?.phase === 'ChampSelect');
      const inRealInGame = Boolean(ld.lcuClient?.lcuConnected && ['GameStart', 'InProgress', 'Reconnect'].includes(ld.lcuClient?.phase || ''));
      const panel = document.getElementById('livePickerPanel');
      if (panel) panel.hidden = true;

      if (group === 'evalChamp') {
        ld.selectedLoadoutKey = picked.ddKey.toLowerCase();
        ld.hideProvisionalBuilds = false;
        ld.showProvisionalBuilds = true;
        ld.toast = null;
        if ((inRealCs || inRealInGame) && document.getElementById('autoSyncLcuCheck')?.checked) {
          await pollLiveLolClient();
          return;
        }
        await runLiveDraftEvaluation();
        return;
      }

      if (group === 'myPick') {
        if (inRealCs) {
          await triggerLcuChampSelectAction({
            actionType: 'pick',
            championId: picked.id,
            name: picked.name,
            ddKey: picked.ddKey,
            icon: picked.icon,
            lockIn: Boolean(ld.pickerLockMode)
          });
          return;
        }
        if (inRealInGame && document.getElementById('autoSyncLcuCheck')?.checked) {
          ld.selectedLoadoutKey = picked.ddKey.toLowerCase();
          ld.hideProvisionalBuilds = false;
          ld.showProvisionalBuilds = true;
          await pollLiveLolClient();
          return;
        }
        ld.myPick = {
          championId: picked.id,
          name: picked.name,
          ddKey: picked.ddKey,
          icon: picked.icon,
          isHovered: !ld.pickerLockMode,
          isMyTurnNow: false,
          myPickCompleted: Boolean(ld.pickerLockMode)
        };
        ld.selectedLoadoutKey = picked.ddKey.toLowerCase();
        ld.hideProvisionalBuilds = false;
        ld.showProvisionalBuilds = true;
      } else if (group === 'allies' && ld.allies[index]) {
        ld.allies[index] = { ...ld.allies[index], ...picked };
      } else if (group === 'bans') {
        if (inRealCs) {
          await triggerLcuChampSelectAction({
            actionType: 'ban',
            championId: picked.id,
            name: picked.name,
            ddKey: picked.ddKey,
            icon: picked.icon,
            lockIn: Boolean(ld.pickerLockMode)
          });
          return;
        }
        ld.bans[index] = picked;
      } else if (group === 'enemies' && ld.enemies[index]) {
        ld.enemies[index] = {
          ...ld.enemies[index],
          ...picked,
          fixedRole: ld.autoPredictRoles ? '' : ld.enemies[index].role,
          predictedRole: '',
          roleConfidence: 0
        };
        if (ld.enemies[index].role === ld.position) ld.isBlindPick = false;
      }
      runLiveDraftEvaluation();
    });
  });
}

const SHARD_META_BY_ID = {
  5008: { name: '+9 Fuerza Adaptable', icon: 'https://ddragon.leagueoflegends.com/cdn/img/perk-images/StatMods/StatModsAdaptiveForceIcon.png' },
  5005: { name: '+10% Velocidad de Ataque', icon: 'https://ddragon.leagueoflegends.com/cdn/img/perk-images/StatMods/StatModsAttackSpeedIcon.png' },
  5007: { name: '+8 Aceleración de Habilidades', icon: 'https://ddragon.leagueoflegends.com/cdn/img/perk-images/StatMods/StatModsCDRScalingIcon.png' },
  5001: { name: '+10–180 Vida escalable', icon: 'https://ddragon.leagueoflegends.com/cdn/img/perk-images/StatMods/StatModsHealthScalingIcon.png' },
  5011: { name: '+65 Vida plana', icon: 'https://ddragon.leagueoflegends.com/cdn/img/perk-images/StatMods/StatModsHealthPlusIcon.png' },
  5013: { name: '+10% Tenacidad', icon: 'https://ddragon.leagueoflegends.com/cdn/img/perk-images/StatMods/StatModsTenacityIcon.png' },
  5010: { name: '+2% Velocidad de Movimiento', icon: 'https://ddragon.leagueoflegends.com/cdn/img/perk-images/StatMods/StatModsMovementSpeedIcon.png' }
};

function resolvePerkVisual(perkId) {
  const id = Number(perkId || 0);
  if (SHARD_META_BY_ID[id]) return { id, ...SHARD_META_BY_ID[id], isShard: true };
  const fromCatalog = state.staticData?.runeById?.[id] || state.staticData?.runeById?.[String(id)];
  if (fromCatalog) return { id, name: fromCatalog.name || `Runa ${id}`, icon: fromCatalog.icon || '', isShard: false };
  return { id, name: `Runa ${id}`, icon: '', isShard: false };
}

function renderLiveDraftBoard() {
  if (!state.staticData) return;
  const ld = state.liveDraft;
  const ev = ld.evaluation;
  const cs = ld.lcuClient?.champSelect;
  const inRealCs = Boolean(ld.lcuClient?.lcuConnected && ld.lcuClient?.phase === 'ChampSelect' && cs);

  // Update YOUR LANE buttons & per-role mains count
  const poolMains = state.championPool?.mains || [];
  document.querySelectorAll('#livePosBtns .seg-btn').forEach(b => {
    const roleCode = b.dataset.lpos;
    b.classList.toggle('active', roleCode === ld.position);
    const subEl = b.querySelector('[data-lane-sub]');
    if (subEl) {
      const cnt = poolMains.filter(m => !m.roles?.length || m.roles.includes(roleCode)).length;
      subEl.textContent = cnt > 0 ? `${cnt} Main${cnt > 1 ? 's' : ''} en pool` : 'Carry Meta';
    }
  });
  document.querySelectorAll('#liveBlindBtns .seg-btn').forEach(b => b.classList.toggle('active', (b.dataset.blind === '1') === ld.isBlindPick));

  // Top status bar + Turn badge + Live Timer Clock
  const statusTextEl = document.getElementById('tpStatusText');
  const turnPillEl = document.getElementById('tpTurnPill');
  const timerClockEl = document.getElementById('tpTimerClock');
  const curPick = ev?.context?.myCurrentPick || ld.myPick;
  const hasCurPick = Boolean(curPick?.name || curPick?.ddKey);
  const selKey = String(ld.selectedLoadoutKey || '').toLowerCase();
  const chosenRec = ev?.recommendations?.find(r => r.key === selKey || String(r.ddKey || '').toLowerCase() === selKey) || ev?.bestPick;

  if (statusTextEl) {
    if (inRealCs) {
      statusTextEl.textContent = `Champ Select · ${cs.myPosition || ld.position} y ${cs.enemiesPickedCount || 0} picks rivales cargados del Cliente LoL`;
    } else if (ev?.liveInGameAdvice) {
      statusTextEl.textContent = `En Partida · ${ev.liveInGameAdvice.championName} (${ev.liveInGameAdvice.gameTimeFormatted})`;
    } else {
      statusTextEl.textContent = `Simulador de Draft · ${ld.position} ${ev?.context?.enemyLaner ? `vs ${ev.context.enemyLaner}` : '(Blind Pick)'}`;
    }
  }
  if (turnPillEl) {
    turnPillEl.classList.remove('is-wait', 'is-ban');
    if (inRealCs) {
      const ph = cs.myActionPhase || 'WAITING';
      if (ph === 'BAN_TURN') {
        turnPillEl.textContent = 'Tu turno de banear';
        turnPillEl.classList.add('is-ban');
      } else if (ph === 'PICK_TURN') {
        turnPillEl.textContent = 'Tu turno de pickear';
      } else if (ph === 'LOCKED') {
        turnPillEl.textContent = 'Pick fijado';
      } else {
        turnPillEl.textContent = cs.timerPhase === 'FINALIZATION' ? 'Finalización' : 'Esperando turno';
        turnPillEl.classList.add('is-wait');
      }
    } else {
      turnPillEl.textContent = ld.isBlindPick ? 'Simulador Blind' : 'Simulador Counter';
      turnPillEl.classList.add('is-wait');
    }
  }
  if (timerClockEl) {
    if (inRealCs && Number(cs.timeLeftSec || 0) > 0) {
      const sec = Number(cs.timeLeftSec || 0);
      timerClockEl.hidden = false;
      timerClockEl.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    } else {
      timerClockEl.hidden = true;
    }
  }

  // Left 5 Ally Bans (0..4) & Right 5 Enemy Bans (5..9)
  const paddedBans = [...(ld.bans || []), ...Array(10).fill(null)].slice(0, 10);
  const renderBanRow = (sliceStart, isEnemy) => paddedBans.slice(sliceStart, sliceStart + 5).map((bn, offset) => {
    const idx = sliceStart + offset;
    const sel = ld.activeTarget.group === 'bans' && ld.activeTarget.index === idx;
    return `
      <button type="button" class="tp-ban-cell ${bn ? 'is-filled' : ''} ${sel ? 'selected' : ''}" data-dgroup="bans" data-didx="${idx}" title="${bn ? `Ban: ${esc(bn.name)}` : `Añadir ban ${isEnemy ? 'rival' : 'aliado'}`}">
        ${bn?.icon ? `<img src="${esc(bn.icon)}" alt="${esc(bn.name)}" />` : uiIcon('x', 12)}
      </button>
    `;
  }).join('');
  const allyBanEl = document.getElementById('tpAllyBanSlots');
  const enemyBanEl = document.getElementById('tpEnemyBanSlots');
  if (allyBanEl) allyBanEl.innerHTML = renderBanRow(0, false);
  if (enemyBanEl) enemyBanEl.innerHTML = renderBanRow(5, true);

  // Left column: YOUR TEAM (5 roles with TÚ highlighted in lime)
  const ROLE_TAG_SHORT = { TOP: 'TOP', JGL: 'JG', MID: 'MID', ADC: 'BOT', SUP: 'SUP' };
  const allRoles = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];
  document.getElementById('liveAllySlots').innerHTML = allRoles.map(role => {
    if (role === ld.position) {
      const selMe = ld.activeTarget.group === 'myPick';
      const displayIcon = hasCurPick ? (curPick.icon || chosenRec?.portrait) : (chosenRec?.portrait || '');
      const statusTxt = curPick?.myPickCompleted
        ? 'Tú · Fijado'
        : hasCurPick
          ? 'Tú · tu pick (Hover)'
          : curPick?.isMyTurnNow
            ? 'Tu turno de pickear'
            : 'Tú · Sin pick';
      const displayName = hasCurPick ? curPick.name : (chosenRec ? `${chosenRec.name} (Sug.)` : 'Elegir mi pick');
      return `
        <button type="button" class="tp-team-slot is-me ${selMe ? 'selected' : ''}" data-dgroup="myPick" data-didx="0" title="Tu campeón actual en Champ Select (clic para cambiar o simular)">
          <span class="tp-slot-role-tag mono">${esc(ROLE_TAG_SHORT[role] || role)}</span>
          ${displayIcon ? `<img src="${esc(displayIcon)}" alt="${esc(displayName)}" />` : `<span class="tp-slot-ph">${uiIcon('star', 14)}</span>`}
          <div class="tp-slot-txt">
            <div class="tp-slot-cname">${esc(displayName)}</div>
            <div class="tp-slot-csub">${esc(statusTxt)}</div>
          </div>
        </button>
      `;
    }
    const realIdx = ld.allies.findIndex(a => a.role === role);
    const al = realIdx !== -1 ? ld.allies[realIdx] : { role, name: '', icon: '' };
    const sel = ld.activeTarget.group === 'allies' && ld.activeTarget.index === realIdx;
    return `
      <button type="button" class="tp-team-slot ${sel ? 'selected' : ''}" data-dgroup="allies" data-didx="${realIdx}">
        <span class="tp-slot-role-tag mono">${esc(ROLE_TAG_SHORT[role] || role)}</span>
        ${al.icon ? `<img src="${esc(al.icon)}" alt="${esc(al.name)}" />` : `<span class="tp-slot-ph">+</span>`}
        <div class="tp-slot-txt">
          <div class="tp-slot-cname">${esc(al.name || 'Por elegir')}</div>
          <div class="tp-slot-csub">${al.name ? 'Fijado' : 'Clic para asignar'}</div>
        </div>
      </button>
    `;
  }).join('');

  // Auto-Role toggle button state
  const autoRoleBtn = document.getElementById('toggleAutoRoleBtn');
  if (autoRoleBtn) {
    autoRoleBtn.textContent = ld.autoPredictRoles ? 'Auto-Rol: ON' : 'Auto-Rol: OFF';
    autoRoleBtn.style.borderColor = ld.autoPredictRoles ? 'var(--emerald)' : 'var(--border)';
    autoRoleBtn.style.color = ld.autoPredictRoles ? 'var(--emerald)' : 'var(--text-muted)';
  }

  // Right column: ENEMY TEAM (5 roles predicted + mirror lane highlighted in red)
  const ROLE_PROB_LBL = { TOP: 'top probable', JGL: 'jungla probable', MID: 'mid probable', ADC: 'bot probable', SUP: 'support probable' };
  document.getElementById('liveEnemySlots').innerHTML = ld.enemies.map((en, i) => {
    const sel = ld.activeTarget.group === 'enemies' && ld.activeTarget.index === i;
    const isMyMirror = en.role === ld.position;
    const confPct = Number(en.roleConfidence || 0);
    const flexList = Array.isArray(en.flexRoles) ? en.flexRoles : [];
    const flexTip = flexList.length
      ? `Probabilidades: ${flexList.map(f => `${f.role} ${f.pct}%`).join(' · ')}`
      : `Rol probable: ${en.role}`;
    const subTxt = !en.name
      ? (isMyMirror ? 'Tu línea (sin revelar)' : 'Por revelar')
      : isMyMirror
        ? `Tu línea (${confPct || 95}%)`
        : `${ROLE_PROB_LBL[en.role] || en.role}${en.isFlex && flexList[1] ? ` · o ${flexList[1].role}` : ''}`;
    return `
      <button type="button" class="tp-team-slot is-enemy ${isMyMirror ? 'is-enemy-lane' : ''} ${sel ? 'selected' : ''}" data-dgroup="enemies" data-didx="${i}" title="${esc(flexTip)}">
        <span class="tp-slot-role-tag mono">${esc(ROLE_TAG_SHORT[en.role] || en.role)}</span>
        ${en.icon ? `<img src="${esc(en.icon)}" alt="${esc(en.name)}" />` : `<span class="tp-slot-ph">?</span>`}
        <div class="tp-slot-txt">
          <div class="tp-slot-cname">${esc(en.name || 'Por revelar')}</div>
          <div class="tp-slot-csub">${esc(subTxt)}</div>
        </div>
      </button>
    `;
  }).join('');

  document.querySelectorAll('[data-dgroup]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.didx);
      if (idx < 0) return;
      const grp = btn.dataset.dgroup;
      const inRealInGame = Boolean(ld.lcuClient?.lcuConnected && ['GameStart', 'InProgress', 'Reconnect'].includes(ld.lcuClient?.phase || ''));
      if (inRealInGame && document.getElementById('autoSyncLcuCheck')?.checked && (grp === 'allies' || grp === 'enemies')) {
        const slotObj = grp === 'allies' ? ld.allies[idx] : ld.enemies[idx];
        const slotKey = String(slotObj?.ddKey || slotObj?.name || '').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
        if (slotKey) {
          ld.selectedLoadoutKey = slotKey;
          ld.hideProvisionalBuilds = false;
          ld.showProvisionalBuilds = true;
          ld.toast = `Viendo builds y runas de ${slotObj.name || slotObj.ddKey}.`;
          pollLiveLolClient();
          return;
        }
      }
      ld.activeTarget = { group: grp, index: idx };
      renderLiveDraftBoard();
      openLivePickerForTarget();
    });
  });
}

async function syncDraftBuildSelectionToServer(champDdKey, activeBuild) {
  if (!activeBuild) return;
  try {
    await fetch('/api/live/select-build', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        championId: Number(state.liveDraft?.myPick?.championId || 0),
        champDdKey: champDdKey || '',
        buildMode: activeBuild.mode || state.liveDraft.buildMode || 'comp',
        buildLabel: activeBuild.label || activeBuild.selectedRouteName || '',
        itemIds: Array.isArray(activeBuild.buildItems) ? activeBuild.buildItems.map(it => String(it.id)) : []
      })
    });
  } catch { /* ignore */ }
}

function orderUiSpellsFlashOnF(spells = []) {
  const arr = Array.isArray(spells) ? spells.filter(Boolean) : [];
  if (arr.length >= 2 && Number(arr[0]?.id) === 4 && Number(arr[1]?.id) !== 4) {
    return [arr[1], arr[0]];
  }
  return arr;
}

async function importAllToClient(buildObj, ddKey) {
  const lines = [];

  try {
    const res = await fetch('/api/live/import-build', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        championId: Number(state.liveDraft?.myPick?.championId || 0),
        itemSet: buildObj.itemSetJson,
        champDdKey: ddKey,
        buildMode: buildObj.mode || state.liveDraft.buildMode || 'comp',
        buildLabel: buildObj.label || buildObj.selectedRouteName || '',
        itemIds: Array.isArray(buildObj.buildItems) ? buildObj.buildItems.map(it => String(it.id)) : []
      })
    }).then(r => r.json());
    if (res.error) throw new Error(res.error);
    try { await navigator.clipboard.writeText(JSON.stringify(res.exportedJson, null, 2)); } catch { /* ignore */ }
    lines.push(`✓ Build (${buildObj.label || 'Óptima'}): ${res.lcuSynced ? 'sincronizada en LCU' : 'guardada en Config/Champions'}`);
  } catch (err) {
    lines.push(`✕ Build: ${err.message}`);
  }

  try {
    const res = await fetch('/api/live/import-runes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        championId: Number(state.liveDraft?.myPick?.championId || 0),
        runes: buildObj.runes
      })
    }).then(r => r.json());
    if (res.error) throw new Error(res.error);
    lines.push(`✓ Runas: ${res.pageName}`);
  } catch (err) {
    lines.push(`✕ Runas: ${err.message}`);
  }

  try {
    const spList = orderUiSpellsFlashOnF(buildObj.summonerSpells);
    const res = await fetch('/api/live/apply-spells', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ spell1Id: spList[0].id, spell2Id: spList[1].id })
    }).then(r => r.json());
    if (res.error) throw new Error(res.error);
    lines.push(`✓ Summoners: ${spList[0].name} (D) + ${spList[1].name} (F)`);
  } catch (err) {
    lines.push(`✕ Summoners: solo en Champ Select activo (${err.message})`);
  }

  state.liveDraft.toast = lines.join('\n');
  renderLiveEvaluationOutput();
}

function renderLiveEvaluationOutput() {
  const ev = state.liveDraft.evaluation;
  if (!ev) return;

  const ctx = ev.context;
  const curPick = ctx.myCurrentPick || state.liveDraft.myPick || {};
  const hasCurPick = Boolean(curPick.name || curPick.ddKey);
  const cs = state.liveDraft.lcuClient?.champSelect || null;
  const inRealCs = Boolean(state.liveDraft.lcuClient?.lcuConnected && state.liveDraft.lcuClient?.phase === 'ChampSelect');

  // 1. Recommended Bans Strip
  const banRecBox = document.getElementById('liveBanRecsContainer');
  if (banRecBox) {
    const br = ev.banRecommendations;
    if (br) {
      const renderChip = (item, isMeta) => `
        <button type="button"
          class="ban-rec-chip ${isMeta ? 'meta-chip' : ''}"
          data-ban-rec-id="${item.id}"
          data-ban-rec-dd="${esc(item.ddKey)}"
          data-ban-rec-name="${esc(item.name)}"
          data-ban-rec-icon="${esc(item.icon || '')}"
          title="${esc(item.reason)} — Clic para ${inRealCs ? 'banear en el Cliente LoL' : 'simular ban'}">
          ${item.icon ? `<img src="${esc(item.icon)}" alt="${esc(item.name)}" />` : ''}
          <div class="ban-rec-chip-meta">
            <div class="ban-rec-name">${esc(item.name)}</div>
            <div class="ban-rec-tag mono">${esc(isMeta ? item.tag : item.severity)}</div>
          </div>
          <span class="mono" style="color:${isMeta ? '#fcd34d' : 'var(--neon-red)'}; display:inline-flex;">${uiIcon('ban', 13)}</span>
        </button>
      `;
      banRecBox.innerHTML = `
        <div>
          <div class="ban-rec-group-title">${uiIcon('swords', 12)} Counters de ${esc(br.forChampName || 'tu Pick')}</div>
          <div class="ban-rec-grid">
            ${(br.forMyPick || []).slice(0, 4).map(it => renderChip(it, false)).join('') || '<span class="text-muted" style="font-size:0.68rem;">Sin counters abiertos</span>'}
          </div>
        </div>
        <div>
          <div class="ban-rec-group-title">${uiIcon('flame', 12)} Bans Meta / Proteger Partida</div>
          <div class="ban-rec-grid">
            ${(br.generalMeta || []).slice(0, 4).map(it => renderChip(it, true)).join('') || '<span class="text-muted" style="font-size:0.68rem;">Sin amenazas abiertas</span>'}
          </div>
        </div>
      `;
      banRecBox.querySelectorAll('[data-ban-rec-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          triggerLcuChampSelectAction({
            actionType: 'ban',
            championId: Number(btn.dataset.banRecId),
            name: btn.dataset.banRecName,
            ddKey: btn.dataset.banRecDd,
            icon: btn.dataset.banRecIcon,
            lockIn: true
          });
        });
      });
    } else {
      banRecBox.innerHTML = '';
    }
  }

  const selKey = String(state.liveDraft.selectedLoadoutKey || '').toLowerCase();
  const poolKey = String(curPick.poolKey || '').toLowerCase();
  const chosenRec = (selKey ? ev.recommendations.find(r => r.key === selKey || String(r.ddKey || '').toLowerCase() === selKey) : null)
    || (poolKey ? ev.recommendations.find(r => r.key === poolKey || String(r.ddKey || '').toLowerCase() === poolKey) : null)
    || ev.bestPick;

  // Subtitle & Filter Tabs inside BEST PICKS FOR THIS GAME
  const bestSubEl = document.getElementById('tpBestPicksSub');
  if (bestSubEl) {
    bestSubEl.textContent = ctx.enemyLaner
      ? `· ${ctx.position.toLowerCase()} vs ${ctx.enemyLaner} (${ctx.enemyLanerConfidence >= 90 ? 'confirmado' : 'estimado'})`
      : `· ${ctx.position.toLowerCase()} (Blind Pick)`;
  }

  document.querySelectorAll('#tpPickFilterGroup [data-pfilter]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.pfilter === (state.liveDraft.pickFilter || 'all'));
  });

  const filterMode = state.liveDraft.pickFilter || 'all';
  let visiblePicks = [...ev.recommendations];
  if (filterMode === 'mains') {
    visiblePicks = ev.recommendations.filter(r => r.isUserMain || r.key === chosenRec.key);
  } else if (filterMode === 'meta') {
    visiblePicks = ev.recommendations.filter(r => !r.isUserMain || r.key === chosenRec.key);
  }
  visiblePicks = visiblePicks.slice(0, 7);
  if (!visiblePicks.some(r => r.key === chosenRec.key)) {
    visiblePicks.unshift(chosenRec);
    visiblePicks = visiblePicks.slice(0, 7);
  }

  document.getElementById('liveScoreCards').innerHTML = visiblePicks.map(r => {
    const isSelected = r.key === chosenRec.key;
    const wr = r.matchupVerdict?.winRatePct ?? (50 + (r.score - 7.3) * 2).toFixed(1);
    const wrColor = !r.available ? '#64748b' : Number(wr) >= 51.0 ? '#34d399' : Number(wr) >= 49.0 ? '#fbbf24' : '#fb7185';
    return `
      <div class="tp-pick-row ${isSelected ? 'selected-loadout' : ''} ${!r.available ? 'unavailable' : ''}" data-selchamp="${esc(r.ddKey || r.key)}">
        <div class="tp-pick-left">
          <img src="${esc(r.portrait)}" alt="${esc(r.name)}" />
          <div style="min-width: 0;">
            <div class="tp-pick-name-row">
              <span class="tp-pick-name">${esc(r.name)}</span>
              ${r.isUserMain ? `<span class="tp-tag-main mono">${uiIcon('star', 10)} ${r.userPoolTier === 'POCKET' ? 'POCKET' : 'MAIN'}</span>` : `<span class="tp-tag-meta mono">${uiIcon('bolt', 10)} CARRY META</span>`}
              ${r.isMyCurrentPick ? `<span class="badge badge-cyan mono" style="font-size:0.56rem; padding:1px 5px;">${r.myPickStatus === 'LOCKED' ? 'FIJADO' : 'HOVER'}</span>` : ''}
              ${!r.available ? `<span class="badge badge-crimson mono" style="font-size:0.56rem; padding:1px 5px;">${esc(r.unavailableReason)}</span>` : ''}
            </div>
            <div class="tp-pick-reason">${esc(r.teamFitSummary || `${r.matchupVerdict?.gamesLabel || ''} · ${r.tierLabel}`)}</div>
          </div>
        </div>
        <div class="tp-pick-right">
          ${r.available ? `
            <div class="tp-pick-quick-btns">
              <button type="button" class="btn btn-xs btn-icon" data-lcu-pick="hover" data-cid="${r.id}" data-cname="${esc(r.name)}" data-cdd="${esc(r.ddKey)}" data-cicon="${esc(r.portrait)}" title="Hover en LoL">${uiIcon('eye', 12)}</button>
              <button type="button" class="btn btn-emerald btn-xs btn-icon" data-lcu-pick="lock" data-cid="${r.id}" data-cname="${esc(r.name)}" data-cdd="${esc(r.ddKey)}" data-cicon="${esc(r.portrait)}" title="Pick + Lock en LoL">${uiIcon('lock', 12)}</button>
            </div>
          ` : ''}
          <span class="tp-pick-wr mono" style="color: ${wrColor};">${wr}%</span>
        </div>
      </div>
    `;
  }).join('');

  // Team Needs pills
  const needsEl = document.getElementById('tpTeamNeedsRow');
  if (needsEl) {
    const needs = Array.isArray(ctx.teamNeeds) && ctx.teamNeeds.length ? ctx.teamNeeds : [{ label: 'Daño equilibrado' }];
    needsEl.innerHTML = needs.map(n => `<span class="tp-need-pill">${esc(n.label)}</span>`).join('');
  }

  document.querySelectorAll('[data-lcu-pick]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      triggerLcuChampSelectAction({
        actionType: 'pick',
        championId: Number(btn.dataset.cid),
        name: btn.dataset.cname,
        ddKey: btn.dataset.cdd,
        icon: btn.dataset.cicon,
        lockIn: btn.dataset.lcuPick === 'lock'
      });
    });
  });

  document.querySelectorAll('[data-selchamp]').forEach(card => {
    card.addEventListener('click', () => {
      state.liveDraft.selectedLoadoutKey = String(card.dataset.selchamp || '').toLowerCase();
      state.liveDraft.toast = null;
      const inRealLive = Boolean(state.liveDraft.lcuClient?.lcuConnected && ['ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(state.liveDraft.lcuClient?.phase || ''));
      if (!inRealLive && !curPick.ddKey && !curPick.name) {
        runLiveDraftEvaluation();
      } else {
        renderLiveDraftBoard();
        renderLiveEvaluationOutput();
      }
    });
  });

  // Loadout & Matchup Verdict Section (#liveLoadoutContainer)
  const c = chosenRec;
  const isSingleCarry = Boolean(c.singleCarryMode);
  const compB = c.compBuild || c;
  const laneB = c.laneBuild || c;
  const snowB = c.snowballBuild || c;
  const offB = c.offmetaBuild || null;
  const allowedModes = offB ? ['lane', 'comp', 'snowball', 'offmeta'] : ['lane', 'comp', 'snowball'];
  const buildMode = isSingleCarry ? 'comp' : (allowedModes.includes(state.liveDraft.buildMode) ? state.liveDraft.buildMode : 'comp');
  const activeB = buildMode === 'lane'
    ? laneB
    : buildMode === 'snowball'
      ? snowB
      : (buildMode === 'offmeta' && offB)
        ? offB
        : compB;
  const draftDone = Boolean(ctx.draftCompleted || ev.liveInGameAdvice);
  const showBuildsNow = draftDone || hasCurPick || !state.liveDraft.hideProvisionalBuilds;

  if (!showBuildsNow) {
    const enemyCount = Number(ctx.enemiesCount || 0);
    const pctDone = Math.min(100, Math.round((enemyCount / 5) * 100));
    document.getElementById('liveLoadoutContainer').innerHTML = `
      <div class="draft-wait-card">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
          <span class="badge badge-gold mono">${uiIcon('clock', 12)} DRAFT EN CURSO (${enemyCount}/5 RIVALES)</span>
          <button id="toggleProvisionalBuildsBtn" class="btn btn-gold">${uiIcon('eye', 13)} Ver matchup y build ahora (${enemyCount}/5)</button>
        </div>
        <div class="pct-bar" style="margin-top:6px;"><div class="pct-fill" style="width:${pctDone}%; background:var(--gold);"></div></div>
      </div>
    `;
    document.getElementById('toggleProvisionalBuildsBtn')?.addEventListener('click', () => {
      state.liveDraft.hideProvisionalBuilds = false;
      state.liveDraft.showProvisionalBuilds = true;
      renderLiveEvaluationOutput();
    });
    return;
  }

  const enemyMirrorIdx = state.liveDraft.enemies.findIndex(e => e.role === ctx.position);
  const enemyMirrorObj = enemyMirrorIdx !== -1 ? state.liveDraft.enemies[enemyMirrorIdx] : null;
  const enemySplashUrl = enemyMirrorObj?.ddKey
    ? `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${enemyMirrorObj.ddKey}_0.jpg`
    : '';
  const mySplashUrl = c.splash || `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${c.ddKey}_0.jpg`;
  const ROLE_FULL_LABEL = { MID: 'Mid lane', TOP: 'Top lane', JGL: 'Jungla', ADC: 'Bot lane', SUP: 'Support' };
  const verdict = c.matchupVerdict || { code: 'EVEN', headline: 'IGUALADO', subtitle: 'Skill matchup', bars: 3, color: 'gold', winRatePct: 51.0, gamesLabel: 'Parche 26.23', summaryLine: '' };

  // Live LCU Sync Checks (Runes · Spells · Build)
  const recPerks = (activeB.runes?.selectedPerkIds || []).slice(0, 9).map(Number);
  const lcuPerks = (cs?.lcuRunePage?.selectedPerkIds || []).slice(0, 9).map(Number);
  const runesSynced = Boolean(cs && recPerks.length >= 6 && lcuPerks.length >= 6 && recPerks.every((id, idx) => id === lcuPerks[idx]));
  const uiSpells = orderUiSpellsFlashOnF(activeB.summonerSpells);
  const recSpellsOrdered = uiSpells.map(s => Number(s.id));
  const lcuSpells = cs ? [Number(cs.mySpell1Id || 0), Number(cs.mySpell2Id || 0)] : [];
  const spellsSynced = Boolean(cs && recSpellsOrdered.length === 2 && lcuSpells[0] === recSpellsOrdered[0] && lcuSpells[1] === recSpellsOrdered[1]);
  const buildSynced = Boolean(cs?.lcuSyncedItemSets?.some(s =>
    (c.id > 0 && s.associatedChampions.includes(Number(c.id))) ||
    s.uid.includes(String(c.ddKey || '').toLowerCase()) ||
    s.title.toLowerCase().includes(String(c.ddKey || '').toLowerCase())
  ));

  const perkList = (activeB.runes?.selectedPerkIds || []).slice(0, 9);
  const primaryPerks = perkList.slice(0, 4).map(resolvePerkVisual);
  const secPerks = perkList.slice(4, 6).map(resolvePerkVisual);
  const shardPerks = perkList.slice(6, 9).map(resolvePerkVisual);
  const skillChars = String(activeB.skillMax || c.skillMax || 'Q > E > W').split('>').map(s => s.trim()).filter(Boolean);

  document.getElementById('liveLoadoutContainer').innerHTML = `
    <!-- 3. YOU vs ENEMY LANER BANNER -->
    <div class="tp-matchup-hero">
      <div class="tp-hero-side" id="tpChangeMyChampBtn" title="Clic para evaluar o elegir cualquiera de los 173 campeones">
        <div class="tp-hero-splash" style="background-image: url('${esc(mySplashUrl)}');"></div>
        <img class="tp-hero-portrait" src="${esc(c.portrait)}" alt="${esc(c.name)}" />
        <div class="tp-hero-info">
          <div class="tp-hero-kicker mono">TÚ · ${c.isUserMain ? 'TU MAIN' : 'CARRY META'}</div>
          <div class="tp-hero-name">${esc(c.name)}</div>
          <div class="tp-hero-hint">${esc(ROLE_FULL_LABEL[ctx.position] || ctx.position)} · clic para cambiar campeón</div>
        </div>
      </div>

      <div class="tp-vs-badge mono">VS</div>

      <div class="tp-hero-side is-enemy" id="tpChangeEnemyChampBtn" title="Clic para cambiar el oponente de tu línea">
        ${enemySplashUrl ? `<div class="tp-hero-splash" style="background-image: url('${esc(enemySplashUrl)}');"></div>` : ''}
        ${enemyMirrorObj?.icon ? `<img class="tp-hero-portrait" src="${esc(enemyMirrorObj.icon)}" alt="${esc(enemyMirrorObj.name)}" />` : `<span class="tp-slot-ph" style="width:48px;height:48px;z-index:1;">?</span>`}
        <div class="tp-hero-info">
          <div class="tp-hero-kicker mono">RIVAL DE ${esc((ROLE_FULL_LABEL[ctx.position] || ctx.position).toUpperCase())}</div>
          <div class="tp-hero-name">${esc(enemyMirrorObj?.name || 'Blind Pick')}</div>
          <div class="tp-hero-hint">${enemyMirrorObj?.name ? `<span class="badge badge-gold mono" style="font-size:0.56rem;padding:1px 5px;">${ctx.enemyLanerConfidence >= 90 ? 'CONFIRMADO' : 'ESTIMADO'}</span> de sus picks · clic para cambiar` : 'Sin rival asignado · clic para elegir'}</div>
        </div>
      </div>
    </div>

    <!-- ENEMY TEAM HORIZONTAL STRIP -->
    <div class="tp-enemy-strip">
      <span class="tp-col-label" style="margin:0;">EQUIPO RIVAL</span>
      <div class="tp-enemy-strip-icons">
        ${state.liveDraft.enemies.map((en, idx) => `
          <button type="button" class="tp-strip-en-btn ${en.role === ctx.position ? 'is-active' : ''}" data-strip-enemy-idx="${idx}" title="${en.name ? `${en.name} (${en.role}) · Clic para editar` : `Asignar ${en.role}`}">
            ${en.icon ? `<img src="${esc(en.icon)}" alt="${esc(en.name)}" />` : `<span class="tp-strip-en-ph">?</span>`}
            <span class="mono">${esc(en.role === 'ADC' ? 'BOT' : en.role === 'JGL' ? 'JG' : en.role)}</span>
          </button>
        `).join('')}
      </div>
      <span style="font-size:0.71rem; color:var(--text-muted); margin-left:auto;">Tu rival de línea define la 3.ª build (Contra Matchup) de LoLalytics</span>
    </div>

    <!-- 4. MATCHUP VERDICT BANNER -->
    <div class="tp-verdict-card tone-${esc(verdict.color || 'gold')}">
      ${enemySplashUrl ? `<div class="tp-verdict-splash" style="background-image: url('${esc(enemySplashUrl)}');"></div>` : ''}
      <div class="tp-verdict-left">
        <div class="tp-verdict-title mono">${esc(verdict.headline)}</div>
        <div style="font-size:0.74rem; color:var(--text-muted); margin-top:2px;">${esc(verdict.subtitle)}</div>
        <div class="tp-verdict-bars">
          ${[1, 2, 3, 4].map(n => `<span class="tp-vbar ${n <= Number(verdict.bars || 2) ? 'on' : ''}"></span>`).join('')}
        </div>
        <div class="tp-verdict-summary">${esc(verdict.summaryLine)}</div>
      </div>
      <div class="tp-verdict-right">
        <div class="tp-verdict-wr mono">${verdict.winRatePct}%</div>
        <div class="tp-verdict-wr-sub">${esc(c.name)} ${enemyMirrorObj?.name ? `vs ${esc(enemyMirrorObj.name)}` : ctx.position}</div>
        <div class="tp-verdict-wr-sub mono">${esc(verdict.gamesLabel)}</div>
      </div>
    </div>

    <!-- 5. YOUR SETUP CARD -->
    <div class="tp-setup-card">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
        <div class="tp-col-label" style="margin:0;">TU CONFIGURACIÓN (YOUR SETUP)</div>
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          ${c.lolalyticsMeta ? `<span class="badge badge-emerald mono" style="font-size:0.62rem;">${uiIcon('chart', 11)} LoLalytics 1Trick (${Number(c.lolalyticsMeta.oneTrickGames || 0).toLocaleString('es-MX')}p · ${c.lolalyticsMeta.oneTrickWr}% WR)${snowB.hasMatchupData ? ` · Matchup ${snowB.matchupTierUsed === 'diamond_plus' ? 'D+' : '1Trick'}` : ''}</span>` : ''}
          ${activeB.bootReason ? `<span class="badge badge-cyan mono" style="font-size:0.64rem;">${uiIcon('shield', 11)} ${esc(activeB.bootReason)}</span>` : ''}
        </div>
      </div>

      ${isSingleCarry ? `
        <div class="tp-setup-modes is-single">
          <div class="tp-mode-card active">
            <span class="tp-suggested-pill mono">SUGERIDA · 1v9</span>
            <strong>Build Única Óptima — Ganar Línea + Carrilear</strong>
            <span>${esc(activeB.routeReason)}</span>
          </div>
        </div>
      ` : `
        <div class="tp-setup-modes ${offB ? 'has-4' : ''}">
          <button type="button" class="tp-mode-card ${buildMode === 'lane' ? 'active' : ''}" data-buildmode="lane">
            <strong>1. ${esc(laneB.label || 'Mayor Winrate')}${laneB.lolalyticsStats ? ` · ${esc(laneB.lolalyticsStats)}` : ''}</strong>
            <span>${esc(laneB.routeReason)}</span>
          </button>
          <button type="button" class="tp-mode-card ${buildMode === 'comp' ? 'active' : ''}" data-buildmode="comp">
            ${!snowB.hasMatchupData ? '<span class="tp-suggested-pill mono">SUGERIDA</span>' : ''}
            <strong>2. ${esc(compB.label || 'Más Común')}${compB.lolalyticsStats ? ` · ${esc(compB.lolalyticsStats)}` : ''}</strong>
            <span>${esc(compB.routeReason)}</span>
          </button>
          <button type="button" class="tp-mode-card ${buildMode === 'snowball' ? 'active' : ''}" data-buildmode="snowball">
            ${snowB.hasMatchupData ? '<span class="tp-suggested-pill mono">SUGERIDA</span>' : ''}
            <strong>3. ${esc(snowB.label || 'Contra Matchup')}${snowB.lolalyticsStats ? ` · ${esc(snowB.lolalyticsStats)}` : ''}</strong>
            <span>${esc(snowB.routeReason)}</span>
          </button>
          ${offB ? `
            <button type="button" class="tp-mode-card ${buildMode === 'offmeta' ? 'active' : ''}" data-buildmode="offmeta">
              <strong>4. ${esc(offB.label || 'Custom Carry')}${offB.lolalyticsStats ? ` · ${esc(offB.lolalyticsStats)}` : ''}</strong>
              <span>${esc(offB.routeReason)}</span>
            </button>
          ` : ''}
        </div>
      `}

      <!-- HORIZONTAL RUNES | SPELLS | START | CORE | SKILLS -->
      <div class="tp-setup-strip">
        <div class="tp-strip-block" title="${esc(activeB.runes?.summary || '')}">
          <div class="tp-col-label" style="margin:0;">RUNAS</div>
          <div class="tp-runes-line">
            ${primaryPerks.map((p, idx) => idx === 0
              ? `<img class="tp-rune-keystone" src="${esc(p.icon)}" data-fallback="${esc(activeB.runes?.primaryStyleIcon || '')}" onerror="if(!this.dataset.fb&&this.dataset.fallback){this.dataset.fb='1';this.src=this.dataset.fallback;}" title="${esc(p.name)}" alt="${esc(p.name)}" />`
              : `<img class="tp-rune-ico" src="${esc(p.icon)}" title="${esc(p.name)}" alt="${esc(p.name)}" />`).join('')}
            ${activeB.runes?.subStyleIcon ? `<img class="tp-rune-tree-ico" src="${esc(activeB.runes.subStyleIcon)}" alt="" />` : ''}
            ${secPerks.map(p => `<img class="tp-rune-ico" src="${esc(p.icon)}" title="${esc(p.name)}" alt="${esc(p.name)}" />`).join('')}
            ${shardPerks.map(p => `<img class="tp-shard-ico" src="${esc(p.icon)}" title="${esc(p.name)}" alt="${esc(p.name)}" />`).join('')}
          </div>
        </div>

        <div class="tp-strip-divider"></div>

        <div class="tp-strip-block">
          <div class="tp-col-label" style="margin:0;">HECHIZOS</div>
          <div class="tp-items-line">
            ${uiSpells.map((sp, i) => `<span class="tp-spell-slot" title="${i === 0 ? 'D' : 'F'}: ${esc(sp.name)} — ${esc(activeB.spellReason)}"><img src="${esc(sp.icon)}" alt="${esc(sp.name)}" /><span class="tp-spell-key">${i === 0 ? 'D' : 'F'}</span></span>`).join('')}
          </div>
        </div>

        <div class="tp-strip-divider"></div>

        <div class="tp-strip-block">
          <div class="tp-col-label" style="margin:0;">INICIO</div>
          <div class="tp-items-line">
            ${(activeB.starterItems?.length ? activeB.starterItems : [activeB.starterItem, { id: '2003', name: 'Poción de Vida', gold: 50, icon: 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item/2003.png' }]).filter(Boolean).map(st => `<img src="${esc(st.icon)}" title="${esc(st.name)}${st.gold ? ` (${st.gold}G)` : ''}" alt="${esc(st.name)}" />`).join('')}
          </div>
        </div>

        <div class="tp-strip-divider"></div>

        <div class="tp-strip-block">
          <div class="tp-col-label" style="margin:0;">BUILD CORE (1→6 · ${esc(activeB.totalGold)})</div>
          <div class="tp-items-line">
            ${activeB.buildItems.map((it, idx) => `
              ${idx > 0 ? `<span class="tp-arrow-sep">›</span>` : ''}
              <img src="${esc(it.icon)}" title="${idx + 1}.º ${esc(it.name)} (${it.gold}G) · ${esc(it.note)}" alt="${esc(it.name)}" />
            `).join('')}
          </div>
        </div>

        <div class="tp-strip-divider"></div>

        <div class="tp-strip-block">
          <div class="tp-col-label" style="margin:0;">HABILIDADES</div>
          <div class="tp-skills-line">
            ${skillChars.map((sk, idx) => `${idx > 0 ? `<span class="tp-arrow-sep">›</span>` : ''}<span class="tp-skill-box mono">${esc(sk)}</span>`).join('')}
          </div>
        </div>
      </div>

      ${Array.isArray(activeB.situationalPivots) && activeB.situationalPivots.length ? `
        <div class="sit-organized-grid" style="margin-bottom: 10px;">
          ${activeB.situationalPivots.map(pv => `
            <div class="sit-pivot-card ${pv.applied ? 'is-applied' : ''}">
              <img src="${esc(pv.icon)}" alt="${esc(pv.name)}" />
              <div style="min-width:0;">
                <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
                  <strong style="font-size:0.71rem;">${esc(pv.name)}</strong>
                  ${pv.tag ? `<span class="badge ${pv.applied ? 'badge-emerald' : 'badge-gold'} mono" style="font-size:0.57rem;padding:1px 4px;">${esc(pv.tag)}${pv.applied ? ' ✓' : ''}</span>` : ''}
                </div>
                <div style="font-size:0.65rem; color:var(--text-muted); margin-top:2px;">${esc(pv.reason)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${activeB.superBuild ? `
        <div class="superbuild-box" style="margin-bottom: 8px;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
            <span class="badge badge-gold mono">SUPER BUILD MIN 40+ · ${esc(activeB.superBuild.title.replace(/★\s*/g, ''))}</span>
            <span class="mono" style="font-size:0.65rem; color:var(--gold);">${esc(activeB.superBuild.metrics || '')}</span>
          </div>
          <div class="tp-items-line" style="margin-top:4px;">
            ${(activeB.superBuild.resolvedItems || []).map((it, sIdx) => `
              ${sIdx > 0 ? `<span class="tp-arrow-sep">›</span>` : ''}
              <img src="${esc(it.icon)}" title="${sIdx + 1}.º ${esc(it.name)} (${it.gold}G)" alt="${esc(it.name)}" />
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- BOTTOM CTA BAR + LIVE LCU SYNC STATUS -->
      <div class="tp-cta-bar">
        <div class="tp-cta-btns">
          <button id="importAllClientBtn" type="button" class="btn btn-tp-send">${uiIcon('bolt', 14)}<span>Enviar todo al LoL</span></button>
          <button id="importRunesClientBtn" type="button" class="btn btn-xs">Solo Runas</button>
          <button id="applySpellsClientBtn" type="button" class="btn btn-xs">Solo Hechizos</button>
          <button id="importBuildClientBtn" type="button" class="btn btn-xs">Solo Build</button>
          <button id="copyItemSetJsonBtn" type="button" class="btn btn-xs">${uiIcon('clipboard', 12)}<span>JSON</span></button>
          <button id="askGeminiLiveDraftBtn" type="button" class="btn btn-xs">${uiIcon('brain', 12)}<span>Plan IA</span></button>
        </div>
        <div class="tp-lcu-sync-pills">
          <span>En LoL:</span>
          <span class="tp-sync-chip ${cs ? (runesSynced ? 'is-ok' : 'is-diff') : ''}">Runas ${cs ? (runesSynced ? '✓' : '≠') : '-'}</span>
          <span class="tp-sync-chip ${cs ? (spellsSynced ? 'is-ok' : 'is-diff') : ''}">Hechizos ${cs ? (spellsSynced ? '✓' : '≠') : '-'}</span>
          <span class="tp-sync-chip ${cs ? (buildSynced ? 'is-ok' : '') : ''}">Build ${cs ? (buildSynced ? '✓' : '-') : '-'}</span>
        </div>
      </div>

      ${state.liveDraft.toast ? `<div class="toast-banner">${esc(state.liveDraft.toast)}</div>` : ''}
    </div>

    <!-- 6. HOW TO PLAY VS ENEMY -->
    <div class="tp-howto-card">
      <div class="tp-col-label" style="margin:0;">CÓMO JUGAR ${enemyMirrorObj?.name ? `VS ${esc(enemyMirrorObj.name.toUpperCase())}` : `EN ${esc(ctx.position)}`}</div>
      <ul class="tp-howto-list">
        ${(c.howToPlayTips || []).map(tip => `<li>${esc(tip)}</li>`).join('')}
      </ul>
    </div>
  `;

  // Wire Hero Side Pickers & Enemy Strip
  document.getElementById('tpChangeMyChampBtn')?.addEventListener('click', () => {
    state.liveDraft.activeTarget = { group: inRealCs ? 'myPick' : 'evalChamp', index: 0 };
    openLivePickerForTarget();
  });
  document.getElementById('tpChangeEnemyChampBtn')?.addEventListener('click', () => {
    const idx = state.liveDraft.enemies.findIndex(e => e.role === ctx.position);
    state.liveDraft.activeTarget = { group: 'enemies', index: idx !== -1 ? idx : 2 };
    openLivePickerForTarget();
  });
  document.querySelectorAll('[data-strip-enemy-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.liveDraft.activeTarget = { group: 'enemies', index: Number(btn.dataset.stripEnemyIdx) };
      openLivePickerForTarget();
    });
  });

  document.querySelectorAll('[data-buildmode]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.buildmode;
      state.liveDraft.buildMode = nextMode;
      state.liveDraft.toast = null;
      const pickedBuild = nextMode === 'snowball'
        ? snowB
        : nextMode === 'lane'
          ? laneB
          : (nextMode === 'offmeta' && offB)
            ? offB
            : compB;
      syncDraftBuildSelectionToServer(c.ddKey, pickedBuild);
      renderLiveEvaluationOutput();
    });
  });

  document.getElementById('importAllClientBtn')?.addEventListener('click', () => importAllToClient(activeB, c.ddKey));

  document.getElementById('importBuildClientBtn')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/live/import-build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          championId: Number(c.id || state.liveDraft?.myPick?.championId || 0),
          itemSet: activeB.itemSetJson,
          champDdKey: c.ddKey,
          buildMode: activeB.mode || state.liveDraft.buildMode || 'comp',
          buildLabel: activeB.label || activeB.selectedRouteName || '',
          itemIds: Array.isArray(activeB.buildItems) ? activeB.buildItems.map(it => String(it.id)) : []
        })
      }).then(r => r.json());
      if (res.error) throw new Error(res.error);
      try { await navigator.clipboard.writeText(JSON.stringify(res.exportedJson, null, 2)); } catch { /* ignore */ }
      state.liveDraft.toast = `✓ ${res.message}`;
      renderLiveEvaluationOutput();
    } catch (err) {
      state.liveDraft.toast = `✕ Error al importar build: ${err.message}`;
      renderLiveEvaluationOutput();
    }
  });

  document.getElementById('importRunesClientBtn')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/live/import-runes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          championId: Number(c.id || state.liveDraft?.myPick?.championId || 0),
          runes: activeB.runes
        })
      }).then(r => r.json());
      if (res.error) throw new Error(res.error);
      state.liveDraft.toast = `✓ Runas «${res.pageName}» activadas en tu Cliente LoL.`;
      renderLiveEvaluationOutput();
    } catch (err) {
      state.liveDraft.toast = `✕ ${err.message}`;
      renderLiveEvaluationOutput();
    }
  });

  document.getElementById('applySpellsClientBtn')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/live/apply-spells', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spell1Id: uiSpells[0].id, spell2Id: uiSpells[1].id })
      }).then(r => r.json());
      if (res.error) throw new Error(res.error);
      state.liveDraft.toast = `✓ Hechizos (${uiSpells[0].name} en D + ${uiSpells[1].name} en F) equipados en Champ Select.`;
      renderLiveEvaluationOutput();
    } catch (err) {
      state.liveDraft.toast = `✕ Solo disponible dentro de Champ Select activo (${err.message}).`;
      renderLiveEvaluationOutput();
    }
  });

  document.getElementById('copyItemSetJsonBtn')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(activeB.itemSetJson, null, 2));
      state.liveDraft.toast = 'JSON copiado: Colección → Objetos → Importar conjunto → Pegar.';
    } catch {
      state.liveDraft.toast = 'JSON guardado en Config/Champions de tu instalación de LoL.';
    }
    renderLiveEvaluationOutput();
  });

  document.getElementById('askGeminiLiveDraftBtn')?.addEventListener('click', () => {
    const alliesTxt = state.liveDraft.allies.filter(a => a.name).map(a => `${a.role}:${a.name}`).join(', ') || 'Sin confirmar';
    const enemiesTxt = state.liveDraft.enemies.filter(e => e.name).map(e => `${e.role}:${e.name}`).join(', ') || 'Blind Pick';
    switchTab('coach');
    document.getElementById('coachProtocolSelect').value = 'matchup';
    const coachSel = document.getElementById('coachChampSelect');
    if (coachSel) {
      const hasOpt = [...coachSel.options].some(o => o.value === c.key);
      if (hasOpt) coachSel.value = c.key;
    }
    document.getElementById('coachEnemyLaner').value = ctx.enemyLaner || 'Blind Pick';
    toggleMatchupFields();
    sendCoachQuery({
      protocol: 'matchup',
      champion: c.name || c.key,
      enemyLaner: ctx.enemyLaner || 'Blind Pick',
      enemyJungler: state.liveDraft.enemies.find(e => e.role === 'JGL')?.name || 'Desconocido',
      message: `Estoy en Champ Select jugando ${ctx.position} (${ctx.isBlindPick ? 'Blind Pick' : 'Counter Pick'}). Modo elegido: ${buildMode === 'lane' ? 'Mayor Winrate (LoLalytics)' : buildMode === 'snowball' ? 'Contra Matchup (LoLalytics)' : buildMode === 'offmeta' ? `${offB?.label || 'Custom Carry'}` : 'Más Común (LoLalytics)'}. Aliados: [${alliesTxt}]. Rivales vistos: [${enemiesTxt}]. Dame plan exacto de oleadas 1-4, condición 1v1 y gestión del riesgo.`
    });
  });
}

function bindLiveDraftEvents() {
  document.getElementById('enterLiveSimBtn')?.addEventListener('click', () => {
    state.liveDraft.simulatorActive = true;
    const badge = document.getElementById('liveModeBadge');
    if (badge) {
      badge.classList.remove('live-active');
      badge.textContent = 'SIMULADOR';
    }
    syncLiveModeVisibility();
    runLiveDraftEvaluation();
  });

  document.getElementById('exitLiveSimBtn')?.addEventListener('click', () => {
    state.liveDraft.simulatorActive = false;
    state.liveDraft.selectedLoadoutKey = null;
    state.liveDraft.hideProvisionalBuilds = false;
    state.liveDraft.showProvisionalBuilds = true;
    state.liveDraft.toast = null;
    state.liveDraft.bans = Array(10).fill(null);
    state.liveDraft.myTeamBans = Array(5).fill(null);
    state.liveDraft.theirTeamBans = Array(5).fill(null);
    state.liveDraft.myPick = { championId: 0, name: '', ddKey: '', icon: '', isHovered: false, isMyTurnNow: false, myPickCompleted: false, canBanNow: false, myActionPhase: 'WAITING', timeLeftSec: 0 };
    syncAllyRolesForPosition(state.liveDraft.position);
    state.liveDraft.allies.forEach(a => Object.assign(a, { name: '', ddKey: '', id: 0, icon: '' }));
    state.liveDraft.enemies.forEach(en => Object.assign(en, { name: '', ddKey: '', id: 0, icon: '' }));
    const panel = document.getElementById('livePickerPanel');
    if (panel) panel.hidden = true;
    syncLiveModeVisibility();
  });

  document.getElementById('liveIdleRefreshBtn')?.addEventListener('click', () => {
    pollLiveLolClient();
  });

  document.getElementById('pickerModeHoverBtn')?.addEventListener('click', () => {
    state.liveDraft.pickerLockMode = false;
    document.getElementById('pickerModeHoverBtn')?.classList.add('active');
    document.getElementById('pickerModeLockBtn')?.classList.remove('active');
  });

  document.getElementById('pickerModeLockBtn')?.addEventListener('click', () => {
    state.liveDraft.pickerLockMode = true;
    document.getElementById('pickerModeHoverBtn')?.classList.remove('active');
    document.getElementById('pickerModeLockBtn')?.classList.add('active');
  });

  document.getElementById('toggleAutoRoleBtn')?.addEventListener('click', () => {
    state.liveDraft.autoPredictRoles = !state.liveDraft.autoPredictRoles;
    if (state.liveDraft.autoPredictRoles) {
      state.liveDraft.enemies = state.liveDraft.enemies.map(e => ({ ...e, fixedRole: '', predictedRole: '', roleConfidence: 0 }));
    } else {
      state.liveDraft.enemies = state.liveDraft.enemies.map(e => ({ ...e, fixedRole: e.role }));
    }
    runLiveDraftEvaluation();
  });

  document.querySelectorAll('#livePosBtns .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.liveDraft.position = btn.dataset.lpos;
      syncAllyRolesForPosition(state.liveDraft.position);
      const mirrorIdx = state.liveDraft.enemies.findIndex(e => e.role === state.liveDraft.position);
      if (mirrorIdx !== -1) state.liveDraft.activeTarget = { group: 'enemies', index: mirrorIdx };
      runLiveDraftEvaluation();
    });
  });

  document.querySelectorAll('#liveBlindBtns .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.liveDraft.isBlindPick = btn.dataset.blind === '1';
      if (state.liveDraft.isBlindPick) {
        const mirror = state.liveDraft.enemies.find(e => e.role === state.liveDraft.position);
        if (mirror) { mirror.name = ''; mirror.ddKey = ''; mirror.id = 0; mirror.icon = ''; }
      }
      runLiveDraftEvaluation();
    });
  });

  document.getElementById('liveChampSearch')?.addEventListener('input', () => renderLivePicker());

  document.getElementById('livePickerClose')?.addEventListener('click', () => {
    const panel = document.getElementById('livePickerPanel');
    if (panel) panel.hidden = true;
  });

  document.getElementById('clearActiveDraftSlotBtn')?.addEventListener('click', () => {
    const { group, index } = state.liveDraft.activeTarget;
    if (group === 'evalChamp') {
      state.liveDraft.selectedLoadoutKey = state.liveDraft.lastSyncedPickKey || null;
    } else if (group === 'myPick') {
      state.liveDraft.myPick = { championId: 0, name: '', ddKey: '', icon: '', isHovered: false, isMyTurnNow: false, myPickCompleted: false };
      state.liveDraft.selectedLoadoutKey = null;
    } else if (group === 'allies' && state.liveDraft.allies[index]) {
      state.liveDraft.allies[index] = { ...state.liveDraft.allies[index], name: '', ddKey: '', id: 0, icon: '' };
    } else if (group === 'bans') {
      state.liveDraft.bans[index] = null;
    } else if (group === 'enemies' && state.liveDraft.enemies[index]) {
      state.liveDraft.enemies[index] = {
        ...state.liveDraft.enemies[index],
        name: '', ddKey: '', id: 0, championId: 0, icon: '',
        fixedRole: '', predictedRole: '', roleConfidence: 0, flexRoles: [], isFlex: false
      };
    }
    const panel = document.getElementById('livePickerPanel');
    if (panel) panel.hidden = true;
    const inRealLive = Boolean(state.liveDraft.lcuClient?.lcuConnected && ['ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(state.liveDraft.lcuClient?.phase || ''));
    if (inRealLive && document.getElementById('autoSyncLcuCheck')?.checked) {
      pollLiveLolClient();
    } else {
      runLiveDraftEvaluation();
    }
  });

  document.getElementById('lcuStatusPill')?.addEventListener('click', () => {
    switchTab('live');
    pollLiveLolClient();
  });

  document.getElementById('liveScoutLobbyBtn')?.addEventListener('click', async () => {
    lobbyScoutUiState.visible = !lobbyScoutUiState.visible;
    const panel = document.getElementById('liveLoadingScoutPanel');
    if (!lobbyScoutUiState.visible) {
      if (panel) panel.hidden = true;
      return;
    }
    await fetchAndRenderLiveLobbyScout(true);
  });

  document.getElementById('evalAnyChampBtn')?.addEventListener('click', () => {
    state.liveDraft.activeTarget = { group: 'evalChamp', index: 0 };
    renderLiveDraftBoard();
    openLivePickerForTarget();
  });

  const mkChamp = ddKey => {
    const hit = state.staticData?.allChampions.find(c => c.ddKey.toLowerCase() === ddKey.toLowerCase());
    return hit
      ? { name: hit.name, ddKey: hit.ddKey, id: hit.id, icon: hit.icon }
      : { name: ddKey, ddKey, id: 0, icon: `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${ddKey}.png` };
  };

  document.getElementById('liveScenarioSelect')?.addEventListener('change', e => {
    const sc = e.target.value;
    if (!sc) return;
    state.liveDraft.selectedLoadoutKey = null;
    state.liveDraft.hideProvisionalBuilds = false;
    state.liveDraft.showProvisionalBuilds = true;
    state.liveDraft.toast = null;
    state.liveDraft.bans = Array(10).fill(null);
    state.liveDraft.myTeamBans = Array(5).fill(null);
    state.liveDraft.theirTeamBans = Array(5).fill(null);
    state.liveDraft.myPick = { championId: 0, name: '', ddKey: '', icon: '', isHovered: false, isMyTurnNow: false, myPickCompleted: false, canBanNow: false, myActionPhase: 'WAITING', timeLeftSec: 0 };

    if (sc === 'blind_mid' || sc === 'clear') {
      state.liveDraft.position = 'MID';
      state.liveDraft.isBlindPick = true;
      syncAllyRolesForPosition('MID');
      state.liveDraft.allies.forEach(a => Object.assign(a, { name: '', ddKey: '', id: 0, icon: '' }));
      state.liveDraft.enemies.forEach(en => Object.assign(en, { name: '', ddKey: '', id: 0, icon: '' }));
    } else if (sc === 'knockup_synergy') {
      state.liveDraft.position = 'MID';
      state.liveDraft.isBlindPick = false;
      syncAllyRolesForPosition('MID');
      state.liveDraft.allies = [
        { role: 'TOP', ...mkChamp('Gnar') },
        { role: 'JGL', ...mkChamp('Diana') },
        { role: 'ADC', ...mkChamp('Kaisa') },
        { role: 'SUP', ...mkChamp('Nautilus') }
      ];
      state.liveDraft.enemies = [
        { role: 'TOP', ...mkChamp('Ornn') },
        { role: 'JGL', ...mkChamp('LeeSin') },
        { role: 'MID', ...mkChamp('Syndra') },
        { role: 'ADC', ...mkChamp('MissFortune') },
        { role: 'SUP', ...mkChamp('Nami') }
      ];
    } else if (sc === 'full_ad_trap') {
      state.liveDraft.position = 'MID';
      state.liveDraft.isBlindPick = false;
      syncAllyRolesForPosition('MID');
      state.liveDraft.allies = [
        { role: 'TOP', ...mkChamp('Renekton') },
        { role: 'JGL', ...mkChamp('LeeSin') },
        { role: 'ADC', ...mkChamp('Jinx') },
        { role: 'SUP', ...mkChamp('Pyke') }
      ];
      state.liveDraft.enemies = [
        { role: 'TOP', ...mkChamp('Malphite') },
        { role: 'JGL', ...mkChamp('JarvanIV') },
        { role: 'MID', ...mkChamp('Yone') },
        { role: 'ADC', ...mkChamp('Caitlyn') },
        { role: 'SUP', ...mkChamp('Braum') }
      ];
    } else if (sc === 'top_counter') {
      state.liveDraft.position = 'TOP';
      state.liveDraft.isBlindPick = false;
      syncAllyRolesForPosition('TOP');
      state.liveDraft.allies = [
        { role: 'JGL', ...mkChamp('Viego') },
        { role: 'MID', ...mkChamp('Orianna') },
        { role: 'ADC', ...mkChamp('Ezreal') },
        { role: 'SUP', ...mkChamp('Rakan') }
      ];
      state.liveDraft.enemies = [
        { role: 'TOP', ...mkChamp('Jax') },
        { role: 'JGL', ...mkChamp('Sejuani') },
        { role: 'MID', ...mkChamp('Viktor') },
        { role: 'ADC', ...mkChamp('Ashe') },
        { role: 'SUP', ...mkChamp('Leona') }
      ];
    } else if (sc === 'akshan_onhit') {
      state.liveDraft.position = 'MID';
      state.liveDraft.isBlindPick = false;
      syncAllyRolesForPosition('MID');
      state.liveDraft.myPick = { ...mkChamp('Akshan'), championId: mkChamp('Akshan').id, isHovered: true, isMyTurnNow: false, myPickCompleted: false };
      state.liveDraft.selectedLoadoutKey = 'akshan';
      state.liveDraft.hideProvisionalBuilds = false;
      state.liveDraft.showProvisionalBuilds = true;
      state.liveDraft.buildMode = 'snowball';
      state.liveDraft.allies = [
        { role: 'TOP', ...mkChamp('Ornn') },
        { role: 'JGL', ...mkChamp('Diana') },
        { role: 'ADC', ...mkChamp('Jinx') },
        { role: 'SUP', ...mkChamp('Nautilus') }
      ];
      state.liveDraft.enemies = [
        { role: 'TOP', ...mkChamp('Darius') },
        { role: 'JGL', ...mkChamp('Viego') },
        { role: 'MID', ...mkChamp('Ahri') },
        { role: 'ADC', ...mkChamp('Kaisa') },
        { role: 'SUP', ...mkChamp('Lulu') }
      ];
    } else if (sc === 'locke_raidboss') {
      state.liveDraft.position = 'MID';
      state.liveDraft.isBlindPick = false;
      syncAllyRolesForPosition('MID');
      state.liveDraft.myPick = { ...mkChamp('Locke'), championId: mkChamp('Locke').id, isHovered: true, isMyTurnNow: false, myPickCompleted: false };
      state.liveDraft.selectedLoadoutKey = 'locke';
      state.liveDraft.hideProvisionalBuilds = false;
      state.liveDraft.showProvisionalBuilds = true;
      state.liveDraft.buildMode = 'snowball';
      state.liveDraft.allies = [
        { role: 'TOP', ...mkChamp('Gnar') },
        { role: 'JGL', ...mkChamp('Sejuani') },
        { role: 'ADC', ...mkChamp('Ashe') },
        { role: 'SUP', ...mkChamp('Thresh') }
      ];
      state.liveDraft.enemies = [
        { role: 'TOP', ...mkChamp('Aatrox') },
        { role: 'JGL', ...mkChamp('Briar') },
        { role: 'MID', ...mkChamp('Syndra') },
        { role: 'ADC', ...mkChamp('Caitlyn') },
        { role: 'SUP', ...mkChamp('Soraka') }
      ];
    }

    e.target.value = '';
    const panel = document.getElementById('livePickerPanel');
    if (panel) panel.hidden = true;
    const inRealLive = Boolean(state.liveDraft.lcuClient?.lcuConnected && ['ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(state.liveDraft.lcuClient?.phase || ''));
    if (inRealLive && document.getElementById('autoSyncLcuCheck')?.checked) {
      pollLiveLolClient();
    } else {
      runLiveDraftEvaluation();
    }
  });

  // Coherent Role-Based Random Draft Generator (TOP / JGL / MID / ADC / SUP)
  const ROLE_POOLS = {
    TOP: ['Aatrox', 'Jax', 'Renekton', 'Ornn', 'Malphite', 'Gnar', 'Darius', 'Camille', 'Ksante', 'Riven', 'Sett', 'Sion', 'Gwen', 'Fiora', 'Pantheon', 'Irelia'],
    JGL: ['Diana', 'LeeSin', 'Vi', 'Sejuani', 'JarvanIV', 'Viego', 'Gragas', 'MonkeyKing', 'Zac', 'XinZhao', 'Evelynn', 'Briar', 'Elise', 'Maokai', 'Taliyah'],
    MID: ['Orianna', 'Syndra', 'Viktor', 'Ahri', 'Vex', 'Lissandra', 'Azir', 'Sylas', 'Hwei', 'Malzahar', 'TwistedFate', 'Zed', 'Leblanc', 'Annie', 'Cassiopeia', 'Galio', 'Yone', 'Akali', 'Yasuo'],
    ADC: ['Jinx', 'Kaisa', 'MissFortune', 'Caitlyn', 'Ezreal', 'Ashe', 'Lucian', 'Draven', 'Varus', 'Samira', 'Xayah', 'Jhin', 'Smolder', 'Tristana'],
    SUP: ['Nautilus', 'Leona', 'Thresh', 'Nami', 'Lulu', 'Rakan', 'Braum', 'Alistar', 'Janna', 'Karma', 'Soraka', 'Pyke', 'Blitzcrank', 'Renata', 'Morgana']
  };
  const BAN_POOL = ['Vex', 'Renekton', 'Pantheon', 'Lissandra', 'Malphite', 'LeBlanc', 'Vi', 'Jax', 'Syndra', 'Lulu', 'Draven', 'Diana', 'Yasuo', 'Yone', 'Akali'];

  document.getElementById('liveRandomDraftBtn')?.addEventListener('click', () => {
    const ld = state.liveDraft;
    const used = new Set(['Yasuo', 'Yone', 'Akali']); // keep player's 3 core picks reserved first, allow enemy MID/TOP pool later if blind=false
    const pickUnique = (role, allowCorePool = false) => {
      const pool = (ROLE_POOLS[role] || ROLE_POOLS.MID).filter(k =>
        !used.has(k) && (allowCorePool || !['Yasuo', 'Yone', 'Akali'].includes(k))
      );
      const fallback = (ROLE_POOLS[role] || ROLE_POOLS.MID).filter(k => !used.has(k));
      const list = pool.length ? pool : fallback;
      const chosen = list[Math.floor(Math.random() * list.length)];
      if (chosen) used.add(chosen);
      return chosen ? mkChamp(chosen) : { name: '', ddKey: '', id: 0, icon: '' };
    };

    // Reset
    ld.selectedLoadoutKey = null;
    ld.hideProvisionalBuilds = false;
    ld.showProvisionalBuilds = true;
    ld.toast = null;
    syncAllyRolesForPosition(ld.position);

    // Pick 0-1 optional bans (at most 1 of Yasuo/Yone/Akali so >=2 remain playable)
    const shuffledBans = [...BAN_POOL].sort(() => Math.random() - 0.5);
    const banCount = ld.isBlindPick ? 3 + Math.floor(Math.random() * 2) : 4 + Math.floor(Math.random() * 3);
    const chosenBans = [];
    let coreBannedCount = 0;
    const banUsed = new Set();
    for (const b of shuffledBans) {
      if (chosenBans.length >= banCount) break;
      const isCore = ['Yasuo', 'Yone', 'Akali'].includes(b);
      if (isCore && coreBannedCount >= 1) continue;
      if (isCore) coreBannedCount++;
      banUsed.add(b);
      used.add(b);
      chosenBans.push(mkChamp(b));
    }
    ld.bans = [...chosenBans, ...Array(Math.max(0, 10 - chosenBans.length)).fill(null)].slice(0, 10);
    ld.myTeamBans = ld.bans.slice(0, 5);
    ld.theirTeamBans = ld.bans.slice(5, 10);

    if (ld.isBlindPick) {
      // Blind Pick: 2-3 allies + 1-2 non-mirror enemies revealed
      const allyShuffled = [...ld.allies].sort(() => Math.random() - 0.5);
      const allyFillCount = 2 + Math.floor(Math.random() * 2); // 2 or 3 allies
      const fillAllyRoles = new Set(allyShuffled.slice(0, allyFillCount).map(a => a.role));
      ld.allies = ld.allies.map(a =>
        fillAllyRoles.has(a.role) ? { role: a.role, ...pickUnique(a.role, false) } : { role: a.role, name: '', ddKey: '', id: 0, icon: '' }
      );

      const nonMirrorRoles = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'].filter(r => r !== ld.position).sort(() => Math.random() - 0.5);
      const enemyFillCount = 1 + Math.floor(Math.random() * 2); // 1 or 2 enemies
      const fillEnemyRoles = new Set(nonMirrorRoles.slice(0, enemyFillCount));
      ld.enemies = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'].map(r =>
        fillEnemyRoles.has(r) ? { role: r, ...pickUnique(r, false) } : { role: r, name: '', ddKey: '', id: 0, icon: '' }
      );
    } else {
      // Counter Pick: full coherent 4 allies + 5 enemies (including your lane opponent!)
      ld.allies = ld.allies.map(a => ({ role: a.role, ...pickUnique(a.role, false) }));
      ld.enemies = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'].map(r => {
        // Occasionally allow enemy MID/TOP to be Yone/Akali/Yasuo (max 1) so user also sees "YA PICKEADO" in realistic drafts
        const allowCore = r === ld.position && Math.random() < 0.18;
        return { role: r, ...pickUnique(r, allowCore) };
      });
    }

    const panel = document.getElementById('livePickerPanel');
    if (panel) panel.hidden = true;
    const inRealLive = Boolean(state.liveDraft.lcuClient?.lcuConnected && ['ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(state.liveDraft.lcuClient?.phase || ''));
    if (inRealLive && document.getElementById('autoSyncLcuCheck')?.checked) {
      pollLiveLolClient();
    } else {
      runLiveDraftEvaluation();
    }
  });

  document.querySelectorAll('#tpPickFilterGroup [data-pfilter]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.liveDraft.pickFilter = btn.dataset.pfilter || 'all';
      renderLiveEvaluationOutput();
    });
  });

  document.getElementById('openChampPoolModalBtn')?.addEventListener('click', () => openChampPoolModal());
  document.getElementById('idleOpenChampPoolBtn')?.addEventListener('click', () => openChampPoolModal());
  document.getElementById('closeChampPoolModalBtn')?.addEventListener('click', () => closeChampPoolModal());
  document.getElementById('cancelChampPoolBtn')?.addEventListener('click', () => closeChampPoolModal());
  document.getElementById('champPoolModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeChampPoolModal();
  });
  document.getElementById('poolSuggestOutsideCheck')?.addEventListener('change', e => {
    if (state.championPoolDraft) state.championPoolDraft.suggestOutsidePool = Boolean(e.target.checked);
  });
  document.getElementById('champPoolSearchInput')?.addEventListener('input', () => renderChampPoolModal());
  document.getElementById('resetChampPoolBtn')?.addEventListener('click', () => {
    state.championPoolDraft = {
      suggestOutsidePool: true,
      mains: [
        { ddKey: 'Yasuo', roles: ['MID', 'TOP'], tier: 'MAIN' },
        { ddKey: 'Yone', roles: ['MID', 'TOP'], tier: 'MAIN' },
        { ddKey: 'Akali', roles: ['MID', 'TOP'], tier: 'MAIN' }
      ]
    };
    const suggestEl = document.getElementById('poolSuggestOutsideCheck');
    if (suggestEl) suggestEl.checked = true;
    renderChampPoolModal();
  });
  document.getElementById('saveChampPoolBtn')?.addEventListener('click', () => saveChampPoolModal());

  // Native Desktop App Shell Controls (Electron / Itero Companion Mode)
  if (window.mavaDesktop?.isDesktop) {
    document.body.classList.add('is-desktop');
    document.querySelectorAll('.desktop-only').forEach(el => { el.hidden = false; });

    const compactBtn = document.getElementById('desktopCompactBtn');
    const pinBtn = document.getElementById('desktopPinBtn');

    const applyWinState = st => {
      if (!st) return;
      document.body.classList.toggle('compact-companion', Boolean(st.compactMode));
      compactBtn?.classList.toggle('active-chip', Boolean(st.compactMode));
      if (compactBtn) compactBtn.innerHTML = st.compactMode ? `${uiIcon('expand', 13)}<span>Completa</span>` : `${uiIcon('sidebar', 13)}<span>Lateral</span>`;
      pinBtn?.classList.toggle('active-chip', Boolean(st.alwaysOnTop));
      if (pinBtn) pinBtn.innerHTML = uiIcon('pin', 13);
    };

    window.mavaDesktop.getState().then(applyWinState).catch(() => {});
    window.mavaDesktop.onStateChange(applyWinState);

    compactBtn?.addEventListener('click', async () => {
      switchTab('live');
      const st = await window.mavaDesktop.toggleCompactMode();
      applyWinState(st);
    });

    pinBtn?.addEventListener('click', async () => {
      const st = await window.mavaDesktop.toggleAlwaysOnTop();
      applyWinState(st);
    });
  }
}

const ALL_ROLE_ORDER = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];

function closeChampPoolModal() {
  const modal = document.getElementById('champPoolModal');
  if (!modal) return;
  modal.hidden = true;
  modal.classList.remove('open');
  state.championPoolDraft = null;
}

function openChampPoolModal() {
  const modal = document.getElementById('champPoolModal');
  if (!modal) return;
  const current = state.championPool || {
    suggestOutsidePool: true,
    mains: [
      { ddKey: 'Yasuo', roles: ['MID', 'TOP'], tier: 'MAIN' },
      { ddKey: 'Yone', roles: ['MID', 'TOP'], tier: 'MAIN' },
      { ddKey: 'Akali', roles: ['MID', 'TOP'], tier: 'MAIN' }
    ]
  };
  state.championPoolDraft = {
    suggestOutsidePool: current.suggestOutsidePool !== false,
    mains: (current.mains || []).map(m => ({
      ddKey: m.ddKey,
      roles: Array.isArray(m.roles) && m.roles.length ? [...m.roles] : ['MID'],
      tier: m.tier === 'POCKET' ? 'POCKET' : 'MAIN'
    }))
  };
  const suggestEl = document.getElementById('poolSuggestOutsideCheck');
  if (suggestEl) suggestEl.checked = state.championPoolDraft.suggestOutsidePool;
  const searchEl = document.getElementById('champPoolSearchInput');
  if (searchEl) searchEl.value = '';
  modal.hidden = false;
  modal.classList.add('open');
  renderChampPoolModal();
  setTimeout(() => searchEl?.focus(), 40);
}

function renderChampPoolModal() {
  const draft = state.championPoolDraft;
  if (!draft || !state.staticData) return;

  const allChamps = state.staticData.allChampions || [];
  const byDd = new Map(allChamps.map(c => [c.ddKey.toLowerCase(), c]));
  const countEl = document.getElementById('poolMainsCount');
  if (countEl) countEl.textContent = String(draft.mains.length);

  const selectedList = document.getElementById('champPoolSelectedList');
  if (selectedList) {
    if (!draft.mains.length) {
      selectedList.innerHTML = `<div class="empty-note" style="font-size:0.75rem; color:var(--text-dim); padding:10px;">Sin Mains añadidos todavía. Haz clic en cualquier campeón de la derecha para añadirlo a tu pool.</div>`;
    } else {
      selectedList.innerHTML = draft.mains.map((m, idx) => {
        const meta = byDd.get(String(m.ddKey || '').toLowerCase());
        const dispName = meta?.name || m.ddKey;
        const iconUrl = meta?.icon || `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${m.ddKey}.png`;
        const isPocket = m.tier === 'POCKET';
        return `
          <div class="tp-pool-main-row" data-pool-idx="${idx}">
            <div class="tp-pool-main-top">
              <div class="tp-pool-main-id">
                <img src="${esc(iconUrl)}" alt="${esc(dispName)}" />
                <div>
                  <strong style="font-size:0.8rem;">${esc(dispName)}</strong>
                  <div style="font-size:0.65rem; color:var(--text-dim);">${esc((m.roles || []).join(' / ') || 'Sin rol')}</div>
                </div>
              </div>
              <div style="display:flex; gap:5px; align-items:center;">
                <button type="button" class="tp-pool-role-chip ${!isPocket ? 'on' : ''}" data-pool-tier-toggle="${idx}" title="Alternar entre MAIN (+prioridad) y POCKET">
                  ${isPocket ? 'POCKET' : 'MAIN'}
                </button>
                <button type="button" class="btn btn-xs btn-icon" data-pool-remove="${idx}" title="Quitar de tu pool">${uiIcon('x', 12)}</button>
              </div>
            </div>
            <div class="tp-pool-role-chips">
              ${ALL_ROLE_ORDER.map(r => `
                <button type="button" class="tp-pool-role-chip ${m.roles.includes(r) ? 'on' : ''}" data-pool-role-toggle="${idx}" data-role="${r}">${r}</button>
              `).join('')}
            </div>
          </div>
        `;
      }).join('');

      selectedList.querySelectorAll('[data-pool-tier-toggle]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.poolTierToggle);
          if (!draft.mains[i]) return;
          draft.mains[i].tier = draft.mains[i].tier === 'POCKET' ? 'MAIN' : 'POCKET';
          renderChampPoolModal();
        });
      });

      selectedList.querySelectorAll('[data-pool-remove]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.poolRemove);
          draft.mains.splice(i, 1);
          renderChampPoolModal();
        });
      });

      selectedList.querySelectorAll('[data-pool-role-toggle]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.poolRoleToggle);
          const role = btn.dataset.role;
          const entry = draft.mains[i];
          if (!entry) return;
          if (entry.roles.includes(role)) {
            if (entry.roles.length > 1) entry.roles = entry.roles.filter(r => r !== role);
          } else {
            entry.roles = [...entry.roles, role];
          }
          renderChampPoolModal();
        });
      });
    }
  }

  const searchGrid = document.getElementById('champPoolSearchGrid');
  if (searchGrid) {
    const rawQ = (document.getElementById('champPoolSearchInput')?.value || '').toLowerCase().trim();
    const normQ = normLiveSearchText(rawQ);
    const inPoolSet = new Set(draft.mains.map(m => String(m.ddKey || '').toLowerCase()));
    const filtered = allChamps.filter(c =>
      !rawQ ||
      c.name.toLowerCase().includes(rawQ) ||
      c.ddKey.toLowerCase().includes(rawQ) ||
      (normQ && (normLiveSearchText(c.name).includes(normQ) || normLiveSearchText(c.ddKey).includes(normQ)))
    );

    searchGrid.innerHTML = filtered.map(c => {
      const added = inPoolSet.has(c.ddKey.toLowerCase());
      return `
        <div class="champ-pick-item ${added ? 'tp-pool-added' : ''}" data-pool-add="${esc(c.ddKey)}" title="${added ? 'Ya en tu Pool (clic para quitar)' : 'Clic para añadir a tu Champion Pool'}">
          <img src="${esc(c.icon)}" loading="lazy" alt="${esc(c.name)}" />
          <span>${esc(c.name)}</span>
        </div>
      `;
    }).join('');

    searchGrid.querySelectorAll('[data-pool-add]').forEach(el => {
      el.addEventListener('click', () => {
        const ddKey = el.dataset.poolAdd;
        const existingIdx = draft.mains.findIndex(m => m.ddKey.toLowerCase() === ddKey.toLowerCase());
        if (existingIdx !== -1) {
          draft.mains.splice(existingIdx, 1);
        } else {
          const curRole = state.liveDraft.position || 'MID';
          const defaultRoles = curRole === 'MID' ? ['MID', 'TOP'] : [curRole];
          draft.mains.push({ ddKey, roles: defaultRoles, tier: 'MAIN' });
        }
        renderChampPoolModal();
      });
    });
  }
}

async function saveChampPoolModal() {
  const draft = state.championPoolDraft;
  if (!draft) return closeChampPoolModal();
  const suggestEl = document.getElementById('poolSuggestOutsideCheck');
  const payload = {
    suggestOutsidePool: suggestEl ? Boolean(suggestEl.checked) : true,
    mains: draft.mains
  };
  try {
    const res = await fetch('/api/champion-pool', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const saved = await res.json();
    if (!res.ok || saved.error) throw new Error(saved.error || `HTTP ${res.status}`);
    state.championPool = saved;
    if (state.staticData) state.staticData.championPool = saved;
    closeChampPoolModal();
    state.liveDraft.toast = `Champion Pool guardado (${saved.mains?.length || 0} Mains${saved.suggestOutsidePool ? ' + Carry Meta fuera de pool' : ''}).`;
    if (state.liveDraft.simulatorActive || (state.liveDraft.lcuClient?.lcuConnected && ['ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(state.liveDraft.lcuClient?.phase || ''))) {
      await runLiveDraftEvaluation();
    } else {
      renderLiveDraftBoard();
    }
  } catch (err) {
    state.liveDraft.toast = `Error guardando Champion Pool: ${err.message}`;
    closeChampPoolModal();
  }
}

// ==================== TAB: IN-GAME OVERLAYS (ITERO / BLITZ) ====================
const overlayUiState = {
  config: {
    enabled: true,
    autoHudSync: true,
    showTabGold: true,
    showCsBenchmark: true,
    showSkillHighlight: true,
    showJungleWard: true,
    showMayhemAugments: true,
    showMayhemBuildsHud: true,
    showLoadingScout: true,
    opacity: 0.95,
    csTargetLeague: 'AUTO',
    csX: 1260,
    csY: 12,
    wardX: null,
    wardY: 52,
    tabTopPx: 268,
    tabOffsetX: 0,
    tabOffsetY: 0,
    tabFirstRowOffsetPx: 95,
    tabRowHeightPx: 66,
    tabScaleFactor: 1.0,
    skillBarBottomPx: 40,
    skillBarOffsetX: -68,
    skillBarOffsetY: 8,
    skillBarScale: 1.0,
    mayhemCardOffsetY: 0,
    mayhemOffsetX: 0,
    mayhemScale: 1.0,
    mayhemBuildsX: 18,
    mayhemBuildsY: 140,
    loadingTopRowY: 195,
    loadingBottomRowY: 690,
    loadingColStepPx: 324,
    loadingOffsetX: 0,
    loadingScale: 1.0
  },
  screenPreview: false,
  editMode: false
};

function syncOverlayControlsFromConfig() {
  const cfg = overlayUiState.config;
  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };

  setChk('ovEnabledCheck', cfg.enabled);
  setChk('ovAutoHudCheck', cfg.autoHudSync !== false);
  setChk('ovTabGoldCheck', cfg.showTabGold);
  setChk('ovCsBenchCheck', cfg.showCsBenchmark);
  setChk('ovSkillCheck', cfg.showSkillHighlight);
  setChk('ovWardCheck', cfg.showJungleWard);
  setChk('ovMayhemAugCheck', cfg.showMayhemAugments !== false);
  setChk('ovMayhemBuildsCheck', cfg.showMayhemBuildsHud !== false);
  setChk('ovForceMayhemCheck', Boolean(cfg.forceMayhemMode));
  setChk('ovLoadingScoutCheck', cfg.showLoadingScout !== false);
  setChk('ovAdaptiveHudCheck', cfg.showAdaptiveBuildHud !== false);
  setChk('ovAllyUltsCheck', cfg.showAllyUlts !== false);
  setChk('ovEnemyCdTabCheck', cfg.showEnemyCooldownsTab !== false);

  setVal('ovCsLeagueSelect', cfg.csTargetLeague || 'AUTO');
  setVal('ovCsXRange', cfg.csX ?? 1260);
  setVal('ovCsYRange', cfg.csY ?? 12);
  setVal('ovTabTopRange', cfg.tabTopPx ?? 268);
  setVal('ovTabRow1Range', cfg.tabFirstRowOffsetPx ?? 95);
  setVal('ovTabRowRange', cfg.tabRowHeightPx ?? 66);
  setVal('ovTabScaleRange', cfg.tabScaleFactor ?? 1.0);
  setVal('ovSkillBottomRange', cfg.skillBarBottomPx ?? 40);
  setVal('ovSkillOffXRange', cfg.skillBarOffsetX ?? -68);
  setVal('ovSkillScaleRange', cfg.skillBarScale ?? 1.0);
  setVal('ovMayhemOffYRange', cfg.mayhemCardOffsetY ?? 0);
  setVal('ovMayhemScaleRange', cfg.mayhemScale ?? 1.0);
  setVal('ovLoadTopYRange', cfg.loadingTopRowY ?? 195);
  setVal('ovLoadBotYRange', cfg.loadingBottomRowY ?? 690);
  setVal('ovLoadColRange', cfg.loadingColStepPx ?? 324);
  setVal('ovLoadScaleRange', cfg.loadingScale ?? 1.0);
  setVal('ovOpacityRange', cfg.opacity ?? 0.95);

  setTxt('ovCsXLbl', `${cfg.csX ?? 1260}px`);
  setTxt('ovCsYLbl', `${cfg.csY ?? 12}px`);
  setTxt('ovTabTopLbl', `${cfg.tabTopPx ?? 268}px`);
  setTxt('ovTabRow1Lbl', `${cfg.tabFirstRowOffsetPx ?? 95}px`);
  setTxt('ovTabRowLbl', `${cfg.tabRowHeightPx ?? 66}px`);
  setTxt('ovTabScaleLbl', `${Number(cfg.tabScaleFactor ?? 1.0).toFixed(2)}×`);
  setTxt('ovSkillBottomLbl', `${cfg.skillBarBottomPx ?? 40}px`);
  setTxt('ovSkillOffXLbl', `${cfg.skillBarOffsetX ?? -68}px`);
  setTxt('ovSkillScaleLbl', `${Number(cfg.skillBarScale ?? 1.0).toFixed(2)}×`);
  setTxt('ovMayhemOffYLbl', `${cfg.mayhemCardOffsetY ?? 0}px`);
  setTxt('ovMayhemScaleLbl', `${Number(cfg.mayhemScale ?? 1.0).toFixed(2)}×`);
  setTxt('ovLoadTopYLbl', `${cfg.loadingTopRowY ?? 195}px`);
  setTxt('ovLoadBotYLbl', `${cfg.loadingBottomRowY ?? 690}px`);
  setTxt('ovLoadColLbl', `${cfg.loadingColStepPx ?? 324}px`);
  setTxt('ovLoadScaleLbl', `${Number(cfg.loadingScale ?? 1.0).toFixed(2)}×`);
  setTxt('ovOpacityLbl', `${Math.round(Number(cfg.opacity ?? 0.95) * 100)}%`);
}

async function pushOverlayConfig(patch) {
  overlayUiState.config = { ...overlayUiState.config, ...patch };
  syncOverlayControlsFromConfig();
  if (window.mavaDesktop?.setOverlayConfig) {
    try {
      overlayUiState.config = await window.mavaDesktop.setOverlayConfig(overlayUiState.config);
    } catch { /* ignore */ }
  }
  refreshOverlaysPreview();
}

function getSpentForSimLevel(champ, enemy, lvl) {
  const levelNum = Number(lvl || 3);
  if (levelNum <= 1) return { Q: 0, W: 0, E: 0, R: 0 };
  if (levelNum === 2) return ['Lux', 'Syndra', 'Orianna'].includes(enemy) && champ === 'Yasuo' ? { Q: 0, W: 0, E: 1, R: 0 } : { Q: 1, W: 0, E: 0, R: 0 };
  if (levelNum === 3) return { Q: 1, W: 0, E: 1, R: 0 };
  if (levelNum === 4) return { Q: 2, W: 0, E: 1, R: 0 };
  return { Q: 3, W: 1, E: 1, R: 0 };
}

async function refreshOverlaysPreview() {
  const champ = document.getElementById('ovSimChamp')?.value || 'Yasuo';
  const role = document.getElementById('ovSimRole')?.value || 'MID';
  const enemy = document.getElementById('ovSimEnemy')?.value || 'Jax';
  const lvl = Number(document.getElementById('ovSimLevel')?.value || 3);
  const timeSec = Number(document.getElementById('ovSimTime')?.value || 185);
  const goldDiff = Number(document.getElementById('ovSimGoldRange')?.value || 620);
  const cs = Number(document.getElementById('ovSimCsRange')?.value || 24);
  const targetLeague = overlayUiState.config?.csTargetLeague || document.getElementById('ovCsLeagueSelect')?.value || 'AUTO';
  const tabHeld = Boolean(document.getElementById('ovSimTabCheck')?.checked);
  const mayhemSimActive = Boolean(document.getElementById('ovSimMayhemCheck')?.checked);
  const loadingSimActive = Boolean(document.getElementById('ovSimLoadingCheck')?.checked);

  const gLbl = document.getElementById('ovSimGoldLbl');
  const cLbl = document.getElementById('ovSimCsLbl');
  if (gLbl) gLbl.textContent = `${goldDiff >= 0 ? '+' : ''}${goldDiff}G`;
  if (cLbl) cLbl.textContent = `${cs} CS`;

  try {
    await fetch('/api/overlays/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        active: overlayUiState.screenPreview,
        tabHeld,
        mayhemSimActive,
        loadingSimActive,
        championName: champ,
        enemyLaner: enemy,
        position: role,
        targetLeague,
        gameTimeSec: timeSec,
        cs,
        level: lvl,
        spent: getSpentForSimLevel(champ, enemy, lvl),
        goldDiff,
        wardScore: 0,
        enemyJunglerName: 'LeeSin'
      })
    });
    const forceParam = overlayUiState.config?.forceMayhemMode ? '&forceMayhem=1' : '';
    const st = await fetch(`/api/overlays/state?targetLeague=${encodeURIComponent(targetLeague)}${forceParam}`).then(r => r.json());
    const hudEl = document.getElementById('ovHudSyncStatus');
    if (hudEl && st?.hudConfig) {
      const hc = st.hudConfig;
      const wm = hc.windowMode === 2 ? 'Sin bordes' : hc.windowMode === 1 ? 'Ventana' : 'Pantalla completa';
      hudEl.textContent = `HUD LoL: ${hc.width}×${hc.height} · GlobalScale ${Math.round((hc.globalScale ?? 0) * 100)}% · ${wm}${hc.mirroredScoreboard ? ' · Espejo ON' : ''}`;
    }
    renderInlineOverlayStage(st, tabHeld);
  } catch { /* ignore */ }
}

function renderScoutTeamCards(players) {
  return (players || []).map(p => {
    const isEnemy = !p.isAlly;
    const isMe = Boolean(p.isMe);
    const premadeCls = p.groupColor && p.groupColor !== 'none' ? `premade-${p.groupColor}` : '';
    const profColor = (p.proficiencyTone === 'otp' || p.proficiencyTone === 'main') ? 'var(--emerald)'
      : (p.proficiencyTone === 'first' || p.proficiencyTone === 'bad') ? 'var(--crimson)'
      : 'var(--gold)';
    return `
      <div class="scout-card ${isEnemy ? 'is-enemy' : ''} ${isMe ? 'is-me' : ''} ${premadeCls}">
        <div style="display: flex; align-items: center; gap: 6px;">
          ${p.championIcon ? `<img src="${esc(p.championIcon)}" style="width: 26px; height: 26px; border-radius: 6px;" alt="${esc(p.championName)}" />` : ''}
          <div style="min-width: 0; flex: 1;">
            <div style="display:flex; align-items:center; gap:4px; min-width:0;">
              ${p.position ? `<span class="badge mono" style="font-size:0.58rem; padding:1px 4px;">${esc(p.position)}</span>` : ''}
              ${isMe ? `<span class="badge badge-cyan mono" style="font-size:0.58rem; padding:1px 4px;">TÚ</span>` : ''}
              ${p.riotId && p.riotId.includes('#')
                ? `<button type="button" class="scout-name-btn" data-scout-open-profile="${esc(p.riotId)}" data-scout-region="${esc(p.region || 'euw')}" title="Abrir perfil de ${esc(p.riotId)} en MAVA LoL Coach">${esc(p.riotId)}</button>`
                : `<div style="font-size: 0.74rem; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${esc(p.riotId || p.championName)}</div>`
              }
            </div>
            <div class="mono" style="font-size: 0.65rem; color: var(--cyan);">${esc(p.rankText || '')}${p.champGames ? ` · ${p.champGames}G (${p.champWinRate ?? '-'}%)` : ''}</div>
          </div>
          ${p.opggUrl ? `<a href="${esc(p.opggUrl)}" target="_blank" rel="noopener" class="btn btn-xs" style="padding: 2px 5px; font-size: 0.62rem;">OP.GG ↗</a>` : ''}
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 4px;">
          <span class="mono" style="font-size: 0.63rem; font-weight: 800; color: ${profColor};">${esc(p.proficiencyBadge || '')}</span>
          ${p.groupBadge ? `<span class="badge badge-gold mono" style="font-size: 0.61rem; padding: 1px 5px;">${esc(p.groupBadge)}</span>` : ''}
          ${p.appTag ? `<span class="badge badge-cyan mono" style="font-size: 0.61rem; padding: 1px 5px;">${esc(p.appTag)}</span>` : ''}
        </div>
        <div style="font-size: 0.66rem; color: var(--text-muted);">${esc(p.playstyle || '')}</div>
        <div style="display: flex; flex-wrap: wrap; gap: 3px;">
          ${(p.strengths || []).map(s => `<span class="scout-trait-green">${esc(s)}</span>`).join('')}
          ${(p.weaknesses || []).map(w => `<span class="scout-trait-red">${esc(w)}</span>`).join('')}
        </div>
      </div>
    `;
  }).join('');
}

const lobbyScoutUiState = { visible: false, data: null, simSide: 'blue', dismissedLobbyKey: '', lastAutoOpenedKey: '' };

async function fetchAndRenderLiveLobbyScout(autoShow = false) {
  const panel = document.getElementById('liveLoadingScoutPanel');
  if (!panel) return;
  try {
    let res = await fetch('/api/live/lobby-scout').then(r => r.json());
    if (!res?.scout) {
      const myChamp = state.liveDraft.myPick?.ddKey || 'Yasuo';
      res = await fetch(`/api/live/lobby-scout?sim=1&champion=${encodeURIComponent(myChamp)}&side=${encodeURIComponent(lobbyScoutUiState.simSide)}`).then(r => r.json());
    }
    lobbyScoutUiState.data = res?.scout || null;
    const scKey = lobbyScoutUiState.data?.lobbyKey || '';
    if (autoShow && scKey && lobbyScoutUiState.dismissedLobbyKey !== scKey) {
      lobbyScoutUiState.visible = true;
      lobbyScoutUiState.lastAutoOpenedKey = scKey;
    }
    if (!lobbyScoutUiState.visible || !lobbyScoutUiState.data) {
      panel.hidden = true;
      return;
    }
    const sc = lobbyScoutUiState.data;
    const isRedSide = sc.myTeamSide === 'RED';
    const topPlayers = sc.topTeam || (isRedSide ? sc.enemies : sc.allies) || [];
    const bottomPlayers = sc.bottomTeam || (isRedSide ? sc.allies : sc.enemies) || [];

    panel.hidden = false;
    panel.innerHTML = `
      <div class="section-head" style="margin-bottom: 8px;">
        <div>
          <div class="section-title" style="display:flex; align-items:center; gap:7px;">${uiIcon('search', 15)}<span>Scouting OP.GG del Lobby (${sc.loadedCount}/${sc.totalCount})${sc.isSimulated ? ' · MODO DEMO (Sin partida activa)' : ''}</span></div>
          <div class="section-sub">Orden exacto de Pantalla de Carga (Azul Arriba · Rojo Abajo) · Haz clic en un nombre para ver su perfil</div>
        </div>
        <div style="display:flex; gap:6px; align-items:center;">
          ${sc.isSimulated ? `<button id="toggleSimScoutSideBtn" class="btn btn-xs">${uiIcon('swap', 12)} Probar lado: ${isRedSide ? 'ROJO' : 'AZUL'}</button>` : ''}
          <button id="closeLobbyScoutPanelBtn" class="btn btn-xs">${uiIcon('x', 12)} Cerrar</button>
        </div>
      </div>
      <div class="mono" style="font-size: 0.68rem; color: #38bdf8; font-weight: 800; margin-bottom: 4px;">
        EQUIPO AZUL (FILA SUPERIOR EN PANTALLA DE CARGA · ${isRedSide ? 'RIVALES' : 'TU EQUIPO'})
      </div>
      <div class="scout-team-grid" style="margin-bottom: 8px;">${renderScoutTeamCards(topPlayers)}</div>
      <div class="mono" style="font-size: 0.68rem; color: var(--crimson); font-weight: 800; margin-bottom: 4px;">
        EQUIPO ROJO (FILA INFERIOR EN PANTALLA DE CARGA · ${isRedSide ? 'TU EQUIPO' : 'RIVALES'})
      </div>
      <div class="scout-team-grid">${renderScoutTeamCards(bottomPlayers)}</div>
    `;
    panel.querySelectorAll('[data-scout-open-profile]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rid = btn.dataset.scoutOpenProfile;
        const reg = btn.dataset.scoutRegion || 'euw';
        if (rid) {
          switchTab('dpm');
          openSummonerProfile(rid, reg);
        }
      });
    });
    document.getElementById('toggleSimScoutSideBtn')?.addEventListener('click', () => {
      lobbyScoutUiState.simSide = lobbyScoutUiState.simSide === 'blue' ? 'red' : 'blue';
      fetchAndRenderLiveLobbyScout(true);
    });
    document.getElementById('closeLobbyScoutPanelBtn')?.addEventListener('click', () => {
      lobbyScoutUiState.visible = false;
      lobbyScoutUiState.dismissedLobbyKey = sc.lobbyKey || '';
      panel.hidden = true;
    });
  } catch { /* ignore */ }
}

function renderInlineOverlayStage(st, tabHeld) {
  const box = document.getElementById('ovInlinePreviewBox');
  const strip = document.getElementById('ovSkillPlanStrip');
  if (!box || !st) return;

  const cfg = overlayUiState.config;
  if (st.previewLoadingSim && st.loadingScout) {
    const sc = st.loadingScout;
    const isRedSide = sc.myTeamSide === 'RED';
    const topPlayers = sc.topTeam || (isRedSide ? sc.enemies : sc.allies) || [];
    const bottomPlayers = sc.bottomTeam || (isRedSide ? sc.allies : sc.enemies) || [];
    box.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <span class="badge badge-cyan mono">PANTALLA DE CARGA · OVERLAYS DE PARTIDA OCULTOS (${isRedSide ? 'LADO ROJO' : 'LADO AZUL'})</span>
        <span class="mono" style="font-size: 0.7rem; color: var(--text-muted);">${tabHeld ? 'TAB pulsado: 10 Tarjetas OP.GG visibles' : 'Sin TAB: Solo píldora de estado'}</span>
      </div>
      ${tabHeld ? `
        <div class="mono" style="font-size: 0.66rem; color: #38bdf8; font-weight: 800;">EQUIPO AZUL (FILA SUPERIOR · ${isRedSide ? 'RIVALES' : 'TU EQUIPO'})</div>
        <div class="scout-team-grid">${renderScoutTeamCards(topPlayers)}</div>
        <div class="mono" style="font-size: 0.66rem; color: var(--crimson); font-weight: 800;">EQUIPO ROJO (FILA INFERIOR · ${isRedSide ? 'TU EQUIPO' : 'RIVALES'})</div>
        <div class="scout-team-grid">${renderScoutTeamCards(bottomPlayers)}</div>
      ` : `
        <div style="align-self: center; padding: 6px 14px; border-radius: 99px; background: rgba(6,11,22,0.92); border: 1.5px solid #38bdf8; font-size: 0.76rem; font-weight: 800; display:inline-flex; align-items:center; gap:7px;">
          ${uiIcon('search', 14)}<span>SCOUTING 10/10 OP.GG · Mantén TAB o pulsa O para ver las 10 tarjetas</span>
        </div>
      `}
    `;
    if (strip) strip.innerHTML = '';
    return;
  }

  const cs = st.csBenchmark;
  const g = st.tabGold;
  const sp = st.skillPlan;
  const w = st.wardAdvisor;

  const csDiffTxt = cs ? (cs.csDiff >= 0 ? `+${cs.csDiff}` : `${cs.csDiff}`) : '';
  const ahead = g?.direction === 'me';

  box.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; flex-wrap: wrap;">
      <div>
        ${cfg.showJungleWard && w?.active ? `
          <div style="padding: 5px 10px; border-radius: 8px; background: rgba(245, 158, 11, 0.16); border: 1px solid #f59e0b; font-size: 0.74rem; font-weight: 700; color: #fde68a;">
            ${esc(w.title)}
          </div>
        ` : `<span class="badge badge-cyan mono">${esc(w?.title || 'Sin alerta ward ahora')}</span>`}
      </div>

      ${cfg.showCsBenchmark && cs ? `
        <div style="padding: 5px 10px; border-radius: 7px; background: rgba(6, 9, 18, 0.88); border: 1px solid ${cs.status === 'ahead' ? '#34d399' : cs.status === 'behind' ? '#fb7185' : '#38bdf8'}; font-size: 0.72rem;" class="mono" title="${esc(cs.benchmarkNote || '')}">
          <div style="display:flex; align-items:center; gap:6px;">
            <span style="padding:1px 5px; border-radius:4px; background:rgba(56,189,248,0.2); color:#7dd3fc; font-weight:800;">${esc(cs.leagueShort || 'DIA')} · ${esc(cs.roleLabel || 'Mid')}</span>
            <strong style="color:${cs.matchupSeverity === 'hard' ? '#fca5a5' : cs.matchupSeverity === 'favorable' ? '#6ee7b7' : '#e2e8f0'};">${esc(cs.matchupTag || cs.benchmarkLabel)}</strong>
            <span style="color:var(--text-dim); font-size:0.65rem;">${esc(cs.phaseLabel || '')}</span>
          </div>
          <div style="margin-top:2px; display:flex; align-items:center; gap:6px;">
            <strong style="color:#fff;">${cs.cs} CS · ${cs.myCsPerMin.toFixed(1)}/m</strong>
            <span style="color:var(--text-muted);">Meta ${Number(cs.expectedCsPerMin ?? cs.diamondCsPerMin ?? 0).toFixed(1)}/m (${cs.expectedCsNow})</span>
            <span style="font-weight:800; color:${cs.status === 'ahead' ? '#34d399' : cs.status === 'behind' ? '#fb7185' : '#fbbf24'};">${csDiffTxt} · ${esc(cs.verdictLabel || '')}</span>
            ${cs.vsEnemyCsDiff !== null && cs.vsEnemyCsDiff !== undefined ? `<span style="color:${cs.vsEnemyCsDiff >= 0 ? '#34d399' : '#fca5a5'};">vs Rival ${cs.vsEnemyCsDiff >= 0 ? '+' : ''}${cs.vsEnemyCsDiff}</span>` : ''}
          </div>
        </div>
      ` : ''}
    </div>

    ${cfg.showTabGold && (tabHeld || st.previewTabHeld) && g ? `
      <div style="align-self: center; display: flex; flex-direction: column; align-items: center; gap: 4px;">
        <div style="display: inline-flex; align-items: center; gap: 10px; padding: 3px 12px; border-radius: 5px; background: rgba(10, 20, 32, 0.95); border: 1px solid rgba(196, 162, 92, 0.55); font-size: 0.78rem; font-weight: 800;" class="mono">
          <span style="color: ${g.teamDirection === 'me' ? '#34d399' : '#f87171'};">${g.myTeamGold ?? g.myGold}</span>
          <span style="padding: 1px 6px; border-radius: 4px; background: rgba(10,25,42,0.95); border: 1px solid rgba(56,189,248,0.45); color: ${g.teamDirection === 'me' ? '#34d399' : '#7dd3fc'};">
            ${g.teamDirection === 'me' ? '◀◀' : '▶▶'} ${g.teamAbsDiff ?? g.absDiff}
          </span>
          <span style="color: ${g.teamDirection !== 'me' ? '#f87171' : '#fbbf24'};">${g.enemyTeamGold ?? g.enemyGold}</span>
        </div>
        <div style="display: flex; flex-direction: column; gap: 3px; align-items: center;">
          ${(g.rows || []).map(r => `
            <div style="display: inline-flex; align-items: center; gap: 10px; font-size: 0.68rem;">
              <span style="width: 66px; text-align: right; color: var(--text-muted);">${esc(r.allyChamp || r.role)}</span>
              <span class="mono" style="min-width: 44px; text-align: center; padding: 1px 4px; border-radius: 4px; background: rgba(8,16,28,0.9); border: 1px solid ${r.direction === 'me' ? 'rgba(52,211,153,0.6)' : 'rgba(248,113,113,0.6)'}; color: ${r.direction === 'me' ? '#34d399' : '#fca5a5'}; font-weight: 800;">
                ${r.direction === 'me' ? '◀◀' : '▶▶'} ${r.absDiff}
              </span>
              <span style="width: 66px; color: var(--text-muted);">${esc(r.enemyChamp || r.role)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : `<div style="text-align: center; font-size: 0.72rem; color: var(--text-dim);">Pulsa «Simular tecla TAB» para previsualizar el oro vs rival</div>`}

    ${cfg.showSkillHighlight && sp ? `
      <div style="align-self: center; display: flex; flex-direction: column; align-items: center; gap: 5px;">
        <div style="font-size: 0.7rem; font-weight: 800; padding: 2px 8px; border-radius: 5px; background: rgba(127, 29, 29, 0.9); border: 1px solid #ef4444; color: #fee2e2;">
          ${esc(sp.pointReason)}
        </div>
        <div style="display: flex; gap: 6px;">
          ${['Q', 'W', 'E', 'R'].map(k => {
            const isRed = sp.recommendedKey === k;
            return `
              <div class="mono" style="width: 38px; height: 38px; border-radius: 7px; display: flex; flex-direction: column; align-items: center; justify-content: center; font-weight: 800; font-size: 0.8rem; border: ${isRed ? '2px solid #ef4444' : '1px solid var(--border)'}; background: ${isRed ? 'rgba(239,68,68,0.36)' : 'rgba(6,9,18,0.6)'}; color: ${isRed ? '#fff' : 'var(--text-muted)'};">
                ${isRed ? '<span style="font-size: 8px; color: #fecaca;">▲</span>' : ''}
                <span>${k}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : ''}

    ${cfg.showMayhemAugments !== false && st.mayhem?.offeredCards?.length ? `
      <div>
        <div class="mono" style="font-size: 0.68rem; color: #f472b6; font-weight: 800; margin-bottom: 4px; display:flex; align-items:center; gap:6px;">
          ${uiIcon('hexagon', 13)}<span>ARAM MAYHEM · ${esc(st.mayhem.champion?.name || st.championName)} (Tier debajo de cada aumento)</span>
        </div>
        <div class="ov-inline-mayhem-row">
          ${st.mayhem.offeredCards.map(c => {
            const tBg = c.tier === 'S+' ? 'linear-gradient(135deg,#f472b6,#fde047,#38bdf8);color:#080c14;'
              : c.tier === 'S' ? 'background:rgba(16,185,129,0.28);color:#6ee7b7;'
              : c.tier === 'A' ? 'background:rgba(56,189,248,0.25);color:#7dd3fc;'
              : c.tier === 'B' ? 'background:rgba(245,158,11,0.24);color:#fde68a;'
              : c.tier === 'C' ? 'background:rgba(251,146,60,0.24);color:#fed7aa;'
              : 'background:rgba(239,68,68,0.25);color:#fecaca;';
            return `
              <div class="ov-inline-mayhem-card ${c.isBestChoice ? 'best' : ''}">
                <div class="ov-inline-mayhem-tier mono" style="background: ${tBg}">${esc(c.tier)}</div>
                <div style="min-width: 0; flex: 1;">
                  <div style="font-size: 0.71rem; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${esc(c.nameEs)}</div>
                  <div class="mono" style="font-size: 0.64rem; color: ${c.isBestChoice ? '#34d399' : 'var(--text-muted)'};">#${c.rank} · ${c.winRatePct}% · ${esc(c.recommendationTag)}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : ''}

    ${(st.adaptiveBuild || st.cooldownBoard) ? renderAdaptiveAndCooldownPanelHtml(
      cfg.showAdaptiveBuildHud !== false ? st.adaptiveBuild : null,
      (cfg.showAllyUlts !== false || (cfg.showEnemyCooldownsTab !== false && (tabHeld || st.previewTabHeld))) ? st.cooldownBoard : null
    ) : ''}
  `;
  bindAdaptiveCooldownButtons(box);

  if (strip && sp?.order18) {
    strip.innerHTML = `
      <div style="font-size: 0.74rem; font-weight: 700; color: ${sp.wallSkippedLv3 ? 'var(--gold)' : 'var(--cyan)'}; margin-bottom: 5px;">
        ${esc(sp.earlyRuleSummary)}
      </div>
      <div class="ov-skill-seq mono">
        ${sp.order18.map((k, idx) => `
          <div class="ov-seq-cell key-${k} ${idx === sp.totalSpent ? 'next-red' : ''}" title="Nivel ${idx + 1}: ${k}">
            <div style="font-size: 8px; opacity: 0.65;">${idx + 1}</div>
            <div>${k}</div>
          </div>
        `).join('')}
      </div>
    `;
  }
}

setInterval(() => {
  if (document.hidden || (state.liveDraft?.lcuClient?.phase !== 'InProgress' && state.selectedTab !== 'overlays')) return;
  const now = Date.now();
  document.querySelectorAll('[data-app-cd-exp]').forEach(span => {
    const exp = Number(span.dataset.appCdExp || 0);
    if (!exp) return;
    const rem = Math.max(0, Math.ceil((exp - now) / 1000));
    if (rem > 0) {
      span.textContent = fmtCdSec(rem);
    } else {
      span.dataset.appCdExp = '0';
      span.textContent = span.dataset.appCdIdle || 'LISTO';
      const parent = span.closest('.app-cd-chip');
      if (parent) {
        parent.classList.remove('app-cd-down', 'app-cd-warn');
        parent.classList.add('app-cd-ready');
      }
    }
  });
}, 250);

async function initOverlaysTab() {
  if (window.mavaDesktop?.getOverlayConfig) {
    try {
      overlayUiState.config = await window.mavaDesktop.getOverlayConfig();
    } catch { /* ignore */ }
  }
  if (window.mavaDesktop?.onOverlayConfigChange) {
    window.mavaDesktop.onOverlayConfigChange(cfg => {
      overlayUiState.config = cfg;
      syncOverlayControlsFromConfig();
    });
  }
  syncOverlayControlsFromConfig();

  document.getElementById('ovEnabledCheck')?.addEventListener('change', e => pushOverlayConfig({ enabled: e.target.checked }));
  document.getElementById('ovAutoHudCheck')?.addEventListener('change', e => pushOverlayConfig({ autoHudSync: e.target.checked }));
  document.getElementById('ovTabGoldCheck')?.addEventListener('change', e => pushOverlayConfig({ showTabGold: e.target.checked }));
  document.getElementById('ovCsBenchCheck')?.addEventListener('change', e => pushOverlayConfig({ showCsBenchmark: e.target.checked }));
  document.getElementById('ovSkillCheck')?.addEventListener('change', e => pushOverlayConfig({ showSkillHighlight: e.target.checked }));
  document.getElementById('ovWardCheck')?.addEventListener('change', e => pushOverlayConfig({ showJungleWard: e.target.checked }));
  document.getElementById('ovMayhemAugCheck')?.addEventListener('change', e => pushOverlayConfig({ showMayhemAugments: e.target.checked }));
  document.getElementById('ovMayhemBuildsCheck')?.addEventListener('change', e => pushOverlayConfig({ showMayhemBuildsHud: e.target.checked }));
  document.getElementById('ovForceMayhemCheck')?.addEventListener('change', e => pushOverlayConfig({ forceMayhemMode: e.target.checked }));
  document.getElementById('ovLoadingScoutCheck')?.addEventListener('change', e => pushOverlayConfig({ showLoadingScout: e.target.checked }));
  document.getElementById('ovAdaptiveHudCheck')?.addEventListener('change', e => pushOverlayConfig({ showAdaptiveBuildHud: e.target.checked }));
  document.getElementById('ovAllyUltsCheck')?.addEventListener('change', e => pushOverlayConfig({ showAllyUlts: e.target.checked }));
  document.getElementById('ovEnemyCdTabCheck')?.addEventListener('change', e => pushOverlayConfig({ showEnemyCooldownsTab: e.target.checked }));

  document.getElementById('ovCsLeagueSelect')?.addEventListener('change', e => pushOverlayConfig({ csTargetLeague: e.target.value }));
  document.getElementById('ovCsXRange')?.addEventListener('input', e => pushOverlayConfig({ csX: Number(e.target.value) }));
  document.getElementById('ovCsYRange')?.addEventListener('input', e => pushOverlayConfig({ csY: Number(e.target.value) }));
  document.getElementById('ovTabTopRange')?.addEventListener('input', e => pushOverlayConfig({ tabTopPx: Number(e.target.value) }));
  document.getElementById('ovTabRow1Range')?.addEventListener('input', e => pushOverlayConfig({ tabFirstRowOffsetPx: Number(e.target.value) }));
  document.getElementById('ovTabRowRange')?.addEventListener('input', e => pushOverlayConfig({ tabRowHeightPx: Number(e.target.value) }));
  document.getElementById('ovTabScaleRange')?.addEventListener('input', e => pushOverlayConfig({ tabScaleFactor: Number(e.target.value) }));
  document.getElementById('ovSkillBottomRange')?.addEventListener('input', e => pushOverlayConfig({ skillBarBottomPx: Number(e.target.value) }));
  document.getElementById('ovSkillOffXRange')?.addEventListener('input', e => pushOverlayConfig({ skillBarOffsetX: Number(e.target.value) }));
  document.getElementById('ovSkillScaleRange')?.addEventListener('input', e => pushOverlayConfig({ skillBarScale: Number(e.target.value) }));
  document.getElementById('ovMayhemOffYRange')?.addEventListener('input', e => pushOverlayConfig({ mayhemCardOffsetY: Number(e.target.value) }));
  document.getElementById('ovMayhemScaleRange')?.addEventListener('input', e => pushOverlayConfig({ mayhemScale: Number(e.target.value) }));
  document.getElementById('ovLoadTopYRange')?.addEventListener('input', e => pushOverlayConfig({ loadingTopRowY: Number(e.target.value) }));
  document.getElementById('ovLoadBotYRange')?.addEventListener('input', e => pushOverlayConfig({ loadingBottomRowY: Number(e.target.value) }));
  document.getElementById('ovLoadColRange')?.addEventListener('input', e => pushOverlayConfig({ loadingColStepPx: Number(e.target.value) }));
  document.getElementById('ovLoadScaleRange')?.addEventListener('input', e => pushOverlayConfig({ loadingScale: Number(e.target.value) }));
  document.getElementById('ovOpacityRange')?.addEventListener('input', e => pushOverlayConfig({ opacity: Number(e.target.value) }));

  // Populate #ovSimChamp with all 173 champions (core pool pinned at top)
  const simChampEl = document.getElementById('ovSimChamp');
  if (simChampEl && state.staticData?.allChampions?.length) {
    const pinned = ['Yasuo', 'Yone', 'Akali'];
    const rest = state.staticData.allChampions.filter(c => !pinned.includes(c.ddKey));
    simChampEl.innerHTML = [
      ...pinned.map(k => `<option value="${k}">${k}</option>`),
      ...rest.map(c => `<option value="${esc(c.ddKey)}">${esc(c.name)}</option>`)
    ].join('');
  }

  const editBtn = document.getElementById('ovEditModeBtn');
  const applyEditUi = active => {
    overlayUiState.editMode = Boolean(active);
    if (!editBtn) return;
    editBtn.innerHTML = overlayUiState.editMode ? `${uiIcon('lock', 13)}<span>Bloquear Posición</span>` : `${uiIcon('hand', 13)}<span>Mover Overlays</span>`;
    editBtn.classList.toggle('btn-emerald', overlayUiState.editMode);
    editBtn.classList.toggle('btn-gold', !overlayUiState.editMode);
  };
  if (window.mavaDesktop?.onOverlayEditModeChange) {
    window.mavaDesktop.onOverlayEditModeChange(applyEditUi);
  }
  editBtn?.addEventListener('click', async () => {
    const next = !overlayUiState.editMode;
    if (window.mavaDesktop?.setOverlayEditMode) {
      await window.mavaDesktop.setOverlayEditMode(next);
    }
    applyEditUi(next);
  });

  document.getElementById('ovResetPosBtn')?.addEventListener('click', () => {
    pushOverlayConfig({
      autoHudSync: true,
      csX: 1260,
      csY: 12,
      wardX: null,
      wardY: 52,
      tabTopPx: 268,
      tabOffsetX: 0,
      tabOffsetY: 0,
      tabFirstRowOffsetPx: 95,
      tabRowHeightPx: 66,
      tabScaleFactor: 1.0,
      skillBarBottomPx: 40,
      skillBarOffsetX: -68,
      skillBarOffsetY: 8,
      skillBarScale: 1.0,
      mayhemCardOffsetY: 0,
      mayhemOffsetX: 0,
      mayhemScale: 1.0,
      mayhemBuildsX: 18,
      mayhemBuildsY: 140,
      loadingTopRowY: 195,
      loadingBottomRowY: 690,
      loadingColStepPx: 324,
      loadingOffsetX: 0,
      loadingScale: 1.0
    });
  });

  document.getElementById('ovSimMayhemCheck')?.addEventListener('change', e => {
    if (e.target.checked) {
      const lc = document.getElementById('ovSimLoadingCheck');
      if (lc) lc.checked = false;
    }
    refreshOverlaysPreview();
  });
  document.getElementById('ovSimLoadingCheck')?.addEventListener('change', e => {
    if (e.target.checked) {
      const mc = document.getElementById('ovSimMayhemCheck');
      if (mc) mc.checked = false;
    }
    refreshOverlaysPreview();
  });

  ['ovSimChamp', 'ovSimRole', 'ovSimEnemy', 'ovSimLevel', 'ovSimTime', 'ovSimGoldRange', 'ovSimCsRange', 'ovSimTabCheck'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', refreshOverlaysPreview);
    document.getElementById(id)?.addEventListener('change', refreshOverlaysPreview);
  });

  const screenBtn = document.getElementById('ovScreenPreviewBtn');
  screenBtn?.addEventListener('click', () => {
    overlayUiState.screenPreview = !overlayUiState.screenPreview;
    screenBtn.innerHTML = `${uiIcon('eye', 13)}<span>${overlayUiState.screenPreview ? 'Proyectar: ON' : 'Proyectar: OFF'}</span>`;
    screenBtn.classList.toggle('btn-emerald', overlayUiState.screenPreview);
    refreshOverlaysPreview();
  });

  refreshOverlaysPreview();
}

// ==================== TAB: ARAM MAYHEM (TIER LIST S+..D + TOP 3 BUILDS) ====================
const mayhemUiState = {
  champKey: 'Yasuo',
  guide: null,
  summaryById: new Map(),
  rarityFilter: 'ALL',
  searchQuery: '',
  toast: null,
  lastAutoChampKey: '',
  benchChampions: []
};

function tierBadgeClass(tier = 'B') {
  const t = String(tier || 'B').toUpperCase();
  if (t === 'S+') return 't-splus';
  if (t === 'S') return 't-s';
  if (t === 'A') return 't-a';
  if (t === 'B') return 't-b';
  if (t === 'C') return 't-c';
  return 't-d';
}

function handleLiveMayhemClientUpdate(client) {
  const badge = document.getElementById('mayhemLiveStatusBadge');
  if (!client || !client.lcuConnected) {
    if (badge) {
      badge.classList.remove('live-active');
      badge.textContent = 'ARAM: MAYHEM · MANUAL';
    }
    mayhemUiState.benchChampions = [];
    renderMayhemBench();
    return;
  }

  const isModeMayhem = Boolean(client.isMayhem || client.isAram || client.inGame?.isMayhem);
  if (badge) {
    badge.classList.toggle('live-active', isModeMayhem);
    if (client.inGame?.isMayhem) {
      badge.textContent = `● ARAM MAYHEM EN PARTIDA · ${client.inGame.championName}`;
    } else if (client.phase === 'ChampSelect' && isModeMayhem) {
      badge.textContent = `● ARAM MAYHEM CHAMP SELECT`;
    } else {
      badge.textContent = 'ARAM: MAYHEM · LISTO';
    }
  }

  mayhemUiState.benchChampions = isModeMayhem && client.champSelect?.benchChampions
    ? client.champSelect.benchChampions
    : [];
  renderMayhemBench();

  const liveChampKey = client.inGame?.isMayhem
    ? (client.inGame.championDdKey || client.inGame.championName)
    : (isModeMayhem ? (client.champSelect?.myChampionDdKey || client.champSelect?.myChampionName) : '');

  if (liveChampKey && liveChampKey !== mayhemUiState.lastAutoChampKey) {
    mayhemUiState.lastAutoChampKey = liveChampKey;
    const sel = document.getElementById('mayhemChampSelect');
    if (sel) sel.value = liveChampKey;
    loadMayhemChampionGuide(liveChampKey);
  }
}

function renderMayhemBench() {
  const el = document.getElementById('mayhemBenchStrip');
  if (!el) return;
  const list = mayhemUiState.benchChampions || [];
  if (!list.length) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <div class="mayhem-bench-row">
      <span class="mono" style="font-size: 0.7rem; color: var(--cyan); font-weight: 800;">BANQUILLO EN VIVO:</span>
      ${list.map(b => {
        const meta = mayhemUiState.summaryById.get(Number(b.championId));
        return `
          <button class="mayhem-bench-chip" data-bench-champ="${esc(b.ddKey || b.name)}">
            <img src="${esc(b.icon)}" alt="${esc(b.name)}" />
            <span>${esc(b.name)}</span>
            ${meta ? `<span class="mono" style="color: ${meta.tier === 'S' ? '#34d399' : meta.tier === 'A' ? '#38bdf8' : '#fbbf24'};">[${esc(meta.tier)} · ${meta.winRatePct}%]</span>` : ''}
          </button>
        `;
      }).join('')}
    </div>
  `;
  el.querySelectorAll('[data-bench-champ]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.benchChamp;
      const sel = document.getElementById('mayhemChampSelect');
      if (sel) sel.value = key;
      loadMayhemChampionGuide(key);
    });
  });
}

async function loadMayhemChampionGuide(champKey) {
  mayhemUiState.champKey = champKey || 'Yasuo';
  const buildsEl = document.getElementById('mayhemBuildsGrid');
  if (buildsEl) buildsEl.innerHTML = `<div class="text-muted">Cargando builds y tier list de ARAM Mayhem para ${esc(mayhemUiState.champKey)}...</div>`;
  try {
    const guide = await fetch(`/api/mayhem/champion?champion=${encodeURIComponent(mayhemUiState.champKey)}`).then(r => r.json());
    if (guide?.error) throw new Error(guide.error);
    mayhemUiState.guide = guide;
    renderMayhemTab();
  } catch (err) {
    if (buildsEl) buildsEl.innerHTML = `<div style="color: var(--crimson);">Error cargando datos de ARAM Mayhem: ${esc(err.message)}</div>`;
  }
}

async function importMayhemItemSet(itemSet, champDdKey) {
  const toastEl = document.getElementById('mayhemToastBanner');
  try {
    const res = await fetch('/api/live/import-build', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemSet, champDdKey })
    }).then(r => r.json());
    if (res.error) throw new Error(res.error);
    if (toastEl) {
      toastEl.hidden = false;
      toastEl.textContent = `✓ ${res.message}`;
    }
  } catch (err) {
    if (toastEl) {
      toastEl.hidden = false;
      toastEl.textContent = `✕ Error al importar build: ${err.message}`;
    }
  }
}

function renderMayhemTab() {
  const g = mayhemUiState.guide;
  if (!g) return;
  const ch = g.champion || {};

  const bannerEl = document.getElementById('mayhemChampBanner');
  if (bannerEl) {
    bannerEl.innerHTML = `
      <div class="mayhem-champ-header">
        <div style="display: flex; align-items: center; gap: 11px;">
          <img src="${esc(ch.icon)}" style="width: 48px; height: 48px; border-radius: 10px; border: 1.5px solid var(--border-bright);" alt="${esc(ch.name)}" />
          <div>
            <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
              <strong style="font-size: 1.05rem;">${esc(ch.name)}</strong>
              <span class="badge badge-cyan mono">Tier ${esc(ch.tier)} · #${ch.rank || '-'}</span>
              <span class="badge badge-emerald mono">${ch.winRatePct}% WR</span>
              <span class="badge badge-gold mono">Parche ${esc(g.patch)}</span>
            </div>
            <div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 2px;">
              Muestra analizada: <strong class="mono">${Number(ch.games || 0).toLocaleString('es-MX')}</strong> partidas de ${esc(ch.name)} en ARAM Mayhem (${Number(g.totalMatches || 0).toLocaleString('es-MX')} totales)
            </div>
          </div>
        </div>
        <div class="mono" style="font-size: 0.72rem; color: #f472b6;">
          Overlay OCR in-game: Lee 3 cartas y muestra <strong>S+ / S / A / B / C / D</strong> debajo de cada aumento
        </div>
      </div>
    `;
  }

  // Render Top 3 Builds (Best -> Worst)
  const buildsEl = document.getElementById('mayhemBuildsGrid');
  if (buildsEl) {
    buildsEl.innerHTML = (g.builds || []).map(b => `
      <div class="mayhem-build-card rank-${b.rank}">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
          <span class="badge ${b.rank === 1 ? 'badge-emerald' : b.rank === 2 ? 'badge-cyan' : 'badge-gold'} mono">${esc(b.rankLabel)}</span>
          <span class="mono" style="font-size: 0.74rem; font-weight: 800; color: var(--text-main);">[${esc(b.tier)}] ${b.winRatePct}% WR · ${b.pickRatePct}% PR</span>
        </div>
        <div style="display: flex; align-items: baseline; justify-content: space-between;">
          <strong style="font-size: 0.92rem;">${esc(b.archetypeLabel)}</strong>
          <span class="mono" style="font-size: 0.68rem; color: var(--text-muted);">${Number(b.games || 0).toLocaleString('es-MX')} partidas</span>
        </div>

        ${b.starters?.length ? `
          <div style="display: flex; align-items: center; gap: 5px; font-size: 0.7rem; color: var(--text-muted);">
            <span>Inicio:</span>
            ${b.starters.map(it => `<img src="${esc(it.icon)}" title="${esc(it.name)} (${it.gold}G)" style="width: 24px; height: 24px; border-radius: 5px; border: 1px solid var(--border);" />`).join('')}
            ${b.bootsSkipped ? `<span class="mono" style="color: var(--gold); margin-left: 4px;">(Sin botas)</span>` : ''}
          </div>
        ` : ''}

        <div class="mayhem-items-strip">
          ${(b.fullItems || []).map((it, idx) => `
            <div class="mayhem-item-tile" title="${idx + 1}.º ${esc(it.name)} (${it.gold}G)">
              <span class="mayhem-item-ord mono">${idx + 1}</span>
              <img src="${esc(it.icon)}" alt="${esc(it.name)}" />
            </div>
            ${idx < (b.fullItems || []).length - 1 ? '<span style="color: var(--text-dim); font-size: 0.72rem;">→</span>' : ''}
          `).join('')}
        </div>

        ${b.situationalItems?.length ? `
          <div style="display: flex; align-items: center; gap: 5px; font-size: 0.69rem; color: var(--text-muted);">
            <span>Situacional:</span>
            ${b.situationalItems.map(it => `<img src="${esc(it.icon)}" title="${esc(it.name)} (${it.gold}G)" style="width: 22px; height: 22px; border-radius: 4px; border: 1px solid var(--border);" />`).join('')}
          </div>
        ` : ''}

        <button class="btn btn-xs mayhem-import-single-btn" data-build-rank="${b.rank}" style="margin-top: auto; align-self: flex-start;">${uiIcon('download', 12)}<span>Importar Build #${b.rank} al LoL</span></button>
      </div>
    `).join('');

    buildsEl.querySelectorAll('.mayhem-import-single-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const rank = Number(btn.dataset.buildRank);
        const target = (g.builds || []).find(x => x.rank === rank);
        if (target?.itemSetJson) importMayhemItemSet(target.itemSetJson, ch.ddKey);
      });
    });
  }

  // Render Tier List S+ -> D
  const tierEl = document.getElementById('mayhemTierListContainer');
  if (tierEl) {
    const q = mayhemUiState.searchQuery.trim().toLowerCase();
    const rar = mayhemUiState.rarityFilter;
    const tiers = ['S+', 'S', 'A', 'B', 'C', 'D'];
    tierEl.innerHTML = tiers.map(t => {
      const items = (g.augments || []).filter(a => {
        if (a.tier !== t) return false;
        if (rar !== 'ALL' && a.rarity !== rar) return false;
        if (q && !a.nameEs.toLowerCase().includes(q) && !a.nameEn.toLowerCase().includes(q)) return false;
        return true;
      });
      if (!items.length) return '';
      return `
        <div class="mayhem-tier-row">
          <div class="mayhem-tier-label ${tierBadgeClass(t)} mono">${esc(t)}</div>
          <div class="mayhem-aug-chips">
            ${items.map(a => `
              <div class="mayhem-aug-chip rarity-${esc(a.rarity)}" title="${esc(a.nameEs)} (${esc(a.nameEn)}) · ${esc(a.rarityEs)} · #${a.rank} · ${a.winRatePct}% WR (${a.games} partidas)">
                ${a.icon ? `<img src="${esc(a.icon)}" loading="lazy" alt="${esc(a.nameEs)}" />` : ''}
                <div style="min-width: 0;">
                  <div style="font-size: 0.75rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 155px;">${esc(a.nameEs)}</div>
                  <div class="mono" style="font-size: 0.65rem; color: var(--text-muted);">#${a.rank} · <strong style="color: ${a.winRatePct >= ch.winRatePct ? 'var(--emerald)' : 'var(--text-muted)'};">${a.winRatePct}%</strong> · ${esc(a.rarityEs)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }).join('') || `<div class="text-muted">No hay aumentos que coincidan con el filtro actual.</div>`;
  }

  // Combos
  const combosEl = document.getElementById('mayhemCombosStrip');
  if (combosEl) {
    const combos = g.combos || [];
    combosEl.innerHTML = combos.length ? `
      <div style="font-size: 0.76rem; font-weight: 700; color: var(--gold); margin-bottom: 6px; display:flex; align-items:center; gap:6px;">${uiIcon('flame', 14)}<span>Mejores Combos de 2 Aumentos en ${esc(ch.name)}:</span></div>
      <div style="display: flex; flex-wrap: wrap; gap: 6px;">
        ${combos.slice(0, 6).map(c => `
          <div style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; border-radius: 8px; background: var(--bg-base); border: 1px solid var(--border-bright); font-size: 0.72rem;">
            ${c.augments.map(a => `<span style="font-weight: 700;">${esc(a.nameEs)}</span>`).join(' <span style="color:var(--gold);">+</span> ')}
            <span class="mono" style="color: var(--emerald); font-weight: 800;">${c.winRatePct}% WR</span>
          </div>
        `).join('')}
      </div>
    ` : '';
  }
}

function populateMayhemChampSelect(filter = '') {
  const sel = document.getElementById('mayhemChampSelect');
  if (!sel || !state.staticData?.allChampions) return;
  const q = filter.trim().toLowerCase();
  const list = state.staticData.allChampions.filter(c =>
    !q || c.name.toLowerCase().includes(q) || c.ddKey.toLowerCase().includes(q)
  );
  sel.innerHTML = list.map(c =>
    `<option value="${esc(c.ddKey)}" ${c.ddKey.toLowerCase() === mayhemUiState.champKey.toLowerCase() ? 'selected' : ''}>${esc(c.name)}</option>`
  ).join('');
}

async function initMayhemTab() {
  populateMayhemChampSelect();

  fetch('/api/mayhem/summary').then(r => r.json()).then(sum => {
    for (const c of sum?.champions || []) {
      mayhemUiState.summaryById.set(Number(c.id), c);
    }
    renderMayhemBench();
  }).catch(() => {});

  document.getElementById('mayhemChampSearch')?.addEventListener('input', e => {
    populateMayhemChampSelect(e.target.value);
    const sel = document.getElementById('mayhemChampSelect');
    if (sel && sel.options.length === 1) {
      loadMayhemChampionGuide(sel.value);
    }
  });

  document.getElementById('mayhemChampSelect')?.addEventListener('change', e => {
    loadMayhemChampionGuide(e.target.value);
  });

  document.getElementById('mayhemAugSearchInput')?.addEventListener('input', e => {
    mayhemUiState.searchQuery = e.target.value;
    renderMayhemTab();
  });

  document.querySelectorAll('#mayhemRarityFilter .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      mayhemUiState.rarityFilter = btn.dataset.rarity || 'ALL';
      document.querySelectorAll('#mayhemRarityFilter .seg-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderMayhemTab();
    });
  });

  document.getElementById('mayhemImportAllBuildsBtn')?.addEventListener('click', () => {
    const g = mayhemUiState.guide;
    if (g?.combinedItemSet) importMayhemItemSet(g.combinedItemSet, g.champion.ddKey);
  });

  document.getElementById('mayhemProjectOverlayBtn')?.addEventListener('click', async () => {
    overlayUiState.screenPreview = !overlayUiState.screenPreview;
    const simChamp = document.getElementById('ovSimChamp');
    if (simChamp) simChamp.value = mayhemUiState.guide?.champion?.ddKey || mayhemUiState.champKey;
    const simMayhem = document.getElementById('ovSimMayhemCheck');
    if (simMayhem) simMayhem.checked = true;
    const screenBtn = document.getElementById('ovScreenPreviewBtn');
    if (screenBtn) {
      screenBtn.innerHTML = `${uiIcon('eye', 13)}<span>${overlayUiState.screenPreview ? 'Proyectar: ON' : 'Proyectar: OFF'}</span>`;
      screenBtn.classList.toggle('btn-emerald', overlayUiState.screenPreview);
    }
    const projBtn = document.getElementById('mayhemProjectOverlayBtn');
    if (projBtn) {
      projBtn.innerHTML = `${uiIcon('eye', 13)}<span>${overlayUiState.screenPreview ? 'Ocultar Overlay Simulado' : 'Simular Overlay en Pantalla'}</span>`;
      projBtn.classList.toggle('btn-emerald', overlayUiState.screenPreview);
    }
    await refreshOverlaysPreview();
  });

  await loadMayhemChampionGuide(mayhemUiState.champKey);
}

// ==================== TAB: TEMPEST YASUO MACRO STUDIO ====================
const macroStudioUiState = {
  bound: false,
  busy: false,
  userStopped: false,
  loadedUrl: '',
  lastStatus: null,
  pollTimer: null
};

function renderMacroStudioState(st, explicitError = '') {
  if (st && typeof st === 'object') {
    macroStudioUiState.lastStatus = st;
  }
  const statusBadge = document.getElementById('macroStudioStatusBadge');
  const countBadge = document.getElementById('macroStudioMacrosCount');
  const modeBadge = document.getElementById('macroStudioModeBadge');
  const toggleBtn = document.getElementById('macroStudioToggleBtn');
  const panicBtn = document.getElementById('macroStudioPanicBtn');
  const startBtn = document.getElementById('macroStudioStartBtn');
  const stopBtn = document.getElementById('macroStudioStopBtn');
  const adminBtn = document.getElementById('macroStudioAdminBtn');
  const extLink = document.getElementById('macroStudioExternalLink');
  const banner = document.getElementById('macroStudioBanner');
  const bannerText = document.getElementById('macroStudioBannerText');
  const placeholder = document.getElementById('macroStudioPlaceholder');
  const placeholderSub = document.getElementById('macroStudioPlaceholderSub');
  const frame = document.getElementById('macroStudioFrame');

  const running = Boolean(st?.running && st?.url);
  const engine = st?.engine || null;
  const enabled = Boolean(engine?.engine_enabled);
  const panicKey = String(engine?.panic_key || 'F10').toUpperCase();
  const errMsg = explicitError || st?.error || '';

  if (statusBadge) {
    if (macroStudioUiState.busy) {
      statusBadge.textContent = 'CONECTANDO...';
      statusBadge.className = 'phase-pill';
    } else if (!running) {
      statusBadge.textContent = 'APAGADO';
      statusBadge.className = 'phase-pill';
    } else if (enabled) {
      statusBadge.textContent = 'MOTOR ACTIVO';
      statusBadge.className = 'phase-pill phase-pill-live';
    } else {
      statusBadge.textContent = 'MOTOR EN PAUSA';
      statusBadge.className = 'phase-pill';
    }
  }

  if (countBadge) {
    countBadge.hidden = !running || !engine;
    if (running && engine) {
      countBadge.textContent = `${engine.active_macros_count ?? 0}/${engine.total_macros_count ?? 0} activas · Pánico ${panicKey}`;
    }
  }

  if (modeBadge) {
    modeBadge.hidden = !running;
    if (running) {
      modeBadge.textContent = st.external
        ? `Externo :${st.port}`
        : `Embebido :${st.port}`;
    }
  }

  if (toggleBtn) {
    toggleBtn.disabled = !running || macroStudioUiState.busy;
    toggleBtn.innerHTML = `${uiIcon(enabled ? 'pause' : 'play', 12)}<span>${enabled ? `Pausar (${panicKey})` : `Activar (${panicKey})`}</span>`;
  }
  if (panicBtn) panicBtn.disabled = !running || macroStudioUiState.busy;
  if (startBtn) {
    startBtn.disabled = macroStudioUiState.busy;
    startBtn.innerHTML = `${uiIcon(running ? 'refresh' : 'play', 12)}<span>${running ? 'Reiniciar' : 'Iniciar'}</span>`;
  }
  if (stopBtn) stopBtn.disabled = !running || macroStudioUiState.busy;
  if (adminBtn) adminBtn.disabled = macroStudioUiState.busy;

  if (extLink) {
    extLink.hidden = !running;
    if (running) extLink.href = st.url;
  }

  if (banner && bannerText) {
    if (errMsg) {
      banner.hidden = false;
      bannerText.textContent = errMsg;
    } else {
      banner.hidden = true;
      bannerText.textContent = '';
    }
  }

  if (running && frame) {
    if (placeholder) placeholder.style.display = 'none';
    frame.hidden = false;
    if (macroStudioUiState.loadedUrl !== st.url) {
      macroStudioUiState.loadedUrl = st.url;
      frame.src = st.url;
    }
  } else {
    macroStudioUiState.loadedUrl = '';
    if (frame) {
      frame.hidden = true;
      const curSrc = frame.getAttribute('src');
      if (curSrc && curSrc !== 'about:blank') frame.src = 'about:blank';
    }
    if (placeholder) {
      placeholder.style.display = 'flex';
      if (placeholderSub) {
        if (errMsg) {
          placeholderSub.textContent = errMsg;
        } else if (macroStudioUiState.busy) {
          placeholderSub.textContent = 'Iniciando servidor local Python de TEMPEST // Yasuo Macro Studio...';
        } else {
          placeholderSub.textContent = 'El motor Python de macros está detenido. Pulsa Iniciar para abrir el estudio aquí.';
        }
      }
    }
  }
}

async function refreshMacroStudioStatus() {
  try {
    const res = await fetch('/api/macro-studio/status');
    const data = await res.json();
    renderMacroStudioState(data);
    return data;
  } catch (err) {
    renderMacroStudioState(null, `No se pudo consultar el estado de Macro Studio: ${err.message}`);
    return null;
  }
}

async function callMacroStudioAction(endpoint, body = null) {
  if (macroStudioUiState.busy) return null;
  macroStudioUiState.busy = true;
  const fallbackSt = macroStudioUiState.lastStatus
    ? { ...macroStudioUiState.lastStatus, running: Boolean(macroStudioUiState.loadedUrl), url: macroStudioUiState.loadedUrl }
    : { running: false };
  renderMacroStudioState(fallbackSt);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : '{}'
    });
    const data = await res.json();
    const st = data?.status && typeof data.status === 'object' ? data.status : data;
    const errText = data?.ok === false ? (data.error || st?.error || '') : (st?.error || '');
    macroStudioUiState.busy = false;
    renderMacroStudioState(st, errText);
    return data;
  } catch (err) {
    macroStudioUiState.busy = false;
    renderMacroStudioState(null, `Error comunicando con Macro Studio: ${err.message}`);
    return null;
  }
}

function bindMacroStudioControls() {
  if (macroStudioUiState.bound) return;
  macroStudioUiState.bound = true;

  const startFn = async () => {
    macroStudioUiState.userStopped = false;
    const isRunning = Boolean(macroStudioUiState.loadedUrl);
    await callMacroStudioAction(isRunning ? '/api/macro-studio/restart' : '/api/macro-studio/start');
  };

  const adminFn = async () => {
    macroStudioUiState.userStopped = false;
    await callMacroStudioAction('/api/macro-studio/launch-admin');
  };

  document.getElementById('macroStudioStartBtn')?.addEventListener('click', startFn);
  document.getElementById('macroStudioRetryBtn')?.addEventListener('click', startFn);
  document.getElementById('macroStudioRetryAdminBtn')?.addEventListener('click', adminFn);
  document.getElementById('macroStudioAdminBtn')?.addEventListener('click', adminFn);
  document.getElementById('macroStudioToggleBtn')?.addEventListener('click', () => {
    callMacroStudioAction('/api/macro-studio/toggle');
  });
  document.getElementById('macroStudioPanicBtn')?.addEventListener('click', () => {
    callMacroStudioAction('/api/macro-studio/panic');
  });
  document.getElementById('macroStudioStopBtn')?.addEventListener('click', async () => {
    macroStudioUiState.userStopped = true;
    await callMacroStudioAction('/api/macro-studio/stop');
  });
}

async function ensureMacroStudioTabReady() {
  bindMacroStudioControls();
  if (!macroStudioUiState.pollTimer) {
    macroStudioUiState.pollTimer = setInterval(() => {
      if (state.selectedTab === 'macros' && !macroStudioUiState.busy) {
        refreshMacroStudioStatus();
      }
    }, 2500);
  }
  const st = await refreshMacroStudioStatus();
  if (st?.installed && !st.running && !macroStudioUiState.userStopped && !macroStudioUiState.busy) {
    await callMacroStudioAction('/api/macro-studio/start');
  }
}

// ==================== AUTO-IMPORT ON PICK + GITHUB RELEASES UPDATER ====================
function renderAutoImportControls() {
  const cfg = state.autoImport?.config || {};
  const liveChk = document.getElementById('autoImportLoadoutCheck');
  if (liveChk) liveChk.checked = cfg.enabled !== false;

  const sEnabled = document.getElementById('settingsAutoImportEnabled');
  const sBuild = document.getElementById('settingsAutoImportBuild');
  const sRunes = document.getElementById('settingsAutoImportRunes');
  const sSpells = document.getElementById('settingsAutoImportSpells');
  const sTrig = document.getElementById('settingsAutoImportTrigger');
  const sMode = document.getElementById('settingsAutoImportBuildMode');
  const sNote = document.getElementById('settingsAutoImportStatus');

  if (sEnabled) sEnabled.checked = cfg.enabled !== false;
  if (sBuild) {
    sBuild.checked = cfg.importBuild !== false;
    sBuild.disabled = cfg.enabled === false;
  }
  if (sRunes) {
    sRunes.checked = cfg.importRunes !== false;
    sRunes.disabled = cfg.enabled === false;
  }
  if (sSpells) {
    sSpells.checked = Boolean(cfg.importSpells);
    sSpells.disabled = cfg.enabled === false;
  }
  if (sTrig) {
    sTrig.value = cfg.triggerOn || 'lock';
    sTrig.disabled = cfg.enabled === false;
  }
  if (sMode) {
    sMode.value = cfg.preferredBuildMode || 'auto';
    sMode.disabled = cfg.enabled === false;
  }
  if (sNote) {
    const ev = state.autoImport?.lastEvent;
    if (cfg.enabled === false) {
      sNote.textContent = 'Desactivado · Actívalo aquí o con el interruptor Auto-Import en En Vivo.';
    } else if (ev?.summary) {
      sNote.innerHTML = `<span style="color:#6ee7b7; font-weight:700;">✓ ${esc(ev.summary)}</span>${ev.error ? `<br><span style="color:#fca5a5;">${esc(ev.error)}</span>` : ''}`;
    } else if (ev?.error) {
      sNote.innerHTML = `<span style="color:#fca5a5;">✕ ${esc(ev.error)}</span>`;
    } else {
      sNote.textContent = `Activo (${cfg.triggerOn === 'hover' ? 'al preseleccionar o fijar' : 'al fijar campeón'}) · Se importará automáticamente al pickear en LoL.`;
    }
  }
}

function applyAutoImportPublicState(pubState, { notifyInToast = false } = {}) {
  if (!pubState || typeof pubState !== 'object') return;
  if (pubState.config) state.autoImport.config = { ...pubState.config };
  const ev = pubState.lastEvent || null;
  state.autoImport.lastEvent = ev;
  renderAutoImportControls();

  if (notifyInToast && ev?.id && ev.id !== state.autoImport.lastSeenEventId) {
    state.autoImport.lastSeenEventId = ev.id;
    const msg = ev.summary
      ? `⚡ ${ev.summary}${ev.error ? ` (${ev.error})` : ''}`
      : (ev.error ? `✕ Auto-Import: ${ev.error}` : '');
    if (msg) {
      state.liveDraft.toast = msg;
      if (state.liveDraft.evaluation && state.selectedTab === 'live') {
        renderLiveEvaluationOutput();
      }
    }
  }
}

async function saveAutoImportPatch(patch) {
  try {
    const res = await fetch('/api/live/auto-import/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch || {})
    }).then(r => r.json());
    applyAutoImportPublicState(res, { notifyInToast: false });
  } catch { /* ignore */ }
}

function fmtBytesMb(bytes) {
  const b = Number(bytes || 0);
  if (b <= 0) return '0 MB';
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

async function triggerUpdaterAction(action, payload = null) {
  const d = window.mavaDesktop;
  try {
    if (action === 'check') {
      const st = d?.checkForUpdates
        ? await d.checkForUpdates(true)
        : await fetch('/api/app/update/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ force: true }) }).then(r => r.json());
      if (st) renderAppUpdaterState(st);
      return st;
    }
    if (action === 'config') {
      const st = d?.setUpdateConfig
        ? await d.setUpdateConfig(payload || {})
        : await fetch('/api/app/update/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}) }).then(r => r.json());
      if (st) renderAppUpdaterState(st);
      return st;
    }
    if (action === 'download') {
      const st = d?.downloadUpdate
        ? await d.downloadUpdate()
        : await fetch('/api/app/update/download', { method: 'POST' }).then(r => r.json());
      if (st) renderAppUpdaterState(st);
      return st;
    }
    if (action === 'install') {
      if (d?.installUpdateNow) {
        await d.installUpdateNow();
      } else {
        const relUrl = state.appUpdater?.selectedAsset?.downloadUrl || state.appUpdater?.latestRelease?.htmlUrl || 'https://github.com/MAVA-67/MAVA-LOL-COACH/releases';
        window.open(relUrl, '_blank', 'noopener');
      }
      return null;
    }
    if (action === 'cancelInstall') {
      const st = d?.cancelAutoInstall ? await d.cancelAutoInstall() : null;
      if (st) renderAppUpdaterState(st);
      return st;
    }
    if (action === 'gitPull') {
      if (d?.gitPullAndRestart) {
        const res = await d.gitPullAndRestart();
        if (res && !res.ok && state.appUpdater) {
          renderAppUpdaterState({ ...state.appUpdater, lastError: res.error || 'Error en git pull' });
        }
      }
      return null;
    }
  } catch (err) {
    if (state.appUpdater) {
      renderAppUpdaterState({ ...state.appUpdater, status: 'error', lastError: err.message });
    }
  }
  return null;
}

function renderAppUpdaterState(st) {
  if (!st || typeof st !== 'object') return;
  state.appUpdater = st;
  const curVer = st.currentVersion || '1.4.0';
  const latestVer = st.latestVersion || '';
  const hasUpdate = Boolean(st.hasUpdate && latestVer);
  const relUrl = st.latestRelease?.htmlUrl || `https://github.com/${st.config?.repo || 'MAVA-67/MAVA-LOL-COACH'}/releases`;
  const isPackaged = Boolean(st.runtime?.isPackaged);
  const isPortable = Boolean(st.runtime?.isPortable);
  const canGit = Boolean(st.runtime?.canGitUpdate);

  // 1. Titlebar Version Pill
  const pill = document.getElementById('appVersionPill');
  const dot = document.getElementById('appVersionDot');
  const lbl = document.getElementById('appVersionLabel');
  if (pill && dot && lbl) {
    pill.classList.remove('is-update', 'is-downloading', 'is-ready');
    dot.classList.remove('online');
    if (st.status === 'downloading') {
      pill.classList.add('is-downloading');
      dot.classList.add('online');
      lbl.textContent = `⬇ ${st.downloadProgressPct || 0}% · v${latestVer}`;
      pill.title = `Descargando actualización v${latestVer} (${fmtBytesMb(st.downloadedBytes)} / ${fmtBytesMb(st.totalBytes)})`;
    } else if (st.status === 'downloaded' && hasUpdate) {
      pill.classList.add('is-ready');
      dot.classList.add('online');
      lbl.textContent = st.autoInstallSecondsLeft > 0
        ? `↻ Instalar en ${st.autoInstallSecondsLeft}s`
        : `✓ v${latestVer} lista`;
      pill.title = `Versión v${latestVer} lista para instalar`;
    } else if (hasUpdate) {
      pill.classList.add('is-update');
      lbl.textContent = `⬆ Nueva v${latestVer}`;
      pill.title = `Nueva versión v${latestVer} disponible (actual v${curVer}) · Clic para ver`;
    } else {
      dot.classList.add('online');
      lbl.textContent = `v${curVer}`;
      pill.title = `Versión actual v${curVer} · GitHub MAVA-67/MAVA-LOL-COACH`;
    }
  }

  // 2. Top Alert Banner (visible when new version detected & not dismissed, OR downloading / downloaded)
  const banner = document.getElementById('appUpdateBanner');
  if (banner) {
    const showBanner = Boolean(
      (hasUpdate && !st.isDismissed) ||
      st.status === 'downloading' ||
      st.status === 'downloaded' ||
      st.status === 'installing'
    );
    if (!showBanner) {
      banner.hidden = true;
      banner.innerHTML = '';
    } else {
      banner.hidden = false;
      banner.classList.toggle('is-ready', st.status === 'downloaded' || st.status === 'installing');
      const modeHint = st.status === 'downloading'
        ? `Descargando ${esc(st.selectedAsset?.name || 'instalador')} (${fmtBytesMb(st.downloadedBytes)} / ${fmtBytesMb(st.totalBytes)})...`
        : st.status === 'downloaded'
          ? (st.autoInstallSecondsLeft > 0
              ? `Actualización descargada y lista. Instalando automáticamente en ${st.autoInstallSecondsLeft}s...`
              : isPackaged
                ? 'Actualización descargada. Pulsa "Instalar y reiniciar" para aplicar.'
                : 'Instalador descargado en la carpeta updates/ de la app.')
          : st.status === 'installing'
            ? 'Cerrando app e instalando actualización...'
            : isPackaged
              ? `Hay un release nuevo disponible (actual: v${curVer} → nuevo: v${latestVer}).`
              : `Hay un release nuevo en GitHub (actual: v${curVer} → v${latestVer})${st.gitAheadBehind?.behind ? ` · ${st.gitAheadBehind.behind} commit(s) detrás` : ''}.`;

      let actionButtonsHtml = '';
      if (st.status === 'downloaded' && isPackaged) {
        actionButtonsHtml += `<button type="button" class="btn btn-emerald btn-xs" id="updInstallNowBtn">↻ Instalar y reiniciar</button>`;
        if (st.autoInstallSecondsLeft > 0) {
          actionButtonsHtml += `<button type="button" class="btn btn-xs" id="updCancelCountdownBtn">Posponer</button>`;
        }
      } else if (st.status !== 'downloading' && st.status !== 'installing') {
        if (canGit) {
          actionButtonsHtml += `<button type="button" class="btn btn-gold btn-xs" id="updGitPullBtn">🔄 Actualizar repo + Reiniciar</button>`;
        }
        if (st.selectedAsset?.downloadUrl) {
          actionButtonsHtml += `<button type="button" class="btn btn-emerald btn-xs" id="updDownloadBtn">⬇ ${isPackaged ? 'Descargar e Instalar' : 'Descargar .exe'}</button>`;
        }
      }
      actionButtonsHtml += `<a href="${esc(relUrl)}" target="_blank" rel="noopener" class="btn btn-xs">Ver Release ↗</a>`;
      if (st.status !== 'downloading' && st.status !== 'installing') {
        actionButtonsHtml += `<button type="button" class="btn btn-xs" id="updDismissBtn" title="Ocultar aviso para esta versión">Ignorar</button>`;
      }

      banner.innerHTML = `
        <div class="mava-update-left">
          <div class="mava-update-title">
            <span class="badge ${st.status === 'downloaded' ? 'badge-emerald' : 'badge-gold'} mono">${st.status === 'downloaded' ? 'LISTA' : st.status === 'downloading' ? 'DESCARGANDO' : 'NUEVA VERSIÓN'}</span>
            <span>MAVA LoL Coach v${esc(latestVer)}</span>
          </div>
          <div class="mava-update-sub">${esc(modeHint)}</div>
          ${st.status === 'downloading' ? `
            <div class="mava-update-progress"><div class="mava-update-progress-fill" style="width:${Math.max(4, st.downloadProgressPct || 0)}%;"></div></div>
          ` : ''}
        </div>
        <div class="mava-update-actions">${actionButtonsHtml}</div>
      `;

      document.getElementById('updDownloadBtn')?.addEventListener('click', () => triggerUpdaterAction('download'));
      document.getElementById('updInstallNowBtn')?.addEventListener('click', () => triggerUpdaterAction('install'));
      document.getElementById('updCancelCountdownBtn')?.addEventListener('click', () => triggerUpdaterAction('cancelInstall'));
      document.getElementById('updGitPullBtn')?.addEventListener('click', () => triggerUpdaterAction('gitPull'));
      document.getElementById('updDismissBtn')?.addEventListener('click', () => {
        triggerUpdaterAction('config', { dismissedVersion: latestVer });
      });
    }
  }

  // 3. Settings Card
  const curBadge = document.getElementById('settingsCurrentVersion');
  const rtBadge = document.getElementById('settingsUpdateRuntime');
  const modeSel = document.getElementById('settingsUpdateMode');
  const applyBtn = document.getElementById('settingsApplyUpdateBtn');
  const gitBtn = document.getElementById('settingsGitPullBtn');
  const box = document.getElementById('settingsUpdateStatusBox');
  const openLink = document.getElementById('settingsOpenReleasesLink');

  if (curBadge) curBadge.textContent = `Actual: v${curVer}`;
  if (rtBadge) {
    rtBadge.textContent = isPortable
      ? 'Modo: Portable .exe'
      : isPackaged
        ? 'Modo: Instalador Windows'
        : canGit
          ? 'Modo: GitHub Repo (Código Fuente)'
          : 'Modo: Servidor Local';
  }
  if (modeSel && st.config?.mode) modeSel.value = st.config.mode;
  if (openLink) openLink.href = relUrl;
  if (gitBtn) gitBtn.hidden = !(canGit && (hasUpdate || st.gitAheadBehind?.behind > 0));
  if (applyBtn) {
    applyBtn.hidden = !(hasUpdate && st.selectedAsset?.downloadUrl) && st.status !== 'downloaded';
    applyBtn.textContent = st.status === 'downloaded'
      ? (isPackaged ? '↻ Instalar y reiniciar' : '📂 Descarga lista')
      : st.status === 'downloading'
        ? `⬇ Descargando ${st.downloadProgressPct || 0}%...`
        : (isPackaged ? `⬇ Descargar e Instalar v${latestVer}` : `⬇ Descargar ${st.selectedAsset?.name || '.exe'}`);
    applyBtn.disabled = st.status === 'downloading' || st.status === 'installing';
  }

  if (box) {
    if (st.status === 'checking') {
      box.textContent = 'Consultando GitHub Releases en MAVA-67/MAVA-LOL-COACH...';
    } else if (st.status === 'error' && st.lastError) {
      box.innerHTML = `<span style="color:#fca5a5;">✕ Error comprobando updates: ${esc(st.lastError)}</span>`;
    } else if (hasUpdate) {
      const pubDate = st.latestRelease?.publishedAt ? new Date(st.latestRelease.publishedAt).toLocaleDateString('es-ES') : '';
      box.innerHTML = `<strong style="color:#fde68a;">Nueva versión v${esc(latestVer)} disponible</strong>${pubDate ? ` (${esc(pubDate)})` : ''}`
        + (st.status === 'downloading' ? `<br>Descargando: ${st.downloadProgressPct || 0}% (${fmtBytesMb(st.downloadedBytes)} / ${fmtBytesMb(st.totalBytes)})` : '')
        + (st.status === 'downloaded' ? `<br><span style="color:#6ee7b7;">✓ Archivo listo: ${esc(st.downloadedFilePath)}</span>` : '');
    } else if (st.latestVersion) {
      box.innerHTML = `<span style="color:#6ee7b7;">✓ Tienes la última versión publicada (v${esc(st.currentVersion)} · Release más reciente: v${esc(st.latestVersion)})</span>`;
    } else {
      box.textContent = `Versión instalada v${curVer}. Pulsa "Buscar actualizaciones" para comprobar GitHub Releases.`;
    }
  }
}

async function initAutoImportAndUpdater() {
  try {
    const autoSt = await fetch('/api/live/auto-import/config').then(r => r.json());
    applyAutoImportPublicState(autoSt, { notifyInToast: false });
  } catch { /* ignore */ }

  document.getElementById('autoImportLoadoutCheck')?.addEventListener('change', e => {
    saveAutoImportPatch({ enabled: Boolean(e.target.checked) });
  });
  document.getElementById('settingsAutoImportEnabled')?.addEventListener('change', e => {
    saveAutoImportPatch({ enabled: Boolean(e.target.checked) });
  });
  document.getElementById('settingsAutoImportBuild')?.addEventListener('change', e => {
    saveAutoImportPatch({ importBuild: Boolean(e.target.checked) });
  });
  document.getElementById('settingsAutoImportRunes')?.addEventListener('change', e => {
    saveAutoImportPatch({ importRunes: Boolean(e.target.checked) });
  });
  document.getElementById('settingsAutoImportSpells')?.addEventListener('change', e => {
    saveAutoImportPatch({ importSpells: Boolean(e.target.checked) });
  });
  document.getElementById('settingsAutoImportTrigger')?.addEventListener('change', e => {
    saveAutoImportPatch({ triggerOn: e.target.value });
  });
  document.getElementById('settingsAutoImportBuildMode')?.addEventListener('change', e => {
    saveAutoImportPatch({ preferredBuildMode: e.target.value });
  });

  document.getElementById('appVersionPill')?.addEventListener('click', () => {
    if (state.appUpdater?.hasUpdate && state.appUpdater?.isDismissed) {
      triggerUpdaterAction('config', { dismissedVersion: '' });
    } else {
      switchTab('settings');
      triggerUpdaterAction('check');
    }
  });
  document.getElementById('settingsUpdateMode')?.addEventListener('change', e => {
    triggerUpdaterAction('config', { mode: e.target.value });
  });
  document.getElementById('settingsCheckUpdateBtn')?.addEventListener('click', () => triggerUpdaterAction('check'));
  document.getElementById('settingsApplyUpdateBtn')?.addEventListener('click', () => {
    if (state.appUpdater?.status === 'downloaded') triggerUpdaterAction('install');
    else triggerUpdaterAction('download');
  });
  document.getElementById('settingsGitPullBtn')?.addEventListener('click', () => triggerUpdaterAction('gitPull'));

  if (window.mavaDesktop?.onUpdateState) {
    window.mavaDesktop.onUpdateState(st => renderAppUpdaterState(st));
    try {
      const curSt = await window.mavaDesktop.getUpdateState();
      if (curSt) renderAppUpdaterState(curSt);
    } catch { /* ignore */ }
  } else {
    try {
      const curSt = await fetch('/api/app/update/status').then(r => r.json());
      renderAppUpdaterState(curSt);
      if (curSt?.config?.mode !== 'manual') {
        setTimeout(() => triggerUpdaterAction('check'), 2000);
      }
    } catch { /* ignore */ }
  }
}

init();
