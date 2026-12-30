import { Award, BadgeCheck, Gift, Globe2, LayoutDashboard, Sparkles, Users } from "lucide-react";
import type { CSSProperties } from "react";

import { OutlineWord } from "../../components/outline-word";
import { sectionWord } from "../../content/section-words";
import type { Bonus, MasterclassContent } from "../content/types";
import { GlassText } from "../motion/glass-text";

const ICONS: Record<Bonus["icon"], typeof Award> = {
  award: Award,
  globe: Globe2,
  badge: BadgeCheck,
  gift: Gift,
  platform: LayoutDashboard,
  sparkles: Sparkles,
  users: Users,
};

function BonusCard({ bonus, index }: { bonus: Bonus; index: number }) {
  const Icon = ICONS[bonus.icon];
  return (
    <li className="mc-bonus mc-panel flex flex-col gap-3 p-6" style={{ "--i": index } as CSSProperties}>
      <span className="mc-bonus__icon grid size-12 place-items-center rounded-full border border-[var(--line)] bg-[var(--fill-soft)]">
        <Icon aria-hidden="true" className="size-6 text-accent" />
      </span>
      <h3 className="m-0 text-lg font-bold">{bonus.title}</h3>
      <p className="m-0 text-[15px] leading-7 text-fg-muted">{bonus.text}</p>
    </li>
  );
}

/**
 * «ليس مجرد تدريب.. بل مسرّعة أعمال»: the value stack. Credentials first (one row of three), then the
 * platforms and community (a row of four), so both rows are full. Cards rise in with `data-mc-stagger`.
 */
export function BonusStack({ bonuses }: { bonuses: MasterclassContent["bonuses"] }) {
  const credentials = bonuses.items.slice(0, 3);
  const tools = bonuses.items.slice(3);
  return (
    <section id="bonuses" aria-labelledby="bonuses-title" className="relative isolate py-20">
      <OutlineWord text={sectionWord("bonuses")} />
      <div className="ma-container relative">
        <p className="mc-eyebrow m-0">مزايا حصرية</p>
        <h2 id="bonuses-title" className="t-section m-0 mt-3 max-w-[52rem]">
          <GlassText>{bonuses.title}</GlassText>
        </h2>
        <p className="t-lead m-0 mt-4 max-w-[48rem]">{bonuses.lead}</p>

        <ul data-mc-stagger className="m-0 mt-10 grid list-none gap-4 p-0 md:grid-cols-3">
          {credentials.map((bonus, index) => (
            <BonusCard key={bonus.title} bonus={bonus} index={index} />
          ))}
        </ul>
        <ul data-mc-stagger className="m-0 mt-4 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {tools.map((bonus, index) => (
            <BonusCard key={bonus.title} bonus={bonus} index={index + credentials.length} />
          ))}
        </ul>
        <p className="m-0 mt-8 text-center text-lg font-bold text-accent">{bonuses.closing}</p>
      </div>
    </section>
  );
}

/** «كيف نضمن المخرجات؟»: the four methodology pillars as one full row. */
export function MethodBand({ method }: { method: MasterclassContent["method"] }) {
  return (
    <section id="method" aria-labelledby="method-title" className="relative isolate border-y border-[var(--line)] bg-[var(--mc-panel)] py-16">
      <OutlineWord text={sectionWord("method")} />
      <div className="ma-container">
        <h2 id="method-title" className="t-section m-0">
          {method.title}
        </h2>
        <p className="t-lead m-0 mt-2 max-w-[48rem]">{method.lead}</p>
        <ol data-mc-stagger className="m-0 mt-10 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {method.pillars.map((pillar, index) => (
            <li key={pillar.title} className="flex flex-col gap-2 border-t border-[var(--line)] pt-5">
              <span dir="ltr" className="mc-latin text-xs text-accent">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="m-0 text-lg font-bold">{pillar.title}</h3>
              <p className="m-0 text-[15px] leading-7 text-fg-muted">{pillar.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
