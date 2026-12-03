import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';

function discoverMsixPackages(localAppData) {
  const pkgsDir = path.join(localAppData, 'Packages');
  const winAppsProg = 'C:\\Program Files\\WindowsApps';
  const map = { claude: null, codex: null };
  if (!localAppData || !fs.existsSync(pkgsDir)) return map;

  try {
    for (const ent of fs.readdirSync(pkgsDir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      if (ent.name.startsWith('Claude_') && !map.claude) {
        map.claude = {
          family: ent.name,
          aumid: `${ent.name}!Claude`,
          roaming: path.join(pkgsDir, ent.name, 'LocalCache', 'Roaming', 'Claude'),
          realExe: '',
        };
      } else if ((ent.name.startsWith('OpenAI.Codex_') || ent.name.startsWith('OpenAI.ChatGPT')) && !map.codex) {
        map.codex = {
          family: ent.name,
          aumid: `${ent.name}!App`,
          roaming: path.join(pkgsDir, ent.name, 'LocalCache', 'Roaming', 'Codex'),
          realExe: '',
        };
      }
    }
  } catch {}

  // Also check running process paths or WindowsApps subfolder if accessible
  if (fs.existsSync(winAppsProg)) {
    try {
      for (const ent of fs.readdirSync(winAppsProg, { withFileTypes: true })) {
        if (!ent.isDirectory()) continue;
        if (map.claude && ent.name.startsWith('Claude_') && ent.name.includes('x64')) {
          const p = path.join(winAppsProg, ent.name, 'app', 'Claude.exe');
          if (fs.existsSync(p)) map.claude.realExe = p;
        }
        if (map.codex && (ent.name.startsWith('OpenAI.Codex_') || ent.name.startsWith('OpenAI.ChatGPT')) && ent.name.includes('x64')) {
          const p = path.join(winAppsProg, ent.name, 'app', 'ChatGPT.exe');
          if (fs.existsSync(p)) map.codex.realExe = p;
        }
      }
    } catch {}
  }

  return map;
}

function fileOrAliasExists(filePath) {
  if (!filePath) return false;
  try {
    fs.lstatSync(filePath);
    return true;
  } catch {
    return fs.existsSync(filePath);
  }
}

export function getAppDefinitions(customPaths = {}) {
  const local = process.env.LOCALAPPDATA || '';
  const roaming = process.env.APPDATA || '';
  const prog = process.env.ProgramFiles || 'C:\\Program Files';
  const winApps = path.join(local, 'Microsoft', 'WindowsApps');
  const home = os.homedir();
  const msix = discoverMsixPackages(local);

  return [
    {
      id: 'claude',
      name: 'Claude',
      shortName: 'Claude',
      defaultPort: 9223,
      supportsCdp: true,
      isWebView2: false,
      safeAutoRestart: true,
      procNames: ['claude.exe', 'claude-desktop.exe'],
      excludePathSubstr: 'claude-code', // Never touch Claude Code CLI agent sessions!
      portFiles: [
        path.join(roaming, 'Claude', 'DevToolsActivePort'),
        msix.claude ? path.join(msix.claude.roaming, 'DevToolsActivePort') : '',
      ],
      exeCandidates: [
        customPaths.claude,
        msix.claude?.realExe || '',
        path.join(winApps, 'claude-desktop.exe'),
        path.join(local, 'AnthropicClaude', 'claude.exe'),
        path.join(local, 'Programs', 'Claude', 'Claude.exe'),
      ],
      msixAumid: msix.claude ? msix.claude.aumid : '',
    },
    {
      id: 'codex',
      name: 'OpenAI Codex',
      shortName: 'Codex',
      defaultPort: 9224,
      supportsCdp: true,
      isWebView2: true, // Uses WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS too
      safeAutoRestart: true,
      procNames: ['ChatGPT.exe', 'chatgpt-desktop.exe'],
      excludePathSubstr: 'app-server-daemon',
      portFiles: [
        msix.codex ? path.join(msix.codex.roaming, 'DevToolsActivePort') : '',
        path.join(roaming, 'Codex', 'DevToolsActivePort'),
        path.join(roaming, 'ChatGPT', 'DevToolsActivePort'),
      ],
      exeCandidates: [
        customPaths.codex,
        path.join(winApps, 'chatgpt-desktop.exe'),
        msix.codex?.realExe || '',
        path.join(local, 'Programs', 'ChatGPT', 'ChatGPT.exe'),
      ],
      msixAumid: msix.codex ? msix.codex.aumid : '',
    },
    {
      id: 'antigravity',
      name: 'Antigravity',
      shortName: 'Antigravity',
      defaultPort: 9222,
      supportsCdp: true,
      isWebView2: false,
      safeAutoRestart: false, // Active IDE — open new debug window without force-closing open workspace
      procNames: ['Antigravity.exe'],
      excludePathSubstr: '',
      portFiles: [
        path.join(roaming, 'Antigravity', 'DevToolsActivePort'),
        path.join(home, '.gemini', 'antigravity', 'DevToolsActivePort'),
      ],
      exeCandidates: [
        customPaths.antigravity,
        path.join(local, 'Programs', 'antigravity', 'Antigravity.exe'),
        path.join(local, 'Programs', 'Antigravity', 'Antigravity.exe'),
        path.join(prog, 'Antigravity', 'Antigravity.exe'),
      ],
      msixAumid: '',
    },
    {
      id: 'cursor',
      name: 'Cursor',
      shortName: 'Cursor',
      defaultPort: 9225,
      supportsCdp: true,
      isWebView2: false,
      safeAutoRestart: false,
      procNames: ['Cursor.exe'],
      excludePathSubstr: '',
      portFiles: [path.join(roaming, 'Cursor', 'DevToolsActivePort')],
      exeCandidates: [customPaths.cursor, path.join(local, 'Programs', 'cursor', 'Cursor.exe')],
      msixAumid: '',
    },
    {
      id: 'windsurf',
      name: 'Windsurf',
      shortName: 'Windsurf',
      defaultPort: 9226,
      supportsCdp: true,
      isWebView2: false,
      safeAutoRestart: false,
      procNames: ['Windsurf.exe'],
      excludePathSubstr: '',
      portFiles: [path.join(roaming, 'Windsurf', 'DevToolsActivePort')],
      exeCandidates: [customPaths.windsurf, path.join(local, 'Programs', 'Windsurf', 'Windsurf.exe')],
      msixAumid: '',
    },
    {
      id: 'trae',
      name: 'Trae',
      shortName: 'Trae',
      defaultPort: 9227,
      supportsCdp: true,
      isWebView2: false,
      safeAutoRestart: false,
      procNames: ['Trae.exe'],
      excludePathSubstr: '',
      portFiles: [path.join(roaming, 'Trae', 'DevToolsActivePort')],
      exeCandidates: [customPaths.trae, path.join(local, 'Programs', 'Trae', 'Trae.exe')],
      msixAumid: '',
    },
    {
      id: 'vscode',
      name: 'VS Code',
      shortName: 'VSCode',
      defaultPort: 9228,
      supportsCdp: true,
      isWebView2: false,
      safeAutoRestart: false,
      procNames: ['Code.exe'],
      excludePathSubstr: '',
      portFiles: [path.join(roaming, 'Code', 'DevToolsActivePort')],
      exeCandidates: [
        customPaths.vscode,
        path.join(local, 'Programs', 'Microsoft VS Code', 'Code.exe'),
        path.join(prog, 'Microsoft VS Code', 'Code.exe'),
      ],
      msixAumid: '',
    },
    {
      id: 'terminal',
      name: 'Windows Terminal',
      shortName: 'Terminal',
      defaultPort: 0,
      supportsCdp: false,
      isWebView2: false,
      safeAutoRestart: false,
      procNames: ['WindowsTerminal.exe'],
      excludePathSubstr: '',
      portFiles: [],
      exeCandidates: [customPaths.terminal, path.join(winApps, 'wt.exe')],
      msixAumid: '',
    },
  ];
}

async function fetchJsonWithTimeout(url, timeoutMs = 420) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function sendCdpCommand(wsUrl, commands) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok, err = '') => {
      if (settled) return;
      settled = true;
      resolve({ ok, error: err });
    };
    const timer = setTimeout(() => done(false, 'timeout'), 3000);
    try {
      const ws = new WebSocket(wsUrl);
      let idSeq = 1;
      const pending = new Map();
      ws.addEventListener('open', async () => {
        try {
          for (const c of commands) {
            const id = idSeq++;
            const p = new Promise((r) => pending.set(id, r));
            ws.send(JSON.stringify({ id, method: c.method, params: c.params || {} }));
            await p;
          }
          clearTimeout(timer);
          ws.close();
          done(true);
        } catch (e) {
          clearTimeout(timer);
          try { ws.close(); } catch {}
          done(false, String(e));
        }
      });
      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.id && pending.has(msg.id)) {
            const fn = pending.get(msg.id);
            pending.delete(msg.id);
            fn(msg);
          }
        } catch {}
      });
      ws.addEventListener('error', () => {
        clearTimeout(timer);
        done(false, 'ws error');
      });
    } catch (e) {
      clearTimeout(timer);
      done(false, String(e));
    }
  });
}

