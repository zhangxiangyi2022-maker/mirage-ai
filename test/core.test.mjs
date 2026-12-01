import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { WallpaperServer, BUILTIN_PRESETS } from '../electron/services/wallpaper-server.mjs';
import { CdpInjector } from '../electron/services/cdp-injector.mjs';
import { Win32Bridge } from '../electron/services/win32-bridge.mjs';
import { DEFAULT_SETTINGS } from '../electron/services/settings-store.mjs';

test('WallpaperServer serves HTTP 206 streams and lists builtin + Steam/local themes', async () => {
  const tmpFile = path.join(os.tmpdir(), `mirage-wp-${Date.now()}.mp4`);
  fs.writeFileSync(tmpFile, Buffer.from('0123456789ABCDEF0123456789ABCDEF'));

  const srv = new WallpaperServer();
  const port = await srv.start();
  assert.ok(port > 0);
  srv.setActiveFile(tmpFile);
  const info = srv.getActiveMediaInfo();
  assert.equal(info.kind, 'video');

  const res = await fetch(info.url, { headers: { Range: 'bytes=0-7' } });
  assert.equal(res.status, 206);
  const buf = Buffer.from(await res.arrayBuffer());
  assert.equal(buf.length, 8);

  const themes = srv.discoverAllThemes();
  assert.ok(themes.length >= BUILTIN_PRESETS.length);
  srv.stop();
  fs.unlinkSync(tmpFile);
});

test('CdpInjector discovers 8 desktop AI/IDE targets incl. MSIX Claude & Codex', async () => {
  const srv = new WallpaperServer();
  const cdp = new CdpInjector(srv);
  const apps = await cdp.scanApps({}, []);
  assert.equal(apps.length, 8);
  for (const id of ['claude', 'codex', 'antigravity', 'cursor', 'windsurf', 'trae', 'vscode', 'terminal']) {
    assert.ok(apps.some((a) => a.id === id), `missing ${id}`);
  }
  const script = cdp.buildScript(BUILTIN_PRESETS[0], DEFAULT_SETTINGS, { url: 'http://127.0.0.1:9999/wp.mp4', kind: 'video' });
  assert.ok(script.includes('mirageai-wp-host'));
});

test('Win32Bridge native zero-PowerShell koffi FFI scans Windows cleanly', async () => {
  const bridge = new Win32Bridge();
  assert.equal(bridge.available, true);
  const res = bridge.scan('0');
  assert.equal(res.ok, true);
  assert.ok(Array.isArray(res.windows));
  await bridge.restoreAndStop();
});
