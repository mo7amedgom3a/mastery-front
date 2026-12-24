import Image from "next/image";

import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { formatDate } from "@/lib/format";

import { startsWithLatin } from "../model/products";
import type { LearningProgram } from "../model/learning";
import { ContinueLearningButton } from "./continue-learning-button";
import { SegmentedProgress } from "./segmented-progress";

type ResumeLearningHeroProps = {
  /** A program the student can open now. */
  program: LearningProgram | null;
  /** They have programs whose access is over: the empty card then links to them. */
  hasEnded?: boolean;
};

/** «تابع من حيث توقفت», fed by live LMS progress or the owned snapshot.
 * With nothing to open it invites to a first program, or to the ended ones when there are any.
 * A neutral card; coral only marks the label, the progress and the main button (BUG-052). */
export function ResumeLearningHero({ program, hasEnded = false }: ResumeLearningHeroProps) {
  if (!program) return <StartLearningHero hasEnded={hasEnded} />;

  const percent = program.progress;
  const latin = startsWithLatin(program.title);
  // Bundles and packages open their contents, not the LMS.
  // A course from the LMS with no B2C purchase opens by its LMS id (the backend checks the enrollment).
  const launchable =
    Boolean(program.entitlementId || program.lmsCourseId) && !program.detailsHref;

  return (
    <section
      aria-labelledby="resume-learning-title"
      className="flex min-h-[clamp(280px,34vh,400px)] flex-col gap-6 rounded-panel border border-line bg-surface p-6 text-fg md:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="size-2 rounded-full bg-coral" />
          تابع من حيث توقفت
        </span>
        <span className="text-fg-muted">{program.lastActivity ? `آخر نشاط ${formatDate(program.lastActivity)}` : "جاهز للبدء"}</span>
      </div>

      <div className="flex flex-1 flex-col gap-6 md:flex-row md:items-stretch md:gap-8">
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <div className="flex flex-1 flex-col justify-end gap-2">
            <h2
              id="resume-learning-title"
              dir={latin ? "ltr" : "auto"}
              className={`m-0 max-w-[18ch] text-3xl leading-[1.12] font-bold tracking-tight md:text-5xl ${latin ? "text-right" : ""}`}
            >
              {program.title}
            </h2>
            <p className="m-0 text-[15px] leading-7 text-fg-muted">
              {program.typeLabel}
              {program.instructor ? (
                <>
                  {" "}
                  مع <bdi>{program.instructor}</bdi>
                </>
              ) : null}
              {program.status === "completed" ? " · مكتمل" : null}
              {program.fromCompany ? " · من شركتك" : null}
            </p>
          </div>

          <div className="flex items-center gap-4 md:gap-6">
            <span dir="ltr" className="shrink-0 text-4xl leading-none font-bold tabular-nums md:text-5xl">
              {percent}%
            </span>
            <SegmentedProgress value={percent} label={`تقدّمك في ${program.title}`} className="flex-1" />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {program.detailsHref ? (
              <ButtonLink href={program.detailsHref} variant="primary" size="lg" block={false}>
                عرض التفاصيل
              </ButtonLink>
            ) : launchable ? (
              <ContinueLearningButton
                entitlementId={program.entitlementId}
                lmsCourseId={program.lmsCourseId}
                title={program.title}
                variant="primary"
                size="lg"
                block={false}
                label={program.status === "completed" ? "راجع المحتوى" : "كمّل التعلّم"}
              />
            ) : null}
            <ButtonLink href={routes.studentAccess} variant="soft" size="lg">
              كل برامجي
            </ButtonLink>
          </div>
        </div>

        {program.image ? (
          <div className="relative aspect-[16/10] w-full shrink-0 self-center overflow-hidden rounded-panel md:w-[34%] md:min-w-[180px] md:max-w-[300px]">
            <Image
              src={program.image}
              alt=""
              fill
              sizes="(min-width: 768px) 300px, 100vw"
              className="object-cover"
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

function StartLearningHero({ hasEnded }: { hasEnded: boolean }) {
  return (
    <section
      aria-labelledby="start-learning-title"
      className="flex min-h-[280px] flex-col justify-center gap-5 rounded-panel border border-line bg-surface p-6 text-fg md:p-8"
    >
      <div className="flex flex-col gap-2">
        <h2 id="start-learning-title" className="m-0 text-3xl leading-[1.2] font-bold md:text-4xl">
          {hasEnded ? "لا يوجد برنامج فعّال حالياً" : "ابدأ أول برنامج"}
        </h2>
        <p className="m-0 max-w-[52ch] text-[15px] leading-7 text-fg-muted">
          {hasEnded ? "انتهت مدة وصولك إلى برامجك السابقة. جدّد أحدها أو ابدأ برنامجاً جديداً." : "اختر دورة أو دبلوماً، وسيظهر تقدّمك هنا."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <ButtonLink href={routes.search} variant="primary" size="lg">
          تصفّح البرامج
        </ButtonLink>
        {hasEnded ? (
          <ButtonLink href={routes.studentEndedAccess} variant="soft" size="lg">
            برامجي المنتهية
          </ButtonLink>
        ) : null}
      </div>
    </section>
  );
}