function closeGuiAppGracefully(targetDef, liveWindows = []) {
  // Close only GUI windows matching this appId via taskkill without /F (sends WM_CLOSE cleanly)
  const matchedPids = new Set(liveWindows.filter((w) => w.appId === targetDef.id && w.pid).map((w) => w.pid));
  if (matchedPids.size > 0) {
    for (const pid of matchedPids) {
      try {
        execFileSync('taskkill.exe', ['/PID', String(pid)], { stdio: 'ignore', timeout: 1500, windowsHide: true });
      } catch {}
    }
    return true;
  }
  for (const img of targetDef.procNames || []) {
    if (targetDef.excludePathSubstr) continue; // Do not kill by image name if CLI shares name (e.g. claude.exe)
    try {
      execFileSync('taskkill.exe', ['/IM', img], { stdio: 'ignore', timeout: 1500, windowsHide: true });
    } catch {}
  }
  return false;
}

export class CdpInjector {
  constructor(wallpaperServer) {
    this.wallpaperServer = wallpaperServer;
  }

  async scanApps(customPaths = {}, liveWindows = []) {
    const defs = getAppDefinitions(customPaths);
    const ports = new Set([9222, 9223, 9224, 9225, 9226, 9227, 9228]);

    const states = defs.map((d) => {
      const exePath = d.exeCandidates.find((p) => fileOrAliasExists(p)) || '';
      const isMsix = Boolean(d.msixAumid && (!exePath || exePath.includes('WindowsApps')));
      let filePort = 0;
      for (const pf of d.portFiles) {
        if (pf && fs.existsSync(pf)) {
          try {
            const p = parseInt(fs.readFileSync(pf, 'utf8').split(/\r?\n/)[0].trim(), 10);
            if (p > 0 && p < 65536) {
              filePort = p;
              ports.add(p);
            }
          } catch {}
        }
      }
      const matchedWin = liveWindows.filter((w) => w.appId === d.id);
      return {
        ...d,
        installed: Boolean(exePath || d.msixAumid),
        installKind: isMsix ? 'msix' : exePath ? 'exe' : 'none',
        exePath,
        running: matchedWin.length > 0,
        windowCount: matchedWin.length,
        activeTitle: matchedWin[0]?.title || '',
        filePort,
        cdpReady: false,
        activePort: 0,
        pages: [],
      };
    });

    const portPages = new Map();
    await Promise.all(
      Array.from(ports).map(async (port) => {
        const list = await fetchJsonWithTimeout(`http://127.0.0.1:${port}/json/list`, 380);
        if (Array.isArray(list)) {
          const pages = list.filter(
            (t) =>
              t?.webSocketDebuggerUrl &&
              (t.type === 'page' || t.type === 'app' || t.type === 'webview') &&
              !String(t.url || '').startsWith('devtools://') &&
              !String(t.title || '').includes('MirageAI') &&
              !String(t.title || '').includes('AgentDock')
          );
          if (pages.length > 0) portPages.set(port, pages);
        }
      })
    );

    for (const app of states) {
      if (!app.supportsCdp) continue;
      const p = app.filePort && portPages.has(app.filePort) ? app.filePort : portPages.has(app.defaultPort) ? app.defaultPort : 0;
      if (p) {
        app.cdpReady = true;
        app.activePort = p;
        app.pages = portPages.get(p);
      }
    }

    return states.map((a) => ({
      id: a.id,
      name: a.name,
      shortName: a.shortName,
      installed: a.installed,
      installKind: a.installKind,
      running: a.running,
      windowCount: a.windowCount,
      activeTitle: a.activeTitle,
      supportsCdp: a.supportsCdp,
      safeAutoRestart: a.safeAutoRestart,
      cdpReady: a.cdpReady,
      defaultPort: a.defaultPort,
      activePort: a.activePort,
      pageCount: a.pages.length,
      pages: a.pages.map((p) => ({ id: p.id, title: p.title || p.url, wsUrl: p.webSocketDebuggerUrl })),
    }));
  }

