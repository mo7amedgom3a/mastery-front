"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { reviewStudyCard, studyKeys, type StudyArtifactDetail, type StudyCard, type StudyCardRating, type StudyCardReview, type StudyCitation, type StudyDueCards } from "@/lib/api/study";
import { createRequestId } from "@/lib/customer-tracking";

export type SessionCard = { artifactId: string; deck: string; card: StudyCard; citations: readonly StudyCitation[] };
type Review = { entry: SessionCard; body: StudyCardReview };

const riyadhDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" });
/** New, or its day has come. Days change at midnight in Riyadh, as on the server. */
export const isDue = (card: StudyCard) => !card.due_date || card.due_date <= riyadhDay.format(new Date());

const same = (a: SessionCard, b: SessionCard) => a.artifactId === b.artifactId && a.card.id === b.card.id;

/** Going through some cards. A forgotten one comes back at the end; ratings are sent in order behind the screen. */
export function useCardSession(cards: readonly SessionCard[]) {
  const queryClient = useQueryClient();
  const [queue, setQueue] = useState(cards);
  const [ratings, setRatings] = useState(0);
  const [unsent, setUnsent] = useState<Review[]>([]);
  const sending = useRef<Promise<void>>(Promise.resolve());

  const remember = ({ artifactId, card }: SessionCard, next: { due_date: string; repetitions: number }) => {
    const moved = { ...card, ...next };
    queryClient.setQueryData<StudyArtifactDetail>(studyKeys.artifact(artifactId), (item) =>
      item ? { ...item, cards: item.cards.map((entry) => (entry.id === card.id ? { ...entry, ...next } : entry)) } : item,
    );
    queryClient.setQueryData<StudyDueCards>(studyKeys.dueCards(), (today) => {
      const known = today?.decks.find((deck) => deck.artifact_id === artifactId)?.cards.find((entry) => entry.id === card.id);
      if (!today || !known) return today;
      const still = isDue(moved);
      return {
        due: today.due - (known.due_date ? 1 : 0) + (still ? 1 : 0),
        new: today.new - (known.due_date ? 0 : 1),
        decks: today.decks
          .map((deck) =>
            deck.artifact_id !== artifactId ? deck : { ...deck, cards: still ? deck.cards.map((entry) => (entry.id === card.id ? { ...entry, ...next } : entry)) : deck.cards.filter((entry) => entry.id !== card.id) },
          )
          .filter((deck) => deck.cards.length > 0),
      };
    });
  };

  const send = (review: Review) => {
    const { entry, body } = review;
    const post = () => reviewStudyCard(entry.artifactId, entry.card.id, body);
    sending.current = sending.current.then(() =>
      post()
        .catch(post)
        .then(
          (next) => remember(entry, next),
          () => setUnsent((current) => [...current, review]),
        ),
    );
  };

  return {
    current: queue.at(0),
    left: queue.length,
    total: cards.length,
    /** Ratings so far: also tells one showing of a card from the next. */
    ratings,
    unsent: unsent.length,
    rate: (rating: StudyCardRating) => {
      const [entry, ...rest] = queue;
      if (!entry) return;
      setQueue(rating === "again" ? [...rest.filter((item) => !same(item, entry)), entry] : rest);
      setRatings(ratings + 1);
      send({ entry, body: { rating, client_request_id: createRequestId() } });
    },
    resend: () => {
      setUnsent([]);
      unsent.forEach(send);
    },
  };
}
