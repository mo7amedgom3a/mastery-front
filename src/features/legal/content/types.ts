import type { Route } from "next";

import type { TextBlock } from "@/lib/format";

/** Paragraphs and lists, plus a small heading for a group inside a section (e.g. refunds per product) and a link of its own line. */
export type LegalBlock = TextBlock | { type: "h"; text: string } | { type: "link"; text: string; href: Route };

/** One collapsible section of a legal page; `id` is its in-page anchor. */
export type LegalSection = {
  id: string;
  title: string;
  blocks: readonly LegalBlock[];
};

export type LegalDocument = {
  title: string;
  /** Meta description and the line under the page title. */
  description: string;
  /** When the text last changed (ISO date). */
  updated: string;
  sections: readonly LegalSection[];
};
