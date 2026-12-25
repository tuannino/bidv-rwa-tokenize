"use client";

import { useSyncExternalStore } from "react";

const RAIL_KEY = "bidv-rail";

export const MENU_BUTTON_ID = "shell-menu-button";
const NARROW_QUERY = "(max-width: 1099px)";

const listeners = new Set<() => void>();
let drawerPath: string | null = null;
let railAnimated = false;
let media: MediaQueryList | null = null;

function emit() {
  for (const listener of listeners) listener();
}

function narrowMedia(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  media ??= window.matchMedia(NARROW_QUERY);
  return media;
}

function onStorage(event: StorageEvent) {
  if (event.key === RAIL_KEY) emit();
}

function onMediaChange() {
  if (!narrowMedia()?.matches) drawerPath = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener("storage", onStorage);
    narrowMedia()?.addEventListener("change", onMediaChange);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("storage", onStorage);
      narrowMedia()?.removeEventListener("change", onMediaChange);
    }
  };
}

function readRail(): boolean {
  try {
    return window.localStorage.getItem(RAIL_KEY) === "1";
  } catch {
    return false;
  }
}

export function setRail(collapsed: boolean) {
  railAnimated = true;
  try {
    window.localStorage.setItem(RAIL_KEY, collapsed ? "1" : "0");
  } catch {
  }
  emit();
}

export function openDrawer(pathname: string) {
  drawerPath = pathname;
  emit();
}

export function closeDrawer() {
  if (drawerPath === null) return;
  drawerPath = null;
  emit();
}

const serverFalse = () => false;
const serverNull = () => null;

export function useRail(): boolean {
  return useSyncExternalStore(subscribe, readRail, serverFalse);
}

export function useRailAnimated(): boolean {
  return useSyncExternalStore(subscribe, () => railAnimated, serverFalse);
}

export function useDrawerPath(): string | null {
  return useSyncExternalStore(subscribe, () => drawerPath, serverNull);
}

export function useNarrow(): boolean {
  return useSyncExternalStore(subscribe, () => narrowMedia()?.matches ?? false, serverFalse);
}
