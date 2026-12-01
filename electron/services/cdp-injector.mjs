import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

function discoverMsixPackages(localAppData) {
  const pkgsDir = path.join(localAppData, 'Packages');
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
        };
      } else if ((ent.name.startsWith('OpenAI.Codex_') || ent.name.startsWith('OpenAI.ChatGPT')) && !map.codex) {
        map.codex = {
          family: ent.name,
          aumid: `${ent.name}!App`,
          roaming: path.join(pkgsDir, ent.name, 'LocalCache', 'Roaming', 'Codex'),
        };
      }
    }
  } catch {}
  return map;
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
      name: 'Claude Desktop',
      shortName: 'Claude',
      defaultPort: 9223,
      supportsCdp: true,
      keywords: ['claude'],
      portFiles: [
        path.join(roaming, 'Claude', 'DevToolsActivePort'),
        msix.claude ? path.join(msix.claude.roaming, 'DevToolsActivePort') : '',
      ],
      exeCandidates: [
        customPaths.claude,
        path.join(winApps, 'claude-desktop.exe'),
        path.join(local, 'AnthropicClaude', 'claude.exe'),
        path.join(local, 'Programs', 'Claude', 'Claude.exe'),
      ],
      msixAumid: msix.claude ? msix.claude.aumid : '',
    },
    {
      id: 'codex',
      name: 'OpenAI Codex / ChatGPT',
      shortName: 'Codex',
      defaultPort: 9224,
      supportsCdp: true,
      keywords: ['codex', 'chatgpt', 'openai'],
      portFiles: [
        msix.codex ? path.join(msix.codex.roaming, 'DevToolsActivePort') : '',
        path.join(roaming, 'Codex', 'DevToolsActivePort'),
        path.join(roaming, 'ChatGPT', 'DevToolsActivePort'),
      ],
      exeCandidates: [
        customPaths.codex,
        path.join(winApps, 'chatgpt-desktop.exe'),
        path.join(local, 'Programs', 'ChatGPT', 'ChatGPT.exe'),
      ],
      msixAumid: msix.codex ? msix.codex.aumid : '',
    },
    {
      id: 'antigravity',
      name: 'Antigravity IDE',
      shortName: 'AGY',
      defaultPort: 9222,
      supportsCdp: true,
      keywords: ['antigravity', 'agy'],
      portFiles: [
        path.join(roaming, 'Antigravity', 'DevToolsActivePort'),
        path.join(home, '.gemini', 'antigravity', 'DevToolsActivePort'),
      ],
      exeCandidates: [
        customPaths.antigravity,
        path.join(local, 'Programs', 'Antigravity', 'Antigravity.exe'),
        path.join(prog, 'Antigravity', 'Antigravity.exe'),
      ],
      msixAumid: '',
    },
    {
      id: 'cursor',
      name: 'Cursor IDE',
      shortName: 'Cursor',
      defaultPort: 9225,
      supportsCdp: true,
      keywords: ['cursor'],
      portFiles: [path.join(roaming, 'Cursor', 'DevToolsActivePort')],
      exeCandidates: [customPaths.cursor, path.join(local, 'Programs', 'cursor', 'Cursor.exe')],
      msixAumid: '',
    },
    {
      id: 'windsurf',
      name: 'Windsurf IDE',
      shortName: 'Windsurf',
      defaultPort: 9226,
      supportsCdp: true,
      keywords: ['windsurf'],
      portFiles: [path.join(roaming, 'Windsurf', 'DevToolsActivePort')],
      exeCandidates: [customPaths.windsurf, path.join(local, 'Programs', 'Windsurf', 'Windsurf.exe')],
      msixAumid: '',
    },
    {
      id: 'trae',
      name: 'Trae IDE',
      shortName: 'Trae',
      defaultPort: 9227,
      supportsCdp: true,
      keywords: ['trae'],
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
      keywords: ['visual studio code', 'vscode'],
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
      keywords: [],
      portFiles: [],
      exeCandidates: [customPaths.terminal, path.join(winApps, 'wt.exe')],
      msixAumid: '',
    },
  ];
}

