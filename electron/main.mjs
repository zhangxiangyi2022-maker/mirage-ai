import { app, BrowserWindow, ipcMain, Tray, Menu, globalShortcut, dialog, nativeImage, screen } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadSettings, saveSettings } from './services/settings-store.mjs';
import { WallpaperServer } from './services/wallpaper-server.mjs';
import { CdpInjector } from './services/cdp-injector.mjs';
import { Win32Bridge } from './services/win32-bridge.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');

process.on('uncaughtException', (err) => {
  try {
    const logDir = path.join(process.env.LOCALAPPDATA || ROOT_DIR, 'MirageAI');
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(path.join(logDir, 'crash.log'), `[${new Date().toISOString()}] ${err?.stack || err}\n`);
    dialog.showErrorBox('MirageAI 启动异常', String(err?.stack || err));
  } catch {}
});

function resolveIconPath(preferIco = false) {
  const candidates = preferIco
    ? [
        path.join(ROOT_DIR, 'public', 'mirageai.ico'),
        path.join(ROOT_DIR, 'dist', 'mirageai.ico'),
        path.join(ROOT_DIR, 'public', 'icon.png'),
        path.join(ROOT_DIR, 'dist', 'icon.png'),
      ]
    : [
        path.join(ROOT_DIR, 'public', 'icon.png'),
        path.join(ROOT_DIR, 'dist', 'icon.png'),
        path.join(ROOT_DIR, 'public', 'mirageai.ico'),
        path.join(ROOT_DIR, 'dist', 'mirageai.ico'),
      ];
  return candidates.find((p) => fs.existsSync(p)) || '';
}

const STAGE_POOL_SIZE = 3;

let settings = loadSettings();
let mainWindow = null;
let stagePool = [];
let tray = null;
let isQuitting = false;
let loopTimer = null;

const wallpaperServer = new WallpaperServer();
const cdpInjector = new CdpInjector(wallpaperServer);
const win32Bridge = new Win32Bridge();

function resolveAppUrl(query = '') {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) return `${devUrl}${query}`;
  const indexHtml = path.join(ROOT_DIR, 'dist', 'index.html');
  return `${pathToFileURL(indexHtml).href}${query}`;
}

let cachedThemes = null;
let cachedApps = null;
let lastAppsScanAt = 0;
let saveTimer = null;

function persistSettings(nextObj) {
  settings = nextObj;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      saveSettings(settings);
    } catch {}
  }, 240);
  return settings;
}

function getAllThemes(forceRescan = false) {
  if (!cachedThemes || forceRescan) {
    cachedThemes = wallpaperServer.discoverAllThemes(settings.customMediaPaths || []);
  }
  return cachedThemes;
}

function getActiveTheme(themes = []) {
  return themes.find((t) => t.id === settings.activeThemeId) || themes[0];
}

function broadcastState(extra = {}) {
  const payload = { settings, ...extra };
  for (const w of [mainWindow, ...stagePool]) {
    if (w && !w.isDestroyed()) {
      w.webContents.send('mirage:state', payload);
    }
  }
}

