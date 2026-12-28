"use client";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { formatCount, formatDate, formatMoney, fromMinor } from "@/lib/format";

import { INSTALLMENT_COUNTRIES, type InstallmentsState } from "../model/use-installments";

const PAYMENTS = { one: "دفعة واحدة", two: "دفعتان", few: "دفعات", many: "دفعة" };

/** "Pay in installments with the academy", beside card and Tamara: the plans, every payment with its date, and the consent. */
export function InstallmentChoice({ state, name, unavailable }: { state: InstallmentsState; name: string; unavailable?: string | null }) {
  const { quote, options, option, selected, accepted, stale } = state;
  if (!quote || !option) return null;
  const currency = quote.currency_code ?? undefined;
  const money = (minor: number) => <bdi dir="ltr">{formatMoney(fromMinor(minor), currency)}</bdi>;
  const last = option.payments.at(-1);
  return (
    <div className={cn("flex flex-col gap-4 rounded-panel border p-4 transition-colors", selected ? "border-accent" : "border-line", unavailable && "opacity-60")}>
      <div className="flex items-start gap-3">
        <input
          id={`${name}-installments`}
          type="radio"
          name={name}
          value="installments"
          checked={selected}
          disabled={Boolean(unavailable)}
          onChange={state.select}
          aria-describedby={`${name}-installments-text`}
          className="mt-1.5 size-4 shrink-0 cursor-pointer accent-[var(--accent)]"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={`${name}-installments`} className="cursor-pointer font-bold">
            تقسيط مباشر من ماستري
          </label>
          <p id={`${name}-installments-text`} className="m-0 text-sm leading-6 text-fg-muted">
            {unavailable ?? (
              <>
                ادفع اليوم {money(option.payments[0]?.amount_minor ?? 0)} والباقي شهرياً من بطاقتك، بلا فوائد ولا رسوم.
              </>
            )}
          </p>
        </div>
      </div>

      {selected && !unavailable ? (
        <div className="flex flex-col gap-4 sm:ps-7" aria-busy={stale}>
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

          {options.length > 1 ? (
            <div role="radiogroup" aria-label="خطة التقسيط" className="flex flex-wrap gap-2">
              {options.map((candidate) => (
                <button
                  key={candidate.template_id}
                  type="button"
                  role="radio"
                  aria-checked={candidate.template_id === option.template_id}
                  onClick={() => state.pick(candidate.template_id)}
                  className={chip(candidate.template_id === option.template_id)}
                >
                  {candidate.name}
                </button>
              ))}
            </div>
          ) : null}

          <div role="radiogroup" aria-label="عملة الأقساط" className="flex flex-wrap gap-2">
            {INSTALLMENT_COUNTRIES.map((country) => (
              <button
                key={country.code}
                type="button"
                role="radio"
                aria-checked={country.currency === quote.currency_code}
                onClick={() => state.setCountry(country.code)}
                className={chip(country.currency === quote.currency_code)}
              >
                {country.label}
              </button>
            ))}
          </div>

          <div className={cn("flex flex-col gap-2 transition-opacity", stale && "opacity-60")}>
            <h3 className="m-0 text-sm font-bold">جدول الأقساط: {formatCount(option.payments.length, PAYMENTS)}</h3>
            <ol className="m-0 flex list-none flex-col p-0 text-sm">
              {option.payments.map((payment) => (
                <li key={payment.number} className="flex items-baseline justify-between gap-4 border-b border-line py-2 last:border-b-0">
                  <span>{payment.number === 1 ? "اليوم" : formatDate(payment.due_at)}</span>
                  <span className="font-bold">{money(payment.amount_minor)}</span>
                </li>
              ))}
            </ol>
            {quote.tax_amount_minor ? (
              <p className="m-0 flex items-baseline justify-between gap-4 text-sm text-fg-muted">
                <span>منها ضريبة القيمة المضافة</span>
                {money(quote.tax_amount_minor)}
              </p>
            ) : null}
            <p className="m-0 flex items-baseline justify-between gap-4 border-t border-line-strong pt-2 font-bold">
              <span>إجمالي الأقساط</span>
              {money(quote.total_amount_minor ?? 0)}
            </p>
          </div>

          <div className="flex flex-col gap-2 text-sm leading-6 text-fg-muted">
            <p className="m-0">
              البائع والمُحصِّل: <span className="font-bold text-fg">{quote.merchant_name}</span>
              {last ? `. آخر قسط ${formatDate(last.due_at)}` : ""}.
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

          <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 font-medium">
            <input
              type="checkbox"
              checked={accepted}
              // Nothing to agree to until the new amounts arrive, or when this purchase is refused.
              disabled={stale || Boolean(quote.blocked_reason)}
              onChange={(event) => state.accept(event.target.checked)}
              className="mt-1 size-4 shrink-0 cursor-pointer accent-[var(--accent)] disabled:cursor-default disabled:opacity-60"
            />
            <span>أوافق على سحب هذه الأقساط من بطاقتي في مواعيدها، وعلى الشروط أعلاه.</span>
          </label>
        </div>
      ) : null}
    </div>
  );
}

function chip(active: boolean): string {
  return cn(
    "min-h-11 cursor-pointer rounded-full border px-4 py-1.5 text-sm font-bold transition-colors",
    active ? "border-accent bg-accent/10 text-fg" : "border-line bg-transparent text-fg-muted hover:text-fg",
  );
}
