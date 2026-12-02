import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const GW_HWNDNEXT = 2;
const GWL_EXSTYLE = -20;
const WS_EX_LAYERED = 0x00080000;
const LWA_ALPHA = 0x00000002;
const SWP_NOSIZE = 0x0001;
const SWP_NOMOVE = 0x0002;
const SWP_NOACTIVATE = 0x0010;
const SWP_SHOWWINDOW = 0x0040;
const SWP_HIDEWINDOW = 0x0080;
const DWMWA_EXTENDED_FRAME_BOUNDS = 9;
const DWMWA_CLOAKED = 14;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

let api = null;

function initWin32() {
  if (api !== null) return api;
  if (process.platform !== 'win32') {
    api = false;
    return api;
  }
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const dwmapi = koffi.load('dwmapi.dll');
    const kernel32 = koffi.load('kernel32.dll');

    const RECT = koffi.struct('MIRAGE_RECT', {
      left: 'long',
      top: 'long',
      right: 'long',
      bottom: 'long',
    });

    api = {
      RECT,
      GetTopWindow: user32.func('intptr __stdcall GetTopWindow(intptr hWnd)'),
      GetWindow: user32.func('intptr __stdcall GetWindow(intptr hWnd, uint uCmd)'),
      IsWindow: user32.func('bool __stdcall IsWindow(intptr hWnd)'),
      IsWindowVisible: user32.func('bool __stdcall IsWindowVisible(intptr hWnd)'),
      IsIconic: user32.func('bool __stdcall IsIconic(intptr hWnd)'),
      GetForegroundWindow: user32.func('intptr __stdcall GetForegroundWindow()'),
      GetWindowThreadProcessId: user32.func('uint32 __stdcall GetWindowThreadProcessId(intptr hWnd, _Out_ uint32 *pid)'),
      GetWindowTextW: user32.func('int __stdcall GetWindowTextW(intptr hWnd, _Out_ uint16 *lpString, int nMaxCount)'),
      GetWindowRect: user32.func('bool __stdcall GetWindowRect(intptr hWnd, _Out_ MIRAGE_RECT *lpRect)'),
      GetWindowLongW: user32.func('long __stdcall GetWindowLongW(intptr hWnd, int nIndex)'),
      SetWindowLongW: user32.func('long __stdcall SetWindowLongW(intptr hWnd, int nIndex, long dwNewLong)'),
      SetLayeredWindowAttributes: user32.func('bool __stdcall SetLayeredWindowAttributes(intptr hwnd, uint32 crKey, uint8 bAlpha, uint32 dwFlags)'),
      SetWindowPos: user32.func('bool __stdcall SetWindowPos(intptr hWnd, intptr hWndInsertAfter, int X, int Y, int cx, int cy, uint32 uFlags)'),
      GetDpiForWindow: user32.func('uint32 __stdcall GetDpiForWindow(intptr hwnd)'),
      DwmGetWindowRect: dwmapi.func('long __stdcall DwmGetWindowAttribute(intptr hwnd, uint32 attr, _Out_ MIRAGE_RECT *pv, uint32 cb)'),
      DwmGetWindowInt: dwmapi.func('long __stdcall DwmGetWindowAttribute(intptr hwnd, uint32 attr, _Out_ int32 *pv, uint32 cb)'),
      OpenProcess: kernel32.func('intptr __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)'),
      QueryFullProcessImageNameW: kernel32.func('bool __stdcall QueryFullProcessImageNameW(intptr hProc, uint32 flags, _Out_ uint16 *exe, _Inout_ uint32 *size)'),
      CloseHandle: kernel32.func('bool __stdcall CloseHandle(intptr hObject)'),
    };
  } catch {
    api = false;
  }
  return api;
}

function decodeUtf16Buf(u16, len) {
  if (!len || len <= 0) return '';
  return Buffer.from(u16.buffer, u16.byteOffset, len * 2).toString('utf16le').replace(/\0+$/, '');
}

