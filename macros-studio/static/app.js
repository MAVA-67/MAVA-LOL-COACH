/**
 * TEMPEST // YASUO MACRO STUDIO
 * Frontend Application & Sound Engine
 */

// ============================================================
// 1. MOTOR DE SONIDO SINTETIZADO (WEB AUDIO API)
// ============================================================
class SoundEffectsEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  init() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Desenvainar espada / Slash de viento
  playSwordSlash() {
    if (!this.enabled) return;
    this.init();
    const now = this.ctx.currentTime;

    // Ruido blanco filtrado (Viento)
    const bufferSize = this.ctx.sampleRate * 0.35;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.08));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.15);
    filter.Q.value = 3.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    // Tono metálico (Acero de espada)
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(2200, now + 0.1);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.2, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);

    noise.start(now);
    osc.start(now);
  }

  // Clic suave de interfaz
  playClick() {
    if (!this.enabled) return;
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.04);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  // Activación exitosa
  playSuccess() {
    if (!this.enabled) return;
    this.init();
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25]; // La, Do#, Mi (A mayor)
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);

      gain.gain.setValueAtTime(0.15, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.18);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.18);
    });
  }

  // Alerta de parada / Pánico
  playPanic() {
    if (!this.enabled) return;
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.linearRampToValueAtTime(160, now + 0.2);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }
}

const sfx = new SoundEffectsEngine();

// ============================================================
// 2. CANVAS DE PARTÍCULAS DE VIENTO Y PÉTALOS
// ============================================================
function initParticles() {
  const canvas = document.getElementById('particles-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  const particles = [];
  const particleCount = 45;

  for (let i = 0; i < particleCount; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() * 3 + 1.5,
      speedX: Math.random() * 2 + 1.2,
      speedY: Math.random() * 1.5 - 0.5,
      opacity: Math.random() * 0.6 + 0.2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.04
    });
  }

  function render() {
    ctx.clearRect(0, 0, width, height);

    for (let p of particles) {
      p.x += p.speedX;
      p.y += p.speedY;
      p.rotation += p.rotSpeed;

      if (p.x > width + 20) p.x = -20;
      if (p.y > height + 20) p.y = -20;
      if (p.y < -20) p.y = height + 20;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = `rgba(200, 170, 110, ${p.opacity * 0.5})`;
      ctx.beginPath();
      // Forma de pétalo o brizna de viento
      ctx.ellipse(0, 0, p.size * 2, p.size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    requestAnimationFrame(render);
  }
  render();
}

// ============================================================
// 3. ESTADO GLOBAL DE LA APLICACIÓN
// ============================================================
const AppState = {
  engineEnabled: true,
  panicKey: 'f10',
  activeSkin: 'classic',
  macros: [],
  currentEditingMacro: null,
  isRecording: false,
  keyCaptureTarget: null // 'trigger' | 'panic'
};

// Macro plantilla vacía
function createEmptyMacro() {
  return {
    id: 'macro_' + Math.random().toString(36).substr(2, 9),
    name: 'Nueva Macro',
    description: 'Secuencia personalizada',
    category: 'Personalizada',
    enabled: true,
    trigger_key: 't',
    mode: 'once',
    jitter_ms: 4,
    actions: [
      { type: 'key_press', key: 'e', duration: 20 },
      { type: 'delay', ms: 30 },
      { type: 'key_press', key: 'q', duration: 20 }
    ]
  };
}

// ============================================================
// 4. INICIALIZACIÓN Y NAVEGACIÓN
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  initParticles();
  setupNavigation();
  setupSkinPickers();
  setupKeyCaptureModal();
  setupEditorActions();
  setupSandboxListeners();
  setupSettingsListeners();

  // Cargar datos iniciales del backend
  loadStatus();
  loadMacros();

  // Polling de logs periódicos
  setInterval(pollLogs, 1500);

  // Escuchar F10 en el navegador también por si tiene la ventana en foco
  window.addEventListener('keydown', (e) => {
    // Si la tecla es F10, prevenir comportamiento por defecto
    if (e.key.toLowerCase() === AppState.panicKey.toLowerCase()) {
      e.preventDefault();
      toggleEngine();
    }
  });
});

