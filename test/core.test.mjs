import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { WallpaperServer, BUILTIN_PRESETS, extractThemePalette } from '../electron/services/wallpaper-server.mjs';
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
  assert.ok(script.includes('rgba(28, 28, 26, 0.95)'));
  assert.ok(script.includes('form:has(textarea)'));
  assert.ok(!script.includes('domainBurst'));
});

test('Win32Bridge native zero-PowerShell koffi FFI scans Windows & supports Multi-Stage Pool', async () => {
  const bridge = new Win32Bridge();
  assert.equal(bridge.available, true);
  const res = bridge.scan(['0', '0', '0']);
  assert.equal(res.ok, true);
  assert.ok(Array.isArray(res.windows));
  const tickRes = await bridge.tick({
    stageHwnds: ['0', '0', '0'],
    enabled: false,
    bossHidden: false,
    opacityPct: 86,
    enabledApps: [],
  });
  assert.equal(tickRes.poolSize, 3);
  await bridge.restoreAndStop();
});

test('extractThemePalette extracts Steam schemecolor & real PNG pixel dominant hues', () => {
  const crimson = extractThemePalette('', {
    general: { properties: { schemecolor: { value: '0.95 0.15 0.25' } } },
  });
  assert.match(crimson.accentHex, /^#[0-9A-F]{6}$/);
  const emerald = extractThemePalette('', {
    general: { properties: { schemecolor: { value: '0.10 0.92 0.45' } } },
  });
  assert.notEqual(crimson.accentHex, emerald.accentHex);

  // Build minimal valid 2x2 vivid orange RGB PNG (filter=0) and verify PNG pixel sampling
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  const rawScanlines = Buffer.from([
    0, 255, 120, 20, 255, 120, 20,
    0, 255, 120, 20, 255, 120, 20,
  ]);
  const pngBuf = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(rawScanlines)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  const tmpPng = path.join(os.tmpdir(), `mirage-orange-${Date.now()}.png`);
  fs.writeFileSync(tmpPng, pngBuf);
  const pngPal = extractThemePalette(tmpPng, null);
  fs.unlinkSync(tmpPng);
  assert.match(pngPal.accentHex, /^#F[0-9A-F]{5}$/); // High red channel for vivid orange
});
