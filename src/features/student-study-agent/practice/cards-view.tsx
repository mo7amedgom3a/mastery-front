"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProgressTrack } from "@/features/student-dashboard/components/progress-track";
import { studyQueries, type StudyArtifactDetail } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatCount, formatNumber } from "@/lib/format";

import { SourceChips } from "../components/source-chips";
import { artifactKindLabel, CARD_FORMS, CARD_RATINGS } from "../model/copy";
import { isDue, useCardSession, type SessionCard } from "../model/use-card-session";
import { Frame } from "./frame";

const KIND = artifactKindLabel("flashcards");

/** One deck: its cards of today, or all of them when the student wants more. */
export default function DeckView({ item, onClose }: { item: StudyArtifactDetail; onClose: () => void }) {
  const all = item.cards.map((card): SessionCard => ({ artifactId: item.artifact_id, deck: item.title, card, citations: item.citations }));
  const [session, setSession] = useState(() => ({ id: 0, cards: all.filter((entry) => isDue(entry.card)) }));
  const next = item.cards.map((card) => card.due_date).filter((day) => typeof day === "string").sort()[0];
  const again = (
    <Button variant="soft" onClick={() => setSession({ id: session.id + 1, cards: all })}>
      راجع كل البطاقات ({formatNumber(all.length)})
    </Button>
  );
  if (session.cards.length === 0) {
    return (
      <Frame title={item.title} kind={KIND} onClose={onClose}>
        <p className="m-0 text-xl leading-8 font-bold">لا توجد بطاقات مستحقة اليوم</p>
        {next ? <p className="m-0 text-sm leading-7 text-fg-muted">تعود أقرب بطاقة يوم {formatCalendarDate(next)}.</p> : null}
        <div>{again}</div>
      </Frame>
    );
  }
  return <Session key={session.id} title={item.title} cards={session.cards} onClose={onClose} more={again} />;
}

/** Today's cards from every deck. */
export function DueCardsView({ onClose }: { onClose: () => void }) {
  const due = useQuery(studyQueries.dueCards());
  const [cards, setCards] = useState<SessionCard[] | null>(null);
  // Fixed once loaded: each rating takes its card out of the day's list, not out of this session.
  if (!cards && due.data) setCards(due.data.decks.flatMap((deck) => deck.cards.map((card) => ({ artifactId: deck.artifact_id, deck: deck.title, card, citations: deck.citations }))));
  if (cards && cards.length > 0) return <Session title="بطاقات اليوم" cards={cards} onClose={onClose} />;
  return (
    <Frame title="بطاقات اليوم" kind={KIND} onClose={onClose}>
      {cards ? (
        <>
          <p className="m-0 text-xl leading-8 font-bold">راجعت كل بطاقات اليوم</p>
          <p className="m-0 text-sm leading-7 text-fg-muted">تظهر هنا البطاقات التي يحين موعدها من كل مجموعاتك.</p>
        </>
      ) : due.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="m-0 text-sm leading-7">تعذّر تحميل بطاقات اليوم. تحقق من اتصالك ثم حاول مجددًا.</p>
          <Button variant="soft" size="sm" onClick={() => void due.refetch()} disabled={due.isFetching}>
            حاول مجددًا
          </Button>
        </div>
      ) : (
        <Skeleton className="h-60" />
      )}
    </Frame>
  );
}

