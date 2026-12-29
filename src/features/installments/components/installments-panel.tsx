"use client";

import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { SummaryRow } from "@/features/checkout/components/pay-window";
import type { InstallmentOption } from "@/lib/api/installments";
import { cn } from "@/lib/cn";
import { formatCount, formatDate, formatMoney, fromMinor } from "@/lib/format";

import { INSTALLMENT_COUNTRIES, type InstallmentsState } from "../model/use-installments";

const PAYMENTS = { one: "دفعة واحدة", two: "دفعتان", few: "دفعات", many: "دفعة" };

function money(minor: number, currency: string | null | undefined) {
  return (
    <bdi dir="ltr" className="tabular-nums">
      {formatMoney(fromMinor(minor), currency ?? undefined)}
    </bdi>
  );
}

/** What the row says at its end: the monthly payment of the plan with the most payments. */
export function InstallmentsHint({ state }: { state: InstallmentsState }) {
  const longest = state.options.reduce<InstallmentOption | null>((best, option) => (!best || option.payments.length > best.payments.length ? option : best), null);
  const monthly = longest?.payments[1] ?? longest?.payments[0];
  return monthly ? <>من {money(monthly.amount_minor, state.quote?.currency_code)} شهرياً</> : <>دفعات شهرية</>;
}

/**
 * The choices of the «تقسيط شهري» row: the plans and the currency. Every payment with its date, and the
 * rules, wait behind two disclosures: there for whoever wants them, out of the way of the choice.
 */
export function InstallmentsPanel({ state, about }: { state: InstallmentsState; about?: string | null }) {
  const { quote, options, option, stale } = state;
  if (!quote || !option) {
    return (
      <div role="status" className="grid grid-cols-2 gap-2.5">
        <span className="sr-only">جارٍ حساب الأقساط…</span>
        <div className="h-20 animate-pulse rounded-control bg-fg/[0.06]" />
        <div className="h-20 animate-pulse rounded-control bg-fg/[0.06]" />
      </div>
    );
  }
  const currency = quote.currency_code;
  return (
    <>
      {quote.blocked_reason ? (
        <p role="alert" className="m-0 border-s-4 border-pink ps-3 text-sm leading-6 font-medium">
          {quote.blocked_reason === "same_item"
            ? "لديك عقد تقسيط قائم لهذا البرنامج."
            : "لديك عقد تقسيط يحتاج إلى سداد أو مراجعة. أنهِه أولاً لتبدأ عقداً جديداً."}{" "}
          {quote.blocked_by ? (
            <AppLink href={routes.studentInstallment(quote.blocked_by)} className="font-bold underline">
              عرض العقد
            </AppLink>
          ) : null}
        </p>
      ) : null}

      {about ? <p className="m-0 text-sm leading-6 text-fg-muted">{about}</p> : null}

      <div role="radiogroup" aria-label="خطة التقسيط" className="grid grid-cols-2 gap-2.5">
        {options.map((candidate) => (
          <PlanCard
            key={candidate.template_id}
            option={candidate}
            currency={currency}
            selected={candidate.template_id === option.template_id}
            onSelect={() => state.pick(candidate.template_id)}
          />
        ))}
      </div>

      <div role="radiogroup" aria-label="عملة الأقساط" className="flex flex-wrap gap-2">
        {INSTALLMENT_COUNTRIES.map((country) => {
          const active = country.currency === currency;
          return (
            <button
              key={country.code}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => state.setCountry(country.code)}
              className={cn(
                "min-h-11 cursor-pointer rounded-full border px-4 py-1.5 text-sm font-bold transition-colors",
                active ? "border-accent bg-accent/10 text-fg" : "border-line bg-transparent text-fg-muted hover:text-fg",
              )}
            >
              {country.label}
            </button>
          );
        })}
      </div>

      <Disclosure title={<>جدول الأقساط: {formatCount(option.payments.length, PAYMENTS)}</>} className={cn("transition-opacity", stale && "opacity-60")} busy={stale}>
        <ol className="m-0 flex list-none flex-col p-0">
          {option.payments.map((payment, index) => (
            <li key={payment.number} className="relative flex items-center gap-3 pb-3 last:pb-0">
              {index < option.payments.length - 1 ? <span aria-hidden="true" className="absolute start-[0.8125rem] top-7 bottom-0 w-px bg-line-strong" /> : null}
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full border text-xs font-bold tabular-nums",
                  index === 0 ? "border-accent bg-accent/10" : "border-line-strong text-fg-muted",
                )}
              >
                {payment.number}
              </span>
              <span className={cn("min-w-0 flex-1 text-sm", index === 0 && "font-bold")}>{index === 0 ? "اليوم" : formatDate(payment.due_at)}</span>
              <span className="shrink-0 text-sm font-bold">{money(payment.amount_minor, currency)}</span>
            </li>
          ))}
        </ol>
      </Disclosure>

      <Disclosure title="شروط التقسيط">
        <div className="flex flex-col gap-2 text-sm leading-6 text-fg-muted">
          <p className="m-0">
            البائع والمُحصِّل: <span className="font-bold text-fg">{quote.merchant_name}</span>.
          </p>
          <ul className="m-0 flex list-disc flex-col gap-1 ps-5">
            {quote.terms.map((term) => (
              <li key={term}>{term}</li>
            ))}
          </ul>
          <AppLink href={routes.installmentTerms} target="_blank" className="self-start font-bold text-fg underline">
            اقرأ شروط التقسيط كاملة
          </AppLink>
        </div>
      </Disclosure>
    </>
  );
}

