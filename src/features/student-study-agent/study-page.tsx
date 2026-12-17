"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, GraduationCap, MessagesSquare, SlidersHorizontal, TriangleAlert, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import {
  deleteStudyConversation,
  studyKeys,
  studyQueries,
  updateStudyConversation,
  type StudyCitation,
  type StudyConversationDetail,
  type StudyConversationPatch,
  type StudyCourse,
  type StudyHome,
  type StudyMode,
} from "@/lib/api/study";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/format";

import { ChatPanel } from "./components/chat-panel";
import { ItemPanel } from "./components/item-panel";
import { ItemsSection } from "./components/items-section";
import { SourcesPanel } from "./components/sources-panel";
import { DueCards, WeakTopics } from "./components/practice-section";
import { StudyPanel } from "./components/study-panel";
import { COURSE_FORMS, LESSON_FORMS, modeLabel } from "./model/copy";
import { ALL_COURSES, isAllCourses, type StudyScope } from "./model/scope";
import { useStudyChat, type ChatSetup } from "./model/use-study-chat";
import { useStudyItems } from "./model/use-study-items";

const DueCardsView = dynamic(() => import("./practice/cards-view").then((module) => module.DueCardsView), { ssr: false, loading: () => <Skeleton className="h-full min-h-80" /> });

/** `?item=` for today's cards from every deck, in place of one item's id. */
const DUE = "due";

type View = "sources" | "chat" | "panel";

const VIEWS: { value: View; label: string; icon: LucideIcon }[] = [
  { value: "sources", label: "المصادر", icon: BookOpen },
  { value: "chat", label: "المحادثة", icon: MessagesSquare },
  { value: "panel", label: "المذاكرة", icon: SlidersHorizontal },
];

/** «ماستري الذكي»: ask about your own lectures. Sources, chat and study settings side by side. */
export function StudyPage() {
  const home = useQuery(studyQueries.home());

  if (home.isPending) return <Skeleton className="h-[60vh]" />;
  // 404: a backend older than this page.
  const missing = home.error instanceof ApiError && home.error.status === 404;
  if (home.isError && !missing) {
    return (
      <EmptyState
        icon={TriangleAlert}
        title="تعذّر فتح ماستري الذكي"
        action={
          <Button onClick={() => void home.refetch()} disabled={home.isFetching}>
            حاول مجددًا
          </Button>
        }
      >
        <p className="m-0">تحقق من اتصالك بالإنترنت ثم حاول مجددًا.</p>
      </EmptyState>
    );
  }
  if (!home.data?.enabled) {
    return (
      <EmptyState icon={TriangleAlert} title="ماستري الذكي غير متاح حاليًا" action={<ButtonLink href={routes.studentAccess}>اذهب إلى تعلّمي</ButtonLink>}>
        <p className="m-0">نعمل على إعادته قريبًا. دوراتك متاحة كالمعتاد.</p>
      </EmptyState>
    );
  }
  if (home.data.courses.length === 0) {
    return home.data.partial ? (
      <EmptyState
        icon={TriangleAlert}
        title="تعذّر تحميل دوراتك"
        action={
          <Button onClick={() => void home.refetch()} disabled={home.isFetching}>
            حاول مجددًا
          </Button>
        }
      >
        <p className="m-0">منصة التعلّم لا تستجيب الآن. حاول بعد قليل.</p>
      </EmptyState>
    ) : (
      <EmptyState icon={GraduationCap} title="يبدأ ماستري الذكي مع أول دورة لك" action={<ButtonLink href={routes.search}>تصفّح البرامج</ButtonLink>}>
        <p className="m-0">يجيبك من محاضرات دوراتك، ولا توجد في حسابك دورة فعّالة الآن.</p>
      </EmptyState>
    );
  }
  return <Workspace home={home.data} />;
}

/** Suggested first questions, about the selected course when there is one. */
function startersFor(course: StudyCourse | null): string[] {
  return course
    ? [`ما أهم أفكار «${course.title}»؟`, `لخّص لي أول درس في «${course.title}»`, `اختبرني بثلاثة أسئلة من «${course.title}»`]
    : ["ماذا أذاكر اليوم؟", "كم أنجزت من كل دورة؟", "اختبرني بثلاثة أسئلة من آخر دورة لي"];
}

/** `?course=` holds the product id, or its slug from cards that only know the LMS course. */
const isCourse = (course: StudyCourse, asked: string | null) => asked !== null && (course.course_id === asked || course.slug === asked);

