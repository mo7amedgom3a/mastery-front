import { BadgeCheck, CalendarClock, RefreshCcw } from "lucide-react";
import { Suspense } from "react";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { getSiteUrl } from "@/config/env";
import { routes } from "@/config/routes";
import { AskAdvisorBlock } from "@/features/advisor/components/ask-advisor-block";
import { SUBSCRIPTIONS_SLUG } from "@/features/advisor/model/product-focus";
import { JsonLd, breadcrumbList, faqPage, itemList, webPage } from "@/lib/seo/json-ld";

import type { PricingPageData, SubscriptionFaqVM } from "./api/load-plans";
import { PlanCard } from "./components/plan-card";
import { PlanComparisonSection } from "./components/plan-comparison";
import { PlanCoverageSection } from "./components/plan-coverage";
import { PricingExplorer } from "./components/pricing-explorer";
import { SingleCourseCard } from "./components/single-course-card";
import { SubscriptionFaqSection } from "./components/subscription-faq";

const PROMISES = [
  { icon: RefreshCcw, text: "ألغِ متى شئت، ويبقى وصولك حتى نهاية الفترة المدفوعة" },
  { icon: CalendarClock, text: "يتجدد الاشتراك تلقائياً بالسعر الأساسي للباقة، أو ادفع الباقات السنوية مقدماً دون تجديد" },
  { icon: BadgeCheck, text: "شهادة معتمدة لكل برنامج تُكمله" },
];

/** `/subscriptions`: the individual (B2C) plans. Company plans are on the B2B landing. */
export function SubscriptionsPage({ data, faqs = [] }: { data: PricingPageData; faqs?: SubscriptionFaqVM[] }) {
  const plans = data.plans.filter((plan) => plan.audience === "individual");
  return (
    <>
      <SiteHeader />
      <main id="main" className="ma-container flex flex-col gap-12 py-12 md:py-16">
        <Breadcrumbs items={[{ name: "الرئيسية", href: routes.home }, { name: "اشتراكات ماستري", href: routes.subscriptions }]} />
        <header className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center">
          <span className="ma-tag ma-tag--soft">اشتراكات ماستري</span>
          <h1 className="m-0 text-4xl leading-[1.3] font-bold md:text-5xl">تعلّم بلا حدود باشتراك واحد</h1>
          <p className="m-0 max-w-[60ch] text-lg leading-8 text-fg-muted">
            دورات ودبلومات واستشارات مع الخبراء ومخطط تعلّم ذكي، في باقة تناسبك. اختر الباقة، وابدأ اليوم.
          </p>
          <AskAdvisorBlock type="subscription" slug={SUBSCRIPTIONS_SLUG} title="اشتراكات ماستري" className="mt-2 text-start" />
        </header>

        {/* useSearchParams needs a boundary; the fallback is the same cards without the toggles. */}
        <Suspense
          fallback={
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <SingleCourseCard />
              {plans
                .filter((p) => p.interval === "year")
                .map((plan) => (
                  <PlanCard key={plan.id} plan={plan} />
                ))}
            </div>
          }
        >
          <PricingExplorer plans={plans} />
        </Suspense>

        <PlanCoverageSection plans={plans} />

        <PlanComparisonSection plans={plans} catalog={data.catalog} />

        <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
          {PROMISES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 rounded-panel border border-line p-5 leading-7">
              <Icon aria-hidden="true" className="mt-1 size-5 shrink-0 fill-none text-accent" />
              {text}
            </li>
          ))}
        </ul>

        <SubscriptionFaqSection faqs={faqs} />
      </main>
      <SiteFooter />
      <SubscriptionsJsonLd plans={plans} faqs={faqs} />
    </>
  );
}

/** `/subscriptions`: WebPage + the published plans as an ItemList of Products + breadcrumb. */
function SubscriptionsJsonLd({ plans, faqs }: { plans: PricingPageData["plans"]; faqs: SubscriptionFaqVM[] }) {
  const siteUrl = getSiteUrl();
  const url = `${siteUrl}${routes.subscriptions}`;
  return (
    <JsonLd
      graph={[
        webPage({
          url,
          name: "اشتراكات ماستري",
          description: "باقات اشتراك شهرية وسنوية للأفراد: دورات ودبلومات واستشارات مع الخبراء ومخطط تعلّم ذكي.",
        }),
        itemList(
          "خطط اشتراك ماستري",
          plans.map((plan) => ({ name: plan.title, url: `${siteUrl}${plan.href}` })),
        ),
        breadcrumbList([
          { name: "الرئيسية", item: `${siteUrl}/` },
          { name: "اشتراكات ماستري", item: url },
        ]),
        ...(faqs.length > 0 ? [faqPage(faqs)] : []),
      ]}
    />
  );
}
