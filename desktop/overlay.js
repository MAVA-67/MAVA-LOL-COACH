const root = document.getElementById('ovRoot');

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderOverlay(payload) {
  if (!payload || !payload.state || !payload.config) {
    root.innerHTML = '';
    return;
  }

  const { state, config, tabHeld } = payload;
  if (!config.enabled || (!state.inGame && !state.isPreview)) {
    root.innerHTML = '';
    return;
  }

  root.style.opacity = String(config.opacity ?? 0.94);

  const parts = [];

  // 1. Champion-Specific CS/min vs Diamond+
  if (config.showCsBenchmark && state.csBenchmark) {
    const cs = state.csBenchmark;
    const diffTxt = cs.csDiff >= 0 ? `+${cs.csDiff}` : `${cs.csDiff}`;
    const anchorCls = config.csAnchor === 'top-left' ? 'pos-top-left' : '';
    parts.push(`
      <div class="ov-cs-pill ${cs.status} ${anchorCls}">
        <span class="cs-tag mono">${esc(cs.benchmarkLabel)}</span>
        <span class="cs-val mono">${cs.myCsPerMin.toFixed(1)}/m</span>
        <span class="cs-diff ${cs.status} mono">(${diffTxt} CS)</span>
      </div>
    `);
  }

  // 2. Jungle Rotation Ward Alert
  if (config.showJungleWard && state.wardAdvisor?.active) {
    const w = state.wardAdvisor;
    parts.push(`
      <div class="ov-ward-alert">
        <div class="ward-ico">👁</div>
        <div>
          <div class="ward-title">${esc(w.title)}</div>
          <div class="ward-sub">${esc(w.message)}</div>
        </div>
      </div>
    `);
  }

  // 3. TAB Gold Diff vs Direct Rival (Blitz-style)
  const isTabActive = Boolean(tabHeld || state.previewTabHeld);
  if (config.showTabGold && isTabActive && state.tabGold) {
    const g = state.tabGold;
    if (g.hasEnemy) {
      const ahead = g.direction === 'me';
      const arrowBadge = ahead ? `◀ +${g.absDiff}G` : `-${g.absDiff}G ▶`;
      parts.push(`
        <div class="ov-tab-gold ${ahead ? 'ahead' : 'behind'}">
          <div class="tab-gold-row">
            <div class="tab-side">
              <span class="tab-champ" style="color: #38bdf8;">${esc(g.myChampion)} (Tú)</span>
              <span class="tab-score mono">${esc(g.myScoreLine)}</span>
            </div>
            <div class="tab-arrow-pill ${ahead ? 'ahead' : 'behind'} mono">${arrowBadge}</div>
            <div class="tab-side right">
              <span class="tab-champ" style="color: #fb7185;">${esc(g.enemyChampion)}</span>
              <span class="tab-score mono">${esc(g.enemyScoreLine)}</span>
            </div>
          </div>
          <div class="tab-sub-line mono">
            <span>Objetos: ${g.itemGoldDiff >= 0 ? '+' : ''}${g.itemGoldDiff}G</span>
            <span>Equipo: ${g.teamGoldDiff >= 0 ? '+' : ''}${g.teamGoldDiff}G</span>
          </div>
        </div>
      `);
    }
  }

  // 4. Matchup-Aware Red Recolor Skill Level-Up Highlight
  if (config.showSkillHighlight && state.skillPlan && state.skillPlan.hasPendingPoint) {
    const sp = state.skillPlan;
    const bottomPx = Number(config.skillBarBottomPx ?? 118);
    const scale = Number(config.skillBarScale ?? 1.0);
    const keys = ['Q', 'W', 'E', 'R'];
    parts.push(`
      <div class="ov-skill-wrap" style="bottom: ${bottomPx}px; transform: translateX(-50%) scale(${scale});">
        <div class="skill-reason-chip">${esc(sp.pointReason)}</div>
        <div class="skill-keys-row">
          ${keys.map(k => {
            const isTarget = sp.recommendedKey === k;
            return `
              <div class="skill-key-box ${isTarget ? 'active-red' : ''} mono">
                ${isTarget ? `<span class="skill-up-arrow">▲ SUBIR</span>` : ''}
                <span>${k}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `);
  }

  root.innerHTML = parts.join('');
}

if (window.mavaOverlay) {
  window.mavaOverlay.onState(renderOverlay);
}
