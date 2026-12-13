"use client";

import { BellOff, MailCheck } from "lucide-react";
import type { Route } from "next";
import { useEffect, useMemo, useState } from "react";

import { AppLink } from "@/components/ui/app-link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { CustomerNotification } from "@/lib/api/notifications";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";

import {
  CATEGORY_LABELS,
  TONE_CLASSES,
  kindSpec,
  relativeTime,
  wasEmailed,
  type NotificationCategory,
} from "./kinds";
import {
  loadMoreNotifications,
  loadNotifications,
  markAllRead,
  markRead,
  useNotificationsStore,
} from "./use-notifications";

/** One notification: kind icon, title, body, time, and a «أُرسل إلى بريدك» chip for the important ones. */
export function NotificationItem({
  item,
  onOpen,
  compact = false,
}: {
  item: CustomerNotification;
  onOpen: (item: CustomerNotification) => void;
  /** Dashboard panel: title and time only. */
  compact?: boolean;
}) {
  const unread = !item.read_at;
  const spec = kindSpec(item.kind);
  const Icon = spec.icon;
  const when = relativeTime(item.created_at) ?? formatDateTime(item.created_at);
  const body = (
    <>
      <span aria-hidden="true" className={cn("grid size-9 shrink-0 place-items-center rounded-full", TONE_CLASSES[spec.tone])}>
        <Icon className="size-4 fill-none" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-start justify-between gap-3">
          <span className={cn("text-fg", compact ? "line-clamp-2 text-sm leading-6" : "leading-6", unread && "font-bold")}>
            {item.title}
          </span>
          {unread ? <span aria-label="غير مقروء" className="mt-2 size-2 shrink-0 rounded-full bg-accent" /> : null}
        </span>
        {compact ? null : <span className="text-sm text-fg-muted">{item.body}</span>}
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
          <time dateTime={item.created_at} title={formatDateTime(item.created_at)}>
            {when}
          </time>
          {!compact && wasEmailed(item) ? (
            <span className="inline-flex items-center gap-1">
              <MailCheck aria-hidden="true" className="size-3.5 fill-none" />
              أُرسل إلى بريدك أيضًا
            </span>
          ) : null}
        </span>
      </span>
    </>
  );
  const className = cn(
    "flex gap-3 rounded-lg p-3 text-start no-underline hover:bg-surface-alt",
    unread && !compact && "bg-surface-alt",
    compact && "px-0 py-2.5",
  );
  return item.link_path ? (
    <AppLink href={item.link_path as Route} onClick={() => onOpen(item)} className={className}>
      {body}
    </AppLink>
  ) : (
    <button type="button" onClick={() => onOpen(item)} className={cn(className, "w-full cursor-pointer border-0 bg-transparent font-[inherit]")}>
      {body}
    </button>
  );
}

function ListSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-2 p-2">
      <span className="sr-only">جارٍ تحميل الإشعارات…</span>
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
    </div>
  );
}

function LoadError() {
  return (
    <div className="ma-alert ma-alert--warning" role="alert">
      <p className="ma-alert__text">تعذّر تحميل الإشعارات. حاول مجددًا بعد قليل.</p>
    </div>
  );
}

/** The customer's latest notifications, newest first (the header bell's panel). Opening one marks it read. */
export function NotificationList({ limit, onOpen }: { limit: number; onOpen?: () => void }) {
  const items = useNotificationsStore((state) => state.items);
  const status = useNotificationsStore((state) => state.status);

  useEffect(() => {
    void loadNotifications(limit);
  }, [limit]);

  const open = (item: CustomerNotification) => {
    if (!item.read_at) void markRead(item.notification_id);
    onOpen?.();
  };

  if (status === "error") return <LoadError />;
  if (!items) return <ListSkeleton />;
  if (!items.length) return <p className="m-0 p-3 text-sm text-fg-muted">لا توجد إشعارات بعد.</p>;
  const shown = items.slice(0, limit);
  return (
    <div className="flex flex-col gap-2">
      {shown.some((item) => !item.read_at) ? (
        <div className="flex justify-end">
          <Button variant="bare" size="sm" onClick={() => void markAllRead()}>
            تعليم الكل كمقروء
          </Button>
        </div>
      ) : null}
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {shown.map((item) => (
          <li key={item.notification_id}>
            <NotificationItem item={item} onOpen={open} />
          </li>
        ))}
      </ul>
    </div>
  );
}

