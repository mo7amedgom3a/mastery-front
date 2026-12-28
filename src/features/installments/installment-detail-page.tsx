"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { AppLink } from "@/components/ui/app-link";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { StatusTag } from "@/features/orders/components/status-tag";
import { ApiError } from "@/lib/api/client";
import { installmentQueries, type InstallmentContract, type InstallmentPayment } from "@/lib/api/installments";
import { formatDate, formatMoney, fromMinor } from "@/lib/format";

import { CardPanel } from "./components/card-panel";
import { InstallmentProgress } from "./components/installment-progress";
import { contractStatus, failureText, installmentStatus } from "./model/status";

const POLL_MS = 3000;
const POLL_FOR_MS = 45_000;

/** One contract: what is paid and left, every payment with its date, the card and how to get help. */
export function InstallmentDetailPage({ contractId, cardSaved }: { contractId: string; cardSaved: boolean }) {
  const [openedAt] = useState(() => Date.now());
  const contract = useQuery({
    ...installmentQueries.one(contractId),
    // Stripe tells the backend about the new card, or the first schedule, a few seconds after the customer is back.
    refetchInterval: (query) =>
      (cardSaved || query.state.data?.status === "schedule_pending") && Date.now() - openedAt < POLL_FOR_MS ? POLL_MS : false,
  });

  if (contract.isPending) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">جارٍ تحميل الأقساط…</span>
        <Skeleton className="h-32" />
        <Skeleton className="h-60" />
      </div>
    );
  }
  if (contract.isError) {
    const notFound = contract.error instanceof ApiError && [404, 422].includes(contract.error.status);
    return (
      <div className="ma-alert ma-alert--warning" role="alert">
        <div>
          <p className="ma-alert__title">{notFound ? "لم نجد هذا العقد" : "تعذّر تحميل الأقساط"}</p>
          <p className="ma-alert__text">{notFound ? "قد يكون الرابط غير صحيح، أو العقد مرتبطاً بحساب آخر." : "تحقّق من اتصالك ثم حدّث الصفحة."}</p>
        </div>
      </div>
    );
  }

  const detail = contract.data;
  const money = (minor: number) => <bdi dir="ltr">{formatMoney(fromMinor(minor), detail.currency_code)}</bdi>;
  return (
    <div className="flex flex-col gap-8">
      <Message contract={detail} cardSaved={cardSaved} />

      <section aria-label="ملخص العقد" className="flex flex-col gap-5 rounded-panel border border-line-strong bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="m-0 min-w-0 text-xl leading-8 font-bold">{detail.title}</h2>
          <StatusTag status={contractStatus(detail)} />
        </div>
        <InstallmentProgress contract={detail} />
        <dl className="m-0 grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
          <Fact label="رقم العقد" value={<bdi dir="ltr">{detail.contract_number}</bdi>} />
          <Fact label="إجمالي الأقساط" value={money(detail.total_minor)} />
          <Fact label="المدفوع" value={money(detail.paid_minor)} />
          <Fact label="المتبقي" value={money(detail.remaining_minor)} />
        </dl>
      </section>

      <section aria-labelledby="installment-schedule-title" className="flex flex-col gap-4">
        <h2 id="installment-schedule-title" className="m-0 text-xl font-bold">
          جدول الأقساط
        </h2>
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {detail.installments.map((payment) => (
            <li key={payment.number} className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <span className="flex flex-col gap-1">
                  <span className="font-bold">القسط {payment.number}</span>
                  <span className="text-sm text-fg-muted">
                    {payment.paid_at ? `دُفع ${formatDate(payment.paid_at)}` : `موعده ${formatDate(payment.due_at)}`}
                  </span>
                </span>
                <span className="flex items-center gap-4">
                  <StatusTag status={installmentStatus(payment)} />
                  <span className="font-bold">{money(payment.amount_minor)}</span>
                </span>
              </div>
              {payment.status === "failed" ? <LatePayment payment={payment} /> : null}
              {payment.order_id ? (
                <AppLink href={routes.studentOrder(payment.order_id)} className="self-start text-sm font-bold underline">
                  الطلب والفاتورة
                </AppLink>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <CardPanel contract={detail} />

      <p className="m-0 leading-7 text-fg-muted">
        سؤال عن أقساطك أو تريد إيقافها؟{" "}
        <AppLink href={routes.studentSupportNew} className="font-bold text-fg underline">
          تواصل مع الدعم
        </AppLink>{" "}
        واذكر رقم العقد <bdi dir="ltr">{detail.contract_number}</bdi>. وتجد القواعد كاملة في{" "}
        <AppLink href={routes.installmentTerms} className="font-bold text-fg underline">
          شروط التقسيط
        </AppLink>
        .
      </p>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="m-0 font-bold">{value}</dd>
    </div>
  );
}

function LatePayment({ payment }: { payment: InstallmentPayment }) {
  return (
    <div className="flex flex-col items-start gap-3 border-s-4 border-pink ps-3 text-sm leading-6">
      <p className="m-0">
        {failureText(payment.failure_code)}
        {payment.next_attempt_at ? ` نعيد المحاولة تلقائياً ${formatDate(payment.next_attempt_at)}.` : " انتهت محاولات السحب التلقائية، فادفعه من الرابط."}
      </p>
      {payment.pay_url ? (
        <a href={payment.pay_url} className="ma-btn ma-btn--primary min-h-11" rel="noopener noreferrer">
          ادفع القسط الآن
        </a>
      ) : null}
    </div>
  );
}

/** The one thing the student should know first. */
function Message({ contract, cardSaved }: { contract: InstallmentContract; cardSaved: boolean }) {
  const text = contract.access_suspended
    ? ["وصولك موقوف مؤقتاً", "يعود فور سداد القسط المتأخر. ادفعه من الرابط الآمن في الجدول، أو غيّر البطاقة ليُسحب منها."]
    : contract.status === "past_due" || contract.status === "collections"
      ? ["لديك قسط متأخر", "ادفعه من الرابط الآمن في الجدول، أو غيّر البطاقة ليُسحب منها."]
      : contract.status === "disputed"
        ? ["الأقساط معلّقة", "يراجع البنك اعتراضاً على إحدى الدفعات، ولا يُسحب أي قسط حتى ينتهي."]
        : contract.status === "canceled"
          ? ["توقفت الأقساط", "لن يُسحب أي مبلغ آخر من بطاقتك ضمن هذا العقد."]
          : contract.status === "completed"
            ? ["اكتمل السداد", "دفعت كل الأقساط، ولن يُسحب أي مبلغ آخر."]
            : cardSaved
              ? ["حُفظت بطاقتك", "تظهر هنا خلال لحظات، وتُسحب منها الأقساط الباقية."]
              : null;
  if (!text) return null;
  const good = contract.status === "completed" || (cardSaved && contract.status === "active");
  return (
    <div className={good ? "ma-alert ma-alert--success" : "ma-alert ma-alert--warning"} role="status">
      <div>
        <p className="ma-alert__title">{text[0]}</p>
        <p className="ma-alert__text">{text[1]}</p>
      </div>
    </div>
  );
}
