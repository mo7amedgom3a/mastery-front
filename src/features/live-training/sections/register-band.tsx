import { buttonClass } from "@/components/ui/button";
import { AutoPrice } from "@/features/promotions/components/auto-price";

import { OutlineWord } from "../components/outline-word";
import { WhatsAppButton } from "../components/whatsapp-button";
import { detailCopy } from "../content/copy";
import { sectionWord } from "../content/section-words";
import type { LiveTrainingDetailVM } from "../model/types";

/**
 * Closing kit CTA band: a coral field (or the trainer's band colour when the page sets one) with the
 * on-colour button, plus WhatsApp for questions.
 */
export function RegisterBand({ training }: { training: LiveTrainingDetailVM }) {
  return (
    <section id="register" aria-labelledby="register-title" className="relative isolate bg-coral bg-[image:var(--theme-band,none)] text-[color:var(--theme-on-field,var(--ink))] [--outline-stroke:color-mix(in_srgb,var(--theme-on-field,var(--ink))_45%,transparent)]">
      <OutlineWord text={sectionWord("register")} />
      <div className="ma-container flex flex-col items-start gap-8 py-16 md:flex-row md:items-end md:justify-between md:py-24">
        <div className="flex max-w-[40rem] flex-col gap-3">
          <h2 id="register-title" className="t-section m-0">
            {detailCopy.register.title}
          </h2>
          <p className="m-0 text-lg">
            {training.cohort ? `${training.cohort} · ` : null}
            {training.dateRange} ·{" "}
            {training.scheduled
              ? detailCopy.register.lead
              : training.opensAt
                ? detailCopy.register.leadOpens(training.opensAt)
                : detailCopy.register.leadTba}
          </p>
          {training.whatsappHref ? <p className="m-0 text-[15px]">{detailCopy.register.whatsappLead}</p> : null}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <a href="#booking" className={buttonClass({ variant: "on-color", size: "lg" })}>
            {training.scheduled ? (
              <>
                {detailCopy.enroll} — <AutoPrice price={training.price} struckClassName="text-sm font-normal opacity-70" />
              </>
            ) : (
              detailCopy.registerNext
            )}
          </a>
          {training.whatsappHref ? (
            <WhatsAppButton href={training.whatsappHref} label="واتساب" number={training.whatsappLabel} size="lg" />
          ) : null}
        </div>
      </div>
    </section>
  );
}