function Workspace({ home }: { home: StudyHome }) {
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const conversationId = params.get("chat");
  const itemId = params.get("item");
  const [view, setView] = useState<View>("chat");
  // For a new conversation; «اسأل ماستري» on a course card opens with that course selected.
  const [setup, setSetup] = useState<ChatSetup>(() => {
    const course = home.courses.find((item) => isCourse(item, params.get("course")) && item.searchable_lessons > 0);
    return { mode: "direct", settings: {}, scope: course ? { course_ids: [course.course_id], lesson_ids: [] } : ALL_COURSES };
  });
  const asked = params.get("course");
  const unprepared = !conversationId && asked ? home.courses.find((item) => isCourse(item, asked) && item.searchable_lessons === 0) : undefined;

  /** A conversation (null: a new one), or an item over the conversation it was opened from. */
  const open = (id: string | null, { replace = false, item }: { replace?: boolean; item?: string } = {}) => {
    const query = new URLSearchParams({ ...(id ? { chat: id } : {}), ...(item ? { item } : {}) }).toString();
    const url = `${routes.studentMasteryAi()}${query ? `?${query}` : ""}`;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    setView("chat");
  };

  const chat = useStudyChat({ conversationId, setup, onStarted: (id) => open(id, { replace: true }) });
  const items = useStudyItems();
  const conversations = useQuery(studyQueries.conversations());
  const current: ChatSetup = chat.conversation
    ? {
        mode: chat.conversation.mode as StudyMode,
        settings: chat.conversation.settings,
        scope: { course_ids: chat.conversation.course_ids, lesson_ids: chat.conversation.lesson_ids },
      }
    : setup;

  // Changes to one conversation are sent one at a time, in order, so the last tick wins.
  const save = useMutation({
    scope: { id: "study-conversation" },
    mutationFn: ({ id, changes }: { id: string; changes: StudyConversationPatch }) => updateStudyConversation(id, changes),
    onError: (_error, { id }) => queryClient.invalidateQueries({ queryKey: studyKeys.conversation(id) }),
  });
  const change = (changes: Partial<ChatSetup>) => {
    // Also kept for the next new conversation, except its sources.
    setSetup((value) => ({ ...value, ...changes, scope: conversationId ? value.scope : (changes.scope ?? value.scope) }));
    if (!conversationId) return;
    const { scope, ...rest } = changes;
    queryClient.setQueryData<StudyConversationDetail>(studyKeys.conversation(conversationId), (detail) => (detail ? { ...detail, ...rest, ...scope } : detail));
    save.mutate({ id: conversationId, changes: changes as StudyConversationPatch });
  };

  const remove = async (id: string) => {
    await deleteStudyConversation(id);
    queryClient.setQueryData(studyKeys.conversations(), (list: typeof conversations.data) => list?.filter((item) => item.conversation_id !== id));
    if (id === conversationId) open(null, { replace: true, item: itemId ?? undefined });
    queryClient.removeQueries({ queryKey: studyKeys.conversation(id) });
  };

  const openItem = (id: string) => open(conversationId, { item: id, replace: itemId !== null });

  const { scope } = current;
  /** Asks in the open conversation when its sources include these lessons, otherwise in a new one about their courses. */
  const askAbout = (question: string, sources: readonly Pick<StudyCitation, "course_id" | "lesson_id" | "locked">[]) => {
    const cited = sources.filter((citation) => !citation.locked);
    const covered =
      isAllCourses(scope) || cited.every((citation) => scope.course_ids.includes(citation.course_id) || scope.lesson_ids.includes(citation.lesson_id));
    const fresh = covered ? undefined : { course_ids: [...new Set(cited.map((citation) => citation.course_id))], lesson_ids: [] };
    chat.clearError();
    open(fresh ? null : conversationId);
    void chat.send(question, fresh);
  };
  const askBlocked = chat.busy ? "انتظر حتى تكتمل الإجابة الحالية." : home.limits && home.limits.messages_left <= 0 ? "استخدمت رسائل اليوم كلها." : null;
  const single = scope.lesson_ids.length === 0 && scope.course_ids.length === 1 ? (home.courses.find((item) => item.course_id === scope.course_ids[0]) ?? null) : null;
  const onlyCourse = home.courses.length === 1 ? home.courses[0] : null;
  const nothingSearchable = home.courses.every((course) => course.searchable_lessons === 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <ViewTabs view={view} onView={setView} className="lg:hidden" />
      {nothingSearchable || unprepared ? (
        <p role="status" className="m-0 rounded-ctl bg-(--fill-soft) px-4 py-3 text-sm leading-6">
          {nothingSearchable
            ? "محاضرات دوراتك لم تُجهّز للمذاكرة بعد، لذلك لا يستطيع ماستري الذكي الإجابة منها الآن. يمكنك سؤاله عن تقدّمك ودرجات اختباراتك."
            : `محاضرات «${unprepared?.title}» لم تُجهّز للمذاكرة بعد. يمكنك السؤال من دوراتك الأخرى.`}
        </p>
      ) : null}
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_17rem]">
        <Side title="المصادر" className={cn(view === "sources" ? "flex" : "hidden", view === "panel" ? "lg:hidden xl:flex" : "lg:flex")} tabs={<ViewTabs view={view} onView={setView} side className="hidden lg:flex xl:hidden" />}>
          <SourcesPanel courses={home.courses} partial={home.partial} scope={scope} onChange={(next) => change({ scope: next })} />
        </Side>
        <div className={cn("min-h-0 min-w-0 flex-col lg:order-none lg:flex", view === "chat" ? "flex" : "hidden")}>
          {itemId === DUE ? <DueCardsView onClose={() => open(conversationId)} /> : null}
          {itemId && itemId !== DUE ? <ItemPanel key={itemId} id={itemId} items={items} onOpen={openItem} onClose={() => open(conversationId)} onAsk={askAbout} askBlocked={askBlocked} /> : null}
          <ChatPanel
            hidden={itemId !== null}
            // A fresh box and scroll position per conversation; the first answer keeps the panel it was asked in.
            chat={chat}
            limits={home.limits ?? null}
            sourcesText={sourcesText(scope, home.courses)}
            modeText={modeLabel(current.mode)}
            starters={startersFor(single ?? onlyCourse)}
            onNew={() => {
              setSetup((value) => ({ ...value, mode: current.mode, settings: current.settings, scope: ALL_COURSES }));
              chat.clearError();
              open(null);
            }}
            onOpenSources={() => setView("sources")}
            onOpenMode={() => setView("panel")}
            onOpenItem={openItem}
          />
        </div>
        <Side
          title="المذاكرة"
          className={cn(view === "panel" ? "flex lg:-order-1 xl:order-none" : "hidden xl:flex")}
          tabs={<ViewTabs view={view} onView={setView} side className="hidden lg:flex xl:hidden" />}
        >
          <StudyPanel
            items={
              <>
                <DueCards current={itemId === DUE} onOpen={() => openItem(DUE)} />
                <WeakTopics
                  askBlocked={askBlocked}
                  onAsk={(topic) => askAbout(`اشرح لي «${topic.topic}» من درس «${topic.lesson_name}»`, [{ ...topic, locked: false }])}
                />
                <ItemsSection
                  items={items}
                  scope={isAllCourses(scope) && onlyCourse ? { course_ids: [onlyCourse.course_id], lesson_ids: [] } : scope}
                  sourcesText={sourcesText(scope, home.courses)}
                  limits={home.limits ?? null}
                  currentId={itemId}
                  onOpen={openItem}
                  onDeleted={(id) => {
                    if (id === itemId) open(conversationId, { replace: true });
                  }}
                />
              </>
            }
            mode={current.mode}
            settings={current.settings}
            onMode={(mode) => change({ mode })}
            onSettings={(settings) => change({ settings })}
            limits={home.limits ?? null}
            conversations={conversations.data ?? []}
            currentId={itemId ? null : conversationId}
            onOpen={(id) => {
              chat.clearError();
              open(id);
            }}
            onDelete={remove}
          />
        </Side>
      </div>
    </div>
  );
}

