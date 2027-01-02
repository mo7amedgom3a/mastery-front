import { Markdown } from "@/components/content/markdown";
import { AppLink } from "@/components/ui/app-link";
import { ContentBlocks } from "@/features/product-detail/components/content-blocks";
import { TextBlocks } from "@/features/product-detail/components/text-blocks";
import type { StudioBlock, StudioSectionVM } from "@/features/product-detail/model/studio-content";

import { expertFacts } from "../model/facts";
import { programCardsOf } from "../model/page-document";
import type { ExpertDetailData, LinkCardVM } from "../model/types";
import { ExpertHighlights } from "./expert-highlights";
import { ExpertServices, linkServiceCards, serviceCards, type ExpertServiceGroup } from "./expert-services";

export type ExpertBodyItem = { id: string; label: string };

/** The «المجالات والمهارات» heading: the section the page renders live from the API (see `ExpertFieldsSection`). */
export const FIELDS_HEADING = "المجالات والمهارات";

function hasFields(data: ExpertDetailData): boolean {
  const { expert } = data;
  return expert.fields.length > 0 || expert.topics.length > 0 || expert.tags.length > 0;
}

const fieldsNavItem: ExpertBodyItem = { id: "fields", label: "المجالات" };

/** The default body's sections, for the section nav. */
export function defaultBodyNav(data: ExpertDetailData): ExpertBodyItem[] {
  const { expert } = data;
  return [
    expert.readme || expert.bio.length ? { id: "about", label: "نبذة" } : null,
    expert.whatTheyDo.length || expert.whoTheyHelp.length ? { id: "highlights", label: "كيف يساعدك" } : null,
    hasFields(data) ? fieldsNavItem : null,
    ...serviceGroups(data).map((group) => ({ id: group.id, label: group.title })),
  ].filter((item) => item !== null);
}

/** The built page's sections (each level-2 heading), then the sections rendered live from the API, for the section nav. */
export function pageNav(page: readonly StudioSectionVM[], data: ExpertDetailData): ExpertBodyItem[] {
  return [
    ...studioSections(page).flatMap((section) => (section.heading ? [{ id: section.id, label: section.heading }] : [])),
    ...studioLiveGroups(page, data).map((group) => ({ id: group.id, label: group.title })),
    ...(hasFields(data) ? [fieldsNavItem] : []),
  ];
}

/** Studio pages seeded before the chips were rendered live carry a stale copy of them: the live section replaces it. */
function studioSections(page: readonly StudioSectionVM[]): StudioSectionVM[] {
  return page.filter((section) => section.heading?.trim() !== FIELDS_HEADING);
}

/** Links of every program card placed on the built page. */
function placedHrefs(blocks: readonly StudioBlock[]): string[] {
  return blocks.flatMap((block) => [
    ...(block.type === "programCards" ? programCardsOf(block.props?.cards).map((card) => String(card.href)) : []),
    ...placedHrefs(block.children ?? []),
  ]);
}

function liveGroup(cards: readonly LinkCardVM[]): ExpertServiceGroup {
  const count = expertFacts({ courses: 0, diplomas: 0, packages: 0, consultations: 0, bundles: 0, live: cards.length })[0]?.label ?? "";
  return { id: "live", title: "البرامج المباشرة", count, cards: linkServiceCards(cards) };
}

/**
 * The expert's live programs under a Studio page, minus those already placed on it. Cohorts open and close, so they
 * are rendered live from the API instead of waiting for someone to edit the page.
 */
function studioLiveGroups(page: readonly StudioSectionVM[], data: ExpertDetailData): ExpertServiceGroup[] {
  const placed = new Set(page.flatMap((section) => placedHrefs(section.blocks)));
  const cards = data.liveDiplomas.filter((card) => !placed.has(String(card.href)));
  return cards.length > 0 ? [liveGroup(cards)] : [];
}

