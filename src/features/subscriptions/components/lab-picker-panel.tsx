"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, FlaskConical, Info } from "lucide-react";
import { useState } from "react";

import { AppLink } from "@/components/ui/app-link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { ApiError } from "@/lib/api/client";
import { replaceMyLab, selectMyLab, subscriptionKeys, subscriptionQueries, type MyLabOption } from "@/lib/api/subscriptions";

/** The API answers in English; the learner reads Arabic. Unknown messages fall back to a generic line. */
const LAB_ERRORS: [RegExp, string][] = [
  [/selection limit reached/i, "استخدمت كل اختيارات المختبرات في اشتراكك."],
  [/already started/i, "لا يمكن استبدال هذا المختبر لأنك بدأت التدرّب عليه."],
  [/already included/i, "هذا المختبر مشمول في اشتراكك بالفعل."],
  [/already selected|already in your subscription/i, "هذا المختبر ضمن اختياراتك بالفعل."],
  [/owner picks/i, "مالك اشتراك الشركة يختار المعامل للفريق."],
  [/does not let you pick/i, "هذا الاشتراك لا يتيح اختيار المختبرات."],
  [/not one of your active picks/i, "المختبر المراد استبداله ليس ضمن اختياراتك الحالية."],
  [/not in your plan's selectable|not available/i, "هذا المختبر غير متاح للاختيار في خطتك."],
  [/different lab/i, "اختر مختبراً مختلفاً."],
];

function labErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    const detail = typeof error.details.detail === "string" ? error.details.detail : "";
    const match = LAB_ERRORS.find(([pattern]) => pattern.test(detail));
    if (match) return match[1];
    if (error.status === 409) return "تعذّر تنفيذ الاختيار: تحقّق من رصيد اختياراتك وحاول مجدداً.";
  }
  return "تعذّر إتمام العملية. حاول مجدداً.";
}

function LabLine({ lab }: { lab: Pick<MyLabOption, "slug" | "title" | "minutes" | "category_name"> }) {
  return (
    <span className="flex min-w-0 flex-col">
      <AppLink href={routes.lab(lab.slug)} className="font-bold">
        {lab.title}
      </AppLink>
      <span className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        {lab.category_name ? <span>{lab.category_name}</span> : null}
        {lab.minutes ? (
          <span className="inline-flex items-center gap-1">
            <Clock aria-hidden="true" className="size-3.5 fill-none" /> {lab.minutes} د
          </span>
        ) : null}
      </span>
    </span>
  );
}

/**
 * A subscription's interactive labs: the ones the plan includes, the subscriber's picks (swappable until
 * started) and the pool still open while picks remain. Company seat holders see the labs but the owner picks.
 * Renders nothing for plans without labs (or when the state can't be read).
 */
