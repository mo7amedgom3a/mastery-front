"use client";

import { ChevronDown, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { buttonClass } from "@/components/ui/button";
import type { PlannerItemKind } from "@/lib/api/planner";
import { cn } from "@/lib/cn";

import { SOURCE_META } from "../model/calendar";

export type AddChoice = PlannerItemKind | "plan";

/** What each kind is for, so «خطة تعلّم» and «وقت تعلّم» are not confused (BUG-065). */
export const ADD_CHOICES: readonly { kind: AddChoice; label: string; hint: string }[] = [
  { kind: "todo", label: "مهمة", hint: "شيء تنجزه في يوم محدد، وتشطبه عند الانتهاء." },
  { kind: "study", label: "وقت تعلّم", hint: "ساعة أو أكثر تحجزها في يوم واحد لتتعلّم فيها." },
  { kind: "note", label: "ملاحظة", hint: "فكرة أو تذكير تثبّته على يوم." },
  { kind: "plan", label: "خطة تعلّم", hint: "هدف على عدة أيام أو أسابيع، توزّع عليه المهام ووقت التعلّم." },
];

/** One «إضافة» button for every kind, plans included (BUG-064). */
export function AddMenu({ onChoose }: { onChoose: (kind: AddChoice) => void }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className={cn(buttonClass({ size: "sm" }), "gap-2")}
      >
        <Plus aria-hidden="true" className="size-4" />
        إضافة
        <ChevronDown aria-hidden="true" className={cn("size-4 fill-none transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <ul
          id={menuId}
          className="absolute end-0 top-full z-30 m-0 mt-2 flex w-[min(20rem,calc(100vw-2rem))] list-none flex-col gap-1 rounded-panel border border-line bg-surface p-2 shadow-lg"
        >
          {ADD_CHOICES.map((choice) => {
            const Icon = SOURCE_META[choice.kind].icon;
            return (
              <li key={choice.kind}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onChoose(choice.kind);
                  }}
                  className="flex w-full cursor-pointer items-start gap-3 rounded-ctl border-0 bg-transparent p-3 text-start font-[inherit] text-fg hover:bg-surface-alt focus-visible:bg-surface-alt"
                >
                  <span
                    aria-hidden="true"
                    className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full text-ink", SOURCE_META[choice.kind].swatch)}
                  >
                    <Icon className="size-4 fill-none" />
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium">{choice.label}</span>
                    <span className="text-sm leading-6 text-fg-muted">{choice.hint}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
