import React, { useEffect, useRef, useState } from 'react';
import StageBackdrop from './components/StageBackdrop.jsx';
import {
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  FolderOpen,
  RotateCcw,
  Sun,
  Moon,
  Minus,
  Square,
  X,
  Plus,
  Sparkles,
  RefreshCw,
} from 'lucide-react';

const SHORT_NAMES = {
  claude: 'Claude',
  codex: 'OpenAI Codex',
  antigravity: 'Antigravity',
  cursor: 'Cursor',
  windsurf: 'Windsurf',
  trae: 'Trae',
  vscode: 'VS Code',
  terminal: 'Windows Terminal',
};

export default function App() {
  const isStage = new URLSearchParams(window.location.search).get('window') === 'stage';

  const [themes, setThemes] = useState([]);
  const [apps, setApps] = useState([]);
  const [settings, setSettings] = useState({
    theme: 'frosted',
    overlayEnabled: true,
    bossKeyHidden: false,
    activeThemeId: 'preset:claude-amber',
    clientOpacityPct: 86,
    stageDimPct: 28,
    wallpaperBlur: 0,
    glassBlur: 16,
    domainBurstEnabled: true,
    autoAccentBorder: true,
    enabledAppIds: {},
  });
  const [burstSeq, setBurstSeq] = useState(0);
  const [toast, setToast] = useState('');
  const [draggingMedia, setDraggingMedia] = useState(false);
  const [showUninstalled, setShowUninstalled] = useState(false);
  const ipcTimerRef = useRef(null);
  const pendingPatchRef = useRef({});

  const showToast = (msg) => {
    if (!msg) return;
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? '' : c)), 2400);
  };

  const refreshState = async (force = false) => {
    const res = await window.mirage?.getState?.(force);
    if (!res) return;
    if (res.settings) setSettings((prev) => ({ ...prev, ...res.settings }));
    if (Array.isArray(res.themes)) setThemes(res.themes);
    if (Array.isArray(res.apps)) setApps(res.apps);
  };

  useEffect(() => {
    refreshState(false);
    const onFocus = () => {
      if (!isStage) refreshState(false);
    };
    window.addEventListener('focus', onFocus);

    const off = window.mirage?.onState?.((payload) => {
      if (payload.settings) {
        setSettings((prev) => ({ ...prev, ...payload.settings }));
      }
      if (Array.isArray(payload.themes)) {
        setThemes(payload.themes);
      }
      if (payload.triggerBurst) setBurstSeq((s) => s + 1);
      if (payload.bossToast) showToast(payload.bossToast);
    });

    return () => {
      window.removeEventListener('focus', onFocus);
      if (off) off();
    };
  }, [isStage]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'frosted');
    if (isStage) {
      document.title = 'MirageAI Stage Backdrop';
    }
  }, [settings.theme, isStage]);

  const activeTheme =
    themes.find((t) => t.id === settings.activeThemeId) ||
    themes[0] || {
      id: 'preset:claude-amber',
      title: '暖琥珀·晨光微尘',
      accentHex: '#D97757',
      secondaryHex: '#EAB308',
      canvasBg: '#191613',
    };

  if (isStage) {
    return <StageBackdrop isStage={true} theme={activeTheme} settings={settings} burstSeq={burstSeq} />;
  }

  // Zero-lag optimistic update + 45ms debounced IPC flush for silky 120fps slider dragging
  const updateSettings = (patch, immediate = false) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      enabledAppIds: patch.enabledAppIds ? { ...prev.enabledAppIds, ...patch.enabledAppIds } : prev.enabledAppIds,
    }));

    pendingPatchRef.current = {
      ...pendingPatchRef.current,
      ...patch,
      ...(patch.enabledAppIds
        ? { enabledAppIds: { ...(pendingPatchRef.current.enabledAppIds || {}), ...patch.enabledAppIds } }
        : {}),
    };

    if (ipcTimerRef.current) clearTimeout(ipcTimerRef.current);
    if (immediate) {
      const toSend = pendingPatchRef.current;
      pendingPatchRef.current = {};
      window.mirage?.updateSettings?.(toSend);
    } else {
      ipcTimerRef.current = setTimeout(() => {
        const toSend = pendingPatchRef.current;
        pendingPatchRef.current = {};
        window.mirage?.updateSettings?.(toSend);
      }, 45);
    }
  };

  const handleSelectTheme = (t) => {
    updateSettings({ activeThemeId: t.id, overlayEnabled: true, bossKeyHidden: false }, true);
    setBurstSeq((s) => s + 1);
  };

  const handleToggleApp = (appId) => {
    const cur = settings.enabledAppIds?.[appId] !== false;
    updateSettings({ enabledAppIds: { [appId]: !cur } }, true);
  };

  const handleInjectAllCdp = async () => {
    const res = await window.mirage?.injectCdp?.('all');
    if (res?.message) showToast(res.message);
  };

  const handleRevertAll = async () => {
    const res = await window.mirage?.revertAll?.();
    if (res?.message) showToast(res.message);
    refreshState(false);
  };

  const handlePickMedia = async () => {
    const picked = await window.mirage?.pickMedia?.();
    if (picked) {
      showToast(`已载入 ${picked.split(/[\\/]/).pop()}`);
      setBurstSeq((s) => s + 1);
      refreshState(true);
    }
  };

  const handleDropMedia = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingMedia(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (!/\.(mp4|webm|mov|m4v|png|jpg|jpeg|webp|gif)$/i.test(file.name || '')) {
      showToast('支持 MP4 / WebM / GIF / PNG / JPG');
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
      showToast(`已切换壁纸: ${file.name}`);
      setBurstSeq((s) => s + 1);
      refreshState(true);
    }
  };

  const handlePickAppExe = async (appId, name) => {
    const p = await window.mirage?.pickAppExe?.(appId);
    if (p) {
      showToast(`已关联 ${name}`);
      refreshState(true);
    }
  };

  const isFrosted = settings.theme !== 'dark';
  const installedApps = apps.filter((a) => a.installed);
  const uninstalledApps = apps.filter((a) => !a.installed);
  const visibleApps = showUninstalled ? apps : installedApps;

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
      {/* Minimalist Top Bar */}
      <header
        style={{ borderColor: 'var(--border-subtle)' }}
        className="drag-region h-12 px-6 border-b flex items-center justify-between shrink-0"
      >
        <div className="flex items-center gap-2.5">
          <img src="./icon.png" alt="MirageAI" className="w-5 h-5 rounded-md shrink-0" />
          <span className="text-[13px] font-semibold tracking-tight">MirageAI</span>
        </div>

        <div className="no-drag flex items-center gap-2">
          <div
            style={{ background: 'var(--bg-pill)' }}
            className="p-0.5 rounded-md flex items-center text-xs"
          >
            <button
              onClick={() => updateSettings({ scopeMode: 'ai', overlayEnabled: true, bossKeyHidden: false }, true)}
              style={{
                background: (settings.scopeMode || 'ai') === 'ai' ? 'var(--bg-surface)' : 'transparent',
                color: (settings.scopeMode || 'ai') === 'ai' ? 'var(--fg-primary)' : 'var(--fg-muted)',
              }}
              className="px-2.5 py-0.5 rounded font-medium transition cursor-pointer"
              title="自动贴合 Antigravity / Claude / Codex 等窗口"
            >
              贴合 AI 窗
            </button>
            <button
              onClick={() => updateSettings({ scopeMode: 'screen', overlayEnabled: true, bossKeyHidden: false }, true)}
              style={{
                background: settings.scopeMode === 'screen' ? 'var(--bg-surface)' : 'transparent',
                color: settings.scopeMode === 'screen' ? 'var(--fg-primary)' : 'var(--fg-muted)',
              }}
              className="px-2.5 py-0.5 rounded font-medium transition cursor-pointer"
              title="全屏覆盖鼠标穿透动态壁纸"
            >
              全屏透视
            </button>
          </div>

          <button
            onClick={() => updateSettings({ bossKeyHidden: !settings.bossKeyHidden }, true)}
            style={{
              background: settings.bossKeyHidden ? 'var(--accent-warm)' : 'transparent',
              color: settings.bossKeyHidden ? '#fff' : 'var(--fg-secondary)',
            }}
            className="px-2.5 py-1 rounded-md text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
            title="全局快捷键 Alt + Q"
          >
            {settings.bossKeyHidden ? '隐身中 · Alt+Q' : '隐身 Alt+Q'}
          </button>

          <button
            onClick={() => updateSettings({ overlayEnabled: !settings.overlayEnabled, bossKeyHidden: false }, true)}
            style={{
              background: settings.overlayEnabled ? 'var(--btn-ink-bg)' : 'var(--bg-pill)',
              color: settings.overlayEnabled ? 'var(--btn-ink-fg)' : 'var(--fg-secondary)',
            }}
            className="px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
          >
            {settings.overlayEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {settings.overlayEnabled ? '透视已开启' : '透视已暂停'}
          </button>

          <button
            onClick={() => updateSettings({ theme: isFrosted ? 'dark' : 'frosted' }, true)}
            style={{ color: 'var(--fg-secondary)' }}
            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
            title={isFrosted ? '切换为哑光墨黑' : '切换为暖白纸感'}
          >
            {isFrosted ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </button>

          {navigator.userAgent.includes('Electron') && (
            <>
              <div style={{ background: 'var(--border-subtle)' }} className="w-px h-3.5 mx-1" />
              <button
                onClick={() => window.mirage?.windowControl?.('minimize')}
                style={{ color: 'var(--fg-secondary)' }}
                className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => window.mirage?.windowControl?.('maximize')}
                style={{ color: 'var(--fg-secondary)' }}
                className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Square className="w-3 h-3" />
              </button>
              <button
                onClick={() => window.mirage?.windowControl?.('close')}
                style={{ color: 'var(--fg-secondary)' }}
                className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-stone-800 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Generous Whitespace Editorial Body — No Nested Card Boxes */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-8 py-7 flex flex-col gap-8">
          {/* Section 1: Stage Preview & Tactile Controls */}
          <section className="grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-8 items-center">
            <div className="relative h-52 rounded-xl overflow-hidden shadow-sm">
              <StageBackdrop isStage={false} theme={activeTheme} settings={settings} burstSeq={burstSeq} />
              <div className="absolute inset-x-0 bottom-0 px-4 py-2.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex items-center justify-between gap-3 text-white pointer-events-none">
                <span className="text-xs font-medium truncate">{activeTheme.title}</span>
                <span className="text-[11px] font-mono text-white/75 shrink-0 whitespace-nowrap">
                  显影 {settings.veilPct ?? (100 - (settings.clientOpacityPct ?? 72))}% · Alt+Q 隐身
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold">透视调节</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleRevertAll}
                    style={{ color: 'var(--fg-secondary)' }}
                    className="px-2.5 py-1 rounded-md text-xs hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    还原默认
                  </button>
                  <button
                    onClick={handleInjectAllCdp}
                    style={{ background: 'var(--bg-pill)', color: 'var(--fg-primary)' }}
                    className="px-2.5 py-1 rounded-md text-xs font-medium hover:opacity-80 transition cursor-pointer"
                  >
                    内嵌毛玻璃
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-4 text-xs">
                <label className="flex flex-col gap-2">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--fg-secondary)' }}>壁纸显影浓度</span>
                    <span className="font-mono tabular-nums">
                      {settings.veilPct ?? (100 - (settings.clientOpacityPct ?? 72))}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="8"
                    max="65"
                    value={settings.veilPct ?? (100 - (settings.clientOpacityPct ?? 72))}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      updateSettings({ veilPct: v, clientOpacityPct: 100 - v });
                    }}
                    className="braun-slider"
                  />
                </label>

                <label className="flex flex-col gap-2">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--fg-secondary)' }}>暗色柔化压暗</span>
                    <span className="font-mono tabular-nums">{settings.stageDimPct ?? 10}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="60"
                    value={settings.stageDimPct ?? 10}
                    onChange={(e) => updateSettings({ stageDimPct: Number(e.target.value) })}
                    className="braun-slider"
                  />
                </label>

                <label className="flex flex-col gap-2">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--fg-secondary)' }}>壁纸景深柔焦</span>
                    <span className="font-mono tabular-nums">{settings.wallpaperBlur ?? 0}px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="20"
                    value={settings.wallpaperBlur ?? 0}
                    onChange={(e) => updateSettings({ wallpaperBlur: Number(e.target.value) })}
                    className="braun-slider"
                  />
                </label>
              </div>

              <div className="flex items-center gap-6 pt-1 text-xs" style={{ color: 'var(--fg-secondary)' }}>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.domainBurstEnabled !== false}
                    onChange={(e) => updateSettings({ domainBurstEnabled: e.target.checked }, true)}
                    className="accent-stone-800 cursor-pointer"
                  />
                  <span>切肤过渡光效</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoAccentBorder !== false}
                    onChange={(e) => updateSettings({ autoAccentBorder: e.target.checked }, true)}
                    className="accent-stone-800 cursor-pointer"
                  />
                  <span>壁纸主色细边</span>
                </label>
              </div>
            </div>
          </section>

          <hr style={{ borderColor: 'var(--border-subtle)' }} className="border-0 border-t" />

          {/* Section 2: Installed Desktop Clients (Uninstalled Hidden by Default!) */}
          <section className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold">桌面应用</span>
                <span style={{ color: 'var(--fg-muted)' }} className="text-xs">
                  {installedApps.length} 款已就绪
                </span>
              </div>
              {uninstalledApps.length > 0 && (
                <button
                  onClick={() => setShowUninstalled((v) => !v)}
                  style={{ color: 'var(--fg-muted)' }}
                  className="text-xs hover:underline cursor-pointer"
                >
                  {showUninstalled ? '收起未安装应用' : `展开未安装 (${uninstalledApps.length})`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleApps.map((app) => {
                const enabled = settings.enabledAppIds?.[app.id] !== false;
                const displayName = SHORT_NAMES[app.id] || app.name;
                return (
                  <div
                    key={app.id}
                    style={{
                      background: app.installed ? 'var(--bg-surface)' : 'transparent',
                      borderColor: 'var(--border-subtle)',
                      opacity: app.installed ? 1 : 0.62,
                    }}
                    className="h-12 px-3.5 rounded-lg border flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        style={{
                          background: app.running ? '#2e7d5b' : app.installed ? 'var(--fg-muted)' : 'var(--border-strong)',
                        }}
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                      />
                      <span className="text-xs font-medium truncate">{displayName}</span>
                      {app.running && (
                        <span style={{ color: 'var(--fg-muted)' }} className="text-[11px] shrink-0">
                          运行中
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {app.installed ? (
                        <>
                          {!app.running && (
                            <button
                              onClick={() => window.mirage?.launchApp?.(app.id, true).then((r) => r?.message && showToast(r.message))}
                              style={{ color: 'var(--fg-secondary)' }}
                              className="px-2 py-1 rounded text-[11px] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              启动
                            </button>
                          )}
                          <button
                            onClick={() => handleToggleApp(app.id)}
                            style={{
                              background: enabled ? 'var(--btn-ink-bg)' : 'var(--bg-pill)',
                              color: enabled ? 'var(--btn-ink-fg)' : 'var(--fg-muted)',
                            }}
                            className="px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition"
                          >
                            {enabled ? '开启' : '暂停'}
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => handlePickAppExe(app.id, displayName)}
                          style={{ color: 'var(--fg-muted)' }}
                          className="px-2 py-1 rounded text-[11px] hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1 cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
                          定位
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <hr style={{ borderColor: 'var(--border-subtle)' }} className="border-0 border-t" />

          {/* Section 3: Clean Visual Wallpaper Gallery */}
          <section className="flex flex-col gap-4 pb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold">壁纸</span>
                <span style={{ color: 'var(--fg-muted)' }} className="text-xs">
                  {themes.length}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => refreshState(true)}
                  style={{ color: 'var(--fg-muted)' }}
                  className="p-1.5 rounded-md hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  title="重新扫描壁纸目录"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handlePickMedia}
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                  className="px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 hover:opacity-80 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  导入视频或图片
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {themes.slice(0, 24).map((t) => {
                const sel = t.id === activeTheme.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => handleSelectTheme(t)}
                    style={{
                      borderColor: sel ? 'var(--btn-ink-bg)' : 'transparent',
                      background: t.canvasBg || '#181816',
                    }}
                    className={`group relative aspect-[16/10] rounded-lg border-2 overflow-hidden text-left cursor-pointer transition ${
                      sel ? 'shadow-sm' : 'opacity-92 hover:opacity-100'
                    }`}
                  >
                    {t.thumbUrl ? (
                      <img
                        src={t.thumbUrl}
                        alt={t.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
                      />
                    ) : (
                      <div
                        style={{
                          background: `radial-gradient(circle at 32% 32%, ${t.accentHex}44, ${t.canvasBg || '#181816'} 78%)`,
                        }}
                        className="w-full h-full flex items-center justify-center"
                      >
                        {t.kind === 'video' ? (
                          <Film className="w-4 h-4 text-white/70" />
                        ) : (
                          <Sparkles className="w-4 h-4" style={{ color: t.accentHex }} />
                        )}
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 px-2.5 py-2 bg-gradient-to-t from-black/80 via-black/35 to-transparent text-white">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium truncate">
                        {t.kind === 'video' ? (
                          <Film className="w-3 h-3 text-white/75 shrink-0" />
                        ) : (
                          <ImageIcon className="w-3 h-3 text-white/75 shrink-0" />
                        )}
                        <span className="truncate">{t.title}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </main>

      {draggingMedia && (
        <div
          onDragLeave={() => setDraggingMedia(false)}
          style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          className="absolute inset-4 z-40 rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 pointer-events-none opacity-95"
        >
          <Film className="w-6 h-6" style={{ color: 'var(--accent-warm)' }} />
          <div className="text-sm font-semibold">松开即可设为当前壁纸</div>
          <div style={{ color: 'var(--fg-muted)' }} className="text-xs">
            支持 MP4 / WebM / GIF / PNG / JPG
          </div>
        </div>
      )}

      {toast && (
        <div
          style={{ background: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
          className="fixed bottom-5 right-6 z-50 px-3.5 py-2 rounded-lg text-xs font-medium shadow-md"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
