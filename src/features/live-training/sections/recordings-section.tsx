import { ArrowLeft } from "lucide-react";
import Image from "next/image";

import { AppLink } from "@/components/ui/app-link";
import { AutoPrice } from "@/features/promotions/components/auto-price";

import { OutlineWord } from "../components/outline-word";
import { detailCopy } from "../content/copy";
import { sectionWord } from "../content/section-words";
import type { CohortRecordingVM } from "../model/types";

/**
 * Recordings of earlier cohorts, each bought on its own page: for visitors who can't attend live.
 * Nothing at all when none is on sale.
 */
export function RecordingsSection({ recordings }: { recordings: CohortRecordingVM[] }) {
  if (recordings.length === 0) return null;
  return (
    <section id="recordings" aria-labelledby="recordings-title" className="relative isolate">
      <OutlineWord text={sectionWord("recordings")} />
      <div className="ma-container flex flex-col gap-8 py-16 md:py-24">
        <div className="flex max-w-[44rem] flex-col gap-3">
          <h2 id="recordings-title" className="t-section m-0">
            {detailCopy.recordings.title}
          </h2>
          <p className="m-0 text-lg text-fg-muted">{detailCopy.recordings.lead}</p>
        </div>
        <ul className="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {recordings.map((item) => (
            <li key={item.href} className="min-w-0">
              <AppLink
                href={item.href}
                className="group flex h-full flex-col overflow-hidden rounded-panel border border-line-strong bg-surface text-fg no-underline transition-colors hover:border-accent"
              >
                {item.image ? (
                  <Image src={item.image} alt="" width={640} height={360} sizes="(min-width: 1024px) 24rem, (min-width: 640px) 50vw, 100vw" className="block aspect-video h-auto w-full object-cover" />
                ) : null}
                <span className="flex flex-1 flex-col items-start gap-3 p-5">
                  <span className="ma-tag ma-tag--yellow">{item.label}</span>
                  <span className="text-lg leading-7 font-bold">{item.title}</span>
                  {item.access ? <span className="text-sm text-fg-muted">{item.access}</span> : null}
                  <span className="mt-auto flex w-full items-center justify-between gap-3 pt-2 font-bold">
                    <AutoPrice price={item.price} struckClassName="text-sm font-normal opacity-70" />
                    <span className="inline-flex items-center gap-1 text-sm underline underline-offset-4">
                      {detailCopy.recordings.open}
                      <ArrowLeft aria-hidden="true" className="size-4 fill-none" />
                    </span>
                  </span>
                </span>
              </AppLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