/** Consultations lead: they are the expert's own time, the rest is recorded. */
function serviceGroups(data: ExpertDetailData): ExpertServiceGroup[] {
  const facts = expertFacts(data.expert.counts);
  const countOf = (key: ExpertServiceGroup["id"]) => facts.find((fact) => fact.key === key)?.label ?? "";
  return [
    { id: "consultations" as const, title: "الاستشارات", count: countOf("consultations"), cards: serviceCards(data.consultations) },
    { id: "courses" as const, title: "الدورات", count: countOf("courses"), cards: serviceCards(data.courses) },
    { id: "diplomas" as const, title: "الدبلومات", count: countOf("diplomas"), cards: serviceCards(data.diplomas) },
    liveGroup(data.liveDiplomas),
    { id: "packages" as const, title: "الباقات", count: countOf("packages"), cards: serviceCards(data.packages) },
    { id: "bundles" as const, title: "الحزم", count: countOf("bundles"), cards: linkServiceCards(data.bundles) },
  ].filter((group) => group.cards.length > 0);
}

/**
 * The expert's fields (linked), skills and curated tags. Placed after the profile text (about, how they help) so the
 * page opens with the expert's own words; rendered live from the API, also under a Studio page.
 */
export function ExpertFieldsSection({ data }: { data: ExpertDetailData }) {
  const { expert } = data;
  if (!hasFields(data)) return null;
  return (
    <section id="fields" aria-labelledby="fields-title" className="scroll-mt-[calc(var(--header-h)+4.5rem)]">
      <h2 id="fields-title" className="m-0 text-2xl font-bold">
        {FIELDS_HEADING}
      </h2>
      {expert.fields.length > 0 ? (
        <ul aria-label="المجالات" className="ma-cluster m-0 mt-6 list-none gap-2 p-0">
          {expert.fields.map((field) => (
            <li key={field.name}>
              {field.href ? (
                <AppLink href={field.href} className="ma-tag ma-tag--yellow no-underline">
                  {field.name}
                </AppLink>
              ) : (
                <span className="ma-tag ma-tag--yellow">{field.name}</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {expert.topics.length > 0 ? (
        <ul aria-label="المهارات" className="ma-cluster m-0 mt-4 list-none gap-2 p-0">
          {expert.topics.map((topic) => (
            <li key={topic} className="ma-tag ma-tag--soft">
              {topic}
            </li>
          ))}
        </ul>
      ) : null}
      {expert.tags.length > 0 ? (
        <ul aria-label="الوسوم" className="ma-cluster m-0 mt-4 list-none gap-2 p-0">
          {expert.tags.map((tag) => (
            <li key={tag} className="ma-tag ma-tag--cream">
              {tag}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/**
 * The body of the expert page, between the section nav and the related experts. With a page built in the expert
 * Studio (`page`), that page is the body, followed by their live programs and the fields section. Otherwise: about (`readme`, else the
 * legacy bio) → how they help → fields and skills → what they offer. Shared by the page and the Studio preview, which
 * passes the page and README being edited.
 */
export function ExpertBody({
  data,
  page = data.expert.page,
  readme = data.expert.readme,
}: {
  data: ExpertDetailData;
  page?: readonly StudioSectionVM[];
  readme?: string;
}) {
  const { expert } = data;
  if (page.length > 0) {
    return (
      <>
        <ContentBlocks sections={studioSections(page)} wide />
        <ExpertServices groups={studioLiveGroups(page, data)} />
        <ExpertFieldsSection data={data} />
      </>
    );
  }
  const groups = serviceGroups(data);
  return (
    <>
      {readme || expert.bio.length ? (
        <section id="about" aria-labelledby="about-title" className="scroll-mt-[calc(var(--header-h)+4.5rem)]">
          <h2 id="about-title" className="m-0 text-2xl font-bold">
            نبذة عن {expert.name}
          </h2>
          {/* Full container width: the bio is the body of this page, not a column beside a card. */}
          <div className="mt-6">
            {readme ? <Markdown source={readme} className="max-w-none" /> : <TextBlocks blocks={expert.bio} className="max-w-none" />}
          </div>
        </section>
      ) : null}
      <ExpertHighlights name={expert.name} whatTheyDo={expert.whatTheyDo} whoTheyHelp={expert.whoTheyHelp} />
      <ExpertFieldsSection data={data} />
      <ExpertServices groups={groups} />
    </>
  );
}
