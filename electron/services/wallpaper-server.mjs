import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';

const MIME_MAP = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const paletteCache = new Map();

function hslToHex(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;
  const k = (n) => (n + hue / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x) => Math.round(x * 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 200, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h * 60, s: s * 100, l: l * 100 };
}

function buildPaletteFromHue(hue) {
  return {
    accentHex: hslToHex(hue, 86, 62),
    secondaryHex: hslToHex(hue + 44, 82, 66),
    canvasBg: hslToHex(hue, 42, 9),
  };
}

function samplePngDominantHue(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size < 32 || stat.size > 2 * 1024 * 1024) return null;
    const buf = fs.readFileSync(filePath);
    if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;

    let offset = 8;
    let width = 0;
    let height = 0;
    let bitDepth = 8;
    let colorType = 2;
    const idatParts = [];

    while (offset + 8 <= buf.length) {
      const len = buf.readUInt32BE(offset);
      const type = buf.toString('ascii', offset + 4, offset + 8);
      const dataStart = offset + 8;
      const dataEnd = dataStart + len;
      if (dataEnd > buf.length) break;

      if (type === 'IHDR' && len >= 13) {
        width = buf.readUInt32BE(dataStart);
        height = buf.readUInt32BE(dataStart + 4);
        bitDepth = buf[dataStart + 8];
        colorType = buf[dataStart + 9];
      } else if (type === 'PLTE' && len >= 3) {
        let bestS = -1;
        let bestH = 200;
        for (let i = dataStart; i + 2 < dataEnd; i += 3) {
          const { h, s, l } = rgbToHsl(buf[i], buf[i + 1], buf[i + 2]);
          if (l > 12 && l < 90 && s > bestS) {
            bestS = s;
            bestH = h;
          }
        }
        if (bestS > 15) return bestH;
      } else if (type === 'IDAT') {
        idatParts.push(buf.subarray(dataStart, dataEnd));
      } else if (type === 'IEND') {
        break;
      }
      offset = dataEnd + 4;
    }

    if (bitDepth === 8 && (colorType === 2 || colorType === 6) && width > 0 && height > 0 && idatParts.length > 0) {
      const raw = zlib.inflateSync(Buffer.concat(idatParts));
      const bpp = colorType === 6 ? 4 : 3;
      const stride = 1 + width * bpp;
      const buckets = new Float64Array(12);
      const rowStep = Math.max(1, Math.floor(height / 24));
      const colStep = Math.max(1, Math.floor(width / 24));

      for (let y = 0; y < height; y += rowStep) {
        const rowStart = y * stride;
        if (rowStart >= raw.length) break;
        const filterType = raw[rowStart];
        if (filterType !== 0) continue; // Sample raw unfiltered scanlines cleanly
        for (let x = 0; x < width; x += colStep) {
          const px = rowStart + 1 + x * bpp;
          if (px + 2 >= raw.length) break;
          const { h, s, l } = rgbToHsl(raw[px], raw[px + 1], raw[px + 2]);
          if (s > 18 && l > 12 && l < 88) {
            const idx = Math.floor(((h % 360) + 360) % 360 / 30) % 12;
            buckets[idx] += s;
          }
        }
      }

      let topIdx = -1;
      let topVal = 0;
      for (let i = 0; i < 12; i++) {
        if (buckets[i] > topVal) {
          topVal = buckets[i];
          topIdx = i;
        }
      }
      if (topIdx >= 0) return topIdx * 30 + 15;
    }
  } catch {}
  return null;
}

export function extractThemePalette(filePath = '', projectJson = null) {
  const cacheKey = `${filePath}|${projectJson?.general?.properties?.schemecolor?.value || ''}`;
  if (paletteCache.has(cacheKey)) return paletteCache.get(cacheKey);

  // 1. Official Steam Wallpaper Engine schemecolor ("R G B" floats 0..1)
  const rawScheme = projectJson?.general?.properties?.schemecolor?.value;
  if (typeof rawScheme === 'string') {
    const nums = rawScheme
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => Number.isFinite(n));
    if (nums.length >= 3) {
      const scale = nums.some((n) => n > 1.001) ? 1 : 255;
      const { h, s } = rgbToHsl(nums[0] * scale, nums[1] * scale, nums[2] * scale);
      if (s > 8) {
        const pal = buildPaletteFromHue(h);
        paletteCache.set(cacheKey, pal);
        return pal;
      }
    }
  }

  // 2. Real PNG pixel/palette dominant hue sampling
  if (filePath && /\.png$/i.test(filePath) && fs.existsSync(filePath)) {
    const pngHue = samplePngDominantHue(filePath);
    if (pngHue !== null) {
      const pal = buildPaletteFromHue(pngHue);
      paletteCache.set(cacheKey, pal);
      return pal;
    }
  }

  // 3. Deterministic perceptual hash from file header + filename so every video/image gets a rich accent
  let hash = 2166136261;
  const seedStr = path.basename(filePath || 'mirage');
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  if (filePath && fs.existsSync(filePath)) {
    try {
      const fd = fs.openSync(filePath, 'r');
      const head = Buffer.alloc(256);
      const bytes = fs.readSync(fd, head, 0, 256, 0);
      fs.closeSync(fd);
      for (let i = 0; i < bytes; i += 4) {
        hash ^= head[i];
        hash = Math.imul(hash, 16777619);
      }
    } catch {}
  }
  const hue = Math.abs(hash) % 360;
  const pal = buildPaletteFromHue(hue);
  paletteCache.set(cacheKey, pal);
  return pal;
}

