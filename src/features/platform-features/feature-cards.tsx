import { ArrowLeft } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { brandBg } from "@/components/ui/brand-colors";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";

import type { PlatformFeature } from "./content/features";

/** Features as linked cards: the hub's grid and each feature's «مزايا مرتبطة». */
export function FeatureCards({ features }: { features: readonly PlatformFeature[] }) {
  return (
    <ul className="m-0 mt-10 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {features.map((feature) => (
        <li key={feature.slug} className="min-w-0">
          <AppLink
            href={routes.feature(feature.slug)}
            className="group flex h-full flex-col gap-3 rounded-panel border border-line bg-surface p-6 text-fg no-underline hover:border-line-strong"
          >
            <span aria-hidden="true" className={cn("h-2 w-12 rounded-full", brandBg[feature.color])} />
            <h3 className="m-0 text-xl font-bold">{feature.label}</h3>
            <p className="m-0 text-fg-muted">{feature.summary}</p>
            <span className="mt-auto inline-flex items-center gap-2 pt-2 text-sm font-bold">
              اعرف المزيد
              <ArrowLeft aria-hidden="true" className="size-4 transition-transform group-hover:-translate-x-1 motion-reduce:transition-none" />
            </span>
          </AppLink>
        </li>
      ))}
    </ul>
  );
}
