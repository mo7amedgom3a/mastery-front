import { Check, X } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";

import type { PlanCoverageVM, PlanVM } from "../model/plans";

/** The lines a plan opens (fully, or up to a number), then the ones it does not. */
export function splitCoverage(coverage: readonly PlanCoverageVM[]) {
  return {
    opens: coverage.filter((item) => item.status !== "not_included"),
    closed: coverage.filter((item) => item.status === "not_included"),
  };
}

function CoverageLines({ items, open }: { items: readonly PlanCoverageVM[]; open: boolean }) {
  const Icon = open ? Check : X;
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {items.map((item) => (
        <li key={item.key} className="flex items-start gap-3 leading-7">
          <Icon aria-hidden="true" className={open ? "mt-1.5 size-4 shrink-0 fill-none text-accent" : "mt-1.5 size-4 shrink-0 fill-none text-fg-muted"} />
          <span>
            <strong className="font-bold">{item.label}</strong>
            <span className="block text-sm text-fg-muted">{item.note}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** "ماذا يفتح لك" and "غير مشمول" for one plan, in plain words. Renders nothing when the plan has no coverage. */
export function PlanCoverage({ plan, headingLevel = "h3" }: { plan: Pick<PlanVM, "coverage">; headingLevel?: "h2" | "h3" | "h4" }) {
  const { opens, closed } = splitCoverage(plan.coverage);
  if (opens.length === 0 && closed.length === 0) return null;
  const Heading = headingLevel;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {opens.length > 0 ? (
        <div className="flex flex-col gap-3">
          <Heading className="m-0 text-base font-bold">يفتح لك</Heading>
          <CoverageLines items={opens} open />
        </div>
      ) : null}
      {closed.length > 0 ? (
        <div className="flex flex-col gap-3">
          <Heading className="m-0 text-base font-bold">غير مشمول في الاشتراك</Heading>
          <CoverageLines items={closed} open={false} />
        </div>
      ) : null}
    </div>
  );
}

type PlanGroup = { key: string; title: string; summary: string | null; plans: PlanVM[] };

/** Monthly and yearly billing of the same plan are one entry: what they open is the same. */
function groupPlans(plans: readonly PlanVM[]): PlanGroup[] {
  const groups = new Map<string, PlanGroup>();
  for (const plan of plans) {
    if (plan.coverage.length === 0) continue;
    const key = `${plan.title}|${plan.planType}`;
    const group = groups.get(key) ?? { key, title: plan.title, summary: plan.subtitle ?? plan.summary, plans: [] };
    group.plans.push(plan);
    groups.set(key, group);
  }
  // The plan that opens the most comes first.
  const rank = { full_library: 0, standard: 1, choose_x: 2 } as const;
  return [...groups.values()].toSorted((a, b) => rank[a.plans[0].planType] - rank[b.plans[0].planType]);
}

function priceLine(plans: readonly PlanVM[]): string {
  return plans
    .toSorted((a, b) => (a.interval === b.interval ? a.amount - b.amount : a.interval === "month" ? -1 : 1))
    .map((plan) => `${plan.price} ${plan.interval === "year" ? "سنوياً" : "شهرياً"}`)
    .join(" أو ");
}

/**
 * `/subscriptions`: each plan in plain words — its price, what it opens and what it does not — so a visitor
 * does not have to work it out from the cards ("does it open the whole site?", "is the diploma included?").
 */
export function PlanCoverageSection({ plans }: { plans: readonly PlanVM[] }) {
  const groups = groupPlans(plans);
  if (groups.length === 0) return null;
  return (
    <section id="what-you-get" aria-labelledby="what-you-get-title" className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h2 id="what-you-get-title" className="m-0 text-2xl font-bold md:text-3xl">
          ماذا تفتح لك كل باقة؟
        </h2>
        <p className="m-0 max-w-[65ch] text-fg-muted">
          الاشتراك يفتح البرامج المسجلة التي تشاهدها في أي وقت. البرامج المباشرة والاستشارات تُشترى منفردة.
        </p>
      </header>
      <div className={groups.length > 1 ? "grid gap-6 lg:grid-cols-2" : "grid gap-6"}>
        {groups.map((group) => (
          <article key={group.key} aria-labelledby={`coverage-${group.plans[0].id}`} className="flex flex-col gap-5 rounded-panel border border-line p-6">
            <div className="flex flex-col gap-1">
              <h3 id={`coverage-${group.plans[0].id}`} className="m-0 text-xl font-bold">
                {group.title}
              </h3>
              <p className="m-0 font-bold text-accent">
                <span dir="auto">{priceLine(group.plans)}</span>
              </p>
              {group.summary ? <p className="m-0 leading-7 text-fg-muted">{group.summary}</p> : null}
            </div>
            <PlanCoverage plan={group.plans[0]} headingLevel="h4" />
            <div className="mt-auto flex flex-wrap gap-3">
              {group.plans
                .toSorted((a, b) => (a.interval === "month" ? -1 : 1) - (b.interval === "month" ? -1 : 1))
                .map((plan) => (
                  <AppLink key={plan.id} href={plan.href} className="ma-btn ma-btn--soft ma-btn--sm min-h-11">
                    {group.plans.length > 1 ? `تفاصيل الاشتراك ${plan.interval === "year" ? "السنوي" : "الشهري"}` : "تفاصيل الباقة"}
                  </AppLink>
                ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