type Filter = "all" | "unread" | NotificationCategory;
const PAGE_SIZE = 20;

/**
 * The notifications page: filter by unread or category, mark all read, and load older ones. Filters apply to the
 * loaded pages; «عرض المزيد» fetches older notifications for every filter.
 */
export function NotificationCenter() {
  const items = useNotificationsStore((state) => state.items);
  const status = useNotificationsStore((state) => state.status);
  const unread = useNotificationsStore((state) => state.unread);
  const hasMore = useNotificationsStore((state) => state.hasMore);
  const loadingMore = useNotificationsStore((state) => state.loadingMore);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    void loadNotifications(PAGE_SIZE);
  }, []);

  const filters = useMemo(() => {
    const present = new Set((items ?? []).map((item) => kindSpec(item.kind).category));
    const categories = (Object.keys(CATEGORY_LABELS) as NotificationCategory[]).filter((key) => present.has(key));
    return [
      { key: "all" as Filter, label: "الكل" },
      { key: "unread" as Filter, label: unread ? `غير المقروءة (${unread})` : "غير المقروءة" },
      ...categories.map((key) => ({ key: key as Filter, label: CATEGORY_LABELS[key] })),
    ];
  }, [items, unread]);

  const shown = useMemo(
    () =>
      (items ?? []).filter((item) =>
        filter === "all" ? true : filter === "unread" ? !item.read_at : kindSpec(item.kind).category === filter,
      ),
    [items, filter],
  );

  const open = (item: CustomerNotification) => {
    if (!item.read_at) void markRead(item.notification_id);
  };

  if (status === "error") return <LoadError />;
  if (!items) return <ListSkeleton />;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-1">
        <div role="group" aria-label="تصفية الإشعارات" className="flex flex-wrap gap-2">
          {filters.map((chip) => (
            <button
              key={chip.key}
              type="button"
              aria-pressed={filter === chip.key}
              onClick={() => setFilter(chip.key)}
              className={cn(
                "min-h-9 rounded-full border px-3 text-sm font-[inherit]",
                filter === chip.key ? "border-ink bg-ink text-surface" : "border-line bg-surface text-fg hover:bg-surface-alt",
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>
        {unread ? (
          <Button variant="bare" size="sm" onClick={() => void markAllRead()}>
            تعليم الكل كمقروء
          </Button>
        ) : null}
      </div>

      <p className="m-0 flex items-center gap-1.5 px-1 text-xs text-fg-muted">
        <MailCheck aria-hidden="true" className="size-3.5 fill-none" />
        الإشعارات المهمة (الفواتير، الدفع، تذاكر الدعم، الشهادات والاستشارات) تصلك على بريدك الإلكتروني أيضًا.
      </p>

      {shown.length ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {shown.map((item) => (
            <li key={item.notification_id}>
              <NotificationItem item={item} onOpen={open} />
            </li>
          ))}
        </ul>
      ) : (
        // A full empty state with what will show up here (BUG-077).
        <EmptyState
          icon={BellOff}
          title={
            items.length === 0
              ? "لا توجد إشعارات بعد"
              : filter === "unread"
                ? "قرأت كل إشعاراتك"
                : "لا توجد إشعارات في هذا القسم"
          }
        >
          {items.length === 0
            ? "ستصلك هنا تحديثات طلباتك وتذاكر الدعم والشهادات والجلسات المباشرة."
            : "جرّب قسماً آخر، أو اعرض كل الإشعارات."}
        </EmptyState>
      )}

      {hasMore ? (
        <div className="flex justify-center pb-1">
          <Button variant="secondary" size="sm" disabled={loadingMore} onClick={() => void loadMoreNotifications(PAGE_SIZE)}>
            {loadingMore ? "جارٍ التحميل…" : "عرض المزيد"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
