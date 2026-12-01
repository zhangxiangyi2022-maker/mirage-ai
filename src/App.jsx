import React, { useEffect, useState } from 'react';
import StageBackdrop from './components/StageBackdrop.jsx';
import {
  Sparkles,
  Eye,
  EyeOff,
  Flame,
  Film,
  Image as ImageIcon,
  FolderOpen,
  Rocket,
  Wand2,
  RotateCcw,
  Sun,
  Moon,
  Minus,
  Square,
  X,
  Sliders,
  ShieldAlert,
} from 'lucide-react';

export default function App() {
  const isStage = new URLSearchParams(window.location.search).get('window') === 'stage';

  const [state, setState] = useState({ settings: { theme: 'dark', enabledAppIds: {} }, themes: [], apps: [], liveWindows: [], stagePoolSize: 3 });
  const [burstSeq, setBurstSeq] = useState(0);
  const [toast, setToast] = useState('');
  const [draggingMedia, setDraggingMedia] = useState(false);

  const showToast = (msg) => {
    if (!msg) return;
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? '' : c)), 2800);
  };

  const refreshState = async () => {
    const res = await window.mirage?.getState?.();
    if (res) setState(res);
  };

  useEffect(() => {
    refreshState();
    const timer = isStage ? null : setInterval(refreshState, 3500);
    const off = window.mirage?.onState?.((payload) => {
      setState((prev) => ({
        ...prev,
        ...(payload.settings ? { settings: payload.settings } : {}),
        ...(Array.isArray(payload.themes) ? { themes: payload.themes } : {}),
      }));
      if (payload.triggerBurst) setBurstSeq((s) => s + 1);
      if (payload.bossToast) showToast(payload.bossToast);
    });
    return () => {
      if (timer) clearInterval(timer);
      if (off) off();
    };
  }, []);

  const settings = state.settings || {};
  const themes = state.themes || [];
  const apps = state.apps || [];
  const activeTheme = themes.find((t) => t.id === settings.activeThemeId) || themes[0] || {
    id: 'preset:void-cosmos',
    title: '领域·苍蓝星渊',
    accentHex: '#38BDF8',
    secondaryHex: '#818CF8',
    canvasBg: '#090E1A',
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'dark');
    if (isStage) {
      document.title = 'MirageAI Stage Backdrop';
    }
  }, [settings.theme, isStage]);

  if (isStage) {
    return <StageBackdrop theme={activeTheme} settings={settings} burstSeq={burstSeq} />;
  }

  const updateSettings = async (patch) => {
    const next = await window.mirage?.updateSettings?.(patch);
    if (next) setState((prev) => ({ ...prev, settings: next }));
  };

  const handleSelectTheme = async (t) => {
    await updateSettings({ activeThemeId: t.id, overlayEnabled: true, bossKeyHidden: false });
    setBurstSeq((s) => s + 1);
  };

  const handleToggleApp = async (appId) => {
    const cur = settings.enabledAppIds?.[appId] !== false;
    await updateSettings({ enabledAppIds: { [appId]: !cur } });
  };

  const handleInjectAllCdp = async () => {
    const res = await window.mirage?.injectCdp?.('all');
    if (res?.message) showToast(res.message);
    refreshState();
  };

  const handleRevertAll = async () => {
    const res = await window.mirage?.revertAll?.();
    if (res?.message) showToast(res.message);
    refreshState();
  };

  const handlePickMedia = async () => {
    const picked = await window.mirage?.pickMedia?.();
    if (picked) {
      showToast(`已导入本地动态壁纸: ${picked.split(/[\\/]/).pop()}`);
      setBurstSeq((s) => s + 1);
      refreshState();
    }
  };

  const handleDropMedia = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingMedia(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (!/\.(mp4|webm|mov|m4v|png|jpg|jpeg|webp|gif)$/i.test(file.name || '')) {
      showToast('请拖入 MP4 / WebM / GIF / PNG / JPG 壁纸文件');
      return;
    }
    let saved = '';
    const nativePath = window.mirage?.getDroppedFilePath?.(file) || '';
    if (nativePath && window.mirage?.importMediaPath) {
      saved = await window.mirage.importMediaPath(nativePath);
    } else if (window.mirage?.importDroppedFile) {
      saved = await window.mirage.importDroppedFile(file);
    }
    if (saved) {
      showToast(`已拖入并切换动态皮肤: ${file.name}`);
      setBurstSeq((s) => s + 1);
      refreshState();
    }
  };

  const handlePickAppExe = async (appId, name) => {
    const p = await window.mirage?.pickAppExe?.(appId);
    if (p) {
      showToast(`已绑定 ${name}: ${p.split(/[\\/]/).pop()}`);
      refreshState();
    }
  };

  const isFrosted = settings.theme === 'frosted';

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!draggingMedia) setDraggingMedia(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingMedia(false);
      }}
      onDrop={handleDropMedia}
      style={{ background: 'var(--bg-canvas)', color: 'var(--fg-primary)' }}
      className="relative w-full h-full flex flex-col overflow-hidden"
    >
      {/* Top Frameless Header */}
      <header
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
        className="drag-region h-13 px-4 border-b flex items-center justify-between gap-3 shrink-0"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="./icon.png" alt="MirageAI" className="w-6 h-6 rounded-lg shrink-0" />
          <span className="text-sm font-extrabold tracking-tight">MirageAI</span>
          <span
            style={{ background: 'var(--bg-pill)', color: 'var(--fg-secondary)' }}
            className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
          >
            v2.0 Electron · 零 PowerShell · {state.stagePoolSize || 3}窗并行舞台
          </span>
          <span
            style={{ background: `${activeTheme.accentHex}22`, color: activeTheme.accentHex }}
            className="px-2 py-0.5 rounded-full text-[10px] font-semibold truncate max-w-[180px]"
          >
            当前皮肤: {activeTheme.title}
          </span>
        </div>

        <div className="no-drag flex items-center gap-2">
          <button
            onClick={() => updateSettings({ bossKeyHidden: !settings.bossKeyHidden })}
            style={{
              background: settings.bossKeyHidden ? '#f59e0b' : 'var(--bg-pill)',
              borderColor: 'var(--border-subtle)',
              color: settings.bossKeyHidden ? '#111827' : 'var(--fg-primary)',
            }}
            className="px-3 py-1 rounded-full border text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            title="快捷键 Alt+Q：1ms 隐藏全部壁纸皮肤并还原官方客户端"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            {settings.bossKeyHidden ? '已伪装正经模式 (Alt+Q 恢复)' : '老板键 Alt+Q'}
          </button>

          <button
            onClick={() => updateSettings({ overlayEnabled: !settings.overlayEnabled, bossKeyHidden: false })}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
              settings.overlayEnabled ? 'bg-blue-600 text-white' : 'bg-slate-600 text-white'
            }`}
          >
            {settings.overlayEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {settings.overlayEnabled ? '桌面透视 · 开' : '桌面透视 · 关'}
          </button>

          <button
            onClick={() => {
              setBurstSeq((s) => s + 1);
              window.mirage?.triggerBurst?.();
            }}
            style={{ background: 'var(--bg-pill)', borderColor: 'var(--border-subtle)', color: activeTheme.accentHex }}
            className="px-2.5 py-1 rounded-full border text-xs font-semibold flex items-center gap-1 hover:opacity-80 cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5" />
            领域展开
          </button>

          <button
            onClick={() => updateSettings({ theme: isFrosted ? 'dark' : 'frosted' })}
            style={{ background: 'var(--bg-pill)', borderColor: 'var(--border-subtle)' }}
            className="p-1.5 rounded-full border hover:opacity-80 cursor-pointer"
            title="切换深色/浅色工作台"
          >
            {isFrosted ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-blue-400" />}
          </button>

          {navigator.userAgent.includes('Electron') && (
            <>
              <div style={{ background: 'var(--border-subtle)' }} className="w-px h-4 mx-0.5" />
              <button onClick={() => window.mirage?.windowControl?.('minimize')} className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer">
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => window.mirage?.windowControl?.('maximize')} className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer">
                <Square className="w-3 h-3" />
              </button>
              <button onClick={() => window.mirage?.windowControl?.('close')} className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-rose-500 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
        {/* Top Split: Live Stage Preview & Visual Controls */}
        <div className="grid grid-cols-[1.2fr_1fr] gap-4">
          {/* Live Embedded Stage Preview */}
          <div
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            className="rounded-2xl border p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Sparkles className="w-4 h-4" style={{ color: activeTheme.accentHex }} />
                实时动态壁纸舞台预览（与背面桌面贴膜层同步）
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleRevertAll}
                  style={{ background: 'var(--bg-pill)', borderColor: 'var(--border-subtle)' }}
                  className="px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  一键还原
                </button>
                <button
                  onClick={handleInjectAllCdp}
                  className="px-3 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold flex items-center gap-1 hover:bg-blue-500 cursor-pointer"
                >
                  <Wand2 className="w-3 h-3" />
                  同步 CDP 内嵌注入
                </button>
              </div>
            </div>

            <div className="relative h-52 rounded-xl overflow-hidden">
              <StageBackdrop theme={activeTheme} settings={settings} burstSeq={burstSeq} />
              {/* Simulated Desktop AI Client Glass Card overlay */}
              <div
                style={{
                  opacity: Number(settings.clientOpacityPct ?? 86) / 100,
                  backdropFilter: `blur(${settings.glassBlur ?? 18}px)`,
                }}
                className="absolute inset-4 rounded-xl bg-zinc-950/75 border border-white/15 p-3.5 flex flex-col justify-between text-white pointer-events-none"
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-white/70">
                  <span>Claude Desktop / Codex / Antigravity 透视模拟层</span>
                  <span>不透明度 {settings.clientOpacityPct ?? 86}%</span>
                </div>
                <div className="text-xs leading-relaxed text-white/90">
                  正在以原生桌面端透视模式运行：底层硬件加速播放 <span style={{ color: activeTheme.accentHex }} className="font-bold">{activeTheme.title}</span>，随时按 <kbd className="px-1.5 py-0.5 rounded bg-white/15">Alt+Q</kbd> 一秒还原。
                </div>
              </div>
            </div>
          </div>

          {/* Sliders */}
          <div
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Sliders className="w-3.5 h-3.5 text-blue-500" />
              透明贴膜与护眼遮罩实时调节
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <label className="flex flex-col gap-1">
                <div className="flex justify-between">
                  <span style={{ color: 'var(--fg-secondary)' }}>AI 桌面端窗口不透明度</span>
                  <span className="font-mono font-bold">{settings.clientOpacityPct ?? 86}%</span>
                </div>
                <input
                  type="range" min="62" max="96"
                  value={settings.clientOpacityPct ?? 86}
                  onChange={(e) => updateSettings({ clientOpacityPct: Number(e.target.value) })}
                  className="accent-blue-500 cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex justify-between">
                  <span style={{ color: 'var(--fg-secondary)' }}>壁纸护眼暗雾遮罩浓度</span>
                  <span className="font-mono font-bold">{settings.stageDimPct ?? 32}%</span>
                </div>
                <input
                  type="range" min="0" max="82"
                  value={settings.stageDimPct ?? 32}
                  onChange={(e) => updateSettings({ stageDimPct: Number(e.target.value) })}
                  className="accent-blue-500 cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex justify-between">
                  <span style={{ color: 'var(--fg-secondary)' }}>壁纸背景景深模糊</span>
                  <span className="font-mono font-bold">{settings.wallpaperBlur ?? 3}px</span>
                </div>
                <input
                  type="range" min="0" max="24"
                  value={settings.wallpaperBlur ?? 3}
                  onChange={(e) => updateSettings({ wallpaperBlur: Number(e.target.value) })}
                  className="accent-blue-500 cursor-pointer"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span>领域展开切肤特效</span>
                  <input type="checkbox" checked={settings.domainBurstEnabled !== false} onChange={(e) => updateSettings({ domainBurstEnabled: e.target.checked })} className="accent-blue-500" />
                </label>
                <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span>壁纸主色流光边框</span>
                  <input type="checkbox" checked={settings.autoAccentBorder !== false} onChange={(e) => updateSettings({ autoAccentBorder: e.target.checked })} className="accent-blue-500" />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Multi-App Radar Grid (8 Apps incl. MSIX Store Apps) */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold">多程序桌面雷达（同时支持桌面透视贴膜 + CDP 内嵌换肤，含微软商店 MSIX）</h2>
            <span style={{ color: 'var(--fg-muted)' }} className="text-[11px] font-mono">
              已就绪: {apps.filter((a) => a.installed).length} / {apps.length} · 活动窗口: {apps.reduce((s, a) => s + (a.windowCount || 0), 0)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {apps.map((app) => {
              const enabled = settings.enabledAppIds?.[app.id] !== false;
              return (
                <div
                  key={app.id}
                  style={{ background: 'var(--bg-surface)', borderColor: enabled ? 'var(--border-strong)' : 'var(--border-subtle)' }}
                  className="rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold truncate">{app.name}</span>
                        {app.installKind === 'msix' && (
                          <span className="px-1.5 py-0.2 rounded bg-violet-500/15 text-violet-400 text-[9px] font-mono font-semibold shrink-0">
                            MSIX
                          </span>
                        )}
                      </div>
                      <div style={{ color: 'var(--fg-muted)' }} className="text-[10px] font-mono mt-0.5 truncate">
                        {app.running
                          ? `运行中 (${app.windowCount}窗) · ${app.cdpReady ? `CDP :${app.activePort}` : '桌面层贴膜就绪'}`
                          : app.installed
                            ? '已安装 · 待启动'
                            : '未检测到默认路径'}
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleApp(app.id)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer shrink-0 ${
                        enabled ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/15 text-slate-400'
                      }`}
                    >
                      {enabled ? '已启用' : '已暂停'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => window.mirage?.launchApp?.(app.id, true).then((r) => r?.message && showToast(r.message))}
                      disabled={!app.installed}
                      style={{ background: 'var(--bg-pill)', borderColor: 'var(--border-subtle)' }}
                      className="flex-1 py-1.5 px-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 hover:opacity-85 disabled:opacity-40 cursor-pointer"
                    >
                      <Rocket className="w-3 h-3 text-blue-500" />
                      {app.running ? '已运行' : '拉起并贴膜'}
                    </button>
                    <button
                      onClick={() => handlePickAppExe(app.id, app.name)}
                      style={{ background: 'var(--bg-pill)', borderColor: 'var(--border-subtle)' }}
                      className="p-1.5 rounded-xl border hover:opacity-80 cursor-pointer"
                      title={`手动定位 ${app.name} .exe`}
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. Theme & Wallpaper Engine Gallery */}
        <div
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          className="rounded-2xl border p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <span className="text-xs font-bold">主题工坊 & Steam Wallpaper Engine 创意工坊自动同步（共 {themes.length} 套）</span>
              <p style={{ color: 'var(--fg-muted)' }} className="text-[11px] mt-0.5">
                内置 4 套免版权流光星渊主题，自动扫描 Steam Wallpaper Engine (431960) 并提取主色调，也支持将任意视频/图片直接拖入窗口即刻换肤。
              </p>
            </div>
            <button
              onClick={handlePickMedia}
              style={{ background: 'var(--bg-pill)', borderColor: 'var(--border-strong)' }}
              className="px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 hover:opacity-85 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-blue-500" />
              导入或拖入 MP4 / WebM / GIF
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {themes.slice(0, 20).map((t) => {
              const sel = t.id === activeTheme.id;
              return (
                <button
                  key={t.id}
                  onClick={() => handleSelectTheme(t)}
                  style={{
                    borderColor: sel ? t.accentHex || '#38BDF8' : 'var(--border-subtle)',
                    background: t.canvasBg || '#0f172a',
                  }}
                  className={`group relative h-24 rounded-xl border-2 overflow-hidden text-left cursor-pointer ${
                    sel ? 'ring-2 ring-blue-500/35' : ''
                  }`}
                >
                  {t.thumbUrl ? (
                    <img src={t.thumbUrl} alt={t.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                  ) : (
                    <div
                      style={{
                        background: `radial-gradient(circle at 30% 30%, ${t.accentHex}55, ${t.canvasBg || '#090e1a'} 75%)`,
                      }}
                      className="w-full h-full flex items-center justify-center"
                    >
                      {t.kind === 'video' ? <Film className="w-5 h-5 text-cyan-400" /> : <Sparkles className="w-5 h-5" style={{ color: t.accentHex }} />}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white">
                    <div className="flex items-center gap-1 text-[10px] font-semibold truncate">
                      {t.kind === 'video' ? <Film className="w-3 h-3 text-cyan-400 shrink-0" /> : <ImageIcon className="w-3 h-3 shrink-0" />}
                      <span className="truncate">{t.title}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {draggingMedia && (
        <div
          onDragLeave={() => setDraggingMedia(false)}
          className="absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-cyan-400 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center gap-2 text-white pointer-events-none"
        >
          <Film className="w-9 h-9 text-cyan-400 animate-bounce" />
          <div className="text-sm font-extrabold">松开鼠标 · 一秒切换为全局 AI 动态壁纸皮肤</div>
          <div className="text-xs text-white/70">支持 .mp4 / .webm / .mov / .gif / .png / .jpg / .webp 并自动提取流光主色</div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-medium shadow-xl border border-white/15">
          {toast}
        </div>
      )}
    </div>
  );
}
