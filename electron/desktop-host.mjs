import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import koffi from 'koffi';
import { loadSettings, saveSettings } from './services/settings-store.mjs';
import { WallpaperServer } from './services/wallpaper-server.mjs';
import { CdpInjector } from './services/cdp-injector.mjs';
import { Win32Bridge } from './services/win32-bridge.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORT = Number(process.env.MIRAGEAI_PORT || 5199);
const SELF_TEST = process.argv.includes('--self-test');

// Immediately hide Node console window when launched from Desktop shortcut (zero PowerShell / zero VBS)
let hostW32 = null;
try {
  if (process.platform === 'win32') {
    const k32 = koffi.load('kernel32.dll');
    const u32 = koffi.load('user32.dll');
    hostW32 = {
      GetConsoleWindow: k32.func('intptr __stdcall GetConsoleWindow()'),
      ShowWindow: u32.func('bool __stdcall ShowWindow(intptr hWnd, int nCmdShow)'),
      SetForegroundWindow: u32.func('bool __stdcall SetForegroundWindow(intptr hWnd)'),
      GetAsyncKeyState: u32.func('short __stdcall GetAsyncKeyState(int vKey)'),
      GetWindowLongW: u32.func('long __stdcall GetWindowLongW(intptr hWnd, int nIndex)'),
      SetWindowLongW: u32.func('long __stdcall SetWindowLongW(intptr hWnd, int nIndex, long dwNewLong)'),
      FindWindowW: u32.func('intptr __stdcall FindWindowW(uint16 *lpClassName, uint16 *lpWindowName)'),
      PostMessageW: u32.func('bool __stdcall PostMessageW(intptr hWnd, uint Msg, uintptr wParam, intptr lParam)'),
    };
    if (!SELF_TEST && !process.env.MIRAGE_KEEP_CONSOLE) {
      const hCon = hostW32.GetConsoleWindow();
      if (hCon) hostW32.ShowWindow(hCon, 0); // SW_HIDE
    }
  }
} catch {}

function findBrowserExe() {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft\\Edge\\Application\\msedge.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || '';
}

function checkExistingInstance() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${PORT}/api/ping`, { timeout: 500 }, (res) => {
      resolve(res.statusCode === 200);
      res.resume();
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

if (!SELF_TEST && (await checkExistingInstance())) {
  // Wake existing instance UI window
  http.get(`http://127.0.0.1:${PORT}/api/focus-ui`).on('error', () => {});
  process.exit(0);
}

let settings = loadSettings();
const sseClients = new Set();
const wallpaperServer = new WallpaperServer();
const cdpInjector = new CdpInjector(wallpaperServer);
const win32Bridge = new Win32Bridge();

await wallpaperServer.start();

function getAllThemes() {
  return wallpaperServer.discoverAllThemes(settings.customMediaPaths || []);
}

function getActiveTheme(themes = []) {
  return themes.find((t) => t.id === settings.activeThemeId) || themes[0];
}

