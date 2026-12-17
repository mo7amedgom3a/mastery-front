"use client";

import { autoUpdate, flip, FloatingFocusManager, FloatingPortal, offset, shift, size, useClick, useDismiss, useFloating, useInteractions, useRole } from "@floating-ui/react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Coins } from "lucide-react";
import { useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { studyQueries, type StudyPoints } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatDate, formatNumber } from "@/lib/format";

import { actionLabel, activityLabel, costOf, pointsText } from "../model/points";

const PAGE = 10;
const MAX_SHOWN = 100;

/** «بقي 87.5 نقطة»: opens what is left, what things cost and what the points went to. */
export function PointsButton({ points }: { points: StudyPoints }) {
  const [open, setOpen] = useState(false);
  const {
    refs: { setReference, setFloating },
    floatingStyles,
    context,
  } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: "top-start",
    middleware: [
      offset(6),
      flip({ padding: 12 }),
      shift({ padding: 12 }),
      size({ padding: 12, apply: ({ availableHeight, elements }) => void (elements.floating.style.maxHeight = `${Math.min(availableHeight, 480)}px`) }),
    ],
    whileElementsMounted: autoUpdate,
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([useClick(context), useDismiss(context), useRole(context, { role: "dialog" })]);
  return (
    <>
      <button
        type="button"
        ref={setReference}
        className={cn(
          "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-ctl border-0 bg-transparent px-1 font-[inherit] text-[13px] leading-5 font-semibold tabular-nums hover:bg-(--fill-soft)",
          points.low ? "text-danger" : "text-fg",
        )}
        {...getReferenceProps()}
      >
        <Coins aria-hidden="true" className="size-4" />
        رصيدك: {pointsText(points.total)}
      </button>
      {open ? (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false}>
            <div
              ref={setFloating}
              style={floatingStyles}
              aria-label="نقاطك"
              dir="rtl"
              className="z-50 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-4 overflow-y-auto overscroll-contain rounded-panel border border-line bg-surface p-4 text-sm leading-6 text-fg shadow-lg outline-none"
              {...getFloatingProps()}
            >
              <PointsDetails points={points} />
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      ) : null}
    </>
  );
}

/** The two ways to get more: a plan, for those without one, and a pack. */
export function MorePoints({ points }: { points: StudyPoints }) {
  return (
    <div className="flex flex-wrap gap-2">
      {points.plan ? null : (
        <ButtonLink href={routes.subscriptions} size="sm">
          اشترك لنقاط أكثر
        </ButtonLink>
      )}
      <ButtonLink href={routes.studentPoints} size="sm" variant={points.plan ? "primary" : "secondary"}>
        اشترِ نقاطًا
      </ButtonLink>
    </div>
  );
}

function PointsDetails({ points }: { points: StudyPoints }) {
  const [shown, setShown] = useState(PAGE);
  // One more than shown tells whether there is more.
  const activity = useQuery({ ...studyQueries.pointsActivity(Math.min(shown + 1, MAX_SHOWN)), placeholderData: keepPreviousData });
  return (
    <>
      <div className="flex flex-col gap-1">
        <p className="m-0 text-xl leading-8 font-bold tabular-nums">{pointsText(points.total)}</p>
        <p className="m-0 text-fg-muted tabular-nums">
          {points.plan ? "من باقتك" : "مجانية"} هذا الشهر: {formatNumber(points.monthly)} من {formatNumber(points.month_total)}
          {points.refills_at ? `، وتتجدد في ${formatDate(points.refills_at)}` : ""}.
        </p>
        {points.purchased > 0 ? <p className="m-0 text-fg-muted tabular-nums">إضافية: {formatNumber(points.purchased)}. تُستخدم بعد نقاط الشهر.</p> : null}
      </div>
      <MorePoints points={points} />
      <section aria-labelledby="study-points-costs" className="flex flex-col gap-1">
        <h3 id="study-points-costs" className="m-0 text-sm leading-6 font-bold">
          كم نقطة يستخدم كل طلب؟
        </h3>
        <table className="w-full border-collapse text-[13px] leading-6 tabular-nums">
          <thead>
            <tr className="text-fg-muted">
              <th scope="col" className="p-0 text-start font-normal">
                <span className="sr-only">الطلب</span>
              </th>
              <th scope="col" className="p-0 text-end font-normal">
                المعتاد
              </th>
              <th scope="col" className="p-0 ps-4 text-end font-normal">
                الأقصى
              </th>
            </tr>
          </thead>
          <tbody>
            {points.costs.map((cost) => (
              <tr key={cost.action}>
                <th scope="row" className="p-0 text-start font-normal">
                  {actionLabel(cost.action)}
                </th>
                <td className="p-0 text-end">{formatNumber(cost.usual)}</td>
                <td className="p-0 ps-4 text-end">{formatNumber(cost.maximum)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m-0 text-[13px] leading-5 text-fg-muted">نحجز الحد الأقصى أثناء العمل، ثم نعيد ما لم يُستخدم. إذا تعذّر الطلب لا يُخصم شيء، وإذا أوقفته يُخصم ما استُخدم قبل الإيقاف.</p>
      </section>
      <section aria-labelledby="study-points-activity" className="flex flex-col gap-1">
        <h3 id="study-points-activity" className="m-0 text-sm leading-6 font-bold">
          آخر الحركات
        </h3>
        {activity.data ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {activity.data.slice(0, shown).map((item, index) => (
              <li key={`${item.at}-${index}`} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  {activityLabel(item.kind, item.what)}
                  <span className="block text-[13px] leading-5 text-fg-muted">{formatDate(item.at)}</span>
                </span>
                <bdi dir="ltr" className="shrink-0 font-semibold tabular-nums">
                  {item.points > 0 ? "+" : "−"}
                  {formatNumber(Math.abs(item.points))}
                </bdi>
              </li>
            ))}
          </ul>
        ) : activity.isError ? (
          <p className="m-0 text-fg-muted">تعذّر تحميل الحركات.</p>
        ) : (
          <Skeleton className="h-24" />
        )}
        {activity.data && activity.data.length > shown ? (
          <Button size="sm" variant="ghost" className="self-start" disabled={activity.isPlaceholderData} onClick={() => setShown((value) => value + PAGE * 2)}>
            اعرض المزيد
          </Button>
        ) : null}
      </section>
    </>
  );
}

/** In place of the composer or the button: there are not enough points, and what to do. */
export function PointsUsedUp({ points, needed }: { points: StudyPoints; needed?: number }) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-ctl bg-(--fill-soft) p-3 text-sm leading-6 tabular-nums">
      <p className="m-0">
        {needed ? `يحتاج هذا حتى ${pointsText(needed)}، ورصيدك ${formatNumber(points.total)}.` : "لا تكفي نقاطك لرسالة جديدة."}
        {points.refills_at ? ` تتجدد نقاط الشهر في ${formatDate(points.refills_at)}.` : ""}
      </p>
      <MorePoints points={points} />
    </div>
  );
}

/** What an item will take, before it starts. */
export function PointsEstimate({ points, kind }: { points: StudyPoints; kind: string }) {
  const cost = costOf(points, kind);
  return cost ? (
    <p className="m-0 text-[13px] leading-5 text-fg-muted tabular-nums">
      المعتاد: {pointsText(cost.usual)}. الأقصى: {formatNumber(cost.maximum)}.
    </p>
  ) : null;
}
