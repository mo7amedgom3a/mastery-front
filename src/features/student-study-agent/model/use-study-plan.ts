import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { ApiError } from "@/lib/api/client";
import { plannerKeys } from "@/lib/api/planner";
import { neededMinutes, planFromError, previewStudyPlan, saveStudyPlan, studyErrorCode, studyKeys, type StudyPlan, type StudyPlanChoices } from "@/lib/api/study";

import { planErrorText } from "./copy";

type Problem = { text: string; neededMinutes: number | null };

const problemOf = (cause: unknown): Problem => ({ text: planErrorText(studyErrorCode(cause)), neededMinutes: neededMinutes(cause) });

/**
 * One draft: each change is worked out by the server, then saved as it is shown.
 * `draftId` is the message the draft came in, and it is saved once however often it is sent.
 */
export function useStudyPlan(draft: StudyPlan, draftId: string) {
  const queryClient = useQueryClient();
  const [plan, setPlan] = useState(draft);
  /** What the student asked for; ahead of `plan` while the server works it out, or when it can't. */
  const [choices, setChoices] = useState(draft.choices);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const latest = useRef(0);
  const busy = useRef(false);

  const preview = async (next: StudyPlanChoices) => {
    // A change made while an older one is being worked out wins.
    const turn = ++latest.current;
    setChoices(next);
    setWorking(true);
    setProblem(null);
    setSaveError(null);
    try {
      const made = await previewStudyPlan(next);
      if (turn !== latest.current) return;
      setPlan(made);
      setChoices(made.choices);
    } catch (cause) {
      if (turn === latest.current) setProblem(problemOf(cause));
    } finally {
      if (turn === latest.current) setWorking(false);
    }
  };

  const save = async (replaceCurrent: boolean) => {
    if (busy.current || working || problem) return;
    busy.current = true;
    setSaving(true);
    setSaveError(null);
    const body = { ...plan.choices, draft_id: draftId, fingerprint: plan.fingerprint, replace_current: replaceCurrent, locale: "ar" as const };
    try {
      await saveStudyPlan(body).catch((cause: unknown) => {
        if (cause instanceof ApiError && cause.status < 500) throw cause;
        return saveStudyPlan(body);
      });
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: plannerKeys.all });
      // Opened again, the conversation says this draft is in the planner.
      void queryClient.invalidateQueries({ queryKey: [...studyKeys.all, "conversation"] });
    } catch (cause) {
      const changed = planFromError(cause);
      if (changed) {
        setPlan(changed);
        setChoices(changed.choices);
      }
      setSaveError(planErrorText(studyErrorCode(cause)));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return {
    plan,
    choices,
    working,
    problem,
    saving,
    saveError,
    saved: saved || Boolean(draft.saved_plan_id),
    savedNow: saved,
    change: (part: Partial<StudyPlanChoices>) => void preview({ ...choices, ...part }),
    retry: () => void preview(choices),
    save: (replaceCurrent: boolean) => void save(replaceCurrent),
  };
}
