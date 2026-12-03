import React, { useEffect, useRef, useState } from 'react';
import StageBackdrop from './components/StageBackdrop.jsx';
import {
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
  RefreshCw,
  Ban,
} from 'lucide-react';

const SHORT_NAMES = {
  claude: 'Claude',
  codex: 'OpenAI Codex',
  antigravity: 'Antigravity',
  cursor: 'Cursor',
  windsurf: 'Windsurf',
  trae: 'Trae',
  vscode: 'VS Code',
};

export default function App() {
  const [themes, setThemes] = useState([]);
  const [apps, setApps] = useState([]);
  const [connectingId, setConnectingId] = useState('');
  const [settings, setSettings] = useState({
    theme: 'frosted',
    previewAppDark: true,
    overlayEnabled: true,
    bossKeyHidden: false,
    activeThemeId: '',
    bgStrengthPct: 15,
    wallpaperBlur: 2,
    enabledAppIds: {},
  });
  const [toast, setToast] = useState('');
  const [draggingMedia, setDraggingMedia] = useState(false);
  const [showUninstalled, setShowUninstalled] = useState(false);
  const ipcTimerRef = useRef(null);
  const pendingPatchRef = useRef({});

  const showToast = (msg) => {
    if (!msg) return;
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? '' : c)), 2600);
  };

  const refreshState = async (force = false) => {
    const res = await window.mirage?.getState?.(force);
    if (!res) return;
    if (res.settings) setSettings((prev) => ({ ...prev, ...res.settings }));
    if (Array.isArray(res.themes)) setThemes(res.themes);
    if (Array.isArray(res.apps)) setApps((res.apps || []).filter((a) => a.supportsCdp !== false));
  };

  useEffect(() => {
    refreshState(false);
    const onFocus = () => refreshState(false);
    window.addEventListener('focus', onFocus);

    const off = window.mirage?.onState?.((payload) => {
      if (payload.settings) setSettings((prev) => ({ ...prev, ...payload.settings }));
      if (Array.isArray(payload.themes)) setThemes(payload.themes);
      if (payload.bossToast) showToast(payload.bossToast);
    });

    return () => {
      window.removeEventListener('focus', onFocus);
      if (off) off();
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'frosted');
  }, [settings.theme]);

  const activeTheme =
    themes.find((t) => t.id === settings.activeThemeId) ||
    themes[1] ||
    themes[0] || {
      id: 'preset:clean-paper',
      title: '无背景图',
      kind: 'none',
    };

  const updateSettings = (patch, immediate = false) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    pendingPatchRef.current = { ...pendingPatchRef.current, ...patch };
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
      }, 50);
    }
  };

  const handleSelectTheme = (t) => {
    updateSettings({ activeThemeId: t.id, overlayEnabled: true, bossKeyHidden: false }, true);
  };

  const handleConnectApp = async (app) => {
    setConnectingId(app.id);
    try {
      const res = await window.mirage?.launchApp?.(app.id, true);
      if (res?.message) showToast(res.message);
      await refreshState(true);
    } finally {
      setConnectingId('');
    }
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
      showToast(`已切换背景: ${file.name}`);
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
  const connectedCount = installedApps.filter((a) => a.cdpReady).length;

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
      {/* Ultra-Clean Top Bar */}
      <header
        style={{ borderColor: 'var(--border-subtle)' }}
        className="drag-region h-12 px-6 border-b flex items-center justify-between shrink-0"
      >
        <div className="flex items-center gap-2.5">
          <img src="./icon.png" alt="MirageAI" className="w-5 h-5 rounded-md shrink-0" />
          <span className="text-[13px] font-semibold tracking-tight">MirageAI</span>
        </div>

        <div className="no-drag flex items-center gap-2">
          <button
            onClick={handleRevertAll}
            style={{ color: 'var(--fg-secondary)' }}
            className="px-2.5 py-1 rounded-md text-xs hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1 transition cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            还原原版
          </button>

          <button
            onClick={() => updateSettings({ bossKeyHidden: !settings.bossKeyHidden }, true)}
            style={{
              background: settings.bossKeyHidden ? 'var(--btn-ink-bg)' : 'var(--bg-pill)',
              color: settings.bossKeyHidden ? 'var(--btn-ink-fg)' : 'var(--fg-primary)',
            }}
            className="px-3 py-1 rounded-md text-xs font-medium transition cursor-pointer"
            title="快捷键 Alt + Q"
          >
            {settings.bossKeyHidden ? '已暂停 · Alt+Q 恢复' : '暂停 Alt+Q'}
          </button>

          <button
            onClick={() => updateSettings({ theme: isFrosted ? 'dark' : 'frosted' }, true)}
            style={{ color: 'var(--fg-secondary)' }}
            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
            title={isFrosted ? '切换面板为哑光墨黑' : '切换面板为暖白纸感'}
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

      {/* Calm, Restrained Body */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-8 py-7 flex flex-col gap-8">
          {/* Section 1: Real Under-DOM Code/Text Contrast Preview + Only 2 Sliders */}
          <section className="grid grid-cols-1 md:grid-cols-[1.3fr_1fr] gap-8 items-center">
            <div className="relative h-52">
              <StageBackdrop theme={activeTheme} settings={settings} />
              <button
                onClick={() => updateSettings({ previewAppDark: !settings.previewAppDark }, true)}
                style={{ background: 'rgba(24,24,22,0.65)' }}
                className="absolute top-3 right-3 z-20 px-2 py-0.5 rounded text-[10px] text-white/85 hover:text-white cursor-pointer"
              >
                {settings.previewAppDark !== false ? '深色宿主预览' : '浅色宿主预览'}
              </button>
            </div>

            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold">底层背景克制调节</span>
                <span style={{ color: 'var(--fg-muted)' }} className="text-xs">
                  文字与代码块保持实底
                </span>
              </div>

              <div className="flex flex-col gap-5 text-xs">
                <label className="flex flex-col gap-2.5">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--fg-secondary)' }}>底层背景显影度</span>
                    <span className="font-mono tabular-nums">{settings.bgStrengthPct ?? 15}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="38"
                    value={settings.bgStrengthPct ?? 15}
                    onChange={(e) => updateSettings({ bgStrengthPct: Number(e.target.value) })}
                    className="braun-slider"
                  />
                </label>

                <label className="flex flex-col gap-2.5">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--fg-secondary)' }}>背景轻微柔焦</span>
                    <span className="font-mono tabular-nums">{settings.wallpaperBlur ?? 2}px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="16"
                    value={settings.wallpaperBlur ?? 2}
                    onChange={(e) => updateSettings({ wallpaperBlur: Number(e.target.value) })}
                    className="braun-slider"
                  />
                </label>
              </div>
            </div>
          </section>

          <hr style={{ borderColor: 'var(--border-subtle)' }} className="border-0 border-t" />

          {/* Section 2: Target AI Apps — 1-Click Connect Under-DOM Channel */}
          <section className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="text-[13px] font-semibold">应用连接</span>
                <span style={{ color: 'var(--fg-muted)' }} className="text-xs">
                  {connectedCount > 0 ? `${connectedCount} 款已实时连入底层背景` : '点击「连接背景」自动开启底层背景层'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => refreshState(true)}
                  style={{ color: 'var(--fg-muted)' }}
                  className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  title="刷新连接状态"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                {uninstalledApps.length > 0 && (
                  <button
                    onClick={() => setShowUninstalled((v) => !v)}
                    style={{ color: 'var(--fg-muted)' }}
                    className="text-xs hover:underline cursor-pointer"
                  >
                    {showUninstalled ? '收起未安装' : `展开未安装 (${uninstalledApps.length})`}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleApps.map((app) => {
                const displayName = SHORT_NAMES[app.id] || app.name;
                const isConnecting = connectingId === app.id;
                return (
                  <div
                    key={app.id}
                    style={{
                      background: app.installed ? 'var(--bg-surface)' : 'transparent',
                      borderColor: 'var(--border-subtle)',
                      opacity: app.installed ? 1 : 0.6,
                    }}
                    className="h-12 px-3.5 rounded-lg border flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={{
                          background: app.cdpReady ? '#2e7d5b' : app.installed ? 'var(--fg-muted)' : 'var(--border-strong)',
                        }}
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                      />
                      <span className="text-xs font-medium truncate">{displayName}</span>
                      {app.cdpReady && (
                        <span style={{ color: '#2e7d5b' }} className="text-[11px] shrink-0">
                          已连接
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {app.cdpReady ? (
                        <button
                          onClick={() => window.mirage?.injectCdp?.(app.id).then((r) => r?.message && showToast(r.message))}
                          style={{ background: 'var(--bg-pill)', color: 'var(--fg-secondary)' }}
                          className="px-2.5 py-1 rounded text-[11px] font-medium hover:opacity-80 cursor-pointer"
                        >
                          同步
                        </button>
                      ) : app.installed ? (
                        <button
                          onClick={() => handleConnectApp(app)}
                          disabled={isConnecting}
                          style={{ background: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
                          className="px-2.5 py-1 rounded text-[11px] font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                          title={app.safeAutoRestart ? '自动重启客户端以挂载底层背景通道' : '启动客户端底层背景通道'}
                        >
                          {isConnecting ? '连接中...' : '连接背景'}
                        </button>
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

          {/* Section 3: Clean Wallpaper Gallery */}
          <section className="flex flex-col gap-4 pb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold">背景图库</span>
                <span style={{ color: 'var(--fg-muted)' }} className="text-xs">
                  {Math.max(0, themes.length - 1)}
                </span>
              </div>
              <button
                onClick={handlePickMedia}
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                className="px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 hover:opacity-80 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                导入图片或视频
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {themes.slice(0, 24).map((t) => {
                const sel = t.id === activeTheme.id;
                const isNone = t.kind === 'none';
                return (
                  <button
                    key={t.id}
                    onClick={() => handleSelectTheme(t)}
                    style={{
                      borderColor: sel ? 'var(--btn-ink-bg)' : 'var(--border-subtle)',
                      background: isNone ? 'var(--bg-surface)' : t.canvasBg || '#181816',
                    }}
                    className={`group relative aspect-[16/10] rounded-lg border-2 overflow-hidden text-left cursor-pointer transition ${
                      sel ? 'shadow-sm' : 'opacity-92 hover:opacity-100'
                    }`}
                  >
                    {isNone ? (
                      <div style={{ color: 'var(--fg-muted)' }} className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-xs">
                        <Ban className="w-4 h-4 opacity-60" />
                        <span>纯净无背景</span>
                      </div>
                    ) : t.thumbUrl ? (
                      <img
                        src={t.thumbUrl}
                        alt={t.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#1C1B19]">
                        <Film className="w-4 h-4 text-white/60" />
                      </div>
                    )}
                    {!isNone && (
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
                    )}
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
          <div className="text-sm font-semibold">松开即可设为底层背景</div>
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