function getProcessName(w32, pid, pidCache) {
  if (pidCache.has(pid)) return pidCache.get(pid);
  let name = '';
  try {
    const hProc = w32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
    if (hProc) {
      try {
        const buf = new Uint16Array(520);
        const sizeArr = [buf.length];
        if (w32.QueryFullProcessImageNameW(hProc, 0, buf, sizeArr)) {
          const full = decodeUtf16Buf(buf, sizeArr[0]);
          name = path.basename(full, path.extname(full));
        }
      } finally {
        w32.CloseHandle(hProc);
      }
    }
  } catch {}
  pidCache.set(pid, name);
  return name;
}

function classifyWindowAppId(procName = '', title = '') {
  const p = procName.trim().toLowerCase();
  const t = title.trim().toLowerCase();
  if (p === 'claude') return 'claude';
  if (p === 'chatgpt' || p === 'codex' || t.startsWith('chatgpt') || t.startsWith('codex')) return 'codex';
  if (p === 'antigravity' || (p === 'electron' && t.includes('antigravity'))) return 'antigravity';
  if (p === 'cursor') return 'cursor';
  if (p === 'windsurf') return 'windsurf';
  if (p === 'trae') return 'trae';
  if (p === 'code') return 'vscode';
  if (p === 'gemini' || (p === 'msedgewebview2' && t === 'gemini')) return 'gemini';
  if (t.includes('deepseek') && p !== 'explorer') return 'deepseek';
  if (p === 'windowsterminal' || p === 'wt') return 'terminal';
  return '';
}

export class Win32Bridge {
  constructor() {
    this.w32 = initWin32();
    this.available = Boolean(this.w32);
    this.originalExStyles = new Map();
    this.lastAlpha = new Map();
    this.pidCache = new Map();
    this.pidCacheClearedAt = Date.now();
  }

  scan(stageHwndOrList = '0') {
    const w32 = this.w32;
    if (!w32) return { ok: false, windows: [] };

    if (Date.now() - this.pidCacheClearedAt > 60000) {
      this.pidCache.clear();
      this.pidCacheClearedAt = Date.now();
    }

    const rawList = Array.isArray(stageHwndOrList) ? stageHwndOrList : [stageHwndOrList];
    const ignoreHwnds = new Set(rawList.map((v) => BigInt(v || '0')));
    const selfPid = process.pid;
    const fgHwnd = BigInt(w32.GetForegroundWindow() || 0);
    const pidCache = this.pidCache;
    const windows = [];

    const titleBuf = new Uint16Array(256);
    const pidOut = [0];
    const cloakedOut = [0];
    const rectOut = {};

    let hwndVal = w32.GetTopWindow(0);
    let guard = 0;

    while (hwndVal && guard++ < 450) {
      const hBig = BigInt(hwndVal);
      if (!ignoreHwnds.has(hBig) && w32.IsWindowVisible(hwndVal) && !w32.IsIconic(hwndVal)) {
        let cloaked = false;
        try {
          if (w32.DwmGetWindowInt(hwndVal, DWMWA_CLOAKED, cloakedOut, 4) === 0 && cloakedOut[0] !== 0) {
            cloaked = true;
          }
        } catch {}

        if (!cloaked) {
          w32.GetWindowThreadProcessId(hwndVal, pidOut);
          const pid = pidOut[0];
          if (pid && pid !== selfPid) {
            const len = w32.GetWindowTextW(hwndVal, titleBuf, 255);
            const title = decodeUtf16Buf(titleBuf, len).trim();
            if (title && !title.startsWith('MirageAI')) {
              const procName = getProcessName(w32, pid, pidCache);
              const appId = classifyWindowAppId(procName, title);
              if (appId) {
                let gotRect = false;
                try {
                  if (w32.DwmGetWindowRect(hwndVal, DWMWA_EXTENDED_FRAME_BOUNDS, rectOut, 16) === 0) {
                    gotRect = rectOut.right - rectOut.left > 0 && rectOut.bottom - rectOut.top > 0;
                  }
                } catch {}
                if (!gotRect) {
                  gotRect = Boolean(w32.GetWindowRect(hwndVal, rectOut));
                }
                if (gotRect) {
                  const width = rectOut.right - rectOut.left;
                  const height = rectOut.bottom - rectOut.top;
                  if (width >= 260 && height >= 200) {
                    let dpiScale = 1.0;
                    try {
                      const dpi = w32.GetDpiForWindow(hwndVal);
                      if (dpi >= 96 && dpi <= 480) dpiScale = dpi / 96.0;
                    } catch {}
                    windows.push({
                      hwnd: hBig.toString(),
                      rawHwnd: hwndVal,
                      appId,
                      processName: procName,
                      title,
                      left: rectOut.left,
                      top: rectOut.top,
                      width,
                      height,
                      dpiScale,
                      isForeground: hBig === fgHwnd,
                    });
                  }
                }
              }
            }
          }
        }
      }
      hwndVal = w32.GetWindow(hwndVal, GW_HWNDNEXT);
    }

    return { ok: true, windows };
  }

