"use client";

import { useEffect, useState } from "react";

import { ProductRailSection } from "@/features/landing/components/product-rail-section";
import type { RecommendationsData } from "@/features/search/api/get-recommendations";
import { getClientFingerprint } from "@/lib/customer-tracking";

import type { RailCardVM } from "../model/types";
import { toCard } from "./product-rails";

/** Fewer personal cards than this (after dropping what the page already shows) keep the fallback. */
const MIN_PERSONAL_CARDS = 3;

type RailCopy = { label: string; title: string; lead: string };

const PERSONAL_COPY: RailCopy = {
  label: "مقترحة لك",
  title: "مقترحة لك بناءً على اهتماماتك",
  lead: "اقتراحات مبنية على ما تصفّحته وبحثت عنه وسجّلت فيه على ماستري.",
};

/**
 * "Recommended for you" on a detail page. The page is cached for everyone, so it renders the
 * server's rail (`fallback`: programmes similar to this one) and then asks for this visitor's own
 * recommendations (account history when signed in, else the browser's). When those come back, it
 * swaps them in, without the item on screen or the cards other rails already show. Visitors with no
 * history keep the fallback, so the section is never empty for them.
 */
export function PersonalizedRail({
  id = "recommended",
  fallback,
  fallbackCopy,
  exclude,
  tone = "alt",
  surface,
}: {
  id?: string;
  fallback: readonly RailCardVM[];
  fallbackCopy: RailCopy;
  /** Card keys (`course:12`) never to show: the page's own item and the related rail's cards. */
  exclude: readonly string[];
  tone?: "base" | "alt";
  /** Click-analytics surface for the personal cards. */
  surface: string;
}) {
  const [personal, setPersonal] = useState<RailCardVM[] | null>(null);
  const excludeKey = exclude.join(",");

  useEffect(() => {
    const controller = new AbortController();
    const fingerprint = getClientFingerprint();
    const skip = new Set(excludeKey.split(","));
    fetch("/api/search/recommendations", {
      headers: fingerprint ? { "X-Client-Fingerprint": fingerprint } : undefined,
      signal: controller.signal,
    })
      .then((response) => (response.ok ? (response.json() as Promise<RecommendationsData>) : null))
      .then((data) => {
        // Only the visitor's own history counts here; the starter set is the same for everyone.
        if (data?.source !== "personal") return;
        const cards = data.cards.filter((card) => !skip.has(card.key));
        if (cards.length >= MIN_PERSONAL_CARDS) setPersonal(cards);
      })
      .catch(() => {
        // Offline or the API is down: the fallback rail stays.
      });
    return () => controller.abort();
  }, [excludeKey]);

  const cards = personal ?? fallback;
  const copy = personal ? PERSONAL_COPY : fallbackCopy;
  return (
    <ProductRailSection
      id={id}
      label={copy.label}
      title={copy.title}
      lead={copy.lead}
      tone={tone}
      // Remount the carousel when the personal cards arrive, so it starts at the first one.
      railKey={personal ? "personal" : "fallback"}
      cards={cards.map((card, position) => toCard(card, { surface: personal ? `${surface}-personal` : surface, position }))}
    />
  );
}
