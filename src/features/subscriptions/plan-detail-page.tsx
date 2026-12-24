import { ArrowRight, Check, Handshake, Repeat } from "lucide-react";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { AskAdvisorBlock } from "@/features/advisor/components/ask-advisor-block";
import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/format";

import type { SubscriptionFaqVM } from "./api/load-plans";
import { FeatureIcon } from "./components/feature-icon";
import { PlanCoverage } from "./components/plan-coverage";
import { SubscriptionFaqSection } from "./components/subscription-faq";
import { PlanPrice } from "./components/plan-card";
import { CouponPlanPrice } from "./components/coupon-plan-price";
import { SubscribePanel } from "./components/subscribe-panel";
import { onboardingCopy } from "./content/onboarding-copy";
import { AI_FEATURE_KEY, aiPointsCount, labsLine, libraryLine, planTypeLabel, RESOURCE_TYPE_LABELS, type PlanVM } from "./model/plans";

const COURSE_FORMS = { one: "دورة واحدة", two: "دورتين", few: "دورات", many: "دورة" };

function groupResources(plan: PlanVM) {
  const groups = new Map<string, PlanVM["resources"]>();
  for (const resource of plan.resources) {
    const key = resource.selectable ? "selectable" : resource.type;
    groups.set(key, [...(groups.get(key) ?? []), resource]);
  }
  return groups;
}

