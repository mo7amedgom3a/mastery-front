import type { InstallmentContract } from "@/lib/api/installments";
import { formatMoney, formatNumber, fromMinor } from "@/lib/format";

/** Paid of total, as a bar and in words. */
export function InstallmentProgress({ contract }: { contract: InstallmentContract }) {
  const percent = contract.total_minor > 0 ? Math.min(100, Math.round((contract.paid_minor / contract.total_minor) * 100)) : 0;
  const paid = contract.installments.filter((payment) => payment.status === "paid").length;
  return (
    <span className="flex flex-col gap-2">
      <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-surface-alt">
        <span className="block h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </span>
      <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm text-fg-muted">
        <span>
          دُفع {formatNumber(paid)} من {formatNumber(contract.payments_count)} أقساط
        </span>
        <bdi dir="ltr">
          {formatMoney(fromMinor(contract.paid_minor), contract.currency_code)} / {formatMoney(fromMinor(contract.total_minor), contract.currency_code)}
        </bdi>
      </span>
    </span>
  );
}
