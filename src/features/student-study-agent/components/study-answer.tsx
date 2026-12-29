"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Copy, MessageCirclePlus, Search } from "lucide-react";
import type { Route } from "next";
import { createContext, useContext, useState, type ReactNode } from "react";

import { BidiText, textDir } from "@/components/content/bidi";
import { ChatMarkdown, chatMarkdownComponents } from "@/components/content/chat-markdown";
import { AppLink } from "@/components/ui/app-link";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { productTypeLabel } from "@/features/student-dashboard/model/products";
import { isMaking, studyQueries, type StudyAnswer, type StudyArtifactRef, type StudyCitation, type StudySuggestion } from "@/lib/api/study";
import { formatNumber } from "@/lib/format";
import { catalogProductHref } from "@/lib/shop/product-links";

import { artifactErrorText, artifactKindLabel, artifactProgressText } from "../model/copy";
import { ArtifactIcon } from "./artifact-icon";
import { CitationPopover } from "./citation-popover";
import { LearningPathCard } from "./learning-path-card";
import { RememberedNotes } from "./memory-view";
import { SourceList } from "./source-list";
import { StudyPlanCard } from "./study-plan-card";

const CITATION = /\[\^(\d{1,3})\]/g;
const CITATION_HREF = /^#source-(\d{1,3})$/;
/** A citation still being typed at the end of a preview. */
const OPEN_CITATION = /\s*\[\^?\d*$/;

/** A small grey number above the line, so the text reads without stopping at it. */
const CHIP = "px-0.5 align-super text-[11px] leading-none font-medium text-fg-muted tabular-nums";

const Citations = createContext<readonly StudyCitation[]>([]);

function CitationChip({ number }: { number: number }) {
  const citation = useContext(Citations).find((item) => item.number === number);
  // While the answer is being written its sources are not checked yet, so the number does not open.
  if (!citation) return <span className={CHIP}>{formatNumber(number)}</span>;
  return (
    <CitationPopover
      citation={citation}
      label={`المصدر ${formatNumber(number)}: ${citation.lesson_name}`}
      // The invisible edge makes a small number easy to tap.
      className={`${CHIP} relative cursor-pointer rounded-chip border-0 bg-transparent py-0 font-[inherit] after:absolute after:-inset-x-1 after:-inset-y-2.5 hover:bg-(--fill-soft-active) hover:text-fg`}
    >
      {formatNumber(number)}
    </CitationPopover>
  );
}

/** The numbered sources of one statement, after its text. */
export function InlineCitations({ numbers, citations }: { numbers: readonly number[]; citations: readonly StudyCitation[] }) {
  return (
    <Citations.Provider value={citations}>
      <span className="whitespace-nowrap">
        {numbers.map((number) => (
          <CitationChip key={number} number={number} />
        ))}
      </span>
    </Citations.Provider>
  );
}

const ownLink = (href: string | undefined): ReactNode => {
  const number = href?.match(CITATION_HREF)?.[1];
  return number ? <CitationChip number={Number(number)} /> : null;
};
const COMPONENTS = { rtl: chatMarkdownComponents("rtl", ownLink), ltr: chatMarkdownComponents("ltr", ownLink) };

/** `[^2]` in the answer becomes a numbered source button. */
export function StudyMarkdown({ text, citations = [], preview = false }: { text: string; citations?: readonly StudyCitation[]; preview?: boolean }) {
  const dir = textDir(text.replace(CITATION, ""));
  const source = (preview ? text.replace(OPEN_CITATION, "") : text).replace(CITATION, "[$1](#source-$1)");
  return (
    <Citations.Provider value={citations}>
      <div className="[&_ol]:marker:text-fg-muted [&_ul]:marker:text-fg-muted">
        <ChatMarkdown source={source} dir={dir} components={COMPONENTS[dir]} />
      </div>
    </Citations.Provider>
  );
}

/** A finished answer: the text, its sources, a course to consider when the student's own do not cover it. */
export function StudyAnswerView({
  answer,
  runId,
  onOpenItem,
  onOpenMemory,
  askable,
  onAskCourse,
}: {
  answer: StudyAnswer;
  runId: string;
  onOpenItem: (id: string) => void;
  onOpenMemory: () => void;
  /** The student's courses that are not a source of this conversation yet. */
  askable: ReadonlySet<string>;
  onAskCourse: (courseId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <StudyMarkdown text={answer.text} citations={answer.citations} />
      {answer.citations.length > 0 ? (
        <section aria-label="مصادر الإجابة" className="flex flex-col gap-1 border-t border-line pt-2">
          <h3 className="m-0 px-2 text-[13px] leading-6 font-semibold text-fg-muted">المصادر</h3>
          <SourceList citations={answer.citations} label="مصادر الإجابة" />
        </section>
      ) : null}
      {answer.plan ? <StudyPlanCard draft={answer.plan} draftId={runId} /> : null}
      {answer.learning_path ? <LearningPathCard started={answer.learning_path} /> : null}
      {/* Missing from a backend older than this page. */}
      {(answer.artifacts ?? []).map((item) => (
        <ArtifactCard key={item.artifact_id} item={item} onOpen={onOpenItem} />
      ))}
      <FoundCourses courses={answer.suggestions} query={answer.search_query ?? null} askable={askable} onAsk={onAskCourse} />
      {answer.memory ? <RememberedNotes memory={answer.memory} onOpen={onOpenMemory} /> : null}
      <CopyAnswer text={answer.text} />
    </div>
  );
}

/** Courses found in the catalog, the student's own among them, and the way to every search result. */
function FoundCourses({ courses, query, askable, onAsk }: { courses: readonly StudySuggestion[]; query: string | null; askable: ReadonlySet<string>; onAsk: (courseId: string) => void }) {
  if (courses.length === 0 && !query) return null;
  return (
    <section aria-label="دورات مقترحة" className="flex flex-col gap-2 border-t border-line pt-3">
      {courses.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {courses.map((item) => (
            <li key={item.product_id} className="flex flex-wrap items-center gap-1 rounded-ctl bg-(--fill-soft)">
              <AppLink
                href={catalogProductHref(item.slug, item.product_type) as Route}
                className="flex min-h-11 min-w-48 flex-1 items-center gap-3 rounded-ctl px-3 py-2 text-sm text-fg no-underline hover:bg-(--fill-soft-active)"
              >
                <span className="min-w-0 flex-1">
                  <BidiText text={item.title} className="block font-semibold" />
                  <span className="text-xs text-fg-muted">
                    {productTypeLabel(item.product_type)}
                    {item.owned ? " · ضمن دوراتك" : null}
                  </span>
                </span>
                <ArrowLeft aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
              </AppLink>
              {item.owned && askable.has(item.product_id) ? (
                <Button size="sm" variant="ghost" onClick={() => onAsk(item.product_id)} aria-label={`اسأل عن «${item.title}» في هذه المحادثة`} className="min-h-11 shrink-0">
                  <MessageCirclePlus aria-hidden="true" className="size-4" />
                  اسأل عنها هنا
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {query ? (
        <AppLink href={routes.searchFor(query)} className="inline-flex min-h-11 items-center gap-2 self-start px-3 text-sm font-semibold text-fg">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span>
            ابحث عن «<BidiText text={query} />» في كل الدورات
          </span>
        </AppLink>
      ) : null}
    </section>
  );
}

/** An item this answer started: what is happening to it, then the way to open it. */
function ArtifactCard({ item, onOpen }: { item: StudyArtifactRef; onOpen: (id: string) => void }) {
  const { data } = useQuery(studyQueries.artifacts());
  const current = data?.find((entry) => entry.artifact_id === item.artifact_id);
  const ready = current?.status === "done";
  return (
    <button
      type="button"
      disabled={!ready}
      onClick={() => onOpen(item.artifact_id)}
      className="flex min-h-14 w-full max-w-md cursor-pointer items-center gap-3 rounded-ctl border border-line bg-transparent px-3 py-2 text-start font-[inherit] text-sm text-fg enabled:hover:border-fg disabled:cursor-default"
    >
      <ArtifactIcon kind={item.kind} making={current ? isMaking(current) : false} />
      <span className="min-w-0 flex-1">
        <BidiText text={current?.title ?? item.title} className="line-clamp-2 leading-6 font-semibold" />
        <span className="block text-xs leading-5 text-fg-muted">
          {!data ? artifactKindLabel(item.kind) : !current ? "حُذف هذا العنصر." : ready ? `افتح: ${artifactKindLabel(item.kind)}` : isMaking(current) ? artifactProgressText(current) : artifactErrorText(current)}
        </span>
      </span>
      {ready ? <ArrowLeft aria-hidden="true" className="size-4 shrink-0 text-fg-muted" /> : null}
    </button>
  );
}

function CopyAnswer({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text.replace(CITATION, "").replace(/ +([.،؛:!؟])/g, "$1"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard permission: the text can still be selected.
    }
  };
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="inline-flex min-h-9 w-fit cursor-pointer items-center gap-1.5 rounded-ctl border-0 bg-transparent px-2 font-[inherit] text-[13px] text-fg-muted hover:bg-(--fill-soft) hover:text-fg"
    >
      <Icon aria-hidden="true" className="size-3.5" />
      <span aria-live="polite">{copied ? "نُسخت" : "نسخ الإجابة"}</span>
    </button>
  );
}