  async launchApp(appId, customPaths = {}, withCdp = true, liveWindows = []) {
    const defs = getAppDefinitions(customPaths);
    const target = defs.find((d) => d.id === appId);
    if (!target) return { ok: false, message: `未知应用: ${appId}` };
    if (!target.supportsCdp) {
      return { ok: false, message: `${target.name} 不支持内部网页背景层` };
    }

    const port = target.defaultPort;
    const exePath = target.exeCandidates.find((p) => fileOrAliasExists(p));
    const runningWins = liveWindows.filter((w) => w.appId === appId);

    // If Claude or Codex is already open without CDP port, close GUI window cleanly so relaunch enables CDP port
    if (withCdp && runningWins.length > 0 && target.safeAutoRestart) {
      closeGuiAppGracefully(target, liveWindows);
      await new Promise((r) => setTimeout(r, 900));
    } else if (withCdp && runningWins.length > 0 && !target.safeAutoRestart) {
      // For active code editors (Antigravity / Cursor / VS Code), don't force-close unsaved code;
      // tell user clearly if single-instance lock keeps old non-CDP instance
    }

    const args = withCdp && port > 0 ? [`--remote-debugging-port=${port}`, '--remote-allow-origins=*'] : [];
    const childEnv = {
      ...process.env,
      ...(withCdp && port > 0
        ? { WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --remote-allow-origins=*` }
        : {}),
    };

    if (exePath) {
      try {
        const child = spawn(exePath, args, { detached: true, stdio: 'ignore', env: childEnv });
        child.unref();
        // Wait up to 3.2s for CDP port to come online
        for (let i = 0; i < 8; i++) {
          await new Promise((r) => setTimeout(r, 400));
          const list = await fetchJsonWithTimeout(`http://127.0.0.1:${port}/json/list`, 300);
          if (Array.isArray(list) && list.length > 0) {
            return { ok: true, cdpReady: true, message: `${target.name} 底层背景通道已连接` };
          }
        }
        if (runningWins.length > 0 && !target.safeAutoRestart) {
          return {
            ok: false,
            message: `请先手动关闭当前 ${target.name} 窗口，再点此处「启动接入」即可开启底层背景通道`,
          };
        }
        return { ok: true, message: `正在启动 ${target.name}...` };
      } catch (e) {
        return { ok: false, message: `启动失败: ${e.message}` };
      }
    }

    return { ok: false, message: `未找到 ${target.name} 可执行文件，请手动定位 .exe` };
  }

