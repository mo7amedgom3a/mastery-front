import { Check } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";

const FEATURES = ["اختر دورة حسب احتياجك", "احصل على شهادة بمجرد إكمال الدورة", "مدة الاشتراك في الدورة سنة كاملة"];

/**
 * «الشراء الفردي»: not a subscription. One course bought on its own page for a year, priced per course,
 * so the card sends the visitor to the catalog instead of a checkout.
 */
export function SingleCourseCard() {
  return (
    <article className="ma-plan h-full" aria-labelledby="plan-single-course">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="ma-tag ma-tag--soft">دورة واحدة لمدة سنة</span>
        </div>
        <h3 id="plan-single-course" className="m-0 text-2xl leading-9 font-bold">
          الشراء الفردي
        </h3>
        <p className="m-0 leading-7 text-fg-muted">تعلم موضوع محدد، واحصل على شهادة اجتياز</p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="ma-plan__price">
          <span dir="ltr" className="ma-plan__amount">
            49 – 1200 USD
          </span>
        </div>
        <p className="m-0 text-sm text-fg-muted">حسب سعر الدورة، تُدفع مرة واحدة</p>
      </div>

      <ul className="ma-plan__features" aria-label="ماذا تحصل">
        {FEATURES.map((item) => (
          <li key={item}>
            <span className="ma-plan__icon">
              <Check aria-hidden="true" />
            </span>
            <span className="pt-1">{item}</span>
          </li>
        ))}
      </ul>

      <div className="ma-plan__cta flex flex-col gap-2">
        <ButtonLink href={routes.courses} variant="secondary" block>
          تصفح الدورات
        </ButtonLink>
        <p className="m-0 text-center text-sm text-fg-muted">تصفح الدورات للشراء</p>
      </div>
    </article>
  );
}
