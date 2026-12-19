import { BookOpen, Flag, FlaskConical, GraduationCap, Layers, MessagesSquare, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

import { STEP_KIND_LABELS } from "../model/labels";

export const STEP_KIND_ICONS: Record<string, LucideIcon> = {
  course: BookOpen,
  live_diploma: GraduationCap,
  package: Layers,
  lab: FlaskConical,
  consultation: MessagesSquare,
  milestone: Flag,
};

/** The step's type as an icon; the label is for screen readers (and the legend explains them). */
export function StepTypeIcon({ kind, className, labelled = true }: { kind: string; className?: string; labelled?: boolean }) {
  const Icon = STEP_KIND_ICONS[kind] ?? BookOpen;
  return (
    <span className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-surface-alt text-accent", className)}>
      <Icon aria-hidden="true" className="size-4 fill-none" />
      {labelled ? <span className="sr-only">{STEP_KIND_LABELS[kind] ?? kind}</span> : null}
    </span>
  );
}

/** What the icons mean, for the kinds this path actually has. */
export function StepLegend({ kinds, className }: { kinds: readonly string[]; className?: string }) {
  const shown = Object.keys(STEP_KIND_ICONS).filter((kind) => kinds.includes(kind));
  if (shown.length < 2) return null;
  return (
    <ul aria-label="دليل الرموز" className={cn("m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-fg-muted", className)}>
      {shown.map((kind) => {
        const Icon = STEP_KIND_ICONS[kind];
        return (
          <li key={kind} className="flex items-center gap-1.5">
            <Icon aria-hidden="true" className="size-3.5 fill-none text-accent" />
            {STEP_KIND_LABELS[kind]}
          </li>
        );
      })}
    </ul>
  );
}