  /**
   * True 3-Tier Under-DOM Background Script:
   * - Tier 0: Wallpaper sits strictly at the bottom (#mirageai-wp-host, z-index: 0), low-saturation & subtle opacity (5%..38%)
   * - Tier 1: Only outer layout wrappers become transparent
   * - Tier 2: ALL text, code blocks, chat composer inputs, popups, and menus stay 95%+ solid & razor-sharp!
   * - Zero glowing borders, zero burst animations, zero film over text!
   */
  buildScript(theme, settings, mediaInfo) {
    const rawStrength = Number(settings?.bgStrengthPct ?? settings?.veilPct ?? 15);
    const wpOpacity = Math.max(0.04, Math.min(0.4, rawStrength / 100));
    const wpBlur = Math.max(0, Math.min(20, Number(settings?.wallpaperBlur ?? 2)));

    const payload = JSON.stringify({
      wpUrl: mediaInfo?.url || '',
      wpKind: mediaInfo?.kind || 'none',
      fallbackTone: theme?.canvasBg || '',
      wpOpacity,
      wpBlur,
    });

    return `(function(){
      const c=${payload};
      const hasWp=Boolean(c.wpUrl && c.wpKind!=='none');

      // Detect whether the host AI app itself is currently in Dark or Light mode so text contrast stays 100%!
      const bodyBg=getComputedStyle(document.body).backgroundColor||'';
      const bodyFg=getComputedStyle(document.body).color||'';
      const rgbMatch=bodyFg.match(/\\d+/g);
      const fgLuma=rgbMatch?(0.299*Number(rgbMatch[0])+0.587*Number(rgbMatch[1])+0.114*Number(rgbMatch[2])):220;
      const isDarkApp=document.documentElement.classList.contains('dark') || document.body.classList.contains('vs-dark') || fgLuma>140;

      const basePaper = isDarkApp ? '#161615' : '#F7F5F0';
      const solidCard = isDarkApp ? 'rgba(28, 28, 26, 0.95)' : 'rgba(255, 255, 255, 0.95)';
      const sidebarTint = isDarkApp ? 'rgba(22, 22, 20, 0.80)' : 'rgba(242, 239, 232, 0.82)';
      const hairline = isDarkApp ? 'rgba(255, 255, 255, 0.07)' : 'rgba(24, 24, 22, 0.08)';

      let s=document.getElementById('mirageai-cdp-style');
      if(!s){s=document.createElement('style');s.id='mirageai-cdp-style';document.head.appendChild(s);}

      s.textContent=\`
        /* Tier 0: True bottom background layer — strictly behind all DOM content */
        html, body {
          background-color: \${basePaper} !important;
        }
        #mirageai-wp-host {
          position: fixed !important;
          inset: 0 !important;
          z-index: 0 !important;
          pointer-events: none !important;
          overflow: hidden !important;
          background: \${basePaper} !important;
        }
        #mirageai-wp-media {
          width: 100% !important;
          height: 100% !important;
          object-fit: cover !important;
          opacity: \${c.wpOpacity} !important;
          filter: \${c.wpBlur > 0 ? \`blur(\${c.wpBlur}px) saturate(0.92)\` : 'saturate(0.92)'} !important;
          transform: \${c.wpBlur > 0 ? 'scale(1.03)' : 'none'} !important;
        }

        /* Tier 1: Lift real UI above Tier 0 and make ONLY outer empty shells transparent */
        body > *:not(#mirageai-wp-host) {
          position: relative;
          z-index: 1;
        }
        #root, #__next, #app, main,
        .bg-bg-100, .bg-bg-000, .bg-token-main-surface-primary,
        .monaco-workbench, .monaco-workbench .part.editor > .content,
        .monaco-editor, .monaco-editor-background, .monaco-editor .margin {
          background-color: transparent !important;
        }

        /* Calm subtle sidebar tint */
        aside, nav, .bg-bg-200, .bg-token-sidebar-surface-primary,
        .monaco-workbench .part.sidebar, .monaco-workbench .part.auxiliarybar, .monaco-workbench .part.panel {
          background-color: \${sidebarTint} !important;
        }

        /* Tier 2: 100% Protected Solid Surfaces — Code blocks, Inputs, Menus & Popups stay razor-sharp! */
        pre, pre > div, .cm-editor, .shiki, .hljs, [class*="code-block"],
        fieldset, form:has(textarea), [role="dialog"], [role="menu"], [role="listbox"],
        .monaco-menu, .suggest-widget, .monaco-hover, .quick-input-widget {
          background-color: \${solidCard} !important;
          border-color: \${hairline} !important;
        }
      \`;

      let h=document.getElementById('mirageai-wp-host');
      if(!hasWp){
        if(h) h.remove();
      } else {
        if(!h){
          h=document.createElement('div');
          h.id='mirageai-wp-host';
          document.body.prepend(h);
        }
        if(h.getAttribute('data-url')!==c.wpUrl){
          h.setAttribute('data-url',c.wpUrl);
          h.replaceChildren();
          const m=document.createElement(c.wpKind==='video'?'video':'img');
          m.id='mirageai-wp-media';
          m.src=c.wpUrl;
          if(c.wpKind==='video'){
            m.autoplay=true; m.loop=true; m.muted=true; m.playsInline=true;
            m.play().catch(()=>{});
            if(!window.__mirageVisBound){
              window.__mirageVisBound=true;
              document.addEventListener('visibilitychange',()=>{
                const v=document.getElementById('mirageai-wp-media');
                if(v && v.tagName==='VIDEO'){ document.hidden ? v.pause() : v.play().catch(()=>{}); }
              });
            }
          }
          h.appendChild(m);
        }
      }
      return {ok:true, isDarkApp};
    })();`;
  }

