const root = document.getElementById('ovRoot');

let isDragging = false;
let lastRenderedHtml = '';
let lastRenderedEditMode = false;
let hasActiveCdTimers = false;

function clearOverlayDom() {
  hasActiveCdTimers = false;
  if (lastRenderedHtml !== '') {
    lastRenderedHtml = '';
    lastRenderedEditMode = false;
    root.innerHTML = '';
  }
}

function commitOverlayHtml(nextHtml, editMode) {
  const em = Boolean(editMode);
  if (nextHtml === lastRenderedHtml && em === lastRenderedEditMode) return false;
  lastRenderedHtml = nextHtml;
  lastRenderedEditMode = em;
  hasActiveCdTimers = /data-cd-exp="[1-9]/.test(nextHtml);
  root.innerHTML = nextHtml;
  return true;
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function fmtGold(n) {
  const v = Math.round(Math.abs(Number(n || 0)));
  if (v >= 10000) return `${(v / 1000).toFixed(1)}k`;
  return String(v);
}

function fmtCd(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  }
  return `${s}s`;
}

function attachDrag(el, onCommit) {
  if (!el) return;
  el.addEventListener('mousedown', ev => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    isDragging = true;
    const startX = ev.clientX;
    const startY = ev.clientY;
    const rect = el.getBoundingClientRect();
    const origLeft = rect.left;
    const origTop = rect.top;
    const baseTransform = el.style.transform || '';
    const isCenteredX = baseTransform.includes('translateX(-50%)');
    const origCssLeft = el.style.left;
    const origCssTop = el.style.top;
    const origCssBottom = el.style.bottom;

    const onMove = mv => {
      const dx = mv.clientX - startX;
      const dy = mv.clientY - startY;
      if (isCenteredX) {
        el.style.left = `calc(${origCssLeft.replace(/^calc\(|\)$/g, '')} + ${Math.round(dx)}px)`;
        if (origCssBottom && origCssBottom !== 'auto') {
          el.style.bottom = `${Math.max(0, parseFloat(origCssBottom) - Math.round(dy))}px`;
        } else {
          el.style.top = `${Math.round(parseFloat(origCssTop) + dy)}px`;
        }
      } else {
        el.style.left = `${Math.round(origLeft + dx)}px`;
        el.style.top = `${Math.round(origTop + dy)}px`;
        el.style.bottom = 'auto';
        el.style.right = 'auto';
        el.style.transform = 'none';
      }
    };

    const onUp = async up => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      isDragging = false;
      const dx = up.clientX - startX;
      const dy = up.clientY - startY;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        await onCommit({
          newLeft: Math.round(origLeft + dx),
          newTop: Math.round(origTop + dy),
          dx: Math.round(dx),
          dy: Math.round(dy)
        });
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });
}

function tierCssClass(tier = 'B') {
  const t = String(tier || 'B').toUpperCase();
  if (t === 'S+') return 'tier-splus';
  if (t === 'S') return 'tier-s';
  if (t === 'A') return 'tier-a';
  if (t === 'B') return 'tier-b';
  if (t === 'C') return 'tier-c';
  return 'tier-d';
}