function ensureStagePool(neededCount = 0) {
  stagePool = stagePool.filter((w) => w && !w.isDestroyed());
  const target = Math.min(STAGE_POOL_SIZE, Math.max(0, neededCount));
  while (stagePool.length < target) {
    const slot = stagePool.length;
    const sw = new BrowserWindow({
      width: 960,
      height: 680,
      x: 0,
      y: 0,
      frame: false,
      transparent: true,
      skipTaskbar: true,
      focusable: false,
      hasShadow: false,
      show: false,
      webPreferences: {
        preload: PRELOAD_PATH,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    sw.setIgnoreMouseEvents(true, { forward: true });
    sw.loadURL(resolveAppUrl(`?window=stage&slot=${slot}`));
    sw.webContents.on('did-finish-load', () => {
      if (!sw.isDestroyed()) {
        sw.webContents.send('mirage:state', { settings, themes: getAllThemes(false) });
      }
    });
    stagePool.push(sw);
  }
  return stagePool;
}

function getStageHwndStrings() {
  const out = [];
  for (const sw of stagePool) {
    if (!sw || sw.isDestroyed()) continue;
    try {
      const buf = sw.getNativeWindowHandle();
      if (buf.length >= 8) out.push(buf.readBigInt64LE(0).toString());
      else if (buf.length >= 4) out.push(String(buf.readInt32LE(0)));
    } catch {}
  }
  return out;
}

function createMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return mainWindow;
  }
  const winIcon = resolveIconPath(process.platform === 'win32');
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 920,
    minHeight: 620,
    frame: false,
    backgroundColor: settings.theme === 'frosted' ? '#F7F5F0' : '#151514',
    icon: winIcon || undefined,
    show: false,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(resolveAppUrl('?window=main'));
  const showMain = () => {
    if (mainWindow && !mainWindow.isDestroyed() && !process.argv.includes('--verify-ui')) {
      mainWindow.show();
      mainWindow.focus();
    }
  };
  mainWindow.once('ready-to-show', showMain);
  setTimeout(showMain, 800);
  mainWindow.on('close', (e) => {
    if (!isQuitting && !process.argv.includes('--verify-ui')) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
  return mainWindow;
}

async function runCompositorTick() {
  if (!win32Bridge.available) return;
  const active = Boolean(settings.overlayEnabled) && !Boolean(settings.bossKeyHidden);

  // Fullscreen screen-wide veil mode (works even when zero AI apps are open!)
  if (active && settings.scopeMode === 'screen') {
    ensureStagePool(1);
    const sw = stagePool[0];
    if (sw && !sw.isDestroyed()) {
      const wa = screen.getPrimaryDisplay().workArea;
      sw.setIgnoreMouseEvents(true, { forward: true });
      if (!sw.isVisible()) sw.showInactive();
      const stageHwnds = getStageHwndStrings();
      const ptr = Number(stageHwnds[0] || 0);
      if (ptr && win32Bridge.w32) {
        win32Bridge.ensureClickThroughStageStyle(ptr);
        const mainBuf = mainWindow && !mainWindow.isDestroyed() ? mainWindow.getNativeWindowHandle() : null;
        const mainPtr = mainBuf ? (mainBuf.length >= 8 ? Number(mainBuf.readBigInt64LE(0)) : mainBuf.readInt32LE(0)) : 0;
        const mainFocused = mainWindow && !mainWindow.isDestroyed() && mainWindow.isFocused();
        if (mainFocused && mainPtr) {
          win32Bridge.w32.SetWindowPos(ptr, -2, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
          win32Bridge.w32.SetWindowPos(ptr, mainPtr, wa.x, wa.y, wa.width, wa.height, 0x0010 | 0x0040);
        } else {
          win32Bridge.w32.SetWindowPos(ptr, -1, wa.x, wa.y, wa.width, wa.height, 0x0010 | 0x0040);
        }
      }
    }
    for (let i = 1; i < stagePool.length; i++) {
      if (stagePool[i] && !stagePool[i].isDestroyed() && stagePool[i].isVisible()) stagePool[i].hide();
    }
    return;
  }

  const enabledApps = Object.entries(settings.enabledAppIds || {})
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k);

  if (!active) {
    for (const sw of stagePool) {
      if (sw && !sw.isDestroyed() && sw.isVisible()) sw.hide();
    }
    return;
  }

  const pre = win32Bridge.scan(getStageHwndStrings());
  const matchCount = (pre.windows || []).filter((w) => enabledApps.includes(w.appId)).length;
  if (matchCount === 0) {
    for (const sw of stagePool) {
      if (sw && !sw.isDestroyed() && sw.isVisible()) sw.hide();
    }
    return;
  }

  const needed = Math.min(STAGE_POOL_SIZE, matchCount);
  ensureStagePool(needed);
  for (let i = 0; i < stagePool.length; i++) {
    const sw = stagePool[i];
    if (!sw || sw.isDestroyed()) continue;
    sw.setIgnoreMouseEvents(true, { forward: true });
    if (i < needed) {
      if (!sw.isVisible()) sw.showInactive(); // Wake Chromium GPU SwapChain!
    } else if (sw.isVisible()) {
      sw.hide();
    }
  }

  await win32Bridge.tick({
    stageHwnds: getStageHwndStrings().slice(0, needed),
    enabled: true,
    bossHidden: false,
    enabledApps,
  });
}

async function activateLocalMediaFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return '';
  const resolved = path.resolve(filePath);
  const nextMedia = Array.from(new Set([resolved, ...(settings.customMediaPaths || [])])).slice(0, 30);
  const themeId = `local:${resolved}`;
  settings = saveSettings({
    ...settings,
    customMediaPaths: nextMedia,
    activeThemeId: themeId,
    overlayEnabled: true,
    bossKeyHidden: false,
  });
  await wallpaperServer.start();
  wallpaperServer.setActiveFile(resolved);
  const themes = getAllThemes(true);
  await runCompositorTick();
  broadcastState({ themes, triggerBurst: true });
  return resolved;
}

function setupTrayAndShortcuts() {
  try {
    globalShortcut.register('Alt+Q', async () => {
      settings = saveSettings({ ...settings, bossKeyHidden: !settings.bossKeyHidden });
      await runCompositorTick();
      broadcastState({ bossToast: settings.bossKeyHidden ? '老板键触发：全部桌面端已秒还原' : '已恢复 MirageAI 透视皮肤' });
    });
  } catch {}

  try {
    const iconPath = resolveIconPath(false);
    const img = iconPath ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
    tray = new Tray(img);
    tray.setToolTip('MirageAI v2.0 — 桌面 AI 动态壁纸引擎 (Alt+Q 老板键)');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '打开 MirageAI 控制台', click: () => createMainWindow() },
        {
          label: '老板键：一键隐身/恢复 (Alt+Q)',
          click: async () => {
            settings = saveSettings({ ...settings, bossKeyHidden: !settings.bossKeyHidden });
            await runCompositorTick();
            broadcastState();
          },
        },
        { type: 'separator' },
        {
          label: '还原全部并退出 MirageAI',
          click: async () => {
            isQuitting = true;
            await win32Bridge.restoreAndStop();
            await cdpInjector.revertAll(settings.customPaths || {});
            app.quit();
          },
        },
      ])
    );
    tray.on('click', () => createMainWindow());
  } catch {}
}