function Session({ title, cards, onClose, more }: { title: string; cards: readonly SessionCard[]; onClose: () => void; more?: ReactNode }) {
  const session = useCardSession(cards);
  const { current } = session;
  const done = session.total - session.left;
  const unsent =
    session.unsent > 0 ? (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-sm leading-6 text-danger">
        <p className="m-0">لم يُحفظ تقييم {formatCount(session.unsent, CARD_FORMS)}.</p>
        <Button size="sm" variant="soft" className="min-h-11" onClick={session.resend}>
          أعد الإرسال
        </Button>
      </div>
    ) : null;

  if (!current) {
    return (
      <Frame title={title} kind={KIND} onClose={onClose}>
        <div role="status" className="flex flex-col gap-1">
          <p className="m-0 text-xl leading-8 font-bold">أكملت المراجعة</p>
          <p className="m-0 text-sm leading-7 text-fg-muted">راجعت {formatCount(session.total, CARD_FORMS)}. تعود كل بطاقة في موعدها حسب تقييمك.</p>
        </div>
        {unsent}
        <div className="flex flex-wrap gap-2">
          <Button onClick={onClose}>العودة إلى المحادثة</Button>
          {more}
        </div>
      </Frame>
    );
  }
  return (
    <CardFace key={session.ratings} entry={current} focus={session.ratings > 0} title={title} onClose={onClose} onRate={session.rate}>
      <ProgressTrack value={done} max={session.total} label={`بقي ${formatCount(session.left, CARD_FORMS)}`} valueLabel={`${formatNumber(done)} من ${formatNumber(session.total)}`} ariaLabel="البطاقات التي راجعتها" />
      {unsent}
    </CardFace>
  );
}

/** One showing of a card: the question, then its answer and how well it was remembered. Keys 1 to 4 rate it. */
function CardFace({
  entry,
  focus,
  title,
  onClose,
  onRate,
  children,
}: {
  entry: SessionCard;
  focus: boolean;
  title: string;
  onClose: () => void;
  onRate: (rating: (typeof CARD_RATINGS)[number]["value"]) => void;
  children: ReactNode;
}) {
  const { card, deck, citations } = entry;
  const [open, setOpen] = useState(false);
  const front = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) {
      back.current?.focus({ preventScroll: true });
      back.current?.scrollIntoView({ block: "nearest" });
    }
    else if (focus) front.current?.focus({ preventScroll: true });
  }, [open, focus]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      const rating = CARD_RATINGS[Number(event.key) - 1];
      if (!rating || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [role=dialog]")) return;
      onRate(rating.value);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onRate, open]);

  const topic = card.topic || (deck === title ? "" : deck);
  return (
    <Frame
      title={title}
      kind={KIND}
      onClose={onClose}
      footer={
        <div className="mx-auto w-full max-w-2xl">
          {open ? (
            <div role="group" aria-label="كيف تذكّرتها؟" className="grid grid-cols-4 gap-2">
              {CARD_RATINGS.map((rating) => (
                <button
                  key={rating.value}
                  type="button"
                  onClick={() => onRate(rating.value)}
                  className="flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-ctl border border-line bg-transparent px-1 py-1.5 font-[inherit] text-fg hover:border-fg hover:bg-(--fill-soft)"
                >
                  <span className="text-sm font-semibold">{rating.label}</span>
                  <span className="hidden text-xs leading-5 text-fg-muted sm:block">{rating.hint}</span>
                </button>
              ))}
            </div>
          ) : (
            <Button block onClick={() => setOpen(true)}>
              أظهر الإجابة
            </Button>
          )}
        </div>
      }
    >
      {children}
      <article className="flex flex-col overflow-hidden rounded-panel border border-line-strong">
        <button
          ref={front}
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn(
            "flex w-full cursor-pointer flex-col items-center justify-center border-0 bg-transparent text-center font-[inherit] text-fg hover:bg-(--fill-soft)",
            // Once open the answer needs the room, most of all on a phone.
            open ? "gap-1 p-4" : "min-h-44 gap-3 p-5",
          )}
        >
          {topic ? (
            <span className="text-xs text-fg-muted">
              <BidiText text={topic} />
            </span>
          ) : null}
          <BidiText text={card.front} className={cn("block font-bold", open ? "text-base leading-7" : "text-lg leading-8")} />
          {open ? null : <span className="text-xs text-fg-muted">تذكّر الإجابة أولًا، ثم اضغط لإظهارها</span>}
        </button>
        {open ? (
          <div ref={back} tabIndex={-1} className="flex flex-col gap-4 border-t border-line p-4 outline-none md:p-5">
            <BidiText text={card.back} className="block text-start text-base leading-8" />
            <SourceChips citations={citations.filter((citation) => card.sources.includes(citation.number))} label="مصادر البطاقة" />
          </div>
        ) : null}
      </article>
    </Frame>
  );
}
