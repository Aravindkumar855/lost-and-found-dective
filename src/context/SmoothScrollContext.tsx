import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import Lenis from 'lenis';

interface SmoothScrollContextValue {
  scrollTo: (
    target: number | string | HTMLElement,
    options?: { immediate?: boolean; offset?: number; duration?: number }
  ) => void;
  scrollToTop: (immediate?: boolean) => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  scrollTo: (target) => {
    if (typeof window === 'undefined') return;
    if (typeof target === 'number') {
      window.scrollTo({ top: target, behavior: 'smooth' });
    }
  },
  scrollToTop: (immediate = false) => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, behavior: immediate ? 'auto' : 'smooth' });
  },
});

export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      return;
    }

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
      autoRaf: false,
    });

    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const scrollTo = useCallback(
    (
      target: number | string | HTMLElement,
      options?: { immediate?: boolean; offset?: number; duration?: number }
    ) => {
      if (lenisRef.current) {
        lenisRef.current.scrollTo(target, {
          immediate: options?.immediate ?? false,
          offset: options?.offset ?? 0,
          duration: options?.duration,
        });
        return;
      }
      if (typeof window !== 'undefined') {
        if (typeof target === 'number') {
          window.scrollTo({ top: target, behavior: options?.immediate ? 'auto' : 'smooth' });
        } else if (typeof target === 'string') {
          const el = document.querySelector(target);
          el?.scrollIntoView({ behavior: options?.immediate ? 'auto' : 'smooth' });
        } else if (target instanceof HTMLElement) {
          target.scrollIntoView({ behavior: options?.immediate ? 'auto' : 'smooth' });
        }
      }
    },
    []
  );

  const scrollToTop = useCallback(
    (immediate = false) => {
      scrollTo(0, { immediate });
    },
    [scrollTo]
  );

  const value = useMemo(() => ({ scrollTo, scrollToTop }), [scrollTo, scrollToTop]);

  return <SmoothScrollContext.Provider value={value}>{children}</SmoothScrollContext.Provider>;
}

export function useSmoothScroll() {
  return useContext(SmoothScrollContext);
}
