"use client";

import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { Button, buttonClass } from "@/components/ui/button";
import { PACKAGES_LISTED } from "@/config/catalog";
import { learningPathQueries, type LearningPath, type LearningPathStep } from "@/lib/api/learning-paths";
import { searchQueries } from "@/lib/api/search";
import { cn } from "@/lib/cn";
import { formatCount, formatNumber } from "@/lib/format";

import { HOUR_FORMS } from "../../model/labels";
import { money } from "../../ui/price-line";
import { Sheet } from "../../ui/sheet";
import { StepTypeIcon } from "../../ui/step-type-icon";

/** Where a picked product goes: a new step after `after` in `phase`, or in place of `replace`. */
export type PickTarget = { mode: "insert"; phase: number; after: LearningPathStep | null } | { mode: "swap"; replace: LearningPathStep };

type Pick = { productId: string; title: string };

const TYPES = [
  { key: "course", label: "دورات", types: ["course"] },
  { key: "diploma", label: "دبلومات", types: ["diploma", "live_diploma"] },
  PACKAGES_LISTED ? { key: "package", label: "باقات", types: ["package", "bundle"] } : { key: "package", label: "حزم", types: ["bundle"] },
  { key: "consultation", label: "استشارات", types: ["consultation"] },
] as const;

const KIND_OF: Record<string, string> = { diploma: "course", bundle: "package" };

function Row({ title, kind, hours, price, currency, owned, action, onPick, busy }: { title: string; kind: string; hours: number | null; price: number | null; currency: string; owned?: boolean; action: string; onPick: () => void; busy: boolean }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-3 last:border-0">
      <StepTypeIcon kind={KIND_OF[kind] ?? kind} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="leading-6 font-bold">{title}</span>
        <span className="text-xs text-fg-muted">
          {hours ? `${formatCount(Math.round(hours), HOUR_FORMS)} · ` : ""}
          {owned ? "مملوكة" : price ? money(price, currency) : "مجانية"}
        </span>
      </div>
      <Button size="sm" variant="soft" disabled={busy} onClick={onPick}>
        {action}
      </Button>
    </li>
  );
}

/**
 * The library, to add a step («أضف دورة هنا») or replace one («استبدال»). A swap first offers the
 * planner's alternatives to that step; the search covers the whole catalog.
 */
export function LibraryPicker({
  path,
  target,
  busy,
  onPick,
  onClose,
}: {
  path: LearningPath;
  target: PickTarget | null;
  busy: boolean;
  onPick: (pick: Pick) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number]["key"]>(target?.mode === "swap" && target.replace.kind === "consultation" ? "consultation" : "course");
  const deferred = useDeferredValue(query.trim());
  const inPath = new Set(path.steps.map((step) => step.product_id).filter(Boolean));
  const types = TYPES.find((item) => item.key === type)?.types ?? ["course"];

  const search = useQuery({
    ...searchQueries.results({ q: deferred || undefined, product_type: [...types], limit: 12 }),
    enabled: target !== null,
  });
  const swapStep = target?.mode === "swap" ? target.replace : null;
  const alternatives = useQuery({
    ...learningPathQueries.suggestions(path.path_id, { kind: swapStep?.kind === "consultation" ? "consultation" : "course", stepId: swapStep?.step_id, limit: 4 }),
    enabled: swapStep !== null,
  });

  const action = target?.mode === "swap" ? "استبدل بها" : "أضف";
  const title = target?.mode === "swap" ? `استبدال «${target.replace.title}»` : target ? `أضف إلى المرحلة ${formatNumber(target.phase)}` : "";
  // Only real, titled products the path does not have yet.
  const results = (search.data?.items ?? []).filter((item) => (item.result_type === "product" || item.product_type) && item.title?.trim() && !inPath.has(item.id));

  return (
    <Sheet open={target !== null} onClose={onClose} title={title}>
      <div className="flex flex-col gap-4">
        {swapStep ? (
          <section aria-labelledby="lp-alternatives" className="flex flex-col gap-1">
            <h3 id="lp-alternatives" className="m-0 text-sm font-bold">
              بدائل مقترحة
            </h3>
            {alternatives.isPending ? (
              <LoaderCircle aria-label="نبحث عن بدائل" className="size-5 animate-spin text-fg-muted" />
            ) : alternatives.data && alternatives.data.length > 0 ? (
              <ul className="m-0 list-none p-0">
                {alternatives.data.map((item) => (
                  <Row key={item.product_id} title={item.title} kind={item.kind} hours={item.hours} price={item.price} currency={item.currency_code} owned={item.owned} action={action} busy={busy} onPick={() => onPick({ productId: item.product_id, title: item.title })} />
                ))}
              </ul>
            ) : (
              <p className="m-0 text-sm text-fg-muted">لا بدائل مقترحة الآن. ابحث في المكتبة.</p>
            )}
          </section>
        ) : null}
        <label className="flex items-center gap-2 rounded-ctl border border-line px-3 focus-within:border-accent">
          <Search aria-hidden="true" className="size-4 fill-none text-fg-muted" />
          <span className="sr-only">ابحث في المكتبة</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث في المكتبة…"
            className="min-w-0 flex-1 border-0 bg-transparent py-2.5 outline-none"
          />
        </label>
        <div role="group" aria-label="نوع المنتج" className="flex flex-wrap gap-2">
          {TYPES.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={type === item.key}
              onClick={() => setType(item.key)}
              className={cn(buttonClass({ variant: type === item.key ? "secondary" : "soft", size: "sm" }))}
            >
              {item.label}
            </button>
          ))}
        </div>
        {search.isPending ? (
          <LoaderCircle aria-label="جارٍ البحث" className="size-5 animate-spin text-fg-muted" />
        ) : search.isError ? (
          <p role="alert" className="m-0 text-sm text-coral">
            تعذّر البحث الآن. حاول مجددًا.
          </p>
        ) : results.length === 0 ? (
          <p className="m-0 text-sm text-fg-muted">لا نتائج. جرّب كلمة أخرى.</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {results.map((item) => (
              <Row
                key={item.id}
                title={item.title ?? ""}
                kind={item.product_type ?? "course"}
                hours={item.duration_minutes ? item.duration_minutes / 60 : null}
                price={item.price_amount ? Number(item.price_amount) : null}
                currency={item.currency_code ?? path.currency_code}
                action={action}
                busy={busy}
                onPick={() => onPick({ productId: item.id, title: item.title ?? "" })}
              />
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
