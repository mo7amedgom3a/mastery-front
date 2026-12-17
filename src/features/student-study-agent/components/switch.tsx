"use client";

import { cn } from "@/lib/cn";

/** On or off, with its name beside it. The knob moves towards the end of the line in either direction of writing. */
export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-ctl border-0 bg-transparent py-1.5 text-start font-[inherit] text-fg"
    >
      <span className="min-w-0">
        <span className="block text-sm leading-6 font-semibold">{label}</span>
        {hint ? <span className="block text-[13px] leading-5 text-fg-muted">{hint}</span> : null}
      </span>
      <span aria-hidden="true" className={cn("flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors", checked ? "bg-fg" : "bg-(--fill-soft-active)")}>
        <span className={cn("size-5 rounded-full bg-surface shadow-sm transition-transform motion-reduce:transition-none", checked && "ltr:translate-x-5 rtl:-translate-x-5")} />
      </span>
    </button>
  );
}
