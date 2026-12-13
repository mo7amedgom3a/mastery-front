import { clsx as cn } from "clsx";
import type { ComponentType, ReactNode } from "react";

type EmptyStateProps = {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
  title: string;
  children?: ReactNode;
  /** A ButtonLink or button for the next step. */
  action?: ReactNode;
  headingLevel?: "h2" | "h3";
  className?: string;
};

/** One empty-state design for every list: icon, title, a short explanation and an optional action.
    Matches the orders page (BUG-057, BUG-075, BUG-077). */
export function EmptyState({ icon: Icon, title, children, action, headingLevel = "h2", className }: EmptyStateProps) {
  const Heading = headingLevel;
  return (
    <div className={cn("flex flex-col items-start gap-4 rounded-panel border border-line p-6 md:p-10", className)}>
      <Icon aria-hidden="true" className="size-8 fill-none text-accent" />
      <Heading className="m-0 text-2xl font-bold">{title}</Heading>
      {children ? <div className="m-0 max-w-prose text-fg-muted">{children}</div> : null}
      {action}
    </div>
  );
}