function sourcesText(scope: StudyScope, courses: StudyCourse[]): string {
  if (isAllCourses(scope)) return "كل دوراتي";
  if (scope.course_ids.length === 1 && scope.lesson_ids.length === 0) {
    const title = courses.find((course) => course.course_id === scope.course_ids[0])?.title;
    if (title) return title;
  }
  return [
    scope.course_ids.length > 0 ? formatCount(scope.course_ids.length, COURSE_FORMS) : null,
    scope.lesson_ids.length > 0 ? formatCount(scope.lesson_ids.length, LESSON_FORMS) : null,
  ]
    .filter(Boolean)
    .join(" و");
}

function Side({ title, tabs, className, children }: { title: string; tabs: ReactNode; className: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={cn("min-h-0 flex-col gap-3 rounded-panel border border-line bg-surface p-3", className)}>
      {tabs}
      <h2 className="m-0 px-1 text-base font-bold lg:sr-only xl:not-sr-only">{title}</h2>
      {children}
    </section>
  );
}

/**
 * One panel at a time on a phone (three tabs). Beside the chat on a laptop, the side column switches between
 * sources and study settings (two tabs). A wide screen shows all three and no tabs.
 */
function ViewTabs({ view, onView, side = false, className }: { view: View; onView: (view: View) => void; side?: boolean; className: string }) {
  const active = side && view === "chat" ? "sources" : view;
  return (
    <div role="group" aria-label="أقسام الصفحة" className={cn("flex gap-1 rounded-ctl bg-(--fill-soft) p-1", className)}>
      {VIEWS.filter((item) => !side || item.value !== "chat").map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={active === value}
          onClick={() => onView(value)}
          className={cn(
            "flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-ctl border-0 font-[inherit] text-sm font-semibold",
            active === value ? "bg-surface text-fg shadow-sm" : "bg-transparent text-fg-muted hover:text-fg",
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </button>
      ))}
    </div>
  );
}
