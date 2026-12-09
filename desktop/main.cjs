// Native Desktop Shell (Itero-Style Companion App) for MAVA#NKP High-Elo LoL Coach
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, nativeImage, desktopCapturer, session, globalShortcut } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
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
let oToggleState = false;
let tabWatcherProc = null;
let mayhemOcrProc = null;
let mayhemOcrBusy = false;
let stopMacroStudioFn = null;
let killManagedMacroStudioSyncFn = null;
let lastOverlayPayload = null;
let overlayEditMode = false;
let lolWindowBounds = null;
let recorderWorkerWin = null;
let recorderBridgeRef = null;
let displayMediaHandlerInstalled = false;
const recDesktopState = {
  idleTicks: 0,
  lastMatchMeta: null,
  testStopTimer: null
};

const DEFAULT_YTM_CONFIG = {
  globalHotkeys: true,
  overlayMini: true
};
let ytmConfig = { ...DEFAULT_YTM_CONFIG };
const lastYtmState = {
  title: '',
  artist: '',
  artwork: '',
  playing: false,
  trackChangedAt: 0
};

const DEFAULT_OVERLAY_CONFIG = {
  enabled: true,
  autoHudSync: true,
  showTabGold: true,
  showCsBenchmark: true,
  showSkillHighlight: true,
  showJungleWard: true,
  showAllyUlts: true,
  showEnemyCooldownsTab: true,
  showAdaptiveBuildHud: true,
  showMayhemAugments: true,
  showMayhemBuildsHud: true,
  forceMayhemMode: false,
  showLoadingScout: true,
  opacity: 0.95,
  csTargetLeague: 'AUTO',
  csX: 1260,
  csY: 12,
  adaptiveHudX: 1520,
  adaptiveHudY: 66,
  wardX: null,
  wardY: 52,
  allyUltsX: 18,
  allyUltsBottomPx: 235,
  enemyCdTopPx: 590,
  enemyCdOffsetX: 0,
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
  loadingColStepPx: 316,
  loadingOffsetX: 0,
  loadingScale: 1.0
};
let overlayConfig = { ...DEFAULT_OVERLAY_CONFIG };
let overlayInteractiveHover = false;

function getOverlayConfigPath() {
  return path.join(app.getPath('userData'), 'overlay-config.json');
}

function loadOverlayConfig() {
  try {
    const file = getOverlayConfigPath();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      overlayConfig = { ...DEFAULT_OVERLAY_CONFIG, ...parsed };
      // Upgrade old misaligned TAB or off-screen CS defaults while keeping customized positions
      if ((parsed.tabTopPx === 196 && parsed.tabFirstRowOffsetPx === 74 && parsed.tabRowHeightPx === 56) ||
          (parsed.tabTopPx === 218 && parsed.tabFirstRowOffsetPx === 92 && parsed.tabRowHeightPx === 72) ||
          (parsed.tabTopPx === 274 && parsed.tabFirstRowOffsetPx === 88 && parsed.tabRowHeightPx === 62)) {
        overlayConfig.tabTopPx = 268;
        overlayConfig.tabFirstRowOffsetPx = 95;
        overlayConfig.tabRowHeightPx = 66;
      }
      if ((parsed.csX === 1550 && parsed.csY === 31) || (parsed.csX === 1470 && parsed.csY === 8)) {
        overlayConfig.csX = 1260;
        overlayConfig.csY = 12;
      }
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
  pushOverlayState(true);
  rebuildTrayMenu();
  return overlayEditMode;
}

let lastAppliedOverlayBounds = null;
let lastOverlayPushSig = '';
let emptyOverlayHideTimer = null;

function sameRectBounds(a, b) {
  return Boolean(a && b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);
}

function isAramOverlayState(st) {
  if (!st) return false;
  const gm = String(st.gameMode || '').toUpperCase();
  return Boolean(st.isAram || gm === 'ARAM' || gm === 'KIWI' || gm === 'CHERRY');
}

function hasVisibleOverlayContent(st, cfg, tabActive, editMode) {
  if (!cfg?.enabled) return false;
  if (editMode) return true;
  if (!st) return false;
  if (Boolean(st.recorder?.toast) || Boolean(st.recorder?.recording && st.recorder?.showDot !== false)) return true;
  if (Boolean(st.ytm?.showOnOverlay && st.ytm?.title)) return true;
  if (st.isPreview || st.previewLoadingSim) return true;
  if (st.isLoadingScreen) return Boolean(cfg.showLoadingScout !== false && st.loadingScout);
  if (!st.inGame) return false;

  const isAramState = isAramOverlayState(st);
  const isMayhem = Boolean(isAramState && st.mayhem?.activeMode);
  if (isMayhem) {
    if (cfg.showMayhemAugments !== false && st.mayhem?.offeredCards?.length) return true;
    if (tabActive && cfg.showMayhemBuildsHud !== false && st.mayhem?.builds?.length) return true;
  } else {
    if (cfg.showCsBenchmark !== false && st.csBenchmark) return true;
    if (cfg.showSkillHighlight && st.skillPlan?.hasPendingPoint) return true;
    if (cfg.showJungleWard && st.wardAdvisor?.active) return true;
    if (cfg.showAdaptiveBuildHud !== false && st.adaptiveBuild?.nextBuy) return true;
  }
  if (cfg.showAllyUlts !== false && st.cooldownBoard?.allyTeammateUlts?.length) return true;
  if (tabActive && cfg.showTabGold !== false && st.tabGold) return true;
  if (tabActive && cfg.showEnemyCooldownsTab !== false && st.cooldownBoard?.enemies?.length) return true;
  return false;
}

function syncOverlayWindowVisibility(immediateHide = false) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const st = lastOverlayPayload;
  const tabActive = Boolean(tabHeldState || oToggleState || st?.previewTabHeld);
  const visibleNeeded = hasVisibleOverlayContent(st, overlayConfig, tabActive, overlayEditMode);

  if (visibleNeeded) {
    if (emptyOverlayHideTimer) {
      clearTimeout(emptyOverlayHideTimer);
      emptyOverlayHideTimer = null;
    }
    const targetBounds = ((st?.inGame || st?.isLoadingScreen) && lolWindowBounds) ? lolWindowBounds : screen.getPrimaryDisplay().bounds;
    const shouldIgnore = !overlayEditMode && !overlayInteractiveHover;
    if (!overlayWindow.isVisible()) {
      lastAppliedOverlayBounds = targetBounds;
      overlayWindow.setBounds(targetBounds);
      overlayWindow.setAlwaysOnTop(true, 'screen-saver');
      overlayWindow.setIgnoreMouseEvents(shouldIgnore, shouldIgnore ? { forward: true } : undefined);
      overlayWindow.showInactive();
    } else if ((st?.inGame || st?.isLoadingScreen) && lolWindowBounds && !sameRectBounds(lastAppliedOverlayBounds, targetBounds)) {
      lastAppliedOverlayBounds = targetBounds;
      overlayWindow.setBounds(targetBounds);
    }
  } else if (overlayWindow.isVisible()) {
    const doHide = () => {
      emptyOverlayHideTimer = null;
      if (!overlayWindow || overlayWindow.isDestroyed()) return;
      const curTab = Boolean(tabHeldState || oToggleState || lastOverlayPayload?.previewTabHeld);
      if (hasVisibleOverlayContent(lastOverlayPayload, overlayConfig, curTab, overlayEditMode)) return;
      overlayInteractiveHover = false;
      lastAppliedOverlayBounds = null;
      lastOverlayPushSig = '';
      overlayWindow.hide();
    };
    if (immediateHide) {
      if (emptyOverlayHideTimer) {
        clearTimeout(emptyOverlayHideTimer);
        emptyOverlayHideTimer = null;
      }
      doHide();
    } else if (!emptyOverlayHideTimer) {
      emptyOverlayHideTimer = setTimeout(doHide, 1200);
    }
  }
}

