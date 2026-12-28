"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ChevronsLeft, GraduationCap, MessagesSquare, Sparkles, TriangleAlert, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import {
  deleteStudyConversation,
  isMaking,
  studyKeys,
  studyQueries,
  updateStudyConversation,
  type StudyCitation,
  type StudyConversationDetail,
  type StudyConversationPatch,
  type StudyCourse,
  type StudyFile,
  type StudyHome,
  type StudyMode,
} from "@/lib/api/study";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/format";
import { trackAi } from "@/lib/observability/behavior";

import { ChatPanel } from "./components/chat-panel";
import { ItemPanel } from "./components/item-panel";
import { HistoryMenu } from "./components/history-menu";
import { CreateSection, ItemsList } from "./components/items-section";
import { SourcesPanel } from "./components/sources-panel";
import { MemoryButton, MemoryView } from "./components/memory-view";
import { DueCards, WeakTopics } from "./components/practice-section";
import { StudyPanel, type PanelTab } from "./components/study-panel";
import { COURSE_FORMS, FILE_FORMS, LESSON_FORMS, SOURCE_FORMS } from "./model/copy";
import { ALL_COURSES, FULL, countOf, filesOf, hasCourse, isAllCourses, toggleCourse, withoutMissing, type Selection, type StudyScope } from "./model/scope";
import { useStudyChat, type ChatSetup } from "./model/use-study-chat";
import { messageBlock, usePoints } from "./model/points";
import { useStudyItems } from "./model/use-study-items";

const DueCardsView = dynamic(() => import("./practice/cards-view").then((module) => module.DueCardsView), { ssr: false, loading: () => <Skeleton className="h-full min-h-80" /> });

/** `?item=` for today's cards from every deck, in place of one item's id. */
const DUE = "due";
/** `?item=` for what the agent remembers about the student. */
const MEMORY = "memory";

type View = "sources" | "chat" | "panel";

const VIEWS: { value: View; label: string; icon: LucideIcon }[] = [
  { value: "sources", label: "المصادر", icon: BookOpen },
  { value: "chat", label: "المحادثة", icon: MessagesSquare },
  { value: "panel", label: "الأدوات", icon: Sparkles },
];

/** «ماستري الذكي»: ask about your own lectures. The chat and the study tools side by side; the sources open over it. */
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
    ? [`ما أهم أفكار «${course.title}»؟`, `لخّص لي أول درس في «${course.title}»`, `ضع لي خطة لإنهاء «${course.title}»`, `اختبرني بثلاثة أسئلة من «${course.title}»`]
    : ["ماذا أذاكر اليوم؟", "كم أنجزت من كل دورة؟", "ضع لي خطة مذاكرة لآخر دورة لي", "اختبرني بثلاثة أسئلة من آخر دورة لي"];
}

/** `?course=` holds the product id, or its slug from cards that only know the LMS course. */
const isCourse = (course: StudyCourse, asked: string | null) => asked !== null && (course.course_id === asked || course.slug === asked);

