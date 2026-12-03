import React, { useEffect, useRef } from 'react';

/**
 * Renders the exact same 3-Tier Under-DOM architecture used inside Claude / Codex / Antigravity:
 * - Tier 0: Matte paper/charcoal base + subtle low-opacity wallpaper underneath
 * - Tier 1: Transparent outer chat/editor shell
 * - Tier 2: 95% solid, razor-sharp code block & input composer (zero smearing over text!)
 */
export default function StageBackdrop({ theme, settings }) {
  const videoRef = useRef(null);
  const isDarkApp = settings?.previewAppDark !== false;
  const isMedia = Boolean(theme?.mediaUrl && (theme?.kind === 'video' || theme?.kind === 'image'));

  const strength = Math.max(5, Math.min(38, Number(settings?.bgStrengthPct ?? 15))) / 100;
  const blurPx = Math.max(0, Math.min(16, Number(settings?.wallpaperBlur ?? 2)));
  const basePaper = isDarkApp ? '#161615' : '#F7F5F0';
  const solidSurface = isDarkApp ? 'rgba(28, 28, 26, 0.95)' : 'rgba(255, 255, 255, 0.95)';
  const fgPrimary = isDarkApp ? '#F2EFE9' : '#181816';
  const fgMuted = isDarkApp ? '#9C988F' : '#6E6B64';
  const hairline = isDarkApp ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 24, 22, 0.09)';

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.play().catch(() => {});
    const onVis = () => {
      if (document.hidden) vid.pause();
      else vid.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [theme?.mediaUrl]);

  const filterStr = blurPx > 0 ? `blur(${blurPx}px) saturate(0.92)` : 'saturate(0.92)';

  return (
    <div
      style={{ background: basePaper, borderColor: hairline }}
      className="relative w-full h-full overflow-hidden rounded-xl border select-none"
    >
      {/* Tier 0: Strictly Bottom Wallpaper Layer */}
      {isMedia && !settings?.bossKeyHidden && (
        <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
          {theme.kind === 'video' ? (
            <video
              ref={videoRef}
              key={theme.mediaUrl}
              src={theme.mediaUrl}
              autoPlay
              loop
              muted
              playsInline
              style={{
                opacity: strength,
                filter: filterStr,
                transform: blurPx > 0 ? 'scale(1.03)' : 'none',
              }}
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              src={theme.mediaUrl || theme.thumbUrl}
              alt={theme.title}
              style={{
                opacity: strength,
                filter: filterStr,
                transform: blurPx > 0 ? 'scale(1.03)' : 'none',
              }}
              className="w-full h-full object-cover"
            />
          )}
        </div>
      )}

      {/* Tier 1 & Tier 2: Crisp Foreground Text + 95% Solid Code Block & Input Bar */}
      <div
        style={{ color: fgPrimary }}
        className="relative z-10 w-full h-full px-5 py-4 flex flex-col justify-between pointer-events-none"
      >
        <div className="flex flex-col gap-2.5">
          <div className="text-xs leading-relaxed">
            背景仅在底层空白区透出，正文与代码始终保持锐利对比：
          </div>

          {/* 95% Solid Protected Code Block */}
          <div
            style={{ background: solidSurface, borderColor: hairline }}
            className="rounded-lg border px-3.5 py-2.5 font-mono text-[11px] leading-relaxed"
          >
            <div>
              <span style={{ color: '#D97757' }}>export function</span> applyBackground() {'{'}
            </div>
            <div style={{ color: fgMuted }} className="pl-3">
              return {'{'} layer: <span style={{ color: fgPrimary }}>&apos;under-dom&apos;</span>, textContrast:{' '}
              <span style={{ color: '#2E7D5B' }}>&apos;100%&apos;</span> {'}'};
            </div>
            <div>{'}'}</div>
          </div>
        </div>

        {/* 95% Solid Protected Chat Input Bar */}
        <div
          style={{ background: solidSurface, borderColor: hairline, color: fgMuted }}
          className="h-8 px-3 rounded-lg border flex items-center justify-between text-[11px]"
        >
          <span>输入消息或指令（输入框实底保护）...</span>
          <span className="font-mono text-[10px]">{theme?.title || '无背景'}</span>
        </div>
      </div>
    </div>
  );
}
