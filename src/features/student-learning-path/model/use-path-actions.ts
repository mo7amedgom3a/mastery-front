"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { routes } from "@/config/routes";
import { useCheckoutIncentives } from "@/features/checkout/model/incentives-store";
import { ApiError } from "@/lib/api/client";
import {
  acceptLearningPath,
  addLearningPathPlanCourses,
  archiveLearningPath,
  discardLearningPathDraft,
  editLearningPath,
  fillLearningPathCart,
  forkLearningPathDraft,
  learningPathKeys,
  pauseLearningPath,
  publishLearningPathDraft,
  resumeLearningPath,
  type LearningPath,
  type LearningPathBudgetWarning,
  type LearningPathChange,
  type LearningPathEditOp,
  type LearningPathPublishMode,
} from "@/lib/api/learning-paths";
import { plannerKeys } from "@/lib/api/planner";
import { formatNumber } from "@/lib/format";
import { syncAccountCart } from "@/lib/shop/cart-sync";

export type Notice = { tone: "ok" | "error"; text: string } | null;

export function failure(error: unknown, fallback: string): string {
  if (error instanceof ApiError && (error.status === 409 || error.status === 422 || error.status === 404) && error.message) return error.message;
  return fallback;
}

/** The last edit the student made: what changed, and the warnings it raised (over budget in a stage). */
export type LastEdit = { changes: LearningPathChange[]; warnings: LearningPathBudgetWarning[]; before: number; after: number; ops: LearningPathEditOp[] };

/**
 * Every action on a path, shared by the hub, the detail page and the builder. Results land in the
 * query cache (the server's path is the source of truth); `notice` is the one status line.
 */
