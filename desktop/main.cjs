// Native Desktop Shell (Itero-Style Companion App) for MAVA#NKP High-Elo LoL Coach
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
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
let tray = null;
let isQuitting = false;
let minimizeToTray = true;
let isCompactMode = false;
let savedFullBounds = { width: 1160, height: 740 };
let lastLolPhase = 'Offline';
let saveTimer = null;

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
  setupTray();
  startChampSelectAutoPopup();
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

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
