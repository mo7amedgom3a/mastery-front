import { CountUp } from "@/components/motion/count-up";

import type { StatVM } from "../model/types";

/**
 * The hero's foot: live counters from the insights API on the hero's own surface, with no rules or
 * boxes around them. Three across on phones (number above its label), one line each from tablets up.
 * Hidden if there are none.
 */
export function StatsSection({ stats }: { stats: StatVM[] }) {
  if (stats.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="stats-title" data-landing-surface="alt" className="bg-surface-alt">
      <div className="ma-container">
        <h2 id="stats-title" className="sr-only">
          ماستري بالأرقام
        </h2>
        <dl className="m-0 flex flex-wrap items-start justify-between gap-x-4 gap-y-5 pt-2 pb-8 md:justify-start md:gap-x-14 md:pb-10">
          {stats.map((stat) => (
            <div key={stat.key} className="flex min-w-0 flex-col gap-1.5 md:flex-row md:items-baseline md:gap-2 md:whitespace-nowrap">
              <dt className="order-2 text-xs leading-5 text-fg-muted sm:text-sm md:text-base">{stat.label}</dt>
              <dd className="order-1 m-0 text-2xl leading-none font-bold md:text-3xl">
                <CountUp value={stat.value} prefix="+" />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
