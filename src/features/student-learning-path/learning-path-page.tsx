"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { useCheckoutIncentives } from "@/features/checkout/model/incentives-store";
import type { OfferPlan } from "@/features/subscriptions/model/plan-offer";
import { ApiError } from "@/lib/api/client";
import {
  acceptLearningPath,
  addLearningPathPlanCourses,
  archiveLearningPath,
  fillLearningPathCart,
  learningPathKeys,
  learningPathQueries,
  type LearningPath,
  type LearningPathHome,
} from "@/lib/api/learning-paths";
import { plannerKeys } from "@/lib/api/planner";
import { formatCalendarDate, formatNumber } from "@/lib/format";
import { syncAccountCart } from "@/lib/shop/cart-sync";

import { MemoryPanel } from "./components/memory-panel";
import { PlannerChat } from "./components/planner-chat";
import { PathView, type PathActions } from "./components/path-view";
import { PATH_STATUS_LABELS } from "./model/labels";

type Notice = { tone: "ok" | "error"; text: string } | null;

function failure(error: unknown, fallback: string): string {
  if (error instanceof ApiError && (error.status === 409 || error.status === 422) && error.message) return error.message;
  return fallback;
}

export function LearningPathPage({ offerPlans }: { offerPlans: readonly OfferPlan[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const home = useQuery(learningPathQueries.home());
  const [chatOpen, setChatOpen] = useState(params.get("replan") === "1");
  /** Typed into the chat when it opens from the what-if preview; the key remounts the chat to pick it up. */
  const [chatDraft, setChatDraft] = useState<{ text: string; key: number } | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  /** A fresh proposal next to an active path is a pending re-plan; anything else becomes the current path. */
  const showPath = (path: LearningPath) => {
    queryClient.setQueryData<LearningPathHome>(learningPathKeys.home(), (old) => {
      if (!old) return old;
      if (path.status === "proposed" && old.current?.status === "active" && old.current.path_id !== path.path_id) {
        return { ...old, proposal: path };
      }
      return { ...old, current: path, proposal: null };
    });
  };

  const accept = useMutation({
    mutationFn: (pathId: string) => acceptLearningPath(pathId),
    onSuccess: (result) => {
      showPath(result.path);
      void queryClient.invalidateQueries({ queryKey: plannerKeys.all });
      setNotice({
        tone: result.planner_error ? "error" : "ok",
        text: result.planner_error
          ? "بدأ مسارك، لكن تعذّرت إضافة خطواته إلى خطة التعلّم. سنحاول مجددًا لاحقًا."
          : "بدأ مسارك وأضفنا خطواته إلى خطة التعلّم.",
      });
      setChatOpen(false);
    },
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّر بدء المسار. حاول مجددًا.") }),
  });

  const archive = useMutation({
    mutationFn: (pathId: string) => archiveLearningPath(pathId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: learningPathKeys.all });
      setNotice({ tone: "ok", text: "أرشفنا المسار. يمكنك بناء مسار جديد متى شئت." });
    },
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّرت أرشفة المسار.") }),
  });

  const cart = useMutation({
    mutationFn: ({ pathId, phase }: { pathId: string; phase: number }) => fillLearningPathCart(pathId, phase),
    onSuccess: async (result) => {
      if (result.coupon_code) useCheckoutIncentives.getState().setCoupon(result.coupon_code);
      await syncAccountCart();
      if (result.added.length === 0) {
        setNotice({ tone: "error", text: "لا توجد منتجات جديدة لإضافتها: ربما تملكها بالفعل أو لم تعد متاحة." });
        return;
      }
      router.push(routes.studentCart);
    },
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّرت إضافة المرحلة إلى السلة.") }),
  });

  const planCourses = useMutation({
    mutationFn: (pathId: string) => addLearningPathPlanCourses(pathId),
    onSuccess: (result) => {
      showPath(result.path);
      if (result.added.length > 0) {
        setNotice({
          tone: result.skipped.length > 0 ? "error" : "ok",
          text:
            result.skipped.length > 0
              ? `أضفنا ${formatNumber(result.added.length)} من دورات المسار إلى اشتراكك، وتعذّرت إضافة ${formatNumber(result.skipped.length)} (ربما نفدت اختياراتك).`
              : "أضفنا دورات المسار إلى اشتراكك. يمكنك البدء بها الآن.",
        });
      } else if (result.plan_type !== "choose_x") {
        setNotice({ tone: "ok", text: "دورات المسار متاحة لك بالفعل ضمن اشتراكك." });
      } else {
        setNotice({ tone: "error", text: "لم نتمكن من إضافة دورات جديدة: ربما استخدمت كل اختيارات اشتراكك أو أنك تملكها بالفعل." });
      }
    },
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّرت إضافة الدورات إلى اشتراكك.") }),
  });

  // Back from paying for the plan the path recommends (`?plan_subscribed=<path id>`): add the path's
  // courses to the new subscription once, then drop the parameter so a reload does not repeat it.
  const subscribedPathId = params.get("plan_subscribed");
  const { mutate: addPlanCourses } = planCourses;
  const planHandled = useRef(false);
  const planChecks = useRef(0);
  const { refetch: refetchHome } = home;
  useEffect(() => {
    if (!subscribedPathId || planHandled.current || !home.data?.enabled) return;
    const path = [home.data.current, home.data.proposal].find((p) => p?.path_id === subscribedPathId);
    const plan = path?.subscription_plan;
    if (path && plan && !plan.subscribed && planChecks.current < 4) {
      // The subscription can land a moment after the payment page: look again before giving up.
      planChecks.current += 1;
      const timer = window.setTimeout(() => void refetchHome(), 2500);
      return () => window.clearTimeout(timer);
    }
    planHandled.current = true;
    router.replace(routes.studentLearningPath(), { scroll: false });
    if (!path || !plan) return;
    // Acted on after this render, and not cancelled when dropping the parameter re-runs the effect.
    window.setTimeout(() => {
      if (!plan.subscribed) {
        setNotice({ tone: "error", text: "ما زلنا نفعّل اشتراكك. حدّث الصفحة بعد قليل ثم أضف دورات المسار إلى اشتراكك." });
      } else if (plan.pending_count > 0) {
        addPlanCourses(path.path_id);
      } else {
        setNotice({ tone: "ok", text: "اشتراكك فعّال، ودورات المسار ضمن اشتراكك بالفعل." });
      }
    }, 0);
  }, [subscribedPathId, home.data, refetchHome, router, addPlanCourses]);

  if (home.isPending) return <Skeleton className="h-96" />;
  if (home.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-panel border border-line p-5">
        <p className="m-0">تعذّر تحميل مسارك الآن.</p>
        <Button variant="soft" onClick={() => void home.refetch()}>
          إعادة المحاولة
        </Button>
      </div>
    );
  }
  if (!home.data.enabled) {
    return <p className="m-0 rounded-panel border border-line p-5 text-fg-muted">مخطِّط المسار الذكي غير متاح بعد. ترقّب إطلاقه قريبًا.</p>;
  }

  const current = home.data.current;
  const proposal = home.data.proposal ?? null;
  const locked = accept.isPending || cart.isPending || archive.isPending || planCourses.isPending;
  const showChat = chatOpen || !current;
  const actionsFor = (path: LearningPath): PathActions => ({
    busy:
      accept.isPending && accept.variables === path.path_id
        ? "accept"
        : cart.isPending && cart.variables.pathId === path.path_id
          ? "cart"
          : archive.isPending && archive.variables === path.path_id
            ? "archive"
            : planCourses.isPending && planCourses.variables === path.path_id
              ? "plan"
              : null,
    locked,
    onAccept: () => accept.mutate(path.path_id),
    busyPhase: cart.isPending && cart.variables.pathId === path.path_id ? cart.variables.phase : null,
    onBuyPhase: (phase: number) => cart.mutate({ pathId: path.path_id, phase }),
    onReplan: (draft?: string) => {
      setNotice(null);
      if (draft) setChatDraft((old) => ({ text: draft, key: (old?.key ?? 0) + 1 }));
      setChatOpen(true);
      requestAnimationFrame(() => document.getElementById("learning-path-chat")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    },
    onArchive: () => archive.mutate(path.path_id),
    onAddPlanCourses: () => planCourses.mutate(path.path_id),
  });

  return (
    <div className="flex flex-col gap-6">
      {notice ? (
        <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "m-0 text-coral" : "m-0 text-green"}>
          {notice.text}
        </p>
      ) : null}

      {showChat ? (
        <div id="learning-path-chat" className="scroll-mt-[calc(var(--header-h)+1rem)]">
          <PlannerChat
            key={chatDraft?.key ?? 0}
            initialDraft={chatDraft?.text}
            mode={current?.status === "active" ? "replan" : "build"}
            hasPath={Boolean(current)}
            onPath={(path) => {
              showPath(path);
              setNotice(null);
              void queryClient.invalidateQueries({ queryKey: learningPathKeys.home() });
            }}
            onTurnEnd={() => void queryClient.invalidateQueries({ queryKey: learningPathKeys.memory() })}
            onClose={current ? () => setChatOpen(false) : undefined}
          />
        </div>
      ) : null}

      {proposal ? (
        <div className="flex flex-col gap-3 rounded-panel border border-dashed border-accent/60 p-3 md:p-4">
          <p className="m-0 text-sm text-fg-muted">نسخة جديدة مقترحة من مسارك: عند بدئها تحلّ محل المسار الحالي، وتبقى خطواتك المكتملة محسوبة.</p>
          <PathView key={`${proposal.path_id}-${proposal.version}`} path={proposal} actions={actionsFor(proposal)} offerPlans={offerPlans} />
        </div>
      ) : null}

      {current ? <PathView key={`${current.path_id}-${current.version}`} path={current} actions={actionsFor(current)} offerPlans={offerPlans} /> : null}

      <MemoryPanel />

      {home.data.history.length > 0 ? (
        <section aria-labelledby="learning-path-history-title" className="flex flex-col gap-2">
          <h2 id="learning-path-history-title" className="m-0 text-base font-bold">
            مساراتك السابقة
          </h2>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {home.data.history.map((item) => (
              <li key={item.path_id} className="flex flex-wrap gap-x-3 text-fg-muted">
                <span className="text-fg">{item.title}</span>
                <span>{PATH_STATUS_LABELS[item.status] ?? item.status}</span>
                {item.progress_percent > 0 ? <bdi dir="ltr">{formatNumber(item.progress_percent)}%</bdi> : null}
                {item.created_at ? <span>{formatCalendarDate(item.created_at.slice(0, 10))}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
