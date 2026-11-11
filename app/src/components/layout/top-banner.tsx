"use client";

import { useEffect, useRef } from "react";

const MAX_PULL = 100;
const RELEASE_DELAY = 120;
const INTERACTIVE = 'button, a, input, select, textarea, [role="button"], [contenteditable="true"]';

/** Trang trí chung; chỉ kéo nhẹ ở đỉnh, không chặn cuộn hay thao tác nghiệp vụ. */
export function TopBanner() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = ref.current?.parentElement;
    const header = scroller?.querySelector("header");
    if (!scroller || !header) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let pull = 0;
    let timer = 0;
    let startY: number | null = null;
    const setPull = (value: number) => {
      pull = Math.max(0, Math.min(MAX_PULL, value));
      scroller.style.setProperty("--shell-pull", `${pull}px`);
    };
    const release = () => {
      window.clearTimeout(timer);
      startY = null;
      scroller.removeAttribute("data-pulling");
      setPull(0);
    };
    const allowed = (target: EventTarget | null) =>
      !motion.matches && !header.inert && scroller.scrollTop <= 0 &&
      target instanceof Element && !target.closest(INTERACTIVE);
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.deltaY >= 0 || !allowed(event.target)) return;
      // Vùng cuộn lồng nhau tự xử lý wheel của nó.
      for (let node = event.target as Element; node !== scroller; node = node.parentElement!) {
        if (node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY)) return;
      }
      scroller.setAttribute("data-pulling", "");
      setPull(pull + Math.min(60, -event.deltaY) * 0.45);
      window.clearTimeout(timer);
      timer = window.setTimeout(release, RELEASE_DELAY);
    };
    const onBanner = (y: number) => y <= (ref.current?.getBoundingClientRect().bottom ?? 0);
    const down = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0 || !allowed(event.target) || !onBanner(event.clientY)) return;
      startY = event.clientY;
    };
    const move = (event: PointerEvent) => {
      if (startY === null) return;
      if (!event.buttons || motion.matches || header.inert || scroller.scrollTop > 0) return release();
      scroller.setAttribute("data-pulling", "");
      setPull((event.clientY - startY) * 0.45);
    };
    const scroll = () => { if (scroller.scrollTop > 0) release(); };
    scroller.addEventListener("wheel", wheel, { passive: true });
    scroller.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("blur", release);
    scroller.addEventListener("scroll", scroll, { passive: true });
    motion.addEventListener("change", release);
    return () => {
      release();
      scroller.style.removeProperty("--shell-pull");
      scroller.removeEventListener("wheel", wheel);
      scroller.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("blur", release);
      scroller.removeEventListener("scroll", scroll);
      motion.removeEventListener("change", release);
    };
  }, []);

  return (
    <div ref={ref} className="shell-banner">
      <p className="shell-banner-credit">PoC by AIIC, KDV&TT, SPBL, PC, QLRRHD&TT</p>
    </div>
  );
}