function buildOverlaySig(st, cfg, tabActive, editMode) {
  if (!st || !cfg?.enabled) return 'off';
  const cards = (st.mayhem?.offeredCards || []).map(c => `${c.id}:${c.tier}:${Math.round((c.fx || 0) * 100)}`).join(',');
  const buildsKey = (tabActive || editMode) ? (st.mayhem?.builds || []).map(b => `${b.archetypeKey}:${b.winRatePct}`).join(',') : '';
  const cdAllys = (cfg.showAllyUlts !== false ? (st.cooldownBoard?.allyTeammateUlts || []) : [])
    .map(u => `${u.ult?.timerKey}:${u.ult?.active ? u.ult.expiresAtMs : (u.ult?.unlocked ? u.ult.cdSec : -1)}`)
    .join(',');
  const cdEnemies = (tabActive || editMode) && cfg.showEnemyCooldownsTab !== false
    ? (st.cooldownBoard?.enemies || [])
        .map(e => `${e.championName}:${e.level}:${e.spellD?.expiresAtMs || 0}:${e.spellF?.expiresAtMs || 0}:${e.ult?.expiresAtMs || 0}:${(e.autoRuneTags || []).length}`)
        .join(',')
    : '';
  const csKey = !st.mayhem?.activeMode && cfg.showCsBenchmark !== false && st.csBenchmark
    ? `${st.csBenchmark.cs}:${st.csBenchmark.status}:${st.csBenchmark.vsEnemyCsDiff}`
    : '';
  const tabKey = (tabActive || editMode) && cfg.showTabGold !== false && st.tabGold
    ? `${st.tabGold.myTeamGold}:${st.tabGold.enemyTeamGold}`
    : '';
  const spKey = !st.mayhem?.activeMode && cfg.showSkillHighlight && st.skillPlan?.hasPendingPoint
    ? `${st.skillPlan.recommendedKey}`
    : '';
  const adKey = !st.mayhem?.activeMode && cfg.showAdaptiveBuildHud !== false && st.adaptiveBuild?.nextBuy
    ? `${st.adaptiveBuild.nextBuy.name}:${st.adaptiveBuild.nextBuy.readyNow ? 1 : 0}:${st.adaptiveBuild.nextBuy.goldNeeded}`
    : '';
  const lsKey = (st.isLoadingScreen || st.previewLoadingSim)
    ? `${st.loadingScout?.loadedCount || 0}:${st.loadingScout?.done ? 1 : 0}`
    : '';
  const wardKey = !st.mayhem?.activeMode && cfg.showJungleWard && st.wardAdvisor?.active ? st.wardAdvisor.title : '';
  const recKey = `${st.recorder?.recording ? 1 : 0}:${st.recorder?.showDot ? 1 : 0}:${st.recorder?.hotkey || ''}:${st.recorder?.toast?.id || ''}`;
  const ytmKey = st.ytm?.showOnOverlay ? `${st.ytm.title}:${st.ytm.playing ? 1 : 0}` : '';
  return [
    st.inGame ? 1 : 0, st.isLoadingScreen ? 1 : 0, st.isPreview ? 1 : 0, st.previewTabHeld ? 1 : 0,
    st.mayhem?.activeMode ? 1 : 0, tabActive ? 1 : 0, editMode ? 1 : 0,
    cfg.opacity, cfg.autoHudSync, cfg.mayhemScale, cfg.mayhemOffsetX, cfg.mayhemCardOffsetY,
    cfg.mayhemBuildsX, cfg.mayhemBuildsY, cfg.showMayhemAugments, cfg.showMayhemBuildsHud,
    cards, buildsKey, cdAllys, cdEnemies, csKey, tabKey, spKey, adKey, lsKey, wardKey, recKey, ytmKey
  ].join('|');
}

function pushOverlayState(force = false) {
  if (!overlayWindow || overlayWindow.isDestroyed() || !lastOverlayPayload) return;
  const tabActive = Boolean(tabHeldState || oToggleState || lastOverlayPayload.previewTabHeld);
  const showYtmPill = Boolean(
    ytmConfig.overlayMini &&
    lastYtmState.title &&
    (lastOverlayPayload.inGame || lastOverlayPayload.isPreview) &&
    (tabActive || (Date.now() - Number(lastYtmState.trackChangedAt || 0)) < 3800)
  );
  lastOverlayPayload.ytm = showYtmPill
    ? {
        title: lastYtmState.title,
        artist: lastYtmState.artist,
        artwork: lastYtmState.artwork,
        playing: lastYtmState.playing,
        showOnOverlay: true
      }
    : null;
  syncOverlayWindowVisibility(false);
  const sig = buildOverlaySig(lastOverlayPayload, overlayConfig, tabActive, overlayEditMode);
  if (!force && sig === lastOverlayPushSig) return;
  lastOverlayPushSig = sig;
  overlayWindow.webContents.send('overlay:state', {
    state: lastOverlayPayload,
    config: overlayConfig,
    tabHeld: Boolean(tabHeldState || oToggleState),
    editMode: overlayEditMode
  });
}

