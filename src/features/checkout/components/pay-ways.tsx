"use client";

import { createContext, useContext, useId, type ReactNode } from "react";

import { cn } from "@/lib/cn";

/** A way to pay: by card, through Tamara, or in the academy's own monthly payments. */
export type PayWay = "card" | "tamara" | "installments";

type Group = { name: string; value: PayWay; onChange: (way: PayWay) => void };

const GroupContext = createContext<Group | null>(null);

/**
 * The ways to pay as one bordered list of radio rows. The chosen row opens its own choices under it, so the window
 * shows one way at a time and nothing has to be explained about the others.
 */
export function PayWays({
  value,
  onChange,
  disabled,
  legend = "طريقة الدفع",
  children,
}: {
  value: PayWay;
  onChange: (way: PayWay) => void;
  disabled?: boolean;
  legend?: string;
  children: ReactNode;
}) {
  const name = useId();
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" disabled={disabled}>
      <legend className="sr-only">{legend}</legend>
      <div className="flex min-w-0 flex-col divide-y divide-line rounded-panel border border-line">
        <GroupContext.Provider value={{ name, value, onChange }}>{children}</GroupContext.Provider>
      </div>
    </fieldset>
  );
}

/** One way to pay. `children` are its choices, shown while it is the chosen one. */
export function PayWayRow({
  way,
  label,
  name,
  note,
  end,
  unavailable = false,
  children,
}: {
  way: PayWay;
  label: ReactNode;
  /** The radio's accessible name. */
  name: string;
  /** One short line under the label: a reassurance, or why this way can't be used. */
  note?: ReactNode;
  /** Logos or a price, at the row's end. */
  end?: ReactNode;
  /** Can't be chosen for this purchase. */
  unavailable?: boolean;
  children?: ReactNode;
}) {
  const group = useContext(GroupContext);
  const id = useId();
  if (!group) throw new Error("PayWayRow must be inside PayWays");
  const selected = group.value === way;
  return (
    <div className={cn("transition-colors first:rounded-t-panel last:rounded-b-panel", selected && "bg-accent/5", unavailable && "opacity-60")}>
      <div className="flex items-center gap-3 px-4">
        <label className={cn("flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2.5", !unavailable && "cursor-pointer")}>
          <input
            type="radio"
            name={group.name}
            value={way}
            checked={selected}
            disabled={unavailable}
            onChange={() => group.onChange(way)}
            aria-label={name}
            aria-describedby={note ? `${id}-note` : undefined}
            className="size-4 shrink-0 cursor-pointer accent-[var(--accent)] disabled:cursor-default"
          />
          <span className="flex min-w-0 flex-col">
            <span className="leading-6 font-bold">{label}</span>
            {note ? (
              <span id={`${id}-note`} className="text-sm leading-6 text-fg-muted">
                {note}
              </span>
            ) : null}
          </span>
        </label>
        {end ? <div className="flex shrink-0 items-center gap-1.5">{end}</div> : null}
      </div>
      {selected && children ? <div className="flex min-w-0 flex-col gap-4 px-4 pb-4">{children}</div> : null}
    </div>
  );
}

/** A small set of exclusive choices inside a row: the years of a subscription, a currency. */
export function ChoiceChips<T extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  /** Names the group for assistive tech; not shown. */
  label: string;
  options: readonly { value: T; label: ReactNode; name: string }[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0" disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "relative flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-bold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
              active ? "border-accent bg-accent/10 text-fg" : "border-line text-fg-muted hover:text-fg",
            )}
          >
            {/* Invisible over the whole chip, not clipped away: the chip itself is then what gets clicked. */}
            <input
              type="radio"
              name={name}
              checked={active}
              onChange={() => onChange(option.value)}
              aria-label={option.name}
              className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
            />
            {option.label}
          </label>
        );
      })}
    </fieldset>
  );
}
