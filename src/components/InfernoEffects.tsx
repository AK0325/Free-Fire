import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';

/**
 * Lightweight GPU-friendly rising molten ember canvas for hero & esports arena sections.
 * Automatically pauses when off-screen or when prefers-reduced-motion is enabled.
 */
export function EmberCanvas({
  count = 42,
  className = '',
}: {
  count?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let isVisible = true;
    let width = 0;
    let height = 0;

    interface Ember {
      x: number;
      y: number;
      vx: number;
      vy: number;
      radius: number;
      alpha: number;
      hue: number;
      wobblePhase: number;
      wobbleSpeed: number;
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawnEmber = (randomY: boolean): Ember => ({
      x: Math.random() * Math.max(1, width),
      y: randomY ? Math.random() * Math.max(1, height) : height + Math.random() * 40,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(0.35 + Math.random() * 1.15),
      radius: 1 + Math.random() * 2.4,
      alpha: 0.3 + Math.random() * 0.7,
      hue: 16 + Math.random() * 28, // molten red-orange to warm gold
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.015 + Math.random() * 0.03,
    });

    resize();
    const embers: Ember[] = Array.from({ length: count }, () => spawnEmber(true));

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    observer.observe(canvas);

    window.addEventListener('resize', resize);

    const draw = () => {
      rafId = window.requestAnimationFrame(draw);
      if (!isVisible) return;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < embers.length; i += 1) {
        const e = embers[i];
        e.wobblePhase += e.wobbleSpeed;
        e.x += e.vx + Math.sin(e.wobblePhase) * 0.35;
        e.y += e.vy;

        const lifeRatio = Math.max(0, Math.min(1, e.y / height));
        const fade = lifeRatio < 0.2 ? lifeRatio / 0.2 : lifeRatio > 0.85 ? (1 - lifeRatio) / 0.15 : 1;
        const finalAlpha = e.alpha * fade;

        if (e.y < -20 || e.x < -30 || e.x > width + 30) {
          embers[i] = spawnEmber(false);
          continue;
        }

        // Soft molten halo
        const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.radius * 3.6);
        grad.addColorStop(0, `hsla(${e.hue}, 100%, 72%, ${finalAlpha})`);
        grad.addColorStop(0.4, `hsla(${e.hue}, 96%, 55%, ${finalAlpha * 0.55})`);
        grad.addColorStop(1, `hsla(${e.hue}, 96%, 45%, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * 3.6, 0, Math.PI * 2);
        ctx.fill();

        // Hot ember core
        ctx.fillStyle = `hsla(${e.hue + 10}, 100%, 88%, ${finalAlpha})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      observer.disconnect();
    };
  }, [count]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
    />
  );
}

/**
 * Smooth easeOutExpo animated numeric readout for live KPI counters.
 */
export function CountUpNumber({
  value,
  prefix = '',
  suffix = '',
  formatIndian = false,
  durationMs = 750,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  formatIndian?: boolean;
  durationMs?: number;
}) {
  const [display, setDisplay] = useState(value);
  const prevValueRef = useRef(0);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(value);
      prevValueRef.current = value;
      return;
    }

    const from = prevValueRef.current;
    const to = value;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = Math.round(from + (to - from) * eased);
      setDisplay(current);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        prevValueRef.current = to;
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  const formatted = formatIndian ? display.toLocaleString('en-IN') : String(display);
  return (
    <>
      {prefix}
      {formatted}
      {suffix}
    </>
  );
}

/**
 * Live pulsing status dot (used for LIVE / Open / Broadcast HUD badges).
 */
export function LiveBeacon({
  color = 'orange',
}: {
  color?: 'orange' | 'emerald' | 'rose' | 'amber';
}) {
  const palette = {
    orange: { core: 'bg-orange-500', ring: 'bg-orange-400' },
    emerald: { core: 'bg-emerald-400', ring: 'bg-emerald-400' },
    rose: { core: 'bg-rose-500', ring: 'bg-rose-400' },
    amber: { core: 'bg-amber-400', ring: 'bg-amber-400' },
  }[color];

  return (
    <span className="relative inline-flex w-2 h-2 shrink-0" aria-hidden="true">
      <span className={`beacon-ring absolute inset-0 rounded-full ${palette.ring}`} />
      <span className={`relative inline-flex w-2 h-2 rounded-full ${palette.core}`} />
    </span>
  );
}

/**
 * Live ticking countdown HUD badge pointing to the next scheduled match.
 */
export function LiveCountdownBadge({
  scheduledAt,
  label,
}: {
  scheduledAt?: string;
  label?: string;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!scheduledAt) return null;
  const targetMs = new Date(scheduledAt).getTime();
  if (Number.isNaN(targetMs)) return null;

  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-orange-500/15 border border-orange-500/40 backdrop-blur-md text-xs font-medium text-orange-200">
        <LiveBeacon color="orange" />
        <span className="font-mono uppercase tracking-wider text-[11px]">
          Lobby Live Now{label ? ` · ${label}` : ''}
        </span>
      </div>
    );
  }

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const clock =
    days > 0
      ? `${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`
      : `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;

  return (
    <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#14171F]/85 border border-orange-500/35 backdrop-blur-md text-xs shadow-[0_0_24px_rgba(249,115,22,0.16)]">
      <LiveBeacon color="emerald" />
      <span className="text-zinc-300 font-medium">Next Drop</span>
      <span className="font-mono tabular-nums font-semibold text-orange-300">{clock}</span>
      {label && (
        <span className="hidden sm:inline text-zinc-400 border-l border-zinc-700 pl-2 max-w-[200px] truncate">
          {label}
        </span>
      )}
    </div>
  );
}

/**
 * Cursor-tracking molten spotlight + subtle 3D elevation card for esports tournament cards.
 */
export function TacticalTiltCard({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [spot, setSpot] = useState({ x: 50, y: 50, active: false });
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setSpot({ x: px * 100, y: py * 100, active: true });
    setTilt({
      rx: (0.5 - py) * 4.5,
      ry: (px - 0.5) * 4.5,
    });
  };

  const handleMouseLeave = () => {
    setSpot((prev) => ({ ...prev, active: false }));
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <motion.article
      ref={cardRef}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.38, delay, ease: [0.16, 1, 0.3, 1] }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(${spot.active ? '-4px' : '0px'})`,
        transition: spot.active
          ? 'transform 0.12s ease-out, border-color 0.25s ease, box-shadow 0.25s ease'
          : 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.25s ease, box-shadow 0.25s ease',
      }}
      className={`relative group overflow-hidden ${className}`}
    >
      {/* Dynamic cursor-reactive molten spotlight glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
        style={{
          opacity: spot.active ? 1 : 0,
          background: `radial-gradient(380px circle at ${spot.x}% ${spot.y}%, rgba(249, 115, 22, 0.16), transparent 55%)`,
        }}
      />
      {children}
    </motion.article>
  );
}