async function fetchJsonWithTimeout(url, timeoutMs = 450) {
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

export class CdpInjector {
  constructor(wallpaperServer) {
    this.wallpaperServer = wallpaperServer;
  }

  async scanApps(customPaths = {}, liveWindows = []) {
    const defs = getAppDefinitions(customPaths);
    const ports = new Set([9222, 9223, 9224, 9225, 9226, 9227, 9228]);

    const states = defs.map((d) => {
      const exePath = d.exeCandidates.find((p) => p && fs.existsSync(p)) || '';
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
        const list = await fetchJsonWithTimeout(`http://127.0.0.1:${port}/json/list`, 420);
        if (Array.isArray(list)) {
          const pages = list.filter(
            (t) =>
              t?.webSocketDebuggerUrl &&
              (t.type === 'page' || t.type === 'app') &&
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
      cdpReady: a.cdpReady,
      defaultPort: a.defaultPort,
      activePort: a.activePort,
      pageCount: a.pages.length,
      pages: a.pages.map((p) => ({ id: p.id, title: p.title || p.url, wsUrl: p.webSocketDebuggerUrl })),
    }));
  }

  async launchApp(appId, customPaths = {}, withCdp = true) {
    const defs = getAppDefinitions(customPaths);
    const target = defs.find((d) => d.id === appId);
    if (!target) return { ok: false, message: `未知应用: ${appId}` };

    const exePath = target.exeCandidates.find((p) => p && fs.existsSync(p));
    const args = withCdp && target.supportsCdp && target.defaultPort > 0
      ? [`--remote-debugging-port=${target.defaultPort}`]
      : [];

    if (exePath) {
      try {
        const child = spawn(exePath, args, { detached: true, stdio: 'ignore' });
        child.unref();
        return { ok: true, message: `已拉起 ${target.name}${args.length ? ` (CDP :${target.defaultPort})` : ''}` };
      } catch (e) {
        if (!target.msixAumid) return { ok: false, message: `启动失败: ${e.message}` };
      }
    }
    if (target.msixAumid) {
      try {
        const child = spawn('explorer.exe', [`shell:AppsFolder\\${target.msixAumid}`], {
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
        return { ok: true, message: `已唤醒商店版 ${target.name}（自动启用桌面层透视皮肤）` };
      } catch (e) {
        return { ok: false, message: `启动失败: ${e.message}` };
      }
    }
    return { ok: false, message: `未检测到 ${target.name}，可点定位图标手动绑定 .exe` };
  }

  buildScript(theme, settings, mediaInfo) {
    const payload = JSON.stringify({
      accent: theme?.accentHex || '#38BDF8',
      canvas: theme?.canvasBg || '#0D1017',
      alpha: Math.max(0.45, Math.min(0.95, Number(settings.clientOpacityPct ?? 86) / 100)),
      glassBlur: Number(settings.glassBlur ?? 18),
      wpUrl: mediaInfo?.url || '',
      wpKind: mediaInfo?.kind || 'none',
      wpDim: Number(settings.stageDimPct ?? 32) / 100,
      wpBlur: Number(settings.wallpaperBlur ?? 3),
    });

    return `(function(){
      const c=${payload};
      let s=document.getElementById('mirageai-cdp-style');
      if(!s){s=document.createElement('style');s.id='mirageai-cdp-style';document.head.appendChild(s);}
      const hasWp=Boolean(c.wpUrl && c.wpKind!=='none');
      s.textContent=\`
        :root{--mirage-accent:\${c.accent}!important;}
        html,body,#root,#__next{background-color:\${hasWp?'transparent':c.canvas}!important;}
        .monaco-workbench,.monaco-workbench .part.editor,.monaco-workbench .part.sidebar{background-color:rgba(13,16,23,\${c.alpha})!important;}
        aside,nav,[role="dialog"],.part.sidebar{backdrop-filter:blur(\${c.glassBlur}px) saturate(160%)!important;-webkit-backdrop-filter:blur(\${c.glassBlur}px) saturate(160%)!important;}
        #mirageai-wp-host{position:fixed!important;inset:0!important;z-index:-1!important;pointer-events:none!important;overflow:hidden!important;background:\${c.canvas}!important;}
        #mirageai-wp-media{width:100%!important;height:100%!important;object-fit:cover!important;filter:blur(\${c.wpBlur}px)!important;transform:scale(1.03)!important;}
        #mirageai-wp-dim{position:absolute!important;inset:0!important;background:rgba(6,8,14,\${c.wpDim})!important;}
      \`;
      let h=document.getElementById('mirageai-wp-host');
      if(!hasWp){if(h)h.remove();}
      else{
        if(!h){h=document.createElement('div');h.id='mirageai-wp-host';document.documentElement.prepend(h);}
        if(h.getAttribute('data-url')!==c.wpUrl){
          h.setAttribute('data-url',c.wpUrl);h.replaceChildren();
          const m=document.createElement(c.wpKind==='video'?'video':'img');
          m.id='mirageai-wp-media';m.src=c.wpUrl;
          if(c.wpKind==='video'){m.autoplay=true;m.loop=true;m.muted=true;m.playsInline=true;m.play().catch(()=>{});}
          const d=document.createElement('div');d.id='mirageai-wp-dim';h.appendChild(m);h.appendChild(d);
        }
      }
      return {ok:true};
    })();`;
  }

  async injectAll(theme, settings, targetAppId = 'all') {
    await this.wallpaperServer.start();
    this.wallpaperServer.setActiveFile(theme?.filePath || '');
    const media = this.wallpaperServer.getActiveMediaInfo();
    const expr = this.buildScript(theme, settings, media);
    const apps = await this.scanApps(settings.customPaths || {}, []);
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
    return { ok: count > 0, count, message: count > 0 ? `已向 ${count} 个 CDP 窗口内嵌壁纸皮肤` : '未发现已开 CDP 端口的窗口（普通窗口已由桌面舞台层实时透视生效）' };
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
