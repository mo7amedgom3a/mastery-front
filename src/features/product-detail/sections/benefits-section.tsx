import type { CSSProperties } from "react";

import { brandBg, brandColorAt } from "@/components/ui/brand-colors";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { cn } from "@/lib/cn";

import { benefits } from "../content/copy";

/** «تمتّع بتجربة تعليمية فريدة»: what every programme includes, as cards that rise in on scroll. */
export function BenefitsSection() {
  return (
    <Section id="benefits" aria-labelledby="benefits-title" deferRender>
      <SectionHeader
        id="benefits-title"
        label="لماذا ماستري"
        title="تمتّع بتجربة تعليمية فريدة"
        lead="كل ما تحتاجه لتتعلّم بثقة، من أول درس حتى الشهادة."
      />
      <ul className="m-0 mt-12 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {benefits.map(({ icon: Icon, text }, index) => (
          <li
            key={text}
            style={{ "--i": index } as CSSProperties}
            className="ma-benefits__card flex flex-col gap-5 rounded-panel border border-line bg-surface p-6"
          >
            <span
              aria-hidden="true"
              className={cn(
                "ma-benefits__icon grid size-12 place-content-center rounded-full text-ink",
                brandBg[brandColorAt(index)],
              )}
            >
              <Icon className="size-6" />
            </span>
            <p className="m-0 text-base leading-8 font-medium">{text}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
