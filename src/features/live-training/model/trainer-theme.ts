import type { CSSProperties } from "react";

import type { LiveTrainingVM } from "./types";

/**
 * Trainer-owned card palettes for the `/live` stack: د. سهل مهدي's programmes wear burgundy,
 * د. ثابت حجازي's wear premium gold, and a programme both lead blends the two (burgundy first,
 * as the CTA colour). A training led by anyone else keeps its own `style` brand colour.
 *
 * Each palette is a set of CSS custom properties set on a card or on the whole detail page:
 * `--accent`/`--on-accent` re-colour everything the kit draws in the accent (primary buttons, icons,
 * numbers, the section-nav underline); `--theme-*` drive tags, accent text and the colour fields.
 * `--accent` is the UI tone (≥3:1 on the dark surface, white text ≥4.5:1 on it); `--theme-primary`
 * is the deeper brand tone used for fields and tags.
 */
export type LiveTheme = {
  key: "burgundy" | "gold" | "duo";
  /** Swatch for small dots (the hero schedule). */
  swatch: string;
  vars: CSSProperties;
};

const BURGUNDY = { primary: "#8c1d3a", ui: "#b8324f", onPrimary: "#ffffff", accent: "#f08da4", glow: "rgb(140 29 58 / 0.55)" };
const GOLD = { primary: "#d4af37", ui: "#d4af37", onPrimary: "#17161b", accent: "#e9cc7a", glow: "rgb(212 175 55 / 0.45)" };

const vars = (tone: typeof BURGUNDY, field: string, band: string, onField: string): CSSProperties =>
  ({
    "--accent": tone.ui,
    "--on-accent": tone.onPrimary,
    "--theme-primary": tone.primary,
    "--theme-on-primary": tone.onPrimary,
    "--theme-accent": tone.accent,
    "--theme-glow": tone.glow,
    "--theme-field": field,
    // A flatter field for full-width bands and headers, so `--theme-on-field` text reads on all of it.
    "--theme-band": band,
    "--theme-on-field": onField,
  }) as CSSProperties;

const THEMES: Record<LiveTheme["key"], LiveTheme> = {
  burgundy: {
    key: "burgundy",
    swatch: BURGUNDY.primary,
    vars: vars(BURGUNDY, "linear-gradient(165deg, #4a0c1c 0%, #8c1d3a 55%, #b23a58 100%)", "linear-gradient(135deg, #6e1530 0%, #8c1d3a 60%, #9e2645 100%)", "#ffffff"),
  },
  gold: {
    key: "gold",
    swatch: GOLD.primary,
    vars: vars(GOLD, "linear-gradient(165deg, #6e4f12 0%, #b8912c 45%, #f1d98e 100%)", "linear-gradient(135deg, #c9a13a 0%, #dcb64c 55%, #ecd07a 100%)", "#17161b"),
  },
  duo: {
    key: "duo",
    swatch: `linear-gradient(135deg, ${BURGUNDY.primary} 50%, ${GOLD.primary} 50%)`,
    vars: vars(BURGUNDY, "linear-gradient(120deg, #4a0c1c 0%, #8c1d3a 38%, #b8912c 68%, #f1d98e 100%)", "linear-gradient(120deg, #6e1530 0%, #8c1d3a 55%, #8a6a1c 100%)", "#ffffff"),
  },
};

/** Name fragments that identify each trainer in `trainerName` (it may list several, "·"-joined). */
const SAHL = "سهل";
const THABIT = "ثابت";

export function trainerTheme(training: Pick<LiveTrainingVM, "trainerName">): LiveTheme | null {
  const sahl = training.trainerName.includes(SAHL);
  const thabit = training.trainerName.includes(THABIT);
  if (sahl && thabit) return THEMES.duo;
  if (sahl) return THEMES.burgundy;
  if (thabit) return THEMES.gold;
  return null;
}
