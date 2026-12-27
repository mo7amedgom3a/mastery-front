"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { HandHeart } from "lucide-react";
import { useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { GIFTS_PAGE_SIZE, giftQueries } from "@/lib/api/gifts";

import { SentGift } from "./components/sent-gift";

/** What the customer bought for other people: whether it was opened, and sending it again. */
export function MyGiftsPage() {
  const [page, setPage] = useState(1);
  const gifts = useQuery({ ...giftQueries.mine(page), placeholderData: keepPreviousData });

  if (gifts.isPending) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">جارٍ تحميل هداياك…</span>
        {[0, 1].map((index) => (
          <Skeleton key={index} className="h-32" />
        ))}
      </div>
    );
  }
  if (gifts.isError) {
    return (
      <p role="alert" className="ma-alert ma-alert--warning m-0">
        تعذّر تحميل هداياك. حدّث الصفحة وحاول مجدداً.
      </p>
    );
  }
  const { items, total } = gifts.data;
  if (total === 0) {
    return (
      <EmptyState
        icon={HandHeart}
        title="لم ترسل هدية بعد"
        action={
          <ButtonLink href={routes.search} variant="soft" size="sm">
            اختر هدية
          </ButtonLink>
        }
      >
        اختر دورة أو اشتراكاً، ثم اضغط «أهدِها لشخص تحبه» في صفحته. نرسل الهدية برسالتك، وتعرف هنا متى تُفتح.
      </EmptyState>
    );
  }
  const pages = Math.ceil(total / GIFTS_PAGE_SIZE);
  return (
    <div className="flex flex-col gap-6">
      <ul aria-label="الهدايا التي أرسلتها" className="m-0 flex list-none flex-col gap-4 p-0">
        {items.map((gift) => (
          <li key={gift.gift_id}>
            <SentGift gift={gift} />
          </li>
        ))}
      </ul>
      {pages > 1 ? (
        <nav aria-label="صفحات الهدايا" className="flex items-center gap-3">
          <Button size="sm" variant="soft" disabled={page === 1 || gifts.isFetching} onClick={() => setPage(page - 1)}>
            السابق
          </Button>
          <span className="text-sm text-fg-muted" aria-live="polite">
            {page} من {pages}
          </span>
          <Button size="sm" variant="soft" disabled={page >= pages || gifts.isFetching} onClick={() => setPage(page + 1)}>
            التالي
          </Button>
        </nav>
      ) : null}
    </div>
  );
}
