"use client";

import { useMutation } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { openInstallmentCardPage, type InstallmentContract } from "@/lib/api/installments";

/** The card the rest is taken from, and Stripe's page to replace it. */
export function CardPanel({ contract }: { contract: InstallmentContract }) {
  const [accepted, setAccepted] = useState(false);
  const late = contract.installments.some((payment) => payment.status === "failed");
  const change = useMutation({
    mutationFn: () => {
      const back = `${window.location.origin}${routes.studentInstallment(contract.contract_id)}`;
      return openInstallmentCardPage(contract.contract_id, { accepted: true, success_url: `${back}?card=saved`, cancel_url: back });
    },
    onSuccess: ({ url }) => window.location.assign(url),
  });
  if (!contract.card_last4) return null;
  return (
    <section aria-labelledby="installment-card-title" className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
      <h2 id="installment-card-title" className="m-0 text-xl font-bold">
        بطاقة السداد
      </h2>
      <p className="m-0 flex items-center gap-3">
        <CreditCard aria-hidden="true" className="size-6 shrink-0 fill-none text-fg-muted" />
        <bdi dir="ltr" className="font-bold capitalize">
          {contract.card_brand} •••• {contract.card_last4}
        </bdi>
      </p>
      {contract.can_change_card ? (
        <>
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-6">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-1 size-4 shrink-0 cursor-pointer accent-[var(--accent)]"
            />
            <span>أوافق على سحب الأقساط الباقية من البطاقة الجديدة{late ? "، ومنها القسط المتأخر فور حفظها" : " في مواعيدها"}.</span>
          </label>
          {change.isError ? (
            <p role="alert" className="m-0 border-s-4 border-pink ps-3 text-sm leading-6 font-medium">
              تعذّر فتح صفحة البطاقة. حاول مجدداً بعد قليل.
            </p>
          ) : null}
          <div>
            <Button variant="soft" disabled={!accepted || change.isPending || change.isSuccess} onClick={() => change.mutate()}>
              {change.isPending || change.isSuccess ? "جارٍ فتح صفحة Stripe…" : "غيّر البطاقة"}
            </Button>
          </div>
        </>
      ) : null}
    </section>
  );
}
