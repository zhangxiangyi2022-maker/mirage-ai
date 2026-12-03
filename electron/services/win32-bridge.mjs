import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const GW_HWNDNEXT = 2;
const GWL_EXSTYLE = -20;
const WS_EX_LAYERED = 0x00080000;
const WS_EX_TRANSPARENT = 0x00000020;
const WS_EX_TOOLWINDOW = 0x00000080;
const WS_EX_NOACTIVATE = 0x08000000;
const SWP_NOSIZE = 0x0001;
const SWP_NOMOVE = 0x0002;
const SWP_NOACTIVATE = 0x0010;
const SWP_SHOWWINDOW = 0x0040;
const SWP_HIDEWINDOW = 0x0080;
const HWND_TOPMOST = -1;
const HWND_NOTOPMOST = -2;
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
  if (p === 'claude' || p === 'claude-desktop') return 'claude';
  if (p === 'chatgpt' || p === 'codex' || p === 'chatgpt-desktop' || t.startsWith('chatgpt') || t.startsWith('codex')) return 'codex';
  if (p.includes('antigravity') || t.includes('antigravity')) return 'antigravity';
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
    this.pidCache = new Map();
    this.pidCacheClearedAt = Date.now();
    this.styledStages = new Set();
  }

  ensureClickThroughStageStyle(stagePtr) {
    const w32 = this.w32;
    if (!w32 || !stagePtr || this.styledStages.has(stagePtr)) return;
    try {
      const ex = w32.GetWindowLongW(stagePtr, GWL_EXSTYLE);
      w32.SetWindowLongW(
        stagePtr,
        GWL_EXSTYLE,
        ex | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE
      );
      this.styledStages.add(stagePtr);
    } catch {}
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
    let prevRealWindow = 0; // Tracks the visible non-stage window immediately above in Z-order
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
          const len = w32.GetWindowTextW(hwndVal, titleBuf, 255);
          const title = decodeUtf16Buf(titleBuf, len).trim();

          let gotRect = false;
          try {
            if (w32.DwmGetWindowRect(hwndVal, DWMWA_EXTENDED_FRAME_BOUNDS, rectOut, 16) === 0) {
              gotRect = rectOut.right - rectOut.left > 0 && rectOut.bottom - rectOut.top > 0;
            }
          } catch {}
          if (!gotRect) {
            gotRect = Boolean(w32.GetWindowRect(hwndVal, rectOut));
          }

          const width = gotRect ? rectOut.right - rectOut.left : 0;
          const height = gotRect ? rectOut.bottom - rectOut.top : 0;
          const isRealWindow = Boolean(title && width >= 260 && height >= 200);

          if (isRealWindow && pid && pid !== selfPid && !title.startsWith('MirageAI')) {
            const procName = getProcessName(w32, pid, pidCache);
            const appId = classifyWindowAppId(procName, title);
            if (appId) {
              let dpiScale = 1.0;
              try {
                const dpi = w32.GetDpiForWindow(hwndVal);
                if (dpi >= 96 && dpi <= 480) dpiScale = dpi / 96.0;
              } catch {}
              windows.push({
                hwnd: hBig.toString(),
                rawHwnd: hwndVal,
                pid,
                hwndAbove: prevRealWindow,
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

          // Record this visible application window as the Z-order ceiling for any window below it
          if (isRealWindow) {
            prevRealWindow = hwndVal;
          }
        }
      }
      hwndVal = w32.GetWindow(hwndVal, GW_HWNDNEXT);
    }

    return { ok: true, windows };
  }

  /**
   * Positions click-through translucent wallpaper veil windows:
   * - Directly OVER each enabled AI window so Windows 11 DirectComposition apps show the live video immediately
   * - Directly UNDER any non-target window (like MirageAI Studio itself or Explorer) that sits in front of the AI window!
   */
  async tick({ stageHwnd = '0', stageHwnds = [], enabled = true, bossHidden = false, enabledApps = [] }) {
    const w32 = this.w32;
    if (!w32) return { ok: false, windows: [], boundCount: 0, poolSize: 0 };

    const pool = Array.isArray(stageHwnds) && stageHwnds.length > 0
      ? stageHwnds
      : stageHwnd && stageHwnd !== '0'
        ? [stageHwnd]
        : [];

    const res = this.scan(pool);
    const activeSet = new Set(enabledApps);
    const targets = [];

    if (enabled && !bossHidden) {
      for (const w of res.windows) {
        if (activeSet.has(w.appId)) {
          targets.push(w);
        }
      }
    }

    targets.sort((a, b) => Number(b.isForeground) - Number(a.isForeground));

    let boundCount = 0;
    for (let i = 0; i < pool.length; i++) {
      const stagePtr = Number(pool[i] || 0);
      if (!stagePtr || !w32.IsWindow(stagePtr)) continue;
      this.ensureClickThroughStageStyle(stagePtr);

      const target = targets[i];
      if (target) {
        if (target.isForeground || !target.hwndAbove) {
          w32.SetWindowPos(
            stagePtr,
            HWND_TOPMOST,
            target.left,
            target.top,
            target.width,
            target.height,
            SWP_NOACTIVATE | SWP_SHOWWINDOW
          );
        } else {
          // Drop topmost first, then sandwich directly behind hwndAbove (which is directly IN FRONT of target!)
          w32.SetWindowPos(stagePtr, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
          w32.SetWindowPos(
            stagePtr,
            target.hwndAbove,
            target.left,
            target.top,
            target.width,
            target.height,
            SWP_NOACTIVATE | SWP_SHOWWINDOW
          );
        }
        boundCount++;
      } else {
        w32.SetWindowPos(stagePtr, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOACTIVATE | SWP_HIDEWINDOW | SWP_NOSIZE | SWP_NOMOVE);
      }
    }

    return { ...res, boundCount, poolSize: pool.length, targets };
  }

  async restoreAndStop() {
    this.styledStages.clear();
    return { ok: true };
  }
}