function setupNavigation() {
  const btnEnter = document.getElementById('btn-enter-hub');
  const screenGateway = document.getElementById('screen-gateway');
  const screenHub = document.getElementById('screen-hub');

  // Entrar al hub
  function enterHub() {
    sfx.playSwordSlash();
    screenGateway.classList.add('hidden');
    screenHub.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  btnEnter.addEventListener('click', enterHub);

  // Presionar Enter en la pantalla de bienvenida también entra
  window.addEventListener('keydown', (e) => {
    if (!screenGateway.classList.contains('hidden') && (e.key === 'Enter' || e.key === ' ')) {
      enterHub();
    }
  });

  // Clic en logo de la barra superior para volver a la bienvenida si se desea
  document.getElementById('hub-brand-logo').addEventListener('click', () => {
    sfx.playClick();
    screenHub.classList.add('hidden');
    screenGateway.classList.remove('hidden');
  });

  // Pestañas del Hub
  const tabs = document.querySelectorAll('.nav-tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      sfx.playClick();
      const targetId = tab.getAttribute('data-tab');
      switchTab(targetId);
    });
  });

  // Botón "+ Nueva Macro" en Mis Macros
  document.getElementById('btn-new-macro-quick').addEventListener('click', () => {
    sfx.playClick();
    AppState.currentEditingMacro = createEmptyMacro();
    populateEditor(AppState.currentEditingMacro);
    switchTab('tab-editor');
  });

  // Botón Master Toggle del Motor
  document.getElementById('btn-master-toggle').addEventListener('click', () => {
    toggleEngine();
  });

  // Botón Parada de Emergencia
  document.getElementById('btn-panic-stop').addEventListener('click', () => {
    emergencyPanic();
  });
}

function switchTab(tabId) {
  document.querySelectorAll('.nav-tab').forEach(t => {
    t.classList.toggle('active', t.getAttribute('data-tab') === tabId);
  });
  document.querySelectorAll('.tab-panel').forEach(p => {
    p.classList.toggle('active', p.id === tabId);
  });
}

// ============================================================
// 5. SELECTOR DE SKINS / ASPECTOS
// ============================================================
function setupSkinPickers() {
  const skinButtons = document.querySelectorAll('[data-skin]');
  skinButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const skin = btn.getAttribute('data-skin');
      setSkin(skin);
      sfx.playClick();
    });
  });
}

function setSkin(skin) {
  AppState.activeSkin = skin;
  document.body.className = `theme-${skin}`;

  // Actualizar botones de pills
  document.querySelectorAll('.skin-pill').forEach(p => {
    p.classList.toggle('active', p.getAttribute('data-skin') === skin);
  });
  // Actualizar tarjetas de ajustes
  document.querySelectorAll('.skin-card').forEach(c => {
    c.classList.toggle('active', c.getAttribute('data-skin') === skin);
  });

  // Guardar en backend
  fetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active_skin: skin })
  }).catch(() => {});
}

// ============================================================
// 6. COMUNICACIÓN CON API BACKEND
// ============================================================
async function loadStatus() {
  try {
    const res = await fetch('/api/status');
    const data = await res.json();
    AppState.engineEnabled = data.engine_enabled;
    AppState.panicKey = data.panic_key || 'f10';
    if (data.settings && data.settings.active_skin) {
      setSkin(data.settings.active_skin);
    }
    updateEngineStatusUI();
  } catch (err) {
    console.error('Error cargando estado:', err);
  }
}

async function loadMacros() {
  try {
    const res = await fetch('/api/macros');
    const data = await res.json();
    if (data.macros) {
      AppState.macros = data.macros;
      renderMacrosGrid();
      renderPresetsGrid();
      updateStats();

      // Si no hay macro en edición, inicializar con la primera
      if (!AppState.currentEditingMacro && AppState.macros.length > 0) {
        AppState.currentEditingMacro = JSON.parse(JSON.stringify(AppState.macros[0]));
        populateEditor(AppState.currentEditingMacro);
      }
    }
  } catch (err) {
    console.error('Error cargando macros:', err);
  }
}

async function toggleEngine() {
  try {
    const res = await fetch('/api/toggle', { method: 'POST' });
    const data = await res.json();
    AppState.engineEnabled = data.engine_enabled;
    updateEngineStatusUI();
    if (AppState.engineEnabled) {
      sfx.playSuccess();
    } else {
      sfx.playPanic();
    }
  } catch (err) {
    console.error('Error alternando motor:', err);
  }
}

async function emergencyPanic() {
  try {
    sfx.playPanic();
    await fetch('/api/panic', { method: 'POST' });
    AppState.engineEnabled = false;
    updateEngineStatusUI();
    addTerminalLog('🛑 Parada de emergencia ejecutada desde la interfaz.', 'warn');
  } catch (err) {
    console.error('Error en parada de pánico:', err);
  }
}

function updateEngineStatusUI() {
  const dot = document.getElementById('engine-status-dot');
  const statusIcon = document.getElementById('engine-status-icon');
  const statusTitle = document.getElementById('engine-status-title');
  const toggleBtn = document.getElementById('btn-master-toggle');
  const toggleText = document.getElementById('master-toggle-text');

  if (AppState.engineEnabled) {
    dot.classList.remove('stopped');
    statusIcon.textContent = '🟢';
    statusTitle.textContent = 'MOTOR ACTIVO';
    statusTitle.classList.remove('stopped');
    toggleBtn.classList.remove('stopped');
    toggleText.textContent = 'DETENER';
  } else {
    dot.classList.add('stopped');
    statusIcon.textContent = '🔴';
    statusTitle.textContent = 'MOTOR DETENIDO';
    statusTitle.classList.add('stopped');
    toggleBtn.classList.add('stopped');
    toggleText.textContent = 'ACTIVAR';
  }

  // Tecla de pánico en UI
  document.getElementById('stat-panic-key').textContent = AppState.panicKey.toUpperCase();
  document.getElementById('panic-key-display').textContent = AppState.panicKey.toUpperCase();
}

