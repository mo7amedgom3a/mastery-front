"use client";

import { useEffect } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { DashboardActionLink } from "@/features/student-dashboard/components/dashboard-action-link";
import { routes } from "@/config/routes";

import { NotificationItem } from "@/features/notifications/notification-list";
import { loadNotifications, markRead, useNotificationsStore } from "@/features/notifications/use-notifications";
import { DashboardPanel } from "./dashboard-panel";

/** The demo's compact «آخر الإشعارات» list, reading the shared notification store. */
export function NotificationsPanel() {
  const items = useNotificationsStore((state) => state.items);
  const status = useNotificationsStore((state) => state.status);

  useEffect(() => {
    if (!items && status === "idle") void loadNotifications(5);
  }, [items, status]);

  return (
    <DashboardPanel
      id="notifications-panel-title"
      title="آخر الإشعارات"
      action={
        <DashboardActionLink href={routes.studentNotifications}>الكل</DashboardActionLink>
      }
    >
      {!items && status !== "error" ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">جارٍ تحميل الإشعارات…</span>
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : status === "error" ? (
        <p className="m-0 text-sm text-fg-muted">تعذّر تحميل الإشعارات.</p>
      ) : !items || items.length === 0 ? (
        <p className="m-0 text-sm text-fg-muted">لا توجد إشعارات بعد.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {items.slice(0, 3).map((item) => (
            <li key={item.notification_id} className="border-t border-line first:border-t-0">
              <NotificationItem
                item={item}
                compact
                onOpen={() => {
                  if (!item.read_at) void markRead(item.notification_id);
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </DashboardPanel>
  );
}
