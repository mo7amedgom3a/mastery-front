import { CalendarDays, Check, Clock3, Laptop, MapPin } from "lucide-react";

import { OutlineWord } from "../../components/outline-word";
import { sectionWord } from "../../content/section-words";
import type { LiveTrainingDetailVM } from "../../model/types";
import { BookingCard } from "../../sections/booking-card";
import type { MasterclassContent } from "../content/types";
import { startDates } from "./masterclass-hero";

const FACT_ICONS = [MapPin, Laptop, Clock3];

/**
 * «استثمر في نفسك»: the start date (Gregorian + Hijri), how it runs, everything included, the
 * limited-seats note, and the live booking card (`#booking`, the page's one way to pay; the hero CTA,
 * the register band and the mobile bar all point here).
 */
export function OfferSection({ training, content }: { training: LiveTrainingDetailVM; content: MasterclassContent | null }) {
  const dates = startDates(training);
  const offer = content?.offer;
  return (
    <section id="offer" aria-labelledby="offer-title" className="relative isolate overflow-clip py-20">
      <OutlineWord text={sectionWord("offer")} />
      <div className="ma-container relative grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
        <div className="flex flex-col gap-8">
          <div>
            <p className="mc-eyebrow m-0">احجز الآن</p>
            <h2 id="offer-title" className="t-section m-0 mt-3">
              {offer?.title ?? "احجز مقعدك"}
            </h2>
          </div>

          <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
            {dates ? (
              <li className="mc-panel flex items-start gap-3 p-5">
                <CalendarDays aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
                <span className="flex flex-col">
                  <span className="text-sm text-fg-muted">تاريخ البدء</span>
                  <strong className="font-bold">{dates.gregorian}</strong>
                  <span className="text-sm text-fg-muted">الموافق {dates.hijri}</span>
                </span>
              </li>
            ) : null}
            {offer?.facts.map((fact, index) => {
              const Icon = FACT_ICONS[index] ?? MapPin;
              return (
                <li key={fact.label} className="mc-panel flex items-start gap-3 p-5">
                  <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
                  <span className="flex flex-col">
                    <span className="text-sm text-fg-muted">{fact.label}</span>
                    <strong className="font-bold">{fact.value}</strong>
                  </span>
                </li>
              );
            })}
          </ul>

          {offer ? (
            <>
              <div>
                <h3 className="m-0 text-xl font-bold">ماذا يشمل البرنامج؟</h3>
                <ul data-mc-stagger className="m-0 mt-5 grid list-none gap-3 p-0 md:grid-cols-2">
                  {offer.includes.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-[15px] leading-7">
                      <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-accent">
                        <Check aria-hidden="true" className="size-3 text-on-accent" />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mc-panel p-6">
                <p className="m-0 text-xl font-bold">{offer.scarcity.title}</p>
                <p className="m-0 mt-2 text-[15px] leading-7 text-fg-muted">{offer.scarcity.text}</p>
                <p className="m-0 mt-4 font-bold text-accent">{offer.scarcity.push}</p>
              </div>
            </>
          ) : null}
        </div>

        <div className="lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:self-start">
          <BookingCard training={training} id="booking" />
        </div>
      </div>
    </section>
  );
}
