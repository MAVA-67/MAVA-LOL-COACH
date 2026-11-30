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
    position: 'MID',
    isBlindPick: true,
    allies: [
      { role: 'TOP', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'JGL', name: 'Diana', ddKey: 'Diana', id: 131, icon: 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/Diana.png' },
      { role: 'ADC', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'SUP', name: '', ddKey: '', id: 0, icon: '' }
    ],
    enemies: [
      { role: 'TOP', name: 'Ornn', ddKey: 'Ornn', id: 516, icon: 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/Ornn.png' },
      { role: 'JGL', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'MID', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'ADC', name: '', ddKey: '', id: 0, icon: '' },
      { role: 'SUP', name: 'Nami', ddKey: 'Nami', id: 267, icon: 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/Nami.png' }
    ],
    bans: [null, null, null, null, null, null],
    myPick: { championId: 0, name: '', ddKey: '', icon: '', isHovered: false, isMyTurnNow: false, myPickCompleted: false },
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
    renderLiveDraftBoard();
    await runLiveDraftEvaluation();
  } catch (err) {
    console.error('Error loading static data:', err);
  }

  await loadSummonerData(false);
  await runLiveDraftEvaluation();
  initOverlaysTab();
  initMayhemTab();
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

async function loadSummonerData(forceRefresh = false) {
  const riotId = document.getElementById('riotIdInput').value.trim() || 'MAVA#NKP';
  const region = document.getElementById('regionSelect').value || 'euw';
  const btn = document.getElementById('syncOpggBtn');
  btn.disabled = true;
  btn.textContent = 'Sincronizando...';

  try {
    const url = `/api/summoner?riotId=${encodeURIComponent(riotId)}&region=${encodeURIComponent(region)}${forceRefresh ? '&refresh=1' : ''}`;
    const data = await fetch(url).then(r => r.json());
    if (data.error) throw new Error(data.error);
    state.summonerBundle = data;
    document.getElementById('externalOpggLink').href = data.opggUrl;
    renderSummonerBanner();
    renderKpiTab();
  } catch (err) {
    document.getElementById('summonerBanner').innerHTML = `
      <div style="color: var(--crimson); font-size: 0.85rem;">
        No se pudo cargar OP.GG para <strong>${esc(riotId)}</strong>: ${esc(err.message)}
      </div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = '↻ Sincronizar OP.GG';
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

function renderSummonerBanner() {
  const b = state.summonerBundle;
  if (!b) return;
  renderSidebarProfile();
  const s = b.summoner;
  const solo = s.soloQueue;
  const flex = s.flexQueue;

  document.getElementById('summonerBanner').innerHTML = `
    <div class="summoner-id-box">
      <div class="avatar-wrap">
        <img src="${esc(s.profileIcon)}" alt="${esc(s.gameName)}" />
        <span class="lvl-badge mono">${s.level}</span>
      </div>
      <div>
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <span style="font-size: 1.25rem; font-weight: 800;">${esc(s.gameName)}<span style="color: var(--cyan);">#${esc(s.tagLine)}</span></span>
          <span class="badge badge-cyan">${esc(s.region)}</span>
          ${s.ladderRank?.rank ? `<span class="badge badge-gold mono">Ladder #${Number(s.ladderRank.rank).toLocaleString('es-ES')}</span>` : ''}
        </div>
        <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 0.15rem;">
          Perfil: Skirmisher / Asesino 1v1 & Sidelane · Núcleo: <strong>Yasuo · Yone · Akali</strong> (${b.corePoolSummary.games}G · <strong style="color: var(--emerald);">${b.corePoolSummary.winRate}% WR</strong>)
        </div>
      </div>
    </div>

    <div class="rank-chips">
      ${solo ? `
      <div class="rank-card">
        ${solo.tierImage ? `<img src="${esc(solo.tierImage)}" alt="${esc(solo.tier)}" />` : ''}
        <div>
          <div style="font-size: 0.68rem; color: var(--text-muted); font-weight: 600;">SOLOQ CLASIFICATORIA</div>
          <div style="font-size: 0.92rem; font-weight: 800;">${esc(solo.tier)} ${solo.division} · <span class="mono" style="color: var(--cyan);">${solo.lp} LP</span></div>
          <div class="mono" style="font-size: 0.72rem; color: var(--text-muted);">${solo.wins}V ${solo.losses}D (${solo.winRate}% WR)</div>
        </div>
      </div>` : ''}
      ${flex ? `
      <div class="rank-card">
        ${flex.tierImage ? `<img src="${esc(flex.tierImage)}" alt="${esc(flex.tier)}" />` : ''}
        <div>
          <div style="font-size: 0.68rem; color: var(--text-muted); font-weight: 600;">FLEX CLASIFICATORIA</div>
          <div style="font-size: 0.92rem; font-weight: 800;">${esc(flex.tier)} ${flex.division} · <span class="mono" style="color: var(--emerald);">${flex.lp} LP</span></div>
          <div class="mono" style="font-size: 0.72rem; color: var(--text-muted);">${flex.wins}V ${flex.losses}D (${flex.winRate}% WR)</div>
        </div>
      </div>` : ''}
    </div>
  `;
}

function renderKpiTab() {
  const b = state.summonerBundle;
  if (!b) return;

  const cp = b.corePoolSummary;
  document.getElementById('corePoolSummaryBadge').innerHTML = `
    <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
      <span class="badge badge-emerald mono">Núcleo (Yasuo/Yone/Akali): ${cp.games}G · ${cp.winRate}% WR</span>
      <span class="badge badge-crimson mono">Resto de Picks: ${cp.offPoolGames}G · ${cp.offPoolWinRate}% WR</span>
    </div>
  `;

  // Order core pool: Yasuo (157), Yone (777), Akali (84)
  const orderIds = [157, 777, 84];
  const coreCards = orderIds
    .map(id => b.champDiagnostics.find(c => c.id === id))
    .filter(Boolean);

  document.getElementById('corePoolCards').innerHTML = coreCards.map(c => `
    <article class="pool-card">
      <div class="pool-splash" style="background-image: url('${esc(c.splash)}');">
        <div class="pool-splash-content">
          <div>
            <div style="font-size: 1.15rem; font-weight: 800;">${esc(c.name)}</div>
            <div class="mono" style="font-size: 0.76rem; color: var(--text-muted);">${c.games} Partidas (${c.wins}V - ${c.losses}D)</div>
          </div>
          <div style="text-align: right;">
            <div class="mono" style="font-size: 1.2rem; font-weight: 800; color: ${c.winRate >= 53 ? 'var(--emerald)' : c.winRate >= 50 ? 'var(--gold)' : 'var(--crimson)'};">${c.winRate}% WR</div>
            <div class="mono" style="font-size: 0.74rem; color: var(--cyan);">${c.killsPg} / <span style="color: var(--crimson);">${c.deathsPg}</span> / ${c.assistsPg} (${c.kda} KDA)</div>
          </div>
        </div>
      </div>

      <div class="pool-body">
        <div class="kpi-mini-grid">
          <div class="kpi-cell">
            <div class="kpi-label">CS/min · CS@10</div>
            <div class="kpi-val mono">${c.csPerMin} <span style="font-size:0.72rem;color:var(--text-muted);">(${c.csAt10 ?? '-'})</span></div>
          </div>
          <div class="kpi-cell">
            <div class="kpi-label">Solo Kills / Partida</div>
            <div class="kpi-val mono" style="color: var(--emerald);">${c.soloKillsPg} <span style="font-size:0.7rem;">(${c.soloKillGameRate}%)</span></div>
          </div>
          <div class="kpi-cell">
            <div class="kpi-label">Lane Lead %</div>
            <div class="kpi-val mono">${c.laneLeadRate !== null ? c.laneLeadRate + '%' : '-'}</div>
          </div>
          <div class="kpi-cell">
            <div class="kpi-label">Torres / Daño Est.</div>
            <div class="kpi-val mono">${c.turretKillsPg} <span style="font-size:0.7rem;color:var(--text-muted);">(${(c.turretDmgPg / 1000).toFixed(1)}k)</span></div>
          </div>
          <div class="kpi-cell">
            <div class="kpi-label">DPM · Ratio Dmg/Rec</div>
            <div class="kpi-val mono">${c.dmgPerMin} <span style="font-size:0.7rem;color:var(--text-muted);">(${c.dmgToTakenRatio}×)</span></div>
          </div>
          <div class="kpi-cell" style="border-color: ${c.controlWardsPg < 0.5 ? 'rgba(239,68,68,0.5)' : 'var(--border)'};">
            <div class="kpi-label">Control Wards/p</div>
            <div class="kpi-val mono" style="color: ${c.controlWardsPg < 0.5 ? 'var(--crimson)' : 'var(--emerald)'};">${c.controlWardsPg}</div>
          </div>
        </div>

        <div class="leak-box">
          <div style="font-weight: 700; color: #fca5a5; margin-bottom: 0.2rem;">⚠ Fuga Principal: ${esc(c.leakTitle)}</div>
          <div style="color: var(--text-muted);">${esc(c.leakDiagnosis)}</div>
        </div>

        <div class="target-box">
          <div style="font-weight: 700; color: var(--emerald); margin-bottom: 0.25rem;">🎯 Objetivos Numéricos Accionables:</div>
          <ul style="padding-left: 1.05rem; color: var(--text-main);">
            ${c.targets.map(t => `<li style="margin-bottom: 0.2rem;">${esc(t)}</li>`).join('')}
          </ul>
        </div>
      </div>
    </article>
  `).join('');

  renderRecentMatches();
}

function renderRecentMatches() {
  const matches = state.summonerBundle?.recentMatches || [];
  const listEl = document.getElementById('recentMatchesList');
  if (!matches.length) {
    listEl.innerHTML = `<div style="color: var(--text-muted); font-size: 0.82rem;">No hay partidas recientes disponibles.</div>`;
    return;
  }

  listEl.innerHTML = matches.map((m, idx) => `
    <div class="match-row ${m.isWin ? 'win' : 'lose'}">
      <div class="match-main">
        <div style="display: flex; align-items: center; gap: 0.7rem;">
          <img src="${esc(m.champion.icon)}" onerror="this.onerror=null;this.src='${esc(m.champion.fallbackIcon)}';" style="width: 48px; height: 48px; border-radius: 10px; border: 1px solid var(--border-bright);" alt="${esc(m.champion.name)}" />
          <div>
            <div style="display: flex; align-items: center; gap: 0.4rem;">
              <strong style="color: ${m.isWin ? 'var(--emerald)' : 'var(--crimson)'}; font-size: 0.8rem;">${m.isWin ? 'VICTORIA' : 'DERROTA'}</strong>
              <span class="badge badge-cyan mono">${esc(m.position)}</span>
              <span class="mono" style="font-size: 0.72rem; color: var(--text-muted);">${esc(m.durationFormatted)} · MMR ${esc(m.averageTier)}</span>
            </div>
            <div class="mono" style="font-size: 0.92rem; font-weight: 700; margin-top: 0.15rem;">
              ${m.kills} / <span style="color: var(--crimson);">${m.deaths}</span> / ${m.assists}
              <span style="font-size: 0.75rem; color: var(--text-muted);">(${m.kda} KDA · ${m.cs} CS [${m.csPerMin}/m] · Pinks: ${m.controlWards})</span>
            </div>
          </div>
        </div>

        <div class="item-strip">
          ${m.items.map(it => `<img class="item-icon-sm" src="${esc(it.icon)}" title="${esc(it.name)}" alt="${esc(it.name)}" />`).join('')}
        </div>
      </div>

      <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; margin-top: 0.65rem; padding-top: 0.55rem; border-top: 1px solid rgba(255,255,255,0.06);">
        <div class="mono" style="font-size: 0.73rem; color: var(--text-muted);">
          OP Score: <strong style="color: var(--gold);">${m.opScore}</strong> (#${m.opScoreRank || '-'} de 10) · Daño: ${m.damage.toLocaleString('es-ES')} (${m.damagePerMin}/m) · Obj: ${m.objectives.myDragons}D / ${m.objectives.myBarons}B / ${m.objectives.myTowers}T
        </div>
        <div style="display: flex; gap: 0.4rem;">
          <button class="btn match-timeline-btn" data-idx="${idx}" style="padding: 0.28rem 0.6rem; font-size: 0.73rem;">📈 Ver Curva & 10 Jugadores</button>
          <button class="btn btn-primary match-audit-btn" data-idx="${idx}" style="padding: 0.28rem 0.6rem; font-size: 0.73rem;">🧠 Diagnosticar con Gemini</button>
        </div>
      </div>
    </div>
  `).join('');

  listEl.querySelectorAll('.match-timeline-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      state.selectedTimelineMatchIdx = idx;
      drawMatchTimeline(matches[idx]);
      loadAndRenderMatchDetail(matches[idx]);
    });
  });

  listEl.querySelectorAll('.match-audit-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const m = matches[Number(btn.dataset.idx)];
      switchTab('coach');
      document.getElementById('coachProtocolSelect').value = 'kpi';
      toggleMatchupFields();
      sendCoachQuery({
        protocol: 'kpi',
        champion: ['yasuo', 'yone', 'akali'].includes(m.champion.name.toLowerCase()) ? m.champion.name.toLowerCase() : 'yasuo',
        message: `Audita esta partida clasificatoria reciente con ${m.champion.name} (${m.isWin ? 'VICTORIA' : 'DERROTA'} en ${m.durationFormatted}, Lobby ${m.averageTier}): KDA ${m.kills}/${m.deaths}/${m.assists}, ${m.csPerMin} CS/min, ${m.damagePerMin} DPM, ${m.controlWards} Control Wards, objetos [${m.items.map(i => i.name).join(', ')}].`,
        matchContext: m
      });
    });
  });

  drawMatchTimeline(matches[state.selectedTimelineMatchIdx] || matches[0]);
}

function drawMatchTimeline(match) {
  const canvas = document.getElementById('matchTimelineCanvas');
  if (!canvas || !match) return;
  document.getElementById('timelineChartTitle').textContent =
    `Curva de Tempo Minuto a Minuto · ${match.champion.name} (${match.kills}/${match.deaths}/${match.assists} · ${match.durationFormatted})`;

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(320, rect.width || 520);
  const h = 205;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pts = match.timeline || [];
  if (!pts.length) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Sin puntos de línea temporal disponibles para esta partida.', 16, 95);
    return;
  }

  const pad = { l: 38, r: 18, t: 18, b: 28 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const minY = 0;
  const maxY = 10;

  // Grid & 5.0 neutral benchmark
  for (const val of [2, 4, 5, 6, 8, 10]) {
    const y = pad.t + ph - ((val - minY) / (maxY - minY)) * ph;
    ctx.strokeStyle = val === 5 ? 'rgba(245, 158, 11, 0.45)' : 'rgba(148, 163, 184, 0.12)';
    ctx.setLineDash(val === 5 ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = val === 5 ? '#fbbf24' : '#64748b';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.fillText(val.toFixed(1), 6, y + 3);
  }

  const maxMin = Math.max(...pts.map(p => p.minute), 15);
  const coords = pts.map(p => ({
    x: pad.l + (p.minute / maxMin) * pw,
    y: pad.t + ph - ((p.score - minY) / (maxY - minY)) * ph,
    min: p.minute,
    score: p.score
  }));

  // Area fill
  ctx.beginPath();
  ctx.moveTo(coords[0].x, pad.t + ph);
  coords.forEach(c => ctx.lineTo(c.x, c.y));
  ctx.lineTo(coords[coords.length - 1].x, pad.t + ph);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + ph);
  grad.addColorStop(0, match.isWin ? 'rgba(52, 211, 153, 0.28)' : 'rgba(56, 189, 248, 0.24)');
  grad.addColorStop(1, 'rgba(6, 9, 18, 0.02)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  coords.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
  ctx.strokeStyle = match.isWin ? '#34d399' : '#38bdf8';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Minute 14 laning phase divider
  if (maxMin >= 14) {
    const x14 = pad.l + (14 / maxMin) * pw;
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.5)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x14, pad.t);
    ctx.lineTo(x14, pad.t + ph);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fb7185';
    ctx.fillText('Min 14 (Fin Línea)', x14 + 4, pad.t + 11);
  }

  // X labels
  ctx.fillStyle = '#94a3b8';
  for (let m = 5; m <= maxMin; m += 5) {
    const x = pad.l + (m / maxMin) * pw;
    ctx.fillText(`${m}m`, x - 8, h - 8);
  }
}

async function loadAndRenderMatchDetail(match) {
  const box = document.getElementById('matchDetailContainer');
  box.innerHTML = `<div style="font-size: 0.78rem; color: var(--text-muted);">Cargando telemetría de los 10 jugadores desde OP.GG...</div>`;
  try {
    const riotId = document.getElementById('riotIdInput').value.trim() || 'MAVA#NKP';
    const region = document.getElementById('regionSelect').value || 'euw';
    const url = `/api/match-detail?gameId=${encodeURIComponent(match.id)}&createdAt=${encodeURIComponent(match.createdAt)}&region=${encodeURIComponent(region)}&riotId=${encodeURIComponent(riotId)}`;
    const det = await fetch(url).then(r => r.json());
    if (det.error) throw new Error(det.error);

    const myTeamKey = det.participants.find(p => p.isTarget)?.teamKey || 'BLUE';
    const enemies = det.participants.filter(p => p.teamKey !== myTeamKey);

    box.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
        <strong style="font-size: 0.8rem;">Marcador Completo de los 10 Jugadores</strong>
        <button id="importEnemiesFromMatchBtn" class="btn btn-gold" style="padding: 0.25rem 0.6rem; font-size: 0.72rem;">⚔️ Enviar 5 Rivales al Optimizador 5v5</button>
      </div>
      <div class="tactical-table-wrap">
        <table class="tactical-table">
          <thead>
            <tr><th>Jugador / Campeón</th><th>Rol</th><th>KDA</th><th>CS/m</th><th>Daño</th><th>Builds</th></tr>
          </thead>
          <tbody>
            ${det.participants.map(p => `
              <tr style="${p.isTarget ? 'background: rgba(56, 189, 248, 0.12);' : ''}">
                <td>
                  <div style="display: flex; align-items: center; gap: 0.45rem;">
                    <img src="${esc(p.champion.icon)}" onerror="this.onerror=null;this.src='${esc(p.champion.fallbackIcon)}';" style="width: 26px; height: 26px; border-radius: 5px;" />
                    <div>
                      <div style="font-weight: 700; font-size: 0.75rem;">${esc(p.champion.name)}</div>
                      <div style="font-size: 0.66rem; color: var(--text-muted);">${esc(p.riotId)}</div>
                    </div>
                  </div>
                </td>
                <td class="mono" style="font-size: 0.72rem;">${esc(p.position)}</td>
                <td class="mono" style="font-size: 0.74rem;">${p.kills}/${p.deaths}/${p.assists}</td>
                <td class="mono" style="font-size: 0.74rem;">${p.csPerMin}</td>
                <td class="mono" style="font-size: 0.74rem;">${p.damage.toLocaleString('es-ES')}</td>
                <td>
                  <div style="display: flex; gap: 2px;">
                    ${p.items.slice(0, 6).map(it => `<img src="${esc(it.icon)}" title="${esc(it.name)}" style="width: 22px; height: 22px; border-radius: 4px;" />`).join('')}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('importEnemiesFromMatchBtn')?.addEventListener('click', () => {
      if (enemies.length === 5) {
        const roles = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];
        state.enemyComp = enemies.map((e, i) => ({
          role: e.position || roles[i],
          name: e.champion.name,
          ddKey: e.champion.ddKey,
          id: e.champion.id,
          icon: e.champion.icon
        }));
        switchTab('optimizer');
        renderOptimizerTab();
      }
    });
  } catch (err) {
    box.innerHTML = `<div style="font-size: 0.76rem; color: var(--crimson);">No se pudo expandir el detalle: ${esc(err.message)}</div>`;
  }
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
    const res = await fetch('/api/coach', {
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
        summonerContext: state.summonerBundle,
        matchContext: override?.matchContext || null
      })
    }).then(r => r.json());

    if (res.error) throw new Error(res.error);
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
  if (tabId === 'kpis' && state.summonerBundle?.recentMatches?.length) {
    setTimeout(() => drawMatchTimeline(state.summonerBundle.recentMatches[state.selectedTimelineMatchIdx] || state.summonerBundle.recentMatches[0]), 30);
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

  // CSV Audit button
  document.getElementById('runCsvAuditBtn').addEventListener('click', () => {
    const txt = document.getElementById('csvAuditInput').value.trim();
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

async function pollLiveLolClient() {
  try {
    const riotId = document.getElementById('riotIdInput')?.value.trim() || 'MAVA#NKP';
    const region = document.getElementById('regionSelect')?.value || 'euw';
    const data = await fetch(`/api/live/state?riotId=${encodeURIComponent(riotId)}&region=${encodeURIComponent(region)}`).then(r => r.json());
    if (!data?.client) return;

    state.liveDraft.lcuClient = data.client;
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
        if (lobbyScoutUiState.visible) fetchAndRenderLiveLobbyScout(false);
      } else {
        lbl.textContent = 'LoL: Conectado';
      }

      if (data.client.phase === 'ChampSelect' && data.client.champSelect && document.getElementById('autoSyncLcuCheck')?.checked) {
        const cs = data.client.champSelect;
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
          myPickCompleted: Boolean(cs.myPickCompleted)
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
        renderLiveDraftBoard();
        renderLiveEvaluationOutput();
        handleLiveMayhemClientUpdate(data.client);
      } else if (data.evaluation?.liveInGameAdvice) {
        const ig = data.evaluation.liveInGameAdvice;
        if (document.getElementById('autoSyncLcuCheck')?.checked) {
          const igDdKey = String(ig.championName || '').replace(/[^A-Za-z]/g, '');
          const igHit = state.staticData?.allChampions.find(c => c.ddKey.toLowerCase() === igDdKey.toLowerCase());
          state.liveDraft.myPick = {
            championId: igHit?.id || 0,
            name: igHit?.name || ig.championName || '',
            ddKey: igHit?.ddKey || igDdKey,
            icon: igHit?.icon || '',
            isHovered: false,
            isMyTurnNow: false,
            myPickCompleted: true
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
        if (badge) {
          badge.classList.add('live-active');
          badge.textContent = `● EN PARTIDA · ${ig.championName} (${ig.gameTimeFormatted})`;
        }
        renderInGameBanner(ig);
        handleLiveMayhemClientUpdate(data.client);
      } else {
        handleLiveMayhemClientUpdate(data.client);
        if (badge) {
          badge.classList.remove('live-active');
          badge.textContent = 'SIMULADOR';
        }
        if (inGameEl) {
          inGameEl.hidden = true;
        }
      }
    } else {
      handleLiveMayhemClientUpdate(null);
      dot.classList.remove('online');
      lbl.textContent = 'LoL: Cerrado';
      if (badge) {
        badge.classList.remove('live-active');
        badge.textContent = 'SIMULADOR';
      }
      if (inGameEl) inGameEl.hidden = true;
    }
  } catch { /* ignore transient poll errors */ }
}

function renderInGameBanner(ig) {
  const el = document.getElementById('liveInGameBanner');
  if (!el) return;
  el.hidden = false;
  const pct = ig.nextCoreItem?.gold
    ? Math.min(100, Math.round((ig.currentGold / ig.nextCoreItem.gold) * 100))
    : 100;

  el.innerHTML = `
    <div class="ingame-banner">
      <div style="min-width: 220px; flex: 1;">
        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
          <span class="badge badge-emerald mono">EN PARTIDA ${esc(ig.gameTimeFormatted)}</span>
          <strong style="font-size: 0.88rem;">${esc(ig.championName)} Nv.${ig.level}</strong>
          <span class="mono" style="color: var(--gold); font-weight: 800;">${ig.currentGold}G</span>
          <span class="mono" style="font-size: 0.72rem; color: var(--text-muted);">${ig.kills}/${ig.deaths}/${ig.assists} · ${ig.csPerMin} CS/m</span>
        </div>
        <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 3px;">${esc(ig.kpiAlert)}</div>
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
  `;
}

async function runLiveDraftEvaluation() {
  if (!state.staticData) return;
  const ld = state.liveDraft;
  const riotId = document.getElementById('riotIdInput')?.value.trim() || 'MAVA#NKP';
  const region = document.getElementById('regionSelect')?.value || 'euw';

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
      autoPredictRoles: ld.autoPredictRoles,
      riotId,
      region,
      summonerContext: state.summonerBundle
    })
  }).then(r => r.json());

  if (ld.autoPredictRoles && Array.isArray(ev?.context?.predictedEnemies) && ev.context.predictedEnemies.length === 5) {
    ld.enemies = ev.context.predictedEnemies;
  }
  ld.isBlindPick = Boolean(ev?.context?.isBlindPick);
  ld.evaluation = ev;
  renderLiveDraftBoard();
  renderLiveEvaluationOutput();
}

