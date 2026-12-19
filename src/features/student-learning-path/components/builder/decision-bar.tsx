"use client";

import { CheckCircle2, LoaderCircle } from "lucide-react";

import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import type { LearningPath } from "@/lib/api/learning-paths";
import { formatNumber } from "@/lib/format";

import { carriedOver, countedSteps } from "../../model/path";
import type { PathActions } from "../../model/use-path-actions";

/**
 * What happens to the edits, said explicitly. A draft of the running path: replace it, keep both, or
 * drop the changes. A suggestion: start it (free) or go back to it.
 */
export function DecisionBar({ path, actions }: { path: LearningPath; actions: PathActions }) {
  const total = countedSteps(path).length;
  const kept = carriedOver(path);

  if (path.status === "draft") {
    const pending = actions.publish.isPending ? actions.publish.variables.mode : null;
    return (
      <div className="flex flex-col gap-3 rounded-panel border border-accent/60 bg-surface p-4 shadow-sm">
        <p className="m-0 text-sm leading-6">
          هذه نسخة معدّلة من مسارك النشط.
          {kept > 0 ? (
            <>
              {" "}
              <strong>
                {formatNumber(kept)} من {formatNumber(total)} خطوات محسوبة
              </strong>{" "}
              من تقدّمك وتنتقل معك إن استبدلت المسار.
            </>
          ) : null}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={actions.busy} onClick={() => actions.publish.mutate({ pathId: path.path_id, mode: "replace" })}>
            {pending === "replace" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <CheckCircle2 aria-hidden="true" className="size-4" />}
            استبدال المسار الحالي
          </Button>
          <Button variant="soft" disabled={actions.busy} onClick={() => actions.publish.mutate({ pathId: path.path_id, mode: "save_new" })}>
            {pending === "save_new" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            حفظ كمسار جديد
          </Button>
          <Button variant="ghost" disabled={actions.busy} onClick={() => actions.discard.mutate({ pathId: path.path_id, backTo: path.supersedes_path_id ?? null })}>
            إبقاء الحالي (تجاهل التعديلات)
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4 shadow-sm">
      <p className="m-0 text-sm leading-6 text-fg-muted">تُحفظ تعديلاتك على هذا المقترح أولًا بأول. بدء المسار مجاني، والشراء منفصل.</p>
      <div className="flex flex-wrap gap-2">
        {path.status === "proposed" ? (
          <Button disabled={actions.busy} onClick={() => actions.accept.mutate(path.path_id)}>
            {actions.accept.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <CheckCircle2 aria-hidden="true" className="size-4" />}
            ابدأ المسار مجانًا
          </Button>
        ) : null}
        <ButtonLink variant="soft" href={routes.studentLearningPathDetail(path.path_id)}>
          تم
        </ButtonLink>
      </div>
    </div>
  );
}
