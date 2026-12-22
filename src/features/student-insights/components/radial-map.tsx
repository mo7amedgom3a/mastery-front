"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { brandBg, type BrandColor } from "@/components/ui/brand-colors";
import { kitColor } from "@/components/ui/chart";
import { cn } from "@/lib/cn";

export type RadialNode = {
  id: string;
  /** What the node shows; keep it short (two lines at most). */
  label: ReactNode;
  /** Accessible name of the node's button when `label` is not plain text. */
  ariaLabel?: string;
  /** 0–1: how strong the branch is drawn (e.g. a skill's coverage). Default 0.5. */
  weight?: number;
};

/**
 * A mind map: a centre with one branch per node that draws itself in, nodes that pop out and open on
 * click. Wide screens get the radial layout, phones a branching tree. Branches are drawn in real
 * pixels (a stretched viewBox would break the draw-in's dash lengths).
 */
export function RadialMap({
  centre,
  color,
  nodes,
  selectedId,
  onSelect,
  className,
}: {
  centre: ReactNode;
  color: BrandColor;
  nodes: RadialNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 560, height: 300 });
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const { width, height } = size;
  // Fewer nodes need less room: two sit side by side, four fit a shorter ring.
  const boxHeight = nodes.length <= 2 ? 200 : nodes.length <= 4 ? 300 : 380;
  const placed = nodes.map((node, index) => {
    // One node sits on top; two face each other; more go round the clock from the top.
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(nodes.length, 1) + (nodes.length === 2 ? Math.PI / 2 : 0);
    const x = 50 + 34 * Math.cos(angle);
    const y = 50 + 37 * Math.sin(angle);
    const [px, py, mx, my] = [(x / 100) * width, (y / 100) * height, width / 2, height / 2];
    // A slight bend so the branches read as a hand-drawn map, not spokes.
    const cx = mx + (px - mx) * 0.5 - (py - my) * 0.25;
    const cy = my + (py - my) * 0.5 + (px - mx) * 0.25;
    return { node, x, y, path: `M${mx} ${my} Q${cx} ${cy} ${px} ${py}` };
  });

  const button = (node: RadialNode, index: number, extra?: string) => {
    const on = selectedId === node.id;
    return (
      <motion.button
        type="button"
        aria-expanded={on}
        aria-label={node.ariaLabel}
        onClick={() => onSelect(node.id)}
        initial={reduce ? false : { opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        whileHover={reduce ? undefined : { scale: 1.06 }}
        whileTap={reduce ? undefined : { scale: 0.97 }}
        transition={{ delay: reduce ? 0 : 0.35 + index * 0.08, type: "spring", stiffness: 260, damping: 20 }}
        className={cn(
          "cursor-pointer rounded-ctl border px-3 py-2 text-start font-[inherit] text-[13px] leading-5 font-semibold",
          on ? cn(brandBg[color], "border-ink text-ink ring-2 ring-ink/20") : "border-line bg-surface text-fg hover:border-line-strong",
          extra,
        )}
      >
        {node.label}
      </motion.button>
    );
  };

  return (
    <div className={className}>
      {/* Wide screens: the radial map. */}
      <div ref={box} className="relative hidden sm:block" style={{ height: boxHeight }}>
        <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 size-full overflow-visible">
          {placed.map(({ node, path }, index) => {
            const on = selectedId === node.id;
            const weight = Math.max(0, Math.min(1, node.weight ?? 0.5));
            return (
              <motion.path
                key={node.id}
                d={path}
                fill="none"
                stroke={kitColor(color)}
                strokeWidth={on ? 4.5 : 1.5 + weight * 3}
                strokeOpacity={on ? 1 : 0.45 + weight * 0.55}
                strokeLinecap="round"
                initial={reduce ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ delay: reduce ? 0 : 0.15 + index * 0.08, duration: 0.6, ease: "easeOut" }}
              />
            );
          })}
        </svg>
        <div className="absolute start-1/2 top-1/2 -translate-y-1/2 ltr:-translate-x-1/2 rtl:translate-x-1/2">
          {!reduce ? (
            <motion.span
              aria-hidden="true"
              className={cn("absolute inset-0 rounded-full", brandBg[color])}
              animate={{ scale: [1, 1.35, 1], opacity: [0.5, 0, 0.5] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
            />
          ) : null}
          <span className={cn("relative grid size-20 place-items-center rounded-full border-2 border-ink p-1 text-center text-sm leading-5 font-bold text-ink", brandBg[color])}>
            {centre}
          </span>
        </div>
        {placed.map(({ node, x, y }, index) => (
          <div key={node.id} className="absolute w-max max-w-[10rem] -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
            {button(node, index)}
          </div>
        ))}
      </div>

      {/* Phones: the same map as a branching tree. */}
      <div className="flex flex-col items-start sm:hidden">
        <span className={cn("rounded-full border-2 border-ink px-4 py-1.5 text-sm font-bold text-ink", brandBg[color])}>{centre}</span>
        <ul className="m-0 ms-5 flex list-none flex-col gap-2 border-s-2 border-line-strong py-2 ps-0">
          {nodes.map((node, index) => (
            <li key={node.id} className="flex items-center">
              <span aria-hidden="true" className="h-0.5 w-4 shrink-0 bg-line-strong" />
              {button(node, index, "max-w-[16rem]")}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
