"use client";

import { Check, ListChecks, ShieldAlert, Target, TriangleAlert, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

import type { LiveBlock } from "../../../api";
import { useKit } from "./runtime";

type Look = "goals" | "constraints" | "plain";
type Item = { id: string; text: unknown; done?: boolean };

const LOOKS: Record<Look, { icon: LucideIcon; card: string; chip: string; hint: { ar: string; en: string }; title: { ar: string; en: string } }> = {
  goals: {
    icon: Target,
    card: "border-accent/40 bg-accent/5",
    chip: "bg-accent/15 text-accent",
    hint: { ar: "ما عليك تحقيقه في هذا المختبر", en: "What you need to achieve in this lab" },
    title: { ar: "أهدافك", en: "Your goals" },
  },
  constraints: {
    icon: ShieldAlert,
    card: "border-yellow/60 bg-yellow/10",
    chip: "bg-yellow/25 text-fg",
    hint: { ar: "حدود تلتزم بها أثناء العمل", en: "Limits to respect while you work" },
    title: { ar: "قيودك", en: "Your constraints" },
  },
  plain: {
    icon: ListChecks,
    card: "border-line bg-surface",
    chip: "bg-surface-alt text-fg-muted",
    hint: { ar: "", en: "" },
    title: { ar: "قائمة", en: "List" },
  },
};

/** Lists saved before the `style` setting existed carry one of the standard titles. */
const BY_TITLE: Record<string, Look> = { "أهدافك": "goals", "your goals": "goals", "قيودك": "constraints", "your constraints": "constraints" };

function lookOf(style: unknown, title: string): Look {
  if (style === "goals" || style === "constraints") return style;
  return BY_TITLE[title.trim().toLowerCase()] ?? "plain";
}

/**
 * The `checklist` block: goals, constraints or a plain list the learner reads. Nothing here can be
 * ticked, so nothing looks like a checkbox: goals are numbered, constraints carry a warning mark,
 * and an item the author marked as done shows a green tick.
 */
export function BriefListBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props ?? {};
  const items = ((props.items ?? []) as Item[]).filter((item) => kit.text(item.text));
  const title = kit.text(props.title);
  const look = lookOf(props.style, title);
  const { icon: Icon, card, chip, hint } = LOOKS[look];
  const List = look === "goals" ? "ol" : "ul";
  return (
    <section className={cn("flex h-full min-w-0 flex-col gap-4 rounded-panel border p-5 text-fg md:p-6", card)}>
      <header className="flex items-center gap-3">
        <span aria-hidden className={cn("inline-grid size-10 shrink-0 place-items-center rounded-full", chip)}>
          <Icon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col">
          <h3 className="m-0 text-[17px] leading-7 font-bold">{title || LOOKS[look].title[kit.locale]}</h3>
          {hint[kit.locale] ? <p className="m-0 text-[13px] leading-5 text-fg-muted">{hint[kit.locale]}</p> : null}
        </div>
      </header>
      <List className="m-0 flex list-none flex-col gap-3 p-0">
        {items.map((item, index) => (
          <li key={item.id || index} className="flex items-start gap-3 text-sm leading-7">
            <Marker look={look} done={Boolean(item.done)} number={index + 1} />
            <span className="min-w-0">{kit.text(item.text)}</span>
          </li>
        ))}
      </List>
    </section>
  );
}

function Marker({ look, done, number }: { look: Look; done: boolean; number: number }) {
  const base = "mt-0.5 inline-grid size-6 shrink-0 place-items-center rounded-full";
  if (done) {
    return (
      <span className={cn(base, "bg-green/20 text-green")}>
        <Check aria-hidden className="size-3.5" strokeWidth={3} />
        <span className="sr-only">✓</span>
      </span>
    );
  }
  if (look === "goals") return <span aria-hidden className={cn(base, "bg-accent text-xs font-bold text-on-accent")}>{number}</span>;
  if (look === "constraints") {
    return (
      <span aria-hidden className={cn(base, "bg-yellow/30 text-fg")}>
        <TriangleAlert className="size-3.5" />
      </span>
    );
  }
  return (
    <span aria-hidden className="mt-0.5 inline-grid size-6 shrink-0 place-items-center">
      <span className="size-1.5 rounded-full bg-accent" />
    </span>
  );
}
