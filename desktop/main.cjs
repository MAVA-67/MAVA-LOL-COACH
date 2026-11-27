// Native Desktop Shell (Itero-Style Companion App) for MAVA#NKP High-Elo LoL Coach
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const PORT = Number(process.env.PORT || 4173);
const APP_ID = 'com.mava.lolcoach.desktop';
const ICON_PNG = path.join(__dirname, 'icon.png');
const ICON_ICO = path.join(__dirname, 'icon.ico');
const TRAY_PNG = path.join(__dirname, 'tray.png');

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}

let mainWindow = null;
let overlayWindow = null;
let tray = null;
let isQuitting = false;
let minimizeToTray = true;
let isCompactMode = false;
let savedFullBounds = { width: 1160, height: 740 };
let lastLolPhase = 'Offline';
let saveTimer = null;
let tabHeldState = false;
let tabWatcherProc = null;
let lastOverlayPayload = null;
let overlayEditMode = false;

const DEFAULT_OVERLAY_CONFIG = {
  enabled: true,
  showTabGold: true,
  showCsBenchmark: true,
  showSkillHighlight: true,
  showJungleWard: true,
  opacity: 0.95,
  csX: 1470,
  csY: 8,
  wardX: null,
  wardY: 52,
  tabTopPx: 196,
  tabOffsetX: 0,
  tabFirstRowOffsetPx: 74,
  tabRowHeightPx: 56,
  skillBarBottomPx: 40,
  skillBarOffsetX: -12,
  skillBarScale: 0.78
};
let overlayConfig = { ...DEFAULT_OVERLAY_CONFIG };

function getOverlayConfigPath() {
  return path.join(app.getPath('userData'), 'overlay-config.json');
}

function loadOverlayConfig() {
  try {
    const file = getOverlayConfigPath();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      overlayConfig = { ...DEFAULT_OVERLAY_CONFIG, ...parsed };
    }
  } catch { /* ignore */ }
  return overlayConfig;
}

function saveOverlayConfig(next) {
  overlayConfig = { ...overlayConfig, ...next };
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(getOverlayConfigPath(), JSON.stringify(overlayConfig, null, 2), 'utf8');
  } catch { /* ignore */ }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('overlay:config-changed', overlayConfig);
  }
  pushOverlayState();
  rebuildTrayMenu();
  return overlayConfig;
}

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadSavedWindowBounds() {
  const defaultBounds = { width: 1160, height: 740 };
  try {
    const file = getWindowStatePath();
    if (!fs.existsSync(file)) return defaultBounds;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!data || typeof data.width !== 'number' || typeof data.height !== 'number') return defaultBounds;
    const width = Math.max(420, data.width);
    const height = Math.max(600, data.height);
    if (typeof data.x === 'number' && typeof data.y === 'number') {
      const fitsDisplay = screen.getAllDisplays().some(d => {
        const wa = d.workArea;
        return data.x < wa.x + wa.width - 80 &&
          data.x + width > wa.x + 80 &&
          data.y < wa.y + wa.height - 80 &&
          data.y + height > wa.y + 80;
      });
      if (fitsDisplay) return { x: data.x, y: data.y, width, height };
    }
    return { width, height };
  } catch {
    return defaultBounds;
  }
}

function saveWindowBoundsNow() {
  if (!mainWindow || mainWindow.isDestroyed() || isCompactMode) return;
  if (mainWindow.isMaximized() || mainWindow.isMinimized()) return;
  try {
    const b = mainWindow.getBounds();
    savedFullBounds = b;
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(b), 'utf8');
  } catch { /* ignore */ }
}

function scheduleSaveWindowBounds() {
  if (isCompactMode) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveWindowBoundsNow, 400);
}

// Enforce single desktop app instance
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (!mainWindow.isVisible()) mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function getWinState() {
  return {
    alwaysOnTop: mainWindow ? mainWindow.isAlwaysOnTop() : false,
    compactMode: isCompactMode,
    minimizeToTray
  };
}

function broadcastWinState() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('win:state-changed', getWinState());
  }
  rebuildTrayMenu();
}

function setCompactCompanionMode(enable) {
  if (!mainWindow) return getWinState();
  isCompactMode = Boolean(enable);
  const workArea = screen.getPrimaryDisplay().workArea;

  if (isCompactMode) {
    if (!mainWindow.isMaximized()) {
      savedFullBounds = mainWindow.getBounds();
    } else {
      mainWindow.unmaximize();
    }
    const compW = 440;
    const compH = Math.min(880, workArea.height - 24);
    const compX = workArea.x + workArea.width - compW - 12;
    const compY = workArea.y + 12;
    mainWindow.setBounds({ x: compX, y: compY, width: compW, height: compH }, true);
    mainWindow.setAlwaysOnTop(true, 'normal');
  } else {
    mainWindow.setAlwaysOnTop(false);
    const w = Math.min(savedFullBounds.width || 1160, workArea.width - 40);
    const h = Math.min(savedFullBounds.height || 740, workArea.height - 40);
    const x = typeof savedFullBounds.x === 'number'
      ? Math.max(workArea.x, Math.min(savedFullBounds.x, workArea.x + workArea.width - w))
      : workArea.x + Math.round((workArea.width - w) / 2);
    const y = typeof savedFullBounds.y === 'number'
      ? Math.max(workArea.y, Math.min(savedFullBounds.y, workArea.y + workArea.height - h))
      : workArea.y + Math.round((workArea.height - h) / 2);
    mainWindow.setBounds({ x, y, width: w, height: h }, true);
  }
  broadcastWinState();
  return getWinState();
}