/** A closed-by-default detail: its title is the whole message for most customers. */
function Disclosure({ title, className, busy, children }: { title: ReactNode; className?: string; busy?: boolean; children: ReactNode }) {
  return (
    <details className={cn("group", className)} aria-busy={busy}>
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1.5 text-sm font-bold [&::-webkit-details-marker]:hidden">
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 fill-none text-fg-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        {title}
      </summary>
      <div className="pt-3 ps-5.5">{children}</div>
    </details>
  );
}

function PlanCard({ option, currency, selected, onSelect }: { option: InstallmentOption; currency: string | null | undefined; selected: boolean; onSelect: () => void }) {
  const [first, second] = option.payments;
  const monthly = second ?? first;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-control border p-3 text-start text-fg transition-colors",
        selected ? "border-accent bg-accent/10" : "border-line bg-transparent hover:border-line-strong",
      )}
    >
      <span className="text-sm font-bold">{option.name}</span>
      {monthly ? (
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-xl leading-8 font-bold">{money(monthly.amount_minor, currency)}</span>
          <span className="text-xs text-fg-muted">شهرياً</span>
        </span>
      ) : null}
      {first && second && first.amount_minor !== second.amount_minor ? <span className="text-xs leading-5 text-fg-muted">القسط الأول {money(first.amount_minor, currency)}</span> : null}
    </button>
  );
}

/** What is paid today, then the price of the whole plan, in the currency it is charged in. */
export function InstallmentsTotal({ state }: { state: InstallmentsState }) {
  const { quote, option, stale } = state;
  const currency = quote?.currency_code;
  return (
    <div className={cn("flex flex-col gap-1 transition-opacity", stale && "opacity-60")} aria-live="polite">
      <SummaryRow label={quote && option ? `تدفع اليوم (1 من ${option.payments.length})` : "تدفع اليوم"} strong>
        {quote && option ? money(option.payments[0]?.amount_minor ?? 0, currency) : "…"}
      </SummaryRow>
      {quote && option ? (
        <p className="m-0 text-sm leading-6 text-fg-muted">
          إجمالي الأقساط {money(quote.total_amount_minor, currency)}
          {quote.tax_amount_minor ? <>، منها ضريبة القيمة المضافة {money(quote.tax_amount_minor, currency)}</> : null}.
        </p>
      ) : null}
    </div>
  );
}

/** The consent, beside the button it unlocks. */
export function InstallmentsConsent({ state }: { state: InstallmentsState }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 font-medium">
      <input
        type="checkbox"
        checked={state.accepted}
        // Nothing to agree to until the new amounts arrive, or when this purchase is refused.
        disabled={state.stale || !state.option || Boolean(state.quote?.blocked_reason)}
        onChange={(event) => state.accept(event.target.checked)}
        className="mt-1 size-4 shrink-0 cursor-pointer accent-[var(--accent)] disabled:cursor-default disabled:opacity-60"
      />
      <span>
        أوافق على سحب هذه الأقساط من بطاقتي في مواعيدها، وعلى{" "}
        <AppLink href={routes.installmentTerms} target="_blank" className="font-bold underline">
          شروط التقسيط
        </AppLink>
        .
      </span>
    </label>
  );
}
