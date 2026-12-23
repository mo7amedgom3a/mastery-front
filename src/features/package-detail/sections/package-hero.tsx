import { BookOpen, CalendarCheck, ChevronLeft, Clock, Layers, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { AppLink } from "@/components/ui/app-link";
import { PACKAGES_LISTED } from "@/config/catalog";
import { routes } from "@/config/routes";
import { AskAdvisorBlock } from "@/features/advisor/components/ask-advisor-block";
import { TrainerStrip } from "@/features/product-detail/components/trainer-strip";

import { packageFacts, type PackageFactKey } from "../model/facts";
import type { PackageDetailVM } from "../model/types";

const factIcon: Record<PackageFactKey, LucideIcon> = {
  items: Layers,
  duration: Clock,
  lessons: BookOpen,
  access: CalendarCheck,
};

/**
 * Package hero, in the course page's visual language: breadcrumb, title, summary, the headline facts
 * as tiles, and share. The trainers of every included course straddle its bottom edge as an
 * overlapping avatar strip. Server-rendered; the H1 is the LCP element.
 */
export function PackageHero({ product, share }: { product: PackageDetailVM; share?: ReactNode }) {
  const facts = packageFacts(product);

  return (
    <>
      <section aria-labelledby="product-title" className="bg-surface-alt text-fg">
        <div className={product.trainers.length > 0 ? "ma-container pt-8 pb-24 md:pt-12 md:pb-28" : "ma-container pt-8 pb-16 md:pt-12 md:pb-20"}>
          <nav aria-label="مسار التصفح">
            <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-sm text-fg-muted">
              <li>
                <AppLink href={routes.home} className="text-fg-muted no-underline hover:text-fg">
                  الرئيسية
                </AppLink>
              </li>
              <li aria-hidden="true">
                <ChevronLeft className="size-4" />
              </li>
              <li>
                <AppLink href={PACKAGES_LISTED ? routes.packages : routes.search} className="text-fg-muted no-underline hover:text-fg">
                  {PACKAGES_LISTED ? "الباقات" : "البرامج"}
                </AppLink>
              </li>
              <li aria-hidden="true">
                <ChevronLeft className="size-4" />
              </li>
              <li aria-current="page" className="line-clamp-1 max-w-[40ch] text-fg">
                {product.title}
              </li>
            </ol>
          </nav>

          <div className="mt-8 flex max-w-[56rem] flex-col items-start md:mt-12">
            <div className="ma-cluster gap-2">
              <span className="ma-tag ma-tag--green">باقة</span>
              {product.savings ? (
                <span className="ma-tag ma-tag--soft">وفّر {product.savings.percent}٪</span>
              ) : null}
            </div>
            {/* Share sits beside the title (below it on phones), where the decision to share is made. */}
            <div className="mt-6 flex w-full flex-col items-start gap-4 sm:flex-row sm:justify-between sm:gap-8">
              <h1
                id="product-title"
                className="m-0 text-[clamp(2rem,1.3rem+2.8vw,3.5rem)] leading-[1.35] font-bold text-balance"
              >
                {product.title}
              </h1>
              {share ? <div className="sm:mt-3">{share}</div> : null}
            </div>
            {product.summary ? (
              <p className="m-0 mt-6 max-w-[44rem] text-lg leading-8 text-fg-muted text-pretty">{product.summary}</p>
            ) : null}
            <ul aria-label="تفاصيل الباقة" className="m-0 mt-10 flex list-none flex-wrap gap-3 p-0">
              {facts.map(({ key, label }) => {
                const Icon = factIcon[key];
                return (
                  <li key={key} className="flex items-center gap-3 rounded-panel border border-line bg-surface px-4 py-3">
                    <Icon aria-hidden="true" className="size-6 shrink-0 text-accent" />
                    <span className="text-lg font-bold md:text-xl">{label}</span>
                  </li>
                );
              })}
            </ul>
            <AskAdvisorBlock type="package" slug={`package-${product.id}`} title={product.title} className="mt-8" />
          </div>
        </div>
      </section>

      <TrainerStrip trainers={product.trainers} label="مدربو الباقة" />
    </>
  );
}
