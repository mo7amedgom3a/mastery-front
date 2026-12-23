"use client";

import { useQuery } from "@tanstack/react-query";
import { Waypoints } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { WeekGoalBar } from "@/features/student-learning-path/components/detail/schedule-card";
import { plannerQueries } from "@/lib/api/planner";
import { formatDateTime } from "@/lib/format";

/**
 * This week's goal of each scheduled learning path, above the calendar: minutes done against the goal (ticking a
 * session below moves it) and the next session. Nothing shows until a path is scheduled.
 */
export function GoalsStrip() {
  const goals = useQuery(plannerQueries.goals());
  const list = goals.data?.goals ?? [];
  if (list.length === 0) return null;
  return (
    <section aria-label="أهداف هذا الأسبوع" className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {list.map((goal) => (
        <article key={goal.schedule.schedule_id} className="relative flex flex-col gap-3 overflow-hidden rounded-panel border border-line bg-surface p-4 ps-5">
          <span aria-hidden="true" className="absolute inset-y-0 start-0 w-1.5 bg-lilac" style={goal.color ? { background: goal.color } : undefined} />
          <div className="flex items-center justify-between gap-2">
            <AppLink
              href={routes.studentLearningPathDetail(goal.schedule.learning_path_id)}
              className="inline-flex min-w-0 items-center gap-2 font-bold underline-offset-4 hover:underline"
            >
              <Waypoints aria-hidden="true" className="size-4 shrink-0 text-accent" />
              <span className="truncate">{goal.title ?? "مسار التعلّم"}</span>
            </AppLink>
          </div>
          <WeekGoalBar week={goal.week} />
          {goal.next_session ? (
            <p className="m-0 text-sm">
              <span className="text-fg-muted">الجلسة القادمة: </span>
              {formatDateTime(goal.next_session.starts_at)}
            </p>
          ) : null}
        </article>
      ))}
    </section>
  );
}
