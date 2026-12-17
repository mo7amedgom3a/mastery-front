"use client";

import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import dynamic from "next/dynamic";

import { BidiText } from "@/components/content/bidi";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isMaking, studyQueries, type StudyCitation } from "@/lib/api/study";

import { artifactErrorText, artifactProgressText, isWritten } from "../model/copy";
import type { useStudyItems } from "../model/use-study-items";

// The drawing code loads only when a diagram is opened.
const DiagramViewer = dynamic(() => import("../diagram/viewer"), { ssr: false, loading: () => <Skeleton className="h-full min-h-80" /> });

const PracticeView = dynamic(() => import("../practice/practice-view"), { ssr: false, loading: () => <Skeleton className="h-full min-h-80" /> });
const DocumentView = dynamic(() => import("../reader/document-view"), { ssr: false, loading: () => <Skeleton className="h-full min-h-80" /> });
const DeckView = dynamic(() => import("../practice/cards-view"), { ssr: false, loading: () => <Skeleton className="h-full min-h-80" /> });

/** One item in place of the chat: the diagram, quiz, exam, deck or text, or what is happening to it. */
export function ItemPanel({
  id,
  items,
  onOpen,
  onClose,
  onAsk,
  askBlocked,
}: {
  id: string;
  items: ReturnType<typeof useStudyItems>;
  onOpen: (id: string) => void;
  onClose: () => void;
  onAsk: (question: string, sources: readonly StudyCitation[]) => void;
  askBlocked: string | null;
}) {
  const item = useQuery(studyQueries.artifact(id));
  if (item.data?.status === "done") {
    const { data } = item;
    if (data.kind === "quiz" || data.kind === "exam") return <PracticeView key={id} item={data} onClose={onClose} ask={{ send: onAsk, blocked: askBlocked }} />;
    if (data.kind === "flashcards") return <DeckView key={id} item={data} onClose={onClose} />;
    if (isWritten(data.kind)) return <DocumentView key={id} item={data} items={items} onOpen={onOpen} onClose={onClose} />;
    return <DiagramViewer key={id} item={data} onClose={onClose} onAsk={(question) => onAsk(question, data.citations)} askBlocked={askBlocked} />;
  }
  return (
    <section aria-label="العنصر المفتوح" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 rounded-panel border border-line bg-surface p-5 text-center">
      {item.data ? (
        <>
          <h2 className="m-0 text-lg font-bold">
            <BidiText text={item.data.title} />
          </h2>
          <p role="status" className="m-0 flex items-center gap-2 text-sm leading-7 text-fg-muted">
            {isMaking(item.data) ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
            {isMaking(item.data) ? artifactProgressText(item.data) : artifactErrorText(item.data)}
          </p>
        </>
      ) : item.isPending ? (
        <p role="status" className="m-0 flex items-center gap-2 text-sm text-fg-muted">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          يفتحه…
        </p>
      ) : (
        <>
          <p className="m-0 text-sm leading-7">تعذّر الفتح. قد يكون محذوفًا.</p>
          <Button variant="soft" size="sm" onClick={() => void item.refetch()} disabled={item.isFetching}>
            حاول مجددًا
          </Button>
        </>
      )}
      <Button variant="soft" size="sm" onClick={onClose}>
        العودة إلى المحادثة
      </Button>
    </section>
  );
}
