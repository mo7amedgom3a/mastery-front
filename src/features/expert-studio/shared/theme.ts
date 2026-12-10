"use client";

import { useSyncExternalStore } from "react";

/**
 * Stand-in for the admin theme store: the storefront keeps the theme in `<html data-theme>` (see
 * `components/theme`). The editor follows it live.
 */
export type ThemeChoice = "light" | "dark";

function read(): ThemeChoice {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export function useThemeStore<T>(selector: (state: { theme: ThemeChoice }) => T): T {
  const theme = useSyncExternalStore(subscribe, read, () => "light" as ThemeChoice);
  return selector({ theme });
}

export function resolvedTheme(theme: ThemeChoice): ThemeChoice {
  return theme;
}