function startTabKeyWatcher() {
  if (process.platform !== 'win32' || tabWatcherProc) return;
  const psScript = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class LolHudProbe {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [StructLayout(LayoutKind.Sequential)]
  public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hWnd, ref POINT lpPoint);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  public static string Poll(ref int oPrev, ref int escPrev, ref bool oState, int[] clipPrev) {
    bool tabDown = (GetAsyncKeyState(0x09) & 0x8000) != 0;
    IntPtr lolHwnd = FindWindow(null, "League of Legends (TM) Client");
    bool isFg = lolHwnd != IntPtr.Zero && GetForegroundWindow() == lolHwnd;
    int oCur = (GetAsyncKeyState(0x4F) & 0x8000) != 0 ? 1 : 0;
    int escCur = (GetAsyncKeyState(0x1B) & 0x8000) != 0 ? 1 : 0;
    if (isFg && oCur == 1 && oPrev == 0) oState = !oState;
    if (escCur == 1 && escPrev == 0) oState = false;
    if (tabDown) oState = false;
    oPrev = oCur;
    escPrev = escCur;
    int[] vks = new int[] { 0x77, 0x78, 0x79, 0x7A, 0x2D, 0x05, 0x06 };
    string[] vkNames = new string[] { "F8", "F9", "F10", "F11", "INSERT", "XBUTTON1", "XBUTTON2" };
    string clipKey = "";
    for (int i = 0; i < vks.Length; i++) {
      int kCur = (GetAsyncKeyState(vks[i]) & 0x8000) != 0 ? 1 : 0;
      if (kCur == 1 && clipPrev[i] == 0) clipKey = vkNames[i];
      clipPrev[i] = kCur;
    }
    string rectStr = "0,0,0,0";
    if (lolHwnd != IntPtr.Zero && !IsIconic(lolHwnd)) {
      RECT rc; POINT pt = new POINT { X = 0, Y = 0 };
      if (GetClientRect(lolHwnd, out rc) && ClientToScreen(lolHwnd, ref pt)) {
        int w = rc.Right - rc.Left;
        int h = rc.Bottom - rc.Top;
        if (w > 200 && h > 200) rectStr = pt.X + "," + pt.Y + "," + w + "," + h;
      }
    }
    return (tabDown ? "1" : "0") + "|" + (oState ? "1" : "0") + "|" + rectStr + "|" + clipKey;
  }
}
"@
$prevLine = ""
$oPrev = 0
$escPrev = 0
$oState = $false
$clipPrev = New-Object int[] 7
while ($true) {
  $line = [LolHudProbe]::Poll([ref]$oPrev, [ref]$escPrev, [ref]$oState, $clipPrev)
  if ($line -ne $prevLine) {
    [Console]::Out.WriteLine($line)
    [Console]::Out.Flush()
    $prevLine = $line
  }
  Start-Sleep -Milliseconds 80
}
`;
  try {
    tabWatcherProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    tabWatcherProc.stdout.on('data', chunk => {
      const lines = String(chunk).trim().split(/\r?\n/);
      const last = lines[lines.length - 1] || '';
      const [tStr, oStr, rectStr, clipKeyRaw] = last.split('|');
      const nextTab = tStr === '1';
      const nextO = oStr === '1';
      let changed = nextTab !== tabHeldState || nextO !== oToggleState;
      tabHeldState = nextTab;
      oToggleState = nextO;

      if (clipKeyRaw && recorderBridgeRef) {
        const recCfg = recorderBridgeRef.getRecorderConfig();
        const recStatus = recorderBridgeRef.getRecorderStatusPayload();
        if (recStatus?.active?.recording && String(clipKeyRaw).toUpperCase() === String(recCfg?.hotkey || 'F9').toUpperCase()) {
          recorderBridgeRef.triggerManualClip(clipKeyRaw);
          if (lastOverlayPayload) {
            lastOverlayPayload.recorder = {
              ...(lastOverlayPayload.recorder || {}),
              recording: true,
              toast: recorderBridgeRef.getRecorderStatusPayload().toast
            };
            changed = true;
          }
        }
      }

      if (rectStr) {
        const [rx, ry, rw, rh] = rectStr.split(',').map(Number);
        if (rw > 200 && rh > 200) {
          const dip = (overlayWindow && !overlayWindow.isDestroyed())
            ? screen.screenToDipRect(overlayWindow, { x: rx, y: ry, width: rw, height: rh })
            : { x: rx, y: ry, width: rw, height: rh };
          const same = lolWindowBounds &&
            lolWindowBounds.x === dip.x && lolWindowBounds.y === dip.y &&
            lolWindowBounds.width === dip.width && lolWindowBounds.height === dip.height;
          if (!same) {
            lolWindowBounds = dip;
            if (overlayWindow && !overlayWindow.isDestroyed() && overlayWindow.isVisible() && (lastOverlayPayload?.inGame || lastOverlayPayload?.isLoadingScreen)) {
              if (!sameRectBounds(lastAppliedOverlayBounds, dip)) {
                lastAppliedOverlayBounds = dip;
                overlayWindow.setBounds(dip);
              }
            }
            changed = true;
          }
        }
      }
      if (changed) pushOverlayState(true);
    });
    tabWatcherProc.on('exit', () => {
      tabWatcherProc = null;
      tabHeldState = false;
      oToggleState = false;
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
    oToggleState = false;
  }
}

function startMayhemOcrWatcher() {
  if (process.platform !== 'win32' || mayhemOcrProc) return;
  const psScript = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName System.Drawing
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Foundation, ContentType = WindowsRuntime]

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public class OcrFrameResult {
  public bool Changed;
  public bool SkipBright;
  public double DarkFrac;
  public double Scale;
  public int ScaledW;
  public int ScaledH;
  public byte[] HcBmpBytes;
}

public static class MayhemWinProbe {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hWnd, ref POINT lpPoint);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();

  private static Bitmap _capBmp;
  private static Graphics _capG;
  private static Bitmap _ocrBmp;
  private static Graphics _ocrG;
  private static Bitmap _hcBmp;
  private static int _lastCw = 0, _lastCh = 0, _lastNw = 0, _lastNh = 0;
  private static byte[] _hcBuf;
  private static byte[] _prevSig;
  private static readonly byte[] _curSig = new byte[48 * 14];
  private static readonly MemoryStream _bmpStream = new MemoryStream(1024 * 1024);

  public static void ThresholdBgrBuffer(byte[] buf, int len) {
    for (int i = 0; i < len - 2; i += 3) {
      int b = buf[i], g = buf[i + 1], r = buf[i + 2];
      if ((r >= 142 && g >= 130 && b >= 92) || ((r + g + b) >= 415)) {
        buf[i] = 0; buf[i + 1] = 0; buf[i + 2] = 0;
      } else {
        buf[i] = 255; buf[i + 1] = 255; buf[i + 2] = 255;
      }
    }
  }

  public static int[] ProbeClientRect(IntPtr hwnd) {
    if (hwnd == IntPtr.Zero || IsIconic(hwnd)) return null;
    RECT rc;
    POINT pt = new POINT { X = 0, Y = 0 };
    if (!GetClientRect(hwnd, out rc) || !ClientToScreen(hwnd, ref pt)) return null;
    int cw = rc.Right - rc.Left;
    int ch = rc.Bottom - rc.Top;
    if (cw < 400 || ch < 300) return null;
    return new int[] { pt.X, pt.Y, cw, ch };
  }

  public static OcrFrameResult PrepareOcrFrame(int sx, int sy, int cropW, int cropH, bool cardsOpen, int idleTicks) {
    if (_capBmp == null || _lastCw != cropW || _lastCh != cropH) {
      if (_capG != null) _capG.Dispose();
      if (_capBmp != null) _capBmp.Dispose();
      _capBmp = new Bitmap(cropW, cropH, PixelFormat.Format24bppRgb);
      _capG = Graphics.FromImage(_capBmp);
      _lastCw = cropW; _lastCh = cropH;
      _prevSig = null;
    }

    try {
      _capG.CopyFromScreen(sx, sy, 0, 0, new Size(cropW, cropH), CopyPixelOperation.SourceCopy);
    } catch {
      return new OcrFrameResult();
    }
    return ProcessBitmapFrame(_capBmp, cropW, cropH, cardsOpen, idleTicks);
  }

  public static OcrFrameResult ProcessBitmapFrame(Bitmap bmp, int cropW, int cropH, bool cardsOpen, int idleTicks) {
    OcrFrameResult res = new OcrFrameResult();
    if (bmp == null) return res;
    Rectangle capRect = new Rectangle(0, 0, cropW, cropH);
    BitmapData capBd = bmp.LockBits(capRect, ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
    int capStride = Math.Abs(capBd.Stride);
    IntPtr scan0 = capBd.Scan0;

    const int cols = 48, rows = 14;
    long sad = 0;
    int darkCnt = 0;
    int sigIdx = 0;
    for (int r = 0; r < rows; r++) {
      int py = (int)(((r + 0.5) * cropH) / rows);
      int rowOff = py * capStride;
      for (int c = 0; c < cols; c++) {
        int px = (int)(((c + 0.5) * cropW) / cols);
        int off = rowOff + px * 3;
        byte bb = Marshal.ReadByte(scan0, off);
        byte gg = Marshal.ReadByte(scan0, off + 1);
        byte rr = Marshal.ReadByte(scan0, off + 2);
        byte lum = (byte)((rr + gg + bb) / 3);
        _curSig[sigIdx] = lum;
        if (_prevSig != null) sad += Math.Abs(lum - _prevSig[sigIdx]);
        if (rr < 54 && gg < 60 && bb < 78) darkCnt++;
        sigIdx++;
      }
    }
    bmp.UnlockBits(capBd);

    double avgDiff = _prevSig != null ? (sad / (double)(cols * rows)) : 999.0;
    res.DarkFrac = darkCnt / (double)(cols * rows);

    if (_prevSig != null) {
      if (cardsOpen && avgDiff <= 8.5 && idleTicks < 20) { res.Changed = false; return res; }
      if (!cardsOpen && avgDiff <= 6.5 && idleTicks < 14) { res.Changed = false; return res; }
    }

    if (_prevSig == null) _prevSig = new byte[cols * rows];
    Buffer.BlockCopy(_curSig, 0, _prevSig, 0, cols * rows);
    res.Changed = true;

    if (!cardsOpen && res.DarkFrac < 0.025) {
      res.SkipBright = true;
      return res;
    }

    double scale = Math.Max(1.25, Math.Min(1.70, 440.0 / Math.Max(1, cropH)));
    int nw = (int)(cropW * scale);
    int nh = (int)(cropH * scale);
    res.Scale = scale;
    res.ScaledW = nw;
    res.ScaledH = nh;

    if (_ocrBmp == null || _lastNw != nw || _lastNh != nh) {
      if (_ocrG != null) _ocrG.Dispose();
      if (_ocrBmp != null) _ocrBmp.Dispose();
      if (_hcBmp != null) _hcBmp.Dispose();
      _ocrBmp = new Bitmap(nw, nh, PixelFormat.Format24bppRgb);
      _ocrG = Graphics.FromImage(_ocrBmp);
      _ocrG.InterpolationMode = InterpolationMode.Bilinear;
      _hcBmp = new Bitmap(nw, nh, PixelFormat.Format24bppRgb);
      _lastNw = nw; _lastNh = nh;
    }

    _ocrG.DrawImage(bmp, 0, 0, nw, nh);

    Rectangle ocrRect = new Rectangle(0, 0, nw, nh);
    BitmapData srcBd = _ocrBmp.LockBits(ocrRect, ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
    int hcLen = Math.Abs(srcBd.Stride) * nh;
    if (_hcBuf == null || _hcBuf.Length < hcLen) _hcBuf = new byte[hcLen];
    Marshal.Copy(srcBd.Scan0, _hcBuf, 0, hcLen);
    _ocrBmp.UnlockBits(srcBd);

    ThresholdBgrBuffer(_hcBuf, hcLen);

    BitmapData hcBd = _hcBmp.LockBits(ocrRect, ImageLockMode.WriteOnly, PixelFormat.Format24bppRgb);
    Marshal.Copy(_hcBuf, 0, hcBd.Scan0, hcLen);
    _hcBmp.UnlockBits(hcBd);

    _bmpStream.SetLength(0);
    _hcBmp.Save(_bmpStream, ImageFormat.Bmp);
    res.HcBmpBytes = _bmpStream.ToArray();
    return res;
  }

  public static byte[] EncodeRawBmpBytes() {
    if (_ocrBmp == null) return null;
    _bmpStream.SetLength(0);
    _ocrBmp.Save(_bmpStream, ImageFormat.Bmp);
    return _bmpStream.ToArray();
  }
}
"@
[MayhemWinProbe]::SetProcessDPIAware() | Out-Null

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]
function Await-WinRT($op, [Type]$resType) {
  $t = $asTaskGeneric.MakeGenericMethod($resType).Invoke($null, @($op))
  $t.Wait(-1) | Out-Null
  return $t.Result
}

$eng = $null
$langTags = @('es-MX', 'es-419')
foreach ($tag in $langTags) {
  foreach ($avail in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
    if ($avail.LanguageTag -ieq $tag) {
      $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($avail)
      if ($eng) { break }
    }
  }
  if ($eng) { break }
}
if (-not $eng) {
  foreach ($avail in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
    if ($avail.LanguageTag -like 'es*') {
      $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($avail)
      if ($eng) { break }
    }
  }
}
if (-not $eng) { $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $eng) {
  foreach ($avail in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
    if ($avail.LanguageTag -like 'en*') {
      $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($avail)
      if ($eng) { break }
    }
  }
}
if (-not $eng) {
  foreach ($avail in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
    $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($avail)
    if ($eng) { break }
  }
}
if (-not $eng) { exit 0 }

function Invoke-OcrPassBytes([byte[]]$bytes) {
  if (-not $bytes -or $bytes.Length -eq 0) { return $null }
  $ras = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  $dec = $null
  $sbmp = $null
  try {
    $outStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForWrite($ras)
    $outStream.Write($bytes, 0, $bytes.Length)
    $outStream.Flush()
    $ras.Seek(0)
    $dec = Await-WinRT ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($ras)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $sbmp = Await-WinRT ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    return (Await-WinRT ($eng.RecognizeAsync($sbmp)) ([Windows.Media.Ocr.OcrResult]))
  } finally {
    if ($sbmp -is [System.IDisposable]) { $sbmp.Dispose() }
    if ($dec -is [System.IDisposable]) { $dec.Dispose() }
    $ras.Dispose()
  }
}

function Invoke-OcrPass([System.Drawing.Bitmap]$img) {
  $ms = New-Object System.IO.MemoryStream
  try {
    $img.Save($ms, [System.Drawing.Imaging.ImageFormat]::Bmp)
    return (Invoke-OcrPassBytes ($ms.ToArray()))
  } finally {
    $ms.Dispose()
  }
}

function Extract-LinePhrases($ocrRes, [double]$scale, [int]$cw, [int]$ch, [int]$nw) {
  $phrases = New-Object System.Collections.ArrayList
  if (-not $ocrRes -or -not $ocrRes.Lines) { return $phrases }
  foreach ($line in $ocrRes.Lines) {
    $lWords = @($line.Words)
    if ($lWords.Count -eq 0) { continue }
    $avgH = ($lWords | ForEach-Object { [double]$_.BoundingRect.Height } | Measure-Object -Average).Average
    if (-not $avgH -or $avgH -lt 8) { $avgH = 18.0 }
    $gapLimit = [Math]::Max($avgH * 2.1, $nw * 0.042)
    $sortedWords = $lWords | Sort-Object @{Expression={ [double]$_.BoundingRect.X }}

    $curText = ""
    $curX0 = 0.0; $curX1 = 0.0; $curCySum = 0.0; $curCount = 0; $prevRight = -999.0
    foreach ($wd in $sortedWords) {
      $r = $wd.BoundingRect
      $wx = [double]$r.X
      $wright = [double]($r.X + $r.Width)
      $wcy = [double]($r.Y + $r.Height * 0.5)
      if ($curCount -gt 0 -and ($wx - $prevRight) -le $gapLimit) {
        $curText += " " + $wd.Text
        if ($wright -gt $curX1) { $curX1 = $wright }
        $curCySum += $wcy
        $curCount++
      } else {
        if ($curCount -gt 0) {
          $cx = ($curX0 + $curX1) * 0.5
          $cy = $curCySum / $curCount
          $fx = [Math]::Round((0.12 * $cw + ($cx / $scale)) / $cw, 4)
          $fy = [Math]::Round((0.23 * $ch + ($cy / $scale)) / $ch, 4)
          $null = $phrases.Add([PSCustomObject]@{ text = $curText.Trim(); fx = $fx; fy = $fy })
        }
        $curText = $wd.Text
        $curX0 = $wx; $curX1 = $wright; $curCySum = $wcy; $curCount = 1
      }
      $prevRight = $wright
    }
    if ($curCount -gt 0) {
      $cx = ($curX0 + $curX1) * 0.5
      $cy = $curCySum / $curCount
      $fx = [Math]::Round((0.12 * $cw + ($cx / $scale)) / $cw, 4)
      $fy = [Math]::Round((0.23 * $ch + ($cy / $scale)) / $ch, 4)
      $null = $phrases.Add([PSCustomObject]@{ text = $curText.Trim(); fx = $fx; fy = $fy })
    }
  }
  return $phrases
}

$idleTicks = 0
$cardsOpen = $false
$emptySentCount = 2

while ($true) {
  $sleepMs = if ($cardsOpen) { 500 } else { 580 }
  Start-Sleep -Milliseconds $sleepMs

  $hwnd = [MayhemWinProbe]::FindWindow($null, "League of Legends (TM) Client")
  if ($hwnd -eq [IntPtr]::Zero) {
    $proc = Get-Process -Name "League of Legends" -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
    if ($proc) { $hwnd = $proc.MainWindowHandle }
  }
  if ($hwnd -eq [IntPtr]::Zero -or [MayhemWinProbe]::IsIconic($hwnd)) { continue }
  if ([MayhemWinProbe]::GetForegroundWindow() -ne $hwnd) { Start-Sleep -Milliseconds 250; continue }

  $rectArr = [MayhemWinProbe]::ProbeClientRect($hwnd)
  if (-not $rectArr) { continue }
  $cw = $rectArr[2]; $ch = $rectArr[3]
  $cropX = [int]($rectArr[0] + $cw * 0.12)
  $cropY = [int]($rectArr[1] + $ch * 0.23)
  $cropW = [int]($cw * 0.76)
  $cropH = [int]($ch * 0.37)

  $frame = [MayhemWinProbe]::PrepareOcrFrame($cropX, $cropY, $cropW, $cropH, $cardsOpen, $idleTicks)
  if (-not $frame.Changed) {
    $idleTicks++
    continue
  }
  $idleTicks = 0

  if ($frame.SkipBright) {
    $cardsOpen = $false
    if ($emptySentCount -lt 2) {
      $emptySentCount++
      [Console]::Out.WriteLine('{"phrases":[]}')
      [Console]::Out.Flush()
    }
    continue
  }

  $ocrRes = Invoke-OcrPassBytes $frame.HcBmpBytes
  $phrases = Extract-LinePhrases $ocrRes $frame.Scale $cw $ch $frame.ScaledW
  if ($phrases.Count -lt 2 -and $frame.DarkFrac -ge 0.14) {
    $rawBytes = [MayhemWinProbe]::EncodeRawBmpBytes()
    if ($rawBytes) {
      $rawRes = Invoke-OcrPassBytes $rawBytes
      $rawPhrases = Extract-LinePhrases $rawRes $frame.Scale $cw $ch $frame.ScaledW
      if ($rawPhrases.Count -gt $phrases.Count) {
        foreach ($rp in $rawPhrases) { $null = $phrases.Add($rp) }
      }
    }
  }

  if ($phrases.Count -gt 0) {
    $cardsOpen = ($phrases.Count -ge 2)
    $emptySentCount = 0
    $payload = [PSCustomObject]@{ phrases = @($phrases) } | ConvertTo-Json -Compress -Depth 3
    [Console]::Out.WriteLine($payload)
    [Console]::Out.Flush()
  } else {
    $cardsOpen = $false
    if ($emptySentCount -lt 2) {
      $emptySentCount++
      [Console]::Out.WriteLine('{"phrases":[]}')
      [Console]::Out.Flush()
    }
  }
}
`;
  try {
    const psDir = (typeof app?.isReady === 'function' && app.isReady()) ? app.getPath('userData') : os.tmpdir();
    fs.mkdirSync(psDir, { recursive: true });
    const psPath = path.join(psDir, 'mava-mayhem-ocr.ps1');
    fs.writeFileSync(psPath, '\uFEFF' + psScript, 'utf8');
    mayhemOcrProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psPath], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    mayhemOcrProc.stderr.on('data', d => {
      const msg = String(d || '').trim();
      if (msg) console.warn('[mayhem-ocr stderr]', msg.slice(0, 300));
    });
    let buf = '';
    let hadActivePhrases = false;
    mayhemOcrProc.stdout.on('data', async chunk => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      const last = [...lines].reverse().find(l => l.trim().startsWith('{'));
      if (!last || mayhemOcrBusy) return;
      mayhemOcrBusy = true;
      try {
        const parsed = JSON.parse(last);
        const phrases = Array.isArray(parsed?.phrases) ? parsed.phrases : [];
        await fetch(`http://127.0.0.1:${PORT}/api/mayhem/ocr`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phrases })
        });
        if (phrases.length > 0 || hadActivePhrases) {
          hadActivePhrases = phrases.length > 0;
          const targetLeague = encodeURIComponent(overlayConfig.csTargetLeague || 'AUTO');
          const allowForceParam = overlayConfig.forceMayhemMode && (!lastOverlayPayload?.inGame || isAramOverlayState(lastOverlayPayload));
          const forceFlag = allowForceParam ? '&forceMayhem=1' : '';
          const stRes = await fetch(`http://127.0.0.1:${PORT}/api/overlays/state?targetLeague=${targetLeague}${forceFlag}`);
          if (stRes.ok) {
            lastOverlayPayload = await stRes.json();
            pushOverlayState();
          }
        }
      } catch { /* ignore transient OCR JSON/fetch errors */ }
      finally {
        mayhemOcrBusy = false;
      }
    });
    mayhemOcrProc.on('exit', () => {
      mayhemOcrProc = null;
      mayhemOcrBusy = false;
    });
  } catch (err) {
    console.warn('[mayhem-ocr spawn failed]', err?.message || err);
    mayhemOcrProc = null;
  }
}