function broadcast(payload) {
  const frame = `data: ${JSON.stringify(payload)}\n\n`;
  for (const r of sseClients) {
    try {
      r.write(frame);
    } catch {
      sseClients.delete(r);
    }
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

function readJson(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function sendJson(res, obj, code = 200) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

let uiChild = null;
let stageChild = null;
let stageHwndStr = '0';
const mainUiClients = new Set();
let hadUiConnection = false;
let disconnectTimer = null;

function launchUiWindow() {
  const browserExe = findBrowserExe();
  if (!browserExe) return null;
  const profileDir = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'MirageAI', 'desktop-ui-profile');
  fs.mkdirSync(profileDir, { recursive: true });
  // Note: On Windows 11 with Edge Startup Boost, the spawned msedge.exe stub hands off to the
  // existing broker process and exits immediately with code 0. Never exit the server on stub exit!
  const child = spawn(
    browserExe,
    [
      `--app=http://127.0.0.1:${PORT}/?window=main`,
      `--user-data-dir=${profileDir}`,
      '--window-size=1240,800',
      '--no-first-run',
      '--no-default-browser-check',
    ],
    { detached: true, stdio: 'ignore', windowsHide: false }
  );
  child.unref();
  return child;
}

function launchStageBackdropWindow() {
  const browserExe = findBrowserExe();
  if (!browserExe) return null;
  const stageProfile = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'MirageAI', 'desktop-stage-profile');
  fs.mkdirSync(stageProfile, { recursive: true });
  const child = spawn(
    browserExe,
    [
      `--app=http://127.0.0.1:${PORT}/?window=stage`,
      `--user-data-dir=${stageProfile}`,
      '--window-position=-3200,-3200',
      '--window-size=960,680',
      '--no-first-run',
      '--no-default-browser-check',
    ],
    { detached: false, stdio: 'ignore', windowsHide: false }
  );
  return child;
}

function tryBindStageWindowStyle() {
  if (!hostW32 || stageHwndStr !== '0') return;
  try {
    const titleStr = 'MirageAI Stage Backdrop\0';
    const u16 = new Uint16Array(Buffer.from(titleStr, 'utf16le').buffer);
    const h = hostW32.FindWindowW(null, u16);
    if (h) {
      // Strip WS_CAPTION | WS_THICKFRAME and make click-through toolwindow
      const GWL_STYLE = -16;
      const GWL_EXSTYLE = -20;
      const WS_POPUP = -2147483648; // 0x80000000
      const WS_VISIBLE = 0x10000000;
      const WS_EX_LAYERED = 0x00080000;
      const WS_EX_TRANSPARENT = 0x00000020;
      const WS_EX_TOOLWINDOW = 0x00000080;
      const WS_EX_NOACTIVATE = 0x08000000;
      hostW32.SetWindowLongW(h, GWL_STYLE, WS_POPUP | WS_VISIBLE);
      const ex = hostW32.GetWindowLongW(h, GWL_EXSTYLE);
      hostW32.SetWindowLongW(h, GWL_EXSTYLE, ex | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE);
      stageHwndStr = BigInt(h).toString();
    }
  } catch {}
}

let stageLaunched = false;
async function runCompositorTick() {
  if (!win32Bridge.available) return;
  tryBindStageWindowStyle();
  const enabledApps = Object.entries(settings.enabledAppIds || {})
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k);
  const res = await win32Bridge.tick({
    stageHwnds: stageHwndStr !== '0' ? [stageHwndStr] : [],
    enabled: Boolean(settings.overlayEnabled),
    bossHidden: Boolean(settings.bossKeyHidden),
    opacityPct: Number(settings.clientOpacityPct || 86),
    enabledApps,
  });
  if (!stageLaunched && settings.overlayEnabled && !settings.bossKeyHidden && (res.windows || []).some((w) => enabledApps.includes(w.appId))) {
    stageLaunched = true;
    stageChild = launchStageBackdropWindow();
  }
}

// Poll Alt+Q Boss Key cleanly via GetAsyncKeyState (edge-triggered)
let altQWasDown = false;
function checkBossHotkey() {
  if (!hostW32) return;
  try {
    const altDown = (hostW32.GetAsyncKeyState(0x12) & 0x8000) !== 0; // VK_MENU
    const qDown = (hostW32.GetAsyncKeyState(0x51) & 0x8000) !== 0;   // 'Q'
    const combo = altDown && qDown;
    if (combo && !altQWasDown) {
      settings = saveSettings({ ...settings, bossKeyHidden: !settings.bossKeyHidden });
      runCompositorTick().catch(() => {});
      broadcast({
        settings,
        bossToast: settings.bossKeyHidden ? '老板键触发：全部桌面端已秒还原' : '已恢复 MirageAI 透视皮肤',
      });
    }
    altQWasDown = combo;
  } catch {}
}

