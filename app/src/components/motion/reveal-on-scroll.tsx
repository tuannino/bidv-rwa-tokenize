'use client';

import { useEffect } from 'react';
import { isBelowFold, revealDelay, revealKind } from './motion-math';

/**
 * FE-UX-08 QĐ-1: hiện dần khi cuộn tới, một `IntersectionObserver` cho một vùng (bản chốt `ui.js:259-325`).
 * Không có giao diện. Chỉ ẩn (`data-reveal-state="pending"`) đích nằm hẳn dưới mép khung nhìn lúc hydrate,
 * nên máy chủ dựng mọi thứ hiện đầy đủ và phần người dùng đang thấy không bị ẩn lại. Đích giao khung nhìn
 * thì nhận `in` và trễ `--rd`; hết kiểu vào thì `done` (giữ thuộc tính để không chạy lại kiểu vào khác).
 * Tiêu điểm bàn phím vào đích đang chờ thì hiện ngay. Giảm chuyển động thì không làm gì.
 *
 * `scope`: bộ chọn của vùng gốc; `targets`: bộ chọn đích trong vùng (chỉ lấy đích ngoài cùng, bỏ đích có
 * `id` vì là neo cuộn). Nội dung tới sau lần chạy này (Suspense, tải thêm) hiện như bình thường.
 */
export function RevealOnScroll({ scope, targets }: { scope: string; targets: string }) {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const root = document.querySelector<HTMLElement>(scope);
    if (!root) return;
    const found = [...root.querySelectorAll<HTMLElement>(targets)];
    const waiting = found.filter((el) => {
      if (el.id || found.some((other) => other !== el && other.contains(el))) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && isBelowFold({ top: rect.top, viewportHeight: window.innerHeight });
    });
    if (waiting.length === 0) return;

    const finish = (el: HTMLElement) => {
      el.dataset.revealState = 'done';
      el.style.removeProperty('--rd');
    };
    const observer = new IntersectionObserver(
      (entries) => {
        const batch = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => ({ el: entry.target as HTMLElement, rect: entry.boundingClientRect }))
          .sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left);
        if (batch.length === 0) return;
        const t0 = batch[0].rect.top;
        batch.forEach(({ el, rect }, index) => {
          observer.unobserve(el);
          if (el.dataset.revealState !== 'pending') return;
          const delay = revealDelay({ left: rect.left, top: rect.top, t0, vw: window.innerWidth, vh: window.innerHeight, index });
          el.style.setProperty('--rd', `${delay.toFixed(3)}s`);
          el.dataset.revealState = 'in';
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -6% 0px' },
    );
    const onEnd = (event: AnimationEvent) => {
      const el = event.target as HTMLElement;
      if (el.dataset.revealState === 'in' && waiting.includes(el)) finish(el);
    };
    const onFocus = (event: FocusEvent) => {
      const el = waiting.find((target) => target.dataset.revealState === 'pending' && target.contains(event.target as Node));
      if (!el) return;
      observer.unobserve(el);
      finish(el);
    };

    for (const el of waiting) {
      el.dataset.revealKind = revealKind({ declared: el.dataset.reveal, isKpi: el.hasAttribute('data-kpi') });
      el.dataset.revealState = 'pending';
      observer.observe(el);
    }
    root.addEventListener('animationend', onEnd);
    root.addEventListener('focusin', onFocus, { passive: true });
    return () => {
      observer.disconnect();
      root.removeEventListener('animationend', onEnd);
      root.removeEventListener('focusin', onFocus);
      // Đích còn chờ (gỡ vùng hoặc chạy lại effect) thì trả về trạng thái thường, không để ẩn mãi.
      for (const el of waiting) {
        if (el.dataset.revealState !== 'pending') continue;
        delete el.dataset.revealState;
        delete el.dataset.revealKind;
      }
    };
  }, [scope, targets]);

  return null;
}
