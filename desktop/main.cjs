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
let oToggleState = false;
let tabWatcherProc = null;
let mayhemOcrProc = null;
let mayhemOcrBusy = false;
let lastOverlayPayload = null;
let overlayEditMode = false;
let lolWindowBounds = null;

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
  pushOverlayState();
  rebuildTrayMenu();
  return overlayEditMode;
}

function pushOverlayState() {
  if (!overlayWindow || overlayWindow.isDestroyed() || !lastOverlayPayload) return;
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
  public static string Poll(ref int oPrev, ref int escPrev, ref bool oState) {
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
    string rectStr = "0,0,0,0";
    if (lolHwnd != IntPtr.Zero && !IsIconic(lolHwnd)) {
      RECT rc; POINT pt = new POINT { X = 0, Y = 0 };
      if (GetClientRect(lolHwnd, out rc) && ClientToScreen(lolHwnd, ref pt)) {
        int w = rc.Right - rc.Left;
        int h = rc.Bottom - rc.Top;
        if (w > 200 && h > 200) rectStr = pt.X + "," + pt.Y + "," + w + "," + h;
      }
    }
    return (tabDown ? "1" : "0") + "|" + (oState ? "1" : "0") + "|" + rectStr;
  }
}
"@
$prevLine = ""
$oPrev = 0
$escPrev = 0
$oState = $false
while ($true) {
  $line = [LolHudProbe]::Poll([ref]$oPrev, [ref]$escPrev, [ref]$oState)
  if ($line -ne $prevLine) {
    [Console]::Out.WriteLine($line)
    [Console]::Out.Flush()
    $prevLine = $line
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
      const last = lines[lines.length - 1] || '';
      const [tStr, oStr, rectStr] = last.split('|');
      const nextTab = tStr === '1';
      const nextO = oStr === '1';
      let changed = nextTab !== tabHeldState || nextO !== oToggleState;
      tabHeldState = nextTab;
      oToggleState = nextO;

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
              overlayWindow.setBounds(dip);
            }
            changed = true;
          }
        }
      }
      if (changed) pushOverlayState();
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

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class MayhemWinProbe {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hWnd, ref POINT lpPoint);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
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
foreach ($avail in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
  if ($avail.LanguageTag -like 'en*') {
    $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($avail)
    if ($eng) { break }
  }
}
if (-not $eng) { $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $eng) {
  foreach ($avail in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
    $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($avail)
    if ($eng) { break }
  }
}
if (-not $eng) { exit 0 }

function Get-BandSig([System.Drawing.Bitmap]$bmp) {
  $cols = 48; $rows = 12
  $sb = New-Object System.Text.StringBuilder
  for ($r = 0; $r -lt $rows; $r++) {
    $py = [int](($r + 0.5) * $bmp.Height / $rows)
    for ($c = 0; $c -lt $cols; $c++) {
      $px = [int](($c + 0.5) * $bmp.Width / $cols)
      $col = $bmp.GetPixel($px, $py)
      $lum = [int](($col.R + $col.G + $col.B) / 48)
      $null = $sb.Append($lum.ToString('x'))
    }
  }
  return $sb.ToString()
}

function Invoke-OcrPass([System.Drawing.Bitmap]$img) {
  $ms = New-Object System.IO.MemoryStream
  $img.Save($ms, [System.Drawing.Imaging.ImageFormat]::Bmp)
  $bytes = $ms.ToArray()
  $ms.Dispose()
  $ras = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  $outStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForWrite($ras)
  $outStream.Write($bytes, 0, $bytes.Length)
  $outStream.Flush()
  $ras.Seek(0)
  $dec = Await-WinRT ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($ras)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $sbmp = Await-WinRT ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $res = Await-WinRT ($eng.RecognizeAsync($sbmp)) ([Windows.Media.Ocr.OcrResult])
  $ras.Dispose()
  return $res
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
          $fx = [Math]::Round((0.08 * $cw + ($cx / $scale)) / $cw, 4)
          $fy = [Math]::Round((0.20 * $ch + ($cy / $scale)) / $ch, 4)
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
      $fx = [Math]::Round((0.08 * $cw + ($cx / $scale)) / $cw, 4)
      $fy = [Math]::Round((0.20 * $ch + ($cy / $scale)) / $ch, 4)
      $null = $phrases.Add([PSCustomObject]@{ text = $curText.Trim(); fx = $fx; fy = $fy })
    }
  }
  return $phrases
}

$prevSig = ""
$reuseCount = 0

