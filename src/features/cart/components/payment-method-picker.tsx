"use client";

import { Info } from "lucide-react";
import Image from "next/image";
import { useId, useState, type ReactNode } from "react";

import { PayWayRow, PayWays } from "@/features/checkout/components/pay-ways";
import { cn } from "@/lib/cn";
import type { TamaraOptionsResponse } from "@/lib/api/commerce";
import type { PaymentMethodId } from "@/lib/shop/contract";

import { PAYMENT_METHODS, type PaymentMark } from "../model/payment-methods";
import type { TamaraMarket } from "../model/tamara-markets";
import { TamaraLogo } from "./tamara-widget";

export type TamaraState =
  | { status: "loading" }
  | { status: "ready"; options: TamaraOptionsResponse }
  | { status: "error" };

/** Why Tamara can't take this order, ready to show; null when it can. */
export function tamaraUnavailableReason(tamara: TamaraState): string | null {
  if (tamara.status === "loading") return null;
  if (tamara.status === "error") return "تمارا غير متاحة حالياً. حاول لاحقاً أو ادفع بالبطاقة.";
  const { options } = tamara;
  if (options.available) return null;
  if (options.reason === "amount_out_of_range") {
    const limits = options.payment_types?.[0];
    return limits
      ? `متاحة للطلبات من ${limits.min_amount} إلى ${limits.max_amount} ${limits.currency}.`
      : "قيمة الطلب خارج الحدود التي تقبلها تمارا.";
  }
  return "تمارا غير متاحة حالياً لهذا الطلب.";
}

/** What Tamara needs to show and collect; `usePaymentChoice` returns all of it. */
export type TamaraRowProps = {
  tamara: TamaraState;
  /** Countries Tamara works in (default first) and the one chosen for this payment. */
  markets: readonly TamaraMarket[];
  market: TamaraMarket | undefined;
  onCountryChange: (code: string) => void;
  /** The options shown are still the previous country's (a new country is loading). */
  optionsStale?: boolean;
  phone: string;
  onPhoneChange: (phone: string) => void;
  /** Shown once the visitor tried to pay with an invalid number. */
  phoneError: string | null;
};

type PaymentMethodPickerProps = TamaraRowProps & {
  method: PaymentMethodId;
  onMethodChange: (method: PaymentMethodId) => void;
  disabled: boolean;
};

const CARD = PAYMENT_METHODS.find((method) => method.id === "card");
const TAMARA = PAYMENT_METHODS.find((method) => method.id === "tamara");

/** The ways to pay an order: card (Stripe) or Tamara instalments, for customers in Tamara's countries. */
export function PaymentMethodPicker({ method, onMethodChange, disabled, ...tamara }: PaymentMethodPickerProps) {
  return (
    <PayWays value={method} onChange={(way) => (way === "installments" ? undefined : onMethodChange(way))} disabled={disabled}>
      <CardWayRow />
      <TamaraWayRow {...tamara} />
    </PayWays>
  );
}

/** The card row of a `PayWays` list: the networks say what is accepted, so no sentence does. */
export function CardWayRow({ label = CARD?.label ?? "بطاقة", name, children }: { label?: string; name?: string; children?: ReactNode }) {
  return (
    <PayWayRow way="card" label={label} name={name ?? label} end={<Marks marks={CARD?.marks ?? []} />}>
      {children}
    </PayWayRow>
  );
}

/**
 * The Tamara row of a `PayWays` list (guidelines §2.3: the provider label, a short reassurance and the gradient
 * logo). Chosen, it asks for the country and the mobile number. `children` come before those, for what
 * Tamara's price depends on.
 */
export function TamaraWayRow({
  tamara,
  markets,
  market,
  onCountryChange,
  optionsStale = false,
  phone,
  onPhoneChange,
  phoneError,
  priced = true,
  children,
}: TamaraRowProps & {
  /**
   * False while the amount depends on a choice made inside the row (the years of a subscription): the row can
   * then be chosen before Tamara has answered, and says so inside if it can't take the amount.
   */
  priced?: boolean;
  children?: ReactNode;
}) {
  const reason = tamaraUnavailableReason(tamara);
  const unavailable = priced && (reason !== null || tamara.status === "loading");
  const details =
    tamara.status === "ready" && tamara.options.available && market ? (
      <TamaraDetails
        options={tamara.options}
        markets={markets}
        market={market}
        onCountryChange={onCountryChange}
        optionsStale={optionsStale}
        phone={phone}
        onPhoneChange={onPhoneChange}
        phoneError={phoneError}
      />
    ) : !priced && reason ? (
      <p role="alert" className="m-0 border-s-4 border-pink ps-3 text-sm leading-6 font-medium">
        {reason}
      </p>
    ) : !priced ? (
      <div role="status" className="h-24 animate-pulse rounded-control bg-fg/[0.06]">
        <span className="sr-only">جارٍ التحقق من تمارا…</span>
      </div>
    ) : null;
  return (
    <PayWayRow
      way="tamara"
      label={TAMARA?.label ?? "تمارا"}
      name={TAMARA?.label ?? "تمارا"}
      note={priced && reason ? reason : TAMARA?.description}
      end={
        <>
          <CountriesInfo markets={markets} />
          <TamaraLogo />
        </>
      }
      unavailable={unavailable}
    >
      {children || details ? (
        <>
          {children}
          {details}
        </>
      ) : null}
    </PayWayRow>
  );
}

