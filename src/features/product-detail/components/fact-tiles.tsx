import { BookOpen, CalendarCheck, Clock, Layers, Star, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

import { productFacts, type FactKey } from "../model/facts";
import type { ProductDetailVM } from "../model/types";

const factIcon: Record<FactKey, LucideIcon> = {
  duration: Clock,
  units: Layers,
  lessons: BookOpen,
  access: CalendarCheck,
};

const sizes = {
  lg: { item: "gap-3 px-4 py-3", icon: "size-6", text: "text-lg font-bold md:text-xl" },
  sm: { item: "gap-2 px-3 py-2", icon: "size-4", text: "text-sm font-bold" },
} as const;

/** The headline facts (rating, duration, units, lessons, access) as tiles; large in the hero, compact on phones. */
export function FactTiles({
  product,
  size = "lg",
  className,
}: {
  product: ProductDetailVM;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const facts = productFacts(product);
  const s = sizes[size];
  return (
    <ul aria-label="تفاصيل البرنامج" className={cn("m-0 flex list-none flex-wrap gap-2 p-0", size === "lg" && "gap-3", className)}>
      {product.rating ? (
        <li className={cn("flex items-center rounded-panel border border-line bg-surface", s.item)}>
          <Star aria-hidden="true" className={cn("fill-yellow text-yellow", s.icon)} />
          <span className="sr-only">التقييم</span>
          <span dir="ltr" className={cn("tabular-nums", s.text)}>
            {product.rating.toFixed(1)}
          </span>
        </li>
      ) : null}
      {facts.map(({ key, label }) => {
        const Icon = factIcon[key];
        return (
          <li key={key} className={cn("flex items-center rounded-panel border border-line bg-surface", s.item)}>
            <Icon aria-hidden="true" className={cn("shrink-0 text-accent", s.icon)} />
            <span className={s.text}>{label}</span>
          </li>
        );
      })}
    </ul>
  );
}