  applyOpacity(hwnd, alpha) {
    const w32 = this.w32;
    if (!w32) return;
    if (!this.originalExStyles.has(hwnd)) {
      this.originalExStyles.set(hwnd, w32.GetWindowLongW(hwnd, GWL_EXSTYLE));
    }
    const orig = this.originalExStyles.get(hwnd);
    if ((orig & WS_EX_LAYERED) === 0) {
      w32.SetWindowLongW(hwnd, GWL_EXSTYLE, orig | WS_EX_LAYERED);
    }
    if (this.lastAlpha.get(hwnd) !== alpha) {
      w32.SetLayeredWindowAttributes(hwnd, 0, alpha, LWA_ALPHA);
      this.lastAlpha.set(hwnd, alpha);
    }
  }

  restoreWindow(hwnd) {
    const w32 = this.w32;
    if (!w32 || !this.originalExStyles.has(hwnd)) return;
    const orig = this.originalExStyles.get(hwnd);
    try {
      if (w32.IsWindow(hwnd)) {
        w32.SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA);
        w32.SetWindowLongW(hwnd, GWL_EXSTYLE, orig);
      }
    } catch {}
    this.originalExStyles.delete(hwnd);
    this.lastAlpha.delete(hwnd);
  }

  async tick({ stageHwnd = '0', stageHwnds = [], enabled = true, bossHidden = false, opacityPct = 86, enabledApps = [] }) {
    const w32 = this.w32;
    if (!w32) return { ok: false, windows: [], boundCount: 0 };

    const pool = Array.isArray(stageHwnds) && stageHwnds.length > 0
      ? stageHwnds
      : stageHwnd && stageHwnd !== '0'
        ? [stageHwnd]
        : [];

    const res = this.scan(pool);
    const activeSet = new Set(enabledApps);
    const clampedPct = Math.max(58, Math.min(98, Number(opacityPct) || 86));
    const alpha = Math.round((clampedPct / 100) * 255);

    const targets = [];
    const activeHwnds = new Set();

    for (const w of res.windows) {
      const want = enabled && !bossHidden && activeSet.has(w.appId);
      if (want) {
        activeHwnds.add(w.rawHwnd);
        this.applyOpacity(w.rawHwnd, alpha);
        targets.push(w);
      } else {
        this.restoreWindow(w.rawHwnd);
      }
    }

    for (const h of Array.from(this.originalExStyles.keys())) {
      if (!activeHwnds.has(h)) this.restoreWindow(h);
    }

    // Prioritize foreground window first, followed by top-to-bottom Z-order windows
    targets.sort((a, b) => Number(b.isForeground) - Number(a.isForeground));

    let boundCount = 0;
    for (let i = 0; i < pool.length; i++) {
      const stagePtr = Number(pool[i] || 0);
      if (!stagePtr || !w32.IsWindow(stagePtr)) continue;
      const target = targets[i];
      if (target) {
        w32.SetWindowPos(
          stagePtr,
          target.rawHwnd,
          target.left,
          target.top,
          target.width,
          target.height,
          SWP_NOACTIVATE | SWP_SHOWWINDOW
        );
        boundCount++;
      } else {
        w32.SetWindowPos(stagePtr, 0, 0, 0, 0, 0, SWP_NOACTIVATE | SWP_HIDEWINDOW | SWP_NOSIZE | SWP_NOMOVE);
      }
    }

    return { ...res, boundCount, poolSize: pool.length };
  }

  async restoreAndStop() {
    for (const h of Array.from(this.originalExStyles.keys())) {
      this.restoreWindow(h);
    }
    return { ok: true };
  }
}
