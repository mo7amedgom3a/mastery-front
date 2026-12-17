"use client";

import { useMutation } from "@tanstack/react-query";
import { ChevronDown, Download, LoaderCircle, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button } from "@/components/ui/button";
import { studyArtifactPdf, type StudyArtifactDetail, type StudyCitation, type StudySection, type StudyStatement } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { PointsEstimate, PointsUsedUp } from "../components/points";
import { InlineCitations } from "../components/study-answer";
import { artifactKindLabel } from "../model/copy";
import { costOf, itemBlock, usePoints } from "../model/points";
import type { useStudyItems } from "../model/use-study-items";
import { Frame } from "../practice/frame";

const MAX_NOTE = 300;
/** From this many sections a guide is long enough to need a way around it. */
const CONTENTS_FROM = 4;

/** A study guide, a briefing or a timeline: every statement with its sources, its versions, and the PDF. */
export default function DocumentView({
  item,
  items,
  onOpen,
  onClose,
}: {
  item: StudyArtifactDetail;
  items: ReturnType<typeof useStudyItems>;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const [renewing, setRenewing] = useState(false);
  const sections = useRef(new Map<string, HTMLElement>());
  const latest = item.versions[0];
  const outdated = latest !== undefined && latest.version > item.version;

  const pdf = useMutation({
    mutationFn: () => studyArtifactPdf(item.artifact_id),
    // The link answers with a file to save, so the page stays.
    onSuccess: ({ url }) => window.location.assign(url),
  });

  const versions =
    item.versions.length > 1 ? (
      <select
        aria-label="النسخة"
        value={item.artifact_id}
        onChange={(event) => onOpen(event.target.value)}
        className="ma-select w-auto shrink-0 text-sm"
      >
        {item.versions.map((version) => (
          <option key={version.artifact_id} value={version.artifact_id}>
            النسخة {formatNumber(version.version)}
          </option>
        ))}
      </select>
    ) : null;

  const footer = renewing ? (
    <RenewForm
      items={items}
      onCancel={() => {
        items.clearRegenerateError();
        setRenewing(false);
      }}
      kind={item.kind}
      onSend={async (note) => onOpen(await items.regenerate(item.artifact_id, note))}
    />
  ) : (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
      {pdf.isError ? (
        <p role="alert" className="m-0 text-sm leading-6 text-danger">
          تعذّر تجهيز الملف. حاول مجددًا بعد قليل.
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button size="sm" className="flex-1 sm:flex-none" disabled={pdf.isPending} onClick={() => pdf.mutate()}>
          {pdf.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Download aria-hidden="true" className="size-4" />}
          {pdf.isPending ? "يجهّز الملف…" : "تحميل PDF"}
        </Button>
        <Button size="sm" variant="soft" className="flex-1 sm:flex-none" onClick={() => setRenewing(true)}>
          <RefreshCw aria-hidden="true" className="size-4" />
          نسخة جديدة
        </Button>
      </div>
    </div>
  );

  return (
    <Frame title={item.title} kind={artifactKindLabel(item.kind)} aside={versions} footer={footer} onClose={onClose}>
      {outdated ? (
        <p role="status" className="m-0 flex flex-wrap items-center gap-x-2 rounded-ctl bg-(--fill-soft) px-3 py-2 text-sm leading-6">
          هذه نسخة أقدم.
          <button type="button" onClick={() => onOpen(latest.artifact_id)} className="min-h-9 cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-fg underline underline-offset-4">
            افتح الأحدث
          </button>
        </p>
      ) : null}
      {item.sections.length >= CONTENTS_FROM ? (
        <details className="group/contents rounded-ctl bg-(--fill-soft)">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            المحتويات
            <ChevronDown aria-hidden="true" className="size-4 text-fg-muted transition-transform group-open/contents:rotate-180" />
          </summary>
          <ol dir={item.language === "en" ? "ltr" : "rtl"} aria-label="المحتويات" className="m-0 flex list-none flex-col gap-0.5 p-2 pt-0">
            {item.sections.map((section, index) => (
              <li key={section.id}>
                <button
                  type="button"
                  onClick={() => {
                    const target = sections.current.get(section.id);
                    target?.scrollIntoView({ block: "start" });
                    target?.focus({ preventScroll: true });
                  }}
                  className="flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-ctl border-0 bg-transparent px-2 py-1 text-start font-[inherit] text-sm text-fg hover:bg-(--fill-soft-active)"
                >
                  <span className="w-5 shrink-0 text-center text-fg-muted tabular-nums">{formatNumber(index + 1)}</span>
                  <BidiText text={section.heading} />
                </button>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      <div dir={item.language === "en" ? "ltr" : "rtl"} lang={item.language} className="flex flex-col gap-8">
        {item.sections.map((section) => (
          <section key={section.id} aria-labelledby={`study-${section.id}`} className="flex flex-col gap-4">
            <h3
              id={`study-${section.id}`}
              tabIndex={-1}
              ref={(node) => {
                if (node) sections.current.set(section.id, node);
                else sections.current.delete(section.id);
              }}
              // The header of the page already names a timeline.
              className={section.style === "timeline" ? "sr-only" : "m-0 scroll-mt-4 border-b border-line pb-2 text-lg leading-8 font-bold outline-none"}
            >
              <BidiText text={section.heading} />
            </h3>
            <SectionItems section={section} citations={item.citations} />
          </section>
        ))}
      </div>
    </Frame>
  );
}

function SectionItems({ section, citations }: { section: StudySection; citations: readonly StudyCitation[] }) {
  if (section.style === "questions") {
    return (
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {section.items.map((item, index) => (
          <li key={item.id}>
            <details className="group rounded-ctl border border-line">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3 py-2 text-[15px] leading-7 font-semibold [&::-webkit-details-marker]:hidden">
                <span className="text-fg-muted tabular-nums">{formatNumber(index + 1)}</span>
                <BidiText text={item.label} className="min-w-0 flex-1" />
                <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-fg-muted transition-transform group-open:rotate-180" />
              </summary>
              <div className="border-t border-line px-3 py-3">
                <StatementText item={item} citations={citations} />
              </div>
            </details>
          </li>
        ))}
      </ol>
    );
  }
  if (section.style === "timeline") {
    return (
      <ol className="m-0 flex list-none flex-col p-0">
        {section.items.map((item, index) => (
          <li key={item.id} className="relative flex gap-4 pb-6 last:pb-0">
            {index < section.items.length - 1 ? <span aria-hidden="true" className="absolute start-[0.9375rem] top-9 bottom-1 w-0.5 bg-(--fill-soft-active)" /> : null}
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-(--fill-soft) text-sm font-bold text-fg tabular-nums">
              {formatNumber(index + 1)}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              {item.when ? (
                <p className="m-0 text-sm leading-6 font-semibold text-fg-muted">
                  <BidiText text={item.when} />
                </p>
              ) : null}
              <h4 className="m-0 text-base leading-7 font-bold">
                <BidiText text={item.label} />
              </h4>
              <StatementText item={item} citations={citations} />
            </div>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {section.items.map((item) => (
        <div key={item.id} className={cn(section.style === "terms" && "border-s-[3px] border-line ps-3")}>
          {item.label ? (
            <h4 className="m-0 text-base leading-7 font-bold">
              <BidiText text={item.label} />
            </h4>
          ) : null}
          <StatementText item={item} citations={citations} />
        </div>
      ))}
    </div>
  );
}

function StatementText({ item, citations }: { item: StudyStatement; citations: readonly StudyCitation[] }) {
  return (
    <p className="m-0 text-[15px] leading-8">
      <BidiText text={item.text} /> <InlineCitations numbers={item.sources} citations={citations} />
    </p>
  );
}

/** Asks what should change, if anything, then starts the next version. */
function RenewForm({ items, kind, onCancel, onSend }: { items: ReturnType<typeof useStudyItems>; kind: string; onCancel: () => void; onSend: (note: string) => Promise<void> }) {
  const [note, setNote] = useState("");
  const points = usePoints();
  const short = itemBlock(null, points, kind) === "points";
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  return (
    <form
      className="mx-auto flex w-full max-w-2xl flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        // `regenerateError` says why it did not start; the note stays.
        onSend(note.trim()).catch(() => undefined);
      }}
    >
      <div className="ma-field">
        <label htmlFor="study-note" className="ma-label">
          ما الذي تريد تغييره؟ (اختياري)
        </label>
        <input
          id="study-note"
          ref={field}
          dir="auto"
          value={note}
          maxLength={MAX_NOTE}
          onChange={(event) => setNote(event.target.value)}
          placeholder="مثل: أقصر، مع أمثلة أكثر"
          aria-describedby={items.regenerateError ? "study-note-error" : "study-note-hint"}
          className="ma-input text-base md:text-sm"
        />
      </div>
      {items.regenerateError ? (
        <p id="study-note-error" role="alert" className="m-0 text-sm leading-6 text-danger">
          {items.regenerateError}
        </p>
      ) : (
        <p id="study-note-hint" className="m-0 text-xs leading-5 text-fg-muted">
          {points ? "تبقى نسختك الحالية محفوظة." : "تُحسب من حد اليوم، وتبقى نسختك الحالية محفوظة."}
        </p>
      )}
      {points && short ? <PointsUsedUp points={points} needed={costOf(points, kind)?.maximum} /> : points ? <PointsEstimate points={points} kind={kind} /> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={items.regenerating || short}>
          {items.regenerating ? "يبدأ…" : "أنشئ نسخة جديدة"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={items.regenerating}>
          إلغاء
        </Button>
      </div>
    </form>
  );
}
