import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { ViewAllLink } from "@/components/ui/view-all-link";
import { routes } from "@/config/routes";
import type { PlanVM } from "@/features/subscriptions/model/plans";
import { PlanPicker } from "@/features/subscriptions/components/pricing-explorer";

/**
 * Individual subscription plans, with the same monthly ↔ yearly switch and cards as `/subscriptions`.
 * The full comparison table stays on that page; the button under the cards leads there. Renders
 * nothing while the plans API is unavailable, so the landing page still builds without it.
 */
export function PlansSection({ plans }: { plans: PlanVM[] }) {
  const individual = plans.filter((plan) => plan.audience === "individual");
  if (individual.length === 0) return null;
  return (
    <Section id="plans" aria-labelledby="plans-title" tone="alt" data-landing-surface="alt" deferRender>
      <SectionHeader
        id="plans-title"
        label="اشتراكات ماستري"
        title="تعلّم بلا حدود باشتراك واحد"
        lead="دورات ودبلومات واستشارات مع الخبراء ومخطط تعلّم ذكي، في باقة تناسبك. ألغِ متى شئت."
      />
      <div className="reveal mt-12 short:mt-6">
        <PlanPicker plans={individual} layout="carousel" />
      </div>
      <div className="mt-10 flex justify-center short:mt-6">
        <ViewAllLink href={routes.subscriptions} label="قارن كل الباقات" variant="secondary" />
      </div>
    </Section>
  );
}