  async injectAll(theme, settings, targetAppId = 'all', liveWindows = []) {
    await this.wallpaperServer.start();
    this.wallpaperServer.setActiveFile(theme?.filePath || '');
    const media = this.wallpaperServer.getActiveMediaInfo();
    const expr = this.buildScript(theme, settings, media);
    const apps = await this.scanApps(settings.customPaths || {}, liveWindows);
    let count = 0;
    for (const app of apps) {
      if (targetAppId !== 'all' && app.id !== targetAppId) continue;
      if (!app.cdpReady) continue;
      for (const p of app.pages) {
        const res = await sendCdpCommand(p.wsUrl, [
          { method: 'Page.enable' },
          { method: 'Runtime.enable' },
          { method: 'Page.addScriptToEvaluateOnNewDocument', params: { source: expr } },
          { method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } },
        ]);
        if (res.ok) count++;
      }
    }
    return {
      ok: count > 0,
      count,
      message: count > 0 ? `已更新 ${count} 个窗口的底层背景` : '请先点击下方应用的「连接背景」开启底层通道',
    };
  }

  async revertAll(customPaths = {}) {
    const apps = await this.scanApps(customPaths, []);
    const revExpr = `(function(){const s=document.getElementById('mirageai-cdp-style');if(s)s.remove();const w=document.getElementById('mirageai-wp-host');if(w)w.remove();return true;})();`;
    let count = 0;
    for (const app of apps) {
      if (!app.cdpReady) continue;
      for (const p of app.pages) {
        const res = await sendCdpCommand(p.wsUrl, [
          { method: 'Runtime.enable' },
          { method: 'Runtime.evaluate', params: { expression: revExpr, returnByValue: true } },
        ]);
        if (res.ok) count++;
      }
    }
    return { ok: true, count };
  }
}