function Workspace({ home }: { home: StudyHome }) {
  useEffect(() => trackAi("ai_opened", "study", { surface: "page" }), []);
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const conversationId = params.get("chat");
  const itemId = params.get("item");
  /** A phone shows one of the three at a time. */
  const [view, setView] = useState<View>("chat");
  /** The tools panel's tab: what to make, or what was made. */
  const [panelTab, setPanelTab] = useState<PanelTab>("create");
  /** From a laptop up: a drawer over the chat, or a column beside it where there is room. Open at first, so the sources show. */
  const [sourcesOpen, setSourcesOpen] = useState(true);
  /** Open at first is not a request to move the focus there. */
  const opened = useRef(false);
  /** The conversation whose sources were all cleared ("" for a new one). */
  const [cleared, setCleared] = useState<string | null>(null);
  const sources = useRef<HTMLElement>(null);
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
  const points = usePoints();
  const blockedBy = messageBlock(home.limits ?? null, points);
  const conversations = useQuery(studyQueries.conversations());
  const files = useQuery(studyQueries.files());
  const readyFiles = (files.data?.files ?? []).filter((file) => file.status === "ready");
  const current: ChatSetup = chat.conversation
    ? {
        mode: chat.conversation.mode as StudyMode,
        settings: chat.conversation.settings,
        scope: { course_ids: chat.conversation.course_ids, lesson_ids: chat.conversation.lesson_ids, file_ids: chat.conversation.file_ids ?? [] },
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

  const openItem = (id: string) => {
    items.seen(id);
    open(conversationId, { item: id, replace: itemId !== null });
  };
  /** «نتائجي», in view: on a phone the tools tab too. */
  const showResults = () => {
    setPanelTab("results");
    setView("panel");
  };

  // A deleted file is no longer a source, even in a conversation that chose it.
  const kept = files.data ? new Set(files.data.files.map((file) => file.file_id)) : null;
  const scope = withoutMissing(current.scope, kept) ?? ALL_COURSES;
  const selection: Selection = cleared === (conversationId ?? "") ? null : withoutMissing(current.scope, kept);
  const select = (next: Selection) => {
    setCleared(next ? null : (conversationId ?? ""));
    if (next) change({ scope: next });
  };
  const toggleSources = () => {
    setView("sources");
    setSourcesOpen((open) => !open);
  };
  const closeSources = () => {
    setSourcesOpen(false);
    document.getElementById("study-sources-toggle")?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!opened.current) {
      opened.current = true;
      return;
    }
    if (sourcesOpen) sources.current?.focus({ preventScroll: true });
  }, [sourcesOpen]);
  /** A file attached in the chat becomes one of this conversation's sources; "all" already takes in every file. */
  const attachFile = (file: StudyFile) => {
    if (selection && isAllCourses(selection)) return;
    const base = selection ?? ALL_COURSES;
    select({ ...base, file_ids: [...filesOf(base).filter((id) => id !== file.file_id), file.file_id] });
  };
  /** The student's courses a found card can add to this conversation; "all" already takes in every course. */
  const askable = new Set(home.courses.filter((course) => course.searchable_lessons > 0 && !hasCourse(selection, course.course_id)).map((course) => course.course_id));
  const askCourse = (courseId: string) => {
    const next = toggleCourse(selection, courseId, { courses: home.courses.filter((course) => course.searchable_lessons > 0).map((course) => course.course_id), files: readyFiles.map((file) => file.file_id) });
    // Too many sources to add one more: this course alone.
    select(next === FULL ? { ...ALL_COURSES, course_ids: [courseId] } : next);
  };
  /** Asks in the open conversation when its sources include these lessons and files, otherwise in a new one about their courses and files. */
  const askAbout = (question: string, sources: readonly Pick<StudyCitation, "course_id" | "lesson_id" | "file_id" | "locked">[]) => {
    const cited = sources.filter((citation) => !citation.locked);
    // What the conversation itself holds: one whose files were all deleted covers nothing.
    const held = current.scope;
    const covered =
      isAllCourses(held) ||
      cited.every((citation) =>
        citation.file_id ? filesOf(held).includes(citation.file_id) : held.course_ids.includes(citation.course_id) || held.lesson_ids.includes(citation.lesson_id),
      );
    const fresh = covered
      ? undefined
      : {
          course_ids: [...new Set(cited.filter((citation) => !citation.file_id).map((citation) => citation.course_id))],
          lesson_ids: [],
          file_ids: [...new Set(cited.flatMap((citation) => (citation.file_id ? [citation.file_id] : [])))],
        };
    chat.clearError();
    setCleared(null);
    open(fresh ? null : conversationId);
    void chat.send(question, fresh);
  };
  const askBlocked = chat.busy ? "انتظر حتى تكتمل الإجابة الحالية." : blockedBy === "day" ? "استخدمت رسائل اليوم كلها." : blockedBy === "points" ? "لا تكفي نقاطك لرسالة جديدة." : null;
  const single = scope.lesson_ids.length === 0 && filesOf(scope).length === 0 && scope.course_ids.length === 1 ? (home.courses.find((item) => item.course_id === scope.course_ids[0]) ?? null) : null;
  const onlyCourse = home.courses.length === 1 ? home.courses[0] : null;
  const nothingSearchable = home.courses.every((course) => course.searchable_lessons === 0);

  const everything = readyFiles.length > 0 ? "كل دوراتي وملفاتي" : "كل دوراتي";
  const sourcesLabel = selection === null ? "لا مصادر محددة" : isAllCourses(selection) ? everything : formatCount(countOf(selection), SOURCE_FORMS);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {nothingSearchable || unprepared ? (
        <p role="status" className="m-0 rounded-ctl bg-(--fill-soft) px-4 py-3 text-sm leading-6">
          {nothingSearchable
            ? "محاضرات دوراتك لم تُجهّز للمذاكرة بعد، لذلك لا يستطيع ماستري الذكي الإجابة منها الآن. يمكنك سؤاله عن تقدّمك ودرجات اختباراتك."
            : `محاضرات «${unprepared?.title}» لم تُجهّز للمذاكرة بعد. يمكنك السؤال من دوراتك الأخرى.`}
        </p>
      ) : null}
      <div className="relative flex min-h-0 flex-1">
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={closeSources}
          className={cn(
            "absolute inset-0 z-20 hidden cursor-default rounded-panel border-0 bg-black/30 transition-[opacity,visibility] duration-200 lg:block min-[1200px]:hidden",
            sourcesOpen ? "visible opacity-100" : "invisible opacity-0",
          )}
        />
        {/* A phone: one of the three tabs. A laptop: a drawer. A wide screen: a column that makes its own room. */}
        <div
          className={cn(
            "min-h-0 min-w-0 flex-1 transition-[translate,opacity,visibility,width] duration-200 motion-reduce:transition-none",
            view === "sources" ? "flex" : "hidden",
            "lg:absolute lg:inset-y-0 lg:start-0 lg:z-30 lg:flex lg:w-80 min-[1200px]:static min-[1200px]:flex-none min-[1200px]:overflow-hidden",
            sourcesOpen ? "min-[1200px]:w-[21rem]" : "lg:invisible lg:translate-x-6 lg:opacity-0 min-[1200px]:w-0 min-[1200px]:translate-x-0",
          )}
        >
          <section
            ref={sources}
            id="study-sources"
            tabIndex={-1}
            aria-label="المصادر"
            onKeyDown={(event) => {
              if (event.key === "Escape" && sourcesOpen) closeSources();
            }}
            className="flex min-h-0 w-full flex-col gap-3 rounded-panel border border-line bg-surface p-4 outline-none lg:shadow-lg min-[1200px]:w-80 min-[1200px]:shrink-0 min-[1200px]:shadow-none"
          >
            <header className="flex min-h-9 items-center justify-between gap-2">
              <h2 className="m-0 text-base leading-7 font-bold">المصادر</h2>
              <span className="text-[13px] leading-5 text-fg-muted lg:hidden">{sourcesLabel}</span>
              <button type="button" aria-label="إغلاق المصادر" title="إغلاق المصادر" onClick={closeSources} className="ma-btn ma-btn--bare ma-btn--icon -me-2 hidden size-10 min-h-10 lg:inline-flex">
                {/* Points to the edge the sidebar folds into: the start side. */}
                <ChevronsLeft aria-hidden="true" className="size-5 rtl:-scale-x-100" />
              </button>
            </header>
            <SourcesPanel courses={home.courses} partial={home.partial} selection={selection} onChange={select} />
          </section>
        </div>
        <div className={cn("min-h-0 min-w-0 flex-1 flex-col lg:flex", view === "chat" ? "flex" : "hidden")}>
          {itemId === DUE ? <DueCardsView onClose={() => open(conversationId)} /> : null}
          {itemId === MEMORY ? <MemoryView onClose={() => open(conversationId)} /> : null}
          {itemId && itemId !== DUE && itemId !== MEMORY ? <ItemPanel key={itemId} id={itemId} items={items} onOpen={openItem} onClose={() => open(conversationId)} onAsk={askAbout} askBlocked={askBlocked} /> : null}
          <ChatPanel
            hidden={itemId !== null}
            chat={chat}
            limits={home.limits ?? null}
            points={points}
            sourcesLabel={sourcesLabel}
            sourcesOpen={sourcesOpen}
            noSources={selection === null}
            making={items.items.filter(isMaking)}
            ready={items.fresh}
            onShowResults={showResults}
            history={
              <HistoryMenu
                conversations={conversations.data ?? (conversations.isError ? [] : undefined)}
                currentId={itemId ? null : conversationId}
                onOpen={(id) => {
                  chat.clearError();
                  open(id);
                }}
                onDelete={remove}
              />
            }
            starters={startersFor(single ?? onlyCourse)}
            files={files.data}
            onAttach={attachFile}
            onNew={() => {
              setSetup((value) => ({ ...value, mode: current.mode, settings: current.settings, scope: ALL_COURSES }));
              setCleared(null);
              chat.clearError();
              open(null);
            }}
            onToggleSources={toggleSources}
            onOpenItem={openItem}
            onOpenMemory={() => openItem(MEMORY)}
            askable={askable}
            onAskCourse={askCourse}
          />
        </div>
        <section
          aria-label="أدوات المذاكرة"
          className={cn("min-h-0 flex-col rounded-panel border border-line bg-surface p-4 lg:ms-4 lg:flex lg:w-80 lg:shrink-0", view === "panel" ? "flex min-w-0 flex-1 lg:flex-none" : "hidden")}
        >
          <StudyPanel
            tab={panelTab}
            onTab={setPanelTab}
            results={items.items.length}
            making={items.items.some(isMaking)}
            fresh={items.fresh.length}
            create={
              <CreateSection
                items={items}
                selection={selection && isAllCourses(selection) && onlyCourse && readyFiles.length === 0 ? { course_ids: [onlyCourse.course_id], lesson_ids: [] } : selection}
                sourcesText={sourcesText(scope, home.courses, readyFiles, everything)}
                limits={home.limits ?? null}
                points={points}
                onOpenSources={() => {
                  setView("sources");
                  setSourcesOpen(true);
                }}
                onCreated={() => setPanelTab("results")}
              />
            }
            library={
              <>
                <DueCards current={itemId === DUE} onOpen={() => openItem(DUE)} />
                <ItemsList
                  items={items}
                  currentId={itemId}
                  onOpen={openItem}
                  onDeleted={(id) => {
                    if (id === itemId) open(conversationId, { replace: true });
                  }}
                />
                <WeakTopics
                  askBlocked={askBlocked}
                  onAsk={(topic) => askAbout(`اشرح لي «${topic.topic}» من درس «${topic.lesson_name}»`, [{ ...topic, locked: false }])}
                />
                <MemoryButton current={itemId === MEMORY} onOpen={() => openItem(MEMORY)} />
              </>
            }
            mode={current.mode}
            settings={current.settings}
            onMode={(mode) => change({ mode })}
            onSettings={(settings) => change({ settings })}
          />
        </section>
      </div>
      <ViewTabs view={view} onView={setView} />
    </div>
  );
}

