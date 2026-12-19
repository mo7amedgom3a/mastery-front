import { cn } from "@/lib/cn";

import { PATH_UI_STATUS, pathUiStatus } from "../model/status";

const TONE_CLASS = {
  accent: "bg-accent text-on-accent",
  green: "bg-green/15 text-fg",
  coral: "bg-coral/10 text-coral",
  muted: "bg-surface-alt text-fg-muted",
  outline: "border border-line text-fg-muted",
} as const;

/** The path's status, in the one vocabulary every page uses. */
export function StatusChip({ status, className }: { status: string; className?: string }) {
  const { label, tone } = PATH_UI_STATUS[pathUiStatus(status)];
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs leading-5", TONE_CLASS[tone], className)}>{label}</span>;
}
