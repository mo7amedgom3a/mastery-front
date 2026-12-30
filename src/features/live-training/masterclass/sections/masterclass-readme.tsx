import { Markdown } from "@/components/content/markdown";

import { OutlineWord } from "../../components/outline-word";
import { sectionWord } from "../../content/section-words";
import type { LiveTrainingDetailVM } from "../../model/types";
import { sectionElements, type LiveSection } from "../../readme/parse-live-readme";
import { BandSection, MainSection, isBandSection } from "../../readme/live-readme-sections";
import { CountUp } from "../motion/count-up";

/** A `:::method` list whose labels all start with a number ("80%", "400 مليار دولار") reads as stats. */
function statsOf(section: LiveSection) {
  const elements = sectionElements(section);
  const method = elements.length === 1 && elements[0].kind === "method" ? elements[0] : null;
  return method && method.items.length > 0 && method.items.every((item) => /^\d/.test(item.label)) ? method.items : null;
}

/** "من الشركات تستخدم التدريب عبر الإنترنت (المصدر: market.us)" → the claim and its source. */
function splitSource(text: string) {
  const match = text.match(/^(.*?)\s*\((?:المصدر|Source)[:：]\s*(.+)\)\s*$/);
  return match ? { claim: match[1], source: match[2] } : { claim: text, source: null };
}

/** README stats as a band of big counters (each counts up once in view), with the section's prose. */
function StatsBand({ section, stats }: { section: LiveSection; stats: { label: string; text: string }[] }) {
  const prose = section.segments.flatMap((segment) => (segment.kind === "markdown" ? [segment.text] : []));
  return (
    <section id={section.id} aria-labelledby={`${section.id}-title`} className="relative isolate border-y border-[var(--line)] bg-[var(--mc-panel)] py-16">
      <OutlineWord text={sectionWord(section.id)} />
      <div className="ma-container">
        {section.title ? (
          <h2 id={`${section.id}-title`} className="t-section m-0 max-w-[48rem]">
            {section.title}
          </h2>
        ) : null}
        {prose.length > 0 ? <Markdown source={prose.join("\n\n")} className="mt-4 max-w-[48rem] text-lg leading-9 text-fg-muted" /> : null}
        <dl data-mc-stagger className="m-0 mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-5">
          {stats.map((stat) => {
            const { claim, source } = splitSource(stat.text);
            return (
              <div key={stat.label} className="flex flex-col gap-2 border-t border-[var(--line)] pt-5">
                <dt className="order-2 text-[15px] leading-7 text-white/85">
                  {claim}
                  {source ? <span className="mt-1 block text-xs text-fg-muted">المصدر: {source}</span> : null}
                </dt>
                <dd className="order-1 m-0 text-4xl font-bold text-accent">
                  <CountUp text={stat.label} />
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    </section>
  );
}

/**
 * One README section inside the masterclass: stats become counters, certificates/FAQ keep their bands,
 * everything else is the live page's own section layout across the page width.
 */
export function MasterclassReadmeSection({ section, training }: { section: LiveSection; training: LiveTrainingDetailVM }) {
  const stats = statsOf(section);
  if (stats) return <StatsBand section={section} stats={stats} />;
  if (isBandSection(section)) return <BandSection section={section} />;
  return (
    <div className="relative isolate">
      <OutlineWord text={sectionWord(section.id)} />
      <div data-mc-reveal className="mc-readme ma-container py-14 md:py-20">
        <MainSection section={section} training={training} />
      </div>
    </div>
  );
}
