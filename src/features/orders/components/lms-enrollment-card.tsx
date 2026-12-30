import { CalendarCheck, CalendarX, GraduationCap, Infinity as Lifetime, PlayCircle, UserRound } from "lucide-react";
import type { Route } from "next";
import Image from "next/image";

import { ButtonLink } from "@/components/ui/button";
import { brandBg, brandColorAt } from "@/components/ui/brand-colors";
import { LearningProgress } from "@/features/student-dashboard/components/learning-progress";
import { AskMasteryLink } from "@/features/student-dashboard/components/ask-mastery-link";
import { ContinueLearningButton } from "@/features/student-dashboard/components/continue-learning-button";
import { safeLmsImage } from "@/features/student-dashboard/model/learning";
import type { LmsEnrollment } from "@/lib/api/lms";
import { formatDate } from "@/lib/format";
import { catalogProductHref } from "@/lib/shop/product-links";

import { entitlementStatus } from "../model/status";
import { ExtendAccessButton } from "./extend-access-button";
import { StatusTag } from "./status-tag";

const CARD_SIZES = "(min-width: 1200px) 320px, (min-width: 600px) 50vw, 100vw";

/**
 * A course the LMS enrolled the student in that has no B2C purchase behind it (most often from before
 * this site). «كمّل التعلّم» opens it by its LMS id; the backend checks the enrollment in the LMS.
 * An `ended` one can't be opened. It is extended when the program sells an extension (`extension`), also after it
 * left the storefront; any other (free courses) leads to its product page while that is on sale.
 */
export function LmsEnrollmentCard({ enrollment, index = 0, progress = null, ended = false }: { enrollment: LmsEnrollment; index?: number; progress?: number | null; ended?: boolean }) {
  const image = safeLmsImage(enrollment.image_url);
  const typeLabel = enrollment.is_diploma ? "دبلوم" : "دورة";
  const TypeIcon = enrollment.is_diploma ? GraduationCap : PlayCircle;
  const title = enrollment.title ?? `${typeLabel} من منصة التعلّم`;

  return (
    <article className="ma-card relative h-full">
      <div className={`ma-card__media relative grid place-items-center overflow-hidden p-0 ${brandBg[brandColorAt(index)]}`}>
        {image ? (
          <Image src={image} alt="" fill sizes={CARD_SIZES} className="object-cover" />
        ) : (
          <TypeIcon aria-hidden="true" className="size-12 fill-none text-ink" strokeWidth={1.5} />
        )}
        <span className="ma-tag ma-tag--cream absolute start-4 top-4 z-10">{typeLabel}</span>
      </div>
      <div className="ma-card__body">
        <div className="flex flex-wrap gap-2">
          <StatusTag status={entitlementStatus(ended ? "expired" : "active")} />
          <span className="ma-tag ma-tag--soft">{enrollment.access_source === "company" ? "من شركتك" : "من منصة التعلّم"}</span>
        </div>
        <h3 className="ma-card__title line-clamp-2">{title}</h3>
        {enrollment.trainer ? (
          <p className="m-0 flex items-center gap-2 text-sm text-fg-muted">
            <UserRound aria-hidden="true" className="size-4 shrink-0 fill-none text-accent" />
            <bdi className="truncate">{enrollment.trainer}</bdi>
          </p>
        ) : null}
        <dl className="m-0 mt-auto grid gap-2 text-sm">
          {enrollment.enrolled_at ? (
            <div className="flex items-center gap-2">
              <CalendarCheck aria-hidden="true" className="size-4 shrink-0 fill-none text-accent" />
              <dt className="text-fg-muted">يبدأ الوصول</dt>
              <dd className="m-0 font-bold">{formatDate(enrollment.enrolled_at)}</dd>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            {enrollment.expires_at ? (
              <CalendarX aria-hidden="true" className="size-4 shrink-0 fill-none text-accent" />
            ) : (
              <Lifetime aria-hidden="true" className="size-4 shrink-0 fill-none text-accent" />
            )}
            <dt className="text-fg-muted">{ended ? "انتهى الوصول" : "ينتهي الوصول"}</dt>
            <dd className="m-0 font-bold">
              {enrollment.expires_at ? formatDate(enrollment.expires_at) : enrollment.access_source === "company" ? "مع انتهاء عقد شركتك" : "وصول مدى الحياة"}
            </dd>
          </div>
        </dl>
        <LearningProgress percent={ended ? progress : (progress ?? 0)} />
      </div>
      <div className="ma-card__foot flex flex-col items-stretch gap-2">
        {!ended ? (
          <ContinueLearningButton lmsCourseId={enrollment.lms_course_id} title={title} />
        ) : enrollment.extension ? (
          <ExtendAccessButton lmsCourseId={enrollment.lms_course_id} extension={enrollment.extension} title={title} primary />
        ) : enrollment.product_slug ? (
          <ButtonLink href={catalogProductHref(enrollment.product_slug, enrollment.is_diploma ? "diploma" : "course") as Route} variant="soft" block>
            جدّد وصولك
          </ButtonLink>
        ) : (
          <p className="m-0 text-sm text-fg-muted">هذا البرنامج غير متاح للشراء حالياً.</p>
        )}
        {enrollment.product_slug && !ended ? (
          <AskMasteryLink course={enrollment.product_slug} productType={enrollment.is_diploma ? "diploma" : "course"} title={title} />
        ) : null}
      </div>
    </article>
  );
}