function sourcesText(scope: StudyScope, courses: StudyCourse[], files: readonly StudyFile[], everything: string): string {
  if (isAllCourses(scope)) return everything;
  const fileIds = filesOf(scope);
  if (scope.course_ids.length === 1 && scope.lesson_ids.length === 0 && fileIds.length === 0) {
    const title = courses.find((course) => course.course_id === scope.course_ids[0])?.title;
    if (title) return title;
  }
  if (fileIds.length === 1 && scope.course_ids.length === 0 && scope.lesson_ids.length === 0) {
    const name = files.find((file) => file.file_id === fileIds[0])?.name;
    if (name) return name;
  }
  return [
    scope.course_ids.length > 0 ? formatCount(scope.course_ids.length, COURSE_FORMS) : null,
    scope.lesson_ids.length > 0 ? formatCount(scope.lesson_ids.length, LESSON_FORMS) : null,
    fileIds.length > 0 ? formatCount(fileIds.length, FILE_FORMS) : null,
  ]
    .filter(Boolean)
    .join(" و");
}

/** On a phone, at the bottom under the thumb: one of the three at a time. */
function ViewTabs({ view, onView }: { view: View; onView: (view: View) => void }) {
  return (
    <div role="group" aria-label="أقسام الصفحة" className="flex shrink-0 gap-1 rounded-ctl bg-(--fill-soft) p-1 lg:hidden">
      {VIEWS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => onView(value)}
          className={cn(
            "flex min-h-12 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-ctl border-0 font-[inherit] text-xs font-semibold",
            view === value ? "bg-surface text-fg shadow-sm" : "bg-transparent text-fg-muted hover:text-fg",
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
          {label}
        </button>
      ))}
    </div>
  );
}
