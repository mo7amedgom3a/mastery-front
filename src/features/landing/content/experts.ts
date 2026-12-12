import type { BrandColor } from "@/components/ui/brand-colors";

export type Expert = {
  id: string;
  name: string;
  field: string;
  /** 480 px portrait for the hero and the larger expert cards. */
  image: string;
  /** 256 px portrait for small cards (192 px slots). */
  imageSmall: string;
  color: BrandColor;
};

/**
 * Local, pre-optimized WebP portraits (see `scripts/optimize-landing-experts.mjs`).
 *
 * The legacy uploads are 500–800 KB PNGs; the hero renders nine of them, twice per column, so
 * loading them raw pushed mobile LCP past 5 s. Both sizes live under `public/landing/experts/`
 * and are immutable: no third-party fetch, no cold `/_next/image` optimization on first visit.
 */
const portrait = (id: string) => ({
  image: `/landing/experts/${id}-480.webp`,
  imageSmall: `/landing/experts/${id}-256.webp`,
});

/** Curated line-up from landing_page_assessts.txt (the API has no "featured experts" list yet). */
export const experts: readonly Expert[] = [
  {
    id: "thabet-hegazy",
    name: "د. ثابت حجازي",
    field: "خبير التسويق وتنمية المبيعات",
    ...portrait("thabet-hegazy"),
    color: "coral",
  },
  {
    id: "sahl-mahdi",
    name: "د. سهل مهدي",
    field: "خبير التسويق الإلكتروني",
    ...portrait("sahl-mahdi"),
    color: "yellow",
  },
  {
    id: "huthaifa-hegazy",
    name: "حذيفة حجازي",
    field: "فنان تشكيلي",
    ...portrait("huthaifa-hegazy"),
    color: "sky",
  },
  {
    id: "nashmi-alharbi",
    name: "نشمي الحربي",
    field: "خبير الإمداد والمشتريات",
    ...portrait("nashmi-alharbi"),
    color: "green",
  },
  {
    id: "fatima-belhaddad",
    name: "فاطمة بالحداد",
    field: "خبيرة تصميم الأزياء",
    ...portrait("fatima-belhaddad"),
    color: "lilac",
  },
  {
    id: "marwa-alsharaa",
    name: "مروة الشرع",
    field: "خبيرة التصوير الفوتوغرافي",
    ...portrait("marwa-alsharaa"),
    color: "teal",
  },
  {
    id: "mazhar-kantakji",
    name: "مظهر قنطقجي",
    field: "خبير المالية والمحاسبة",
    ...portrait("mazhar-kantakji"),
    color: "purple",
  },
  {
    id: "ahmed-aljarhi",
    name: "أحمد الجارحي",
    field: "خبير التنمية والتطوير",
    ...portrait("ahmed-aljarhi"),
    color: "pink",
  },
  {
    id: "mohammed-alzubaidi",
    name: "محمد الزبيدي",
    field: "متخصص تحسين الجودة",
    ...portrait("mohammed-alzubaidi"),
    color: "cream",
  },
];

/** A hero backdrop tile: the hero only paints the portrait on a brand colour, it never shows names. */
export type HeroPortrait = Pick<Expert, "id" | "imageSmall" | "color">;

/**
 * Studio portraits supplied directly (not on the legacy host), cropped to the same 600:811 box and
 * committed as `hero-guest-*.webp`. They appear only in the hero collage until their names and
 * fields are known; then they can move into `experts` above.
 */
const heroGuests: readonly HeroPortrait[] = [
  { id: "hero-guest-1", imageSmall: "/landing/experts/hero-guest-1-256.webp", color: "purple" },
  { id: "hero-guest-2", imageSmall: "/landing/experts/hero-guest-2-256.webp", color: "sky" },
  { id: "hero-guest-3", imageSmall: "/landing/experts/hero-guest-3-256.webp", color: "coral" },
  { id: "hero-guest-4", imageSmall: "/landing/experts/hero-guest-4-256.webp", color: "teal" },
];

