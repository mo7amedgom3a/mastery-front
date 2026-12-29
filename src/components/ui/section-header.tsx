import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

type SectionHeaderProps = {
  /** Id placed on the heading so the section can use `aria-labelledby`. */
  id: string;
  /** No longer shown (minimal pass, Dec 2026): the title stands alone. Kept so call sites need no change. */
  label?: string;
  /** No longer shown; see `label`. */
  index?: string;
  title: ReactNode;
  lead?: ReactNode;
  /** Trailing action (e.g. "عرض الكل") aligned to the inline end of the title row. */
  action?: ReactNode;
  className?: string;
};

/** Kit `.ma-sechead` without its rule and running header: the section title with a coral accent, then the lead. */
export function SectionHeader({ id, title, lead, action, className }: SectionHeaderProps) {
  return (
    <header className={cn("ma-sechead", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-6">
        <h2 id={id} className="ma-sechead__title t-section mt-0 max-w-[22ch]">
          {title}
        </h2>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {lead ? <p className="ma-sechead__lead t-lead mt-6 md:mt-8 short:mt-4">{lead}</p> : null}
    </header>
  );
}
