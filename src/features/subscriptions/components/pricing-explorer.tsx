"use client";

import { Building2, FlaskConical } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { CardCarousel } from "@/components/motion/card-carousel";
import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";

import { apiRequest } from "@/lib/api/client";
import { listLabUnlockPlans } from "@/lib/api/subscriptions";
import { cn } from "@/lib/cn";

import type { Interval, PlanVM } from "../model/plans";
import { PlanCard } from "./plan-card";
import { SingleCourseCard } from "./single-course-card";

function Choice({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn("ma-btn ma-btn--sm min-h-11 gap-2", selected ? "ma-btn--secondary" : "ma-btn--soft")}
    >
      {children}
    </button>
  );
}

/** Best live yearly saving for an audience, for the "سنوياً" chip. */
function bestYearlySaving(plans: PlanVM[]): number {
  return plans.filter((p) => p.interval === "year" && p.offer).reduce((best, p) => Math.max(best, p.offer!.percent), 0);
}

type LabUnlock = { labTitle: string | null; planIds: Set<string> };

/**
 * `?lab=<slug>` (from a locked lab's paywall): the plans that open that lab, read in the browser.
 * Null without the param, while loading, or when the API fails (the page simply shows no highlight).
 */
function useLabUnlock(labSlug: string | null): LabUnlock | null {
  const [state, setState] = useState<{ slug: string; value: LabUnlock } | null>(null);
  useEffect(() => {
    if (!labSlug) return;
    let alive = true;
    void Promise.allSettled([
      listLabUnlockPlans(labSlug),
      apiRequest<{ card?: { title?: string } }>("GET", "/api/v1/labs/{slug}", { sameOrigin: true, path: { slug: labSlug } }),
    ]).then(([plans, lab]) => {
      if (!alive || plans.status === "rejected") return;
      const labTitle = lab.status === "fulfilled" ? lab.value.card?.title ?? null : null;
      setState({ slug: labSlug, value: { labTitle, planIds: new Set(plans.value.map((plan) => plan.plan_id)) } });
    });
    return () => {
      alive = false;
    };
  }, [labSlug]);
  return labSlug && state?.slug === labSlug ? state.value : null;
}

/**
 * Individual plans (B2C), monthly ↔ yearly, then the matching plan cards. Company plans are on the B2B
 * landing (`/business/b2b#plans`); the full comparison is `PlanComparisonSection`, below this on the page.
 * Reads `?lab=` and `?billing=` from the URL; `PlanPicker` is the same thing without them.
 */
export function PricingExplorer({ plans }: { plans: PlanVM[] }) {
  const params = useSearchParams();
  return <PlanPicker plans={plans} labSlug={params.get("lab")} billing={params.get("billing") === "month" ? "month" : null} />;
}

/**
 * The plan cards with the monthly ↔ yearly switch. Needs no request data, so a page can prerender it
 * (the landing page does); `labSlug` highlights the plans that open one lab.
 */
export function PlanPicker({
  plans,
  labSlug = null,
  billing = null,
  layout = "grid",
}: {
  plans: PlanVM[];
  labSlug?: string | null;
  billing?: Interval | null;
  /** `carousel`: one swipeable row (the landing page); `grid`: every card at once (the pricing page). */
  layout?: "grid" | "carousel";
}) {
  const individual = plans.filter((p) => p.audience === "individual");
  const intervals = new Set(individual.map((p) => p.interval));
  const unlock = useLabUnlock(labSlug);
  const unlocking = unlock ? individual.filter((p) => unlock.planIds.has(p.id)) : [];
  // Yearly first when it exists: that's where the offers are. Coming from a lab, the interval that has its plans.
  const [picked, setPicked] = useState<Interval | null>(billing);
  const unlockInterval: Interval | null = unlocking.some((p) => p.interval === "year") ? "year" : unlocking[0]?.interval ?? null;
  const interval: Interval = picked && intervals.has(picked) ? picked : unlockInterval ?? (intervals.has("year") ? "year" : "month");
  const visible = individual.filter((p) => p.interval === interval).toSorted((a, b) => a.amount - b.amount);
  const cardCount = visible.length + (unlocking.length > 0 ? 0 : 1);
  const saving = bestYearlySaving(individual);

  return (
    <div className="flex flex-col gap-10">
      {unlocking.length > 0 ? (
        <p role="status" className="m-0 flex flex-wrap items-center justify-center gap-2 rounded-panel border border-line-strong bg-surface-alt p-4 text-center font-bold">
          <FlaskConical aria-hidden="true" className="size-5 fill-none text-accent" />
          هذه الخطط تفتح {unlock?.labTitle ? `معمل «${unlock.labTitle}»` : "المعمل الذي اخترته"}
        </p>
      ) : null}
      {intervals.size > 1 ? (
        <ul aria-label="مدة الفوترة" className="m-0 flex list-none flex-wrap justify-center gap-2 p-0">
          <li>
            <Choice selected={interval === "month"} onSelect={() => setPicked("month")}>
              شهرياً
            </Choice>
          </li>
          <li>
            <Choice selected={interval === "year"} onSelect={() => setPicked("year")}>
              سنوياً
              {saving > 0 ? <span className="ma-tag ma-tag--coral">وفّر حتى {saving}٪</span> : null}
            </Choice>
          </li>
        </ul>
      ) : null}

      {visible.length === 0 ? (
        <p className="m-0 rounded-panel border border-line p-6 text-center text-fg-muted">
          لا توجد باقات متاحة هنا حالياً. تواصل معنا وسنقترح عليك ما يناسبك.
        </p>
      ) : layout === "carousel" ? (
        // Keyed by interval: switching billing starts the row again at its first card.
        <CardCarousel key={interval} label="باقات الاشتراك">
          {unlocking.length > 0 ? null : <SingleCourseCard />}
          {visible.map((plan) => (
            <PlanCard key={plan.id} plan={plan} highlighted={Boolean(unlock?.planIds.has(plan.id))} />
          ))}
        </CardCarousel>
      ) : (
        // One or two cards sit centred at a comfortable width instead of hugging one side (BUG-029).
        <div
          className={cn(
            "grid items-stretch gap-6",
            cardCount === 1 && "mx-auto w-full max-w-md",
            cardCount === 2 && "mx-auto w-full max-w-4xl md:grid-cols-2",
            cardCount >= 3 && "md:grid-cols-2 lg:grid-cols-3",
          )}
        >
          {unlocking.length > 0 ? null : <SingleCourseCard />}
          {visible.map((plan) => (
            <PlanCard key={plan.id} plan={plan} highlighted={Boolean(unlock?.planIds.has(plan.id))} />
          ))}
        </div>
      )}

      <p className="m-0 flex flex-wrap items-center justify-center gap-2 text-center text-fg-muted">
        <Building2 aria-hidden="true" className="size-4 fill-none" />
        تبحث عن اشتراك لفريقك؟
        <AppLink href={routes.businessB2b} className="font-bold text-accent">
          درّب فريقك مع ماستري الأعمال
        </AppLink>
      </p>
    </div>
  );
}
