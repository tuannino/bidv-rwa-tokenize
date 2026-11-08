'use client';

import { useEffect, useRef } from 'react';
import { isBelowFold } from './motion-math';
import { rollCells, shouldRoll } from './landing-motion';

/** Thời lượng lăn của một cột và trễ giữa hai cột liền nhau (ms); khớp `globals.css` khối FE-UX-08. */
const ROLL_MS = 1100;
const STAGGER_MS = 70;
/** Lưới an toàn sau cột chậm nhất, phòng thiếu `transitionend`. */
const GRACE_MS = 300;
/** `transitionend` có thời gian chạy ngắn hơn `ROLL_MS` quá mức này thì không phải lúc cột dừng. */
const END_TOLERANCE_MS = 100;

/**
 * FE-UX-08 QĐ-3: số lăn kiểu đồng hồ đo của ô số liệu trang giới thiệu (bản chốt `ui.js:269-280`).
 *
 * Mỗi chữ số là một `span[data-digit]` chứa đúng chữ số đó, nên `textContent` luôn bằng chuỗi cuối, kể cả lúc
 * lăn: cột số vẽ bằng `::before` (`globals.css`), không thêm nút chữ vào DOM. Gốc đi qua `data-roll="ready"`
 * (chữ thật trong suốt, cột ở 0) rồi `run` (cột dịch tới dòng `10 + chữ số`, cột phải chạy trước); gỡ
 * `data-roll` khi mọi chữ số đã xong chuyển tiếp. Khi nào lăn: `shouldRoll` (ô dưới mép lúc hydrate thì lăn
 * khi `RevealOnScroll` cho ô vào, sau `--rd`; ô đang thấy chỉ lăn khi kiểu vào CSS của ô còn trong thời gian
 * trễ, bắt đầu đúng lúc kiểu vào bắt đầu). Không `setState`; ghi thẳng thuộc tính DOM.
 */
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
      // Chromium trên CI có lúc bắn thêm một `transitionend` `elapsedTime` 0 ngay sau khi cột bắt đầu chạy,
      // trong khi chuyển tiếp 1,1 s thật vẫn đang chạy (nhật ký e2e ca 3); chỉ tính sự kiện kết thúc đủ thời lượng.
      if (event.elapsedTime * 1000 < ROLL_MS - END_TOLERANCE_MS) return;
      if (!digits.includes(event.target as HTMLElement)) return;
      ended.add(event.target as Element);
      if (ended.size === digits.length) finish();
    };
    const run = () => {
      // Ép trình duyệt tính kiểu ở trạng thái `ready` (cột ở 0) trước khi đổi sang `run`, để chuyển tiếp chạy.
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
      // Kiểu vào CSS của ô (`landing.module.css`, tên keyframes bị băm) nhận bằng trễ lớn hơn 0.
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