/**
 * Hero collage line-up: the new studio portraits interleaved with the curated experts. The experts
 * use their `-studio` variants (same person on the studio backdrop, see
 * `scripts/studio-backdrop-experts.mjs`) so the collage reads as one photo shoot.
 */
export const heroPortraits: readonly HeroPortrait[] = experts.flatMap((expert, index) => {
  const studio: HeroPortrait = {
    id: expert.id,
    imageSmall: `/landing/experts/${expert.id}-studio-256.webp`,
    color: expert.color,
  };
  const guest = heroGuests[index];
  return guest ? [guest, studio] : [studio];
});

/** A portrait in the experts section's rail: name, field and the studio-backdrop portrait. */
export type LineupPortrait = { id: string; name: string; field: string; image: string; color: BrandColor };

/**
 * The four studio photos from the hero, matched to the directory by face (directory keys in
 * comments). Their files keep the `hero-guest-*` names the hero uses.
 */
const studioGuests: readonly LineupPortrait[] = [
  { id: "shaher-shahdi", name: "د. شاهر شهدي", field: "خبير الإدارة والأعمال", image: "/landing/experts/hero-guest-1-480.webp", color: "purple" }, // 102
  { id: "omar-abdelrahim", name: "أ. عمر عبدالرحيم", field: "خبير الفاعلية الشخصية", image: "/landing/experts/hero-guest-2-480.webp", color: "sky" }, // 145
  { id: "nahla-saber", name: "د. نهلة صابر", field: "خبيرة الفاعلية الشخصية والموارد البشرية", image: "/landing/experts/hero-guest-3-480.webp", color: "coral" }, // 34
  { id: "karim-essam", name: "أ. كريم عصام", field: "خبير الذكاء الاصطناعي والإعلام", image: "/landing/experts/hero-guest-4-480.webp", color: "teal" }, // 130
];

/**
 * More directory experts (most published programmes first), on the studio backdrop by
 * `scripts/studio-backdrop-experts.mjs` (its DIRECTORY list). Fields are their main category.
 */
const moreExperts: readonly LineupPortrait[] = (
  [
  { id: "ehab-yacoub", name: "أ. إيهاب يعقوب", field: "خبير الإدارة والمبيعات", color: "yellow" },
  { id: "nayef-alawbathani", name: "أ. نايف العوبثاني", field: "خبير الموارد البشرية والتدريب", color: "green" },
  { id: "ibrahim-salama", name: "أ. إبراهيم سلامة", field: "خبير المبيعات وخدمة العملاء", color: "lilac" },
  { id: "khaled-alhaddad", name: "أ. خالد الحداد", field: "خبير المبيعات والمالية", color: "pink" },
  { id: "abdulrahman-zidan", name: "أ. عبدالرحمن زيدان", field: "خبير التسويق المتكامل", color: "cream" },
  { id: "ayman-elsayed", name: "م. أيمن السيد", field: "خبير المبيعات وخدمة العملاء", color: "coral" },
  { id: "medhat-yassin", name: "أ. مدحت ياسين", field: "خبير التسويق المتكامل", color: "sky" },
  { id: "mohamed-sharkawy", name: "د. محمد عبدالوهاب شرقاوي", field: "خبير التأمين والتسويق", color: "purple" },
  ] satisfies Omit<LineupPortrait, "image">[]
).map((expert) => ({ ...expert, image: `/landing/experts/${expert.id}-studio-480.webp` }));

/**
 * The experts section's line-up: the curated experts, the studio guests and the directory
 * experts, interleaved so the rail alternates between the groups. Every portrait is on the same
 * studio backdrop.
 */
export const studioLineup: readonly LineupPortrait[] = (() => {
  const curated = experts.map((expert) => ({
    id: expert.id,
    name: expert.name,
    field: expert.field,
    image: `/landing/experts/${expert.id}-studio-480.webp`,
    color: expert.color,
  }));
  const groups = [curated, [...studioGuests], [...moreExperts]];
  const longest = Math.max(...groups.map((group) => group.length));
  return Array.from({ length: longest }, (_, index) => groups.flatMap((group) => (group[index] ? [group[index]] : []))).flat();
})();
