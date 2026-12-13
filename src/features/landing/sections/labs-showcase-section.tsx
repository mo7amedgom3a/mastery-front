import { Gauge, Target, TrendingUp } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { routes } from "@/config/routes";
import { FREE_LAB_SLUG } from "@/features/labs/model/access";
import { labs } from "@/features/labs/model/catalog";

import { LabsFieldPicker, type LabTeaser } from "../components/labs-field-picker";

const LAB_POINTS = [
  { icon: Target, title: "موقف حقيقي من مجالك", body: "عميل، أو اجتماع، أو أرقام شركة — تتخذ فيه القرار بنفسك." },
  { icon: Gauge, title: "تقييم فوري لكل قرار", body: "مراقب يوضّح أثر اختيارك وما كان الأفضل، أثناء التجربة." },
  { icon: TrendingUp, title: "مهارة تنتقل لعملك", body: "تتدرّب على الخطأ هنا قبل أن يكلّفك في الواقع." },
] as const;

/**
 * Landing «المختبرات العملية», kept short (BUG-015): what a lab is and what the visitor gains, labs
 * from the visitor's own field, and the way to the labs page. The long showcase (support demo,
 * comparison, stats, «نقطة» journey, rail) moved out; the /labs page carries the full catalogue.
 */
export function LabsShowcaseSection() {
  const teasers: LabTeaser[] = labs.map((lab) => ({
    slug: lab.slug,
    title: lab.title,
    tagline: lab.tagline,
    field: lab.categoryName,
    minutes: lab.minutes,
    difficulty: lab.difficulty,
  }));

  return (
    <section id="labs" aria-labelledby="labs-title" data-landing-surface="base" className="ma-section cv-auto overflow-hidden">
      <div className="ma-container">
        <SectionHeader
          id="labs-title"
          label="المختبرات العملية · تعلّم بالممارسة"
          title="لا تكتفِ بالمشاهدة. ادخل الموقف واتخذ القرار."
          lead="المختبر محاكاة تفاعلية قصيرة تعيش فيها موقف عمل حقيقي من مجالك، تتخذ القرارات بنفسك وترى أثرها فوراً — فتكتسب خبرة عملية قبل أن تحتاجها في عملك."
        />

        <ul className="m-0 mt-10 grid list-none gap-4 p-0 md:grid-cols-3 short:mt-6">
          {LAB_POINTS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-content-center rounded-ctl bg-(--fill-soft) text-accent">
                <Icon aria-hidden="true" className="size-5 fill-none" />
              </span>
              <span className="flex flex-col gap-1">
                <span className="font-bold">{title}</span>
                <span className="text-sm leading-6 text-fg-muted">{body}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-10">
          <LabsFieldPicker labs={teasers} />
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <ButtonLink href={routes.labs} variant="primary" size="lg">
            اكتشف كل المختبرات
          </ButtonLink>
          <ButtonLink href={routes.lab(FREE_LAB_SLUG)} variant="soft" size="lg">
            جرّب مختبراً مجانياً
          </ButtonLink>
          <p className="m-0 text-sm text-fg-muted">المختبر المجاني بدون تسجيل، وباقي المختبرات ضمن الاشتراك.</p>
        </div>
      </div>
    </section>
  );
}