function setupIpc() {
  ipcMain.handle('mirage:getState', async (_ev, forceRefresh = false) => {
    await wallpaperServer.start();
    const themes = getAllThemes(Boolean(forceRefresh));
    const active = getActiveTheme(themes);
    wallpaperServer.setActiveFile(active?.filePath || '');
    const now = Date.now();
    const liveRes = win32Bridge.available ? win32Bridge.scan(getStageHwndStrings()) : { windows: [] };
    if (!cachedApps || forceRefresh || now - lastAppsScanAt > 18000) {
      cachedApps = await cdpInjector.scanApps(settings.customPaths || {}, liveRes.windows || []);
      lastAppsScanAt = now;
    }
    return { settings, themes, apps: cachedApps, liveWindows: liveRes.windows || [], stagePoolSize: STAGE_POOL_SIZE };
  });

  ipcMain.handle('mirage:updateSettings', async (_ev, patch) => {
    const prevTheme = settings.activeThemeId;
    const prevThemeMode = settings.theme;
    const autoWake = patch?.activeThemeId ? { overlayEnabled: true, bossKeyHidden: false } : {};
    persistSettings({
      ...settings,
      ...autoWake,
      ...patch,
      enabledAppIds: { ...settings.enabledAppIds, ...(patch?.enabledAppIds || {}) },
      customPaths: { ...settings.customPaths, ...(patch?.customPaths || {}) },
    });
    if (prevThemeMode !== settings.theme && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(settings.theme === 'frosted' ? '#F7F5F0' : '#151514');
    }
    if (prevTheme !== settings.activeThemeId) {
      const themes = getAllThemes(false);
      const active = getActiveTheme(themes);
      wallpaperServer.setActiveFile(active?.filePath || '');
      broadcastState({ themes, triggerBurst: Boolean(settings.domainBurstEnabled) });
    } else {
      broadcastState();
    }
    runCompositorTick().catch(() => {});
    return settings;
  });

  ipcMain.handle('mirage:triggerBurst', () => {
    broadcastState({ triggerBurst: true });
    return true;
  });

  ipcMain.handle('mirage:launchApp', (_ev, { appId, withCdp }) =>
    cdpInjector.launchApp(appId, settings.customPaths || {}, withCdp !== false)
  );

  ipcMain.handle('mirage:injectCdp', async (_ev, appId = 'all') => {
    const themes = getAllThemes();
    const active = getActiveTheme(themes);
    return cdpInjector.injectAll(active, settings, appId);
  });

  ipcMain.handle('mirage:revertAll', async () => {
    await win32Bridge.restoreAndStop();
    const cdpRes = await cdpInjector.revertAll(settings.customPaths || {});
    settings = saveSettings({ ...settings, overlayEnabled: false });
    broadcastState();
    return { ok: true, message: `已还原桌面透视与 ${cdpRes.count || 0} 个 CDP 窗口` };
  });

  ipcMain.handle('mirage:pickMedia', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [{ name: 'Wallpapers (MP4/WebM/Image)', extensions: ['mp4', 'webm', 'mov', 'png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    });
    if (!res.canceled && res.filePaths[0]) {
      return activateLocalMediaFile(res.filePaths[0]);
    }
    return '';
  });

  ipcMain.handle('mirage:importMediaPath', async (_ev, filePath) => activateLocalMediaFile(filePath));

  ipcMain.handle('mirage:pickAppExe', async (_ev, appId) => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [{ name: 'Executable', extensions: ['exe'] }],
    });
    if (!res.canceled && res.filePaths[0] && appId) {
      settings = saveSettings({
        ...settings,
        customPaths: { ...settings.customPaths, [appId]: res.filePaths[0] },
      });
      broadcastState();
      return res.filePaths[0];
    }
    return '';
  });

  ipcMain.handle('window:control', (_ev, action) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    } else if (action === 'close') {
      mainWindow.hide();
    }
    return true;
  });
}

if (process.platform === 'win32') {
  app.setAppUserModelId('com.youzi.mirageai');
}

const gotSingleLock = process.argv.includes('--verify-ui') ? true : app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    createMainWindow();
  });

  app.whenReady().then(async () => {
    await wallpaperServer.start();
    setupIpc();
    createMainWindow();
    ensureStagePool(0);
    setupTrayAndShortcuts();
    loopTimer = setInterval(() => {
      runCompositorTick().catch(() => {});
    }, 250);
  });
}

app.on('before-quit', async () => {
  isQuitting = true;
  if (loopTimer) clearInterval(loopTimer);
  globalShortcut.unregisterAll();
  await win32Bridge.restoreAndStop();
  wallpaperServer.stop();
});
