import { MaybeLink } from "@/components/ui/app-link";
import { formatCount } from "@/lib/format";

import type { TrainerVM } from "../model/types";
import { TrainerAvatar } from "./trainer-avatar";

const AVATAR_SIZE = 72;
/** Avatars shown in the strip; the rest are counted. */
const MAX_AVATARS = 5;
const OTHER_TRAINER_FORMS = { one: "مدرب آخر", two: "مدربان آخران", few: "مدربين آخرين", many: "مدرباً آخر" };

/**
 * The trainers of every included programme as an overlapping avatar strip that straddles the bottom
 * edge of the hero above it, with "lead trainer and N others" beside it. Package and bundle pages.
 */
export function TrainerStrip({ trainers, label }: { trainers: readonly TrainerVM[]; label: string }) {
  const shown = trainers.slice(0, MAX_AVATARS);
  if (shown.length === 0) return null;
  const hidden = trainers.length - shown.length;
  const [lead] = trainers;
  const others = trainers.length - 1;

  return (
    <div className="ma-container relative z-10">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3" style={{ marginTop: -AVATAR_SIZE / 2 }}>
        <ul aria-label={label} className="m-0 flex list-none p-0">
          {shown.map((trainer, index) => (
            <li key={trainer.id} className={index > 0 ? "-ms-4" : undefined}>
              <MaybeLink href={trainer.href} title={trainer.name} className="group block rounded-full">
                <span className="sr-only">{trainer.name}</span>
                <TrainerAvatar
                  trainer={trainer}
                  size={AVATAR_SIZE}
                  index={index}
                  className="ring-4 ring-surface transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none"
                />
              </MaybeLink>
            </li>
          ))}
          {hidden > 0 ? (
            <li className="-ms-4">
              <span
                className="grid place-items-center rounded-full bg-surface-alt font-bold tabular-nums ring-4 ring-surface"
                style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}
              >
                <span dir="ltr">+{hidden}</span>
                <span className="sr-only">مدربين آخرين</span>
              </span>
            </li>
          ) : null}
        </ul>
        <p className="m-0 flex flex-col pb-1">
          <span className="text-xs text-fg-muted">{others > 0 ? "المدربون" : "المدرب"}</span>
          <span className="font-bold">
            {lead?.name}
            {others > 0 ? ` و${formatCount(others, OTHER_TRAINER_FORMS)}` : null}
          </span>
        </p>
      </div>
    </div>
  );
}
