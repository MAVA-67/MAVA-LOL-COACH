const root = document.getElementById('ovRoot');

let isDragging = false;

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
          <div class="lc-riotid">${esc(p.riotId || p.championName)}</div>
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
    root.innerHTML = '';
    return;
  }

  const { state, config, tabHeld, editMode } = payload;
  if (!config.enabled || (!state.inGame && !state.isLoadingScreen && !state.isPreview && !editMode)) {
    root.innerHTML = '';
    return;
  }

  root.classList.toggle('edit-mode', Boolean(editMode));
  root.style.opacity = String(config.opacity ?? 0.95);

  const parts = [];
  const winW = window.innerWidth || state.hudConfig?.width || 1920;
  const winH = window.innerHeight || state.hudConfig?.height || 1080;
  const resScale = winH / 1080;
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

    root.innerHTML = parts.join('');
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

  // 1. Champion-Specific CS/min vs Diamond+ (CLASSIC SR only!)
  if (config.showCsBenchmark && state.csBenchmark && !state.mayhem?.activeMode) {
    const cs = state.csBenchmark;
    const diffTxt = cs.csDiff >= 0 ? `+${cs.csDiff}` : `${cs.csDiff}`;
    const csX = Number(config.csX ?? 1470);
    const csY = Number(config.csY ?? 8);
    parts.push(`
      <div id="ovCsWidget" class="ov-cs-pill ov-draggable ${cs.status}" style="left: ${csX}px; top: ${csY}px;">
        <span class="cs-tag">${esc(cs.benchmarkLabel)}</span>
        <span class="cs-val num">${cs.myCsPerMin.toFixed(1)}/m</span>
        <span class="cs-diff ${cs.status} num">(${diffTxt} CS)</span>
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

  // 5. ARAM Mayhem Augment Tier Badges (S+ / S / A / B / C / D directly underneath each card)
  const mayhem = state.mayhem;
  const mayhemScale = Number((Number(config.mayhemScale ?? 1.0) * (autoSync ? resScale : 1)).toFixed(3));
  const champLabel = mayhem?.champion?.name || state.championName || 'Campeón';
  const mayhemCards = Array.isArray(mayhem?.offeredCards) ? mayhem.offeredCards : [];
  const cardsToRender = mayhemCards.length
    ? mayhemCards
    : (editMode ? [
        { id: 1, nameEs: 'Aumento Izquierda', rarityEs: 'Prismático', tier: 'A', rank: 14, winRatePct: 56.4, fx: 0.276, fy: 0.415, isBestChoice: false, recommendationTag: 'VIABLE' },
        { id: 2, nameEs: 'Aumento Centro (Ejemplo)', rarityEs: 'Prismático', tier: 'S+', rank: 1, winRatePct: 68.9, fx: 0.500, fy: 0.415, isBestChoice: true, recommendationTag: '★ MEJOR ELECCIÓN' },
        { id: 3, nameEs: 'Aumento Derecha', rarityEs: 'Oro', tier: 'D', rank: 112, winRatePct: 45.2, fx: 0.724, fy: 0.415, isBestChoice: false, recommendationTag: '🎲 REROLL / EVITAR' }
      ] : []);

  if (config.showMayhemAugments !== false && cardsToRender.length) {
    cardsToRender.forEach((card, idx) => {
      const cardX = Math.round(Number(card.fx ?? 0.5) * winW) + Number(config.mayhemOffsetX ?? 0);
      const badgeTop = Math.round((Number(card.fy ?? 0.415) + 0.325) * winH) + Math.round(Number(config.mayhemCardOffsetY ?? 0) * resScale);
      const tCls = tierCssClass(card.tier);

      if (!state.inGame && (state.isPreview || editMode)) {
        const ghostBottomY = badgeTop - 10;
        parts.push(`
          <div class="ov-mayhem-ghost-card" style="left: ${cardX}px; top: ${ghostBottomY}px;">
            ${card.icon ? `<img src="${esc(card.icon)}" alt="${esc(card.nameEs)}" />` : ''}
            <div class="ov-mayhem-ghost-title">${esc(card.nameEs)}</div>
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
              <div class="mayhem-badge-name">${esc(card.nameEs)}</div>
              <div class="mayhem-badge-meta num">
                <span>#${card.rank || '-'} ${esc(champLabel)}</span>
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

  // 6. ARAM Mayhem Top 3 Builds Mini-HUD (Best #1 -> Worst #3)
  const mayhemBuilds = Array.isArray(mayhem?.builds) ? mayhem.builds : [];
  if (config.showMayhemBuildsHud !== false && mayhemBuilds.length && (mayhemCards.length || isTabActive || state.isPreview || editMode)) {
    const bx = Number(config.mayhemBuildsX ?? 18);
    const by = Number(config.mayhemBuildsY ?? 140);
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

  root.innerHTML = parts.join('');

  if (editMode) {
    document.getElementById('ovSaveLockBtn')?.addEventListener('click', () => {
      window.mavaOverlay?.exitEditMode();
    });

    attachDrag(document.getElementById('ovCsWidget'), async ({ newLeft, newTop }) => {
      await window.mavaOverlay?.savePositions({ csX: newLeft, csY: newTop });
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
      await window.mavaOverlay?.savePositions({ mayhemBuildsX: newLeft, mayhemBuildsY: newTop });
    });
  }
}

if (window.mavaOverlay) {
  window.mavaOverlay.onState(renderOverlay);
}