function rebuildTrayMenu() {
  if (!tray) return;
  const pinned = mainWindow ? mainWindow.isAlwaysOnTop() : false;
  const menu = Menu.buildFromTemplate([
    {
      label: 'Abrir MAVA#NKP LoL Coach',
      click: () => {
        if (!mainWindow) return;
        mainWindow.show();
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
    },
    { type: 'separator' },
    {
      label: '⚡ Modo Itero Compacto (Junto al Cliente LoL)',
      type: 'checkbox',
      checked: isCompactMode,
      click: () => {
        mainWindow?.show();
        setCompactCompanionMode(!isCompactMode);
      }
    },
    {
      label: '📌 Fijar Siempre Visible (Always on Top)',
      type: 'checkbox',
      checked: pinned,
      click: () => {
        if (!mainWindow) return;
        mainWindow.setAlwaysOnTop(!pinned, 'normal');
        broadcastWinState();
      }
    },
    {
      label: '🎯 Overlays In-Game Activos',
      type: 'checkbox',
      checked: overlayConfig.enabled,
      click: () => {
        saveOverlayConfig({ enabled: !overlayConfig.enabled });
      }
    },
    {
      label: '✋ Mover Posición Overlays (Arrastrar)',
      type: 'checkbox',
      checked: overlayEditMode,
      click: () => {
        setOverlayEditMode(!overlayEditMode);
      }
    },
    {
      label: 'Mantener activo en bandeja al cerrar ventana',
      type: 'checkbox',
      checked: minimizeToTray,
      click: () => {
        minimizeToTray = !minimizeToTray;
        rebuildTrayMenu();
      }
    },
    { type: 'separator' },
    {
      label: 'Salir por completo',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
}

function setupTray() {
  const trayImg = nativeImage.createFromPath(TRAY_PNG);
  tray = new Tray(trayImg);
  tray.setToolTip('MAVA#NKP · High-Elo LoL Coach (Auto-Champ Select Activo)');
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible() && !mainWindow.isMinimized()) {
      mainWindow.focus();
    } else {
      mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  rebuildTrayMenu();
}

function setOverlayEditMode(enable) {
  overlayEditMode = Boolean(enable);
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    if (overlayEditMode) {
      const b = screen.getPrimaryDisplay().bounds;
      overlayWindow.setBounds(b);
      overlayWindow.setAlwaysOnTop(true, 'screen-saver');
      overlayWindow.setIgnoreMouseEvents(false);
      overlayWindow.showInactive();
    } else {
      overlayWindow.setIgnoreMouseEvents(true, { forward: true });
    }
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('overlay:edit-mode-changed', overlayEditMode);
  }
  pushOverlayState();
  rebuildTrayMenu();
  return overlayEditMode;
}

function pushOverlayState() {
  if (!overlayWindow || overlayWindow.isDestroyed() || !lastOverlayPayload) return;
  overlayWindow.webContents.send('overlay:state', {
    state: lastOverlayPayload,
    config: overlayConfig,
    tabHeld: tabHeldState,
    editMode: overlayEditMode
  });
}

function startTabKeyWatcher() {
  if (process.platform !== 'win32' || tabWatcherProc) return;
  const psScript = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class KeyProbe {
  [DllImport("user32.dll")]
  public static extern short GetAsyncKeyState(int vKey);
}
"@
$prev = -1
while ($true) {
  $down = (([KeyProbe]::GetAsyncKeyState(0x09) -band 0x8000) -ne 0)
  $val = if ($down) { 1 } else { 0 }
  if ($val -ne $prev) {
    [Console]::Out.WriteLine($val)
    [Console]::Out.Flush()
    $prev = $val
  }
  Start-Sleep -Milliseconds 55
}
`;
  try {
    tabWatcherProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    tabWatcherProc.stdout.on('data', chunk => {
      const lines = String(chunk).trim().split(/\r?\n/);
      const last = lines[lines.length - 1];
      const next = last === '1';
      if (next !== tabHeldState) {
        tabHeldState = next;
        pushOverlayState();
      }
    });
    tabWatcherProc.on('exit', () => {
      tabWatcherProc = null;
      tabHeldState = false;
    });
  } catch {
    tabWatcherProc = null;
  }
}

function stopTabKeyWatcher() {
  if (tabWatcherProc) {
    try { tabWatcherProc.kill(); } catch { /* ignore */ }
    tabWatcherProc = null;
    tabHeldState = false;
  }
}

async function createOverlayWindow() {
  const disp = screen.getPrimaryDisplay().bounds;
  overlayWindow = new BrowserWindow({
    x: disp.x,
    y: disp.y,
    width: disp.width,
    height: disp.height,
    transparent: true,
    frame: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    fullscreenable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'overlay-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  overlayWindow.setIgnoreMouseEvents(true, { forward: true });
  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  await overlayWindow.loadFile(path.join(__dirname, 'overlay.html'));

  screen.on('display-metrics-changed', () => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    const b = screen.getPrimaryDisplay().bounds;
    overlayWindow.setBounds(b);
  });
}

function startOverlayPollLoop() {
  setInterval(async () => {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/api/overlays/state`);
      if (!res.ok) return;
      const st = await res.json();
      lastOverlayPayload = st;

      const shouldShow = Boolean(overlayConfig.enabled && (st.inGame || st.isPreview || overlayEditMode));
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        if (shouldShow) {
          if (!overlayWindow.isVisible()) {
            const b = screen.getPrimaryDisplay().bounds;
            overlayWindow.setBounds(b);
            overlayWindow.setAlwaysOnTop(true, 'screen-saver');
            overlayWindow.setIgnoreMouseEvents(!overlayEditMode, overlayEditMode ? undefined : { forward: true });
            overlayWindow.showInactive();
          }
          startTabKeyWatcher();
          pushOverlayState();
        } else {
          if (overlayWindow.isVisible()) overlayWindow.hide();
          stopTabKeyWatcher();
        }
      }
    } catch { /* ignore */ }
  }, 700);
}

