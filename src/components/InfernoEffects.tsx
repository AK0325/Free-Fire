import { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';

/**
 * Razor-thin 2px top scroll progress bar (real editorial/broadcast micro-detail).
 */
export function ScrollProgressRule() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 h-[2px] bg-[#FF461F] origin-left z-50 pointer-events-none"
    />
  );
}

/**
 * Clean tabular counter with subtle easeOutQuart roll-in (fast, restrained, zero overshoot).
 */
export function CountUpNumber({
  value,
  prefix = '',
  suffix = '',
  formatIndian = false,
  durationMs = 550,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  formatIndian?: boolean;
  durationMs?: number;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }

    const from = prevRef.current;
    const to = value;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 4);
      setDisplay(Math.round(from + (to - from) * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };

    rafId = window.requestAnimationFrame(tick);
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
 * Minimal broadcast status dot (no gimmicky expanding neon rings).
 */
export function StatusDot({
  tone = 'live',
  pulse = false,
}: {
  tone?: 'live' | 'open' | 'pending' | 'muted';
  pulse?: boolean;
}) {
  const color = {
    live: 'bg-[#FF461F]',
    open: 'bg-emerald-500',
    pending: 'bg-amber-400',
    muted: 'bg-zinc-500',
  }[tone];

  return (
    <span
      aria-hidden="true"
      className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${color} ${
        pulse ? 'animate-status-pulse' : ''
      }`}
    />
  );
}

/**
 * Structured broadcast countdown clock (DD : HH : MM : SS) for featured match cards.
 */
export function MatchCountdownClock({ scheduledAt }: { scheduledAt: string }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const targetMs = new Date(scheduledAt).getTime();
  if (Number.isNaN(targetMs)) return null;

  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return (
      <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#FF461F] font-semibold">
        <StatusDot tone="live" pulse />
        <span>Match Window Active</span>
      </div>
    );
  }

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const segments =
    days > 0
      ? [
          { v: String(days).padStart(2, '0'), k: 'D' },
          { v: String(hours).padStart(2, '0'), k: 'H' },
          { v: String(mins).padStart(2, '0'), k: 'M' },
          { v: String(secs).padStart(2, '0'), k: 'S' },
        ]
      : [
          { v: String(hours).padStart(2, '0'), k: 'HRS' },
          { v: String(mins).padStart(2, '0'), k: 'MIN' },
          { v: String(secs).padStart(2, '0'), k: 'SEC' },
        ];

  return (
    <div className="flex items-center gap-1.5 font-mono tabular-nums">
      {segments.map((seg, i) => (
        <div key={seg.k} className="flex items-center gap-1.5">
          {i > 0 && <span className="text-zinc-600 text-xs">:</span>}
          <div className="px-2 py-1 rounded bg-[#09090B] border border-[#23252C] text-center min-w-[44px]">
            <span className="block text-sm font-semibold text-white leading-none">{seg.v}</span>
            <span className="block text-[9px] text-zinc-500 tracking-wider mt-0.5">{seg.k}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
