import Image from "next/image";

import { brandBg } from "@/components/ui/brand-colors";
import { experts } from "@/features/landing/content/experts";
import { cn } from "@/lib/cn";

/** Six of the trainers a new trainer joins, so the page shows who they will work with (BUG-021). */
export function TrainerCollage() {
  return (
    <figure className="m-0 flex flex-col gap-3">
      <ul className="m-0 grid list-none grid-cols-3 gap-3 p-0">
        {experts.slice(0, 6).map((expert, index) => (
          <li
            key={expert.id}
            className={cn("relative aspect-[600/811] overflow-hidden rounded-panel", brandBg[expert.color], index % 3 === 1 && "translate-y-6")}
          >
            <Image src={expert.imageSmall} alt="" fill sizes="(min-width: 900px) 180px, 30vw" unoptimized className="object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-black/60 px-2 py-1.5 text-xs font-bold text-white">{expert.name}</span>
          </li>
        ))}
      </ul>
      <figcaption className="mt-6 text-sm text-fg-muted">من مدربي ماستري الحاليين.</figcaption>
    </figure>
  );
}
