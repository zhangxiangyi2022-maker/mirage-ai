import { app, BrowserWindow, ipcMain, Tray, Menu, globalShortcut, dialog, nativeImage } from 'electron';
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

let settings = loadSettings();
let mainWindow = null;
let tray = null;
let isQuitting = false;
let cachedThemes = null;
let saveTimer = null;
let injectTimer = null;

const wallpaperServer = new WallpaperServer();
const cdpInjector = new CdpInjector(wallpaperServer);
const win32Bridge = new Win32Bridge();

function resolveAppUrl(query = '') {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) return `${devUrl}${query}`;
  const indexHtml = path.join(ROOT_DIR, 'dist', 'index.html');
  return `${pathToFileURL(indexHtml).href}${query}`;
}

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
    // Default to first real wallpaper if activeThemeId is missing or legacy procedural preset
    if (
      cachedThemes.length > 1 &&
      (!settings.activeThemeId ||
        (settings.activeThemeId.startsWith('preset:') && settings.activeThemeId !== 'preset:clean-paper'))
    ) {
      settings.activeThemeId = cachedThemes[1].id;
    }
  }
  return cachedThemes;
}

function getActiveTheme(themes = []) {
  return themes.find((t) => t.id === settings.activeThemeId) || themes[1] || themes[0];
}

function broadcastState(extra = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('mirage:state', { settings, ...extra });
  }
}

function scheduleLiveCdpSync() {
  if (injectTimer) clearTimeout(injectTimer);
  injectTimer = setTimeout(async () => {
    try {
      if (settings.bossKeyHidden || settings.overlayEnabled === false) {
        await cdpInjector.revertAll(settings.customPaths || {});
      } else {
        const themes = getAllThemes(false);
        const active = getActiveTheme(themes);
        const liveWins = win32Bridge.available ? win32Bridge.scan([]).windows : [];
        await cdpInjector.injectAll(active, settings, 'all', liveWins);
      }
    } catch {}
  }, 110);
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
    width: 1120,
    height: 740,
    minWidth: 880,
    minHeight: 600,
    frame: false,
    backgroundColor: settings.theme === 'dark' ? '#151514' : '#F7F5F0',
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
  broadcastState({ themes });
  scheduleLiveCdpSync();
  return resolved;
}

function setupTrayAndShortcuts() {
  try {
    globalShortcut.register('Alt+Q', async () => {
      const nextBoss = !settings.bossKeyHidden;
      settings = saveSettings({ ...settings, bossKeyHidden: nextBoss });
      if (nextBoss) {
        await cdpInjector.revertAll(settings.customPaths || {});
      } else {
        scheduleLiveCdpSync();
      }
      broadcastState({ bossToast: nextBoss ? '已隐藏全部底层背景 (Alt+Q 恢复)' : '已恢复底层背景' });
    });
  } catch {}

  try {
    const iconPath = resolveIconPath(false);
    const img = iconPath ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
    tray = new Tray(img);
    tray.setToolTip('MirageAI — 底层背景管理 (Alt+Q 快速开关)');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '打开主面板', click: () => createMainWindow() },
        {
          label: '暂停 / 恢复背景 (Alt+Q)',
          click: async () => {
            const nextBoss = !settings.bossKeyHidden;
            settings = saveSettings({ ...settings, bossKeyHidden: nextBoss });
            if (nextBoss) await cdpInjector.revertAll(settings.customPaths || {});
            else scheduleLiveCdpSync();
            broadcastState();
          },
        },
        { type: 'separator' },
        {
          label: '还原全部并退出',
          click: async () => {
            isQuitting = true;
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
    const liveWins = win32Bridge.available ? win32Bridge.scan([]).windows : [];
    const apps = await cdpInjector.scanApps(settings.customPaths || {}, liveWins);
    return { settings, themes, apps, liveWindows: liveWins };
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
      mainWindow.setBackgroundColor(settings.theme === 'dark' ? '#151514' : '#F7F5F0');
    }
    if (prevTheme !== settings.activeThemeId) {
      const themes = getAllThemes(false);
      const active = getActiveTheme(themes);
      wallpaperServer.setActiveFile(active?.filePath || '');
      broadcastState({ themes });
    } else {
      broadcastState();
    }
    scheduleLiveCdpSync();
    return settings;
  });

  ipcMain.handle('mirage:triggerBurst', () => true);

  ipcMain.handle('mirage:launchApp', async (_ev, { appId, withCdp }) => {
    const liveWins = win32Bridge.available ? win32Bridge.scan([]).windows : [];
    const launchRes = await cdpInjector.launchApp(appId, settings.customPaths || {}, withCdp !== false, liveWins);
    if (launchRes.ok && launchRes.cdpReady) {
      const themes = getAllThemes(false);
      const active = getActiveTheme(themes);
      await cdpInjector.injectAll(active, settings, appId, liveWins);
    }
    return launchRes;
  });

  ipcMain.handle('mirage:injectCdp', async (_ev, appId = 'all') => {
    const themes = getAllThemes(false);
    const active = getActiveTheme(themes);
    const liveWins = win32Bridge.available ? win32Bridge.scan([]).windows : [];
    return cdpInjector.injectAll(active, settings, appId, liveWins);
  });

  ipcMain.handle('mirage:revertAll', async () => {
    const cdpRes = await cdpInjector.revertAll(settings.customPaths || {});
    settings = saveSettings({ ...settings, overlayEnabled: false });
    broadcastState();
    return { ok: true, message: cdpRes.count > 0 ? `已还原 ${cdpRes.count} 个窗口的原版背景` : '已还原默认外观' };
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
    setupTrayAndShortcuts();
  });
}

app.on('before-quit', async () => {
  isQuitting = true;
  globalShortcut.unregisterAll();
  wallpaperServer.stop();
});