function renderLoadingPlayerCard(p, colIdx, colStep, isEnemy) {
  const centerX = 790 + (colIdx - 2) * colStep;
  const premadeCls = p.groupColor && p.groupColor !== 'none' ? `premade-${p.groupColor}` : '';
  const meCls = p.isMe ? 'me-card' : '';
  const profCls = `prof-${p.proficiencyTone || 'low'}`;
  const champStatsTxt = p.champGames > 0
    ? `${p.champGames}G${p.champWinRate !== null ? ` · ${p.champWinRate}%` : ''}`
    : '';

  return `
    <div class="ov-loading-card ${isEnemy ? 'enemy-card' : ''} ${meCls} ${premadeCls}" style="left: ${centerX}px;">
      <div class="lc-head">
        ${p.championIcon ? `<img class="lc-champ-ico" src="${esc(p.championIcon)}" alt="${esc(p.championName)}" />` : ''}
        <div class="lc-id-wrap">
          <div class="lc-riotid ${p.creator ? (p.creator.isPro ? 'is-pro' : 'is-streamer') : ''}">${esc(p.riotId || p.championName)}</div>
          <div class="lc-rank-row num">
            <span>${esc(p.rankText || 'OP.GG')}</span>
            ${champStatsTxt ? `<span>· ${esc(champStatsTxt)}</span>` : ''}
          </div>
        </div>
        ${p.isMe ? `<span class="lc-me-pill num">TÚ</span>` : ''}
        ${p.position ? `<span class="lc-pos-pill num">${esc(p.position)}</span>` : ''}
        <span class="lc-opgg-pill num">OP.GG</span>
      </div>

      <div class="lc-badges-row">
        ${p.creator ? `<span class="lc-creator-pill ${p.creator.isPro ? 'is-pro' : 'is-streamer'}">${p.creator.isPro ? '🏆' : '📺'} ${esc(p.creator.name)} · ${esc(p.creator.roleBadge)}</span>` : ''}
        <span class="lc-pill ${profCls}">${esc(p.proficiencyBadge || '')}</span>
        ${p.groupBadge ? `<span class="lc-pill ${premadeCls}">${esc(p.groupBadge)}</span>` : ''}
        ${p.appTag ? `<span class="lc-pill app-tag">${esc(p.appTag)}</span>` : ''}
      </div>

      <div class="lc-playstyle">${esc(p.playstyle || '')}</div>

      ${(p.strengths?.length || p.weaknesses?.length) ? `
        <div class="lc-traits-list">
          ${(p.strengths || []).map(s => `<span class="trait-green">${esc(s)}</span>`).join('')}
          ${(p.weaknesses || []).map(w => `<span class="trait-red">${esc(w)}</span>`).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

function renderOverlay(payload) {
  if (isDragging) return;
  if (!payload || !payload.state || !payload.config) {
    clearOverlayDom();
    return;
  }

  const { state, config, tabHeld, editMode } = payload;
  const hasRecUi = Boolean(state.recorder?.recording || state.recorder?.toast);
  const hasYtmUi = Boolean(state.ytm?.showOnOverlay && state.ytm?.title);
  if (!config.enabled || (!state.inGame && !state.isLoadingScreen && !state.isPreview && !editMode && !hasRecUi && !hasYtmUi)) {
    clearOverlayDom();
    return;
  }

  root.classList.toggle('edit-mode', Boolean(editMode));
  root.style.opacity = String(config.opacity ?? 0.95);

  const parts = [];
  const winW = window.innerWidth || state.hudConfig?.width || 1920;
  const winH = window.innerHeight || state.hudConfig?.height || 1080;
  const resScale = winH / 1080;
  const xScale = (config.autoHudSync !== false) ? (winW / 1920) : 1;
  const autoSync = config.autoHudSync !== false;
  const isTabActive = Boolean(tabHeld || state.previewTabHeld || editMode);

  if (editMode) {
    parts.push(`
      <div class="edit-toolbar">
        <span>✋ Arrastra CS, TAB, Q/W/E/R, Badges Mayhem o Filas de Pantalla de Carga adonde quieras</span>
        <button id="ovSaveLockBtn" class="edit-save-btn">🔒 Guardar y Bloquear</button>
      </div>
    `);
  }

  // LOADING SCREEN MODE: NEVER show in-game overlays (CS, Jungle Ward, Skill Level-Up, Mayhem)!
  if (state.isLoadingScreen || state.previewLoadingSim) {
    const scout = state.loadingScout;
    if (config.showLoadingScout !== false && scout) {
      const sideText = scout.myTeamSide === 'RED' ? 'Eres Rojo (Fila Inferior)' : 'Eres Azul (Fila Superior)';
      if (!isTabActive) {
        const progress = scout.done ? '10/10 OP.GG' : `${scout.loadedCount || 0}/${scout.totalCount || 10} OP.GG`;
        parts.push(`
          <div class="ov-loading-hint-pill num">
            <span>🔍 SCOUTING ${esc(progress)}</span>
            <span style="color: ${scout.myTeamSide === 'RED' ? '#fca5a5' : '#7dd3fc'};">· ${esc(sideText)}</span>
            <span style="color: #7dd3fc;">· Mantén TAB o pulsa O</span>
          </div>
        `);
      } else {
        const lScale = Number((Number(config.loadingScale ?? 1.0) * (autoSync ? resScale : 1)).toFixed(3));
        const topY = Math.round(Number(config.loadingTopRowY ?? 195) * (autoSync ? resScale : 1));
        const botY = Math.round(Number(config.loadingBottomRowY ?? 695) * (autoSync ? resScale : 1));
        const colStep = Number(config.loadingColStepPx ?? 316);
        const offX = Number(config.loadingOffsetX ?? 0);

        // BLUE TEAM (ORDER) is ALWAYS Top Row in LoL Loading Screen; RED TEAM (CHAOS) is ALWAYS Bottom Row!
        const isRed = scout.myTeamSide === 'RED';
        const topTeam = (scout.topTeam || (isRed ? scout.enemies : scout.allies) || []).slice(0, 5);
        const bottomTeam = (scout.bottomTeam || (isRed ? scout.allies : scout.enemies) || []).slice(0, 5);

        parts.push(`
          <div id="ovLoadingTopRow" class="ov-loading-row ov-draggable" style="top: ${topY}px; left: calc(50% + ${offX}px); transform: translateX(-50%) scale(${lScale});">
            ${editMode ? `<div class="ov-loading-row-tag">🔵 EQUIPO AZUL (FILA SUPERIOR) · ${isRed ? 'RIVALES' : 'TU EQUIPO'}</div>` : ''}
            ${topTeam.map((p, idx) => renderLoadingPlayerCard(p, idx, colStep, !p.isAlly)).join('')}
          </div>
          <div id="ovLoadingBottomRow" class="ov-loading-row ov-draggable" style="top: ${botY}px; left: calc(50% + ${offX}px); transform: translateX(-50%) scale(${lScale});">
            ${editMode ? `<div class="ov-loading-row-tag">🔴 EQUIPO ROJO (FILA INFERIOR) · ${isRed ? 'TU EQUIPO' : 'RIVALES'}</div>` : ''}
            ${bottomTeam.map((p, idx) => renderLoadingPlayerCard(p, idx, colStep, !p.isAlly)).join('')}
          </div>
        `);
      }
    }

    if (!commitOverlayHtml(parts.join(''), editMode)) return;
    if (editMode) {
      document.getElementById('ovSaveLockBtn')?.addEventListener('click', () => {
        window.mavaOverlay?.exitEditMode();
      });
      attachDrag(document.getElementById('ovLoadingTopRow'), async ({ dx, dy }) => {
        await window.mavaOverlay?.savePositions({
          loadingTopRowY: Math.max(40, Number(config.loadingTopRowY ?? 195) + Math.round(dy / resScale)),
          loadingOffsetX: Number(config.loadingOffsetX ?? 0) + dx
        });
      });
      attachDrag(document.getElementById('ovLoadingBottomRow'), async ({ dx, dy }) => {
        await window.mavaOverlay?.savePositions({
          loadingBottomRowY: Math.max(200, Number(config.loadingBottomRowY ?? 690) + Math.round(dy / resScale)),
          loadingOffsetX: Number(config.loadingOffsetX ?? 0) + dx
        });
      });
    }
    return;
  }

  // 1. Matchup + Role + Exact Minute + League CS/min Benchmark (Summoner's Rift)
  if (config.showCsBenchmark !== false && (state.csBenchmark || editMode) && !state.mayhem?.activeMode) {
    const cs = state.csBenchmark || {
      leagueShort: 'DIA',
      roleLabel: 'Mid',
      matchupTag: 'vs Orianna (Poke)',
      matchupSeverity: 'hard',
      phaseLabel: 'Línea',
      cs: 76,
      myCsPerMin: 7.6,
      expectedCsPerMin: 7.0,
      expectedCsNow: 70,
      csDiff: 6,
      status: 'ahead',
      verdictLabel: 'BUEN FARM',
      vsEnemyCsDiff: 8
    };
    const diffTxt = cs.csDiff >= 0 ? `+${cs.csDiff}` : `${cs.csDiff}`;
    const rawCsX = Number(config.csX ?? 1260);
    const rawCsY = Number(config.csY ?? 12);
    const csX = Math.max(8, Math.min(Math.max(8, winW - 310), Math.round(rawCsX * xScale)));
    const csY = Math.max(6, Math.min(Math.max(6, winH - 64), Math.round(rawCsY * (autoSync ? resScale : 1))));
    const rivalHtml = cs.vsEnemyCsDiff !== null && cs.vsEnemyCsDiff !== undefined
      ? `<span class="cs-rival num ${cs.vsEnemyCsDiff >= 0 ? 'ahead' : 'behind'}">vs Rival ${cs.vsEnemyCsDiff >= 0 ? '+' : ''}${cs.vsEnemyCsDiff}</span>`
      : '';
    parts.push(`
      <div id="ovCsWidget" class="ov-cs-pill ov-draggable ${cs.status}" style="left: ${csX}px; top: ${csY}px;">
        <div class="cs-top-row">
          <span class="cs-league-badge num">${esc(cs.leagueShort || 'DIA')} · ${esc(cs.roleLabel || 'Mid')}</span>
          <span class="cs-tag ${esc(cs.matchupSeverity || 'neutral')}">${esc(cs.matchupTag || cs.benchmarkLabel)}</span>
          <span class="cs-phase-tag num">${esc(cs.phaseLabel || '')}</span>
        </div>
        <div class="cs-bot-row">
          <span class="cs-val num">${Number(cs.cs || 0)} CS · ${Number(cs.myCsPerMin || 0).toFixed(1)}/m</span>
          <span class="cs-meta num">Meta ${Number(cs.expectedCsPerMin ?? cs.diamondCsPerMin ?? 0).toFixed(1)}/m (${Number(cs.expectedCsNow || 0)})</span>
          <span class="cs-diff ${cs.status} num">${diffTxt} · ${esc(cs.verdictLabel || 'RITMO')}</span>
          ${rivalHtml}
        </div>
      </div>
    `);
  }

  // 2. Jungle Rotation Ward Alert (hidden in ARAM Mayhem)
  if (config.showJungleWard && !state.mayhem?.activeMode && (state.wardAdvisor?.active || editMode)) {
    const w = state.wardAdvisor?.active
      ? state.wardAdvisor
      : { title: '⚠️ WARDEA · Jungla Rotación #1 (~3:00)', message: 'Pon ward en río / picuchillos si no viste al jungla.' };
    const wardX = config.wardX;
    const wardY = Number(config.wardY ?? 52);
    const posStyle = typeof wardX === 'number'
      ? `left: ${wardX}px; top: ${wardY}px;`
      : `left: 50%; top: ${wardY}px; transform: translateX(-50%);`;
    parts.push(`
      <div id="ovWardWidget" class="ov-ward-alert ov-draggable" style="${posStyle}">
        <div class="ward-ico">👁</div>
        <div>
          <div class="ward-title">${esc(w.title)}</div>
          <div class="ward-sub">${esc(w.message)}</div>
        </div>
      </div>
    `);
  }

  // 3. TAB Gold Diff (Exact Inventory Item Gold + Resolution/Window-Locked HUD Match; TAB does NOT scale with GlobalScale)
  const gs = Number(state.hudConfig?.globalScale ?? 0);
  const mirrored = Boolean(state.hudConfig?.mirroredScoreboard);

  if (config.showTabGold && isTabActive && state.tabGold) {
    const g = state.tabGold;
    const tabScale = Number((Number(config.tabScaleFactor ?? 1.0) * (autoSync ? resScale : 1)).toFixed(3));
    const firstRowOffset = Number(config.tabFirstRowOffsetPx ?? 95);
    const rowGap = Number(config.tabRowHeightPx ?? 66);
    const baseTabTop = Math.round(Number(config.tabTopPx ?? 268) * (autoSync ? resScale : 1));
    const tabOffsetX = Number(config.tabOffsetX ?? 0);
    const teamEven = g.teamDirection === 'even' || (g.teamAbsDiff ?? g.absDiff) === 0;
    const teamAhead = g.teamDirection === 'me';
    // If MirroredScoreboard=1, allies are on the RIGHT side in LoL
    const leftVal = mirrored ? g.enemyTeamGold : g.myTeamGold;
    const rightVal = mirrored ? g.myTeamGold : g.enemyTeamGold;
    const leftLeading = !teamEven && (mirrored ? !teamAhead : teamAhead);
    const rightLeading = !teamEven && !leftLeading;
    const teamChev = teamEven ? '◆' : (leftLeading ? '◀◀' : '▶▶');
    const teamColorCls = teamEven ? 'blue' : (teamAhead ? 'green' : 'red');
    const teamNumCls = teamEven ? 'blue' : (teamAhead ? 'ahead' : 'behind');
    const rows = Array.isArray(g.rows) ? g.rows : [];

    parts.push(`
      <div id="ovTabWidget" class="ov-tab-overlay ov-draggable" style="top: ${baseTabTop}px; left: calc(50% + ${tabOffsetX}px); transform: translateX(-50%) scale(${tabScale}); transform-origin: top center;">
        <div class="tab-top-bar">
          <div class="tab-team-val left ${leftLeading ? 'leading' : ''} num">
            <span class="coin-dot"></span>
            <span>${fmtGold(leftVal)}</span>
          </div>
          <div class="tab-center-diff">
            <span class="chevrons ${teamColorCls}">${teamChev}</span>
            <span class="diff-num-top ${teamNumCls} num">${fmtGold(g.teamAbsDiff ?? g.absDiff)}</span>
          </div>
          <div class="tab-team-val right ${rightLeading ? 'leading' : ''} num">
            <span class="coin-dot"></span>
            <span>${fmtGold(rightVal)}</span>
          </div>
        </div>

        <div class="tab-rows-col" style="height: ${firstRowOffset + rows.length * rowGap}px;">
          ${rows.map((r, idx) => {
            const topPx = firstRowOffset + idx * rowGap;
            const rowEven = r.direction === 'even' || r.absDiff === 0;
            const rowAhead = r.direction === 'me';
            const pointsLeft = mirrored ? !rowAhead : rowAhead;
            const chev = rowEven ? '◆' : (pointsLeft ? '◀◀' : '▶▶');
            const badgeCls = rowEven ? '' : (rowAhead ? 'ahead' : 'behind');
            const chevCls = rowEven ? 'blue' : (rowAhead ? 'green' : 'red');
            const numCls = rowEven ? 'blue' : (rowAhead ? 'ahead' : 'behind');
            return `
              <div class="tab-row-badge ${badgeCls} ${r.isMeRow ? 'me-row' : ''}" style="top: ${topPx}px;">
                <span class="chevrons ${chevCls}">${chev}</span>
                <span class="tab-row-num ${numCls} num">${fmtGold(r.absDiff)}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `);
  }

  // 4. Matchup-Aware Red Recolor Skill Level-Up Highlight
  if (config.showSkillHighlight && state.skillPlan && (state.skillPlan.hasPendingPoint || editMode)) {
    const sp = state.skillPlan;
    const hudBarScale = autoSync ? Number((resScale * (1 + 0.38 * gs)).toFixed(3)) : 1;
    const bottomPx = Math.round(Number(config.skillBarBottomPx ?? 40) * hudBarScale) + Number(config.skillBarOffsetY ?? 0);
    const offsetX = Math.round(Number(config.skillBarOffsetX ?? -68) * hudBarScale);
    const scale = Number((Number(config.skillBarScale ?? 1.0) * hudBarScale).toFixed(2));
    const keys = ['Q', 'W', 'E', 'R'];
    parts.push(`
      <div id="ovSkillWidget" class="ov-skill-wrap ov-draggable" style="bottom: ${bottomPx}px; left: calc(50% + ${offsetX}px); transform: translateX(-50%) scale(${scale});">
        <div class="skill-reason-chip">${esc(sp.pointReason)}</div>
        <div class="skill-keys-row">
          ${keys.map(k => {
            const isRed = sp.recommendedKey === k;
            return `
              <div class="skill-key-box ${isRed ? 'active-red' : ''} num">
                ${isRed ? `<span class="skill-up-arrow">▲</span>` : ''}
                <span>${k}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `);
  }

  // 4b. Adaptive Fed-Enemy Build Pivot Pill (CLASSIC SR / PRACTICE TOOL — expands with 6-item build on TAB/O)
  if (config.showAdaptiveBuildHud !== false && !state.mayhem?.activeMode && state.adaptiveBuild?.nextBuy) {
    const ab = state.adaptiveBuild;
    const nb = ab.nextBuy;
    const ax = Math.max(8, Math.min(Math.max(8, winW - 260), Math.round(Number(config.adaptiveHudX ?? 1520) * xScale)));
    const ay = Math.max(6, Math.min(Math.max(6, winH - 64), Math.round(Number(config.adaptiveHudY ?? 66) * (autoSync ? resScale : 1))));
    const topThreat = ab.threats?.[0];
    const itemsStrip = (isTabActive && Array.isArray(ab.items) && ab.items.length)
      ? `<div style="display:flex; gap:3px; margin-top:4px; flex-wrap:wrap;">${ab.items.map(it => `<img src="${esc(it.icon)}" style="width:20px;height:20px;border-radius:4px;opacity:${it.owned ? '1' : '0.82'};border:${it.isNext ? '1.5px solid #34d399' : '1px solid rgba(255,255,255,0.2)'};" alt="" />`).join('')}</div>`
      : '';
    parts.push(`
      <div id="ovAdaptiveHudWidget" class="ov-adaptive-hud ov-draggable" style="left: ${ax}px; top: ${ay}px; ${isTabActive ? 'max-width:390px;' : ''}">
        <img src="${esc(nb.icon)}" alt="${esc(nb.name)}" />
        <div style="min-width: 0;">
          <div class="ov-adaptive-title">
            ${nb.readyNow ? '✓ COMPRA YA:' : `Faltan ${nb.goldNeeded}G →`} ${esc(nb.name)}
          </div>
          <div class="ov-adaptive-sub num">
            ${esc(ab.routeLabel)}${!topThreat && ab.selectedModeLabel ? ` · ${esc(ab.selectedModeLabel)}` : ''}
          </div>
          ${itemsStrip}
        </div>
      </div>
    `);
  }

  // 4c. Ally Ultimates Cooldown Strip (Interactive click-to-track R countdowns)
  if (config.showAllyUlts !== false && state.cooldownBoard?.allyTeammateUlts?.length) {
    const ux = Number(config.allyUltsX ?? 18);
    const ub = Number(config.allyUltsBottomPx ?? 235);
    const mates = state.cooldownBoard.allyTeammateUlts;
    parts.push(`
      <div id="ovAllyUltsWidget" class="ov-ally-ults ov-draggable" style="left: ${ux}px; bottom: ${ub}px;">
        ${mates.map(m => {
          const u = m.ult;
          const cls = !u.unlocked ? 'locked-lv' : (u.active ? 'on-cd' : '');
          const txt = !u.unlocked ? 'Nv.<6' : (u.active ? fmtCd(u.remainingSec) : `R ${u.cdSec}s`);
          return `
            <div class="ov-ally-ult-card ov-clickable ${cls}"
                 data-cd-trigger="${esc(u.timerKey)}"
                 data-cd-dur="${u.cdSec}"
                 title="${esc(m.championName)} (Nv.${m.level} · AH ${m.totalUltHaste}) — Clic para iniciar/reiniciar R">
              <img src="${esc(m.champIcon)}" alt="${esc(m.championName)}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='https://opgg-static.akamaized.net/meta/images/lol/16.23.1/champion/${esc(m.champKey || 'Yasuo')}.png'" />
              <span class="ov-ally-ult-timer num" data-cd-exp="${u.active ? u.expiresAtMs : 0}" data-cd-idle="${!u.unlocked ? 'Nv.<6' : `R ${u.cdSec}s`}">${esc(txt)}</span>
            </div>
          `;
        }).join('')}
      </div>
    `);
  }

  // 4d. Enemy TAB Summoner + Ultimate Click-to-Track Table (TAB or O or Edit Mode)
  if (config.showEnemyCooldownsTab !== false && isTabActive && state.cooldownBoard?.enemies?.length) {
    const ex = Number(config.enemyCdOffsetX ?? 0);
    const et = Math.round(Number(config.enemyCdTopPx ?? 590) * (autoSync ? resScale : 1));
    const eScale = Number((Number(config.tabScaleFactor ?? 1.0) * (autoSync ? resScale : 1)).toFixed(3));
    const renderCdBtn = (obj, isUlt = false) => {
      const locked = isUlt && !obj.unlocked;
      const cls = locked ? 'is-locked' : (obj.active ? 'is-down' : '');
      const lbl = locked ? 'Nv.<6' : (obj.active ? fmtCd(obj.remainingSec) : `${obj.cdSec}s`);
      return `
        <div class="ecd-cd-btn ov-clickable ${cls}"
             data-cd-trigger="${esc(obj.timerKey)}"
             data-cd-dur="${obj.cdSec}"
             title="${esc(isUlt ? `Ultimate R (${obj.cdSec}s efectivos)` : `${obj.name} (${obj.cdSec}s efectivos)`)} — Clic para iniciar/reiniciar">
          <img src="${esc(obj.icon)}" alt="" referrerpolicy="no-referrer" onerror="this.onerror=null;this.style.opacity='0.25'" />
          <span class="num" data-cd-exp="${obj.active ? obj.expiresAtMs : 0}" data-cd-idle="${locked ? 'Nv.<6' : `${obj.cdSec}s`}">${esc(lbl)}</span>
          ${obj.active ? `<span class="ecd-trim-btn ov-clickable" data-cd-trim="${esc(obj.timerKey)}" title="Restar 15s si clicaste tarde">-15s</span>` : ''}
        </div>
      `;
    };
    parts.push(`
      <div id="ovEnemyCdTabWidget" class="ov-enemy-cd-table ov-draggable" style="top: ${et}px; left: calc(50% + ${ex}px); transform: translateX(-50%) scale(${eScale});">
        <div class="ecd-head">
          <span>⏱ TRACKER ENEMIGO (SUMMONERS D/F + ULTI R · CLIC PARA MARCAR)</span>
          <span class="num" style="color: #7dd3fc;">Auto: Nv + AH + Runas + Misiones</span>
        </div>
        ${state.cooldownBoard.enemies.map(en => {
          const autoLabel = (en.autoRuneTags && en.autoRuneTags.length) ? en.autoRuneTags.join(' · ') : 'Sin runas AH';
          const srcTxt = en.runeSource === 'opgg' ? 'Árbol en vivo + Meta OP.GG' : 'Árbol en vivo + Heurística';
          return `
          <div class="ecd-row">
            <div class="ecd-champ">
              <img src="${esc(en.champIcon)}" alt="${esc(en.championName)}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='https://opgg-static.akamaized.net/meta/images/lol/16.23.1/champion/${esc(en.champKey || 'Yasuo')}.png'" />
              <div style="min-width:0;">
                <div style="font-size:10.5px; font-weight:800; color:#f8fafc; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(en.championName)} <span class="num" style="color:#7dd3fc;">Nv.${en.level}</span></div>
                <div class="num" style="font-size:8.5px; color:#94a3b8;">${esc(en.position)}${en.quests?.length ? ` · ${esc(en.quests[0])}` : ''}</div>
              </div>
            </div>
            ${renderCdBtn(en.spellD, false)}
            ${renderCdBtn(en.spellF, false)}
            ${renderCdBtn(en.ult, true)}
            <div class="ecd-meta-col num" title="${esc(`${srcTxt} | Total AH: ${en.totalAH} · Sum Haste: ${en.totalSumHaste} · Ult Haste: ${en.totalUltHaste}`)}">
              <span style="font-size:8.5px; color:#cbd5e1; font-weight:700;">AH:${en.totalAH} · SH:${en.totalSumHaste} · UH:${en.totalUltHaste}</span>
              <span class="ecd-auto-pill ${en.autoRuneTags?.length ? 'has-runes' : ''}">${esc(autoLabel)}</span>
            </div>
          </div>
          `;
        }).join('')}
      </div>
    `);
  }

  // 5. ARAM Mayhem Augment Tier Badges (strictly gated to ARAM / Mayhem / Preview / Edit mode — NEVER in Normals)
  const mayhem = state.mayhem;
  const gmUpper = String(state.gameMode || '').toUpperCase();
  const allowMayhemRender = Boolean(
    (!state.inGame && (state.isPreview || mayhem?.isSimulated || editMode)) ||
    (state.inGame && (state.isAram || gmUpper === 'ARAM' || gmUpper === 'KIWI' || gmUpper === 'CHERRY'))
  );
  const mayhemScale = Number((Number(config.mayhemScale ?? 1.0) * (autoSync ? resScale : 1)).toFixed(3));
  const champLabel = mayhem?.champion?.name || state.championName || 'Campeón';
  const mayhemCards = allowMayhemRender && Array.isArray(mayhem?.offeredCards) ? mayhem.offeredCards : [];
  const cardsToRender = mayhemCards.length
    ? mayhemCards
    : (editMode ? [
        { id: 1, nameEs: 'Aumento Izquierda', rarityEs: 'Prismático', tier: 'A', rank: 14, winRatePct: 56.4, fx: 0.276, fy: 0.415, isBestChoice: false, recommendationTag: 'VIABLE' },
        { id: 2, nameEs: 'Aumento Centro (Ejemplo)', rarityEs: 'Prismático', tier: 'S+', rank: 1, winRatePct: 68.9, fx: 0.500, fy: 0.415, isBestChoice: true, recommendationTag: '★ MEJOR ELECCIÓN' },
        { id: 3, nameEs: 'Aumento Derecha', rarityEs: 'Oro', tier: 'D', rank: 112, winRatePct: 45.2, fx: 0.724, fy: 0.415, isBestChoice: false, recommendationTag: '🎲 REROLL / EVITAR' }
      ] : []);

  if (config.showMayhemAugments !== false && cardsToRender.length) {
    cardsToRender.forEach((card, idx) => {
      const cardX = Math.max(130, Math.min(winW - 130, Math.round(Number(card.fx ?? 0.5) * winW) + Number(config.mayhemOffsetX ?? 0)));
      const rawRatio = Number(card.fy ?? 0.415) + (state.inGame ? 0.275 : 0.325);
      const clampedRatio = state.inGame ? Math.max(0.62, Math.min(0.84, rawRatio)) : rawRatio;
      const badgeTop = Math.max(8, Math.min(winH - 96, Math.round(clampedRatio * winH) + Math.round(Number(config.mayhemCardOffsetY ?? 0) * resScale)));
      const tCls = tierCssClass(card.tier);
      const cardTitle = card.displayName || (card.matchedLang === 'en' ? card.nameEn : card.nameEs) || card.nameEs || card.nameEn;

      if (!state.inGame && (state.isPreview || editMode)) {
        const ghostBottomY = badgeTop - 10;
        parts.push(`
          <div class="ov-mayhem-ghost-card" style="left: ${cardX}px; top: ${ghostBottomY}px;">
            ${card.icon ? `<img src="${esc(card.icon)}" alt="${esc(cardTitle)}" />` : ''}
            <div class="ov-mayhem-ghost-title">${esc(cardTitle)}</div>
            <div class="ov-mayhem-ghost-sub">${esc(card.rarityEs || 'Aumento')} · Carta simulada</div>
          </div>
        `);
      }

      parts.push(`
        <div class="ov-mayhem-card-badge ov-draggable ${tCls} ${card.isBestChoice ? 'best-pick' : ''}" data-mayhem-card="${idx}" style="left: ${cardX}px; top: ${badgeTop}px; transform: translateX(-50%) scale(${mayhemScale});">
          ${card.isBestChoice ? `<div class="mayhem-best-ribbon">★ MEJOR PARA ${esc(champLabel.toUpperCase())}</div>` : ''}
          <div class="mayhem-badge-main">
            <div class="mayhem-tier-box num">${esc(card.tier)}</div>
            <div class="mayhem-badge-info">
              <div class="mayhem-badge-name">${esc(cardTitle)}</div>
              <div class="mayhem-badge-meta num">
                <span>${card.rank ? `#${card.rank} ` : ''}${esc(champLabel)}</span>
                <span>·</span>
                <span>${card.winRatePct ?? '-'}% WR</span>
              </div>
              <div class="mayhem-badge-rec">${esc(card.recommendationTag || '')}</div>
            </div>
          </div>
        </div>
      `);
    });
  }

  // 6. ARAM Mayhem Top 3 Builds Mini-HUD (Best #1 -> Worst #3) — SOLO visible en ARAM/Mayhem al mantener TAB (o editar posición)
  const mayhemBuilds = allowMayhemRender && Array.isArray(mayhem?.builds) ? mayhem.builds : [];
  if (allowMayhemRender && config.showMayhemBuildsHud !== false && mayhemBuilds.length && (isTabActive || editMode)) {
    const ySc = autoSync ? resScale : 1;
    const bx = Math.max(8, Math.min(Math.max(8, winW - 290), Math.round(Number(config.mayhemBuildsX ?? 18) * xScale)));
    const by = Math.max(6, Math.min(Math.max(6, winH - 220), Math.round(Number(config.mayhemBuildsY ?? 140) * ySc)));
    parts.push(`
      <div id="ovMayhemBuildsWidget" class="ov-mayhem-builds-hud ov-draggable" style="left: ${bx}px; top: ${by}px; transform: scale(${mayhemScale});">
        <div class="mayhem-hud-head">
          <span>🎲 ${esc(champLabel)} · Top 3 Builds Mayhem</span>
          <span class="num">Mejor → Peor</span>
        </div>
        ${mayhemBuilds.slice(0, 3).map((b, i) => `
          <div class="mayhem-hud-row ${i === 0 ? 'top-1' : ''}">
            <div class="mayhem-hud-row-top">
              <span style="color: ${i === 0 ? '#6ee7b7' : i === 1 ? '#7dd3fc' : '#fde68a'};">${esc(b.rankLabel)} · ${esc(b.archetypeLabel)}</span>
              <span class="num" style="color: #cbd5e1;">[${esc(b.tier)}] ${b.winRatePct}%</span>
            </div>
            <div class="mayhem-hud-items">
              ${(b.fullItems || []).slice(0, 6).map(it => `<img src="${esc(it.icon)}" title="${esc(it.name)}" alt="${esc(it.name)}" />`).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `);
  }

  // 7. Ascent-style Recording Dot & Clip Saved Toast (top-right, zero click interception)
  const rec = state.recorder;
  if (rec && ((rec.recording && rec.showDot !== false) || rec.toast)) {
    parts.push(`
      <div class="ov-rec-stack">
        ${(rec.recording && rec.showDot !== false) ? `
          <div class="ov-rec-pill num">
            <span class="ov-rec-dot"></span>
            <span>REC</span>
            <span style="color:#94a3b8;">·</span>
            <span style="color:#e9d5ff;">${esc(rec.hotkey || 'F9')} Clip</span>
          </div>
        ` : ''}
        ${rec.toast ? `
          <div class="ov-rec-toast tone-${esc(rec.toast.tone || 'cyan')}">
            <span style="font-size:17px;">${esc(rec.toast.icon || '🎬')}</span>
            <div>
              <div style="font-size:12px; font-weight:900; line-height:1.15;">${esc(rec.toast.text || '')}</div>
              ${rec.toast.subtext ? `<div class="num" style="font-size:10px; color:#cbd5e1; margin-top:2px;">${esc(rec.toast.subtext)}</div>` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    `);
  }

  // 8. Compact YouTube Music Now Playing Pill (visible on TAB or briefly on track switch)
  const ytm = state.ytm;
  if (ytm && ytm.showOnOverlay && ytm.title) {
    parts.push(`
      <div class="ov-ytm-pill">
        ${ytm.artwork ? `<img src="${esc(ytm.artwork)}" referrerpolicy="no-referrer" onerror="this.style.display='none'" alt="" />` : '<span style="font-size:14px;">🎵</span>'}
        <div class="ov-ytm-txt">
          <div class="ov-ytm-title">${ytm.playing ? '▶ ' : '⏸ '}${esc(ytm.title)}</div>
          <div class="ov-ytm-sub">${esc(ytm.artist || 'YouTube Music')} · Ctrl+Alt+←/Espacio/→</div>
        </div>
      </div>
    `);
  }

  if (!commitOverlayHtml(parts.join(''), editMode)) return;

  if (editMode) {
    document.getElementById('ovSaveLockBtn')?.addEventListener('click', () => {
      window.mavaOverlay?.exitEditMode();
    });

    attachDrag(document.getElementById('ovCsWidget'), async ({ newLeft, newTop }) => {
      const ySc = autoSync ? resScale : 1;
      await window.mavaOverlay?.savePositions({
        csX: Math.max(8, Math.min(1820, Math.round(newLeft / Math.max(0.4, xScale)))),
        csY: Math.max(4, Math.min(1020, Math.round(newTop / Math.max(0.4, ySc))))
      });
    });

    attachDrag(document.getElementById('ovWardWidget'), async ({ newLeft, newTop }) => {
      await window.mavaOverlay?.savePositions({ wardX: newLeft, wardY: newTop });
    });

    attachDrag(document.getElementById('ovTabWidget'), async ({ dx, dy }) => {
      const curTop = Number(config.tabTopPx ?? 268);
      const curOffX = Number(config.tabOffsetX ?? 0);
      await window.mavaOverlay?.savePositions({
        tabTopPx: Math.max(20, curTop + Math.round(dy / resScale)),
        tabOffsetX: curOffX + dx
      });
    });

    attachDrag(document.getElementById('ovSkillWidget'), async ({ dx, dy }) => {
      const curOffX = Number(config.skillBarOffsetX ?? -68);
      const curOffY = Number(config.skillBarOffsetY ?? 0);
      await window.mavaOverlay?.savePositions({ skillBarOffsetY: curOffY - dy, skillBarOffsetX: curOffX + dx });
    });

    document.querySelectorAll('.ov-mayhem-card-badge').forEach(el => {
      attachDrag(el, async ({ dx, dy }) => {
        const curOffY = Number(config.mayhemCardOffsetY ?? 0);
        const curOffX = Number(config.mayhemOffsetX ?? 0);
        await window.mavaOverlay?.savePositions({
          mayhemCardOffsetY: curOffY + Math.round(dy / resScale),
          mayhemOffsetX: curOffX + dx
        });
      });
    });

    attachDrag(document.getElementById('ovMayhemBuildsWidget'), async ({ newLeft, newTop }) => {
      const ySc = autoSync ? resScale : 1;
      await window.mavaOverlay?.savePositions({
        mayhemBuildsX: Math.max(8, Math.min(1820, Math.round(newLeft / Math.max(0.4, xScale)))),
        mayhemBuildsY: Math.max(4, Math.min(960, Math.round(newTop / Math.max(0.4, ySc))))
      });
    });

    attachDrag(document.getElementById('ovAdaptiveHudWidget'), async ({ newLeft, newTop }) => {
      const ySc = autoSync ? resScale : 1;
      await window.mavaOverlay?.savePositions({
        adaptiveHudX: Math.max(8, Math.min(1860, Math.round(newLeft / Math.max(0.4, xScale)))),
        adaptiveHudY: Math.max(4, Math.min(1020, Math.round(newTop / Math.max(0.4, ySc))))
      });
    });

    attachDrag(document.getElementById('ovAllyUltsWidget'), async ({ newLeft, dy }) => {
      const curBottom = Number(config.allyUltsBottomPx ?? 235);
      await window.mavaOverlay?.savePositions({ allyUltsX: newLeft, allyUltsBottomPx: Math.max(20, curBottom - dy) });
    });

    attachDrag(document.getElementById('ovEnemyCdTabWidget'), async ({ dx, dy }) => {
      const curTop = Number(config.enemyCdTopPx ?? 590);
      const curOffX = Number(config.enemyCdOffsetX ?? 0);
      await window.mavaOverlay?.savePositions({
        enemyCdTopPx: Math.max(40, curTop + Math.round(dy / resScale)),
        enemyCdOffsetX: curOffX + dx
      });
    });
  } else {
    // Live Click-to-Track bindings for Ally Ults & Enemy TAB Summoners/Ults/Runes
    root.querySelectorAll('[data-cd-trim]').forEach(trimEl => {
      trimEl.addEventListener('click', ev => {
        ev.stopPropagation();
        window.mavaOverlay?.triggerCooldown({ action: 'trim15', timerKey: trimEl.dataset.cdTrim });
      });
    });
    root.querySelectorAll('[data-cd-trigger]').forEach(btn => {
      btn.addEventListener('click', ev => {
        ev.stopPropagation();
        window.mavaOverlay?.triggerCooldown({
          action: 'trigger',
          timerKey: btn.dataset.cdTrigger,
          durationSec: Number(btn.dataset.cdDur || 60)
        });
      });
    });
    root.querySelectorAll('[data-rune-player]').forEach(btn => {
      btn.addEventListener('click', ev => {
        ev.stopPropagation();
        const isCurrentlyOn = btn.classList.contains('on');
        window.mavaOverlay?.triggerCooldown({
          action: 'toggleRune',
          playerKey: btn.dataset.runePlayer,
          runeKey: btn.dataset.runeKey,
          value: !isCurrentlyOn
        });
      });
    });
  }
}

let lastIgnoreMouse = true;
document.addEventListener('mousemove', ev => {
  if (!window.mavaOverlay || root.classList.contains('edit-mode')) return;
  const overClickable = Boolean(ev.target?.closest?.('.ov-clickable'));
  const nextIgnore = !overClickable;
  if (nextIgnore !== lastIgnoreMouse) {
    lastIgnoreMouse = nextIgnore;
    window.mavaOverlay.setClickThrough(nextIgnore);
  }
});

// Smooth 250ms client-side ticking for countdown displays without disturbing clicks
setInterval(() => {
  if (!hasActiveCdTimers) return;
  const now = Date.now();
  let stillActive = 0;
  root.querySelectorAll('[data-cd-exp]').forEach(span => {
    const exp = Number(span.dataset.cdExp || 0);
    if (!exp) return;
    const rem = Math.max(0, Math.ceil((exp - now) / 1000));
    if (rem > 0) {
      stillActive++;
      span.textContent = fmtCd(rem);
    } else {
      span.dataset.cdExp = '0';
      span.textContent = span.dataset.cdIdle || 'LISTO';
      const parentCard = span.closest('.ov-ally-ult-card, .ecd-cd-btn');
      if (parentCard) parentCard.classList.remove('on-cd', 'is-down');
    }
  });
  if (stillActive === 0) hasActiveCdTimers = false;
}, 250);

if (window.mavaOverlay) {
  window.mavaOverlay.onState(renderOverlay);
}
