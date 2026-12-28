"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronLeft } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { StatusTag } from "@/features/orders/components/status-tag";
import { installmentQueries } from "@/lib/api/installments";
import { formatDate, formatMoney, fromMinor } from "@/lib/format";

import { InstallmentProgress } from "./components/installment-progress";
import { contractStatus, nextPayment } from "./model/status";

/** Everything the student pays in installments with the academy, newest first. */
export function InstallmentsPage() {
  const contracts = useQuery(installmentQueries.mine());

  if (contracts.isPending) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">جارٍ تحميل الأقساط…</span>
        {[0, 1].map((index) => (
          <Skeleton key={index} className="h-32" />
        ))}
      </div>
    );
  }
  if (contracts.isError) {
    return (
      <div className="ma-alert ma-alert--warning" role="alert">
        <div>
          <p className="ma-alert__title">تعذّر تحميل أقساطك</p>
          <p className="ma-alert__text">
            <button type="button" onClick={() => void contracts.refetch()} className="cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-bold underline">
              أعد المحاولة
            </button>
          </p>
        </div>
      </div>
    );
  }
  if (contracts.data.items.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-panel border border-line p-6 md:p-10">
        <CalendarClock aria-hidden="true" className="size-8 fill-none text-accent" />
        <h2 className="m-0 text-2xl font-bold">لا أقساط عليك</h2>
        <p className="m-0 text-fg-muted">عندما تشتري برنامجاً بالتقسيط المباشر من ماستري، ستجد جدول أقساطه هنا.</p>
        <ButtonLink href={routes.search} variant="primary">
          تصفّح البرامج
        </ButtonLink>
      </div>
    );
  }

  return (
    <ul className="m-0 flex list-none flex-col gap-4 p-0">
      {contracts.data.items.map((contract) => {
        const next = nextPayment(contract);
        return (
          <li key={contract.contract_id}>
            <AppLink
              href={routes.studentInstallment(contract.contract_id)}
              className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-4 text-fg no-underline hover:border-line-strong sm:p-5"
            >
              <span className="flex flex-wrap items-start justify-between gap-3">
                <span className="min-w-0 text-lg leading-7 font-bold">{contract.title}</span>
                <span className="flex items-center gap-3">
                  <StatusTag status={contractStatus(contract)} />
                  <ChevronLeft aria-hidden="true" className="size-5 fill-none text-fg-muted" />
                </span>
              </span>
              <InstallmentProgress contract={contract} />
              {next ? (
                <span className="text-sm text-fg-muted">
                  {next.status === "failed" ? "قسط متأخر منذ" : "القسط القادم"} {formatDate(next.due_at)} ·{" "}
                  <bdi dir="ltr" className="font-bold text-fg">
                    {formatMoney(fromMinor(next.amount_minor), contract.currency_code)}
                  </bdi>
                </span>
              ) : null}
            </AppLink>
          </li>
        );
      })}
    </ul>
  );
}
