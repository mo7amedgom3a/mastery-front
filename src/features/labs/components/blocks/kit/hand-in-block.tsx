"use client";

import { Check } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import type { LiveBlock } from "../../../api";
import { LabPanel } from "../../bits";
import { useKit } from "./runtime";

const DEFAULT_MAX = 8000;

/**
 * The `hand_in` block: an open written answer (an email, a plan, a justification). The text goes to
 * the server, which grades it at the end of the run against yes/no criteria; each one counts only
 * with a quote of the learner's own words. Handing in again before the end replaces the answer.
 */
export function HandInBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const key = String(props.key ?? "");
  const spec = kit.ai.spec?.submissions.find((item) => item.key === key);
  const max = spec?.max_length ?? DEFAULT_MAX;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What this tab handed in last; the server only says that something was sent.
  const [sentText, setSentText] = useState<string | null>(null);
  const sent = Boolean(kit.state.submissions[key]?.sent) || sentText !== null;
  const finished = Boolean(kit.result);
  const nextPage = typeof props.next_page === "string" ? props.next_page : "";
  const unchanged = sentText !== null && sentText === text.trim();

  const submit = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    const answer = await kit.ai.submit(key, value);
    setBusy(false);
    if (!answer.ok) {
      setError(answer.refused === "unavailable" ? "تعذّر إرسال إجابتك. حاول مرة أخرى." : "لم تُقبل الإجابة. راجع النص ثم أرسله مرة أخرى.");
      return;
    }
    setSentText(value);
    if (nextPage) kit.goTo(nextPage);
  };

  const title = kit.text(props.title) || kit.text(spec?.label) || "إجابتك";
  if (!spec) {
    return (
      <LabPanel title={title}>
        <p className="m-0 text-sm leading-7 text-fg-muted">لا توجد إجابة مكتوبة بالمفتاح «{key}» في هذا السيناريو.</p>
      </LabPanel>
    );
  }
  return (
    <LabPanel title={title} subtitle={kit.text(props.prompt) || undefined}>
      <div className="flex flex-col gap-3">
        <label className="sr-only" htmlFor={`${block.id}-answer`}>
          {title}
        </label>
        <textarea
          id={`${block.id}-answer`}
          value={text}
          onChange={(event) => setText(event.target.value.slice(0, max))}
          rows={Math.min(20, Math.max(3, Number(props.rows ?? 8) || 8))}
          disabled={finished || busy || !kit.ai.available}
          placeholder={kit.text(props.placeholder) || "اكتب إجابتك هنا…"}
          className="w-full resize-y rounded-ctl border border-line bg-surface px-3 py-2.5 text-sm leading-7 text-fg outline-none placeholder:text-fg-muted focus-visible:border-accent disabled:opacity-60"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-fg-muted tabular-nums">
            {text.length} / {max}
            {kit.ai.spec?.graded ? " · يُقيَّم ما تكتبه بنفسك: كل معيار يُحسب باقتباس من نصّك." : ""}
          </span>
          <div className="flex items-center gap-3">
            {sent && (unchanged || sentText === null) ? (
              <span role="status" className="inline-flex items-center gap-1 text-sm text-fg">
                <Check aria-hidden className="size-4 text-green" /> أُرسلت إجابتك
              </span>
            ) : null}
            <Button disabled={finished || busy || !text.trim() || unchanged || !kit.ai.available} onClick={() => void submit()}>
              {busy ? "جارٍ الإرسال…" : sent ? "أرسل النسخة المعدّلة" : kit.text(props.submit_label) || "إرسال"}
            </Button>
          </div>
        </div>
        {!kit.ai.available ? (
          <p className="m-0 text-xs leading-6 text-fg-muted">الإرسال يعمل عند تشغيل المعمل من رابط المعاينة أو بعد النشر.</p>
        ) : null}
        {error ? (
          <p role="alert" className="m-0 text-sm leading-6 text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </LabPanel>
  );
}
