'use client';

import { useEffect, useRef } from 'react';
import { isBelowFold } from './motion-math';
import { rollCells, shouldRoll } from './landing-motion';

const ROLL_MS = 1100;
const STAGGER_MS = 70;
const GRACE_MS = 300;
const END_TOLERANCE_MS = 100;

export function RollingValue({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = ref.current;
    const kpi = root?.closest<HTMLElement>('[data-kpi]');
    if (!root || !kpi) return;
    const digits = [...root.querySelectorAll<HTMLElement>('[data-digit]')];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const inView = !isBelowFold({ top: kpi.getBoundingClientRect().top, viewportHeight: window.innerHeight });
    const opacity = Number(getComputedStyle(kpi).opacity);
    if (digits.length === 0 || !shouldRoll({ inView, opacity, reduce })) return;

    let timer = 0;
    let safety = 0;
    let watcher: MutationObserver | null = null;
    const ended = new Set<Element>();

    const finish = () => {
      window.clearTimeout(safety);
      root.removeEventListener('transitionend', onEnd);
      delete root.dataset.roll;
      for (const digit of digits) digit.style.removeProperty('--od');
    };
    const onEnd = (event: TransitionEvent) => {
      if (event.propertyName !== 'translate' || event.pseudoElement !== '::before') return;
      if (event.elapsedTime * 1000 < ROLL_MS - END_TOLERANCE_MS) return;
      if (!digits.includes(event.target as HTMLElement)) return;
      ended.add(event.target as Element);
      if (ended.size === digits.length) finish();
    };
    const run = () => {
      for (const digit of digits) void getComputedStyle(digit, '::before').translate;
      digits.forEach((digit, index) => digit.style.setProperty('--od', `${(digits.length - 1 - index) * STAGGER_MS}ms`));
      root.addEventListener('transitionend', onEnd);
      root.dataset.roll = 'run';
      safety = window.setTimeout(finish, ROLL_MS + STAGGER_MS * (digits.length - 1) + GRACE_MS);
    };
    const startAfter = (ms: number) => {
      root.dataset.roll = 'ready';
      timer = window.setTimeout(run, Math.max(0, ms));
    };

    if (inView) {
      const entrance = kpi.getAnimations().find((animation) => Number(animation.effect?.getTiming().delay) > 0);
      const delay = entrance ? Number(entrance.effect!.getTiming().delay) - Number(entrance.currentTime ?? 0) : 0;
      startAfter(delay);
    } else {
      watcher = new MutationObserver(() => {
        const state = kpi.dataset.revealState;
        if (state === 'in') {
          watcher?.disconnect();
          startAfter(Number.parseFloat(kpi.style.getPropertyValue('--rd')) * 1000 || 0);
        } else if (state === 'done') {
          watcher?.disconnect();
        }
      });
      watcher.observe(kpi, { attributes: true, attributeFilter: ['data-reveal-state'] });
    }

    return () => {
      watcher?.disconnect();
      window.clearTimeout(timer);
      finish();
    };
  }, [text]);

  return (
    <span ref={ref} data-rolling="">
      {rollCells(text).map((cell, index) =>
        'digit' in cell ? (
          <span key={index} data-digit="" style={{ '--d': cell.digit } as React.CSSProperties}>
            {cell.digit}
          </span>
        ) : (
          <span key={index}>{cell.char}</span>
        ),
      )}
    </span>
  );
}
