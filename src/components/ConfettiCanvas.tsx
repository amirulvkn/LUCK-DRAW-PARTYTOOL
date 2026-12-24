import { useEffect, useRef } from 'react';

interface ConfettiCanvasProps {
  active: boolean;
  accentColor?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  rotSpeed: number;
  wobble: number;
  wobbleSpeed: number;
  opacity: number;
  life: number;
  maxLife: number;
}

export function ConfettiCanvas({ active, accentColor = '#F5B942' }: ConfettiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = [
      '#F5B942',
      '#FDE68A',
      '#FFFFFF',
      '#E2E8F0',
      accentColor,
      '#F59E0B',
    ];

    const particles: Particle[] = [];
    const spawnBurst = (originX: number, originY: number, count: number, spreadAngle: number, baseAngle: number) => {
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (Math.random() - 0.5) * spreadAngle;
        const speed = 7 + Math.random() * 14;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (3 + Math.random() * 4),
          w: 6 + Math.random() * 7,
          h: 3.5 + Math.random() * 4.5,
          color: palette[Math.floor(Math.random() * palette.length)],
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.25,
          wobble: Math.random() * Math.PI * 2,
          wobbleSpeed: 0.08 + Math.random() * 0.08,
          opacity: 1,
          life: 0,
          maxLife: 130 + Math.random() * 90,
        });
      }
    };

    const w = window.innerWidth;
    const h = window.innerHeight;
    // Center crown burst + twin side stage cannons
    spawnBurst(w * 0.5, h * 0.42, 70, Math.PI * 1.4, -Math.PI / 2);
    spawnBurst(w * 0.14, h * 0.72, 42, Math.PI * 0.55, -Math.PI * 0.33);
    spawnBurst(w * 0.86, h * 0.72, 42, Math.PI * 0.55, -Math.PI * 0.67);

    let rafId = 0;
    const tick = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = 0;

      for (const p of particles) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        alive += 1;

        p.x += p.vx + Math.sin(p.wobble) * 0.8;
        p.y += p.vy;
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 0.28; // gravity
        p.rotation += p.rotSpeed;
        p.wobble += p.wobbleSpeed;

        const fadeStart = p.maxLife * 0.62;
        if (p.life > fadeStart) {
          p.opacity = Math.max(0, 1 - (p.life - fadeStart) / (p.maxLife - fadeStart));
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(Math.cos(p.wobble), 1);
        ctx.globalAlpha = p.opacity;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (alive > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [active, accentColor]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
