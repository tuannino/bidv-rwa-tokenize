'use client';

import { cloneElement, useEffect, useId, useRef, type ReactElement } from 'react';
import type { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

function viewTransitionActive(): boolean {
  try {
    return document.documentElement.matches(':active-view-transition');
  } catch {
    return false;
  }
}

function ignoreLeaveDuringViewTransition(node: HTMLDivElement | null) {
  if (!node) return;
  const guard = (event: Event) => {
    if (viewTransitionActive()) event.stopImmediatePropagation();
  };
  node.addEventListener('mouseleave', guard, { capture: true });
  return () => node.removeEventListener('mouseleave', guard, { capture: true });
}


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
  const live = useRef(false);
  useEffect(() => {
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
