import { Check, FileText, Quote } from "lucide-react";
import Image from "next/image";

import { Markdown } from "@/components/content/markdown";
import { buttonClass } from "@/components/ui/button";

import { OutlineWord } from "../../components/outline-word";
import { sectionWord } from "../../content/section-words";
import type { LiveSection } from "../../readme/parse-live-readme";
import { sectionElements } from "../../readme/parse-live-readme";
import type { PhaseTone } from "../content/types";

const IMAGE = /!\[([^\]]*)\]\(([^)\s]+)\)/;
const IMAGES = /!\[[^\]]*\]\([^)\s]+\)\s*/g;

const markdownOf = (section: LiveSection) =>
  section.segments.flatMap((segment) => (segment.kind === "markdown" ? [segment.text] : [])).join("\n\n");

const pad = (n: number) => String(n).padStart(2, "0");

/** The section's first image and its prose without images, for the side-by-side layouts. */
function imageAndProse(markdown: string) {
  const image = markdown.match(IMAGE);
  return { image: image ? { alt: image[1], src: image[2] } : null, prose: markdown.replace(IMAGES, "").trim() };
}

const LINKED_IMAGE = /\[!\[([^\]]*)\]\(([^)\s]+)\)\]\((https:\/\/[^)\s]+)\)/;
const LINK_LINE = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)\s*$/m;

/** A prose section with one image: what `StorySplit` draws; null when the section is anything else. */
function parseStory(section: LiveSection) {
  if (sectionElements(section).length > 0) return null;
  const markdown = markdownOf(section);
  if ((markdown.match(new RegExp(IMAGE, "g")) ?? []).length !== 1) return null;
  const linked = markdown.match(LINKED_IMAGE);
  const image = linked ?? markdown.match(IMAGE);
  if (!image) return null;
  const rest = markdown.replace(LINKED_IMAGE, "").replace(IMAGES, "");
  const link = rest.match(LINK_LINE);
  const [lead = "", ...more] = rest.replace(LINK_LINE, "").trim().split(/\n\s*\n/);
  return {
    image: { alt: image[1], src: image[2], href: linked ? linked[3] : null },
    lead,
    prose: more.join("\n\n"),
    link: link ? { label: link[1], href: link[2] } : null,
  };
}

export const isStory = (section: LiveSection) => parseStory(section) !== null;

/**
 * A prose section with one image («من خبير في الظل …» with the brochure, «التتويج والاحتفال» with the
 * trophy) across the full page width: the text beside the image, its first paragraph large, and a link on
 * its own line (the brochure download) as a button.
 */