export function usePathActions() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<Notice>(null);
  const [lastEdit, setLastEdit] = useState<LastEdit | null>(null);

  const store = (path: LearningPath) => {
    queryClient.setQueryData(learningPathKeys.path(path.path_id), path);
    void queryClient.invalidateQueries({ queryKey: learningPathKeys.home() });
  };
  const refreshAll = () => void queryClient.invalidateQueries({ queryKey: learningPathKeys.all });

  // «أضف الجلسات إلى تقويمي» on a suggestion that carries weekly slots: every start button on the page reads it.
  const [addToCalendar, setAddToCalendar] = useState(true);

  const accept = useMutation({
    mutationFn: (pathId: string) => acceptLearningPath(pathId, addToCalendar),
    onSuccess: (result, pathId) => {
      const slots = queryClient.getQueryData<LearningPath>(learningPathKeys.path(pathId))?.pending_schedule;
      const timed = Boolean(addToCalendar && slots && !slots.clear && slots.slots?.length);
      store(result.path);
      refreshAll();
      void queryClient.invalidateQueries({ queryKey: plannerKeys.all });
      setNotice({
        tone: result.planner_error ? "error" : "ok",
        text: result.planner_error
          ? "بدأ مسارك، لكن تعذّرت إضافة خطواته إلى خطة التعلّم. سنحاول مجددًا لاحقًا."
          : result.schedule_error
            ? "بدأ مسارك وأضفنا خطواته إلى خطة التعلّم، لكن تعذّر توزيعها على أوقاتك. اختر أوقاتك من «مسارك في التقويم»."
            : timed
              ? "بدأ مسارك وأضفنا جلساته إلى تقويمك في الأوقات التي اخترتها، مع التذكيرات."
              : "بدأ مسارك وأضفنا خطواته إلى خطة التعلّم.",
      });
      router.push(routes.studentLearningPathDetail(result.path.path_id));
    },
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّر بدء المسار. حاول مجددًا.") }),
  });

  const archive = useMutation({
    mutationFn: (pathId: string) => archiveLearningPath(pathId),
    onSuccess: (path) => {
      store(path);
      refreshAll();
      setNotice({ tone: "ok", text: "أرشفنا المسار. يمكنك بناء مسار جديد متى شئت." });
      router.push(routes.studentLearningPath());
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
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّرت إضافة المنتجات إلى السلة.") }),
  });

  const planCourses = useMutation({
    mutationFn: (pathId: string) => addLearningPathPlanCourses(pathId),
    onSuccess: (result) => {
      store(result.path);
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

  /** Opens the builder; a running path is copied into a draft first (the running one stays as it is). */
  const startEditing = useMutation({
    mutationFn: (pathId: string) => forkLearningPathDraft(pathId),
    onSuccess: (path) => {
      store(path);
      router.push(routes.studentLearningPathEdit(path.path_id));
    },
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّر فتح المسار للتعديل.") }),
  });

  const edit = useMutation({
    mutationFn: ({ path, ops, source }: { path: LearningPath; ops: LearningPathEditOp[]; source?: "student" | "agent_edit" }) =>
      editLearningPath(path.path_id, ops, path.revision, source),
    // A tick shows at once; the server's path (with the new price) replaces it, or the error rolls it back.
    onMutate: ({ path, ops }) => {
      if (!ops.every((op) => op.op === "include")) return;
      const ticks = new Map(ops.map((op) => [op.step_id, Boolean(op.included)]));
      queryClient.setQueryData<LearningPath>(learningPathKeys.path(path.path_id), (old) =>
        old ? { ...old, steps: old.steps.map((step) => (ticks.has(step.step_id) ? { ...step, included: ticks.get(step.step_id) as boolean } : step)) } : old,
      );
    },
    onSuccess: (result, { path, ops }) => {
      store(result.path);
      setLastEdit({ changes: result.changes, warnings: result.warnings, before: result.before_total, after: result.after_total, ops });
      setNotice(null);
      // Editing a running path made a draft: keep working on the draft.
      if (result.path.path_id !== path.path_id) router.replace(routes.studentLearningPathEdit(result.path.path_id));
    },
    onError: (error, { path }) => {
      queryClient.setQueryData(learningPathKeys.path(path.path_id), path);
      if (error instanceof ApiError && error.status === 409) refreshAll();
      setNotice({ tone: "error", text: failure(error, "تعذّر حفظ التعديل. حاول مجددًا.") });
    },
  });

  const publish = useMutation({
    mutationFn: ({ pathId, mode }: { pathId: string; mode: LearningPathPublishMode }) => publishLearningPathDraft(pathId, mode),
    onSuccess: (result, { mode }) => {
      store(result.path);
      refreshAll();
      void queryClient.invalidateQueries({ queryKey: plannerKeys.all });
      setNotice({ tone: "ok", text: mode === "replace" ? "أصبح المسار المعدّل مسارك النشط، وبقيت خطواتك المنجزة محسوبة." : "حفظنا المسار ضمن مقترحاتك." });
      router.push(routes.studentLearningPathDetail(result.path.path_id));
    },
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّر حفظ المسار.") }),
  });

  const discard = useMutation({
    mutationFn: ({ pathId }: { pathId: string; backTo: string | null }) => discardLearningPathDraft(pathId),
    onSuccess: (_, { pathId, backTo }) => {
      queryClient.removeQueries({ queryKey: learningPathKeys.path(pathId) });
      refreshAll();
      router.push(backTo ? routes.studentLearningPathDetail(backTo) : routes.studentLearningPath());
    },
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّر حذف المسودة.") }),
  });

  const pause = useMutation({
    mutationFn: (pathId: string) => pauseLearningPath(pathId),
    onSuccess: (path) => {
      store(path);
      setNotice({ tone: "ok", text: "أوقفنا المسار مؤقتًا. لن نذكّرك بخطواته حتى تستأنفه." });
    },
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّر إيقاف المسار.") }),
  });

  const resume = useMutation({
    mutationFn: (pathId: string) => resumeLearningPath(pathId),
    onSuccess: (path) => {
      store(path);
      setNotice({ tone: "ok", text: "استأنفنا مسارك." });
    },
    onError: (error) => setNotice({ tone: "error", text: failure(error, "تعذّر استئناف المسار.") }),
  });

  const busy =
    accept.isPending ||
    archive.isPending ||
    cart.isPending ||
    planCourses.isPending ||
    startEditing.isPending ||
    edit.isPending ||
    publish.isPending ||
    discard.isPending ||
    pause.isPending ||
    resume.isPending;

  return { notice, setNotice, lastEdit, setLastEdit, addToCalendar, setAddToCalendar, accept, archive, cart, planCourses, startEditing, edit, publish, discard, pause, resume, busy };
}

export type PathActions = ReturnType<typeof usePathActions>;