function openLivePickerForTarget() {
  const ld = state.liveDraft;
  const panel = document.getElementById('livePickerPanel');
  const labelEl = document.getElementById('liveActiveSlotLabel');
  const searchEl = document.getElementById('liveChampSearch');
  if (!panel) return;

  const grpName = ld.activeTarget.group === 'myPick'
    ? `TU PICK ACTUAL (${ld.position})`
    : ld.activeTarget.group === 'allies'
      ? `ALIADO ${ld.allies[ld.activeTarget.index]?.role || ''}`
      : ld.activeTarget.group === 'bans'
        ? `BAN #${ld.activeTarget.index + 1}`
        : `RIVAL ${ld.enemies[ld.activeTarget.index]?.role || ''}`;
  if (labelEl) labelEl.textContent = grpName;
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
    el.addEventListener('click', () => {
      const picked = {
        name: el.dataset.name,
        ddKey: el.dataset.dd,
        id: Number(el.dataset.id),
        icon: el.dataset.icon
      };
      const { group, index } = ld.activeTarget;
      if (group === 'myPick') {
        ld.myPick = {
          championId: picked.id,
          name: picked.name,
          ddKey: picked.ddKey,
          icon: picked.icon,
          isHovered: true,
          isMyTurnNow: false,
          myPickCompleted: false
        };
        const poolKey = ['yasuo', 'yone', 'akali'].find(k => k === picked.ddKey.toLowerCase());
        if (poolKey) ld.selectedLoadoutKey = poolKey;
      } else if (group === 'allies' && ld.allies[index]) {
        ld.allies[index] = { ...ld.allies[index], ...picked };
      } else if (group === 'bans') {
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
      const panel = document.getElementById('livePickerPanel');
      if (panel) panel.hidden = true;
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

async function importAllToClient(buildObj, ddKey) {
  const lines = [];

  try {
    const res = await fetch('/api/live/import-build', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemSet: buildObj.itemSetJson, champDdKey: ddKey })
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
      : 'Haz hover en el Cliente de LoL o haz clic en el slot «TÚ» de la izquierda para simular tu campeón';
    const pickImg = hasCurPick ? (curPick.icon || ev.bestPick.portrait) : ev.bestPick.portrait;

    pickBannerEl.innerHTML = `
      <div class="current-pick-banner ${bannerClass}">
        <div style="display: flex; align-items: center; gap: 9px; min-width: 0;">
          <img src="${esc(pickImg)}" style="width: 36px; height: 36px; border-radius: 8px; border: 1.5px solid ${curPick.myPickCompleted ? 'var(--emerald)' : 'var(--cyan)'}; flex-shrink: 0;" alt="${esc(curPick.name || ev.bestPick.name)}" />
          <div style="min-width: 0;">
            <div style="font-size: 0.82rem; font-weight: 800; color: ${curPick.myPickCompleted ? 'var(--emerald)' : hasCurPick ? 'var(--cyan)' : 'var(--text-main)'};">${esc(pickTitle)}</div>
            <div style="font-size: 0.7rem; color: var(--text-muted);">${esc(pickSub)}</div>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
          ${ctx.teamsCompleted
            ? `<span class="badge badge-emerald mono">✓ EQUIPOS COMPLETOS (5v5) · VEREDICTO FINAL</span>`
            : `<span class="badge badge-gold mono">Draft ${ctx.alliesCount + 1}/5 vs ${ctx.enemiesCount}/5 · 3 Builds</span>`}
        </div>
      </div>
    `;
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
      </div>
    `;
  }).join('');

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
      renderLiveDraftBoard();
      renderLiveEvaluationOutput();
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
      state.liveDraft.buildMode = btn.dataset.buildmode;
      state.liveDraft.toast = null;
      renderLiveEvaluationOutput();
    });
  });

  document.getElementById('importAllClientBtn')?.addEventListener('click', () => importAllToClient(activeB, c.ddKey));

  document.getElementById('importBuildClientBtn')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/live/import-build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemSet: activeB.itemSetJson, champDdKey: c.ddKey })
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
    csX: 1550,
    csY: 31,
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
  setChk('ovLoadingScoutCheck', cfg.showLoadingScout !== false);

  setVal('ovCsXRange', cfg.csX ?? 1550);
  setVal('ovCsYRange', cfg.csY ?? 31);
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

  setTxt('ovCsXLbl', `${cfg.csX ?? 1550}px`);
  setTxt('ovCsYLbl', `${cfg.csY ?? 31}px`);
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
  const enemy = document.getElementById('ovSimEnemy')?.value || 'Jax';
  const lvl = Number(document.getElementById('ovSimLevel')?.value || 3);
  const timeSec = Number(document.getElementById('ovSimTime')?.value || 185);
  const goldDiff = Number(document.getElementById('ovSimGoldRange')?.value || 620);
  const cs = Number(document.getElementById('ovSimCsRange')?.value || 24);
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
        position: 'MID',
        gameTimeSec: timeSec,
        cs,
        level: lvl,
        spent: getSpentForSimLevel(champ, enemy, lvl),
        goldDiff,
        wardScore: 0,
        enemyJunglerName: 'LeeSin'
      })
    });
    const st = await fetch('/api/overlays/state').then(r => r.json());
    const hudEl = document.getElementById('ovHudSyncStatus');
    if (hudEl && st?.hudConfig) {
      const hc = st.hudConfig;
      const wm = hc.windowMode === 2 ? 'Sin bordes' : hc.windowMode === 1 ? 'Ventana' : 'Pantalla completa';
      hudEl.textContent = `HUD LoL: ${hc.width}×${hc.height} · GlobalScale ${Math.round((hc.globalScale ?? 0) * 100)}% · ${wm}${hc.mirroredScoreboard ? ' · Espejo ON' : ''}`;
    }
    renderInlineOverlayStage(st, tabHeld);
  } catch { /* ignore */ }
}

function renderScoutTeamCards(players, isEnemy) {
  return (players || []).map(p => {
    const premadeCls = p.groupColor && p.groupColor !== 'none' ? `premade-${p.groupColor}` : '';
    const profColor = (p.proficiencyTone === 'otp' || p.proficiencyTone === 'main') ? 'var(--emerald)'
      : (p.proficiencyTone === 'first' || p.proficiencyTone === 'bad') ? 'var(--crimson)'
      : 'var(--gold)';
    return `
      <div class="scout-card ${isEnemy ? 'is-enemy' : ''} ${premadeCls}">
        <div style="display: flex; align-items: center; gap: 6px;">
          ${p.championIcon ? `<img src="${esc(p.championIcon)}" style="width: 26px; height: 26px; border-radius: 6px;" alt="${esc(p.championName)}" />` : ''}
          <div style="min-width: 0; flex: 1;">
            <div style="font-size: 0.74rem; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${esc(p.riotId || p.championName)}</div>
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

const lobbyScoutUiState = { visible: false, data: null };

async function fetchAndRenderLiveLobbyScout(autoShow = false) {
  const panel = document.getElementById('liveLoadingScoutPanel');
  if (!panel) return;
  try {
    let res = await fetch('/api/live/lobby-scout').then(r => r.json());
    if (!res?.scout) {
      const myChamp = state.liveDraft.myPick?.ddKey || 'Yasuo';
      res = await fetch(`/api/live/lobby-scout?sim=1&champion=${encodeURIComponent(myChamp)}`).then(r => r.json());
    }
    lobbyScoutUiState.data = res?.scout || null;
    if (autoShow) lobbyScoutUiState.visible = true;
    if (!lobbyScoutUiState.visible || !lobbyScoutUiState.data) {
      panel.hidden = true;
      return;
    }
    const sc = lobbyScoutUiState.data;
    panel.hidden = false;
    panel.innerHTML = `
      <div class="section-head" style="margin-bottom: 8px;">
        <div>
          <div class="section-title">🔎 Scouting OP.GG del Lobby (${sc.loadedCount}/${sc.totalCount})${sc.isSimulated ? ' · MODO DEMO (Sin partida activa)' : ''}</div>
          <div class="section-sub">Dúos/Tríos, OTP/Main/1.ª Vez, uso de App OP.GG, Fortalezas (verde) y Debilidades (rojo) — También visible en Pantalla de Carga con TAB</div>
        </div>
        <button id="closeLobbyScoutPanelBtn" class="btn btn-xs">✕ Cerrar</button>
      </div>
      <div class="mono" style="font-size: 0.68rem; color: var(--cyan); font-weight: 800; margin-bottom: 4px;">TU EQUIPO (FILA SUPERIOR EN PANTALLA DE CARGA)</div>
      <div class="scout-team-grid" style="margin-bottom: 8px;">${renderScoutTeamCards(sc.allies, false)}</div>
      <div class="mono" style="font-size: 0.68rem; color: var(--crimson); font-weight: 800; margin-bottom: 4px;">EQUIPO RIVAL (FILA INFERIOR EN PANTALLA DE CARGA)</div>
      <div class="scout-team-grid">${renderScoutTeamCards(sc.enemies, true)}</div>
    `;
    document.getElementById('closeLobbyScoutPanelBtn')?.addEventListener('click', () => {
      lobbyScoutUiState.visible = false;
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
    box.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <span class="badge badge-cyan mono">PANTALLA DE CARGA · OVERLAYS DE PARTIDA OCULTOS</span>
        <span class="mono" style="font-size: 0.7rem; color: var(--text-muted);">${tabHeld ? 'TAB pulsado: 10 Tarjetas OP.GG visibles' : 'Sin TAB: Solo píldora de estado'}</span>
      </div>
      ${tabHeld ? `
        <div class="mono" style="font-size: 0.66rem; color: var(--cyan); font-weight: 800;">ALIADOS (FILA SUPERIOR)</div>
        <div class="scout-team-grid">${renderScoutTeamCards(sc.allies, false)}</div>
        <div class="mono" style="font-size: 0.66rem; color: var(--crimson); font-weight: 800;">RIVALES (FILA INFERIOR)</div>
        <div class="scout-team-grid">${renderScoutTeamCards(sc.enemies, true)}</div>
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
        <div style="padding: 4px 9px; border-radius: 7px; background: rgba(6, 9, 18, 0.86); border: 1px solid ${cs.status === 'ahead' ? '#34d399' : cs.status === 'behind' ? '#fb7185' : '#38bdf8'}; font-size: 0.74rem;" class="mono">
          <strong style="color: var(--cyan);">${esc(cs.benchmarkLabel)}</strong> · ${cs.myCsPerMin.toFixed(1)}/m (${csDiffTxt} CS)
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
  `;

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
  document.getElementById('ovLoadingScoutCheck')?.addEventListener('change', e => pushOverlayConfig({ showLoadingScout: e.target.checked }));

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
      csX: 1550,
      csY: 31,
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

  ['ovSimChamp', 'ovSimEnemy', 'ovSimLevel', 'ovSimTime', 'ovSimGoldRange', 'ovSimCsRange', 'ovSimTabCheck'].forEach(id => {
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
