import { Clock, Layers, UserRound } from "lucide-react";

import { actionsFor } from "@/components/shop/card-actions-for";
import type { BrandColor } from "@/components/ui/brand-colors";
import type { ProductCardMeta } from "@/components/ui/product-card";
import { ProductRailSection } from "@/features/landing/components/product-rail-section";
import { formatCount } from "@/lib/format";

import type { RailCardVM } from "../model/types";

const COURSE_FORMS = { one: "دورة واحدة", two: "دورتان", few: "دورات", many: "دورة" };
const kindColor: Record<RailCardVM["kind"], BrandColor> = {
  course: "coral",
  diploma: "yellow",
  package: "green",
  consultation: "lilac",
  live_diploma: "sky",
};

export function toCard(
  card: RailCardVM,
  tracking?: { surface: string; position: number },
  options?: { media?: "wide" | "natural" | "contain" },
) {
  const meta: ProductCardMeta[] = [];
  if (card.instructor) meta.push({ icon: UserRound, label: card.instructor, avatar: card.instructorAvatar });
  if (card.duration) meta.push({ icon: Clock, label: card.duration });
  if (card.courseCount) meta.push({ icon: Layers, label: formatCount(card.courseCount, COURSE_FORMS) });
  return {
    key: card.key,
    href: card.href,
    title: card.title,
    image: card.image,
    // Consultant artwork puts the expert's name at the bottom edge: full width, uncropped in
    // rails. Search overrides this to `contain` (fixed frame, whole portrait) so cards line up.
    media:
      options?.media ??
      (card.kind === "consultation" && card.image
        ? ("natural" as const)
        : ("wide" as const)),
    // Live diploma covers are tall trainer portraits: crop from the top so the faces stay in the frame.
    focus: card.kind === "live_diploma" ? ("top" as const) : ("center" as const),
    color: kindColor[card.kind],
    tag: card.tag,
    summary: card.summary,
    meta,
    price: card.price,
    // B2C-only consultations have no legacy numeric id to key the wishlist by.
    actions: card.id > 0 ? actionsFor(card.kind, card) : undefined,
    tracking,
  };
}

type RailProps = { cards: readonly RailCardVM[] };

/** Items the catalog links to this one: same category, same trainer, packages that include it. */
export function RelatedRail({ cards }: RailProps) {
  return (
    <ProductRailSection
      id="related"
      label="ذات صلة"
      title="برامج ذات صلة"
      lead="دورات ودبلومات وباقات قريبة من هذا الموضوع، لتكمل بها مسارك."
      cards={cards.map((card, position) => toCard(card, { surface: "related", position }))}
    />
  );
}

/** Copy of the "similar programmes" rail, also the personalised rail's fallback. */
export const SIMILAR_RAIL_COPY = {
  label: "مقترحة لك",
  title: "قد يعجبك أيضاً",
  lead: "اقتراحات مبنية على المهارات والمجالات التي يغطيها هذا البرنامج.",
};

/** Items the recommendation engine scores as similar (shared skills, tags and categories). */
export function RecommendedRail({ cards }: RailProps) {
  return (
    <ProductRailSection
      id="recommended"
      label="مقترحة لك"
      title="قد يعجبك أيضاً"
      lead="اقتراحات مبنية على المهارات والمجالات التي يغطيها هذا البرنامج."
      tone="alt"
      cards={cards.map((card, position) => toCard(card, { surface: "recommended", position }))}
    />
  );
}