export function StorySplit({ section }: { section: LiveSection }) {
  const story = parseStory(section);
  if (!story) return null;
  const { image, lead, prose, link } = story;
  const picture = <Image src={image.src} alt={image.alt} width={560} height={790} sizes="(min-width: 900px) 440px, 90vw" className="mx-auto block h-auto w-full max-w-[27rem] rounded-panel" />;

  return (
    <section id={section.id} aria-labelledby={`${section.id}-title`} className="relative isolate py-16 md:py-24">
      <OutlineWord text={sectionWord(section.id)} />
      <div data-mc-reveal className="ma-container">
        <div className="grid items-center gap-10 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-16">
          <div className="flex flex-col items-start">
            {section.title ? (
              <h2 id={`${section.id}-title`} className="t-section m-0">
                {section.title}
              </h2>
            ) : null}
            <Markdown source={lead} className="mt-6 max-w-none text-[clamp(1.25rem,1.9vw,1.625rem)] leading-[1.8] font-medium" />
            {prose ? <Markdown source={prose} className="mt-6 max-w-none text-lg leading-9 text-fg-muted" /> : null}
            {link ? (
              <a href={link.href} target="_blank" rel="noopener noreferrer" className={`${buttonClass({ variant: "soft", size: "lg" })} mt-8`}>
                <FileText aria-hidden="true" className="size-4" />
                {link.label}
              </a>
            ) : null}
          </div>
          {image.href ? (
            <a href={image.href} target="_blank" rel="noopener noreferrer" className="block rounded-panel">
              {picture}
            </a>
          ) : (
            picture
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * «لماذا يفشل 90% …» as a pull quote: the README image beside the opening paragraph set large inside
 * quote marks, then the section's `:::outcomes` cards as numbered pitfalls. Falls back to nothing if the
 * section has neither an image nor prose (the caller then draws the plain section).
 */
export function ChallengesQuote({ section }: { section: LiveSection }) {
  const { image, prose } = imageAndProse(markdownOf(section));
  const cards = sectionElements(section).find((element) => element.kind === "outcomes");
  const items = cards && cards.kind === "outcomes" ? cards.items : [];

  return (
    <section id={section.id} aria-labelledby={`${section.id}-title`} className="relative isolate py-16 md:py-24">
      <OutlineWord text={sectionWord(section.id)} />
      <div className="ma-container">
        <div data-mc-reveal className="mc-quote mc-panel grid items-end gap-8 overflow-hidden md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          {image ? (
            <div className="mc-quote__media relative self-end">
              {/* Eager: the panel starts hidden for its reveal, and some phone browsers never load a lazy image there. */}
              <Image src={image.src} alt={image.alt} width={360} height={390} loading="eager" sizes="(min-width: 768px) 360px, 60vw" className="mx-auto block h-auto w-full max-w-[15rem] md:max-w-[22rem]" />
            </div>
          ) : null}
          <div className="relative flex flex-col p-6 pt-0 md:p-10 md:pt-10 md:ps-0">
            <h2 id={`${section.id}-title`} className="m-0 max-w-[34rem] text-xl font-bold leading-9 text-fg-muted md:text-2xl md:leading-10">
              {section.title}
            </h2>
            {prose ? (
              <figure className="m-0 mt-8">
                <Quote aria-hidden="true" className="mc-quote__mark" />
                <blockquote className="mc-quote__text m-0 mt-4">
                  <Markdown source={prose} className="max-w-none text-[clamp(1.375rem,2.3vw,2rem)] leading-[1.75] font-bold" />
                </blockquote>
              </figure>
            ) : null}
          </div>
        </div>

        {items.length > 0 ? (
          <ol data-mc-stagger className="m-0 mt-6 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item, index) => (
              <li key={item.title} className="mc-panel flex flex-col gap-3 p-6">
                <span dir="ltr" className="mc-quote__num">
                  {pad(index + 1)}
                </span>
                <h3 className="m-0 text-lg font-bold">{item.title}</h3>
                <p className="m-0 text-[15px] leading-7 text-fg-muted">{item.text}</p>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    </section>
  );
}

type Expert = {
  name: string;
  subtitle: string | null;
  photo: { alt: string; src: string } | null;
  bio: string[];
  lists: { title: string; items: string[] }[];
};

/** `### name`, `**subtitle**`, an image, paragraphs, then `#### title` + `- item` lists, per expert. */
function parseExperts(markdown: string): { intro: string; experts: Expert[] } {
  const [introChunk, ...chunks] = markdown.split(/^###\s+/m);
  const experts = chunks.map((chunk) => {
    const [nameLine, ...rest] = chunk.split("\n");
    const body = rest.join("\n");
    const [head, ...listChunks] = body.split(/^####\s+/m);
    const photo = head.match(IMAGE);
    const subtitle = head.match(/^\*\*(.+?)\*\*\s*$/m);
    const bio = head
      .replace(IMAGES, "")
      .replace(/^\*\*(.+?)\*\*\s*$/m, "")
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    const lists = listChunks.map((list) => {
      const [title, ...lines] = list.split("\n");
      return { title: title.trim(), items: lines.filter((line) => /^\s*[-*]\s+/.test(line)).map((line) => line.replace(/^\s*[-*]\s+/, "").trim()) };
    });
    return {
      name: nameLine.trim(),
      subtitle: subtitle ? subtitle[1].trim() : null,
      photo: photo ? { alt: photo[1] || nameLine.trim(), src: photo[2] } : null,
      bio,
      lists: lists.filter((list) => list.items.length > 0),
    };
  });
  return { intro: introChunk.replace(IMAGES, "").trim(), experts };
}

/** True when the section is a list of experts this layout can draw (at least one `### name`). */
export function hasExperts(section: LiveSection) {
  return parseExperts(markdownOf(section)).experts.length > 0;
}

/**
 * «الخبراء خلف الإمبراطورية» as one card per expert: the portrait cutout over a glow in the expert's
 * colour (the same colour as their week), name and specialty, the bio, and «الخبرة» / «الإنجازات»
 * as disclosures so the two cards stay level.
 */
export function ExpertCards({ section, tones }: { section: LiveSection; tones: Record<string, PhaseTone> }) {
  const { intro, experts } = parseExperts(markdownOf(section));
  const fallback: PhaseTone[] = ["coral", "sky", "yellow"];

  return (
    <section id={section.id} aria-labelledby={`${section.id}-title`} className="relative isolate py-16 md:py-24">
      <OutlineWord text={sectionWord(section.id)} />
      <div className="ma-container">
        <div className="max-w-[48rem]">
          <p className="mc-eyebrow m-0">المدربون</p>
          <h2 id={`${section.id}-title`} className="t-section m-0 mt-3">
            {section.title}
          </h2>
          {intro ? <Markdown source={intro} className="mt-4 text-lg leading-9 text-fg-muted" /> : null}
        </div>

        <div data-mc-stagger className="mt-10 grid items-start gap-6 lg:grid-cols-2">
          {experts.map((expert, index) => (
            <article key={expert.name} aria-labelledby={`expert-${index}`} className={`mc-tone-${tones[expert.name] ?? fallback[index % fallback.length]} mc-expert mc-panel overflow-hidden`}>
              {expert.photo ? (
                <div className="mc-expert__media">
                  <Image src={expert.photo.src} alt={expert.photo.alt} width={360} height={350} sizes="(min-width: 600px) 300px, 70vw" className="relative mx-auto block h-auto w-[min(18rem,70%)]" />
                </div>
              ) : null}
              <div className="flex flex-col gap-4 p-6 md:p-8">
                <div>
                  <h3 id={`expert-${index}`} className="m-0 text-2xl font-bold">
                    {expert.name}
                  </h3>
                  {expert.subtitle ? <p className="m-0 mt-1 font-bold text-[var(--tone)]">{expert.subtitle}</p> : null}
                </div>
                {expert.bio.map((paragraph) => (
                  <p key={paragraph.slice(0, 40)} className="m-0 text-[15px] leading-8 text-fg-muted">
                    {paragraph}
                  </p>
                ))}
                {expert.lists.map((list, listIndex) => (
                  <details key={list.title} open={listIndex === 0} className="mc-expert__list group">
                    <summary>
                      <span className="flex items-center gap-2">
                        {list.title}
                        <span className="rounded-full bg-[var(--fill-soft)] px-2 text-xs font-medium text-fg-muted">{list.items.length}</span>
                      </span>
                    </summary>
                    <ul className="m-0 mt-3 flex list-none flex-col gap-2.5 p-0">
                      {list.items.map((item) => (
                        <li key={item.slice(0, 40)} className="flex items-start gap-2.5 text-[15px] leading-7">
                          <Check aria-hidden="true" className="mt-1.5 size-4 shrink-0 text-[var(--tone)]" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