export function LabPickerPanel({ subscriptionId }: { subscriptionId: string }) {
  const queryClient = useQueryClient();
  const state = useQuery(subscriptionQueries.labs(subscriptionId));
  const [swap, setSwap] = useState<Record<string, string>>({});
  const update = (next: Awaited<ReturnType<typeof selectMyLab>>) => {
    queryClient.setQueryData(subscriptionKeys.labs(subscriptionId), next);
    // Lab access changed: the labs hub and lab pages re-read `access`.
    void queryClient.invalidateQueries({ queryKey: ["labs"] });
  };
  const select = useMutation({ mutationFn: (labId: string) => selectMyLab(subscriptionId, labId), onSuccess: update });
  const replace = useMutation({
    mutationFn: ({ selectionId, labId }: { selectionId: string; labId: string }) => replaceMyLab(subscriptionId, selectionId, labId),
    onSuccess: (next, { selectionId }) => {
      setSwap((prev) => ({ ...prev, [selectionId]: "" }));
      update(next);
    },
  });

  if (state.isPending) return <Skeleton className="h-32" />;
  if (!state.data || state.data.mode === "none") return null;
  const { mode, allowance, used, remaining, can_pick: canPick } = state.data;
  const included = state.data.included ?? [];
  const selections = state.data.selections ?? [];
  const available = state.data.available ?? [];
  const busy = select.isPending || replace.isPending;
  const error = select.error ?? replace.error;

  return (
    <section aria-labelledby={`labs-${subscriptionId}`} className="flex flex-col gap-4 rounded-panel border border-line p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={`labs-${subscriptionId}`} className="m-0 flex items-center gap-2 text-xl font-bold">
          <FlaskConical aria-hidden="true" className="size-5 fill-none text-accent" />
          المختبرات التفاعلية
        </h2>
        {mode === "custom" && allowance > 0 ? (
          <span className="ma-tag ma-tag--soft">
            اخترت {used} من {allowance} · متبقٍ {remaining}
          </span>
        ) : null}
      </div>

      {mode === "all" ? (
        <p className="m-0 leading-7 text-fg-muted">
          كل المختبرات التفاعلية المنشورة مفتوحة لك طوال مدة اشتراكك.{" "}
          <AppLink href={routes.labs} className="font-bold text-accent">
            تصفّح المختبرات
          </AppLink>
        </p>
      ) : null}

      {!canPick && mode === "custom" && allowance > 0 ? (
        <div className="ma-alert ma-alert--info" role="status">
          <Info aria-hidden="true" className="fill-none" />
          <div>
            <p className="ma-alert__text">مالك اشتراك الشركة يختار المعامل للفريق</p>
          </div>
        </div>
      ) : null}

      {included.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-base font-bold">مشمولة في خطتك</h3>
          <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2">
            {included.map((lab) => (
              <li key={lab.lab_id} className="rounded-panel border border-line p-3">
                <LabLine lab={lab} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {selections.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-base font-bold">{canPick ? "مختبراتك المختارة" : "المختبرات المختارة للفريق"}</h3>
          <ul className="m-0 grid list-none gap-3 p-0">
            {selections.map((selection) => (
              <li key={selection.selection_id} className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-line p-4">
                {selection.lab_slug ? (
                  <AppLink href={routes.lab(selection.lab_slug)} className="font-bold">
                    {selection.lab_title ?? selection.lab_slug}
                  </AppLink>
                ) : (
                  <span className="font-bold">{selection.lab_title}</span>
                )}
                {canPick && selection.can_replace && available.length > 0 ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <select
                      className="ma-input min-h-11 w-auto"
                      aria-label={`استبدال ${selection.lab_title ?? ""}`}
                      value={swap[selection.selection_id] ?? ""}
                      onChange={(event) => setSwap((prev) => ({ ...prev, [selection.selection_id]: event.target.value }))}
                    >
                      <option value="">استبدل بمختبر آخر…</option>
                      {available.map((lab) => (
                        <option key={lab.lab_id} value={lab.lab_id}>
                          {lab.title}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="soft"
                      disabled={!swap[selection.selection_id] || busy}
                      onClick={() => replace.mutate({ selectionId: selection.selection_id, labId: swap[selection.selection_id]! })}
                    >
                      استبدال
                    </Button>
                  </span>
                ) : (
                  <span className="text-sm text-fg-muted">{selection.can_replace ? "" : "بدأت التدرّب"}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {canPick && remaining > 0 && available.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-base font-bold">اختر مختبراً</h3>
          <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2">
            {available.map((lab) => (
              <li key={lab.lab_id} className="flex items-center justify-between gap-3 rounded-panel border border-line p-3">
                <LabLine lab={lab} />
                <Button size="sm" variant="primary" disabled={busy} onClick={() => select.mutate(lab.lab_id)}>
                  اختيار
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {canPick && mode === "custom" && remaining > 0 && available.length === 0 ? (
        <p className="m-0 text-sm text-fg-muted">لا توجد مختبرات منشورة متاحة للاختيار حالياً.</p>
      ) : null}

      {error ? (
        <p className="m-0 text-sm text-danger" role="alert">
          {labErrorText(error)}
        </p>
      ) : null}
    </section>
  );
}
