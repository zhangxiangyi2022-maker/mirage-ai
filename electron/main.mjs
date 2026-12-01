import { app, BrowserWindow, ipcMain, Tray, Menu, globalShortcut, dialog, nativeImage } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadSettings, saveSettings } from './services/settings-store.mjs';
import { WallpaperServer } from './services/wallpaper-server.mjs';
import { CdpInjector } from './services/cdp-injector.mjs';
import { Win32Bridge } from './services/win32-bridge.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');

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
let stageWindow = null;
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
  return `file://${indexHtml.replace(/\\/g, '/')}${query}`;
}

function getActiveTheme(themes = []) {
  return themes.find((t) => t.id === settings.activeThemeId) || themes[0];
}

function broadcastState(extra = {}) {
  const payload = { settings, ...extra };
  for (const w of [mainWindow, stageWindow]) {
    if (w && !w.isDestroyed()) {
      w.webContents.send('mirage:state', payload);
    }
  }
}

function createStageWindow() {
  if (stageWindow && !stageWindow.isDestroyed()) return stageWindow;
  stageWindow = new BrowserWindow({
    width: 960,
    height: 680,
    x: -3200,
    y: -3200,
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
  stageWindow.setIgnoreMouseEvents(true, { forward: true });
  stageWindow.loadURL(resolveAppUrl('?window=stage'));
  return stageWindow;
}

function getStageHwndString() {
  if (!stageWindow || stageWindow.isDestroyed()) return '0';
  try {
    const buf = stageWindow.getNativeWindowHandle();
    if (buf.length >= 8) return buf.readBigInt64LE(0).toString();
    if (buf.length >= 4) return String(buf.readInt32LE(0));
  } catch {}
  return '0';
}

function createMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    return mainWindow;
  }
  const winIcon = resolveIconPath(process.platform === 'win32');
  mainWindow = new BrowserWindow({
    width: 1220,
    height: 780,
    minWidth: 980,
    minHeight: 640,
    frame: false,
    backgroundColor: settings.theme === 'frosted' ? '#F4F6FB' : '#0B0E17',
    icon: winIcon || undefined,
    show: false,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(resolveAppUrl('?window=main'));
  mainWindow.once('ready-to-show', () => {
    if (!process.argv.includes('--verify-ui')) {
      mainWindow.show();
    }
  });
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
  const enabledApps = Object.entries(settings.enabledAppIds || {})
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k);

  await win32Bridge.tick({
    stageHwnd: getStageHwndString(),
    enabled: Boolean(settings.overlayEnabled),
    bossHidden: Boolean(settings.bossKeyHidden),
    opacityPct: Number(settings.clientOpacityPct || 86),
    enabledApps,
  });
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
  ipcMain.handle('mirage:getState', async () => {
    await wallpaperServer.start();
    const themes = wallpaperServer.discoverAllThemes();
    const active = getActiveTheme(themes);
    wallpaperServer.setActiveFile(active?.filePath || '');
    const liveRes = win32Bridge.available ? await win32Bridge.scan(getStageHwndString()) : { windows: [] };
    const apps = await cdpInjector.scanApps(settings.customPaths || {}, liveRes.windows || []);
    return { settings, themes, apps, liveWindows: liveRes.windows || [] };
  });

  ipcMain.handle('mirage:updateSettings', async (_ev, patch) => {
    const prevTheme = settings.activeThemeId;
    settings = saveSettings({
      ...settings,
      ...patch,
      enabledAppIds: { ...settings.enabledAppIds, ...(patch?.enabledAppIds || {}) },
      customPaths: { ...settings.customPaths, ...(patch?.customPaths || {}) },
    });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(settings.theme === 'frosted' ? '#F4F6FB' : '#0B0E17');
    }
    const themes = wallpaperServer.discoverAllThemes();
    const active = getActiveTheme(themes);
    wallpaperServer.setActiveFile(active?.filePath || '');
    await runCompositorTick();
    broadcastState({ themes, triggerBurst: prevTheme !== settings.activeThemeId && settings.domainBurstEnabled });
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
    const themes = wallpaperServer.discoverAllThemes();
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
      const picked = res.filePaths[0];
      const themeId = `local:${picked}`;
      settings = saveSettings({ ...settings, activeThemeId: themeId, overlayEnabled: true, bossKeyHidden: false });
      await wallpaperServer.start();
      wallpaperServer.setActiveFile(picked);
      const themes = wallpaperServer.discoverAllThemes();
      if (!themes.some((t) => t.id === themeId)) {
        const ext = path.extname(picked).toLowerCase();
        const isVideo = ['.mp4', '.webm', '.mov', '.m4v'].includes(ext);
        themes.unshift({
          id: themeId,
          title: path.basename(picked, ext),
          source: 'local',
          kind: isVideo ? 'video' : 'image',
          accentHex: '#38BDF8',
          secondaryHex: '#A78BFA',
          filePath: picked,
          mediaUrl: `http://127.0.0.1:${wallpaperServer.port}/media?p=${encodeURIComponent(picked)}`,
          thumbUrl: !isVideo ? `http://127.0.0.1:${wallpaperServer.port}/thumb?p=${encodeURIComponent(picked)}` : '',
        });
      }
      broadcastState({ themes, triggerBurst: true });
      return picked;
    }
    return '';
  });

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

app.whenReady().then(async () => {
  await wallpaperServer.start();
  setupIpc();
  createMainWindow();
  createStageWindow();
  setupTrayAndShortcuts();
  loopTimer = setInterval(() => {
    runCompositorTick().catch(() => {});
  }, 160);
});

app.on('before-quit', async () => {
  isQuitting = true;
  if (loopTimer) clearInterval(loopTimer);
  globalShortcut.unregisterAll();
  await win32Bridge.restoreAndStop();
  wallpaperServer.stop();
});
