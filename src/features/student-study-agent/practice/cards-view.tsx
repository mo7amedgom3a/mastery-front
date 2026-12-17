"use client";

import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProgressTrack } from "@/features/student-dashboard/components/progress-track";
import { studyQueries, type StudyArtifactDetail, type StudyCardRating } from "@/lib/api/study";
import { formatCount, formatNumber } from "@/lib/format";

import { artifactKindLabel, CARD_FORMS, CARD_RATINGS } from "../model/copy";
import { isDue, useCardSession, type SessionCard } from "../model/use-card-session";
import { CardGallery } from "./card-gallery";
import { FlipCard } from "./flip-card";
import { Frame } from "./frame";

const KIND = artifactKindLabel("flashcards");

/** One deck: all its cards to open and turn over, and the review of those whose day has come. */
export default function DeckView({ item, onClose }: { item: StudyArtifactDetail; onClose: () => void }) {
  const all = item.cards.map((card): SessionCard => ({ artifactId: item.artifact_id, deck: item.title, card, citations: item.citations }));
  const due = all.filter((entry) => isDue(entry.card));
  const [session, setSession] = useState<readonly SessionCard[] | null>(null);
  if (session) {
    return (
      <Session
        title={item.title}
        cards={session}
        onClose={() => setSession(null)}
        more={
          <Button variant="soft" onClick={() => setSession(null)}>
            كل البطاقات
          </Button>
        }
        onLeave={onClose}
      />
    );
  }
  return (
    <CardGallery
      item={item}
      onClose={onClose}
      actions={
        due.length > 0 ? (
          <Button onClick={() => setSession(due)}>ابدأ المراجعة</Button>
        ) : (
          <Button variant="soft" onClick={() => setSession(all)}>
            راجع كل البطاقات
          </Button>
        )
      }
    />
  );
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

function Session({ title, cards, onClose, onLeave = onClose, more }: { title: string; cards: readonly SessionCard[]; onClose: () => void; /** Back to the chat, where `onClose` is back to the deck. */ onLeave?: () => void; more?: ReactNode }) {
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
          <Button onClick={onLeave}>العودة إلى المحادثة</Button>
          {more}
        </div>
      </Frame>
    );
  }
  return (
    <Review entry={current} showing={session.ratings} left={session.left} title={title} onClose={onClose} onRate={session.rate}>
      <ProgressTrack value={done} max={session.total} label={`بقي ${formatCount(session.left, CARD_FORMS)}`} valueLabel={`${formatNumber(done)} من ${formatNumber(session.total)}`} ariaLabel="البطاقات التي راجعتها" />
      {unsent}
    </Review>
  );
}

/** Forgotten cards go back under the pile, the others off it. */
const thrown = {
  enter: { opacity: 0, y: 14, scale: 0.95 },
  center: { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 },
  leave: (forgotten: boolean) => (forgotten ? { opacity: 0, y: 40, scale: 0.9 } : { opacity: 0, x: -220, rotate: -6 }),
};

/** One showing of a card: the question, then its answer and how well it was remembered. Keys 1 to 4 rate it. */
function Review({
  entry,
  showing,
  left,
  title,
  onClose,
  onRate,
  children,
}: {
  entry: SessionCard;
  /** Tells one showing of a card from the next. */
  showing: number;
  left: number;
  title: string;
  onClose: () => void;
  onRate: (rating: StudyCardRating) => void;
  children: ReactNode;
}) {
  const { card, deck, citations } = entry;
  const [side, setSide] = useState({ showing, flipped: false, seen: false });
  const [forgotten, setForgotten] = useState(false);
  const now = side.showing === showing ? side : { showing, flipped: false, seen: false };
  const flip = () => setSide({ showing, flipped: !now.flipped, seen: true });
  const rate = useCallback(
    (rating: StudyCardRating) => {
      setForgotten(rating === "again");
      onRate(rating);
    },
    [onRate],
  );
  useEffect(() => {
    if (!now.seen) return;
    const onKey = (event: KeyboardEvent) => {
      const rating = CARD_RATINGS[Number(event.key) - 1];
      if (!rating || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [role=dialog]")) return;
      rate(rating.value);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [rate, now.seen]);

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.28, ease: [0.3, 0.7, 0.2, 1] }}>
      <Frame
        title={title}
        kind={KIND}
        onClose={onClose}
        footer={
          <div className="mx-auto w-full max-w-2xl">
            {now.seen ? (
              <div role="group" aria-label="كيف تذكّرتها؟" className="grid grid-cols-4 gap-2">
                {CARD_RATINGS.map((rating) => (
                  <button
                    key={rating.value}
                    type="button"
                    onClick={() => rate(rating.value)}
                    className="flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-ctl border border-line bg-transparent px-1 py-1.5 font-[inherit] text-fg hover:border-fg hover:bg-(--fill-soft)"
                  >
                    <span className="text-sm font-semibold">{rating.label}</span>
                    <span className="hidden text-[13px] leading-5 text-fg-muted sm:block">{rating.hint}</span>
                  </button>
                ))}
              </div>
            ) : (
              <Button block onClick={flip}>
                أظهر الإجابة
              </Button>
            )}
          </div>
        }
      >
        {children}
        <div className="relative mx-auto mb-5 h-[clamp(17rem,48dvh,26rem)] w-full max-w-xl">
          {/* The cards still to come, under this one. */}
          {[2, 1].map((depth) =>
            left > depth ? <div key={depth} aria-hidden="true" className="absolute inset-0 origin-bottom rounded-panel border border-line-strong bg-surface" style={{ transform: `translateY(${depth * 9}px) scale(${1 - depth * 0.04})`, opacity: 1 - depth * 0.3 }} /> : null,
          )}
          <AnimatePresence initial={false} custom={forgotten}>
            <motion.div key={showing} custom={forgotten} variants={thrown} initial="enter" animate="center" exit="leave" className="absolute inset-0">
              <FlipCard card={card} topic={card.topic || (deck === title ? "" : deck)} citations={citations} flipped={now.flipped} onFlip={flip} focus={showing > 0} />
            </motion.div>
          </AnimatePresence>
        </div>
      </Frame>
    </MotionConfig>
  );
}