/** `/subscriptions/[slug]`: everything a plan includes, and the subscribe action. `preview`: the admin live preview. */
export function PlanDetailPage({ plan, preview = false, faqs = [] }: { plan: PlanVM; preview?: boolean; faqs?: SubscriptionFaqVM[] }) {
  const groups = groupResources(plan);
  const library = libraryLine(plan);
  const labs = labsLine(plan.labs);
  const aiPoints = aiPointsCount(plan);
  const features = aiPoints ? plan.features.filter((feature) => feature.key !== AI_FEATURE_KEY) : plan.features;
  // Company plans are onboarded by the B2B team after payment: nobody picks courses on the site.
  const company = plan.audience === "company";
  return (
    <>
      <SiteHeader brand={plan.audience === "company" ? "business" : "default"} />
      <main id="main" className="ma-container flex flex-col gap-12 py-10 md:py-14">
        <AppLink href={company ? routes.subscriptionsFor("company") : routes.subscriptions} className="inline-flex items-center gap-2 text-fg-muted">
          <ArrowRight aria-hidden="true" className="size-4 fill-none" />
          كل الباقات
        </AppLink>

        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="flex flex-col gap-10">
            <header className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                <span className="ma-tag ma-tag--soft">{plan.audience === "company" ? "للشركات والفرق" : "للأفراد"}</span>
                <span className="ma-tag ma-tag--soft">{planTypeLabel(plan)}</span>
                <span className="ma-tag ma-tag--soft">
                  <Repeat aria-hidden="true" className="size-3.5 fill-none" />
                  {plan.interval === "year" ? "اشتراك سنوي" : "اشتراك شهري"}
                </span>
              </div>
              <h1 className="m-0 text-4xl leading-[1.3] font-bold">{plan.title}</h1>
              {plan.subtitle ? <p className="m-0 text-xl leading-8">{plan.subtitle}</p> : null}
              {plan.description ?? plan.summary ? (
                <p className="m-0 max-w-[65ch] text-lg leading-8 text-fg-muted">{plan.description ?? plan.summary}</p>
              ) : null}
              <AskAdvisorBlock type="subscription" slug={plan.slug} title={plan.title} />
            </header>

            {plan.coverage.length > 0 ? (
              <section aria-labelledby="coverage-title" className="flex flex-col gap-5 rounded-panel border border-line-strong p-6">
                <h2 id="coverage-title" className="m-0 text-2xl font-bold">
                  ماذا يفتح لك هذا الاشتراك؟
                </h2>
                <PlanCoverage plan={plan} />
              </section>
            ) : null}

            {features.length > 0 ? (
              <section aria-labelledby="features-title" className="flex flex-col gap-5">
                <h2 id="features-title" className="m-0 text-2xl font-bold">
                  مزايا اشتراكك
                </h2>
                <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
                  {features.map((feature) => (
                    <li
                      key={feature.key}
                      className={cn("flex gap-4 rounded-panel border p-5", feature.highlighted ? "border-line-strong" : "border-line")}
                    >
                      <FeatureIcon name={feature.icon} />
                      <div className="flex flex-col gap-1">
                        <h3 className="m-0 text-lg font-bold">{feature.title}</h3>
                        {feature.value ? <p className="m-0 text-sm font-bold text-accent">{feature.value}</p> : null}
                        {feature.description ? <p className="m-0 leading-7 text-fg-muted">{feature.description}</p> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {library ? (
              <section className="flex gap-4 rounded-panel border border-line-strong p-6">
                <FeatureIcon name="library" />
                <div className="flex flex-col gap-2">
                  <h2 className="m-0 text-xl font-bold">{library}</h2>
                  <p className="m-0 leading-7 text-fg-muted">
                    كل دورة ودبلوم وشهادة احترافية منشورة على ماستري متاحة لك طوال مدة اشتراكك، وكل ما يُنشر لاحقاً يُضاف إلى اشتراكك تلقائياً.
                  </p>
                </div>
              </section>
            ) : null}

            {aiPoints ? (
              <section className="flex gap-4 rounded-panel border border-line-strong p-6">
                <FeatureIcon name="sparkles" />
                <div className="flex flex-col gap-2">
                  <h2 className="m-0 text-xl font-bold">ماستري الذكي: {aiPoints}</h2>
                  <p className="m-0 leading-7 text-fg-muted">
                    اسأل عن دروسك واحصل على إجابات بمصادرها، وأنشئ خرائط ذهنية واختبارات وملخصات. الرسالة الواحدة نحو نقطة، وتتجدد النقاط كل شهر ولا تنتقل إلى الشهر التالي.
                  </p>
                </div>
              </section>
            ) : null}

            {labs ? (
              <section aria-labelledby="labs-title" className="flex flex-col gap-4 rounded-panel border border-line-strong p-6">
                <div className="flex gap-4">
                  <FeatureIcon name="flask-conical" />
                  <div className="flex flex-col gap-2">
                    <h2 id="labs-title" className="m-0 text-xl font-bold">
                      {labs}
                    </h2>
                    <p className="m-0 leading-7 text-fg-muted">
                      {plan.labs.mode === "all"
                        ? "كل مختبرات المحاكاة التفاعلية المنشورة على ماستري مفتوحة لك طوال مدة اشتراكك، وكل مختبر جديد يُضاف تلقائياً."
                        : plan.labs.allowance > 0
                          ? `${company ? "يختار مالك الاشتراك" : "تختار"} المختبرات من صفحة «اشتراكي» بعد الاشتراك، ويمكن استبدال المختبر ما لم يبدأ بعد.`
                          : "مختبرات محاكاة تفاعلية تتدرّب فيها على مواقف عمل حقيقية ويقيّم أداءك فيها مراقب على كل مهارة."}
                    </p>
                  </div>
                </div>
                {plan.labs.mode === "custom" && plan.labs.included.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <h3 className="m-0 text-base font-bold">مشمولة في الباقة ({plan.labs.included.length})</h3>
                    <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2">
                      {plan.labs.included.map((lab) => (
                        <li key={lab.labId} className="flex items-start gap-2 leading-7">
                          <Check aria-hidden="true" className="mt-1.5 size-4 shrink-0 fill-none text-accent" />
                          {lab.slug ? <AppLink href={routes.lab(lab.slug)}>{lab.title}</AppLink> : lab.title}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {plan.labs.mode === "custom" && plan.labs.allowance > 0 && plan.labs.selectable.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <h3 className="m-0 text-base font-bold">{company ? "يختار منها مالك الاشتراك" : "تختار منها"} ({plan.labs.selectable.length})</h3>
                    <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2">
                      {plan.labs.selectable.map((lab) => (
                        <li key={lab.labId} className="flex items-start gap-2 leading-7">
                          <Check aria-hidden="true" className="mt-1.5 size-4 shrink-0 fill-none text-fg-muted" />
                          {lab.slug ? <AppLink href={routes.lab(lab.slug)}>{lab.title}</AppLink> : lab.title}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            ) : null}

            {company && plan.planType === "choose_x" && plan.selectionAllowance ? (
              <section className="rounded-panel border border-line-strong p-6">
                <h2 className="m-0 text-xl font-bold">{onboardingCopy.choosePerLearner(plan.selectionAllowance)}</h2>
                <p className="m-0 mt-2 leading-7 text-fg-muted">
                  بعد الدفع يتواصل معك مستشار التدريب، ونختار معك البرامج المناسبة لكل قسم في شركتك ونضيف موظفيك. لا
                  تحتاج إلى اختيار الدورات بنفسك.
                </p>
              </section>
            ) : null}

            {!company && plan.planType === "choose_x" && plan.selectionAllowance ? (
              <section className="rounded-panel border border-line-strong p-6">
                <h2 className="m-0 text-xl font-bold">اختر {formatCount(plan.selectionAllowance, COURSE_FORMS)} {plan.interval === "year" ? "على مدار السنة" : "كل شهر"}</h2>
                <p className="m-0 mt-2 leading-7 text-fg-muted">
                  اختر من جميع الدورات المنشورة متى شئت خلال مدة اشتراكك. تُحسب كل دورة اختياراً واحداً، ويمكنك استبدالها ما دمت لم تبدأ التعلّم فيها بعد. مع التجديد يتجدد
                  رصيدك كاملاً. الدبلومات والباقات غير مشمولة في هذه الباقة.
                </p>
              </section>
            ) : null}

            {groups.size > 0 ? (
              <section aria-labelledby="resources-title" className="flex flex-col gap-5">
                <h2 id="resources-title" className="m-0 text-2xl font-bold">
                  البرامج المشمولة
                </h2>
                {[...groups.entries()].map(([key, items]) => (
                  <div key={key} className="flex flex-col gap-3">
                    <h3 className="m-0 text-lg font-bold">
                      {key === "selectable" ? `${company ? "نختار منها لفريقك" : "تختار منها"} (${items.length})` : `${RESOURCE_TYPE_LABELS[key] ?? key} (${items.length})`}
                    </h3>
                    <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2">
                      {items.map((item) => (
                        <li key={item.productId} className="flex items-start gap-2 leading-7">
                          <Check aria-hidden="true" className="mt-1.5 size-4 shrink-0 fill-none text-accent" />
                          <span>
                            {item.title}
                            {key === "selectable" ? (
                              <span className="text-sm text-fg-muted"> · {RESOURCE_TYPE_LABELS[item.type] ?? item.type}</span>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            ) : null}
          </div>

          <aside aria-label="الاشتراك في الباقة" className="lg:sticky lg:top-[calc(var(--header-h)+1.5rem)]">
            <div className={plan.spotlight ? "ma-plan-glow" : undefined}>
              <div className="ma-plan">
                {plan.spotlight ? <span className="ma-tag ma-tag--coral ma-plan__ribbon">الأفضل قيمة</span> : null}
                {preview ? <PlanPrice plan={plan} /> : <CouponPlanPrice plan={plan} />}
                {plan.cardItems.length > 0 ? (
                  <ul className="ma-plan__features">
                    {plan.cardItems.map((item) => (
                      <li key={item}>
                        <span className="ma-plan__icon">
                          <Check aria-hidden="true" />
                        </span>
                        <span className="pt-1">{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <SubscribePanel plan={plan} preview={preview} />
              </div>
            </div>
            {company ? (
              <section aria-labelledby="onboarding-how-title" className="mt-5 flex flex-col gap-3 rounded-panel border border-line p-5">
                <h2 id="onboarding-how-title" className="m-0 flex items-center gap-2 text-lg font-bold">
                  <Handshake aria-hidden="true" className="size-5 fill-none text-accent" />
                  {onboardingCopy.howTitle}
                </h2>
                <ol className="m-0 flex list-none flex-col gap-2 p-0">
                  {onboardingCopy.steps.map((step, index) => (
                    <li key={step} className="flex items-start gap-3 leading-7">
                      <span className="ma-tag ma-tag--soft shrink-0" aria-hidden="true">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
          </aside>
        </div>

        {preview ? null : <SubscriptionFaqSection faqs={faqs} />}
      </main>
      <SiteFooter />
    </>
  );
}