function Marks({ marks }: { marks: readonly PaymentMark[] }) {
  return (
    <ul className="m-0 flex shrink-0 list-none items-center gap-1.5 p-0" aria-label="الشبكات المقبولة">
      {marks.map((mark) => (
        <li key={mark.src} className="relative h-7 w-11 overflow-hidden rounded-sm border border-line bg-white">
          <Image src={mark.src} alt={mark.name} fill sizes="44px" unoptimized className={cn("p-0.5", mark.fit)} />
        </li>
      ))}
    </ul>
  );
}

function Flag({ market, className }: { market: TamaraMarket; className?: string }) {
  return (
    <Image
      src={market.flag}
      alt=""
      width={24}
      height={16}
      unoptimized
      className={cn("h-4 w-6 shrink-0 rounded-[2px] border border-line object-cover", className)}
    />
  );
}

/** Where Tamara works, behind an info button (a disclosure: it works with touch and keyboards alike). */
function CountriesInfo({ markets }: { markets: readonly TamaraMarket[] }) {
  const [open, setOpen] = useState(false);
  const noteId = useId();
  const list = markets.map((market) => `${market.nameAr} (${market.currency})`).join("، ");
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={noteId}
        aria-label="عن الدفع عبر تمارا"
        onClick={() => setOpen((value) => !value)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        className="grid size-7 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-fg-muted hover:text-fg"
      >
        <Info aria-hidden="true" className="size-5 fill-none" />
      </button>
      <p
        id={noteId}
        role="note"
        hidden={!open}
        className="absolute end-0 top-full z-10 m-0 mt-2 w-64 rounded-panel border border-line-strong bg-surface p-3 text-sm leading-6 shadow-lg"
      >
        الدفع بالتقسيط عبر تمارا متاح للعملاء في: {list}، برقم جوال من البلد نفسه، ويتم الدفع بعملته.
      </p>
    </div>
  );
}

function TamaraDetails({
  options,
  markets,
  market,
  onCountryChange,
  optionsStale,
  phone,
  onPhoneChange,
  phoneError,
}: {
  options: TamaraOptionsResponse;
  markets: readonly TamaraMarket[];
  market: TamaraMarket;
  onCountryChange: (code: string) => void;
  optionsStale: boolean;
  phone: string;
  onPhoneChange: (phone: string) => void;
  phoneError: string | null;
}) {
  const inputId = useId();
  return (
    <div className="flex flex-col gap-4">
      {markets.length > 1 ? (
        <div role="radiogroup" aria-label="بلد رقم الجوال" className="flex flex-wrap gap-2">
          {markets.map((candidate) => {
            const active = candidate.code === market.code;
            return (
              <button
                key={candidate.code}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onCountryChange(candidate.code)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-bold transition-colors",
                  active ? "border-accent bg-accent/10 text-fg" : "border-line bg-transparent text-fg-muted hover:text-fg",
                )}
              >
                <Flag market={candidate} />
                {candidate.nameAr}
              </button>
            );
          })}
        </div>
      ) : null}
      <p className="m-0 text-sm leading-6 text-fg-muted">
        يُدفع الطلب ب{market.currencyAr}:{" "}
        {optionsStale ? (
          <span className="font-bold text-fg">جارٍ الحساب…</span>
        ) : (
          <bdi dir="ltr" className="font-bold text-fg">
            {options.currency_code} {options.amount.toFixed(2)}
          </bdi>
        )}
      </p>
      <div className={cn("ma-field", phoneError && "is-error")}>
        <label htmlFor={inputId} className="ma-label">
          رقم الجوال ({market.nameAr})
        </label>
        <div dir="ltr" className="flex items-stretch">
          <span className="flex items-center gap-2 rounded-s-sm border border-e-0 border-line-strong bg-surface-alt px-3 text-sm font-bold">
            <Flag market={market} />+{market.dial}
          </span>
          <input
            id={inputId}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={10}
            placeholder={market.placeholder}
            value={phone}
            onChange={(event) => onPhoneChange(event.target.value.replace(/\D/g, "").replace(/^0/, ""))}
            aria-invalid={phoneError ? true : undefined}
            aria-describedby={`${inputId}-help`}
            className="ma-input min-w-0 flex-1 rounded-s-none"
          />
        </div>
        <p id={`${inputId}-help`} className="ma-help m-0">
          {phoneError ?? "سيُرسَل رمز التحقق من تمارا إلى هذا الرقم."}
        </p>
      </div>
    </div>
  );
}