let cleaningUp = false;
async function cleanupAndExit() {
  if (cleaningUp) return;
  cleaningUp = true;
  try {
    await win32Bridge.restoreAndStop();
  } catch {}
  try {
    if (stageChild && !stageChild.killed) stageChild.kill();
  } catch {}
  try {
    wallpaperServer.stop();
  } catch {}
  process.exit(0);
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const p = urlObj.pathname;

  if (p === '/api/ping') return sendJson(res, { ok: true });
  if (p === '/api/focus-ui') {
    launchUiWindow();
    return sendJson(res, { ok: true });
  }

  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(':\n\n');
    sseClients.add(res);
    const isStageConn = String(req.headers.referer || '').includes('window=stage');
    if (!isStageConn) {
      mainUiClients.add(res);
      hadUiConnection = true;
      if (disconnectTimer) {
        clearTimeout(disconnectTimer);
        disconnectTimer = null;
      }
    }
    req.on('close', () => {
      sseClients.delete(res);
      if (!isStageConn) {
        mainUiClients.delete(res);
        if (hadUiConnection && mainUiClients.size === 0) {
          disconnectTimer = setTimeout(() => {
            if (mainUiClients.size === 0) cleanupAndExit();
          }, 6000);
        }
      }
    });
    return;
  }

  if (p === '/api/state') {
    const themes = getAllThemes();
    const active = getActiveTheme(themes);
    wallpaperServer.setActiveFile(active?.filePath || '');
    const liveRes = win32Bridge.available ? win32Bridge.scan(stageHwndStr !== '0' ? [stageHwndStr] : []) : { windows: [] };
    const apps = await cdpInjector.scanApps(settings.customPaths || {}, liveRes.windows || []);
    return sendJson(res, { settings, themes, apps, liveWindows: liveRes.windows || [], stagePoolSize: 3 });
  }

  if (p === '/api/settings' && req.method === 'POST') {
    const prevTheme = settings.activeThemeId;
    const patch = await readJson(req);
    settings = saveSettings({
      ...settings,
      ...patch,
      enabledAppIds: { ...settings.enabledAppIds, ...(patch?.enabledAppIds || {}) },
      customPaths: { ...settings.customPaths, ...(patch?.customPaths || {}) },
    });
    const themes = getAllThemes();
    const active = getActiveTheme(themes);
    wallpaperServer.setActiveFile(active?.filePath || '');
    await runCompositorTick();
    broadcast({ settings, themes, triggerBurst: prevTheme !== settings.activeThemeId && Boolean(settings.domainBurstEnabled) });
    return sendJson(res, settings);
  }

  if (p === '/api/import-media' && req.method === 'POST') {
    const { filePath, fileName, dataBase64 } = await readJson(req);
    let resolved = filePath && fs.existsSync(filePath) ? path.resolve(filePath) : '';
    if (!resolved && fileName && dataBase64) {
      const safeName = path.basename(fileName).replace(/[^a-zA-Z0-9._-\u4e00-\u9fa5]/g, '_');
      const saveDir = path.join(process.env.LOCALAPPDATA || path.resolve('.'), 'MirageAI', 'wallpapers');
      fs.mkdirSync(saveDir, { recursive: true });
      resolved = path.join(saveDir, safeName);
      fs.writeFileSync(resolved, Buffer.from(dataBase64, 'base64'));
    }
    if (!resolved || !fs.existsSync(resolved)) {
      return sendJson(res, { ok: false, message: '不支持或不存在的媒体文件' }, 400);
    }
    const nextMedia = Array.from(new Set([resolved, ...(settings.customMediaPaths || [])])).slice(0, 30);
    const themeId = `local:${resolved}`;
    settings = saveSettings({ ...settings, customMediaPaths: nextMedia, activeThemeId: themeId, overlayEnabled: true, bossKeyHidden: false });
    wallpaperServer.setActiveFile(resolved);
    const themes = getAllThemes();
    await runCompositorTick();
    broadcast({ settings, themes, triggerBurst: true });
    return sendJson(res, { ok: true, filePath: resolved, themeId });
  }

  if (p === '/api/launch' && req.method === 'POST') {
    const { appId, withCdp } = await readJson(req);
    return sendJson(res, await cdpInjector.launchApp(appId, settings.customPaths || {}, withCdp !== false));
  }
  if (p === '/api/inject' && req.method === 'POST') {
    const { appId } = await readJson(req);
    const themes = getAllThemes();
    const active = getActiveTheme(themes);
    return sendJson(res, await cdpInjector.injectAll(active, settings, appId || 'all'));
  }
  if (p === '/api/revert' && req.method === 'POST') {
    await win32Bridge.restoreAndStop();
    const out = await cdpInjector.revertAll(settings.customPaths || {});
    settings = saveSettings({ ...settings, overlayEnabled: false });
    broadcast({ settings });
    return sendJson(res, { ok: true, message: `已还原桌面透视与 ${out.count || 0} 个 CDP 窗口` });
  }
  if (p === '/api/quit' && req.method === 'POST') {
    sendJson(res, { ok: true });
    setTimeout(() => cleanupAndExit(), 80);
    return;
  }

  let rel = p === '/' ? 'index.html' : p.slice(1);
  let filePath = path.join(DIST_DIR, rel);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  if (SELF_TEST) {
    console.log(`MIRAGE_DESKTOP_HOST_SELFTEST_OK=http://127.0.0.1:${PORT}`);
    cleanupAndExit();
    return;
  }
  uiChild = launchUiWindow();
  setInterval(() => {
    checkBossHotkey();
    runCompositorTick().catch(() => {});
  }, 140);
});

process.on('SIGINT', cleanupAndExit);
process.on('SIGTERM', cleanupAndExit);
