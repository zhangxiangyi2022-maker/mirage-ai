import React, { useEffect, useRef } from 'react';

export default function StageBackdrop({ theme, settings, burstSeq, isStage = false }) {
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const accent = theme?.accentHex || '#D97757';
  const secondary = theme?.secondaryHex || '#E5A93B';
  const isMedia = Boolean(theme?.mediaUrl && (theme?.kind === 'video' || theme?.kind === 'image'));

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

  useEffect(() => {
    if (isMedia) return;
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    let raf = 0;
    let t = 0;
    let lastDraw = 0;

    const resize = () => {
      cvs.width = Math.max(320, Math.floor((cvs.clientWidth || window.innerWidth) * 0.75));
      cvs.height = Math.max(180, Math.floor((cvs.clientHeight || window.innerHeight) * 0.75));
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 37) % 100) / 100,
      r: 1.2 + (i % 3) * 0.7,
      vx: ((i % 7) - 3) * 0.00028,
      vy: -0.0004 - (i % 5) * 0.00016,
    }));

    const draw = (ts) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden || ts - lastDraw < 33) return;
      lastDraw = ts;
      t += 0.028;
      const w = cvs.width;
      const h = cvs.height;
      ctx.fillStyle = theme?.canvasBg || '#141413';
      ctx.fillRect(0, 0, w, h);

      const g1 = ctx.createRadialGradient(
        w * (0.5 + 0.16 * Math.sin(t * 0.5)),
        h * (0.45 + 0.14 * Math.cos(t * 0.4)),
        12,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72
      );
      g1.addColorStop(0, `${accent}55`);
      g1.addColorStop(0.55, `${secondary}2b`);
      g1.addColorStop(1, 'transparent');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = `${accent}cc`;
      for (const p of particles) {
        p.x = (p.x + p.vx + 1) % 1;
        p.y = (p.y + p.vy + 1) % 1;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [isMedia, accent, secondary, theme?.canvasBg]);

  // Convert legacy clientOpacityPct (e.g. 74 -> 26% veil) or explicit veilPct (10..68)
  const veilPct = Number(settings?.veilPct ?? (100 - Number(settings?.clientOpacityPct ?? 72)));
  const stageOpacity = isStage ? Math.max(0.08, Math.min(0.72, veilPct / 100)) : 1;
  const dimAlpha = isStage
    ? Math.max(0, Math.min(0.55, Number(settings?.stageDimPct ?? 12) / 100))
    : Math.max(0, Math.min(0.45, Number(settings?.stageDimPct ?? 12) / 200));
  const blurPx = Number(settings?.wallpaperBlur ?? 0);
  const filterStyle = blurPx > 0 ? { filter: `blur(${blurPx}px)` } : undefined;

  return (
    <div
      style={{
        opacity: stageOpacity,
        border: settings?.autoAccentBorder ? `1.5px solid ${accent}99` : 'none',
        boxShadow: isStage && settings?.autoAccentBorder ? `inset 0 0 24px ${accent}33` : 'none',
      }}
      className={`relative w-full h-full overflow-hidden pointer-events-none ${
        isStage ? 'rounded-lg' : 'rounded-xl bg-[#141413]'
      }`}
    >
      {isMedia ? (
        theme.kind === 'video' ? (
          <video
            ref={videoRef}
            key={theme.mediaUrl}
            src={theme.mediaUrl}
            autoPlay
            loop
            muted={settings?.videoMuted !== false}
            playsInline
            style={filterStyle}
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            src={theme.mediaUrl || theme.thumbUrl}
            alt={theme.title}
            style={filterStyle}
            className="w-full h-full object-cover"
          />
        )
      ) : (
        <canvas ref={canvasRef} className="w-full h-full block" />
      )}

      {dimAlpha > 0.01 && (
        <div
          style={{ background: `rgba(12, 12, 11, ${dimAlpha})` }}
          className="absolute inset-0 pointer-events-none"
        />
      )}

      {burstSeq > 0 && settings?.domainBurstEnabled && (
        <div
          key={burstSeq}
          style={{
            background: `radial-gradient(circle, ${accent}66 0%, ${secondary}33 45%, transparent 72%)`,
          }}
          className="animate-domain-burst absolute inset-0 pointer-events-none"
        />
      )}
    </div>
  );
}
