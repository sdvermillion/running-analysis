"use client";

import { useSyncExternalStore } from "react";
import { THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "./themeScript";

export type Theme = "light" | "dark";

export { THEME_STORAGE_KEY, THEME_INIT_SCRIPT };

function current(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function setTheme(next: Theme) {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(next);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next); // browser only, never uploaded
  } catch {
    // Private mode or quota: the choice just lasts for this visit.
  }
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current, () => "light");
}