while ($true) {
  Start-Sleep -Milliseconds 420
  $hwnd = [MayhemWinProbe]::FindWindow($null, "League of Legends (TM) Client")
  if ($hwnd -eq [IntPtr]::Zero) {
    $proc = Get-Process -Name "League of Legends" -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
    if ($proc) { $hwnd = $proc.MainWindowHandle }
  }
  if ($hwnd -eq [IntPtr]::Zero -or [MayhemWinProbe]::IsIconic($hwnd)) { continue }
  $rc = New-Object MayhemWinProbe+RECT
  $pt = New-Object MayhemWinProbe+POINT
  $pt.X = 0; $pt.Y = 0
  if (-not ([MayhemWinProbe]::GetClientRect($hwnd, [ref]$rc) -and [MayhemWinProbe]::ClientToScreen($hwnd, [ref]$pt))) { continue }
  $cw = $rc.Right - $rc.Left
  $ch = $rc.Bottom - $rc.Top
  if ($cw -lt 400 -or $ch -lt 300) { continue }

  $cropX = [int]($pt.X + $cw * 0.08)
  $cropY = [int]($pt.Y + $ch * 0.20)
  $cropW = [int]($cw * 0.84)
  $cropH = [int]($ch * 0.48)

  $bmp = New-Object System.Drawing.Bitmap($cropW, $cropH)
  try {
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($cropX, $cropY, 0, 0, (New-Object System.Drawing.Size($cropW, $cropH)))
    $g.Dispose()

    $sig = Get-BandSig $bmp
    if ($sig -eq $prevSig -and $reuseCount -lt 6) {
      $reuseCount++
      continue
    }
    $prevSig = $sig
    $reuseCount = 0

    $scale = [Math]::Max(1.4, [Math]::Min(2.0, 560.0 / [Math]::Max(1, $cropH)))
    $nw = [int]($cropW * $scale)
    $nh = [int]($cropH * $scale)
    $ocrBmp = New-Object System.Drawing.Bitmap($nw, $nh, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $sg = [System.Drawing.Graphics]::FromImage($ocrBmp)
    $sg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $sg.DrawImage($bmp, 0, 0, $nw, $nh)
    $sg.Dispose()

    $hcBmp = New-Object System.Drawing.Bitmap($ocrBmp)
    try {
      $rect = New-Object System.Drawing.Rectangle(0, 0, $nw, $nh)
      $bd = $hcBmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadWrite, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
      $len = [Math]::Abs($bd.Stride) * $nh
      $buf = New-Object byte[] $len
      [System.Runtime.InteropServices.Marshal]::Copy($bd.Scan0, $buf, 0, $len)
      [MayhemWinProbe]::ThresholdBgrBuffer($buf, $len)
      [System.Runtime.InteropServices.Marshal]::Copy($buf, 0, $bd.Scan0, $len)
      $hcBmp.UnlockBits($bd)

      $ocrRes = Invoke-OcrPass $hcBmp
      $phrases = Extract-LinePhrases $ocrRes $scale $cw $ch $nw
      if ($phrases.Count -lt 2) {
        $rawRes = Invoke-OcrPass $ocrBmp
        $rawPhrases = Extract-LinePhrases $rawRes $scale $cw $ch $nw
        if ($rawPhrases.Count -gt $phrases.Count) {
          foreach ($rp in $rawPhrases) { $null = $phrases.Add($rp) }
        }
      }

      $payload = [PSCustomObject]@{ phrases = @($phrases) } | ConvertTo-Json -Compress -Depth 3
      [Console]::Out.WriteLine($payload)
      [Console]::Out.Flush()
    } finally {
      $hcBmp.Dispose()
      $ocrBmp.Dispose()
    }
  } finally {
    $bmp.Dispose()
  }
}
`;
  try {
    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    mayhemOcrProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    mayhemOcrProc.stderr.on('data', d => {
      const msg = String(d || '').trim();
      if (msg) console.warn('[mayhem-ocr stderr]', msg.slice(0, 300));
    });
    let buf = '';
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
        if (phrases.length > 0) {
          const targetLeague = encodeURIComponent(overlayConfig.csTargetLeague || 'AUTO');
          const forceFlag = overlayConfig.forceMayhemMode ? '&forceMayhem=1' : '';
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
  } catch {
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
  setInterval(async () => {
    try {
      const targetLeague = encodeURIComponent(overlayConfig.csTargetLeague || 'AUTO');
      const forceFlag = overlayConfig.forceMayhemMode ? '&forceMayhem=1' : '';
      const res = await fetch(`http://127.0.0.1:${PORT}/api/overlays/state?targetLeague=${targetLeague}${forceFlag}`);
      if (!res.ok) return;
      const st = await res.json();
      lastOverlayPayload = st;

      const shouldShow = Boolean(overlayConfig.enabled && (st.inGame || st.isLoadingScreen || st.isPreview || overlayEditMode));
      const wantsMayhemOcr = Boolean(
        overlayConfig.enabled &&
        overlayConfig.showMayhemAugments !== false &&
        st.inGame &&
        !st.isLoadingScreen &&
        (st.mayhem?.activeMode || st.isAram || ['ARAM', 'KIWI', 'CHERRY'].includes(String(st.gameMode || '').toUpperCase()) || overlayConfig.forceMayhemMode)
      );
      if (wantsMayhemOcr) startMayhemOcrWatcher();
      else stopMayhemOcrWatcher();

      if (overlayWindow && !overlayWindow.isDestroyed()) {
        if (shouldShow) {
          const targetBounds = ((st.inGame || st.isLoadingScreen) && lolWindowBounds) ? lolWindowBounds : screen.getPrimaryDisplay().bounds;
          const shouldIgnore = !overlayEditMode && !overlayInteractiveHover;
          if (!overlayWindow.isVisible()) {
            overlayWindow.setBounds(targetBounds);
            overlayWindow.setAlwaysOnTop(true, 'screen-saver');
            overlayWindow.setIgnoreMouseEvents(shouldIgnore, shouldIgnore ? { forward: true } : undefined);
            overlayWindow.showInactive();
          } else if ((st.inGame || st.isLoadingScreen) && lolWindowBounds) {
            overlayWindow.setBounds(targetBounds);
          }
          startTabKeyWatcher();
          pushOverlayState();
        } else {
          overlayInteractiveHover = false;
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

app.on('will-quit', () => {
  stopTabKeyWatcher();
  stopMayhemOcrWatcher();
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  stopTabKeyWatcher();
  stopMayhemOcrWatcher();
  if (process.platform !== 'darwin') app.quit();
});
