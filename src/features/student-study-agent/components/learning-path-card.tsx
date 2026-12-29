"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, LoaderCircle, Route as PathIcon } from "lucide-react";

import { BidiText } from "@/components/content/bidi";
import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { learningPathQueries, type LearningPathHome } from "@/lib/api/learning-paths";
import type { StudyAnswer } from "@/lib/api/study";

const POLL_MS = 5_000;
/** The path is saved a moment after the answer's own time, by another clock. */
const CLOCK_SLACK_MS = 5_000;

type Started = NonNullable<StudyAnswer["learning_path"]>;

/** Times from the learning-path API carry no zone; they are UTC. */
const time = (value: string) => Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`);

/** The first path made since the answer asked for one. */
function builtSince(home: LearningPathHome | undefined, startedAt: string) {
  if (!home) return null;
  const from = time(startedAt) - CLOCK_SLACK_MS;
  const paths = [home.current, home.proposal, ...(home.saved ?? []), ...home.history].flatMap((path) => (path?.created_at && time(path.created_at) >= from ? [{ id: path.path_id, title: path.title, at: time(path.created_at) }] : []));
  return paths.sort((a, b) => a.at - b.at)[0] ?? null;
}

/** The learning path this answer handed to the planner: being built, then the way to review and start it. */
export function LearningPathCard({ started }: { started: Started }) {
  const { data, isError } = useQuery({
    ...learningPathQueries.home(),
    // A list read before this answer does not know about its path.
    staleTime: 0,
    refetchInterval: ({ state }) => (state.data?.building && !builtSince(state.data, started.started_at) ? POLL_MS : false),
  });
  const path = builtSince(data, started.started_at);
  const building = !path && (data ? Boolean(data.building) : !isError);
  return (
    // Outside the link, so the link keeps its text as its name.
    <div role="status">
      <AppLink
        href={path ? routes.studentLearningPathDetail(path.id) : routes.studentLearningPath()}
        className="flex min-h-14 w-full max-w-md items-center gap-3 rounded-ctl border border-line px-3 py-2 text-sm text-fg no-underline hover:border-fg"
      >
        {building ? <LoaderCircle aria-hidden="true" className="size-5 shrink-0 animate-spin text-fg-muted" /> : <PathIcon aria-hidden="true" className="size-5 shrink-0 text-coral" />}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 leading-6 font-semibold">{path ? <BidiText text={path.title} /> : building ? "نبني مسارك الآن" : "مساراتك التعليمية"}</span>
          <span className="block text-xs leading-5 text-fg-muted">
            {path ? "جاهز: راجعه وعدّله ثم ابدأ" : building ? "يستغرق دقيقة أو دقيقتين، ويمكنك متابعة المحادثة" : isError ? "تعذّر معرفة حالة المسار. افتح صفحة المسار لتراه" : "لم يكتمل هذا المسار. افتح الصفحة لتبنيه من جديد"}
          </span>
        </span>
        <ArrowLeft aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
      </AppLink>
    </div>
  );
}
