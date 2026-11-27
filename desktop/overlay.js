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

function renderOverlay(payload) {
  if (isDragging) return;
  if (!payload || !payload.state || !payload.config) {
    root.innerHTML = '';
    return;
  }

  const { state, config, tabHeld, editMode } = payload;
  if (!config.enabled || (!state.inGame && !state.isPreview && !editMode)) {
    root.innerHTML = '';
    return;
  }

  root.classList.toggle('edit-mode', Boolean(editMode));
  root.style.opacity = String(config.opacity ?? 0.95);

  const parts = [];

  if (editMode) {
    parts.push(`
      <div class="edit-toolbar">
        <span>✋ Arrastra el Contador de CS, la Barra TAB, Q/W/E/R o la Alerta de Ward adonde quieras</span>
        <button id="ovSaveLockBtn" class="edit-save-btn">🔒 Guardar y Bloquear</button>
      </div>
    `);
  }

  // 1. Champion-Specific CS/min vs Diamond+ (Movable X/Y!)
  if (config.showCsBenchmark && state.csBenchmark) {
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

  // 2. Jungle Rotation Ward Alert
  if (config.showJungleWard && (state.wardAdvisor?.active || editMode)) {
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

  // 3. TAB Gold Diff (Exact Inventory Item Gold + Center-Anchored HUD Scale & LoL Window Sync)
  const isTabActive = Boolean(tabHeld || state.previewTabHeld || editMode);
  const autoSync = config.autoHudSync !== false;
  const winH = window.innerHeight || state.hudConfig?.height || 1080;
  const gs = Number(state.hudConfig?.globalScale ?? 0);
  const resScale = winH / 1080;
  // Scoreboard scales around its vertical center (~46% of screen height) as GlobalScale goes 0 -> 1
  const gsScale = 1 + 0.28 * gs;
  const autoScale = autoSync ? Number((resScale * gsScale).toFixed(3)) : 1;
  const mirrored = Boolean(state.hudConfig?.mirroredScoreboard);

  if (config.showTabGold && isTabActive && state.tabGold) {
    const g = state.tabGold;
    const tabScale = Number((Number(config.tabScaleFactor ?? 1.0) * autoScale).toFixed(3));
    const firstRowOffset = Number(config.tabFirstRowOffsetPx ?? 88);
    const rowGap = Number(config.tabRowHeightPx ?? 62);
    const unscaledHeight = firstRowOffset + 4 * rowGap;
    const anchorCenterY = winH * 0.455;
    const rawTop = Number(config.tabTopPx ?? 274) * resScale;
    // Scale outward from scoreboard center when GlobalScale > 0
    const baseTabTop = autoSync
      ? Math.round(anchorCenterY - (anchorCenterY - rawTop) * gsScale)
      : Math.round(rawTop);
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
      const curTop = Number(config.tabTopPx ?? 218);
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
  }
}

if (window.mavaOverlay) {
  window.mavaOverlay.onState(renderOverlay);
}
