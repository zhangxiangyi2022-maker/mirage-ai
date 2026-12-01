import React, { useEffect, useRef } from 'react';

export default function StageBackdrop({ theme, settings, burstSeq }) {
  const canvasRef = useRef(null);
  const accent = theme?.accentHex || '#38BDF8';
  const secondary = theme?.secondaryHex || '#818CF8';
  const isMedia = Boolean(theme?.mediaUrl && (theme?.kind === 'video' || theme?.kind === 'image'));

  useEffect(() => {
    if (isMedia) return;
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    let raf = 0;
    let t = 0;

    const resize = () => {
      cvs.width = window.innerWidth;
      cvs.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 37) % 100) / 100,
      r: 1.2 + (i % 4) * 0.7,
      vx: ((i % 7) - 3) * 0.00025,
      vy: -0.0004 - (i % 5) * 0.00018,
    }));

    const draw = () => {
      t += 0.016;
      const w = cvs.width;
      const h = cvs.height;
      ctx.fillStyle = theme?.canvasBg || '#090E1A';
      ctx.fillRect(0, 0, w, h);

      const g1 = ctx.createRadialGradient(
        w * (0.5 + 0.16 * Math.sin(t * 0.5)),
        h * (0.45 + 0.14 * Math.cos(t * 0.4)),
        20,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72
      );
      g1.addColorStop(0, `${accent}40`);
      g1.addColorStop(0.5, `${secondary}20`);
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
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [isMedia, accent, secondary, theme?.canvasBg]);

  const dimAlpha = Math.max(0, Math.min(0.85, Number(settings?.stageDimPct ?? 32) / 100));
  const blurPx = Number(settings?.wallpaperBlur ?? 3);

  return (
    <div
      style={{
        border: settings?.autoAccentBorder ? `1.5px solid ${accent}88` : 'none',
        boxShadow: settings?.autoAccentBorder ? `inset 0 0 28px ${accent}33` : 'none',
      }}
      className="relative w-full h-full overflow-hidden rounded-xl bg-black"
    >
      {isMedia ? (
        theme.kind === 'video' ? (
          <video
            key={theme.mediaUrl}
            src={theme.mediaUrl}
            autoPlay
            loop
            muted={settings?.videoMuted !== false}
            playsInline
            style={{ filter: `blur(${blurPx}px)` }}
            className="w-full h-full object-cover scale-[1.03]"
          />
        ) : (
          <img
            src={theme.mediaUrl || theme.thumbUrl}
            alt={theme.title}
            style={{ filter: `blur(${blurPx}px)` }}
            className="w-full h-full object-cover scale-[1.03]"
          />
        )
      ) : (
        <canvas ref={canvasRef} className="w-full h-full block" />
      )}

      <div
        style={{ background: `rgba(5, 7, 13, ${dimAlpha})` }}
        className="absolute inset-0 pointer-events-none"
      />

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
