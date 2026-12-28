"use client";

import { CalendarCheck2 } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { SummaryRow } from "@/features/checkout/components/pay-window";
import type { InstallmentOption } from "@/lib/api/installments";
import { cn } from "@/lib/cn";
import { formatCount, formatDate, formatMoney, fromMinor } from "@/lib/format";

import { INSTALLMENT_COUNTRIES, type InstallmentsState } from "../model/use-installments";

const PAYMENTS = { one: "دفعة واحدة", two: "دفعتان", few: "دفعات", many: "دفعة" };
const MONTHS = { one: "شهر واحد", two: "شهران", few: "أشهر", many: "شهراً" };

function money(minor: number, currency: string | null | undefined) {
  return (
    <bdi dir="ltr" className="tabular-nums">
      {formatMoney(fromMinor(minor), currency ?? undefined)}
    </bdi>
  );
}

/** What the tab says under its name: the first payment of the plan with the most payments. */
export function InstallmentsHint({ state }: { state: InstallmentsState }) {
  const longest = state.options.reduce<InstallmentOption | null>((best, option) => (!best || option.payments.length > best.payments.length ? option : best), null);
  const monthly = longest?.payments[1] ?? longest?.payments[0];
  return monthly ? <>من {money(monthly.amount_minor, state.quote?.currency_code)} شهرياً</> : <>دفعات شهرية</>;
}

/** «قسّط الآن»: the plans with their period, the currency, every payment with its date, and the rules. */
export function InstallmentsPanel({ state, about }: { state: InstallmentsState; about?: string | null }) {
  const { quote, options, option, stale } = state;
  if (!quote || !option) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">جارٍ حساب الأقساط…</span>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-32 animate-pulse rounded-panel bg-surface-alt" />
          <div className="h-32 animate-pulse rounded-panel bg-surface-alt" />
        </div>
        <div className="h-48 animate-pulse rounded-panel bg-surface-alt" />
      </div>
    );
  }
  const currency = quote.currency_code;
  return (
    <>
      <p className="m-0 leading-7 text-fg-muted">
        {about ? `${about} ` : ""}تدفع القسط الأول اليوم، والباقي يُسحب شهرياً من بطاقتك. بلا فوائد ولا رسوم.
      </p>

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

      <section className="flex flex-col gap-3">
        <h3 className="m-0 text-base font-bold">خطة التقسيط</h3>
        <div role="radiogroup" aria-label="خطة التقسيط" className="grid gap-3 sm:grid-cols-2">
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
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="m-0 text-base font-bold">عملة الأقساط</h3>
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
      </section>

      <section className={cn("flex flex-col gap-3 transition-opacity", stale && "opacity-60")} aria-busy={stale}>
        <h3 className="m-0 text-base font-bold">جدول الأقساط: {formatCount(option.payments.length, PAYMENTS)}</h3>
        <ol className="m-0 flex list-none flex-col p-0">
          {option.payments.map((payment, index) => (
            <li key={payment.number} className="relative flex items-center gap-3 pb-4 last:pb-0">
              {index < option.payments.length - 1 ? <span aria-hidden="true" className="absolute start-[0.9375rem] top-8 bottom-0 w-px bg-line-strong" /> : null}
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full border text-sm font-bold tabular-nums",
                  index === 0 ? "border-accent bg-accent/10" : "border-line-strong text-fg-muted",
                )}
              >
                {payment.number}
              </span>
              <span className={cn("min-w-0 flex-1", index === 0 && "font-bold")}>{index === 0 ? "اليوم" : formatDate(payment.due_at)}</span>
              <span className="shrink-0 font-bold">{money(payment.amount_minor, currency)}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-2 text-sm leading-6 text-fg-muted">
        <h3 className="m-0 text-base font-bold text-fg">شروط التقسيط</h3>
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
      </section>
    </>
  );
}

function PlanCard({ option, currency, selected, onSelect }: { option: InstallmentOption; currency: string | null | undefined; selected: boolean; onSelect: () => void }) {
  const [first, second] = option.payments;
  const last = option.payments.at(-1);
  const count = formatCount(option.payments.length, PAYMENTS);
  const monthly = second ?? first;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex cursor-pointer flex-col gap-1 rounded-panel border-2 p-4 text-start text-fg transition-colors",
        selected ? "border-accent bg-accent/10" : "border-line bg-transparent hover:border-line-strong",
      )}
    >
      <span className="flex w-full items-center justify-between gap-3">
        <span className="font-bold">{option.name}</span>
        <span aria-hidden="true" className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", selected ? "border-accent" : "border-line-strong")}>
          {selected ? <span className="size-2.5 rounded-full bg-accent" /> : null}
        </span>
      </span>
      {monthly ? (
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-2xl leading-9 font-bold">{money(monthly.amount_minor, currency)}</span>
          <span className="text-sm text-fg-muted">شهرياً</span>
        </span>
      ) : null}
      {first && second && first.amount_minor !== second.amount_minor ? <span className="text-sm leading-6">القسط الأول {money(first.amount_minor, currency)}</span> : null}
      <span className="flex items-start gap-1.5 text-sm leading-6 text-fg-muted">
        <CalendarCheck2 aria-hidden="true" className="mt-1 size-4 shrink-0 fill-none" />
        <span>
          {option.name === count ? "" : `${count}، `}المدة {formatCount(option.payments.length - 1, MONTHS)}
          {last ? <>، وآخر قسط {formatDate(last.due_at)}</> : null}
        </span>
      </span>
    </button>
  );
}

/** The price of the whole plan, in the currency it is charged in. */
export function InstallmentsTotal({ state }: { state: InstallmentsState }) {
  const { quote, option, stale } = state;
  const currency = quote?.currency_code;
  return (
    <div className={cn("flex flex-col gap-3 transition-opacity", stale && "opacity-60")} aria-live="polite">
      {quote?.tax_amount_minor ? <SummaryRow label="منها ضريبة القيمة المضافة">{money(quote.tax_amount_minor, currency)}</SummaryRow> : null}
      <SummaryRow label="إجمالي الأقساط" strong>
        {quote && option ? money(quote.total_amount_minor, currency) : "…"}
      </SummaryRow>
      {quote && option ? (
        <SummaryRow label={`تدفع اليوم (1 من ${option.payments.length})`}>{money(option.payments[0]?.amount_minor ?? 0, currency)}</SummaryRow>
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
      <span>أوافق على سحب هذه الأقساط من بطاقتي في مواعيدها، وعلى شروط التقسيط.</span>
    </label>
  );
}