export const BUILTIN_PRESETS = [
  {
    id: 'preset:void-cosmos',
    title: '领域·苍蓝星渊',
    source: 'builtin',
    kind: 'procedural',
    accentHex: '#38BDF8',
    secondaryHex: '#818CF8',
    canvasBg: '#090E1A',
    filePath: '',
    thumbUrl: '',
  },
  {
    id: 'preset:crimson-domain',
    title: '赫·绯红炽域',
    source: 'builtin',
    kind: 'procedural',
    accentHex: '#FB7185',
    secondaryHex: '#F97316',
    canvasBg: '#160B10',
    filePath: '',
    thumbUrl: '',
  },
  {
    id: 'preset:emerald-matrix',
    title: '翡翠·赛博矩阵',
    source: 'builtin',
    kind: 'procedural',
    accentHex: '#34D399',
    secondaryHex: '#22D3EE',
    canvasBg: '#071512',
    filePath: '',
    thumbUrl: '',
  },
  {
    id: 'preset:claude-amber',
    title: 'Claude 暖琥珀星云',
    source: 'builtin',
    kind: 'procedural',
    accentHex: '#D97757',
    secondaryHex: '#FBBF24',
    canvasBg: '#191613',
    filePath: '',
    thumbUrl: '',
  },
];

export class WallpaperServer {
  constructor() {
    this.port = 0;
    this.server = null;
    this.activeFile = '';
  }

  async start() {
    if (this.server && this.port > 0) return this.port;
    return new Promise((resolve) => {
      this.server = http.createServer((req, res) => this.handleRequest(req, res));
      this.server.listen(0, '127.0.0.1', () => {
        const addr = this.server.address();
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve(this.port);
      });
    });
  }

  setActiveFile(filePath) {
    if (filePath && fs.existsSync(filePath)) {
      this.activeFile = path.resolve(filePath);
    } else {
      this.activeFile = '';
    }
  }

  getActiveMediaInfo() {
    if (!this.activeFile || !fs.existsSync(this.activeFile) || !this.port) {
      return { url: '', kind: 'none', fileName: '' };
    }
    const ext = path.extname(this.activeFile).toLowerCase();
    const isVideo = ['.mp4', '.webm', '.mov', '.m4v'].includes(ext);
    const bust = fs.statSync(this.activeFile).mtimeMs | 0;
    return {
      url: `http://127.0.0.1:${this.port}/wallpaper?v=${bust}&ext=${encodeURIComponent(ext)}`,
      kind: isVideo ? 'video' : 'image',
      fileName: path.basename(this.activeFile),
    };
  }

  handleRequest(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache');

    const urlObj = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);
    let targetFile = this.activeFile;
    if (urlObj.pathname === '/thumb' || urlObj.pathname === '/media') {
      const qPath = urlObj.searchParams.get('p') || '';
      if (qPath && fs.existsSync(qPath)) targetFile = path.resolve(qPath);
    }

