import React, { useEffect, useRef } from 'react';

export default function StageBackdrop({ theme, settings, burstSeq }) {
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const accent = theme?.accentHex || '#D97757';
  const secondary = theme?.secondaryHex || '#E5A93B';
  const isMedia = Boolean(theme?.mediaUrl && (theme?.kind === 'video' || theme?.kind === 'image'));

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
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
      cvs.width = Math.max(320, Math.floor(cvs.clientWidth * 0.75));
      cvs.height = Math.max(180, Math.floor(cvs.clientHeight * 0.75));
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 24 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 37) % 100) / 100,
      r: 1.0 + (i % 3) * 0.6,
      vx: ((i % 7) - 3) * 0.00025,
      vy: -0.00035 - (i % 5) * 0.00014,
    }));

    const draw = (ts) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden || ts - lastDraw < 33) return; // Smooth 30fps cap, 0% GPU when hidden
      lastDraw = ts;
      t += 0.025;
      const w = cvs.width;
      const h = cvs.height;
      ctx.fillStyle = theme?.canvasBg || '#141413';
      ctx.fillRect(0, 0, w, h);

      const g1 = ctx.createRadialGradient(
        w * (0.5 + 0.14 * Math.sin(t * 0.45)),
        h * (0.46 + 0.12 * Math.cos(t * 0.35)),
        12,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.7
      );
      g1.addColorStop(0, `${accent}3d`);
      g1.addColorStop(0.55, `${secondary}1e`);
      g1.addColorStop(1, 'transparent');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = `${accent}aa`;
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

  const dimAlpha = Math.max(0, Math.min(0.85, Number(settings?.stageDimPct ?? 28) / 100));
  const blurPx = Number(settings?.wallpaperBlur ?? 0);
  const filterStyle = blurPx > 0 ? { filter: `blur(${blurPx}px)` } : undefined;

  return (
    <div
      style={{
        border: settings?.autoAccentBorder ? `1px solid ${accent}66` : 'none',
      }}
      className="relative w-full h-full overflow-hidden rounded-lg bg-[#141413]"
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

      <div
        style={{ background: `rgba(16, 16, 15, ${dimAlpha})` }}
        className="absolute inset-0 pointer-events-none"
      />

      {burstSeq > 0 && settings?.domainBurstEnabled && (
        <div
          key={burstSeq}
          style={{
            background: `radial-gradient(circle, ${accent}55 0%, ${secondary}22 45%, transparent 72%)`,
          }}
          className="animate-domain-burst absolute inset-0 pointer-events-none"
        />
      )}
    </div>
  );
}
