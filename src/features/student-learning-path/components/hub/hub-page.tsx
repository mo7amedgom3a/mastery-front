"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Columns3, LoaderCircle, Map as MapIcon, MessageSquareText, Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { learningPathKeys, learningPathQueries, type LearningPath } from "@/lib/api/learning-paths";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { HUB_GROUP_LABELS, hubGroupOf, type HubGroup } from "../../model/status";
import { usePathActions } from "../../model/use-path-actions";
import { MemoryPanel } from "../memory-panel";
import { PlannerChat } from "../planner-chat";
import { PathCard, toCardData, type PathCardData } from "./path-card";

const GROUPS: readonly HubGroup[] = ["active", "suggested", "archived"];

/**
 * «مسار التعلّم»: every path the student has, grouped (نشط الآن · مقترحات · مؤرشفة), the one rule
 * about how many can run, compare, and a new path (wizard or chat).
 */
export function LearningPathHub() {
  const params = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  // A path the advisor chat started is built in the background: look again until it is done.
  const home = useQuery({ ...learningPathQueries.home(), refetchInterval: (query) => (query.state.data?.building ? 4000 : false) });
  const actions = usePathActions();
  const [chatOpen, setChatOpen] = useState(params.get("replan") === "1");
  const [group, setGroup] = useState<HubGroup | null>(null);

  // Back from paying for the plan the path recommends (`?plan_subscribed=<path id>`): add the path's
  // courses to the new subscription once, then drop the parameter so a reload does not repeat it.
  const subscribedPathId = params.get("plan_subscribed");
  const { mutate: addPlanCourses } = actions.planCourses;
  const { setNotice } = actions;
  const planHandled = useRef(false);
  const planChecks = useRef(0);
  const { refetch: refetchHome } = home;

  // The background build finished: show the new path, or open the chat with the planner's question.
  const building = Boolean(home.data?.building);
  const wasBuilding = useRef(false);
  const knownPaths = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!home.data?.enabled) return;
    const ids = new Set(
      [home.data.current, home.data.proposal, ...(home.data.saved ?? []), ...home.data.history].filter(Boolean).map((p) => p!.path_id),
    );
    if (building) {
      if (!wasBuilding.current) knownPaths.current = ids;
      wasBuilding.current = true;
      return;
    }
    if (!wasBuilding.current) return;
    wasBuilding.current = false;
    void queryClient.invalidateQueries({ queryKey: learningPathKeys.all });
    const before = knownPaths.current ?? new Set<string>();
    const fresh = [...ids].find((id) => !before.has(id));
    if (fresh) router.push(routes.studentLearningPathDetail(fresh));
    else setChatOpen(true);
  }, [building, home.data, queryClient, router]);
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
    router.replace(path ? routes.studentLearningPathDetail(path.path_id) : routes.studentLearningPath(), { scroll: false });
    if (!path || !plan) return;
    window.setTimeout(() => {
      if (!plan.subscribed) setNotice({ tone: "error", text: "ما زلنا نفعّل اشتراكك. حدّث الصفحة بعد قليل ثم أضف دورات المسار إلى اشتراكك." });
      else if (plan.pending_count > 0) addPlanCourses(path.path_id);
    }, 0);
  }, [subscribedPathId, home.data, refetchHome, router, addPlanCourses, setNotice]);

  if (home.isPending) return <Skeleton className="h-96" />;
  if (home.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-panel border border-line p-5">
        <p className="m-0">تعذّر تحميل مساراتك الآن.</p>
        <Button variant="soft" onClick={() => void home.refetch()}>
          إعادة المحاولة
        </Button>
      </div>
    );
  }
  if (!home.data.enabled) {
    return <p className="m-0 rounded-panel border border-line p-5 text-fg-muted">مخطِّط المسار الذكي غير متاح بعد. ترقّب إطلاقه قريبًا.</p>;
  }

  const { current, proposal, saved = [], history, concurrency } = home.data;
  const seen = new Set<string>();
  const cards: PathCardData[] = [];
  for (const item of [current ? toCardData(current) : null, proposal ? toCardData(proposal) : null, ...saved, ...history]) {
    if (!item || seen.has(item.path_id)) continue;
    seen.add(item.path_id);
    cards.push(item);
  }
  const byGroup = (key: HubGroup) => cards.filter((card) => hubGroupOf(card.status) === key);
  const available = GROUPS.filter((key) => byGroup(key).length > 0);
  const shown = group && available.includes(group) ? group : (available[0] ?? "active");
  const comparable = cards.filter((card) => hubGroupOf(card.status) !== "archived");
  const maxSaved = concurrency?.max_saved ?? 3;

  const onPath = (path: LearningPath) => {
    void queryClient.invalidateQueries({ queryKey: learningPathKeys.all });
    setChatOpen(false);
    router.push(routes.studentLearningPathDetail(path.path_id));
  };

  const buildingNotice = building ? (
    <div role="status" className="flex items-center gap-3 rounded-panel border border-accent/30 bg-accent/5 p-4 text-sm">
      <LoaderCircle aria-hidden="true" className="size-5 shrink-0 animate-spin fill-none text-accent" />
      <p className="m-0">يبني المخطِّط مسارك الآن من طلبك في المستشار. سيظهر هنا خلال دقيقة تقريبًا، وإن احتاج معلومة سيسألك عنها.</p>
    </div>
  ) : null;

  const chat = (
    <div id="learning-path-chat" className="scroll-mt-[calc(var(--header-h)+1rem)]">
      <PlannerChat
        mode={current ? "replan" : "build"}
        hasPath={Boolean(current)}
        onPath={onPath}
        onTurnEnd={() => void queryClient.invalidateQueries({ queryKey: learningPathKeys.memory() })}
        onClose={cards.length > 0 ? () => setChatOpen(false) : undefined}
      />
    </div>
  );

  if (cards.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        {buildingNotice}
        <EmptyState
          icon={MapIcon}
          title="ابدأ مسارك الأول"
          action={
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={routes.studentLearningPathNew}>ابنِ مسارك خطوة بخطوة</ButtonLink>
              <ButtonLink variant="ghost" href={routes.studentPlanner()}>
                <CalendarDays aria-hidden="true" className="size-4" />
                خطة التعلّم
              </ButtonLink>
              <Button variant="soft" onClick={() => setChatOpen(true)}>
                <MessageSquareText aria-hidden="true" className="size-4 fill-none" />
                تحدّث مع المخطِّط
              </Button>
            </div>
          }
        >
          نسألك عن هدفك ووقتك وميزانيتك، ثم نبني لك مسارًا من مراحل: دورات ومختبرات واستشارات تناسبك.
        </EmptyState>
        {chatOpen ? chat : null}
        <MemoryPanel />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {buildingNotice}
      {actions.notice ? (
        <p role={actions.notice.tone === "error" ? "alert" : "status"} className={actions.notice.tone === "error" ? "m-0 text-coral" : "m-0 text-green"}>
          {actions.notice.text}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="مساراتي" className="flex flex-wrap gap-2">
          {available.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={shown === key}
              onClick={() => setGroup(key)}
              className={cn(buttonClass({ variant: shown === key ? "secondary" : "soft", size: "sm" }))}
            >
              {HUB_GROUP_LABELS[key]}
              <span className="text-xs opacity-70">{formatNumber(byGroup(key).length)}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {/* The planner calendar lives under «مسار التعلّم» (one sidebar entry since 2026-12-22). */}
          <ButtonLink variant="soft" size="sm" href={routes.studentPlanner()}>
            <CalendarDays aria-hidden="true" className="size-4" />
            خطة التعلّم
          </ButtonLink>
          {comparable.length >= 2 ? (
            <ButtonLink variant="soft" size="sm" href={routes.studentLearningPathCompare(comparable.slice(0, 3).map((card) => card.path_id))}>
              <Columns3 aria-hidden="true" className="size-4 fill-none" />
              قارن
            </ButtonLink>
          ) : null}
          <ButtonLink size="sm" href={routes.studentLearningPathNew}>
            <Plus aria-hidden="true" className="size-4" />
            مسار جديد
          </ButtonLink>
        </div>
      </div>

      <p className="m-0 text-sm text-fg-muted">مسار نشط واحد في كل مرة؛ ويمكنك حفظ حتى {formatNumber(maxSaved)} مسارات مقترحة ومسودات للمقارنة بينها.</p>

      <div role="tabpanel" aria-label={HUB_GROUP_LABELS[shown]} className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {byGroup(shown).map((card) => (
          <PathCard key={card.path_id} path={card} highlight={card.path_id === current?.path_id} />
        ))}
      </div>

      {chatOpen ? (
        chat
      ) : (
        <button
          type="button"
          onClick={() => {
            setChatOpen(true);
            requestAnimationFrame(() => document.getElementById("learning-path-chat")?.scrollIntoView({ behavior: "smooth", block: "start" }));
          }}
          className="flex cursor-pointer items-center gap-3 rounded-panel border border-dashed border-line p-4 text-start text-sm text-fg-muted hover:border-accent hover:text-fg"
        >
          <MessageSquareText aria-hidden="true" className="size-5 shrink-0 fill-none text-accent" />
          {current ? "تحدّث مع المخطِّط لإعادة تخطيط مسارك (تأخّرت، تغيّرت ميزانيتك، أو هدفك)" : "تحدّث مع المخطِّط لبناء مسار بالمحادثة"}
        </button>
      )}

      <MemoryPanel />
    </div>
  );
}
