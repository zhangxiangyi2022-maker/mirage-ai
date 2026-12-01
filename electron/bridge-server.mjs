import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSettings, saveSettings } from './services/settings-store.mjs';
import { WallpaperServer } from './services/wallpaper-server.mjs';
import { CdpInjector } from './services/cdp-injector.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.MIRAGEAI_PORT || 5189);

let settings = loadSettings();
const sseClients = new Set();
const wallpaperServer = new WallpaperServer();
const cdpInjector = new CdpInjector(wallpaperServer);

await wallpaperServer.start();

function broadcast(payload) {
  const frame = `data: ${JSON.stringify(payload)}\n\n`;
  for (const r of sseClients) {
    try { r.write(frame); } catch { sseClients.delete(r); }
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function readJson(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch { resolve({}); }
    });
  });
}

function sendJson(res, obj, code = 200) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const p = urlObj.pathname;

  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(':\n\n');
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (p === '/api/state') {
    const themes = wallpaperServer.discoverAllThemes();
    const apps = await cdpInjector.scanApps(settings.customPaths || {}, []);
    return sendJson(res, { settings, themes, apps, liveWindows: [] });
  }
  if (p === '/api/settings' && req.method === 'POST') {
    const patch = await readJson(req);
    settings = saveSettings({
      ...settings,
      ...patch,
      enabledAppIds: { ...settings.enabledAppIds, ...(patch?.enabledAppIds || {}) },
      customPaths: { ...settings.customPaths, ...(patch?.customPaths || {}) },
    });
    const themes = wallpaperServer.discoverAllThemes();
    broadcast({ settings, themes, triggerBurst: Boolean(settings.domainBurstEnabled) });
    return sendJson(res, settings);
  }
  if (p === '/api/launch' && req.method === 'POST') {
    const { appId, withCdp } = await readJson(req);
    return sendJson(res, await cdpInjector.launchApp(appId, settings.customPaths || {}, withCdp !== false));
  }
  if (p === '/api/inject' && req.method === 'POST') {
    const { appId } = await readJson(req);
    const themes = wallpaperServer.discoverAllThemes();
    const active = themes.find((t) => t.id === settings.activeThemeId) || themes[0];
    return sendJson(res, await cdpInjector.injectAll(active, settings, appId || 'all'));
  }
  if (p === '/api/revert' && req.method === 'POST') {
    const out = await cdpInjector.revertAll(settings.customPaths || {});
    settings = saveSettings({ ...settings, overlayEnabled: false });
    broadcast({ settings });
    return sendJson(res, { ok: true, message: `已还原 ${out.count || 0} 个 CDP 窗口` });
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
  console.log(`MIRAGEAI_BRIDGE_READY=http://127.0.0.1:${PORT}`);
});
