"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { LearningPath } from "@/lib/api/learning-paths";
import { formatCalendarDate, formatCount, formatMoney, formatNumber } from "@/lib/format";

import { HOUR_FORMS } from "../../model/labels";
import { MONTH_FORMS } from "../../model/path";
import { monthsToAfford, remainingCostInBudgetCurrency, reschedule } from "../../model/schedule";
import { Sheet } from "../../ui/sheet";
import { PlannerChat } from "../planner-chat";

const wholeMoney = (amount: number, currency: string) => formatMoney(Math.round(amount), currency).replace(/[.,]00(?=\D*$)/, "");

function Stepper({ label, value, display, onChange, step, min, max }: { label: string; value: number; display: string; onChange: (v: number) => void; step: number; min: number; max: number }) {
  const button = "grid size-10 cursor-pointer place-items-center rounded-full border border-line hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm text-fg-muted">{label}</span>
      <div role="group" aria-label={label} className="flex items-center justify-between gap-2 rounded-panel border border-line p-2">
        <button type="button" aria-label={`إنقاص ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} className={button}>
          <Minus aria-hidden="true" className="size-4" />
        </button>
        <output aria-live="polite" className="text-lg font-bold">
          <bdi dir="ltr">{display}</bdi>
        </output>
        <button type="button" aria-label={`زيادة ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} className={button}>
          <Plus aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}

/**
 * «تخصيص»: try another weekly pace and budget with a live sentence of what changes, then let the
 * planner re-plan at that pace (the chat opens right here).
 */
export function CustomizeSheet({ path, open, onClose, onPath }: { path: LearningPath; open: boolean; onClose: () => void; onPath: (path: LearningPath) => void }) {
  const [hours, setHours] = useState(path.weekly_hours ?? 3);
  const [budget, setBudget] = useState(path.budget?.monthly ?? 0);
  const [chat, setChat] = useState(false);
  const budgetCurrency = path.budget?.currency ?? path.currency_code;
  const budgetStep = Math.max(5, Math.round((path.budget?.monthly ?? 50) / 10 / 5) * 5);

  const finish = reschedule(path, hours).finish;
  const months = path.budget ? monthsToAfford(remainingCostInBudgetCurrency(path), budget) : null;
  const changed = hours !== (path.weekly_hours ?? 3) || (path.budget != null && budget !== path.budget.monthly);

  const parts: string[] = [];
  if (path.budget) parts.push(`بميزانية ${wholeMoney(budget, budgetCurrency)} شهريًا`);
  parts.push(`${formatCount(hours, HOUR_FORMS)} أسبوعيًا`);
  const draft = changed
    ? `أعد جدولة مساري: وقتي الأسبوعي ${formatCount(hours, HOUR_FORMS)}${path.budget ? `، وميزانيتي الشهرية ${wholeMoney(budget, budgetCurrency)}` : ""}.`
    : "";

  const close = () => {
    setChat(false);
    onClose();
  };

  return (
    <Sheet open={open} onClose={close} title="تخصيص المسار">
      {chat ? (
        <PlannerChat
          mode={path.status === "active" || path.status === "paused" ? "replan" : "build"}
          hasPath
          initialDraft={draft}
          onPath={(next) => {
            close();
            onPath(next);
          }}
          onClose={() => setChat(false)}
        />
      ) : (
        <div className="flex flex-col gap-5">
          <Stepper label="ساعات التعلّم أسبوعيًا" value={hours} step={0.5} min={1} max={40} onChange={setHours} display={formatNumber(hours)} />
          {path.budget ? (
            <Stepper
              label="الميزانية الشهرية"
              value={budget}
              step={budgetStep}
              min={0}
              max={Math.max(1000, path.budget.monthly * 5)}
              onChange={setBudget}
              display={wholeMoney(budget, budgetCurrency)}
            />
          ) : null}
          <p aria-live="polite" className="m-0 rounded-panel bg-(--fill-soft) p-4 leading-7">
            {parts.join(" و")}
            {finish ? (
              <>
                : تنتهي في <strong>{formatCalendarDate(finish)}</strong>
              </>
            ) : null}
            {months !== null && months > 0 ? <>، وتغطي ميزانيتك التكلفة خلال <strong>{formatCount(months, MONTH_FORMS)}</strong></> : null}.
          </p>
          <p className="m-0 text-xs leading-5 text-fg-muted">هذه معاينة فقط. لاعتماد الإيقاع الجديد يعيد المخطِّط جدولة المسار، وتبقى خطواتك المنجزة محسوبة.</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!changed} onClick={() => setChat(true)}>
              اعتمد بإعادة التخطيط
            </Button>
            <Button
              variant="ghost"
              disabled={!changed}
              onClick={() => {
                setHours(path.weekly_hours ?? 3);
                setBudget(path.budget?.monthly ?? 0);
              }}
            >
              إرجاع
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