    if (!targetFile || !fs.existsSync(targetFile)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const ext = path.extname(targetFile).toLowerCase();
    const mime = MIME_MAP[ext] || 'application/octet-stream';
    const stat = fs.statSync(targetFile);
    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      const start = match && match[1] ? parseInt(match[1], 10) : 0;
      const end = match && match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
      if (start >= total || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': mime,
      });
      fs.createReadStream(targetFile, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Accept-Ranges': 'bytes',
      'Content-Length': total,
      'Content-Type': mime,
    });
    fs.createReadStream(targetFile).pipe(res);
  }

  buildLocalTheme(filePath) {
    const full = path.resolve(filePath);
    const ext = path.extname(full).toLowerCase();
    const isVideo = ['.mp4', '.webm', '.mov', '.m4v'].includes(ext);
    const pal = extractThemePalette(full, null);
    return {
      id: `local:${full}`,
      title: path.basename(full, ext),
      source: 'local',
      kind: isVideo ? 'video' : 'image',
      accentHex: pal.accentHex,
      secondaryHex: pal.secondaryHex,
      canvasBg: pal.canvasBg,
      filePath: full,
      mediaUrl: this.port ? `http://127.0.0.1:${this.port}/media?p=${encodeURIComponent(full)}` : '',
      thumbUrl: !isVideo && this.port ? `http://127.0.0.1:${this.port}/thumb?p=${encodeURIComponent(full)}` : '',
    };
  }

  discoverAllThemes(extraPaths = []) {
    const items = [...BUILTIN_PRESETS];
    const seen = new Set();

    for (const extra of extraPaths) {
      if (extra && fs.existsSync(extra)) {
        const full = path.resolve(extra);
        const ext = path.extname(full).toLowerCase();
        if (MIME_MAP[ext] && !seen.has(full)) {
          seen.add(full);
          items.push(this.buildLocalTheme(full));
        }
      }
    }

    const customDir = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.mirageai'), 'MirageAI', 'wallpapers');
    if (fs.existsSync(customDir)) {
      try {
        for (const f of fs.readdirSync(customDir)) {
          const full = path.resolve(customDir, f);
          const ext = path.extname(f).toLowerCase();
          if (MIME_MAP[ext] && !seen.has(full)) {
            seen.add(full);
            items.push(this.buildLocalTheme(full));
          }
        }
      } catch {}
    }

    const workshopDirs = [
      'C:\\Program Files (x86)\\Steam\\steamapps\\workshop\\content\\431960',
      'D:\\SteamLibrary\\steamapps\\workshop\\content\\431960',
      'E:\\SteamLibrary\\steamapps\\workshop\\content\\431960',
      'F:\\SteamLibrary\\steamapps\\workshop\\content\\431960',
      'D:\\Steam\\steamapps\\workshop\\content\\431960',
      'E:\\Steam\\steamapps\\workshop\\content\\431960',
    ];

    for (const wsDir of workshopDirs) {
      if (!fs.existsSync(wsDir)) continue;
      try {
        const subDirs = fs.readdirSync(wsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).slice(0, 80);
        for (const sub of subDirs) {
          const itemDir = path.join(wsDir, sub.name);
          const projPath = path.join(itemDir, 'project.json');
          let title = `Wallpaper #${sub.name}`;
          let mainFile = '';
          let previewFile = '';
          let pjObj = null;

          if (fs.existsSync(projPath)) {
            try {
              pjObj = JSON.parse(fs.readFileSync(projPath, 'utf8'));
              if (pjObj.title) title = pjObj.title;
              if (pjObj.file) mainFile = path.join(itemDir, pjObj.file);
              if (pjObj.preview) previewFile = path.join(itemDir, pjObj.preview);
            } catch {}
          }

          if (!mainFile || !fs.existsSync(mainFile)) {
            const files = fs.readdirSync(itemDir);
            const vid = files.find((f) => /\.(mp4|webm)$/i.test(f));
            const img = files.find((f) => /\.(jpg|jpeg|png|webp)$/i.test(f) && !/^preview\./i.test(f));
            if (vid) mainFile = path.join(itemDir, vid);
            else if (img) mainFile = path.join(itemDir, img);
          }

          if (mainFile && fs.existsSync(mainFile)) {
            const ext = path.extname(mainFile).toLowerCase();
            if (!MIME_MAP[ext] || seen.has(mainFile)) continue;
            seen.add(mainFile);
            const isVideo = ['.mp4', '.webm', '.mov', '.m4v'].includes(ext);
            const thumb = previewFile && fs.existsSync(previewFile) ? previewFile : (!isVideo ? mainFile : '');
            const pal = extractThemePalette(thumb || mainFile, pjObj);
            items.push({
              id: `steam:${sub.name}`,
              title,
              source: 'steam',
              kind: isVideo ? 'video' : 'image',
              accentHex: pal.accentHex,
              secondaryHex: pal.secondaryHex,
              canvasBg: pal.canvasBg,
              filePath: mainFile,
              mediaUrl: this.port ? `http://127.0.0.1:${this.port}/media?p=${encodeURIComponent(mainFile)}` : '',
              thumbUrl: thumb && this.port ? `http://127.0.0.1:${this.port}/thumb?p=${encodeURIComponent(thumb)}` : '',
            });
          }
          if (items.length >= 40) break;
        }
      } catch {}
    }

    return items;
  }

  stop() {
    if (this.server) {
      try { this.server.close(); } catch {}
      this.server = null;
    }
  }
}
