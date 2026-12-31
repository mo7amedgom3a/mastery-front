"use client";

import { useQuery } from "@tanstack/react-query";
import { Bot, LogIn } from "lucide-react";

import { brandBg } from "@/components/ui/brand-colors";
import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { MorePoints, PointsButton, PointsUsedUp } from "@/features/student-study-agent/components/points";
import { costOf, pointsText } from "@/features/student-study-agent/model/points";
import { studyQueries } from "@/lib/api/study";
import { useAuthStore } from "@/lib/auth/store";
import { cn } from "@/lib/cn";

import type { LabStartRefusal } from "../api/hooks/use-lab-session";
import type { LiveLabRuntime } from "../api/contract";
import { LabPanel } from "./bits";

/** A live lab needs this many points to start (the backend's `LAB_RUN_MIN`); the server decides. */
const LAB_RUN_MIN = 5;

/** The learner's AI points, asked only for a signed-in learner. Null while nothing is charged. */
function useLabPoints(signedIn: boolean) {
  const { data, isPending } = useQuery({ ...studyQueries.points(), enabled: signedIn });
  return { points: data?.charging ? data : null, loading: signedIn && isPending };
}

/**
 * Before a lab with live AI starts: what it is, what it usually takes from the learner's AI points,
 * and the way in for someone who can't use live AI (the written replies, when the lab has them).
 * The run, and so the hold on the points, starts only after the button.
 */
export function AiStartGate({ runtime, onStart }: { runtime: LiveLabRuntime; onStart: () => void }) {
  const { card } = runtime;
  const ai = runtime.ai;
  const status = useAuthStore((state) => state.status);
  const signedIn = status === "authenticated";
  const settling = status === "idle" || status === "loading";
  const { points, loading } = useLabPoints(signedIn);
  if (!ai) return null;

  const cost = costOf(points, ai.action);
  const short = points !== null && points.total < LAB_RUN_MIN;
  // Who gets the written replies instead of a model: a guest, a learner without points, or everyone while live AI is off.
  const scripted = !ai.live || !signedIn || short;
  const blocked = scripted && !ai.scripted;
  const here = routes.loginThen(`/labs/${card.slug}`);

  return (
    <div className="ma-container flex flex-col gap-6 py-8 md:py-12" dir="rtl">
      <header className={cn("flex flex-col gap-2 rounded-panel p-6 text-ink", brandBg[card.color] ?? "bg-surface-alt")}>
        <span className="text-[13px] font-semibold">{card.category_name}</span>
        <h1 className="m-0 text-2xl leading-10 font-bold md:text-3xl">{card.title}</h1>
        <p className="m-0 max-w-[62ch] text-sm leading-7">{card.tagline}</p>
      </header>

      <LabPanel
        title={
          <span className="inline-flex items-center gap-2">
            <Bot className="size-5 text-accent" aria-hidden /> معمل بمحادثة حية
          </span>
        }
        subtitle={
          ai.graded
            ? "تكتب بحرّيتك إلى شخصيات الموقف فيردّ عليك الذكاء الاصطناعي في دورها، ثم يقيّم إجاباتك المكتوبة."
            : "تكتب بحرّيتك إلى شخصيات الموقف فيردّ عليك الذكاء الاصطناعي في دورها."
        }
      >
        {settling || loading ? (
          <p className="m-0 text-sm leading-7 text-fg-muted">جارٍ التحضير…</p>
        ) : (
          <div className="flex flex-col gap-4">
            {!ai.live ? (
              <p className="m-0 text-sm leading-7">
                {ai.scripted
                  ? "المحادثة الحية غير متاحة الآن. يمكنك البدء بالنسخة المكتوبة: ردود ثابتة، وبدون تقييم للإجابات المفتوحة."
                  : "المحادثة الحية غير متاحة الآن. حاول بعد قليل."}
              </p>
            ) : !signedIn ? (
              <p className="m-0 text-sm leading-7">
                {ai.scripted
                  ? "المحادثة الحية للمسجّلين. يمكنك البدء الآن بالنسخة المكتوبة (ردود ثابتة، وبدون تقييم للإجابات المفتوحة)، أو سجّل الدخول للتجربة الكاملة."
                  : "المحادثة الحية للمسجّلين. سجّل الدخول لتبدأ هذا المعمل."}
              </p>
            ) : points && short ? (
              <>
                <PointsUsedUp points={points} needed={cost?.maximum} />
                {ai.scripted ? (
                  <p className="m-0 text-sm leading-7 text-fg-muted">يمكنك البدء الآن بالنسخة المكتوبة: ردود ثابتة، وبدون تقييم للإجابات المفتوحة.</p>
                ) : null}
              </>
            ) : points ? (
              <div className="flex flex-col gap-1 text-sm leading-7 tabular-nums">
                {cost ? (
                  <p className="m-0">
                    يستخدم هذا المعمل من نقاطك عادةً نحو {pointsText(cost.usual)}، وبحد أقصى {pointsText(cost.maximum)}. يُحسب ما استُخدم فعلًا عند نهاية المحاولة.
                  </p>
                ) : null}
                <div>
                  <PointsButton points={points} />
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {blocked ? null : (
                <Button size="lg" onClick={onStart}>
                  {scripted ? "ابدأ بالنسخة المكتوبة" : "ابدأ المعمل"}
                </Button>
              )}
              {ai.live && !signedIn ? (
                <ButtonLink href={here} size="lg" variant={blocked ? "primary" : "secondary"}>
                  <LogIn className="size-4" aria-hidden /> تسجيل الدخول
                </ButtonLink>
              ) : null}
            </div>
          </div>
        )}
      </LabPanel>
    </div>
  );
}

/** A run the server refused to start because of the lab's live AI, with the way to fix it. */
export function AiStartRefused({ refusal, message, slug }: { refusal: LabStartRefusal; message: string | null; slug: string }) {
  const signedIn = useAuthStore((state) => state.status) === "authenticated";
  const { points } = useLabPoints(signedIn && refusal.code === "points_used_up");
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-panel border border-pink/50 bg-pink/10 p-4 text-sm leading-7 text-fg">
      <p className="m-0">{message}</p>
      {refusal.code === "points_used_up" ? (
        points ? (
          <MorePoints points={points} />
        ) : (
          <div>
            <ButtonLink href={routes.studentPoints} size="sm">
              اشترِ نقاطًا
            </ButtonLink>
          </div>
        )
      ) : refusal.code === "ai_sign_in_required" ? (
        <div>
          <ButtonLink href={routes.loginThen(`/labs/${slug}`)} size="sm">
            تسجيل الدخول
          </ButtonLink>
        </div>
      ) : (
        <div>
          <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>
            حاول مرة أخرى
          </Button>
        </div>
      )}
    </div>
  );
}
