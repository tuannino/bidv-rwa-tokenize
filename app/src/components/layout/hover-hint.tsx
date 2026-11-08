'use client';

import { cloneElement, useEffect, useId, useRef, type ReactElement } from 'react';
import type { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** Tài liệu đang có chuyển trang (View Transitions); trình duyệt không hỗ trợ bộ chọn thì coi là không. */
function viewTransitionActive(): boolean {
  try {
    return document.documentElement.matches(':active-view-transition');
  } catch {
    return false;
  }
}

/**
 * FE-UX-08: khi đổi trang, lớp phủ chuyển trang che con trỏ nên trình duyệt phát `mouseleave` lên mục đang
 * rê; floating-ui đóng bong bóng bằng `flushSync` và React buộc bỏ chuyển trang. Trong lúc chuyển trang
 * chạy thì chặn `mouseleave` đó (pha capture, trước trình nghe của floating-ui): bong bóng thuộc trang cũ,
 * bị gỡ cùng trang cũ.
 */
function ignoreLeaveDuringViewTransition(node: HTMLDivElement | null) {
  if (!node) return;
  const guard = (event: Event) => {
    if (viewTransitionActive()) event.stopImmediatePropagation();
  };
  node.addEventListener('mouseleave', guard, { capture: true });
  return () => node.removeEventListener('mouseleave', guard, { capture: true });
}


/**
 * UIUX-02: gợi ý hiện sau khi dừng chuột 3 giây, dựng trên `components/ui/tooltip` có sẵn (Base UI,
 * bong bóng nằm trong portal nên vùng cuộn của thanh bên không cắt). Câu gợi ý gắn vào chính phần
 * tử con qua `aria-describedby`, nên trình đọc màn hình đọc ngay, không phải chờ bong bóng; câu nằm
 * NGOÀI phần tử con nên không làm đổi tên của liên kết hay tiêu đề.
 */
const DELAY_MS = 3000;

export function HoverHint({
  hint,
  side = 'right',
  children,
}: {
  hint: string;
  side?: 'right' | 'bottom';
  children: ReactElement<{ 'aria-describedby'?: string }>;
}) {
  const hintId = useId();
  const actions = useRef<TooltipPrimitive.Root.Actions | null>(null);
  // Bong bóng đang mở hoặc đang chạy hoạt ảnh đóng.
  const live = useRef(false);
  useEffect(() => {
    // FE-UX-08: nhấn chuột ở đâu cũng đóng và gỡ ngay bong bóng (không chờ hoạt ảnh đóng), để khi việc đổi
    // trang bắt đầu không còn bong bóng nào kết thúc hoạt ảnh rồi gọi `flushSync` giữa chuyển trang.
    const onPointerDown = () => {
      if (!live.current) return;
      live.current = false;
      actions.current?.close();
      actions.current?.unmount();
    };
    document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    return () => document.removeEventListener('pointerdown', onPointerDown, { capture: true });
  }, []);
  return (
    // Không cho giữ bong bóng mở bằng cách rê chuột vào nó: rời phần tử là ẩn.
    <Tooltip
      disableHoverablePopup
      actionsRef={actions}
      onOpenChange={(open) => {
        if (open) live.current = true;
      }}
      onOpenChangeComplete={(open) => {
        if (!open) live.current = false;
      }}
    >
      <TooltipTrigger delay={DELAY_MS} render={<div ref={ignoreLeaveDuringViewTransition} />}>
        {cloneElement(children, { 'aria-describedby': hintId })}
        <span id={hintId} className="sr-only">
          {hint}
        </span>
      </TooltipTrigger>
      <TooltipContent side={side} aria-hidden="true">
        {hint}
      </TooltipContent>
    </Tooltip>
  );
}
