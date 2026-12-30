import type { CSSProperties } from "react";

import { cn } from "@/lib/cn";

/** A long programme name goes on two lines, split at the space nearest its middle, so it stays large. */
function toLines(text: string): string[] {
  if (text.length <= 20) return [text];
  const middle = text.length / 2;
  const spaces = [...text.matchAll(/\s+/g)].map((match) => match.index);
  if (spaces.length === 0) return [text];
  const at = spaces.reduce((best, index) => (Math.abs(index - middle) < Math.abs(best - middle) ? index : best));
  return [text.slice(0, at), text.slice(at).trim()];
}

/**
 * An oversized outlined English word running up the left edge of a section, as on the brochure's pages
 * (`live-stage.css`). It stays in view while its section is read. Decoration only: hidden from screen readers
 * and on phones. The parent section needs `relative isolate`. `hero` is the larger cover size; `block` is for
 * the standard page's main column.
 */
export function OutlineWord({ text, variant = "section" }: { text: string | null | undefined; variant?: "section" | "hero" | "block" }) {
  if (!text) return null;
  const lines = toLines(text);
  const longest = Math.max(6, ...lines.map((line) => line.length));
  return (
    <span aria-hidden="true" data-outline-rail className={cn("live-rail", variant !== "section" && `live-rail--${variant}`)}>
      <span className="live-rail__pin">
        <span data-outline-word dir="ltr" lang="en" data-lines={lines.length} className="live-outline" style={{ "--len": longest } as CSSProperties}>
          {lines.join("\n")}
        </span>
      </span>
    </span>
  );
}