function stopMayhemOcrWatcher() {
  if (mayhemOcrProc) {
    try { mayhemOcrProc.kill(); } catch { /* ignore */ }
    mayhemOcrProc = null;
    mayhemOcrBusy = false;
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
    resizable: true,
    movable: true,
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
  let pollBusy = false;
  setInterval(async () => {
    if (pollBusy) return;
    pollBusy = true;
    try {
      const targetLeague = encodeURIComponent(overlayConfig.csTargetLeague || 'AUTO');
      const allowForceParam = overlayConfig.forceMayhemMode && (!lastOverlayPayload?.inGame || isAramOverlayState(lastOverlayPayload));
      const forceFlag = allowForceParam ? '&forceMayhem=1' : '';
      const res = await fetch(`http://127.0.0.1:${PORT}/api/overlays/state?targetLeague=${targetLeague}${forceFlag}`);
      if (!res.ok) return;
      const st = await res.json();
      lastOverlayPayload = st;

      const isAramFamily = isAramOverlayState(st);
      const shouldTrackMatch = Boolean(overlayConfig.enabled && (st.inGame || st.isLoadingScreen || st.isPreview || overlayEditMode));
      const wantsMayhemOcr = Boolean(
        overlayConfig.enabled &&
        overlayConfig.showMayhemAugments !== false &&
        st.inGame &&
        !st.isLoadingScreen &&
        isAramFamily &&
        (st.mayhem?.activeMode || st.gameMode === 'KIWI' || st.gameMode === 'CHERRY' || overlayConfig.forceMayhemMode)
      );
      if (wantsMayhemOcr) startMayhemOcrWatcher();
      else stopMayhemOcrWatcher();

      if (overlayWindow && !overlayWindow.isDestroyed()) {
        const isRecNow = Boolean(recorderBridgeRef?.getRecorderStatusPayload?.()?.active?.recording);
        if (shouldTrackMatch || isRecNow) {
          startTabKeyWatcher();
          pushOverlayState();
          syncOverlayWindowVisibility(false);
        } else {
          syncOverlayWindowVisibility(true);
          stopTabKeyWatcher();
        }
      }

      // Ascent-style Auto-Record on LoL InProgress & Auto-Finalize on Match End
      if (recorderBridgeRef) {
        const recCfg = recorderBridgeRef.getRecorderConfig();
        const recSt = recorderBridgeRef.getRecorderStatusPayload();
        const realInMatch = Boolean(st.inGame && !st.isLoadingScreen && !st.isPreview);
        if (realInMatch) {
          recDesktopState.idleTicks = 0;
          recDesktopState.lastMatchMeta = {
            champion: st.championName || 'Desconocido',
            championIcon: st.recorderMeta?.championIcon || '',
            enemyLaner: st.enemyLaner || '',
            gameMode: st.gameMode || 'SOLOQ',
            myPlayerName: st.recorderMeta?.myName || '',
            kda: st.recorderMeta?.myKda || ''
          };
          if (recCfg.enabled && recCfg.mode !== 'off' && !recSt.active.recording && !recSt.active.finalizing) {
            startDesktopRecording({
              matchKey: `${st.gameMode || 'SOLOQ'}_${st.championName || 'LoL'}`,
              meta: recDesktopState.lastMatchMeta,
              isTest: false
            });
          }
        } else if (recSt.active.recording && !recSt.active.isTest && !st.isLoadingScreen) {
          recDesktopState.idleTicks += 1;
          if (recDesktopState.idleTicks >= 3) {
            recDesktopState.idleTicks = 0;
            stopDesktopRecording({
              endKda: recDesktopState.lastMatchMeta?.kda || ''
            });
          }
        }
      }
    } catch { /* ignore */ }
    finally {
      pollBusy = false;
    }
  }, 1000);
}

// Background watcher: automatically pops up the Desktop App when League of Legends enters ChampSelect!
function startChampSelectAutoPopup() {
  setInterval(async () => {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/api/live/state?phaseOnly=1`);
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
  const { startCoachServer, stopMacroStudio, killManagedMacroStudioSync, recorderBridge } = await import(serverModuleUrl);
  stopMacroStudioFn = stopMacroStudio;
  killManagedMacroStudioSyncFn = killManagedMacroStudioSync;
  recorderBridgeRef = recorderBridge;
  recorderBridge.setRecorderDesktopHooks({
    startTestFn: () => runQuickCaptureTest(5000),
    openFolderFn: async dir => shell.openPath(dir),
    stopManualFn: () => stopDesktopRecording({})
  });
  installDisplayMediaHandler();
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
    backgroundColor: '#050507',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#08080b',
      symbolColor: '#e2e8f0',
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
  loadYtmConfig();
  await createOverlayWindow();
  setupTray();
  startChampSelectAutoPopup();
  startOverlayPollLoop();
  syncYtmGlobalShortcuts();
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
ipcMain.on('overlay:set-click-through', (_event, ignore) => {
  if (overlayEditMode) return;
  overlayInteractiveHover = !ignore;
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.setIgnoreMouseEvents(Boolean(ignore), ignore ? { forward: true } : undefined);
  }
});
ipcMain.handle('overlay:trigger-cooldown', async (_event, payload) => {
  try {
    await fetch(`http://127.0.0.1:${PORT}/api/overlays/cooldown`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    });
    const stRes = await fetch(`http://127.0.0.1:${PORT}/api/overlays/state`);
    if (stRes.ok) {
      lastOverlayPayload = await stRes.json();
      pushOverlayState();
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

app.on('before-quit', () => {
  if (recorderWorkerWin && !recorderWorkerWin.isDestroyed()) {
    try { recorderWorkerWin.destroy(); } catch {}
    recorderWorkerWin = null;
  }
  if (stopMacroStudioFn) {
    stopMacroStudioFn({ onlyManaged: true }).catch(() => {});
  }
});

app.on('will-quit', () => {
  try { globalShortcut.unregisterAll(); } catch {}
  if (recorderWorkerWin && !recorderWorkerWin.isDestroyed()) {
    try { recorderWorkerWin.destroy(); } catch {}
    recorderWorkerWin = null;
  }
  stopTabKeyWatcher();
  stopMayhemOcrWatcher();
  if (killManagedMacroStudioSyncFn) killManagedMacroStudioSyncFn();
});

function installDisplayMediaHandler() {
  if (displayMediaHandlerInstalled) return;
  displayMediaHandlerInstalled = true;
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const cfg = recorderBridgeRef?.getRecorderConfig?.() || { captureSource: 'lol_window', audioMode: 'game' };
      const sources = await desktopCapturer.getSources({ types: ['window', 'screen'] });
      const lolWin = sources.find(s => /league of legends \(tm\) client/i.test(s.name || ''));
      const screenSrc = sources.find(s => String(s.id || '').startsWith('screen:')) || sources[0];
      const chosen = (cfg.captureSource === 'lol_window' && lolWin) ? lolWin : screenSrc;
      if (!chosen) return callback({});
      callback({
        video: chosen,
        audio: cfg.audioMode === 'mute' ? undefined : 'loopback'
      });
    } catch {
      callback({});
    }
  });
}

async function ensureRecorderWorker() {
  if (recorderWorkerWin && !recorderWorkerWin.isDestroyed()) return recorderWorkerWin;
  recorderWorkerWin = new BrowserWindow({
    show: false,
    width: 320,
    height: 180,
    webPreferences: {
      preload: path.join(__dirname, 'recorder-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  recorderWorkerWin.on('closed', () => {
    recorderWorkerWin = null;
  });
  await recorderWorkerWin.loadFile(path.join(__dirname, 'recorder-worker.html'));
  return recorderWorkerWin;
}

async function startDesktopRecording({ matchKey = '', meta = {}, isTest = false } = {}) {
  if (!recorderBridgeRef) return { ok: false, error: 'Recorder no listo' };
  const st = recorderBridgeRef.getRecorderStatusPayload();
  if (st.active.recording) return { ok: true, alreadyRecording: true, sessionId: st.active.sessionId };
  const cfg = recorderBridgeRef.getRecorderConfig();
  const win = await ensureRecorderWorker();
  startTabKeyWatcher();
  win.webContents.send('recorder:start', { matchKey, meta, isTest, config: cfg });
  return { ok: true };
}

function stopDesktopRecording(endMeta = {}) {
  if (recDesktopState.testStopTimer) {
    clearTimeout(recDesktopState.testStopTimer);
    recDesktopState.testStopTimer = null;
  }
  if (recorderWorkerWin && !recorderWorkerWin.isDestroyed()) {
    recorderWorkerWin.webContents.send('recorder:stop', endMeta || {});
    return { ok: true };
  }
  return { ok: false, error: 'Sin grabador activo' };
}

async function runQuickCaptureTest(durationMs = 5000) {
  if (!recorderBridgeRef) return { ok: false, error: 'Recorder no inicializado' };
  const st = recorderBridgeRef.getRecorderStatusPayload();
  if (st.active.recording) return { ok: false, error: 'Ya hay una grabación en curso' };
  await startDesktopRecording({
    matchKey: `test_${Date.now()}`,
    meta: { champion: 'Prueba GPU', gameMode: 'TEST' },
    isTest: true
  });
  recDesktopState.testStopTimer = setTimeout(() => {
    recDesktopState.testStopTimer = null;
    stopDesktopRecording({ result: 'TEST' });
  }, durationMs);
  return { ok: true, durationMs };
}

ipcMain.handle('recorder:begin-session', (_ev, info) => {
  if (!recorderBridgeRef) return { ok: false, error: 'Recorder no listo' };
  return recorderBridgeRef.startRecordingSession(info || {});
});

ipcMain.on('recorder:chunk', (_ev, msg) => {
  if (!recorderBridgeRef || !msg?.sessionId || !msg?.data) return;
  recorderBridgeRef.appendSessionChunk(msg.sessionId, msg.data);
});

ipcMain.on('recorder:stopped', async (_ev, info) => {
  if (!recorderBridgeRef) return;
  await recorderBridgeRef.finalizeRecordingSession(info || {});
  if (recorderWorkerWin && !recorderWorkerWin.isDestroyed()) {
    try { recorderWorkerWin.close(); } catch {}
    recorderWorkerWin = null;
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('recorder:updated');
  }
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    pushOverlayState(true);
  }
});

ipcMain.on('recorder:error', (_ev, msg) => {
  if (recorderBridgeRef) recorderBridgeRef.setRecorderError(msg);
  if (recorderWorkerWin && !recorderWorkerWin.isDestroyed()) {
    try { recorderWorkerWin.close(); } catch {}
    recorderWorkerWin = null;
  }
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    pushOverlayState(true);
  }
});

// ==================== IN-APP MUSIC GLOBAL HOTKEYS & OVERLAY SYNC ====================
function getYtmConfigPath() {
  return path.join(app.getPath('userData'), 'ytm-config.json');
}

function loadYtmConfig() {
  try {
    const file = getYtmConfigPath();
    if (fs.existsSync(file)) {
      ytmConfig = { ...DEFAULT_YTM_CONFIG, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
    }
  } catch {
    ytmConfig = { ...DEFAULT_YTM_CONFIG };
  }
  return ytmConfig;
}

function saveYtmConfig(patch = {}) {
  ytmConfig = { ...ytmConfig, ...(patch || {}) };
  try {
    fs.writeFileSync(getYtmConfigPath(), JSON.stringify(ytmConfig, null, 2), 'utf8');
  } catch { /* ignore */ }
  syncYtmGlobalShortcuts();
  pushOverlayState(false);
  return { ...ytmConfig };
}

function syncYtmGlobalShortcuts() {
  const keys = [
    ['MediaPlayPause', 'playPause'],
    ['MediaNextTrack', 'next'],
    ['MediaPreviousTrack', 'prev'],
    ['CommandOrControl+Alt+Space', 'playPause'],
    ['CommandOrControl+Alt+Right', 'next'],
    ['CommandOrControl+Alt+Left', 'prev']
  ];
  for (const [k] of keys) {
    try { globalShortcut.unregister(k); } catch { /* ignore */ }
  }
  if (!ytmConfig.globalHotkeys) return;
  for (const [k, act] of keys) {
    try {
      globalShortcut.register(k, () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('music:hotkey', act);
        }
      });
    } catch { /* ignore if held by OS */ }
  }
}

ipcMain.handle('music:get-config', () => ({ ...ytmConfig }));
ipcMain.handle('music:set-config', (_ev, patch) => saveYtmConfig(patch || {}));
ipcMain.on('music:state-sync', (_ev, st) => {
  if (!st || typeof st !== 'object') return;
  const prevTitle = lastYtmState.title;
  lastYtmState.title = String(st.title || '');
  lastYtmState.artist = String(st.artist || '');
  lastYtmState.artwork = String(st.artwork || '');
  lastYtmState.playing = Boolean(st.playing);
  if (lastYtmState.title && lastYtmState.title !== prevTitle) {
    lastYtmState.trackChangedAt = Date.now();
  }
  pushOverlayState(false);
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  stopTabKeyWatcher();
  stopMayhemOcrWatcher();
  if (killManagedMacroStudioSyncFn) killManagedMacroStudioSyncFn();
  if (process.platform !== 'darwin') app.quit();
});
