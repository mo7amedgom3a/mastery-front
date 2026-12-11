"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { useAuthStore } from "@/lib/auth/store";

import { claimAnonymousLabs } from "../api/anonymous";
import { getLabsApiMode } from "../api/client";
import type { LabAccess, LiveLabSummary } from "../api/contract";
import { liveLabQueries } from "../api/services/labs";
import { apiLabSlug } from "../model/access";
import { labs } from "../model/catalog";
import type { LabDefinition, LabSlug } from "../model/types";

const DEAL_PREFIX = "deal-recovery-";

/** A card for a lab that exists only on the server (authored in the admin). */
function cardFor(item: LiveLabSummary): LabDefinition {
  return {
    slug: item.slug as LabSlug,
    categoryLegacyId: item.field_category_id ?? 0,
    categoryName: item.category_name ?? "مختبرات جديدة",
    title: item.title,
    tagline: item.tagline,
    role: "",
    scenario: "",
    targets: [],
    constraints: [],
    skills: item.skills,
    difficulty: item.difficulty,
    minutes: item.minutes,
    color: item.color,
    phases: [],
    courseKeywords: [],
  };
}

/**
 * Live mode: which labs the hub shows. Bundled labs appear only while published on the server (the
 * four deal-recovery cards follow the `deal-recovery` lab); labs created in the admin are appended.
 * Returns `null` in mock mode or while loading, so the hub keeps the bundled catalogue.
 */
export function useLiveCatalog(): LabDefinition[] | null {
  const live = getLabsApiMode() === "live";
  const signedIn = useAuthStore((state) => state.status) === "authenticated";
  const query = useQuery({ ...liveLabQueries.list(signedIn ? "member" : "guest"), enabled: live });

  // Move pre-login runs to the account once, after sign-in (a signed-out claim is a 401).
  useEffect(() => {
    if (live && signedIn) void claimAnonymousLabs();
  }, [live, signedIn]);

  if (!live || !query.data) return null;
  const published = new Set(query.data.items.map((item) => item.slug));
  const bundled = new Set<string>(labs.map((lab) => lab.slug));
  const visible = labs.filter((lab) =>
    lab.slug.startsWith(DEAL_PREFIX) ? published.has("deal-recovery") : published.has(lab.slug),
  );
  const extra = query.data.items
    .filter((item) => !bundled.has(item.slug) && item.slug !== "deal-recovery")
    .map(cardFor);
  // Free labs first (the API sorts them first too); the order is otherwise kept.
  const free = new Set(query.data.items.filter((item) => item.is_free).map((item) => item.slug));
  return [...visible, ...extra].toSorted((a, b) => Number(free.has(apiLabSlug(b.slug))) - Number(free.has(apiLabSlug(a.slug))));
}

export type LiveLabAccess = { isFree: boolean; access: LabAccess | null };

/**
 * Live mode: who may run each lab, by hub card slug (`deal-recovery-*` cards follow `deal-recovery`).
 * Shares the list query with `useLiveCatalog`; empty in mock mode or while loading (cards show no lock).
 */
export function useLiveLabAccess(): (slug: string) => LiveLabAccess | null {
  const live = getLabsApiMode() === "live";
  const signedIn = useAuthStore((state) => state.status) === "authenticated";
  const query = useQuery({ ...liveLabQueries.list(signedIn ? "member" : "guest"), enabled: live });
  const items = query.data?.items ?? [];
  return (slug: string) => {
    const item = items.find((entry) => entry.slug === apiLabSlug(slug));
    return item ? { isFree: Boolean(item.is_free), access: item.access ?? null } : null;
  };
}
