import { ArrowLeft } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";

import { TextBlocks } from "../components/text-blocks";
import { TrainerAvatar } from "../components/trainer-avatar";
import type { TrainerVM } from "../model/types";

/** عن المدرب: photo and name on one row, the trainer's short description, and a link to their profile. */
export function InstructorSection({ trainers }: { trainers: readonly TrainerVM[] }) {
  if (trainers.length === 0) {
    return null;
  }
  return (
    <section
      id="instructor"
      aria-labelledby="instructor-title"
      className="scroll-mt-[calc(var(--header-h)+4.5rem)]"
    >
      <h2 id="instructor-title" className="m-0 text-2xl font-bold">
        {trainers.length > 1 ? "عن المدربين" : "عن المدرب"}
      </h2>
      <div className="mt-6 flex flex-col gap-6">
        {trainers.map((trainer, index) => (
          <article key={trainer.id} className="flex flex-col gap-4 rounded-panel border border-line p-6">
            <div className="flex items-center gap-4">
              <TrainerAvatar trainer={trainer} size={72} index={index} />
              <h3 className="m-0 min-w-0 text-xl font-bold">{trainer.name}</h3>
            </div>
            {trainer.summary ? (
              <p className="m-0 leading-8 text-fg-muted text-pretty">{trainer.summary}</p>
            ) : trainer.bio.length > 0 ? (
              <TextBlocks blocks={trainer.bio} className="text-fg-muted" />
            ) : null}
            {trainer.href ? (
              <AppLink
                href={trainer.href}
                className="inline-flex items-center gap-1 self-start text-sm font-medium text-fg no-underline hover:text-accent"
              >
                الملف الشخصي للمدرب
                <ArrowLeft aria-hidden="true" className="size-4" />
              </AppLink>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
