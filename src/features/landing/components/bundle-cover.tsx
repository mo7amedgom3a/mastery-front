import { BookOpen, GraduationCap, Layers, Sparkles, Video, type LucideIcon } from "lucide-react";

import type { BundleCardVM, BundleMemberKind } from "@/features/bundle-detail/model/types";
import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/format";

const KIND_ICON: Record<BundleMemberKind, LucideIcon> = {
  diploma: GraduationCap,
  course: BookOpen,
  consultation: Video,
  package: Layers,
  other: Sparkles,
};

/**
 * One gradient per bundle, cycled by its place in the full line-up (not the filtered rail), so a
 * bundle keeps its colours whichever chip is on and neighbours never match. Light brand colours
 * only: the cover's text is ink. Literal class strings, so Tailwind generates them.
 */
const GRADIENTS = [
  "bg-linear-to-br from-sky to-lilac",
  "bg-linear-to-br from-yellow to-coral",
  "bg-linear-to-br from-teal to-green",
  "bg-linear-to-br from-lilac to-pink",
  "bg-linear-to-br from-green to-sky",
  "bg-linear-to-br from-coral to-yellow",
  "bg-linear-to-br from-cream to-teal",
  "bg-linear-to-br from-pink to-yellow",
] as const;

/** Member rows that fit the 16:10 frame at the rail's narrowest card. */
const MAX_ROWS = 2;
const MORE_FORMS = { one: "عنصر آخر", two: "عنصران آخران", few: "عناصر أخرى", many: "عنصراً آخر" };

/**
 * A bundle card's artwork, drawn from its contents instead of an uploaded cover: what kinds it
 * holds ("دبلوم واحد · 3 دورات"), then the first members by name. Decorative for assistive tech:
 * the card's title and meta row already say the same in text.
 */
export function BundleCover({
  bundle,
  tone,
}: {
  bundle: Pick<BundleCardVM, "composition" | "members" | "access">;
  /** The bundle's position in the full line-up; picks its gradient. */
  tone: number;
}) {
  const rows = bundle.members.slice(0, MAX_ROWS);
  const more = bundle.members.length - rows.length;
  return (
    <div
      aria-hidden="true"
      className={cn("absolute inset-0 flex flex-col gap-2.5 overflow-hidden p-4 text-ink", GRADIENTS[tone % GRADIENTS.length])}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs font-bold text-white">
          <Layers className="size-3.5 fill-none" strokeWidth={2} />
          حزمة ماستري
        </span>
        {bundle.access ? <span className="rounded-full bg-ink/10 px-3 py-1 text-xs font-bold">{bundle.access}</span> : null}
      </div>

      {bundle.composition.length > 0 ? (
        <p className="m-0 flex flex-wrap gap-x-3 gap-y-0.5 text-base leading-6 font-bold">
          {bundle.composition.map((part) => {
            const Icon = KIND_ICON[part.kind];
            return (
              <span key={part.kind} className="inline-flex items-center gap-1.5">
                <Icon className="size-5 shrink-0 fill-none" strokeWidth={2} />
                {part.label}
              </span>
            );
          })}
        </p>
      ) : null}

      {rows.length > 0 ? (
        <ul className="m-0 mt-auto flex list-none flex-col gap-1 p-0 text-sm leading-6">
          {rows.map((member, index) => {
            const Icon = KIND_ICON[member.kind];
            return (
              <li key={`${index}-${member.title}`} className="flex min-w-0 items-center gap-2 rounded-lg bg-white/55 px-2.5 py-1">
                <Icon className="size-4 shrink-0 fill-none" strokeWidth={2} />
                <span className="truncate">{member.title}</span>
              </li>
            );
          })}
          {more > 0 ? <li className="px-2.5 text-xs font-bold">+ {formatCount(more, MORE_FORMS)}</li> : null}
        </ul>
      ) : null}
    </div>
  );
}
