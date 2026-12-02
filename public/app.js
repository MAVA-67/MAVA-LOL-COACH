// Frontend Application: MAVA#NKP High-Elo LoL Tactical & Mathematical Coach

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
  homeRiotId: localStorage.getItem('mava_home_riot_id') || 'MAVA#NKP',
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
  kpiFilters: {
    role: 'ALL',
    champion: 'ALL',
    targetElo: 'EMERALD',
    activeSubTab: 'overview',
  },
  kpiAnalysis: null,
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
    bans: [null, null, null, null, null, null],
    myPick: { championId: 0, name: '', ddKey: '', icon: '', isHovered: false, isMyTurnNow: false, myPickCompleted: false, canBanNow: false, myActionPhase: 'WAITING' },
    lastSyncedPickKey: '',
    buildMode: 'comp',
    autoPredictRoles: true,
    showProvisionalBuilds: false,
    activeTarget: { group: 'enemies', index: 2 },
    selectedLoadoutKey: null,
    evaluation: null,
    lcuClient: null,
    toast: null
  }
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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

// ==================== INITIALIZATION ====================
async function init() {
  bindGlobalEvents();
  try {
    const staticRes = await fetch('/api/static-data').then(r => r.json());
    state.staticData = staticRes;
    updateGeminiBadge(staticRes.gemini);
    renderMathBuildsTab();
    renderOptimizerTab();
    renderPlaybookTab();
    seedInitialCoachMessage();
    syncLiveModeVisibility();
  } catch (err) {
    console.error('Error loading static data:', err);
  }

  await loadSummonerData(false);
  initOverlaysTab();
  initMayhemTab();
  initKpiTab();
  pollLiveLolClient();
  setInterval(pollLiveLolClient, 2500);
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
  if (!txt) return { riotId: state.homeRiotId || 'MAVA#NKP', region: baseReg };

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
  const homeId = state.homeRiotId || 'MAVA#NKP';
  if (!list.some((x) => x.riotId.toLowerCase() === homeId.toLowerCase())) {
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
  const riotId = document.getElementById('riotIdInput').value.trim() || 'MAVA#NKP';
  const region = document.getElementById('regionSelect').value || 'euw';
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
    if (state.selectedTab === 'kpi') loadAndRenderKpiAnalysis();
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
    recordRecentProfile(data);
    renderSidebarProfile();
    renderDpmProfileTab();
    syncSearchBarState(`${data.summoner.gameName}#${data.summoner.tagLine}`, data.summoner.region);
    if (state.selectedTab === 'kpi') {
      loadAndRenderKpiAnalysis();
    }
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
  state.kpiFilters = {
    role: 'ALL',
    champion: 'ALL',
    targetElo: state.kpiFilters.targetElo || 'EMERALD',
    activeSubTab: 'overview',
  };
  state.kpiAnalysis = null;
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
              <div style="display:flex; align-items:center; gap:6px;">
                ${acc.tierImage ? `<img src="${esc(acc.tierImage)}" style="width:22px; height:22px; object-fit:contain;" alt="" />` : ''}
                <span class="mono" style="font-size:0.74rem; font-weight:800; color:${acc.tierColor || '#e2e8f0'};">${esc(acc.rankLabel || 'Unranked')}</span>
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

function lpValToTierColor(val, cutoffs = getActiveRankCutoffs()) {
  if (val >= cutoffs.chTotal) return '#fde047';
  if (val >= cutoffs.gmTotal) return '#f87171';
  if (val >= 2800) return '#c084fc';
  const cols = ['#71717a', '#b45309', '#94a3b8', '#f59e0b', '#22d3ee', '#34d399', '#60a5fa'];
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

  const pad = { l: 32, r: 16, t: 16, b: 14 };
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
    const cy = Math.min(h - pad.b - 6, Math.max(pad.t + 6, yPos));
    if (drawnMedalYs.some(yy => Math.abs(yy - cy) < 17)) return;
    tierIconDrawn.add(tierName);
    drawnMedalYs.push(cy);
    const medalImg = getTierMedalImage(tierName, () => drawLpSparklineCanvas());
    if (medalImg.complete && medalImg.naturalWidth > 0) {
      ctx.drawImage(medalImg, 4, cy - 10, 20, 20);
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

  drawCutoffLine(cutoffs.chTotal, 'challenger', `Chall ${cutoffs.chLp} LP`, 'rgba(253, 224, 71, 0.45)', '#fde047');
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
          ctx.drawImage(crossImg, pts[i].x - 7, pts[i].y - 7, 14, 14);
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
    ctx.shadowBlur = 8;
    ctx.drawImage(endMedal, last.x - 11, last.y - 11, 22, 22);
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
      const dStr = nearest.date ? new Date(nearest.date).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : '';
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
            ${ladder?.rank ? `<span class="badge badge-gold mono">Top ${Number(ladder.rank).toLocaleString('es-ES')} (${ladder.topPercent}%)</span>` : ''}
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
        <button id="dpmGoKpiBtn" class="btn">📈 Analizar KPIs →</button>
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
                ${solo.tierImage ? `<img class="dpm-rank-emblem-lg" src="${esc(solo.tierImage)}" alt="${esc(solo.tier)}" />` : ''}
                <div style="text-align:right;">
                  <div class="mono" style="font-size:1.08rem; font-weight:900; color:${solo.tierColor || '#34d399'};">${esc(solo.tier)} ${esc(solo.division)} - ${solo.lp} LP</div>
                  <div class="mono" style="font-size:0.78rem; font-weight:700; color:var(--text-muted);">${solo.wins}W - ${solo.losses}L (${Math.round(solo.winRate)}%)</div>
                </div>
              </div>

              ${ladder?.rank ? `
                <div class="dpm-ladder-pill">
                  <span style="color:var(--text-muted); font-weight:800; letter-spacing:0.04em;">PUESTO EN LA CLASIFICACIÓN</span>
                  <span class="mono"><strong style="color:var(--emerald);">${Number(ladder.rank).toLocaleString('es-ES')}${esc(String(ladder.ordinal || '').replace(/[0-9]/g, ''))}</strong> <span style="color:var(--text-dim);">(${ladder.topPercent}%)</span></span>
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
  document.getElementById('dpmGoKpiBtn')?.addEventListener('click', () => switchTab('kpi'));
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

  const riotId = document.getElementById('riotIdInput').value.trim() || 'MAVA#NKP';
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
        <span class="text-muted" style="font-size:0.75rem;">Daño total: <strong class="mono">${Number(match.damage || 0).toLocaleString('es-ES')}</strong> · Oro: <strong class="mono">${Number(match.gold || 0).toLocaleString('es-ES')}</strong> · Control Wards: <strong class="mono">${match.controlWards || 0}</strong></span>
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
              ${enemies.length === 5 ? `<button class="btn btn-gold btn-xs drawer-5v5-btn">⚔️ Enviar 5 Rivales a 5v5</button>` : ''}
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
    const summary = `${match.queueLabel || 'LoL'} · ${match.champion?.name} (${match.kills}/${match.deaths}/${match.assists}, Score ${match.carryScore}/100) · https://www.op.gg/summoners/${currentRegion}/${encodeURIComponent((document.getElementById('riotIdInput')?.value || 'MAVA#NKP').replace('#', '-'))}`;
    try {
      await navigator.clipboard.writeText(summary);
      btn.textContent = '✔ Copiado';
      setTimeout(() => { btn.textContent = '🔗 Copiar link/resumen'; }, 1500);
    } catch { /* ignore */ }
  });

  drawer.querySelector('.drawer-gemini-btn')?.addEventListener('click', () => sendMatchToCoach(match));
  drawer.querySelector('.drawer-5v5-btn')?.addEventListener('click', () => {
    const roles = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];
    state.enemyComp = enemies.map((e, i) => ({
      role: e.position || roles[i],
      name: e.champion.name,
      ddKey: e.champion.ddKey,
      id: e.champion.id,
      icon: e.champion.icon,
    }));
    switchTab('optimizer');
    renderOptimizerTab();
  });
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

// ==================== TAB 1B: KPI SKILL CONSTELLATION ====================
function initKpiTab() {
  if (state.summonerBundle) {
    loadAndRenderKpiAnalysis();
  }
}

async function loadAndRenderKpiAnalysis() {
  const root = document.getElementById('kpiConstellationRoot');
  if (!root) return;
  const riotId = document.getElementById('riotIdInput')?.value?.trim() || 'MAVA#NKP';
  const region = document.getElementById('regionSelect')?.value || 'euw';
  const f = state.kpiFilters;

  try {
    const url = `/api/kpi-analysis?riotId=${encodeURIComponent(riotId)}&region=${encodeURIComponent(region)}&champion=${encodeURIComponent(f.champion)}&role=${encodeURIComponent(f.role)}&targetElo=${encodeURIComponent(f.targetElo)}`;
    const data = await fetch(url).then((r) => r.json());
    if (data.error) throw new Error(data.error);
    state.kpiAnalysis = data;
    renderKpiConstellationTab();
  } catch (err) {
    root.innerHTML = `<div class="panel-card" style="color:var(--crimson);">Error cargando analizador KPI: ${esc(err.message)}</div>`;
  }
}

function renderKpiSvgConstellation(analysis) {
  const cats = analysis.categories || [];
  if (!cats.length) return '';
  const w = 560;
  const h = 390;
  const cx = 280;
  const cy = 195;
  const radius = 128;

  // Compute radial coordinates for each of the 8 categories
  const nodes = cats.map((c, idx) => {
    const angle = (-Math.PI / 2) + (idx / cats.length) * Math.PI * 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    const subs = (c.submetrics || []).map((sub, sIdx) => {
      const subAngle = angle + (sIdx - 1.5) * 0.32;
      const sr = 42;
      return {
        ...sub,
        sx: x + Math.cos(subAngle) * sr,
        sy: y + Math.sin(subAngle) * sr,
      };
    });
    return { ...c, angle, x, y, subs };
  });

  const paths = nodes.map((n) => {
    const ctrlX = (cx + n.x) / 2 + (n.y - cy) * 0.14;
    const ctrlY = (cy + n.y) / 2 - (n.x - cx) * 0.14;
    return `
      <path d="M ${cx} ${cy} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${n.x.toFixed(1)} ${n.y.toFixed(1)}"
        fill="none" stroke="${n.color}" stroke-opacity="0.48" stroke-width="2" />
      ${n.subs.map((s) => `
        <line x1="${n.x.toFixed(1)}" y1="${n.y.toFixed(1)}" x2="${s.sx.toFixed(1)}" y2="${s.sy.toFixed(1)}"
          stroke="${n.color}" stroke-opacity="0.32" stroke-width="1.2" />
      `).join('')}
    `;
  }).join('');

  const subCircles = nodes.flatMap((n) => n.subs.map((s) => {
    const dotCol = s.status === 'strong' ? '#34d399' : s.status === 'weak' ? '#ff385c' : n.color;
    return `
      <g class="kpi-node-group" data-cat-jump="${esc(n.id)}">
        <title>${esc(n.label)} · ${esc(s.label)}: ${esc(s.valueText)} (Obj: ${esc(s.targetText)} · Score ${s.score}/100)</title>
        <circle cx="${s.sx.toFixed(1)}" cy="${s.sy.toFixed(1)}" r="10.5" fill="#09090e" stroke="${dotCol}" stroke-width="1.6" />
        <text x="${s.sx.toFixed(1)}" y="${(s.sy + 3.2).toFixed(1)}" text-anchor="middle" fill="#f3f4f6" font-size="8" font-weight="800" font-family="JetBrains Mono, monospace">${s.score}</text>
      </g>
    `;
  })).join('');

  const catHubs = nodes.map((n) => `
    <g class="kpi-node-group" data-cat-jump="${esc(n.id)}">
      <title>${esc(n.label)}: ${n.score}/100 — Haz clic para ver sus 4 métricas</title>
      <rect x="${(n.x - 19).toFixed(1)}" y="${(n.y - 19).toFixed(1)}" width="38" height="38" rx="10"
        fill="#0b0b12" stroke="${n.color}" stroke-width="2.2" />
      <text x="${n.x.toFixed(1)}" y="${(n.y - 1).toFixed(1)}" text-anchor="middle" font-size="13">${n.icon}</text>
      <text x="${n.x.toFixed(1)}" y="${(n.y + 13).toFixed(1)}" text-anchor="middle" fill="${n.color}" font-size="10" font-weight="900" font-family="JetBrains Mono, monospace">${n.score}</text>
    </g>
  `).join('');

  return `
    <svg class="kpi-constellation-svg" viewBox="0 0 ${w} ${h}">
      <circle cx="${cx}" cy="${cy}" r="145" fill="none" stroke="rgba(255,30,66,0.08)" stroke-dasharray="4 5" />
      <circle cx="${cx}" cy="${cy}" r="88" fill="none" stroke="rgba(255,255,255,0.05)" />
      ${paths}
      ${subCircles}
      ${catHubs}
      <g>
        <rect x="${cx - 34}" y="${cy - 34}" width="68" height="68" rx="15" fill="#0d0d13" stroke="#ff1e42" stroke-width="2.4" />
        <text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="#ffffff" font-size="22" font-weight="900" font-family="JetBrains Mono, monospace">${analysis.overallScore}</text>
        <text x="${cx}" y="${cy + 21}" text-anchor="middle" fill="#9ca3af" font-size="8" font-weight="800" letter-spacing="1">OVERALL</text>
      </g>
    </svg>
  `;
}

function renderKpiConstellationTab() {
  const root = document.getElementById('kpiConstellationRoot');
  const d = state.kpiAnalysis;
  if (!root || !d) return;

  const f = state.kpiFilters;
  const rc = d.roleCounts || {};
  const roles = [
    { key: 'ALL', label: `🌐 General (${rc.ALL ?? d.games ?? 0})`, count: rc.ALL ?? d.games ?? 0 },
    { key: 'TOP', label: `TOP (${rc.TOP ?? 0})`, count: rc.TOP ?? 0 },
    { key: 'JGL', label: `JGL (${rc.JGL ?? 0})`, count: rc.JGL ?? 0 },
    { key: 'MID', label: `MID (${rc.MID ?? 0})`, count: rc.MID ?? 0 },
    { key: 'ADC', label: `ADC (${rc.ADC ?? 0})`, count: rc.ADC ?? 0 },
    { key: 'SUP', label: `SUP (${rc.SUP ?? 0})`, count: rc.SUP ?? 0 },
  ];
  const currentRiotId = `${d.summoner?.gameName || 'MAVA'}#${d.summoner?.tagLine || 'NKP'}`;
  const isHomeProfile = currentRiotId.toLowerCase() === state.homeRiotId.toLowerCase();
  const champs = d.availableChampions || state.summonerBundle?.allChampionsList || [];
  const activeAvatar = f.champion !== 'ALL'
    ? (champs.find((c) => c.name.toLowerCase() === f.champion.toLowerCase())?.icon || d.summoner?.profileIcon)
    : d.summoner?.profileIcon;

  const eloColor = f.targetElo === 'MASTER' ? '#a855f7' : f.targetElo === 'DIAMOND' ? '#38bdf8' : '#34d399';
  const improveId = d.skillToImprove?.id;
  const cats = d.categories || [];
  const subTabs = [{ id: 'overview', label: '✦ OVERVIEW' }, ...cats.map((c) => ({ id: c.id, label: `${c.icon} ${c.label}` }))];

  let bodyHtml = '';
  if (!d.hasData) {
    bodyHtml = `
      <div class="panel-card" style="padding:22px; text-align:center; border-color:rgba(255,30,66,0.35);">
        <div style="font-size:1.05rem; font-weight:900; color:#fff; margin-bottom:6px;">
          0 partidas encontradas en ${esc(f.role === 'ALL' ? 'este perfil' : f.role)} ${f.champion !== 'ALL' ? `con ${esc(f.champion)}` : ''}
        </div>
        <div class="text-muted" style="font-size:0.8rem; margin-bottom:12px;">
          Tus KPIs son 100% reales de tu perfil (${esc(currentRiotId)}): no se muestran estadísticas inventadas ni mezcladas de otras líneas.
        </div>
        <button id="kpiResetToGeneralBtn" class="btn btn-primary btn-xs">Volver a 🌐 General</button>
      </div>
    `;
  } else if (f.activeSubTab === 'overview') {
    const regularCats = cats.filter((c) => c.id !== improveId);
    const orderedCards = [...regularCats, ...(d.skillToImprove ? [d.skillToImprove] : [])];

    bodyHtml = `
      <div class="kpi-overview-grid">
        <div class="kpi-cards-2col">
          ${orderedCards.map((c) => {
            const isWorst = c.id === improveId;
            const ringTone = c.score >= 72 ? 'cyan' : c.score >= 50 ? 'amber' : 'crimson';
            return `
              <div class="kpi-cat-card ${isWorst ? 'improve-focus' : ''}" data-cat-jump="${esc(c.id)}">
                <div class="kpi-cat-head">
                  <span>${c.icon} ${esc(c.label)}</span>
                  ${isWorst ? `<span class="kpi-improve-pill">SKILL TO IMPROVE</span>` : ''}
                </div>
                <div class="kpi-cat-body">
                  <div class="kpi-vs-badges">
                    <img src="${esc(activeAvatar || '')}" alt="Player" />
                    <span>vs</span>
                    <span class="mono" style="color:${eloColor}; font-weight:900;">${esc(d.targetEloLabel)}</span>
                  </div>
                  ${renderScoreRingSvg(c.score, '', ringTone, 54)}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="kpi-constellation-panel">
          <div style="width:100%; display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span style="font-size:0.72rem; font-weight:800; color:var(--text-muted); letter-spacing:0.06em;">CONSTELACIÓN DE RENDIMIENTO (${esc(f.champion === 'ALL' ? 'PERFIL GLOBAL' : f.champion.toUpperCase())} · ${esc(f.role === 'ALL' ? 'TODAS LAS LÍNEAS' : f.role)})</span>
            <span class="badge mono" style="border-color:var(--neon-red); color:#ff6b81;">Haz clic en cualquier nodo</span>
          </div>
          ${renderKpiSvgConstellation(d)}
        </div>
      </div>
    `;
  } else {
    const activeCat = cats.find((c) => c.id === f.activeSubTab) || cats[0];
    const ringTone = activeCat.score >= 72 ? 'cyan' : activeCat.score >= 50 ? 'amber' : 'crimson';
    bodyHtml = `
      <div class="panel-card" style="display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; border-color:rgba(255,30,66,0.35);">
        <div style="display:flex; align-items:center; gap:12px;">
          ${renderScoreRingSvg(activeCat.score, '', ringTone, 64)}
          <div>
            <div style="font-size:1.1rem; font-weight:900;">${activeCat.icon} ${esc(activeCat.label)}</div>
            <div style="font-size:0.78rem; color:var(--text-muted);">Comparativa directa contra benchmark <strong>${esc(d.targetEloLabel)}</strong> en ${d.games} partidas</div>
          </div>
        </div>
        <button class="btn btn-xs" id="kpiBackOverviewBtn">← Volver al Overview</button>
      </div>

      <div class="kpi-drill-grid">
        ${(activeCat.submetrics || []).map((s) => {
          const barColor = s.status === 'strong' ? 'var(--emerald)' : s.status === 'weak' ? 'var(--neon-red)' : 'var(--gold)';
          return `
            <div class="kpi-submetric-card">
              <div style="display:flex; justify-content:space-between; align-items:baseline;">
                <strong style="font-size:0.8rem;">${esc(s.label)}</strong>
                <span class="mono" style="font-weight:900; color:${barColor};">${s.score}/100</span>
              </div>
              <div class="kpi-submetric-bar">
                <div class="kpi-submetric-fill" style="width:${s.score}%; background:${barColor};"></div>
              </div>
              <div class="mono" style="display:flex; justify-content:space-between; font-size:0.73rem;">
                <span>Actual: <strong style="color:#fff;">${esc(s.valueText)}</strong></span>
                <span class="text-muted">Meta ${esc(d.targetEloLabel)}: ${esc(s.targetText)}</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  root.innerHTML = `
    <div class="kpi-topbar">
      <div class="kpi-role-bar" id="kpiRoleBar">
        ${roles.map((r) => `<button class="kpi-role-btn ${f.role === r.key ? 'active' : ''} ${r.count === 0 && r.key !== 'ALL' ? 'empty' : ''}" data-kpi-role="${r.key}">${esc(r.label)}</button>`).join('')}
      </div>

      <div class="kpi-filter-controls">
        ${!isHomeProfile ? `<button id="kpiBackHomeBtn" class="btn btn-primary btn-xs">⬅ Volver a ${esc(state.homeRiotId)}</button>` : ''}
        <div class="mono" style="font-size:0.76rem; padding:4px 10px; background:#07070a; border:1px solid var(--border); border-radius:7px;">
          <strong>${d.games}</strong> Partidas (${d.sampleSource === 'recent_role_matches' ? 'Historial rol' : 'Season Ranked'}) · <strong style="color:${d.winRate >= 50 ? 'var(--emerald)' : 'var(--crimson)'};">${d.winRate}%</strong> WR · <strong>${d.kda}</strong> KDA
        </div>
        <select id="kpiChampSelect" class="input-dark" style="min-width:155px;">
          <option value="ALL">Todos los Campeones</option>
          ${champs.map((c) => `<option value="${esc(c.name)}" ${f.champion.toLowerCase() === c.name.toLowerCase() ? 'selected' : ''}>${esc(c.name)} (${c.games}G)</option>`).join('')}
        </select>
        <select id="kpiEloSelect" class="input-dark">
          <option value="EMERALD" ${f.targetElo === 'EMERALD' ? 'selected' : ''}>VS ESMERALDA</option>
          <option value="DIAMOND" ${f.targetElo === 'DIAMOND' ? 'selected' : ''}>VS DIAMANTE</option>
          <option value="MASTER" ${f.targetElo === 'MASTER' ? 'selected' : ''}>VS MASTER+</option>
        </select>
      </div>
    </div>

    <div class="kpi-subtabs" id="kpiSubTabsBar">
      ${subTabs.map((t) => `<button class="kpi-subtab ${f.activeSubTab === t.id ? 'active' : ''}" data-kpi-sub="${esc(t.id)}">${esc(t.label)}</button>`).join('')}
    </div>

    ${bodyHtml}

    <div class="kpi-insights-grid">
      <div class="kpi-insight-card green">
        <div style="font-size:0.78rem; font-weight:900; color:var(--emerald);">✔ PUNTOS FUERTES</div>
        <div class="kpi-insight-list">
          ${(d.strengths || []).map((st) => `
            <div class="kpi-insight-item">
              <div style="display:flex; justify-content:space-between; gap:6px;">
                <strong style="color:#d1fae5;">${esc(st.title)}</strong>
                <span class="mono" style="color:var(--emerald); font-weight:800;">${st.score}</span>
              </div>
              <div class="text-muted" style="font-size:0.71rem; margin-top:2px;">${esc(st.detail)}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="kpi-insight-card red">
        <div style="font-size:0.78rem; font-weight:900; color:#ff4d6d;">✖ PUNTOS FLOJOS</div>
        <div class="kpi-insight-list">
          ${(d.weaknesses || []).map((wk) => `
            <div class="kpi-insight-item">
              <div style="display:flex; justify-content:space-between; gap:6px;">
                <strong style="color:#fecdd3;">${esc(wk.title)}</strong>
                <span class="mono" style="color:var(--neon-red); font-weight:800;">${wk.score}</span>
              </div>
              <div class="text-muted" style="font-size:0.71rem; margin-top:2px;">${esc(wk.detail)}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="kpi-insight-card gold">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:0.78rem; font-weight:900; color:var(--gold);">🎯 QUÉ MEJORAR</span>
          <button id="kpiAskGeminiBtn" class="btn btn-primary btn-xs">🧠 Plan Coach IA</button>
        </div>
        <div class="kpi-insight-list">
          ${(d.improvementPlan || []).map((tip, i) => `
            <div class="kpi-insight-item">
              <strong style="color:var(--gold);">#${i + 1}</strong> ${esc(tip)}
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  // Bind KPI tab controls
  document.getElementById('kpiBackHomeBtn')?.addEventListener('click', () => openSummonerProfile(state.homeRiotId, state.homeRegion));
  document.getElementById('kpiResetToGeneralBtn')?.addEventListener('click', () => {
    state.kpiFilters.role = 'ALL';
    state.kpiFilters.champion = 'ALL';
    loadAndRenderKpiAnalysis();
  });
  root.querySelectorAll('[data-kpi-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.kpiFilters.role = btn.dataset.kpiRole;
      loadAndRenderKpiAnalysis();
    });
  });
  document.getElementById('kpiChampSelect')?.addEventListener('change', (e) => {
    state.kpiFilters.champion = e.target.value;
    loadAndRenderKpiAnalysis();
  });
  document.getElementById('kpiEloSelect')?.addEventListener('change', (e) => {
    state.kpiFilters.targetElo = e.target.value;
    loadAndRenderKpiAnalysis();
  });
  root.querySelectorAll('[data-kpi-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.kpiFilters.activeSubTab = btn.dataset.kpiSub;
      renderKpiConstellationTab();
    });
  });
  root.querySelectorAll('[data-cat-jump]').forEach((el) => {
    el.addEventListener('click', () => {
      state.kpiFilters.activeSubTab = el.dataset.catJump;
      renderKpiConstellationTab();
    });
  });
  document.getElementById('kpiBackOverviewBtn')?.addEventListener('click', () => {
    state.kpiFilters.activeSubTab = 'overview';
    renderKpiConstellationTab();
  });
  document.getElementById('kpiAskGeminiBtn')?.addEventListener('click', () => {
    switchTab('coach');
    document.getElementById('coachProtocolSelect').value = 'kpi';
    toggleMatchupFields();
    sendCoachQuery({
      protocol: 'kpi',
      champion: f.champion !== 'ALL' ? f.champion.toLowerCase() : 'yasuo',
      message: `Analiza mi constelación KPI (Overall ${d.overallScore}/100 vs ${d.targetEloLabel}, filtro Campeón: ${f.champion}, Línea: ${f.role}). Mis puntos flojos son: ${(d.weaknesses || []).map((w) => `${w.title} (${w.detail})`).join('; ')}. Dame 3 objetivos concretos para mi próxima sesión.`,
    });
  });
}

// ==================== TAB 2: MATHEMATICAL BUILDS HD ====================
function renderMathBuildsTab() {
  if (!state.staticData) return;
  const { championsMath, items } = state.staticData;
  const champ = championsMath[state.selectedMathChamp];

  // Champion selector pills
  document.getElementById('mathChampBar').innerHTML = Object.values(championsMath).map(c => `
    <button class="champ-pill ${c.key === state.selectedMathChamp ? 'active' : ''}" data-c="${c.key}">
      <img src="${esc(c.portrait)}" alt="${esc(c.name)}" />
      <div style="text-align: left;">
        <div style="font-weight: 800; font-size: 0.92rem;">${esc(c.name)}</div>
        <div style="font-size: 0.7rem; color: var(--text-muted);">LoLMath ${esc(c.patch)} · Verificado</div>
      </div>
    </button>
  `).join('');

  document.querySelectorAll('#mathChampBar .champ-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.selectedMathChamp = btn.dataset.c;
      state.selectedRouteIdx = 0;
      state.fbGold = championsMath[state.selectedMathChamp].firstBack.defaultGold;
      renderMathBuildsTab();
    });
  });

  // Hero Banner
  document.getElementById('buildHeroBanner').style.backgroundImage = `url('${champ.splash}')`;
  document.getElementById('buildHeroBanner').innerHTML = `
    <div class="hero-build-overlay">
      <div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1rem; align-items: center;">
        <div style="max-width: 680px;">
          <span class="badge badge-cyan">OPTIMIZACIÓN MATEMÁTICA · PARCHE ${esc(champ.patch)}</span>
          <h2 style="font-size: 1.5rem; font-weight: 800; margin-top: 0.35rem;">${esc(champ.name)} · ${esc(champ.title)}</h2>
          <p style="font-size: 0.82rem; color: var(--text-muted); margin-top: 0.25rem;">
            Orden de habilidades: <strong class="mono" style="color: #fff;">${esc(champ.runes.skillOrder)}</strong>
          </p>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 0.55rem; flex: 1; min-width: 300px;">
          ${champ.laws.map(l => `
            <div style="background: rgba(6, 9, 18, 0.84); border: 1px solid var(--border-bright); border-radius: 10px; padding: 0.65rem 0.75rem;">
              <div style="font-size: 0.68rem; color: var(--text-muted);">${esc(l.label)}</div>
              <div class="mono" style="font-size: 0.95rem; font-weight: 800; color: ${champ.accent}; margin: 0.1rem 0;">${esc(l.value)}</div>
              <div style="font-size: 0.69rem; color: var(--text-muted); line-height: 1.35;">${esc(l.detail)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  // Route selector & HD Build Slots
  const routes = champ.routes;
  const activeRoute = routes[state.selectedRouteIdx] || routes[0];
  document.getElementById('routeSelectorBtns').innerHTML = routes.map((r, i) => `
    <button class="route-btn ${i === state.selectedRouteIdx ? 'active' : ''}" data-ri="${i}">
      Ruta ${i + 1}: ${esc(r.id.toUpperCase())}
    </button>
  `).join('');

  document.querySelectorAll('#routeSelectorBtns .route-btn').forEach(b => {
    b.addEventListener('click', () => {
      state.selectedRouteIdx = Number(b.dataset.ri);
      renderMathBuildsTab();
    });
  });

  document.getElementById('routeSummaryStrip').innerHTML = `
    <div style="background: var(--bg-base); border: 1px solid var(--border-bright); border-radius: 10px; padding: 0.8rem 1rem; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.8rem;">
      <div>
        <div style="font-size: 0.74rem; font-weight: 800; color: var(--gold);">${esc(activeRoute.badge)}</div>
        <div style="font-size: 0.95rem; font-weight: 700; margin-top: 0.1rem;">${esc(activeRoute.name)}</div>
        <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 0.15rem;"><strong>Cuándo jugarla:</strong> ${esc(activeRoute.when)}</div>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
        <span class="badge badge-cyan mono">Fluidez: ${esc(activeRoute.metrics.asCold)}</span>
        <span class="badge badge-gold mono">Daño: ${esc(activeRoute.metrics.dmg)}</span>
        <span class="badge badge-emerald mono">Aguante c/ 40% GW: ${esc(activeRoute.metrics.ehp40)}</span>
        <span class="badge badge-crimson mono">Score: ${esc(activeRoute.metrics.score)} · ${esc(activeRoute.totalGold)}</span>
      </div>
    </div>
  `;

  document.getElementById('buildSlotsContainer').innerHTML = activeRoute.items.map((itemKey, idx) => {
    const it = items[itemKey] || { name: itemKey, gold: 3000, icon: '', stats: '' };
    return `
      <div class="build-slot-card">
        <span class="build-slot-num mono">SLOT ${idx + 1}</span>
        <span class="build-slot-gold mono">${it.gold}G</span>
        <img class="item-photo-lg" src="${esc(it.icon)}" alt="${esc(it.name)}" />
        <div style="font-size: 0.82rem; font-weight: 700; line-height: 1.25;">${esc(it.name)}</div>
        <div style="font-size: 0.69rem; color: var(--cyan); font-weight: 600;">${esc(activeRoute.notes[idx] || '')}</div>
        <div style="font-size: 0.67rem; color: var(--text-muted); line-height: 1.3;">${esc(it.stats)}</div>
      </div>
    `;
  }).join('');

  // First back slider
  const fb = champ.firstBack;
  const rangeEl = document.getElementById('fbGoldRange');
  const isSbRoute = (champ.key === 'yasuo' || champ.key === 'yone') && state.selectedRouteIdx === 3 && fb.shieldbowCarts?.length;
  rangeEl.min = fb.minGold;
  rangeEl.max = isSbRoute ? 1450 : fb.maxGold;
  if (isSbRoute && state.fbGold < 1300) state.fbGold = 1425;
  rangeEl.value = state.fbGold;
  renderFirstBackCarts();

  // Runes & Live OP.GG Meta
  renderRunesAndMeta(champ);

  // EHP Bars
  renderEhpBars(champ);

  // Charts
  drawAsThresholdChart(champ);
  drawScalingCurveChart(champ);

  // Super Builds & Evidence
  document.getElementById('superBuildsGrid').innerHTML = champ.superBuilds.map(sb => `
    <div style="background: var(--bg-base); border: 1px solid var(--border-bright); border-radius: 10px; padding: 0.9rem;">
      <div style="display: flex; justify-content: space-between; gap: 0.5rem; align-items: baseline; margin-bottom: 0.45rem;">
        <strong style="font-size: 0.85rem; color: var(--gold);">${esc(sb.title)}</strong>
      </div>
      <div class="mono" style="font-size: 0.74rem; color: var(--emerald); margin-bottom: 0.55rem;">${esc(sb.metrics)}</div>
      <div style="display: flex; gap: 0.4rem; margin-bottom: 0.55rem; flex-wrap: wrap;">
        ${sb.items.map(k => {
          const it = items[k];
          return it ? `<img src="${esc(it.icon)}" title="${esc(it.name)} (${it.gold}G)" style="width: 40px; height: 40px; border-radius: 7px; border: 1px solid var(--border-bright);" />` : '';
        }).join('')}
      </div>
      <div style="font-size: 0.76rem; color: var(--text-muted);">${esc(sb.desc)}</div>
    </div>
  `).join('');

  document.getElementById('evidenceGallery').innerHTML = `
    <details style="background: var(--bg-base); border: 1px solid var(--border); border-radius: 8px; padding: 0.7rem 0.9rem;">
      <summary style="cursor: pointer; font-size: 0.8rem; font-weight: 700; color: var(--cyan);">
        📸 Ver Capturas Verificadas Directas de LoLMath Compare (${esc(champ.name)} · Parche ${esc(champ.patch)})
      </summary>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 0.8rem; margin-top: 0.8rem;">
        ${champ.evidence.map(ev => `
          <figure style="margin: 0;">
            <img src="${esc(ev.src)}" alt="${esc(ev.caption)}" style="width: 100%; border-radius: 8px; border: 1px solid var(--border-bright);" />
            <figcaption style="font-size: 0.72rem; color: var(--text-muted); margin-top: 0.3rem;">${esc(ev.caption)}</figcaption>
          </figure>
        `).join('')}
      </div>
    </details>
  `;
}

function renderFirstBackCarts() {
  if (!state.staticData) return;
  const { championsMath, items } = state.staticData;
  const champ = championsMath[state.selectedMathChamp];
  const gold = Number(state.fbGold);
  document.getElementById('fbGoldDisplay').textContent = `${gold.toLocaleString('es-ES')}G`;

  const starter = items[champ.firstBack.starter];
  const isShieldbowRoute = (champ.key === 'yasuo' || champ.key === 'yone') && state.selectedRouteIdx === 3 && champ.firstBack.shieldbowCarts?.length;
  const cartsToShow = isShieldbowRoute ? champ.firstBack.shieldbowCarts : champ.firstBack.carts;
  document.getElementById('fbCartsList').innerHTML = cartsToShow.map(c => {
    const affordable = c.gold <= gold;
    return `
      <div style="background: var(--bg-base); border: 1px solid ${affordable ? 'var(--border-bright)' : 'var(--border)'}; opacity: ${affordable ? '1' : '0.52'}; border-radius: 8px; padding: 0.65rem 0.8rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;">
          <div style="display: flex; align-items: center; gap: 0.45rem;">
            <img src="${esc(starter.icon)}" title="Inicial: ${esc(starter.name)}" style="width: 26px; height: 26px; border-radius: 5px; opacity: 0.75;" />
            <span style="color: var(--text-dim);">+</span>
            ${c.items.map(k => `<img src="${esc(items[k]?.icon)}" title="${esc(items[k]?.name)}" style="width: 32px; height: 32px; border-radius: 6px; border: 1px solid var(--border-bright);" />`).join('')}
            <div style="margin-left: 0.3rem;">
              <div style="font-size: 0.8rem; font-weight: 700;">${esc(c.name)} <span class="mono" style="color: var(--gold);">(${c.gold}G)</span></div>
              <div style="font-size: 0.7rem; color: var(--text-muted);">${esc(c.desc)}</div>
            </div>
          </div>
          <div style="text-align: right; flex-shrink: 0;">
            <span class="badge ${c.scoreLane >= 380 ? 'badge-emerald' : c.scoreLane < 250 ? 'badge-crimson' : 'badge-cyan'} mono">${c.scoreLane}% Score</span>
            <div class="mono" style="font-size: 0.68rem; color: var(--text-muted); margin-top: 0.2rem;">All-In Nv.6: ${c.allIn6}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

async function renderRunesAndMeta(champ) {
  const box = document.getElementById('runesAndMetaBox');
  const r = champ.runes;
  box.innerHTML = `
    <div style="background: var(--bg-base); border: 1px solid var(--border); border-radius: 8px; padding: 0.8rem; margin-bottom: 0.75rem;">
      <div style="display: flex; align-items: center; gap: 0.65rem; margin-bottom: 0.55rem;">
        <img src="${esc(r.keystone.icon)}" style="width: 42px; height: 42px;" alt="${esc(r.keystone.name)}" />
        <div>
          <div style="font-weight: 800; font-size: 0.88rem;">Runa Clave: ${esc(r.keystone.name)}</div>
          <div style="font-size: 0.73rem; color: var(--cyan);">Secundaria: ${esc(r.secondaryTree.name)} · ${esc(r.shards)}</div>
        </div>
      </div>
      <ul style="padding-left: 1.1rem; font-size: 0.76rem; color: var(--text-muted); display: flex; flex-direction: column; gap: 0.25rem;">
        ${r.primary.map(p => `<li>${esc(p)}</li>`).join('')}
        ${r.secondary.map(s => `<li><strong style="color: var(--emerald);">Valor:</strong> ${esc(s)}</li>`).join('')}
      </ul>
    </div>
    <div id="liveCounterStrip" style="font-size: 0.76rem; color: var(--text-muted);">Cargando matchups en vivo desde OP.GG...</div>
  `;

  try {
    const key = champ.key.toUpperCase();
    if (!state.champMetaCache[key]) {
      state.champMetaCache[key] = await fetch(`/api/champion-meta?champion=${key}&position=mid`).then(res => res.json());
    }
    const meta = state.champMetaCache[key];
    const strip = document.getElementById('liveCounterStrip');
    if (!strip) return;
    strip.innerHTML = `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem;">
        <div style="background: var(--bg-base); border: 1px solid var(--border); border-radius: 8px; padding: 0.65rem;">
          <div style="font-weight: 700; color: var(--crimson); margin-bottom: 0.4rem;">Matchups Más Duros (OP.GG Mid)</div>
          <div style="display: flex; flex-wrap: wrap; gap: 0.4rem;">
            ${(meta.hardMatchups || []).slice(0, 4).map(m => `
              <div style="display: flex; align-items: center; gap: 0.3rem; background: var(--bg-surface); padding: 0.2rem 0.45rem; border-radius: 6px;">
                <img src="${esc(m.icon)}" onerror="this.onerror=null;this.src='${esc(m.fallbackIcon)}';" style="width: 22px; height: 22px; border-radius: 4px;" />
                <span class="mono" style="font-size: 0.7rem;">${esc(m.name)} ${m.myWinRate ? `(${m.myWinRate}%)` : ''}</span>
              </div>
            `).join('')}
          </div>
        </div>
        <div style="background: var(--bg-base); border: 1px solid var(--border); border-radius: 8px; padding: 0.65rem;">
          <div style="font-weight: 700; color: var(--emerald); margin-bottom: 0.4rem;">Matchups Favorables (Snowball)</div>
          <div style="display: flex; flex-wrap: wrap; gap: 0.4rem;">
            ${(meta.favorableMatchups || []).slice(0, 4).map(m => `
              <div style="display: flex; align-items: center; gap: 0.3rem; background: var(--bg-surface); padding: 0.2rem 0.45rem; border-radius: 6px;">
                <img src="${esc(m.icon)}" onerror="this.onerror=null;this.src='${esc(m.fallbackIcon)}';" style="width: 22px; height: 22px; border-radius: 4px;" />
                <span class="mono" style="font-size: 0.7rem;">${esc(m.name)} ${m.myWinRate ? `(${m.myWinRate}%)` : ''}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  } catch { /* ignore */ }
}

function renderEhpBars(champ) {
  const rows = champ.ehpComparison;
  const maxVal = Math.max(...rows.map(r => r.gw12), 10000);
  document.getElementById('ehpBarsContainer').innerHTML = rows.map(r => {
    const total = state.gwMode === 'passive' ? r.passive : state.gwMode === 'gw40' ? r.gw40 : r.gw12;
    const healPart = Math.max(0, total - r.passive);
    const passivePct = (r.passive / maxVal) * 100;
    const healPct = (healPart / maxVal) * 100;
    return `
      <div>
        <div style="display: flex; justify-content: space-between; font-size: 0.8rem; margin-bottom: 0.28rem;">
          <span><strong>${esc(r.name)}</strong> <span style="color: var(--text-muted); font-size: 0.73rem;">· ${esc(r.dr)} · Daño ${esc(r.dmg)}</span></span>
          <span class="mono"><strong>${total.toLocaleString('es-ES')} EHP</strong> <span style="color: var(--emerald); font-size: 0.72rem;">(${r.passive.toLocaleString('es-ES')} real)</span></span>
        </div>
        <div class="ehp-bar-track">
          <div class="ehp-seg-passive" style="width: ${passivePct.toFixed(1)}%;"></div>
          <div class="ehp-seg-heal" style="width: ${healPct.toFixed(1)}%;"></div>
        </div>
      </div>
    `;
  }).join('');
}

function drawAsThresholdChart(champ) {
  const canvas = document.getElementById('asThresholdCanvas');
  if (!canvas) return;
  const cfg = champ.asCurve;
  document.getElementById('asChartHeading').textContent = cfg.isDamageCurve
    ? 'Progresión de Multiplicador de Daño con vs sin Bastón del Vacío'
    : `Fluidez Mecánica: Umbral ≥ ${cfg.threshold.toFixed(2)} AS (Q Cap 1.33s)`;

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(320, canvas.getBoundingClientRect().width || 520);
  const h = 225;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { l: 42, r: 20, t: 22, b: 36 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  const allVals = cfg.series.flatMap(s => s[state.asMode]);
  const minY = cfg.isDamageCurve ? 1.2 : 0.9;
  const maxY = Math.max(...allVals, cfg.threshold + 0.2) + 0.12;

  // Threshold line
  const yTh = pad.t + ph - ((cfg.threshold - minY) / (maxY - minY)) * ph;
  ctx.strokeStyle = '#fbbf24';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(pad.l, yTh);
  ctx.lineTo(w - pad.r, yTh);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#fbbf24';
  ctx.font = '10px JetBrains Mono, monospace';
  ctx.fillText(cfg.thresholdLabel || `Cap Q = ${cfg.threshold.toFixed(2)} AS`, pad.l + 6, yTh - 5);

  cfg.series.forEach(s => {
    const vals = s[state.asMode];
    ctx.beginPath();
    vals.forEach((v, i) => {
      const x = pad.l + (i / (cfg.levels.length - 1)) * pw;
      const y = pad.t + ph - ((v - minY) / (maxY - minY)) * ph;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.3;
    ctx.stroke();

    vals.forEach((v, i) => {
      const x = pad.l + (i / (cfg.levels.length - 1)) * pw;
      const y = pad.t + ph - ((v - minY) / (maxY - minY)) * ph;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  cfg.levels.forEach((lbl, i) => {
    const x = pad.l + (i / (cfg.levels.length - 1)) * pw;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText(lbl, x - 18, h - 10);
  });
}

function drawScalingCurveChart(champ) {
  const canvas = document.getElementById('scalingCurveCanvas');
  if (!canvas) return;
  const cfg = champ.scalingCurve;
  const metric = state.scalingMetric;

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(320, canvas.getBoundingClientRect().width || 520);
  const h = 225;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { l: 48, r: 20, t: 20, b: 36 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  const allVals = cfg.series.flatMap(s => s[metric]);
  const minY = Math.min(...allVals) * 0.85;
  const maxY = Math.max(...allVals) * 1.08;

  for (let g = 0; g <= 4; g++) {
    const val = minY + (g / 4) * (maxY - minY);
    const y = pad.t + ph - (g / 4) * ph;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.fillText(metric === 'dmg' ? `${val.toFixed(1)}×` : Math.round(val).toString(), 4, y + 3);
  }

  cfg.series.forEach(s => {
    const vals = s[metric];
    ctx.beginPath();
    vals.forEach((v, i) => {
      const x = pad.l + (i / (cfg.stages.length - 1)) * pw;
      const y = pad.t + ph - ((v - minY) / (maxY - minY)) * ph;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    vals.forEach((v, i) => {
      const x = pad.l + (i / (cfg.stages.length - 1)) * pw;
      const y = pad.t + ph - ((v - minY) / (maxY - minY)) * ph;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  cfg.stages.forEach((lbl, i) => {
    const x = pad.l + (i / (cfg.stages.length - 1)) * pw;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText(lbl.split(' ')[0] + ' ' + (lbl.split(' ')[1] || ''), x - 24, h - 10);
  });
}

// ==================== TAB 3: 5V5 ENEMY OPTIMIZER ====================
function renderOptimizerTab() {
  if (!state.staticData) return;
  const { allChampions } = state.staticData;

  document.getElementById('enemySlotsRow').innerHTML = state.enemyComp.map((slot, i) => {
    const icon = slot.icon || `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${slot.ddKey}.png`;
    return `
      <div class="enemy-slot ${i === state.activeEnemySlot ? 'active-slot' : ''}" data-slot="${i}">
        <img src="${esc(icon)}" style="width: 42px; height: 42px; border-radius: 8px;" alt="${esc(slot.name)}" />
        <div>
          <div class="mono" style="font-size: 0.66rem; color: var(--cyan); font-weight: 700;">RIVAL ${esc(slot.role)}</div>
          <div style="font-size: 0.84rem; font-weight: 700;">${esc(slot.name)}</div>
        </div>
      </div>
    `;
  }).join('');

  document.querySelectorAll('#enemySlotsRow .enemy-slot').forEach(el => {
    el.addEventListener('click', () => {
      state.activeEnemySlot = Number(el.dataset.slot);
      renderOptimizerTab();
    });
  });

  const q = (document.getElementById('champSearchInput')?.value || '').toLowerCase().trim();
  const filtered = allChampions.filter(c => !q || c.name.toLowerCase().includes(q) || c.ddKey.toLowerCase().includes(q));

  document.getElementById('champPickerGrid').innerHTML = filtered.slice(0, 72).map(c => `
    <div class="champ-pick-item" data-dd="${esc(c.ddKey)}" data-name="${esc(c.name)}" data-id="${c.id}" data-icon="${esc(c.icon)}">
      <img src="${esc(c.icon)}" loading="lazy" alt="${esc(c.name)}" />
      <span>${esc(c.name)}</span>
    </div>
  `).join('');

  document.querySelectorAll('#champPickerGrid .champ-pick-item').forEach(item => {
    item.addEventListener('click', () => {
      state.enemyComp[state.activeEnemySlot] = {
        ...state.enemyComp[state.activeEnemySlot],
        name: item.dataset.name,
        ddKey: item.dataset.dd,
        id: Number(item.dataset.id),
        icon: item.dataset.icon
      };
      state.activeEnemySlot = (state.activeEnemySlot + 1) % 5;
      renderOptimizerTab();
    });
  });

  render5v5MathematicalMatrix();
}

function render5v5MathematicalMatrix() {
  const { archetypes, items, championsMath } = state.staticData;
  const myChampKey = document.getElementById('optMyChamp').value || 'yasuo';
  const myChamp = championsMath[myChampKey];

  let adCount = 0, apCount = 0, ccScore = 0, healScore = 0, tankScore = 0;
  state.enemyComp.forEach(e => {
    const a = archetypes[e.ddKey] || archetypes[e.name.replace(/\s+/g, '')];
    if (a) {
      if (a.dmg === 'AD') adCount += 1;
      else if (a.dmg === 'AP') apCount += 1;
      else { adCount += 0.5; apCount += 0.5; }
      ccScore += a.cc;
      healScore += a.heal;
      tankScore += a.tank;
    } else {
      // Infer from DataDragon tags
      const dd = state.staticData.allChampions.find(c => c.ddKey === e.ddKey);
      const tags = dd?.tags || [];
      if (tags.includes('Mage')) apCount += 1; else adCount += 1;
      if (tags.includes('Tank')) { tankScore += 2.5; ccScore += 2; }
      if (tags.includes('Support')) { healScore += 1.5; ccScore += 1.5; }
    }
  });

  const adPct = Math.round((adCount / 5) * 100);
  const apPct = 100 - adPct;
  const highCC = ccScore >= 8;
  const highHeal = healScore >= 5;
  const highTank = tankScore >= 5;

  // Build comparative rows dynamically based on mathematical rules
  let rows = [];
  if (myChampKey === 'yasuo' || myChampKey === 'yone') {
    const penItem = highHeal ? 'mortal' : 'ldr';
    const situational6th = apPct >= 60 ? 'wits' : highCC ? 'jaksho' : 'dd';
    rows = [
      {
        label: highCC || highTank ? '★ RECOMENDADA VS ESTE DRAFT (Anti-CC / Defensa Real)' : 'Alternativa Bruiser Anti-CC',
        order: ['bork', 'gunmetal', 'ie', penItem, 'dd', 'jaksho'],
        spike: 'Nv.11 (1.55–1.59 AS) + Nv.15 (100% Crit + Pen)',
        eff: `${highCC ? '#1 Óptima' : 'Alta'} · 55.1% Reducción Real (${myChampKey === 'yasuo' ? '10,518' : '9,506'} EHP c/ 40% GW)`,
        pivot: highHeal
          ? 'Compra Llamada del Verdugo (800G) tras BORK y ciérrala en Recordatorio Letal (35% Pen + 40% Cortacuras).'
          : 'Mantiene ≥1.40 AS en frío y aguanta cadenas de CC sin depender de robo de vida.'
      },
      {
        label: !highCC && !highTank ? '★ RECOMENDADA ESTÁNDAR EQUILIBRADA' : 'Ruta Maestra Equilibrada (Escudo Lifeline)',
        order: ['bork', 'gunmetal', 'shieldbow', 'ie', 'dd', penItem],
        spike: 'Nv.9 BORK + Nv.13 Escudo Salvavidas + Nv.15 IE',
        eff: `${myChampKey === 'yasuo' ? '6.71× Daño · 9,192 EHP' : '5.55× Daño · 8,442 EHP'} (888%/815% Score)`,
        pivot: apPct >= 60
          ? 'Contra este ' + apPct + '% de daño mágico, puedes cambiar DD por Final del Ingenio (+45 MR + 20% Tenacidad) o Rookern Kaénico.'
          : 'Mejor ruta general de duelo y escaramuza 2v2/3v3.'
      },
      {
        label: 'Snowball Explosivo / Pivot Situacional',
        order: ['shieldbow', 'gunmetal', 'ie', 'bork', situational6th, penItem],
        spike: 'Nv.13 Récord de Daño 100% Crit (3.41×–3.44×)',
        eff: 'Máximo Burst a 3 objetos (añade +1 Daga de 250G temprano)',
        pivot: 'Úsala SOLO si sales 2/0 antes de min 10 y necesitas borrar carries en 1 rotación.'
      }
    ];
  } else {
    // Akali
    rows = [
      {
        label: highTank || highCC ? '★ RECOMENDADA HÍBRIDA (#1 SCORE GLOBAL 397%)' : 'Ruta Híbrida Conquistador (Liandry + Void)',
        order: ['gunblade', 'spellslingers', 'liandry', 'voidstaff', 'zhonya', 'rabadon'],
        spike: 'Nv.9 Gunblade + Nv.15 Bastón del Vacío (+680 Dmg)',
        eff: '3.65× Daño (6,592 R) · 6,872 EHP c/ 40% GW',
        pivot: 'Conquistador + Liandry + Void Staff derrite frontlines mientras conservas one-shot sobre el ADC.'
      },
      {
        label: !highTank && !highCC ? '★ RECOMENDADA ASESINA LETAL (ELECTROCUTAR)' : 'Ruta Asesina Pura Burst (Shadowflame + Void)',
        order: ['gunblade', 'spellslingers', 'shadowflame', 'voidstaff', 'zhonya', 'rabadon'],
        spike: 'Nv.13 E-Q (2,058 Dmg) + Nv.15 Penetración Total',
        eff: '3.88× Daño (6,976 R) · Ignora 44.8% MR + 35 plana',
        pivot: highCC ? '¡OJO! Contra tanto CC enemigo, adelanta Zhonya al 4.º hueco y pasa Void Staff al 5.º.' : 'Ejecución instantánea en menos de 1.5s sobre objetivos sin MR.'
      },
      {
        label: 'Pivot Anti-CC Puntual / Doble AP (Velo + Estasis)',
        order: ['gunblade', 'spellslingers', 'shadowflame', 'zhonya', 'voidstaff', 'banshee'],
        spike: 'Doble seguro defensivo (Escudo Hechizos + 2.5s Estasis)',
        eff: '100% garantía de completar ventana R1 → R2',
        pivot: 'Ideal cuando tienen iniciación instantánea (Annie/Malzahar/Vi/Leona) que impide jugar sin escudo.'
      }
    ];
  }

  document.getElementById('compAnalysisOutput').innerHTML = `
    <div class="panel-card">
      <div class="section-head">
        <div>
          <div class="section-title">Diagnóstico Matemático de los 5 Rivales & Tabla Comparativa de Compra (${esc(myChamp.name)})</div>
          <div class="section-sub">Cálculo automático de distribución de daño, índice de CC duro, curaciones/escudos y acumulación de resistencias</div>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 0.45rem;">
          <span class="badge badge-gold mono">Perfil Daño: ${adPct}% AD / ${apPct}% AP</span>
          <span class="badge ${highCC ? 'badge-crimson' : 'badge-cyan'} mono">CC Duro: ${ccScore}/15 (${highCC ? 'ALTO' : 'MEDIO'})</span>
          <span class="badge ${highHeal ? 'badge-emerald' : 'badge-cyan'} mono">Curación/Escudos: ${healScore}/15 ${highHeal ? '· CORTACURAS OBLIGATORIO' : ''}</span>
          <span class="badge badge-cyan mono">Frontline/Armadura: ${tankScore}/15</span>
        </div>
      </div>

      <div class="tactical-table-wrap">
        <table class="tactical-table">
          <thead>
            <tr>
              <th>Ruta / Prioridad</th>
              <th>Orden Exacto de Compra (1.º → Botas T3 → 2.º → 3.º → 4.º → 5.º)</th>
              <th>Power Spike Clave</th>
              <th>Eficiencia & Mitigación Real</th>
              <th>Regla de Pivote Táctico</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td style="font-weight: 700; max-width: 210px;">${esc(r.label)}</td>
                <td>
                  <div style="display: flex; align-items: center; gap: 0.3rem; flex-wrap: wrap;">
                    ${r.order.map((k, idx) => {
                      const it = items[k];
                      return `
                        <div style="display: flex; align-items: center; gap: 0.2rem;">
                          <img src="${esc(it?.icon)}" title="${idx + 1}.º: ${esc(it?.name)} (${it?.gold}G)" style="width: 36px; height: 36px; border-radius: 6px; border: 1px solid var(--border-bright);" />
                          ${idx < r.order.length - 1 ? '<span style="color:var(--text-dim);font-size:0.7rem;">→</span>' : ''}
                        </div>
                      `;
                    }).join('')}
                  </div>
                </td>
                <td class="mono" style="font-size: 0.74rem;">${esc(r.spike)}</td>
                <td class="mono" style="font-size: 0.74rem; color: var(--emerald);">${esc(r.eff)}</td>
                <td style="font-size: 0.76rem; color: var(--text-muted); max-width: 290px;">${esc(r.pivot)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ==================== TAB 4: MICRO & MACRO PLAYBOOK ====================
function renderPlaybookTab() {
  if (!state.staticData) return;
  const { playbook } = state.staticData;
  const mc = state.microChamp;

  document.getElementById('microCardsGrid').innerHTML = (playbook.micro[mc] || []).map(card => `
    <div style="background: var(--bg-elevated); border: 1px solid var(--border); border-radius: 10px; padding: 0.95rem;">
      <span class="badge badge-cyan mono">${esc(card.badge)}</span>
      <h3 style="font-size: 0.92rem; font-weight: 700; margin: 0.45rem 0;">${esc(card.title)}</h3>
      <ul style="padding-left: 1.1rem; font-size: 0.78rem; color: var(--text-muted); display: flex; flex-direction: column; gap: 0.4rem;">
        ${card.points.map(p => `<li>${esc(p)}</li>`).join('')}
      </ul>
    </div>
  `).join('');

  // Akali Interactive Energy Threshold Calculator
  const energyBox = document.getElementById('akaliEnergyWidget');
  if (mc === 'akali') {
    const qCosts = { 1: 110, 2: 110, 3: 100, 4: 100, 5: 90, 6: 90, 7: 80, 8: 80, 9: 70 };
    const qCost = qCosts[state.akaliLevel] || 70;
    const afterQ1 = 200 - qCost;
    const afterW = Math.min(300, afterQ1 + 100);
    const maxQsWithW = Math.floor((200 + 100) / qCost);
    energyBox.innerHTML = `
      <div style="background: var(--bg-base); border: 1px solid rgba(52, 211, 153, 0.4); border-radius: 10px; padding: 0.9rem;">
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.8rem;">
          <div>
            <strong style="color: var(--emerald); font-size: 0.86rem;">⚡ Calculadora de Umbrales de Energía de Akali (Nivel ${state.akaliLevel})</strong>
            <div style="font-size: 0.76rem; color: var(--text-muted);">Ajusta tu nivel actual para ver cuántas Q caben en tu rotación y el orden exacto Q1 → W</div>
          </div>
          <div style="display: flex; align-items: center; gap: 0.6rem;">
            <span class="mono" style="font-size: 0.78rem;">Nv. 1</span>
            <input id="akaliLvlSlider" type="range" min="1" max="9" step="1" value="${state.akaliLevel}" style="accent-color: #34d399; cursor: pointer;" />
            <span class="mono" style="font-size: 0.78rem;">Nv. 9 (Max Q)</span>
          </div>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 0.6rem; margin-top: 0.75rem;">
          <div class="kpi-cell"><div class="kpi-label">Coste por Q</div><div class="kpi-val mono" style="color: var(--gold);">${qCost} Energía</div></div>
          <div class="kpi-cell"><div class="kpi-label">Doble Q sin W (200 base)</div><div class="kpi-val mono" style="color: ${qCost * 2 <= 200 ? 'var(--emerald)' : 'var(--crimson)'};">${qCost * 2 <= 200 ? `SÍ (${qCost * 2}/200)` : `NO (Faltan ${qCost * 2 - 200})`}</div></div>
          <div class="kpi-cell"><div class="kpi-label">Energía tras Q1 → W (+100)</div><div class="kpi-val mono" style="color: var(--cyan);">${afterQ1} → ${afterW} Energía</div></div>
          <div class="kpi-cell"><div class="kpi-label">Total Qs en Combo con W</div><div class="kpi-val mono" style="color: var(--emerald);">${maxQsWithW}× Q + E + R (${maxQsWithW * qCost} E)</div></div>
        </div>
      </div>
    `;
    document.getElementById('akaliLvlSlider')?.addEventListener('input', e => {
      state.akaliLevel = Number(e.target.value);
      renderPlaybookTab();
    });
  } else {
    energyBox.innerHTML = '';
  }

  document.getElementById('earlyWavesContainer').innerHTML = playbook.macro.earlyWaves.map(w => `
    <div style="background: var(--bg-base); border: 1px solid var(--border); border-radius: 10px; padding: 0.85rem;">
      <div style="display: flex; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.4rem;">
        <strong style="font-size: 0.84rem; color: var(--cyan);">${esc(w.scenario)}</strong>
        <span class="badge badge-gold">${esc(w.prio)}</span>
      </div>
      <ul style="padding-left: 1.1rem; font-size: 0.76rem; color: var(--text-muted); display: flex; flex-direction: column; gap: 0.3rem;">
        ${w.plan.map(p => `<li>${esc(p)}</li>`).join('')}
      </ul>
    </div>
  `).join('');

  document.getElementById('midLateTimelineContainer').innerHTML = playbook.macro.midLateTimeline.map(step => `
    <div style="display: flex; gap: 0.8rem; background: var(--bg-base); border: 1px solid var(--border); border-radius: 10px; padding: 0.8rem;">
      <div class="mono" style="font-weight: 800; color: var(--emerald); font-size: 0.86rem; min-width: 68px;">${esc(step.time)}</div>
      <div>
        <div style="font-weight: 700; font-size: 0.84rem; margin-bottom: 0.2rem;">${esc(step.phase)}</div>
        <div style="font-size: 0.76rem; color: var(--text-muted);">${esc(step.detail)}</div>
      </div>
    </div>
  `).join('');
}

// ==================== TAB 5: GEMINI COACH CONSOLE ====================
function seedInitialCoachMessage() {
  const stream = document.getElementById('chatStream');
  if (!stream || stream.children.length) return;
  appendChatBubble('model', `### Entrenador Analítico Diamante+ Conectado (\`MAVA#NKP\`)
Listo para trabajar sobre tus 4 pilares competitivos (**KPIs OP.GG**, **Microjuego Yasuo/Yone/Akali**, **Macrojuego de Oleadas/Sidelane** y **Optimización Matemática LoLMath 26.23**).

- Selecciona un **Protocolo** a la izquierda, pulsa cualquiera de las **Consultas Rápidas**, o audita directamente una partida desde la Pestaña 1.`);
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

  const loadingBubble = appendChatBubble('model', 'Calculando respuesta táctica y cruzando telemetría de `MAVA#NKP` + `LoLMath 26.23`...');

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
        riotId: document.getElementById('riotIdInput').value.trim() || 'MAVA#NKP',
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

// ==================== GLOBAL EVENTS ====================
function switchTab(tabId) {
  state.selectedTab = tabId;
  document.querySelectorAll('#mainTabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tabId}`));
  if (tabId === 'builds' && state.staticData) {
    const champ = state.staticData.championsMath[state.selectedMathChamp];
    setTimeout(() => { drawAsThresholdChart(champ); drawScalingCurveChart(champ); }, 30);
  } else if (tabId === 'overlays') {
    refreshOverlaysPreview();
  }
  if (tabId === 'kpis') {
    setTimeout(() => drawLpSparklineCanvas(), 30);
  } else if (tabId === 'kpi') {
    loadAndRenderKpiAnalysis();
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

  const triggerAutocompleteSearch = () => {
    const q = (dpmInp?.value || '').trim();
    if (!q) {
      acItems = [];
      acStreamers = [];
      closeAcDropdown();
      return;
    }
    const local = getLocalSearchCandidates(q);
    if (local.length) {
      acItems = local;
      acActiveIdx = -1;
      acLoading = true;
      renderAcDropdown();
    } else {
      acLoading = true;
      renderAcDropdown();
    }

    clearTimeout(acDebounceTimer);
    acDebounceTimer = setTimeout(async () => {
      if (acAbort) acAbort.abort();
      acAbort = new AbortController();
      const regVal = dpmReg?.value || 'euw';
      try {
        const res = await fetch(
          `/api/summoner-search?q=${encodeURIComponent(q)}&region=${encodeURIComponent(regVal)}`,
          { signal: acAbort.signal }
        ).then((r) => r.json());
        const remote = Array.isArray(res?.results) ? res.results : [];
        acStreamers = Array.isArray(res?.streamers) ? res.streamers : [];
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
          if (document.activeElement === dpmInp) renderAcDropdown();
        }
      }
    }, 80);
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

  // First back range
  document.getElementById('fbGoldRange').addEventListener('input', e => {
    state.fbGold = Number(e.target.value);
    renderFirstBackCarts();
  });

  // GW Mode buttons
  document.querySelectorAll('#gwModeBtns .route-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.gwMode = btn.dataset.gw;
      document.querySelectorAll('#gwModeBtns .route-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderEhpBars(state.staticData.championsMath[state.selectedMathChamp]);
    });
  });

  // AS Mode buttons
  document.querySelectorAll('#asToggleBtns .route-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.asMode = btn.dataset.asm;
      document.querySelectorAll('#asToggleBtns .route-btn').forEach(b => b.classList.toggle('active', b === btn));
      drawAsThresholdChart(state.staticData.championsMath[state.selectedMathChamp]);
    });
  });

  // Scaling metric buttons
  document.querySelectorAll('#scalingMetricBtns .route-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.scalingMetric = btn.dataset.sm;
      document.querySelectorAll('#scalingMetricBtns .route-btn').forEach(b => b.classList.toggle('active', b === btn));
      drawScalingCurveChart(state.staticData.championsMath[state.selectedMathChamp]);
    });
  });

  // 5v5 Optimizer events
  document.getElementById('optMyChamp').addEventListener('change', () => render5v5MathematicalMatrix());
  document.getElementById('champSearchInput').addEventListener('input', () => renderOptimizerTab());

  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      if (p === 'cc') {
        state.enemyComp = [
          { role: 'TOP', name: 'Ornn', ddKey: 'Ornn', id: 516 },
          { role: 'JGL', name: 'Sejuani', ddKey: 'Sejuani', id: 113 },
          { role: 'MID', name: 'Lissandra', ddKey: 'Lissandra', id: 127 },
          { role: 'ADC', name: 'Ashe', ddKey: 'Ashe', id: 22 },
          { role: 'SUP', name: 'Nautilus', ddKey: 'Nautilus', id: 111 }
        ];
      } else if (p === 'heal') {
        state.enemyComp = [
          { role: 'TOP', name: 'Aatrox', ddKey: 'Aatrox', id: 266 },
          { role: 'JGL', name: 'Briar', ddKey: 'Briar', id: 233 },
          { role: 'MID', name: 'Sylas', ddKey: 'Sylas', id: 517 },
          { role: 'ADC', name: 'Samira', ddKey: 'Samira', id: 360 },
          { role: 'SUP', name: 'Soraka', ddKey: 'Soraka', id: 16 }
        ];
      } else if (p === 'ap') {
        state.enemyComp = [
          { role: 'TOP', name: 'Gwen', ddKey: 'Gwen', id: 887 },
          { role: 'JGL', name: 'Evelynn', ddKey: 'Evelynn', id: 28 },
          { role: 'MID', name: 'Syndra', ddKey: 'Syndra', id: 134 },
          { role: 'ADC', name: 'Kai\'Sa', ddKey: 'Kaisa', id: 145 },
          { role: 'SUP', name: 'Karma', ddKey: 'Karma', id: 43 }
        ];
      }
      renderOptimizerTab();
    });
  });

  document.getElementById('askGeminiCompBtn').addEventListener('click', () => {
    const myChamp = document.getElementById('optMyChamp').value;
    const enemies = state.enemyComp.map(e => `${e.role}: ${e.name}`).join(', ');
    switchTab('coach');
    document.getElementById('coachProtocolSelect').value = 'build';
    document.getElementById('coachChampSelect').value = myChamp;
    toggleMatchupFields();
    sendCoachQuery({
      protocol: 'build',
      champion: myChamp,
      message: `Composición enemiga exacta: [${enemies}]. Dame la tabla comparativa óptima de orden de compra, botas T3, cuándo meter Cortacuras/Penetración y condición de entrada en 5v5.`
    });
  });

  // Microgame champion switcher
  document.querySelectorAll('#microChampBtns .route-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.microChamp = btn.dataset.mc;
      document.querySelectorAll('#microChampBtns .route-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderPlaybookTab();
    });
  });

  // CSV Audit button (legacy optional guard)
  document.getElementById('runCsvAuditBtn')?.addEventListener('click', () => {
    const txt = document.getElementById('csvAuditInput')?.value?.trim() || '';
    switchTab('coach');
    document.getElementById('coachProtocolSelect').value = 'kpi';
    toggleMatchupFields();
    sendCoachQuery({ protocol: 'kpi', message: txt || 'Audita mis KPIs globales en vivo de MAVA#NKP.' });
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
      idlePill.textContent = '⚪ ABRE LEAGUE OF LEGENDS O USA EL SIMULADOR';
      idlePill.className = 'badge mono';
    } else if (phase === 'Matchmaking' || phase === 'ReadyCheck') {
      idlePill.textContent = '🟢 BUSCANDO PARTIDA · LISTO PARA CHAMP SELECT';
      idlePill.className = 'badge badge-emerald mono';
    } else {
      idlePill.textContent = `🟢 CLIENTE LOL CONECTADO (${phase})`;
      idlePill.className = 'badge badge-cyan mono';
    }
  }

  if (actionPill) {
    if (isChampSelect && ld.myPick?.myActionPhase) {
      const map = {
        BAN_TURN: { txt: '🚫 TU TURNO DE BANEAR', cls: 'badge badge-crimson mono' },
        PICK_TURN: { txt: '⚡ TU TURNO DE PICKEAR / LOCKEAR', cls: 'badge badge-emerald mono' },
        HOVER_PHASE: { txt: '👁 FASE DE PRESELECCIÓN (HOVER)', cls: 'badge badge-cyan mono' },
        LOCKED: { txt: '✓ PICK FIJADO EN CLIENTE', cls: 'badge badge-emerald mono' },
        WAITING: { txt: '⏳ ESPERANDO TURNO EN DRAFT', cls: 'badge badge-gold mono' },
      };
      const cfg = map[ld.myPick.myActionPhase] || map.WAITING;
      actionPill.hidden = false;
      actionPill.className = cfg.cls;
      actionPill.textContent = cfg.txt;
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
      showLiveLcuToast(`🧪 Simulador: ${name || ddKey} añadido a Bans (entra a Champ Select para banear en el Cliente LoL).`, false);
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
      const poolKey = ['yasuo', 'yone', 'akali'].find(k => k === String(ddKey || name).toLowerCase());
      if (poolKey) ld.selectedLoadoutKey = poolKey;
      showLiveLcuToast(`🧪 Simulador: ${name || ddKey} ${lockIn ? 'fijado' : 'marcado'} en tu slot.`, false);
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
    showLiveLcuToast(`✓ ${j.message || `${name || ddKey} enviado al Cliente de LoL.`}`, false);
    await pollLiveLolClient();
  } catch (err) {
    showLiveLcuToast(`✕ ${err.message}`, true);
  }
}

async function pollLiveLolClient() {
  try {
    const riotId = document.getElementById('riotIdInput')?.value.trim() || 'MAVA#NKP';
    const region = document.getElementById('regionSelect')?.value || 'euw';
    const data = await fetch(`/api/live/state?riotId=${encodeURIComponent(riotId)}&region=${encodeURIComponent(region)}`).then(r => r.json());
    if (!data?.client) return;

    state.liveDraft.lcuClient = data.client;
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
        if (cs.enemiesPickedCount === 0 && !cs.draftCompleted) {
          state.liveDraft.showProvisionalBuilds = false;
        }
        state.liveDraft.allies = (cs.myTeam || []).filter(p => !p.isLocalPlayer).slice(0, 4);
        const enemyByRole = new Map((cs.theirTeam || []).map(e => [String(e.role || '').toUpperCase(), e]));
        state.liveDraft.enemies = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'].map(r =>
          enemyByRole.get(r) || { role: r, predictedRole: r, roleConfidence: 0, flexRoles: [], isFlex: false, name: '', ddKey: '', id: 0, icon: '' }
        );
        state.liveDraft.bans = [
          ...(cs.bans || []).slice(0, 6),
          ...Array(Math.max(0, 6 - (cs.bans || []).length)).fill(null)
        ];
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
          myActionPhase: cs.myActionPhase || 'WAITING'
        };
        const syncedPoolKey = data.evaluation?.context?.myCurrentPick?.poolKey || '';
        if (syncedPoolKey && syncedPoolKey !== state.liveDraft.lastSyncedPickKey) {
          state.liveDraft.selectedLoadoutKey = syncedPoolKey;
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
          const igDdKey = String(data.client?.inGame?.championDdKey || ig.championName || '').replace(/[^A-Za-z]/g, '');
          const igHit = state.staticData?.allChampions.find(c => c.ddKey.toLowerCase() === igDdKey.toLowerCase() || c.name.toLowerCase() === String(ig.championName || '').toLowerCase());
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
          badge.textContent = state.liveDraft.simulatorActive ? '🧪 SIMULADOR' : 'EN ESPERA';
        }
        if (inGameEl) inGameEl.hidden = true;
        syncLiveModeVisibility();
      }
    } else {
      handleLiveMayhemClientUpdate(null);
      dot.classList.remove('online');
      lbl.textContent = 'LoL: Cerrado';
      if (badge) {
        badge.classList.remove('live-active');
        badge.textContent = state.liveDraft.simulatorActive ? '🧪 SIMULADOR' : 'EN ESPERA';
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
        <div class="draft-section-box" style="border-color: rgba(255,30,66,0.35);">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:5px; flex-wrap:wrap;">
            <span class="badge badge-crimson mono">⚡ BUILD ADAPTATIVA EN VIVO</span>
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
              ${ab.threats.map(t => `<span class="badge mono" style="border-color:${t.badgeColor}; color:${t.badgeColor}; font-size:0.62rem;">⚠ ${esc(t.championName)} ${esc(t.kda)} · ${esc(t.tag)}</span>`).join('')}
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
  const riotId = document.getElementById('riotIdInput')?.value.trim() || 'MAVA#NKP';
  const region = document.getElementById('regionSelect')?.value || 'euw';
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

  const grpName = ld.activeTarget.group === 'myPick'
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
  if (searchEl) {
    searchEl.value = '';
    searchEl.focus();
  }
  renderLivePicker();
}

function renderLivePicker() {
  if (!state.staticData) return;
  const ld = state.liveDraft;
  const q = (document.getElementById('liveChampSearch')?.value || '').toLowerCase().trim();
  const champs = state.staticData.allChampions.filter(c => !q || c.name.toLowerCase().includes(q) || c.ddKey.toLowerCase().includes(q));
  const grid = document.getElementById('liveChampGrid');
  if (!grid) return;

  grid.innerHTML = champs.slice(0, 80).map(c => `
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
      const panel = document.getElementById('livePickerPanel');
      if (panel) panel.hidden = true;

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
        ld.myPick = {
          championId: picked.id,
          name: picked.name,
          ddKey: picked.ddKey,
          icon: picked.icon,
          isHovered: !ld.pickerLockMode,
          isMyTurnNow: false,
          myPickCompleted: Boolean(ld.pickerLockMode)
        };
        const poolKey = ['yasuo', 'yone', 'akali'].find(k => k === picked.ddKey.toLowerCase());
        if (poolKey) ld.selectedLoadoutKey = poolKey;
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

function renderLiveDraftBoard() {
  if (!state.staticData) return;
  const ld = state.liveDraft;

  document.querySelectorAll('#livePosBtns .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.lpos === ld.position));
  document.querySelectorAll('#liveBlindBtns .seg-btn').forEach(b => b.classList.toggle('active', (b.dataset.blind === '1') === ld.isBlindPick));

  // My current hovered/locked champion (Itero-style) vs recommended fallback
  const ev = ld.evaluation;
  const curPick = ev?.context?.myCurrentPick || ld.myPick;
  const hasCurPick = Boolean(curPick?.name || curPick?.ddKey);
  const chosenRec = ev?.recommendations?.find(r => r.key === ld.selectedLoadoutKey) || ev?.bestPick;

  // Allies: 5 roles in standard order, inserting TÚ row at ld.position
  const allRoles = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];
  document.getElementById('liveAllySlots').innerHTML = allRoles.map(role => {
    if (role === ld.position) {
      const selMe = ld.activeTarget.group === 'myPick';
      const displayIcon = hasCurPick ? (curPick.icon || chosenRec?.portrait) : '';
      const statusTxt = curPick?.myPickCompleted
        ? '✓ FIJADO'
        : hasCurPick
          ? '👁 HOVER'
          : curPick?.isMyTurnNow
            ? '⚡ TU TURNO'
            : 'SIN PICK';
      const displayName = hasCurPick ? curPick.name : (chosenRec ? `Sugerido: ${chosenRec.name}` : 'Elegir mi pick');
      return `
        <button class="slot-row is-me ${selMe ? 'selected' : ''}" data-dgroup="myPick" data-didx="0" title="Tu campeón actual en Champ Select (clic para simular tu hover/pick)">
          ${displayIcon
            ? `<img src="${esc(displayIcon)}" alt="${esc(displayName)}" />`
            : `<div class="slot-placeholder">★</div>`}
          <div class="slot-meta">
            <span class="slot-role mono">TÚ · ${esc(role)} · ${statusTxt}</span>
            <span class="slot-name">${esc(displayName)}</span>
          </div>
        </button>
      `;
    }
    const realIdx = ld.allies.findIndex(a => a.role === role);
    const al = realIdx !== -1 ? ld.allies[realIdx] : { role, name: '', icon: '' };
    const sel = ld.activeTarget.group === 'allies' && ld.activeTarget.index === realIdx;
    return `
      <button class="slot-row ${al.name ? 'filled' : ''} ${sel ? 'selected' : ''}" data-dgroup="allies" data-didx="${realIdx}">
        ${al.icon
          ? `<img src="${esc(al.icon)}" alt="${esc(al.name)}" />`
          : `<div class="slot-placeholder">+</div>`}
        <div class="slot-meta">
          <span class="slot-role mono">${esc(role)}</span>
          <span class="slot-name ${al.name ? '' : 'empty'}">${esc(al.name || 'Elegir')}</span>
        </div>
      </button>
    `;
  }).join('');

  // Bans: 6 compact squares
  document.getElementById('liveBanSlots').innerHTML = ld.bans.map((bn, i) => {
    const sel = ld.activeTarget.group === 'bans' && ld.activeTarget.index === i;
    return `
      <button class="ban-cell ${sel ? 'selected' : ''}" data-dgroup="bans" data-didx="${i}" title="${bn ? 'Ban: ' + esc(bn.name) : 'Añadir Ban'}">
        ${bn?.icon
          ? `<img src="${esc(bn.icon)}" alt="${esc(bn.name)}" />`
          : `✕`}
      </button>
    `;
  }).join('');

  // Sync Auto-Role toggle button state
  const autoRoleBtn = document.getElementById('toggleAutoRoleBtn');
  if (autoRoleBtn) {
    autoRoleBtn.textContent = ld.autoPredictRoles ? '🤖 Auto-Rol: ON' : '🤖 Auto-Rol: OFF';
    autoRoleBtn.style.borderColor = ld.autoPredictRoles ? 'var(--emerald)' : 'var(--border)';
    autoRoleBtn.style.color = ld.autoPredictRoles ? 'var(--emerald)' : 'var(--text-muted)';
  }

  // Enemies: 5 roles (dynamically placed by Bayesian Role Predictor, NOT pick order!)
  document.getElementById('liveEnemySlots').innerHTML = ld.enemies.map((en, i) => {
    const sel = ld.activeTarget.group === 'enemies' && ld.activeTarget.index === i;
    const isMyMirror = en.role === ld.position;
    const confPct = Number(en.roleConfidence || 0);
    const flexList = Array.isArray(en.flexRoles) ? en.flexRoles : [];
    const flexTip = flexList.length
      ? `Probabilidades por rol: ${flexList.map(f => `${f.role} ${f.pct}%`).join(' · ')}`
      : `Rol probable: ${en.role}`;
    const runnerUp = flexList.find(f => f.role !== en.role);
    const confPill = en.name && confPct > 0
      ? `<span class="role-conf-pill ${en.isFlex ? 'is-flex' : ''}" title="${esc(flexTip)}">${en.isFlex && runnerUp ? `FLEX ${confPct}%·${runnerUp.role}` : `${confPct}%`}</span>`
      : '';
    return `
      <button class="slot-row enemy-slot-row ${en.name ? 'filled' : ''} ${sel ? 'selected' : ''}" data-dgroup="enemies" data-didx="${i}" title="${esc(flexTip)}">
        ${en.icon
          ? `<img src="${esc(en.icon)}" alt="${esc(en.name)}" />`
          : `<div class="slot-placeholder">?</div>`}
        <div class="slot-meta">
          <span class="slot-role mono" style="${isMyMirror ? 'color: var(--gold);' : ''}">${esc(en.role)}${isMyMirror ? ' · TU LÍNEA' : ''}${confPill}</span>
          <span class="slot-name ${en.name ? '' : 'empty'}">${esc(en.name || 'Por revelar')}</span>
        </div>
      </button>
    `;
  }).join('');

  document.querySelectorAll('[data-dgroup]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.didx);
      if (idx < 0) return;
      ld.activeTarget = { group: btn.dataset.dgroup, index: idx };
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
        champDdKey: champDdKey || '',
        buildMode: activeBuild.mode || state.liveDraft.buildMode || 'comp',
        buildLabel: activeBuild.label || activeBuild.selectedRouteName || '',
        itemIds: Array.isArray(activeBuild.buildItems) ? activeBuild.buildItems.map(it => String(it.id)) : []
      })
    });
  } catch { /* ignore */ }
}

async function importAllToClient(buildObj, ddKey) {
  const lines = [];

  try {
    const res = await fetch('/api/live/import-build', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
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
      body: JSON.stringify({ runes: buildObj.runes })
    }).then(r => r.json());
    if (res.error) throw new Error(res.error);
    lines.push(`✓ Runas: ${res.pageName}`);
  } catch (err) {
    lines.push(`✕ Runas: ${err.message}`);
  }

  try {
    const res = await fetch('/api/live/apply-spells', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ spell1Id: buildObj.summonerSpells[0].id, spell2Id: buildObj.summonerSpells[1].id })
    }).then(r => r.json());
    if (res.error) throw new Error(res.error);
    lines.push(`✓ Summoners: ${buildObj.summonerSpells[0].name} + ${buildObj.summonerSpells[1].name}`);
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
  const inRealCs = Boolean(state.liveDraft.lcuClient?.lcuConnected && state.liveDraft.lcuClient?.phase === 'ChampSelect');

  // Render Recommended Bans (Counters vs Intended Pick + General Meta/Comp Bans)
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
          title="${esc(item.reason)} — Clic para ${inRealCs ? 'banear en el Cliente de LoL' : 'simular ban'}">
          ${item.icon ? `<img src="${esc(item.icon)}" alt="${esc(item.name)}" />` : ''}
          <div class="ban-rec-chip-meta">
            <div class="ban-rec-name">${esc(item.name)}</div>
            <div class="ban-rec-tag mono">${esc(isMeta ? item.tag : item.severity)}</div>
          </div>
          <span class="mono" style="font-size:0.62rem; color:${isMeta ? '#fcd34d' : 'var(--neon-red)'}; font-weight:900;">🚫</span>
        </button>
      `;
      banRecBox.innerHTML = `
        <div>
          <div class="ban-rec-group-title">⚔️ Counters de ${esc(br.forChampName || 'tu Pick')}</div>
          <div class="ban-rec-grid">
            ${(br.forMyPick || []).slice(0, 4).map(it => renderChip(it, false)).join('') || '<span class="text-muted" style="font-size:0.68rem;">Sin counters abiertos</span>'}
          </div>
        </div>
        <div>
          <div class="ban-rec-group-title">🔥 Meta OP / Proteger Partida</div>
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

  const pickBannerEl = document.getElementById('liveCurrentPickBanner');
  if (pickBannerEl) {
    const bannerClass = curPick.myPickCompleted
      ? 'is-locked'
      : curPick.isMyTurnNow
        ? 'is-turn'
        : '';
    const pickTitle = curPick.myPickCompleted
      ? `✓ PICK FIJADO: ${curPick.name}`
      : hasCurPick
        ? `👁 PICKEANDO AHORA (HOVER): ${curPick.name}`
        : curPick.isMyTurnNow
          ? `⚡ ES TU TURNO PARA PICKEAR (${ctx.position})`
          : `SIN PICK AÚN · MEJOR OPCIÓN: ${ev.bestPick.name}`;
    const pickSub = hasCurPick
      ? (curPick.poolKey
          ? `Campeón de tu pool activo · ${curPick.isMyTurnNow ? 'Tu turno en curso' : curPick.myPickCompleted ? 'Bloqueado en Champ Select' : 'Preseleccionado (hover)'}`
          : 'Campeón fuera del núcleo Yasuo/Yone/Akali — puedes comparar o cambiar tu hover en el slot TÚ')
      : 'Elige o lockea un campeón abajo con 1 clic o desde el slot «TÚ» de la izquierda';
    const pickImg = hasCurPick ? (curPick.icon || ev.bestPick.portrait) : ev.bestPick.portrait;
    const bannerTargetId = hasCurPick ? curPick.championId : ev.bestPick.id;
    const bannerTargetName = hasCurPick ? curPick.name : ev.bestPick.name;
    const bannerTargetDd = hasCurPick ? curPick.ddKey : ev.bestPick.ddKey;
    const bannerTargetIcon = hasCurPick ? (curPick.icon || ev.bestPick.portrait) : ev.bestPick.portrait;

    pickBannerEl.innerHTML = `
      <div class="current-pick-banner ${bannerClass}">
        <div style="display: flex; align-items: center; gap: 9px; min-width: 0;">
          <img src="${esc(pickImg)}" style="width: 36px; height: 36px; border-radius: 8px; border: 1.5px solid ${curPick.myPickCompleted ? 'var(--emerald)' : 'var(--cyan)'}; flex-shrink: 0;" alt="${esc(bannerTargetName)}" />
          <div style="min-width: 0;">
            <div style="font-size: 0.82rem; font-weight: 800; color: ${curPick.myPickCompleted ? 'var(--emerald)' : hasCurPick ? 'var(--cyan)' : 'var(--text-main)'};">${esc(pickTitle)}</div>
            <div style="font-size: 0.7rem; color: var(--text-muted);">${esc(pickSub)}</div>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
          ${!curPick.myPickCompleted && bannerTargetId ? `
            <button type="button" id="bannerLcuLockBtn" class="btn btn-emerald btn-xs" title="Pickear y bloquear directamente en League of Legends">🔒 Pick + Lock ${esc(bannerTargetName)}</button>
          ` : ''}
          ${ctx.teamsCompleted
            ? `<span class="badge badge-emerald mono">✓ EQUIPOS COMPLETOS (5v5)</span>`
            : `<span class="badge badge-gold mono">Draft ${ctx.alliesCount + 1}/5 vs ${ctx.enemiesCount}/5</span>`}
        </div>
      </div>
    `;
    document.getElementById('bannerLcuLockBtn')?.addEventListener('click', () => {
      triggerLcuChampSelectAction({
        actionType: 'pick',
        championId: bannerTargetId,
        name: bannerTargetName,
        ddKey: bannerTargetDd,
        icon: bannerTargetIcon,
        lockIn: true
      });
    });
  }

  document.getElementById('liveContextPills').innerHTML = `
    <span class="badge badge-cyan mono">${esc(ctx.position)}</span>
    <span class="badge ${ctx.isBlindPick ? 'badge-gold' : 'badge-emerald'} mono">${ctx.isBlindPick ? 'Blind' : `vs ${esc(ctx.enemyLaner || 'Rival')}`}</span>
    <span class="badge badge-cyan mono">Aliados ${esc(ctx.allyDamageSplit)}</span>
    ${ctx.allyKnockups.length ? `<span class="badge badge-emerald mono">Knockups: ${esc(ctx.allyKnockups.join(', '))}</span>` : ''}
    <span class="badge badge-crimson mono">Rival ${esc(ctx.enemyDamageSplit)}${ctx.highEnemyHeal ? ' · CORTACURAS' : ''}${ctx.highEnemyCC ? ' · ALTO CC' : ''}</span>
  `;

  const chosenRec = ev.recommendations.find(r => r.key === state.liveDraft.selectedLoadoutKey)
    || (curPick.poolKey ? ev.recommendations.find(r => r.key === curPick.poolKey) : null)
    || ev.bestPick;
  if (!state.liveDraft.expandedFactors) state.liveDraft.expandedFactors = {};

  document.getElementById('liveScoreCards').innerHTML = ev.recommendations.map((r, rankIdx) => {
    const pct = typeof r.scorePct === 'number' ? r.scorePct : Math.round(r.score * 10);
    const barColor = !r.available ? '#64748b' : pct >= 82 ? '#34d399' : pct >= 70 ? '#38bdf8' : pct >= 60 ? '#fbbf24' : '#fb7185';
    const isSelected = r.key === chosenRec.key;
    const showAll = isSelected || Boolean(state.liveDraft.expandedFactors[r.key]);
    const sortedFactors = [...r.factors].sort((a, b) => Math.abs(b.deltaPct ?? Math.round(b.delta * 10)) - Math.abs(a.deltaPct ?? Math.round(a.delta * 10)));
    const visibleFactors = showAll ? sortedFactors : sortedFactors.slice(0, 2);
    const hiddenCount = Math.max(0, sortedFactors.length - visibleFactors.length);

    return `
      <div class="rec-row ${isSelected ? 'selected-loadout' : ''} ${!r.available ? 'unavailable' : ''}" data-selchamp="${r.key}">
        <div class="rec-row-top">
          <div class="rec-row-id">
            <span class="rec-rank mono">#${rankIdx + 1}</span>
            <img class="rec-portrait" src="${esc(r.portrait)}" alt="${esc(r.name)}" />
            <div style="min-width: 0;">
              <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                <strong style="font-size: 0.94rem;">${esc(r.name)}</strong>
                <span class="badge mono" style="background: rgba(255,255,255,0.05); color: ${barColor}; border: 1px solid ${barColor};">
                  ${r.available ? esc(r.tierLabel) : `${pct}% · ${esc(r.unavailableReason)}`}
                </span>
                ${r.isMyCurrentPick ? `<span class="badge badge-cyan">${r.myPickStatus === 'LOCKED' ? '✓ FIJADO' : '👁 PICKEANDO'}</span>` : ''}
                ${rankIdx === 0 && r.available ? `<span class="badge badge-emerald">★ ÓPTIMO</span>` : ''}
              </div>
              <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 2px;">
                ${esc(r.summonerSpells.map(s => s.name).join(' + '))} · <span style="color: var(--cyan);">${esc(r.runes.keystoneName)}</span>
              </div>
            </div>
          </div>

          <div style="text-align: right; flex-shrink: 0;">
            <div class="rec-pct-val mono" style="color: ${barColor};">${pct}%</div>
          </div>
        </div>

        <div class="pct-bar">
          <div class="pct-fill" style="width: ${pct}%; background: ${barColor};"></div>
        </div>

        <div class="rec-factors">
          ${visibleFactors.map(f => {
            const dp = typeof f.deltaPct === 'number' ? f.deltaPct : Math.round(f.delta * 10);
            return `
              <span class="factor-chip ${dp >= 0 ? 'pos' : 'neg'}" title="${esc(f.text)}">
                <strong class="mono">${dp >= 0 ? '+' : ''}${dp}%</strong> ${esc(f.text)}
              </span>
            `;
          }).join('')}
          ${hiddenCount > 0 ? `<span class="factor-more-link" data-expand-factors="${r.key}">+${hiddenCount} motivos</span>` : ''}
        </div>

        ${r.available ? `
          <div class="rec-lcu-actions">
            <button type="button" class="btn btn-xs" data-lcu-pick="hover" data-cid="${r.id}" data-cname="${esc(r.name)}" data-cdd="${esc(r.ddKey)}" data-cicon="${esc(r.portrait)}">👁 Marcar (Hover)</button>
            <button type="button" class="btn btn-emerald btn-xs" data-lcu-pick="lock" data-cid="${r.id}" data-cname="${esc(r.name)}" data-cdd="${esc(r.ddKey)}" data-cicon="${esc(r.portrait)}">🔒 Pickear y Lockear en LoL</button>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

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

  document.querySelectorAll('[data-expand-factors]').forEach(el => {
    el.addEventListener('click', e => {
      e.stopPropagation();
      state.liveDraft.expandedFactors[el.dataset.expandFactors] = true;
      renderLiveEvaluationOutput();
    });
  });

  document.querySelectorAll('[data-selchamp]').forEach(card => {
    card.addEventListener('click', () => {
      state.liveDraft.selectedLoadoutKey = card.dataset.selchamp;
      state.liveDraft.toast = null;
      if (!curPick.ddKey && !curPick.name) {
        runLiveDraftEvaluation();
      } else {
        renderLiveDraftBoard();
        renderLiveEvaluationOutput();
      }
    });
  });

  // Compact Real-Time 3-Build Loadout Card (Comp Optimal vs Early Lane Dominance vs Off-Meta Snowball 1v9)
  // Gated until Draft is Complete (5 enemies revealed / FINALIZATION / In-Game), unless provisional toggle is enabled
  const c = chosenRec;
  const cPct = typeof c.scorePct === 'number' ? c.scorePct : Math.round(c.score * 10);
  const compB = c.compBuild || c;
  const laneB = c.laneBuild || c;
  const snowB = c.snowballBuild || c;
  const buildMode = ['lane', 'snowball'].includes(state.liveDraft.buildMode) ? state.liveDraft.buildMode : 'comp';
  const activeB = buildMode === 'lane' ? laneB : buildMode === 'snowball' ? snowB : compB;
  const shortRoute = (activeB.selectedRouteName || c.selectedRouteName).replace(/★\s*/g, '').split('(')[0].trim();
  const modeBadgeCls = buildMode === 'snowball' ? 'badge-crimson' : buildMode === 'lane' ? 'badge-gold' : 'badge-cyan';
  const modeBadgeTxt = buildMode === 'snowball' ? '🔥 OFF-META 1v9' : buildMode === 'lane' ? '⚔️ DOMINAR LÍNEA' : '🏆 ÓPTIMA VS COMPO';
  const borderCol = buildMode === 'snowball' ? 'var(--crimson)' : buildMode === 'lane' ? 'var(--gold)' : 'var(--emerald)';
  const draftDone = Boolean(ctx.draftCompleted || ev.liveInGameAdvice);
  const showBuildsNow = draftDone || Boolean(state.liveDraft.showProvisionalBuilds);

  if (!showBuildsNow) {
    const enemyCount = Number(ctx.enemiesCount || 0);
    const pctDone = Math.min(100, Math.round((enemyCount / 5) * 100));
    const flexList = Array.isArray(ctx.flexAlerts) ? ctx.flexAlerts : [];
    const previewB = c.compBuild || c;

    document.getElementById('liveLoadoutContainer').innerHTML = `
      <div class="draft-wait-card">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span class="badge badge-gold mono">⏳ DRAFT EN CURSO (${enemyCount}/5 RIVALES)</span>
            <strong style="font-size: 0.86rem;">Esperando a que termine el draft para las Builds Finales</strong>
          </div>
          <span class="mono" style="font-size: 0.72rem; color: var(--gold); font-weight: 800;">${pctDone}%</span>
        </div>

        <div class="pct-bar" style="margin-top: 2px;">
          <div class="pct-fill" style="width: ${pctDone}%; background: var(--gold);"></div>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
          ${ctx.enemyLaner
            ? `<span class="badge badge-cyan mono">🎯 Rival probable en ${esc(ctx.position)}: ${esc(ctx.enemyLaner)} (${ctx.enemyLanerConfidence}%)</span>`
            : `<span class="badge badge-emerald mono">🔍 Tu rival en ${esc(ctx.position)} aún está por confirmar</span>`}
          ${flexList.map(fl => `
            <span class="badge badge-gold mono" title="${esc(fl.alternatives)}">⚡ Flex ${esc(fl.name)}: ${esc(fl.assignedRole)} ${fl.confidence}% (o ${esc(fl.alternatives)})</span>
          `).join('')}
        </div>

        <div style="font-size: 0.72rem; color: var(--text-muted); line-height: 1.4;">
          Cada rival elegido se coloca automáticamente en su <strong>rol más probable</strong> (sin usar el orden de pick). Cuando se completen los <strong>5 campeones rivales</strong> se generarán automáticamente las 3 Builds definitivas, Top 3 Backs, Situacionales y Super Build Min 40+.
        </div>

        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding-top: 4px; border-top: 1px solid rgba(148, 163, 184, 0.16);">
          <div style="display: flex; align-items: center; gap: 8px;">
            <img src="${esc(c.portrait)}" style="width: 28px; height: 28px; border-radius: 6px; border: 1px solid var(--cyan);" alt="${esc(c.name)}" />
            <span style="font-size: 0.72rem;">Pick en vista: <strong>${esc(c.name)}</strong> (${cPct}%) · Runas guía: <span style="color: var(--cyan);">${esc(previewB.runes.keystoneName)}</span></span>
          </div>
          <button id="toggleProvisionalBuildsBtn" class="btn btn-gold">👁 Ver builds provisionales (${enemyCount}/5)</button>
        </div>
      </div>
    `;

    document.getElementById('toggleProvisionalBuildsBtn')?.addEventListener('click', () => {
      state.liveDraft.showProvisionalBuilds = true;
      renderLiveEvaluationOutput();
    });
    return;
  }

  document.getElementById('liveLoadoutContainer').innerHTML = `
    <div class="loadout-card">
      ${!draftDone ? `
        <div class="provisional-strip">
          <span>⚠ <strong>Vista provisional (${ctx.enemiesCount}/5 rivales):</strong> las builds se actualizarán automáticamente al completarse los 5 picks del draft.</span>
          <button id="hideProvisionalBuildsBtn" class="btn btn-xs">⏳ Esperar a 5/5</button>
        </div>
      ` : `
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px; flex-wrap: wrap;">
          <span class="badge badge-emerald mono">✅ DRAFT COMPLETO (5v5) · BUILDS FINALES LISTAS</span>
          ${ctx.enemyLaner ? `<span class="badge badge-cyan mono">Matchup ${esc(ctx.position)}: vs ${esc(ctx.enemyLaner)} (${ctx.enemyLanerConfidence}%)</span>` : ''}
        </div>
      `}
      <div class="loadout-head">
        <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
          <img src="${esc(c.portrait)}" style="width: 40px; height: 40px; border-radius: 9px; border: 1.5px solid ${borderCol}; flex-shrink: 0;" alt="${esc(c.name)}" />
          <div style="min-width: 0;">
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <strong style="font-size: 0.94rem;">${esc(c.name)}</strong>
              <span class="badge badge-emerald mono">${cPct}%</span>
              <span class="badge ${modeBadgeCls}">${modeBadgeTxt}</span>
              <span class="badge badge-gold">${esc(shortRoute)}</span>
            </div>
            <div style="font-size: 0.71rem; color: var(--text-muted); margin-top: 2px;">${esc(activeB.routeReason)}</div>
          </div>
        </div>
      </div>

      <div class="dual-build-grid">
        <button type="button" class="dual-build-card ${buildMode === 'comp' ? 'active-comp' : ''}" data-buildmode="comp">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
            <strong style="font-size: 0.74rem; color: var(--emerald);">🏆 1. VS COMPO</strong>
            ${ctx.teamsCompleted ? `<span class="badge badge-emerald mono">FINAL</span>` : ''}
          </div>
          <div class="dual-build-mini-items">
            <img src="${esc(compB.starterItem.icon)}" title="Inicio: ${esc(compB.starterItem.name)} (${compB.starterItem.gold}G)" alt="${esc(compB.starterItem.name)}" />
            <span style="color: var(--text-dim); font-size: 0.7rem;">→</span>
            ${compB.buildItems.map(it => `<img src="${esc(it.icon)}" title="${esc(it.name)}" alt="${esc(it.name)}" />`).join('')}
          </div>
          <div style="font-size: 0.67rem; color: var(--text-muted); line-height: 1.3;">${esc(compB.routeReason)}</div>
        </button>

        <button type="button" class="dual-build-card ${buildMode === 'lane' ? 'active-lane' : ''}" data-buildmode="lane">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
            <strong style="font-size: 0.74rem; color: var(--gold);">⚔️ 2. LÍNEA ${ctx.enemyLaner ? `(${esc(ctx.enemyLaner)})` : '(EARLY)'}</strong>
            <span class="badge badge-gold mono">${esc(laneB.summonerSpells.find(s => s.id !== 4)?.name || laneB.summonerSpells[0].name)}</span>
          </div>
          <div class="dual-build-mini-items">
            <img src="${esc(laneB.starterItem.icon)}" title="Inicio: ${esc(laneB.starterItem.name)} (${laneB.starterItem.gold}G)" alt="${esc(laneB.starterItem.name)}" />
            <span style="color: var(--text-dim); font-size: 0.7rem;">→</span>
            ${laneB.buildItems.map(it => `<img src="${esc(it.icon)}" title="${esc(it.name)}" alt="${esc(it.name)}" />`).join('')}
          </div>
          <div style="font-size: 0.67rem; color: var(--text-muted); line-height: 1.3;">${esc(laneB.routeReason)}</div>
        </button>

        <button type="button" class="dual-build-card ${buildMode === 'snowball' ? 'active-snowball' : ''}" data-buildmode="snowball">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
            <strong style="font-size: 0.74rem; color: var(--crimson);">🔥 3. OFF-META 1v9</strong>
            <span class="badge badge-crimson mono">${esc(snowB.runes.keystoneName)}</span>
          </div>
          <div class="dual-build-mini-items">
            <img src="${esc(snowB.starterItem.icon)}" title="Inicio: ${esc(snowB.starterItem.name)} (${snowB.starterItem.gold}G)" alt="${esc(snowB.starterItem.name)}" />
            <span style="color: var(--text-dim); font-size: 0.7rem;">→</span>
            ${snowB.buildItems.map(it => `<img src="${esc(it.icon)}" title="${esc(it.name)}" alt="${esc(it.name)}" />`).join('')}
          </div>
          <div style="font-size: 0.67rem; color: var(--text-muted); line-height: 1.3;">${esc(snowB.routeReason)}</div>
        </button>
      </div>

      <div class="loadout-subgrid" style="grid-template-columns: repeat(2, minmax(0, 1fr));">
        <div class="loadout-mini-box">
          <div class="kpi-label">SUMMONERS (D + F)</div>
          <div class="icon-row">
            ${activeB.summonerSpells.map((sp, idx) => `
              <img class="ico-30" src="${esc(sp.icon)}" title="${idx === 0 ? 'D' : 'F'}: ${esc(sp.name)} — ${esc(activeB.spellReason)}" alt="${esc(sp.name)}" />
            `).join('')}
            <span style="font-size: 0.74rem; font-weight: 700;">D: ${esc(activeB.summonerSpells[0].name)} · F: ${esc(activeB.summonerSpells[1].name)}</span>
          </div>
        </div>

        <div class="loadout-mini-box" title="${esc(activeB.runes.summary)}">
          <div class="kpi-label">RUNAS (${esc(activeB.runes.keystoneName)})</div>
          <div class="icon-row">
            ${activeB.runes.keystoneIcon ? `<img class="ico-30" src="${esc(activeB.runes.keystoneIcon)}" alt="${esc(activeB.runes.keystoneName)}" />` : ''}
            ${activeB.runes.subStyleIcon ? `<img class="ico-18" src="${esc(activeB.runes.subStyleIcon)}" alt="Secundarias" />` : ''}
            <span style="font-size: 0.71rem; font-weight: 700; color: var(--cyan);">${esc(activeB.runes.shortSubLabel || (activeB.runes.keystoneName + ' + Valor'))}</span>
          </div>
        </div>
      </div>

      ${(() => {
        const backs = Array.isArray(activeB.bestBacks) && activeB.bestBacks.length ? activeB.bestBacks : [activeB.firstBackCart];
        return `
          <div class="loadout-section-panel">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;">
              <span class="kpi-label">INICIO (${esc(activeB.starterItem.name)} ${activeB.starterItem.gold}G) → TOP ${backs.length} MEJORES BACKS DE ESTA BUILD</span>
              <div class="icon-row">
                <img class="ico-18" src="${esc(activeB.starterItem.icon)}" title="Inicio: ${esc(activeB.starterItem.name)}" alt="${esc(activeB.starterItem.name)}" />
                <span style="font-size: 0.67rem; color: var(--text-muted);">${esc(activeB.starterItem.name)}</span>
              </div>
            </div>
            <div class="backs-3-grid">
              ${backs.map((bk, bIdx) => `
                <div class="back-tier-card ${bIdx === 0 ? 'rank-1' : ''}" title="${esc(bk.desc || bk.name)}">
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
                    <span class="badge ${bIdx === 0 ? 'badge-emerald' : 'badge-cyan'} mono">#${bIdx + 1} · ${bk.gold}G</span>
                    ${bk.scoreLane ? `<span class="mono" style="font-size: 0.64rem; color: var(--text-dim);">${bk.scoreLane}%</span>` : ''}
                  </div>
                  <div class="icon-row">
                    ${(bk.resolvedItems || []).map(it => `<img class="ico-30" src="${esc(it.icon)}" title="${esc(it.name)} (${it.gold}G)" alt="${esc(it.name)}" />`).join('')}
                  </div>
                  <div style="font-size: 0.67rem; font-weight: 700; color: var(--text-main); line-height: 1.2;">${esc(bk.name.replace(/★\s*/g, ''))}</div>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      })()}

      <div class="loadout-section-panel">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; margin-bottom: 5px;">
          <span class="kpi-label">BUILD CORE EN ORDEN (1→6)</span>
          <span class="mono" style="font-size: 0.69rem; color: var(--emerald);">Total ${esc(activeB.totalGold)} · ${esc(activeB.routeMetrics.dmg)} · ${esc(activeB.routeMetrics.ehp40)}</span>
        </div>
        <div class="item-ico-row" style="margin: 2px 0;">
          ${activeB.buildItems.map(it => `
            <div class="item-ico" title="${it.slot}.º ${esc(it.name)} · ${it.gold}G · ${esc(it.note)}">
              <span class="item-ico-ord">${it.slot}</span>
              <img src="${esc(it.icon)}" alt="${esc(it.name)}" />
            </div>
          `).join('')}
        </div>
      </div>

      ${Array.isArray(activeB.situationalPivots) && activeB.situationalPivots.length ? `
        <div class="loadout-section-panel">
          <div class="kpi-label">SITUACIONALES ORGANIZADOS (${esc(modeBadgeTxt)})</div>
          <div class="sit-organized-grid">
            ${activeB.situationalPivots.map(pv => `
              <div class="sit-pivot-card ${pv.applied ? 'is-applied' : ''}">
                <img src="${esc(pv.icon)}" alt="${esc(pv.name)}" />
                <div style="min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap;">
                    <strong style="font-size: 0.71rem; color: var(--text-main);">${esc(pv.name)}</strong>
                    ${pv.tag ? `<span class="badge ${pv.applied ? 'badge-emerald' : 'badge-gold'} mono" style="font-size: 0.58rem; padding: 1px 4px;">${esc(pv.tag)}${pv.applied ? ' ✓' : ''}</span>` : ''}
                  </div>
                  <div style="font-size: 0.65rem; color: var(--text-muted); line-height: 1.25; margin-top: 2px;">${esc(pv.reason)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${activeB.superBuild ? `
        <div class="superbuild-box">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;">
            <span class="badge badge-gold mono">SUPER BUILD MIN 40+ (SIN BOTAS · ${esc(modeBadgeTxt)})</span>
            <span class="mono" style="font-size: 0.66rem; color: var(--gold);">${esc(activeB.superBuild.metrics)}</span>
          </div>
          <div style="font-size: 0.72rem; font-weight: 800; color: var(--text-main);">${esc(activeB.superBuild.title)}</div>
          <div class="item-ico-row" style="margin: 2px 0;">
            ${(activeB.superBuild.resolvedItems || []).map((it, sIdx) => `
              <div class="item-ico" title="${sIdx + 1}.º ${esc(it.name)} (${it.gold}G)">
                <span class="item-ico-ord">${sIdx + 1}</span>
                <img src="${esc(it.icon)}" alt="${esc(it.name)}" />
              </div>
            `).join('')}
          </div>
          <div style="font-size: 0.66rem; color: var(--text-muted); line-height: 1.28;">${esc(activeB.superBuild.desc)}</div>
        </div>
      ` : ''}

      <div class="loadout-actions">
        <button id="importAllClientBtn" class="btn btn-primary" title="Importa SOLO esta build seleccionada (con sus 3 backs, situacionales y Super Build) + Runas + Summoners">⬇ Importar SOLO ${esc(modeBadgeTxt)} + Runas + F/D</button>
        <button id="importBuildClientBtn" class="btn" title="Importar SOLO el Set de objetos de esta build al Cliente LoL">📥 Solo Set (${esc(modeBadgeTxt)})</button>
        <button id="importRunesClientBtn" class="btn" title="Importar solo Runas al Cliente LoL">⚡ Runas</button>
        <button id="applySpellsClientBtn" class="btn" title="Equipar Summoners en Champ Select">🔥 Summoners</button>
        <button id="copyItemSetJsonBtn" class="btn" title="Copiar JSON de esta build">📋 JSON</button>
        <button id="askGeminiLiveDraftBtn" class="btn" title="Abrir Plan Oleadas 1-4 con Coach IA">🧠 Plan IA</button>
      </div>

      ${state.liveDraft.toast ? `<div class="toast-banner">${esc(state.liveDraft.toast)}</div>` : ''}
    </div>
  `;

  document.getElementById('hideProvisionalBuildsBtn')?.addEventListener('click', () => {
    state.liveDraft.showProvisionalBuilds = false;
    renderLiveEvaluationOutput();
  });

  document.querySelectorAll('[data-buildmode]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.buildmode;
      state.liveDraft.buildMode = nextMode;
      state.liveDraft.toast = null;
      const pickedBuild = nextMode === 'snowball' ? snowB : nextMode === 'lane' ? laneB : compB;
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
        body: JSON.stringify({ runes: activeB.runes })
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
        body: JSON.stringify({ spell1Id: activeB.summonerSpells[0].id, spell2Id: activeB.summonerSpells[1].id })
      }).then(r => r.json());
      if (res.error) throw new Error(res.error);
      state.liveDraft.toast = `✓ Hechizos (${activeB.summonerSpells[0].name} + ${activeB.summonerSpells[1].name}) equipados en Champ Select.`;
      renderLiveEvaluationOutput();
    } catch (err) {
      state.liveDraft.toast = `✕ Solo disponible dentro de Champ Select activo (${err.message}).`;
      renderLiveEvaluationOutput();
    }
  });

  document.getElementById('copyItemSetJsonBtn')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(activeB.itemSetJson, null, 2));
      state.liveDraft.toast = '📋 JSON copiado: Colección → Objetos → Importar conjunto → Pegar.';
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
    document.getElementById('coachChampSelect').value = c.key;
    document.getElementById('coachEnemyLaner').value = ctx.enemyLaner || 'Blind Pick';
    toggleMatchupFields();
    sendCoachQuery({
      protocol: 'matchup',
      champion: c.key,
      enemyLaner: ctx.enemyLaner || 'Blind Pick',
      enemyJungler: state.liveDraft.enemies.find(e => e.role === 'JGL')?.name || 'Desconocido',
      message: `Estoy en Champ Select jugando ${ctx.position} (${ctx.isBlindPick ? 'Blind Pick' : 'Counter Pick'}). Modo elegido: ${buildMode === 'lane' ? 'Dominar línea early' : 'Óptima vs Compo'}. Aliados: [${alliesTxt}]. Rivales vistos: [${enemiesTxt}]. Dame plan exacto de oleadas 1-4, condición 1v1 y gestión del riesgo.`
    });
  });
}

function bindLiveDraftEvents() {
  document.getElementById('enterLiveSimBtn')?.addEventListener('click', () => {
    state.liveDraft.simulatorActive = true;
    const badge = document.getElementById('liveModeBadge');
    if (badge) {
      badge.classList.remove('live-active');
      badge.textContent = '🧪 SIMULADOR';
    }
    syncLiveModeVisibility();
    runLiveDraftEvaluation();
  });

  document.getElementById('exitLiveSimBtn')?.addEventListener('click', () => {
    state.liveDraft.simulatorActive = false;
    state.liveDraft.selectedLoadoutKey = null;
    state.liveDraft.showProvisionalBuilds = false;
    state.liveDraft.toast = null;
    state.liveDraft.bans = [null, null, null, null, null, null];
    state.liveDraft.myPick = { championId: 0, name: '', ddKey: '', icon: '', isHovered: false, isMyTurnNow: false, myPickCompleted: false, canBanNow: false, myActionPhase: 'WAITING' };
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
    if (group === 'myPick') {
      state.liveDraft.myPick = { championId: 0, name: '', ddKey: '', icon: '', isHovered: false, isMyTurnNow: false, myPickCompleted: false };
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
    runLiveDraftEvaluation();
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
    state.liveDraft.showProvisionalBuilds = false;
    state.liveDraft.toast = null;
    state.liveDraft.bans = [null, null, null, null, null, null];
    state.liveDraft.myPick = { championId: 0, name: '', ddKey: '', icon: '', isHovered: false, isMyTurnNow: false, myPickCompleted: false };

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
    }

    e.target.value = '';
    const panel = document.getElementById('livePickerPanel');
    if (panel) panel.hidden = true;
    runLiveDraftEvaluation();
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
    ld.showProvisionalBuilds = false;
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
    ld.bans = [...chosenBans, ...Array(6 - chosenBans.length).fill(null)];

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
    runLiveDraftEvaluation();
  });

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
      if (compactBtn) compactBtn.textContent = st.compactMode ? '⇱ Completa' : '⇲ Lateral';
      pinBtn?.classList.toggle('active-chip', Boolean(st.alwaysOnTop));
      if (pinBtn) pinBtn.textContent = st.alwaysOnTop ? '📌✓' : '📌';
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
          <div class="section-title">🔎 Scouting OP.GG del Lobby (${sc.loadedCount}/${sc.totalCount})${sc.isSimulated ? ' · MODO DEMO (Sin partida activa)' : ''}</div>
          <div class="section-sub">Orden exacto de Pantalla de Carga (Azul Arriba · Rojo Abajo) · Haz clic en un nombre para ver su perfil</div>
        </div>
        <div style="display:flex; gap:6px; align-items:center;">
          ${sc.isSimulated ? `<button id="toggleSimScoutSideBtn" class="btn btn-xs">⇄ Probar lado: ${isRedSide ? 'ROJO' : 'AZUL'}</button>` : ''}
          <button id="closeLobbyScoutPanelBtn" class="btn btn-xs">✕ Cerrar</button>
        </div>
      </div>
      <div class="mono" style="font-size: 0.68rem; color: #38bdf8; font-weight: 800; margin-bottom: 4px;">
        🔵 EQUIPO AZUL (FILA SUPERIOR EN PANTALLA DE CARGA · ${isRedSide ? 'RIVALES' : 'TU EQUIPO'})
      </div>
      <div class="scout-team-grid" style="margin-bottom: 8px;">${renderScoutTeamCards(topPlayers)}</div>
      <div class="mono" style="font-size: 0.68rem; color: var(--crimson); font-weight: 800; margin-bottom: 4px;">
        🔴 EQUIPO ROJO (FILA INFERIOR EN PANTALLA DE CARGA · ${isRedSide ? 'TU EQUIPO' : 'RIVALES'})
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
        <div class="mono" style="font-size: 0.66rem; color: #38bdf8; font-weight: 800;">🔵 EQUIPO AZUL (FILA SUPERIOR · ${isRedSide ? 'RIVALES' : 'TU EQUIPO'})</div>
        <div class="scout-team-grid">${renderScoutTeamCards(topPlayers)}</div>
        <div class="mono" style="font-size: 0.66rem; color: var(--crimson); font-weight: 800;">🔴 EQUIPO ROJO (FILA INFERIOR · ${isRedSide ? 'TU EQUIPO' : 'RIVALES'})</div>
        <div class="scout-team-grid">${renderScoutTeamCards(bottomPlayers)}</div>
      ` : `
        <div style="align-self: center; padding: 6px 14px; border-radius: 99px; background: rgba(6,11,22,0.92); border: 1.5px solid #38bdf8; font-size: 0.76rem; font-weight: 800;">
          🔍 SCOUTING 10/10 OP.GG · Mantén TAB o pulsa O para ver las 10 tarjetas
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
          <span style="color: ${g.teamDirection === 'me' ? '#34d399' : '#f87171'};">🪙 ${g.myTeamGold ?? g.myGold}</span>
          <span style="padding: 1px 6px; border-radius: 4px; background: rgba(10,25,42,0.95); border: 1px solid rgba(56,189,248,0.45); color: ${g.teamDirection === 'me' ? '#34d399' : '#7dd3fc'};">
            ${g.teamDirection === 'me' ? '◀◀' : '▶▶'} ${g.teamAbsDiff ?? g.absDiff}
          </span>
          <span style="color: ${g.teamDirection !== 'me' ? '#f87171' : '#fbbf24'};">🪙 ${g.enemyTeamGold ?? g.enemyGold}</span>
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
        <div class="mono" style="font-size: 0.68rem; color: #f472b6; font-weight: 800; margin-bottom: 4px;">
          🎲 ARAM MAYHEM · ${esc(st.mayhem.champion?.name || st.championName)} (Tier debajo de cada aumento)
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
    editBtn.textContent = overlayUiState.editMode ? '🔒 Bloquear Posición' : '✋ Mover Overlays';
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
    screenBtn.textContent = overlayUiState.screenPreview
      ? '👁 Proyectar: ON'
      : '👁 Proyectar: OFF';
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
              Muestra analizada: <strong class="mono">${Number(ch.games || 0).toLocaleString('es-ES')}</strong> partidas de ${esc(ch.name)} en ARAM Mayhem (${Number(g.totalMatches || 0).toLocaleString('es-ES')} totales)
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
          <span class="mono" style="font-size: 0.68rem; color: var(--text-muted);">${Number(b.games || 0).toLocaleString('es-ES')} partidas</span>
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

        <button class="btn btn-xs mayhem-import-single-btn" data-build-rank="${b.rank}" style="margin-top: auto; align-self: flex-start;">📥 Importar Build #${b.rank} al LoL</button>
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
      <div style="font-size: 0.76rem; font-weight: 700; color: var(--gold); margin-bottom: 6px;">🔥 Mejores Combos de 2 Aumentos en ${esc(ch.name)}:</div>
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
      screenBtn.textContent = overlayUiState.screenPreview ? '👁 Proyectar: ON' : '👁 Proyectar: OFF';
      screenBtn.classList.toggle('btn-emerald', overlayUiState.screenPreview);
    }
    const projBtn = document.getElementById('mayhemProjectOverlayBtn');
    if (projBtn) {
      projBtn.textContent = overlayUiState.screenPreview ? '👁 Ocultar Overlay Simulado' : '👁 Simular Overlay en Pantalla';
      projBtn.classList.toggle('btn-emerald', overlayUiState.screenPreview);
    }
    await refreshOverlaysPreview();
  });

  await loadMayhemChampionGuide(mayhemUiState.champKey);
}

init();