// Background watcher: automatically pops up the Desktop App when League of Legends enters ChampSelect!
function startChampSelectAutoPopup() {
  setInterval(async () => {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/api/live/state`);
      if (!res.ok) return;
      const data = await res.json();
      const phase = data?.client?.phase || 'Offline';

      if (phase === 'ChampSelect' && lastLolPhase !== 'ChampSelect') {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (!mainWindow.isVisible()) mainWindow.show();
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.focus();
        }
      }
      lastLolPhase = phase;
    } catch { /* ignore */ }
  }, 2500);
}

async function createWindow() {
  app.setAppUserModelId(APP_ID);

  // Boot embedded backend server (or reuse port 4173 seamlessly if already active)
  const serverModuleUrl = pathToFileURL(path.join(__dirname, '..', 'server.mjs')).href;
  const { startCoachServer } = await import(serverModuleUrl);
  await startCoachServer(PORT);

  const initialBounds = loadSavedWindowBounds();
  savedFullBounds = initialBounds;

  mainWindow = new BrowserWindow({
    width: initialBounds.width,
    height: initialBounds.height,
    ...(typeof initialBounds.x === 'number' && typeof initialBounds.y === 'number'
      ? { x: initialBounds.x, y: initialBounds.y }
      : { center: true }),
    minWidth: 420,
    minHeight: 600,
    show: true,
    title: 'MAVA#NKP · High-Elo LoL Coach',
    icon: nativeImage.createFromPath(process.platform === 'win32' ? ICON_ICO : ICON_PNG),
    backgroundColor: '#060912',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0a0f1c',
      symbolColor: '#cbd5e1',
      height: 38
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (process.platform === 'win32') {
    const appRoot = path.resolve(__dirname, '..');
    mainWindow.setAppDetails({
      appId: APP_ID,
      appIconPath: ICON_ICO,
      appIconIndex: 0,
      relaunchCommand: `"${process.execPath}" "${appRoot}"`,
      relaunchDisplayName: 'MAVA LoL Coach'
    });
  }

  mainWindow.on('resize', scheduleSaveWindowBounds);
  mainWindow.on('move', scheduleSaveWindowBounds);

  // Open external links (like OP.GG) in the user's system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.includes('127.0.0.1') && !url.includes('localhost')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('close', event => {
    saveWindowBoundsNow();
    if (!isQuitting && minimizeToTray && process.env.MAVA_DISABLE_TRAY !== '1') {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  await mainWindow.loadURL(`http://127.0.0.1:${PORT}/`);
  mainWindow.show();
  mainWindow.focus();
  loadOverlayConfig();
  await createOverlayWindow();
  setupTray();
  startChampSelectAutoPopup();
  startOverlayPollLoop();
}

ipcMain.handle('win:toggle-pin', () => {
  if (!mainWindow) return getWinState();
  const next = !mainWindow.isAlwaysOnTop();
  mainWindow.setAlwaysOnTop(next, 'normal');
  broadcastWinState();
  return getWinState();
});

ipcMain.handle('win:toggle-compact', () => {
  return setCompactCompanionMode(!isCompactMode);
});

ipcMain.handle('win:get-state', () => getWinState());
ipcMain.handle('overlay:get-config', () => loadOverlayConfig());
ipcMain.handle('overlay:set-config', (_event, cfg) => saveOverlayConfig(cfg || {}));
ipcMain.handle('overlay:set-edit-mode', (_event, enable) => setOverlayEditMode(enable));

app.on('will-quit', () => {
  stopTabKeyWatcher();
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  stopTabKeyWatcher();
  if (process.platform !== 'darwin') app.quit();
});
