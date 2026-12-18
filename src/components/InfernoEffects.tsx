import { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';

/**
 * Razor-thin 2px crimson top scroll progress bar.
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
      className="fixed top-0 left-0 right-0 h-[2px] bg-[#E11D1D] origin-left z-50 pointer-events-none"
    />
  );
}

/**
 * Clean tabular counter with subtle easeOutQuart roll-in.
 */
export function CountUpNumber({
  value,
  prefix = '',
  suffix = '',
  formatIndian = false,
  durationMs = 520,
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
 * Minimal broadcast status dot.
 */
export function StatusDot({
  tone = 'live',
  pulse = false,
}: {
  tone?: 'live' | 'open' | 'pending' | 'muted';
  pulse?: boolean;
}) {
  const color = {
    live: 'bg-[#E11D1D]',
    open: 'bg-emerald-500',
    pending: 'bg-[#F5B800]',
    muted: 'bg-zinc-500',
  }[tone];

  return (
    <span
      aria-hidden="true"
      className={`inline-block w-2 h-2 rounded-full shrink-0 ${color} ${
        pulse ? 'animate-status-pulse' : ''
      }`}
    />
  );
}
