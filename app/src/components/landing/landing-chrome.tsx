'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import { useIsMounted } from '@/lib/hooks/use-is-mounted';
import { scrollDuration, tweenTop } from '@/components/motion/landing-motion';
import { landingChromeState } from './landing-data';
import styles from './landing.module.css';

const FRAME = 'w-[min(1200px,calc(100%-48px))]';

const ANCHORS = [
  { href: '#du-an', label: 'Dự án' },
  { href: '#cach-hoat-dong', label: 'Cách hoạt động' },
  { href: '#vai-tro', label: 'Dành cho bạn' },
  { href: '#minh-bach', label: 'Minh bạch' },
];

const STOP_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

export function LandingChrome({
  logo,
  themeIcons,
  enter,
  toTopIcon,
}: {
  logo: React.ReactNode;
  themeIcons: { sun: React.ReactNode; moon: React.ReactNode };
  enter: React.ReactNode;
  toTopIcon: React.ReactNode;
}) {
  const [navHidden, setNavHidden] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const last = useRef({ anchorY: 0, navHidden: false, showTop: false });
  const logoLink = useRef<HTMLAnchorElement>(null);
  const toTopButton = useRef<HTMLButtonElement>(null);
  const stopToTop = useRef<(() => void) | null>(null);
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useIsMounted();

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const prev = last.current;
      const next = landingChromeState({
        y: window.scrollY,
        anchorY: prev.anchorY,
        viewportHeight: window.innerHeight,
        navHidden: prev.navHidden,
      });
      last.current = next;
      if (next.navHidden !== prev.navHidden) setNavHidden(next.navHidden);
      if (next.showTop !== prev.showTop) setShowTop(next.showTop);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    frame = window.requestAnimationFrame(update);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => () => stopToTop.current?.(), []);

  const toTop = () => {
    stopToTop.current?.();
    logoLink.current?.focus({ preventScroll: true });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    const from = window.scrollY;
    const duration = scrollDuration(from);
    const start = performance.now();
    let frame = 0;
    const onUser = (event: Event) => {
      if (event.type === 'pointerdown' && toTopButton.current?.contains(event.target as Node)) return;
      stop();
    };
    const stop = () => {
      window.cancelAnimationFrame(frame);
      for (const type of STOP_EVENTS) window.removeEventListener(type, onUser);
      stopToTop.current = null;
    };
    const step = (now: number) => {
      const top = tweenTop({ from, elapsed: now - start, duration });
      window.scrollTo({ top, behavior: 'instant' });
      if (top > 0) frame = window.requestAnimationFrame(step);
      else stop();
    };
    for (const type of STOP_EVENTS) window.addEventListener(type, onUser, { passive: true });
    stopToTop.current = stop;
    frame = window.requestAnimationFrame(step);
  };

  return (
    <>
      <header
        data-hidden={navHidden || undefined}
        className={`${FRAME} ${styles.bar} fixed top-3.5 left-1/2 z-30 flex h-14 -translate-x-1/2 items-center gap-[18px] rounded-full py-2 pr-2 pl-3.5 shadow-lg ring-1 ring-border`}
      >
        <a
          ref={logoLink}
          href="#top"
          aria-label="BIDV RWA Tokenize Platform"
          className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {logo}
        </a>
        <nav aria-label="Mục trang chủ" className="mx-auto hidden gap-1 min-[760px]:flex">
          {ANCHORS.map((anchor) => (
            <a
              key={anchor.href}
              href={anchor.href}
              className="rounded-full px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {anchor.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 min-[760px]:ml-0">
          {mounted && (
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              title={resolvedTheme === 'dark' ? 'Chuyển sang Light mode' : 'Chuyển sang Dark mode'}
              className="flex size-9 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition-[rotate,background-color,color] duration-300 ease-spring hover:-rotate-12 hover:bg-muted hover:text-foreground"
            >
              {resolvedTheme === 'dark' ? themeIcons.sun : themeIcons.moon}
            </button>
          )}
          {enter}
        </div>
      </header>

      <button
        ref={toTopButton}
        type="button"
        aria-label="Về đầu trang"
        onClick={toTop}
        inert={!showTop}
        data-show={showTop || undefined}
        className={`${styles.toTop} fixed top-[84px] z-30 grid size-10 place-items-center rounded-full text-foreground`}
      >
        {toTopIcon}
      </button>
    </>
  );
}