function updateStats() {
  const enabledCount = AppState.macros.filter(m => m.enabled).length;
  document.getElementById('stat-enabled-count').textContent = `${enabledCount} / ${AppState.macros.length}`;
  document.getElementById('badge-macros-count').textContent = AppState.macros.length;
}

// ============================================================
// 7. RENDERIZADO DE MIS MACROS (GRID)
// ============================================================
function renderMacrosGrid() {
  const container = document.getElementById('macros-container');
  container.innerHTML = '';

  if (AppState.macros.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 3rem; color: var(--text-muted);">
        <p>No tienes macros guardadas en tu biblioteca.</p>
        <button id="btn-empty-create" class="btn-action-gold" style="margin-top: 1rem;">Crear mi primera macro</button>
      </div>
    `;
    document.getElementById('btn-empty-create')?.addEventListener('click', () => {
      AppState.currentEditingMacro = createEmptyMacro();
      populateEditor(AppState.currentEditingMacro);
      switchTab('tab-editor');
    });
    return;
  }

  AppState.macros.forEach((macro) => {
    const card = document.createElement('div');
    card.className = `macro-card ${!macro.enabled ? 'disabled' : ''}`;

    // Construir preview de pasos
    const previewSteps = (macro.actions || []).slice(0, 5).map(act => {
      if (act.type === 'key_press' || act.type === 'key_down' || act.type === 'key_up') {
        return `<span class="preview-step key">${act.key}</span>`;
      }
      if (act.type === 'delay') {
        return `<span class="preview-step delay">${act.ms}ms</span>`;
      }
      if (act.type === 'mouse_click') {
        return `<span class="preview-step key">M_${act.button}</span>`;
      }
      return '';
    }).join('<span class="preview-arrow">→</span>');

    const totalEstTime = calculateEstimatedDuration(macro.actions);

    card.innerHTML = `
      <div class="macro-card-header">
        <div class="macro-title-group">
          <h3 class="macro-name">${macro.name}</h3>
          <p class="macro-desc">${macro.description || ''}</p>
        </div>
        <div class="keycap-badge" title="Tecla disparadora">${macro.trigger_key}</div>
      </div>

      <div class="macro-badges-row">
        <span class="pill-tag accent">${getModeLabel(macro.mode)}</span>
        <span class="pill-tag">${(macro.actions || []).length} pasos</span>
        <span class="pill-tag">~${totalEstTime} ms</span>
        ${macro.category ? `<span class="pill-tag">${macro.category}</span>` : ''}
      </div>

      <div class="macro-timeline-preview">
        ${previewSteps}
        ${(macro.actions || []).length > 5 ? '<span class="preview-arrow">...</span>' : ''}
      </div>

      <div class="macro-card-footer">
        <div class="card-actions-left">
          <button class="btn-card-action test" data-action="run" data-id="${macro.id}" title="Ejecutar macro">▶️ Probar</button>
          <button class="btn-card-action" data-action="edit" data-id="${macro.id}" title="Editar en el estudio">✏️ Editar</button>
          <button class="btn-card-action" data-action="duplicate" data-id="${macro.id}" title="Duplicar">📋</button>
          <button class="btn-card-action danger" data-action="delete" data-id="${macro.id}" title="Eliminar">🗑️</button>
        </div>

        <label class="switch" title="Activar/Desactivar">
          <input type="checkbox" ${macro.enabled ? 'checked' : ''} data-toggle-id="${macro.id}">
          <span class="slider round"></span>
        </label>
      </div>
    `;

    // Eventos de la tarjeta
    card.querySelector('[data-action="run"]').addEventListener('click', () => runMacroById(macro.id));
    card.querySelector('[data-action="edit"]').addEventListener('click', () => editMacroById(macro.id));
    card.querySelector('[data-action="duplicate"]').addEventListener('click', () => duplicateMacroById(macro.id));
    card.querySelector('[data-action="delete"]').addEventListener('click', () => deleteMacroById(macro.id));
    card.querySelector(`[data-toggle-id="${macro.id}"]`).addEventListener('change', (e) => toggleMacroEnabled(macro.id, e.target.checked));

    container.appendChild(card);
  });
}

function getModeLabel(mode) {
  if (mode === 'hold') return 'Mantener';
  if (mode === 'toggle') return 'Toggle On/Off';
  return '1x Pulsación';
}

function calculateEstimatedDuration(actions = []) {
  let ms = 0;
  for (let a of actions) {
    if (a.type === 'delay') ms += a.ms || 0;
    if (a.type === 'key_press') ms += a.duration || 20;
    if (a.type === 'mouse_click') ms += a.duration || 20;
  }
  return ms;
}

// Operaciones de Macros
async function runMacroById(id) {
  sfx.playSwordSlash();
  try {
    const res = await fetch(`/api/macros/run/${id}`, { method: 'POST' });
    const data = await res.json();
    if (data.status === 'ok') {
      addTerminalLog(`[MANUAL] Disparada macro: ${id}`, 'action');
    }
  } catch (err) {
    console.error('Error al ejecutar macro:', err);
  }
}

function editMacroById(id) {
  sfx.playClick();
  const macro = AppState.macros.find(m => m.id === id);
  if (macro) {
    AppState.currentEditingMacro = JSON.parse(JSON.stringify(macro));
    populateEditor(AppState.currentEditingMacro);
    switchTab('tab-editor');
  }
}

async function duplicateMacroById(id) {
  sfx.playClick();
  const macro = AppState.macros.find(m => m.id === id);
  if (macro) {
    const copy = JSON.parse(JSON.stringify(macro));
    copy.id = 'macro_' + Math.random().toString(36).substr(2, 9);
    copy.name = copy.name + ' (Copia)';
    AppState.macros.push(copy);
    await saveMacrosToBackend();
    renderMacrosGrid();
    updateStats();
  }
}

async function deleteMacroById(id) {
  sfx.playPanic();
  if (confirm('¿Seguro que deseas eliminar esta macro?')) {
    try {
      await fetch(`/api/macros/${id}`, { method: 'DELETE' });
      AppState.macros = AppState.macros.filter(m => m.id !== id);
      renderMacrosGrid();
      updateStats();
    } catch (err) {
      console.error('Error eliminando macro:', err);
    }
  }
}

async function toggleMacroEnabled(id, isEnabled) {
  sfx.playClick();
  const macro = AppState.macros.find(m => m.id === id);
  if (macro) {
    macro.enabled = isEnabled;
    await saveMacrosToBackend();
    renderMacrosGrid();
    updateStats();
  }
}

async function saveMacrosToBackend() {
  try {
    await fetch('/api/macros', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ macros: AppState.macros })
    });
  } catch (err) {
    console.error('Error guardando macros:', err);
  }
}

// ============================================================
// 8. CREADOR & TIMELINE VISUAL
// ============================================================
function setupEditorActions() {
  // Slider Jitter
  const slider = document.getElementById('edit-macro-jitter');
  const jitterDisplay = document.getElementById('jitter-display');
  slider.addEventListener('input', (e) => {
    jitterDisplay.textContent = `${e.target.value} ms`;
    document.getElementById('stat-jitter-val').textContent = `±${e.target.value}ms`;
  });

  // Botón Cambiar Tecla Disparadora
  document.getElementById('btn-bind-trigger').addEventListener('click', () => {
    sfx.playClick();
    openKeyCaptureModal('trigger');
  });

  // Botón Guardar Macro
  document.getElementById('btn-save-macro').addEventListener('click', async () => {
    sfx.playSuccess();
    saveCurrentEditorMacro();
  });

  // Botón Probar Secuencia Ahora
  document.getElementById('btn-test-current').addEventListener('click', () => {
    sfx.playSwordSlash();
    if (AppState.currentEditingMacro) {
      syncEditorToState();
      // Enviar macro temporal al endpoint run
      fetch('/api/macros/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(AppState.currentEditingMacro)
      }).then(() => {
        runMacroById(AppState.currentEditingMacro.id);
      });
    }
  });

  // Atajos rápidos de Yasuo
  document.querySelectorAll('.spell-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      sfx.playClick();
      const spell = chip.getAttribute('data-spell');
      addQuickSpellAction(spell);
    });
  });

  // Botones para añadir pasos manuales
  document.getElementById('btn-add-keypress').addEventListener('click', () => {
    sfx.playClick();
    addActionToTimeline({ type: 'key_press', key: 'q', duration: 20 });
  });
  document.getElementById('btn-add-delay').addEventListener('click', () => {
    sfx.playClick();
    addActionToTimeline({ type: 'delay', ms: 30 });
  });
  document.getElementById('btn-add-mouse').addEventListener('click', () => {
    sfx.playClick();
    addActionToTimeline({ type: 'mouse_click', button: 'left', duration: 20 });
  });
  document.getElementById('btn-add-keydown').addEventListener('click', () => {
    sfx.playClick();
    addActionToTimeline({ type: 'key_down', key: 'ctrl' });
  });
  document.getElementById('btn-add-keyup').addEventListener('click', () => {
    sfx.playClick();
    addActionToTimeline({ type: 'key_up', key: 'ctrl' });
  });

  // Grabadora en Vivo
  document.getElementById('btn-toggle-record').addEventListener('click', toggleLiveRecording);

  // Importar / Exportar JSON
  document.getElementById('btn-export-macros').addEventListener('click', exportMacrosJson);
  document.getElementById('input-import-json').addEventListener('change', importMacrosJson);
  document.getElementById('btn-reset-presets').addEventListener('click', resetPresets);
}

function populateEditor(macro) {
  if (!macro) return;
  document.getElementById('edit-macro-name').value = macro.name || 'Nueva Macro';
  document.getElementById('edit-macro-desc').value = macro.description || '';
  document.getElementById('current-trigger-key').textContent = (macro.trigger_key || 'T').toUpperCase();
  document.getElementById('edit-macro-mode').value = macro.mode || 'once';

  const jitter = macro.jitter_ms !== undefined ? macro.jitter_ms : 4;
  document.getElementById('edit-macro-jitter').value = jitter;
  document.getElementById('jitter-display').textContent = `${jitter} ms`;

  renderTimelineActions();
}

function syncEditorToState() {
  if (!AppState.currentEditingMacro) return;
  AppState.currentEditingMacro.name = document.getElementById('edit-macro-name').value;
  AppState.currentEditingMacro.description = document.getElementById('edit-macro-desc').value;
  AppState.currentEditingMacro.mode = document.getElementById('edit-macro-mode').value;
  AppState.currentEditingMacro.jitter_ms = parseInt(document.getElementById('edit-macro-jitter').value) || 0;
}

function renderTimelineActions() {
  const list = document.getElementById('timeline-list');
  list.innerHTML = '';
  const actions = AppState.currentEditingMacro?.actions || [];

  if (actions.length === 0) {
    list.innerHTML = `
      <div style="text-align: center; padding: 2.5rem; color: var(--text-muted);">
        <p>No hay pasos en esta secuencia.</p>
        <p style="font-size: 0.8rem; margin-top: 0.4rem;">Usa los botones superiores o la Grabadora en Vivo para añadir teclas.</p>
      </div>
    `;
    updateTimelineStats();
    return;
  }

  actions.forEach((act, index) => {
    const row = document.createElement('div');
    row.className = 'timeline-step-row';

    let iconHtml = '';
    let inputsHtml = '';

    if (act.type === 'key_press') {
      iconHtml = `<span class="step-icon-badge">⌨️ Pulsar Tecla</span>`;
      inputsHtml = `
        <label class="unit-label">Tecla:</label>
        <input type="text" class="step-input-key" value="${act.key}" data-field="key" data-index="${index}">
        <label class="unit-label">Duración:</label>
        <input type="number" class="step-input-val" value="${act.duration || 20}" data-field="duration" data-index="${index}">
        <span class="unit-label">ms</span>
      `;
    } else if (act.type === 'delay') {
      iconHtml = `<span class="step-icon-badge delay">⏳ Esperar</span>`;
      inputsHtml = `
        <label class="unit-label">Tiempo:</label>
        <input type="number" class="step-input-val" value="${act.ms || 30}" data-field="ms" data-index="${index}">
        <span class="unit-label">ms</span>
      `;
    } else if (act.type === 'mouse_click') {
      iconHtml = `<span class="step-icon-badge mouse">🖱️ Clic Ratón</span>`;
      inputsHtml = `
        <label class="unit-label">Botón:</label>
        <select class="step-input-key" data-field="button" data-index="${index}">
          <option value="left" ${act.button === 'left' ? 'selected' : ''}>Izq</option>
          <option value="right" ${act.button === 'right' ? 'selected' : ''}>Der</option>
          <option value="middle" ${act.button === 'middle' ? 'selected' : ''}>Med</option>
        </select>
        <label class="unit-label">Duración:</label>
        <input type="number" class="step-input-val" value="${act.duration || 20}" data-field="duration" data-index="${index}">
        <span class="unit-label">ms</span>
      `;
    } else if (act.type === 'key_down') {
      iconHtml = `<span class="step-icon-badge">⬇️ Bajar Tecla</span>`;
      inputsHtml = `
        <label class="unit-label">Tecla:</label>
        <input type="text" class="step-input-key" value="${act.key}" data-field="key" data-index="${index}">
      `;
    } else if (act.type === 'key_up') {
      iconHtml = `<span class="step-icon-badge">⬆️ Soltar Tecla</span>`;
      inputsHtml = `
        <label class="unit-label">Tecla:</label>
        <input type="text" class="step-input-key" value="${act.key}" data-field="key" data-index="${index}">
      `;
    }

    row.innerHTML = `
      <div class="step-info-left">
        <span class="step-number">#${index + 1}</span>
        ${iconHtml}
      </div>

      <div class="step-controls">
        ${inputsHtml}
        <div class="step-buttons">
          <button class="btn-step-move" data-move="up" data-index="${index}" title="Subir">▲</button>
          <button class="btn-step-move" data-move="down" data-index="${index}" title="Bajar">▼</button>
          <button class="btn-step-del" data-del="${index}" title="Eliminar paso">✕</button>
        </div>
      </div>
    `;

    // Listeners de inputs inline
    row.querySelectorAll('input, select').forEach(inp => {
      inp.addEventListener('change', (e) => {
        const field = e.target.getAttribute('data-field');
        const idx = parseInt(e.target.getAttribute('data-index'));
        let val = e.target.value;
        if (field === 'ms' || field === 'duration') val = parseInt(val) || 10;
        AppState.currentEditingMacro.actions[idx][field] = val;
        updateTimelineStats();
      });
    });

    // Mover arriba / abajo
    row.querySelector('[data-move="up"]').addEventListener('click', () => moveAction(index, -1));
    row.querySelector('[data-move="down"]').addEventListener('click', () => moveAction(index, 1));
    row.querySelector('[data-del]').addEventListener('click', () => deleteAction(index));

    list.appendChild(row);
  });

  updateTimelineStats();
}

function updateTimelineStats() {
  const actions = AppState.currentEditingMacro?.actions || [];
  const totalMs = calculateEstimatedDuration(actions);
  document.getElementById('total-combo-time').textContent = `Duración total: ~${totalMs} ms`;
  document.getElementById('total-steps-count').textContent = `${actions.length} pasos`;
}

function addActionToTimeline(action) {
  if (!AppState.currentEditingMacro) {
    AppState.currentEditingMacro = createEmptyMacro();
  }
  AppState.currentEditingMacro.actions.push(action);
  renderTimelineActions();
}

function addQuickSpellAction(spell) {
  if (spell === 'f') {
    // Flash
    addActionToTimeline({ type: 'key_press', key: 'f', duration: 20 });
  } else if (spell === '4') {
    // Ward
    addActionToTimeline({ type: 'key_press', key: '4', duration: 20 });
  } else {
    // Yasuo Q, W, E, R
    addActionToTimeline({ type: 'key_press', key: spell, duration: 20 });
  }
}

function moveAction(index, direction) {
  const actions = AppState.currentEditingMacro.actions;
  const newIndex = index + direction;
  if (newIndex < 0 || newIndex >= actions.length) return;
  const temp = actions[index];
  actions[index] = actions[newIndex];
  actions[newIndex] = temp;
  renderTimelineActions();
}

function deleteAction(index) {
  AppState.currentEditingMacro.actions.splice(index, 1);
  renderTimelineActions();
}

async function saveCurrentEditorMacro() {
  syncEditorToState();
  const macro = AppState.currentEditingMacro;
  if (!macro.name.trim()) macro.name = 'Macro sin nombre';

  try {
    const res = await fetch('/api/macros/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(macro)
    });
    const data = await res.json();
    if (data.status === 'ok') {
      AppState.macros = data.macros;
      renderMacrosGrid();
      updateStats();
      addTerminalLog(`Macro guardada exitosamente: ${macro.name}`, 'success');
      switchTab('tab-macros');
    }
  } catch (err) {
    console.error('Error guardando macro:', err);
  }
}

// Grabadora en Vivo
async function toggleLiveRecording() {
  const btn = document.getElementById('btn-toggle-record');
  const tag = document.getElementById('rec-status-tag');
  const btnText = document.getElementById('btn-record-text');

  if (!AppState.isRecording) {
    // Iniciar
    sfx.playPanic();
    AppState.isRecording = true;
    btn.classList.add('recording');
    tag.classList.add('recording');
    tag.textContent = 'GRABANDO...';
    btnText.textContent = 'Detener Grabación';

    await fetch('/api/record/start', { method: 'POST' });
    addTerminalLog('🔴 Grabación en vivo iniciada. Presiona teclas físicas...', 'warn');
  } else {
    // Detener
    sfx.playSuccess();
    AppState.isRecording = false;
    btn.classList.remove('recording');
    tag.classList.remove('recording');
    tag.textContent = 'Finalizada';
    btnText.textContent = 'Iniciar Grabación';

    const res = await fetch('/api/record/stop', { method: 'POST' });
    const data = await res.json();
    if (data.actions && data.actions.length > 0) {
      if (!AppState.currentEditingMacro) {
        AppState.currentEditingMacro = createEmptyMacro();
      }
      AppState.currentEditingMacro.actions = data.actions;
      renderTimelineActions();
      addTerminalLog(`Grabación completada: ${data.actions.length} acciones capturadas.`, 'success');
    }
  }
}

// ============================================================
// 9. MODAL DE CAPTURA DE TECLA (TRIGGER / PÁNICO)
// ============================================================
function setupKeyCaptureModal() {
  const modal = document.getElementById('modal-key-capture');
  const indicator = document.getElementById('modal-detected-key');
  const btnCancel = document.getElementById('btn-cancel-key-capture');

  btnCancel.addEventListener('click', () => {
    closeKeyCaptureModal();
  });

  window.addEventListener('keydown', (e) => {
    if (modal.classList.contains('hidden')) return;

    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      closeKeyCaptureModal();
      return;
    }

    let captured = e.key.toLowerCase();
    indicator.textContent = captured.toUpperCase();
    sfx.playSuccess();

    setTimeout(() => {
      if (AppState.keyCaptureTarget === 'trigger') {
        if (AppState.currentEditingMacro) {
          AppState.currentEditingMacro.trigger_key = captured;
        }
        document.getElementById('current-trigger-key').textContent = captured.toUpperCase();
      } else if (AppState.keyCaptureTarget === 'panic') {
        AppState.panicKey = captured;
        document.getElementById('panic-key-display').textContent = captured.toUpperCase();
        document.getElementById('stat-panic-key').textContent = captured.toUpperCase();
        // Guardar tecla de pánico
        fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ panic_key: captured })
        });
      }
      closeKeyCaptureModal();
    }, 200);
  });
}

function openKeyCaptureModal(target) {
  AppState.keyCaptureTarget = target;
  document.getElementById('modal-detected-key').textContent = 'ESCUCHANDO...';
  document.getElementById('modal-key-capture').classList.remove('hidden');
}

function closeKeyCaptureModal() {
  document.getElementById('modal-key-capture').classList.add('hidden');
  AppState.keyCaptureTarget = null;
}

// ============================================================
// 10. PRESETS DE YASUO (BIBLIOTECA)
// ============================================================
const YASUO_PRESET_DETAILS = {
  'yasuo_eq_basic': { difficulty: 'Normal', combo: 'E ➔ 35ms ➔ Q' },
  'yasuo_beyblade': { difficulty: 'Avanzado', combo: 'E ➔ Q ➔ Flash al destino' },
  'yasuo_airblade': { difficulty: 'Avanzado', combo: 'Levantar ➔ E ➔ Q ➔ R' },
  'yasuo_keyblade': { difficulty: 'Legendario', combo: 'Beyblade ➔ Auto-Ataque ➔ Airblade' },
  'fast_ward_jump': { difficulty: 'Normal', combo: 'Ward (4) ➔ Salto (W/E)' },
  'orbwalk_kiting': { difficulty: 'Técnica', combo: 'A-Click ➔ Move Cancel' },
  'mastery_7_spam': { difficulty: 'Estilo', combo: 'Ctrl+6 ➔ Ctrl+4 (Risa)' }
};

function renderPresetsGrid() {
  const container = document.getElementById('presets-container');
  container.innerHTML = '';

  AppState.macros.forEach(macro => {
    const detail = YASUO_PRESET_DETAILS[macro.id] || { difficulty: 'Personalizado', combo: 'Secuencia' };

    const card = document.createElement('div');
    card.className = 'preset-card';

    card.innerHTML = `
      <div class="preset-card-top">
        <div>
          <h3 class="preset-title">${macro.name}</h3>
          <span class="preset-category-tag">${detail.difficulty}</span>
        </div>
        <div class="keycap-badge">${macro.trigger_key}</div>
      </div>

      <p class="preset-desc">${macro.description}</p>

      <div class="preset-sequence-flow">
        <span style="font-family: var(--font-mono); font-size: 0.8rem; color: var(--gold-200);">${detail.combo}</span>
      </div>

      <div class="preset-card-actions">
        <span class="preset-trigger-badge">Tecla: <strong>[ ${macro.trigger_key.toUpperCase()} ]</strong></span>
        <button class="btn-action-gold small" data-load-preset="${macro.id}">
          ⚡ Cargar al Creador
        </button>
      </div>
    `;

    card.querySelector(`[data-load-preset="${macro.id}"]`).addEventListener('click', () => {
      sfx.playSwordSlash();
      AppState.currentEditingMacro = JSON.parse(JSON.stringify(macro));
      populateEditor(AppState.currentEditingMacro);
      switchTab('tab-editor');
    });

    container.appendChild(card);
  });
}

// ============================================================
// 11. BANCO DE PRUEBAS / SANDBOX
// ============================================================
function setupSandboxListeners() {
  const textarea = document.getElementById('sandbox-test-input');
  const btnClear = document.getElementById('btn-clear-sandbox-input');
  const btnClearLogs = document.getElementById('btn-clear-logs');
  const radarList = document.getElementById('radar-keys-list');

  btnClear.addEventListener('click', () => {
    textarea.value = '';
    textarea.focus();
  });

  btnClearLogs.addEventListener('click', async () => {
    document.getElementById('sandbox-terminal').innerHTML = '';
    await fetch('/api/logs/clear', { method: 'POST' });
  });

  // Radar de teclas en tiempo real y disparo de macros dentro del sandbox
  const recentKeys = [];
  textarea.addEventListener('keydown', async (e) => {
    const pressedKey = e.key.toLowerCase().trim();
    recentKeys.unshift(pressedKey.toUpperCase());
    if (recentKeys.length > 6) recentKeys.pop();
    radarList.innerHTML = recentKeys.map(k => `<span class="radar-key-cap">${k}</span>`).join('');

    // Verificar si coincide con alguna macro activa
    if (AppState.engineEnabled) {
      const activeMacro = AppState.macros.find(m => m.enabled && m.trigger_key && m.trigger_key.toLowerCase().trim() === pressedKey);
      if (activeMacro) {
        e.preventDefault();
        sfx.playSwordSlash();
        addTerminalLog(`⚡ [SANDBOX] Tecla [${pressedKey.toUpperCase()}] detectada -> Ejecutando: ${activeMacro.name}`, 'action');
        
        // Ejecutar en el backend
        runMacroById(activeMacro.id);

        // Simular visualmente en la caja de texto
        textarea.value += `\n[COMBO ACTIVADO: ${activeMacro.name} (Tecla: ${pressedKey.toUpperCase()})]\n`;
        for (const act of (activeMacro.actions || [])) {
          if (act.type === 'key_press' || act.type === 'key_down') {
            textarea.value += `${act.key} `;
          } else if (act.type === 'mouse_click') {
            textarea.value += `[CLICK_${act.button.toUpperCase()}] `;
          } else if (act.type === 'delay') {
            textarea.value += `(${act.ms}ms) -> `;
          }
        }
        textarea.value += ` -> ¡COMBO COMPLETADO!\n`;
        textarea.scrollTop = textarea.scrollHeight;
      }
    }
  });
}

function addTerminalLog(text, type = 'info') {
  const terminal = document.getElementById('sandbox-terminal');
  if (!terminal) return;
  const line = document.createElement('div');
  line.className = `terminal-line ${type}`;
  const time = new Date().toTimeString().split(' ')[0];
  line.textContent = `[${time}] ${text}`;
  terminal.appendChild(line);
  terminal.scrollTop = terminal.scrollHeight;
}

async function pollLogs() {
  try {
    const res = await fetch('/api/logs');
    const data = await res.json();
    if (data.engine_enabled !== undefined && data.engine_enabled !== AppState.engineEnabled) {
      AppState.engineEnabled = data.engine_enabled;
      updateEngineStatusUI();
    }
    if (data.panic_key && data.panic_key !== AppState.panicKey) {
      AppState.panicKey = data.panic_key;
      const statP = document.getElementById('stat-panic-key');
      const dispP = document.getElementById('panic-key-display');
      if (statP) statP.textContent = AppState.panicKey.toUpperCase();
      if (dispP) dispP.textContent = AppState.panicKey.toUpperCase();
    }
    if (data.logs && data.logs.length > 0) {
      const terminal = document.getElementById('sandbox-terminal');
      if (terminal) {
        terminal.innerHTML = data.logs.map(l => {
          return `<div class="terminal-line ${l.type}">[${l.timestamp}] ${l.text}</div>`;
        }).join('');
        terminal.scrollTop = terminal.scrollHeight;
      }
    }
  } catch (err) {}
}

// ============================================================
// 12. AJUSTES Y CONFIGURACIÓN
// ============================================================
function setupSettingsListeners() {
  document.getElementById('btn-change-panic-key').addEventListener('click', () => {
    sfx.playClick();
    openKeyCaptureModal('panic');
  });

  const checkSound = document.getElementById('check-sound-enabled');
  checkSound.addEventListener('change', (e) => {
    sfx.enabled = e.target.checked;
    fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sound_enabled: e.target.checked })
    });
  });
}

// Importar / Exportar JSON
function exportMacrosJson() {
  sfx.playSuccess();
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(AppState.macros, null, 2));
  const dlAnchor = document.createElement('a');
  dlAnchor.setAttribute("href", dataStr);
  dlAnchor.setAttribute("download", "yasuo_macros_pack.json");
  dlAnchor.click();
}

function importMacrosJson(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const imported = JSON.parse(event.target.result);
      if (Array.isArray(imported)) {
        AppState.macros = imported;
      } else if (imported.macros) {
        AppState.macros = imported.macros;
      }
      await saveMacrosToBackend();
      renderMacrosGrid();
      renderPresetsGrid();
      updateStats();
      sfx.playSuccess();
      addTerminalLog('Paquete de macros importado con éxito.', 'success');
    } catch (err) {
      alert('Error al leer el archivo JSON: formato inválido.');
    }
  };
  reader.readAsText(file);
}

async function resetPresets() {
  if (confirm('¿Restaurar las macros a los valores originales de Yasuo? Se sobrescribirán los cambios.')) {
    sfx.playSwordSlash();
    const res = await fetch('/api/macros/reset', { method: 'POST' });
    const data = await res.json();
    AppState.macros = data.macros;
    renderMacrosGrid();
    renderPresetsGrid();
    updateStats();
  }
}
