import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';

export const EXPO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const SMOOTH_SPRING = { stiffness: 360, damping: 32, mass: 0.7 };

/**
 * Ultra-thin top scroll progress indicator driven by Lenis/window scroll.
 */
export function ScrollProgressRail() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 h-[2.5px] bg-gradient-to-r from-[#4F46E5] via-indigo-500 to-emerald-500 origin-left z-[70] pointer-events-none"
    />
  );
}

/**
 * Editorial masked line reveal inspired by lenis.dev split-line typography motion.
 * Observes the static outer wrapper with useInView so the shifted inner span always triggers cleanly.
 */
export function MaskedLine({
  children,
  delay = 0,
  className = '',
  immediate = false,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  immediate?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(wrapperRef, { once: true, margin: '0px 0px -40px 0px' });
  const visible = immediate || inView;

  if (prefersReduced) {
    return <span className={`block ${className}`}>{children}</span>;
  }

  return (
    <span
      ref={wrapperRef}
      className={`block overflow-hidden pb-[0.08em] -mb-[0.08em] ${className}`}
    >
      <motion.span
        className="block will-change-transform"
        initial={{ y: '105%', opacity: 0 }}
        animate={visible ? { y: '0%', opacity: 1 } : { y: '105%', opacity: 0 }}
        transition={{ duration: 0.62, delay, ease: EXPO_EASE }}
      >
        {children}
      </motion.span>
    </span>
  );
}

/**
 * Crisp upward reveal block using compositor-only transform + opacity.
 */
export function RevealBlock({
  children,
  delay = 0,
  y = 22,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -30px 0px' });

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} className={className}>
      <motion.div
        initial={{ opacity: 0, y }}
        animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y }}
        transition={{ duration: 0.52, delay, ease: EXPO_EASE }}
        className="w-full h-full"
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Scroll-linked parallax frame (compositor-only translateY + gentle scale).
 */
export function ScrollParallax({
  children,
  offset = 36,
  scaleRange,
  className = '',
}: {
  children: React.ReactNode;
  offset?: number;
  scaleRange?: [number, number];
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const y = useTransform(scrollYProgress, [0, 1], [offset, -offset]);
  const scale = useTransform(
    scrollYProgress,
    [0, 1],
    scaleRange ? [scaleRange[0], scaleRange[1]] : [1, 1]
  );

  if (prefersReduced) {
    return (
      <div ref={ref} className={className}>
        {children}
      </div>
    );
  }

  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y, scale }} className="w-full h-full will-change-transform">
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Animated horizontal hairline divider that sweeps across when entering view.
 */
export function ExpandingRule({
  className = 'bg-slate-200',
  delay = 0,
}: {
  className?: string;
  delay?: number;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div aria-hidden="true" className={`h-px w-full ${className}`} />;
  }

  return (
    <motion.div
      aria-hidden="true"
      initial={{ scaleX: 0 }}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.7, delay, ease: EXPO_EASE }}
      className={`h-px w-full origin-left ${className}`}
    />
  );
}

/**
 * Tabular numeric counter that counts smoothly up to the live real-data value.
 */
export function AnimatedCounter({
  value,
  suffix = '',
  className = '',
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const isInView = useInView(ref, { once: true, amount: 'some' });
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!isInView || prefersReduced) {
      setDisplay(value);
      return;
    }

    const duration = 620;
    const start = performance.now();
    const from = 0;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (elapsed < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isInView, value, prefersReduced]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {display}
      {suffix}
    </span>
  );
}
