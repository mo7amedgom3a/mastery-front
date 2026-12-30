"use client";

import { CalendarClock, CalendarDays, CircleCheck, Clock, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import Link from "next/link";

import { requestSignIn } from "@/features/auth/sign-in-gate/store";
import { QueryProvider } from "@/components/providers/query-provider";
import { buttonClass } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { useStartCheckout } from "@/features/checkout/api/use-start-checkout";
import { useAutoPrice } from "@/features/promotions/components/auto-coupons-context";
import { WhatsappAsk } from "@/features/whatsapp/whatsapp-ask";
import { joinWaitlist, leaveWaitlist, liveDiplomaQueries, type Cohort } from "@/lib/api/live-diplomas";
import { toPricing, type Pricing } from "@/lib/pricing";
import { chooseCohort, ensureAuthStatus, saveCohort } from "@/lib/shop/use-shop-actions";
import { useShopStore } from "@/lib/shop/store";
import { cn } from "@/lib/cn";

import { detailCopy } from "../content/copy";
import { formatDateRange, formatMoment, isUndated, nextOpening } from "../model/enrollment-window";

// The payment-method dialog (card via Stripe, or Tamara instalments), loaded on the first press.
const PayDialog = dynamic(() => import("@/features/checkout/components/pay-dialog"), { ssr: false });

type Props = {
  /** Backend live-diploma slug, resolved from the training's `catalog_slug`. */
  catalogSlug: string;
  /** The page's seat price, for a cohort that names none; buttons show it with any automatic discount. */
  price: Pricing;
  /** On a cohort's own page, its number: that cohort comes first, bookable or not. */
  ownCohort?: number | null;
};

const cohortName = (cohort: Cohort) => cohort.title ?? `${detailCopy.cohort.label} ${cohort.cohort_number}`;
/** Registration is open but no seat is left. */
const isFull = (cohort: Cohort) => cohort.status === "open" && cohort.seats_available !== null && cohort.seats_available <= 0;

/**
 * Live-diploma booking. A cohort is open → pick it and pay. None is → ask to be told (the waitlist): opening one emails
 * everyone on it, and a seat is only booked by paying.
 * A cohort sold before its date is approved or its LMS course exists (`collects_whatsapp`) gives two ways: book now,
 * or be reminded by e-mail while seats remain. Paying for any cohort asks for the WhatsApp number its dates go to.
 * A cohort whose registration opens on a date shows that date, and turns bookable on its own when it comes.
 * Several cohorts can be on sale at once: each is its own card, and the cart and wishlist hold one of them.
 * Self-contained — ships its own React Query client.
 */
export default function BookingActions(props: Props) {
  return (
    <QueryProvider>
      <BookingActionsInner {...props} />
    </QueryProvider>
  );
}

/** A cohort's seat bar: how many seats are still open out of its capacity. */
function CohortSeats({ cohort }: { cohort: Cohort }) {
  const capacity = cohort.seat_capacity;
  // No seat limit: nothing to count, so show no seat bar at all.
  if (capacity === null) return null;
  if (capacity <= 0) {
    return <p className="m-0 text-xs text-fg-muted">{detailCopy.cohort.capacityUnknown}</p>;
  }
  const remaining = Math.max(0, capacity - cohort.seats_taken);
  const ratio = remaining / capacity;
  const full = remaining === 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className={cn("font-medium tabular-nums", full ? "text-fg-muted" : "text-fg")}>
          {full ? detailCopy.cohort.closed : detailCopy.cohort.seatsLeft(remaining)}
        </span>
        <span className="tabular-nums text-fg-muted">{detailCopy.cohort.seatsOf(capacity)}</span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-line">
        <div
          className={cn("h-full rounded-full", full ? "bg-coral" : "bg-accent")}
          style={{ width: `${Math.round(ratio * 100)}%` }}
        />
      </div>
    </div>
  );
}

/** Each cohort has its own price: "book your seat — 520 $", with any automatic discount. */
function ReserveLabel({ cohort, slug, fallback }: { cohort: Cohort; slug: string; fallback: Pricing }) {
  const own = cohort.price_usd == null ? fallback : toPricing(Number(cohort.price_usd), null, null, { type: "live_diploma", slug });
  return <>{`${cohort.collects_whatsapp ? detailCopy.cohort.reserveEarly : detailCopy.cohort.reserve} — ${useAutoPrice(own).price.current ?? ""}`}</>;
}

function BookingActionsInner({ catalogSlug, price, ownCohort }: Props) {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [busyWaitlist, setBusyWaitlist] = useState(false);
  const checkout = useStartCheckout();
  const saved = useShopStore((state) => state.wishlist.find((item) => item.key === `live_diploma:${catalogSlug}`));
  const carted = useShopStore((state) => state.cart.find((item) => item.key === `live_diploma:${catalogSlug}`));

  useEffect(() => {
    let active = true;
    ensureAuthStatus()
      .then((ok) => active && setAuthed(ok))
      .catch(() => active && setAuthed(false));
    return () => {
      active = false;
    };
  }, []);

  const diploma = useQuery({
    ...liveDiplomaQueries.detail(catalogSlug),
    // Someone waiting on the page for the opening sees it open without a reload.
    refetchInterval: (query) => {
      const next = nextOpening(query.state.data?.cohorts ?? [], Date.now());
      if (!next?.enrollment_opens_at) return false;
      const wait = Date.parse(next.enrollment_opens_at) - Date.now();
      return Math.min(Math.max(wait, 20_000), 60 * 60_000);
    },
  });
  const waitlist = useQuery({ ...liveDiplomaQueries.myWaitlist(catalogSlug), enabled: authed === true });

  const listed = diploma.data?.cohorts ?? [];
  const own = ownCohort ? listed.find((cohort) => cohort.cohort_number === ownCohort) : undefined;
  // Only the cohorts that can be paid for now: the page's own first, then soonest first, then the undated, then those
  // whose sessions are over; ended / closed ones are history.
  const over = (cohort: Cohort) => !isUndated(cohort) && Date.parse(cohort.ends_at) <= diploma.dataUpdatedAt;
  const cohorts = listed
    .filter((cohort) => cohort.can_enroll)
    .sort((a, b) => Number(b === own) - Number(a === own) || Number(over(a)) - Number(over(b)) || Number(isUndated(a)) - Number(isUndated(b)) || Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const scheduled = cohorts.length > 0;
  // What can't be booked but is said: the page's own cohort; else the next to open; else, with nothing on sale, a full one.
  const next = nextOpening(listed, diploma.dataUpdatedAt);
  const focus = own ? (own.can_enroll ? undefined : own) : (next ?? (scheduled ? undefined : listed.find(isFull)));
  const upcoming = focus && nextOpening([focus], diploma.dataUpdatedAt);
  // An own page's notice leads; on the main page the cohorts on sale do.
  const noticeFirst = own !== undefined || !scheduled;
  const opensAt = upcoming?.enrollment_opens_at ? formatMoment(upcoming.enrollment_opens_at, upcoming.timezone_name) : null;
  const waiting = waitlist.data?.status === "waiting";

  const [paying, setPaying] = useState<Cohort | null>(null);

  const shopItem = (cohort: Cohort | null) =>
    diploma.data
      ? { key: `live_diploma:${catalogSlug}`, kind: "live_diploma" as const, id: 1,
          slug: catalogSlug, productId: diploma.data.product_id, cohortId: cohort?.cohort_id ?? null,
          title: cohort?.page_title ?? diploma.data.title, image: (cohort ? cohort.image_url : diploma.data.image_url) ?? null,
          href: cohort ? routes.liveCohort(catalogSlug, cohort.cohort_number) : routes.liveTraining(catalogSlug), priceAmount: Number(cohort?.price_usd ?? diploma.data.price_usd) }
      : null;

  const payItem = paying ? shopItem(paying) : null;

  // Choose how to pay first: card (Stripe) or Tamara instalments, like a course's "buy now".
  const reserve = (cohort: Cohort) => {
    if (!diploma.data) return;
    checkout.clearError();
    setPaying(cohort);
  };

  const save = (cohort: Cohort | null, cart: boolean) => {
    const item = shopItem(cohort);
    if (!item) return;
    if (cart) chooseCohort(item);
    else saveCohort(item);
  };
  // An entry saved without a cohort stands for the diploma: any cohort can still be chosen for it.
  const holds = (entry: { cohortId?: string | null } | undefined, cohort: Cohort) => entry?.cohortId === cohort.cohort_id;

  /** Reminded of this very cohort, which is already on sale. */
  const reminded = (cohort: Cohort) => waiting && waitlist.data?.requested_cohort_id === cohort.cohort_id;

  const join = async (cohort: Cohort | undefined) => {
    setJoinError(null);
    if (!(await ensureAuthStatus())) {
      // Signed in over the page, then on to the waiting list they asked for.
      requestSignIn({
        title: cohort?.can_enroll ? "سجّل الدخول لنذكّرك قبل الدورة" : "سجّل الدخول لنخبرك عند فتح التسجيل",
        surface: "live_waitlist",
        onSignedIn: () => {
          setAuthed(true);
          void join(cohort);
        },
      });
      return;
    }
    setBusyWaitlist(true);
    try {
      await joinWaitlist(catalogSlug, cohort ? { requested_cohort_id: cohort.cohort_id } : {});
      await waitlist.refetch();
    } catch (error) {
      setJoinError(error instanceof Error ? error.message : "تعذّر حفظ طلب الإشعار. حاول مجدداً.");
    } finally {
      setBusyWaitlist(false);
    }
  };

  const leave = async () => {
    setJoinError(null);
    setBusyWaitlist(true);
    try {
      await leaveWaitlist(catalogSlug);
      await waitlist.refetch();
    } catch (error) {
      setJoinError(error instanceof Error ? error.message : "تعذّر إلغاء الإشعار. حاول مجدداً.");
    } finally {
      setBusyWaitlist(false);
    }
  };

  if (diploma.isPending) {
    return (
      <p className="m-0 flex items-center gap-2 text-sm text-fg-muted">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        {detailCopy.cohort.heading}…
      </p>
    );
  }

  // A missing diploma (slug not in the catalog) falls back to the page's own CTA: nothing to book. A refresh that
  // fails later keeps what is shown.
  if (!diploma.data) return null;

  const onSale = scheduled ? (
    <div>
      <p className="m-0 text-sm font-medium">{own && !own.can_enroll ? detailCopy.cohort.others : detailCopy.cohort.heading}</p>
      <ul className="m-0 mt-2 grid list-none gap-2 p-0">
        {cohorts.map((cohort) => {
          const status = detailCopy.cohort.status[cohort.status] ?? cohort.status;
          return (
            <li key={cohort.cohort_id} className="flex flex-col gap-2 rounded-panel border border-line bg-surface p-3">
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 font-medium leading-6">{cohortName(cohort)}</span>
                <span className="shrink-0 rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">
                  {status}
                </span>
              </div>
              <p className="m-0 flex items-center gap-1.5 text-xs text-fg-muted">
                <CalendarDays aria-hidden="true" className="size-3.5 shrink-0" />
                {formatDateRange(cohort)}
              </p>
              {over(cohort) ? (
                <p className="m-0 text-xs leading-5 font-medium">{detailCopy.cohort.sessionsEnded}</p>
              ) : null}
              {cohort.enrollment_closes_at ? (
                <p className="m-0 flex items-center gap-1.5 text-xs font-medium">
                  <Clock aria-hidden="true" className="size-3.5 shrink-0" />
                  {detailCopy.cohort.closesAt(formatMoment(cohort.enrollment_closes_at, cohort.timezone_name))}
                </p>
              ) : null}
              <CohortSeats cohort={cohort} />
              {cohort.collects_whatsapp ? (
                <div className="flex flex-col gap-1 border-s-4 border-accent ps-3 text-sm leading-6">
                  <p className="m-0 font-bold">{detailCopy.cohort.limited}</p>
                  <p className="m-0 text-fg-muted">{isUndated(cohort) ? detailCopy.cohort.earlyNoDate : detailCopy.cohort.earlyDated}</p>
                </div>
              ) : null}
              {cohort !== own && listed.length > 1 ? (
                <Link href={routes.liveCohort(catalogSlug, cohort.cohort_number)} className="text-xs font-medium underline underline-offset-4">
                  {detailCopy.cohort.details}
                </Link>
              ) : null}
              <div className="flex flex-wrap gap-2"><button
                type="button"
                onClick={() => reserve(cohort)}
                disabled={checkout.busy}
                className={buttonClass({ variant: "primary", size: "sm", block: true })}
              >
                <ReserveLabel cohort={cohort} slug={catalogSlug} fallback={price} />
              </button>
              {!cohort.collects_whatsapp ? null : reminded(cohort) ? (
                <div role="status" className="flex w-full flex-wrap items-center justify-between gap-2 text-sm leading-6">
                  <span className="flex min-w-0 items-start gap-2">
                    <CircleCheck aria-hidden="true" className="mt-1 size-4 shrink-0 text-success" />
                    {isUndated(cohort) ? detailCopy.cohort.remindedNoDate : detailCopy.cohort.remindedDated}
                  </span>
                  <button type="button" onClick={leave} disabled={busyWaitlist} className={buttonClass({ variant: "ghost", size: "sm" })}>
                    {busyWaitlist ? detailCopy.cohort.leaving : detailCopy.cohort.leaveWaitlist}
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => void join(cohort)} disabled={busyWaitlist || authed === null}
                  className={buttonClass({ variant: "soft", size: "sm", block: true })}>
                  {busyWaitlist ? detailCopy.cohort.joining : detailCopy.cohort.remind}
                </button>
              )}
              <button type="button" onClick={() => save(cohort, true)} disabled={holds(carted, cohort)}
                className={buttonClass({ variant: "soft", size: "sm" })}>
                {holds(carted, cohort) ? detailCopy.cohort.inCart : carted ? detailCopy.cohort.switchCart : detailCopy.cohort.addToCart}
              </button>
              <button type="button" onClick={() => save(cohort, false)} disabled={holds(saved, cohort)}
                className={buttonClass({ variant: "soft", size: "sm" })}>
                {holds(saved, cohort) ? detailCopy.cohort.saved : saved ? detailCopy.cohort.switchSaved : detailCopy.cohort.save}
              </button></div>
            </li>
          );
        })}
      </ul>
      <p className="m-0 mt-2 text-xs text-fg-muted">{detailCopy.cohort.noCoupons}</p>
    </div>
  ) : null;

  const waitingBox = (
    <div className="rounded-panel border border-line bg-surface-alt p-3 text-sm">
      <p className="m-0 flex items-center gap-2 font-medium">
        <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-success" />
        {detailCopy.cohort.registered}
      </p>
      <p className="m-0 mt-1 text-fg-muted">{opensAt ? detailCopy.cohort.registeredOpensLead(opensAt) : detailCopy.cohort.registeredLead}</p>
      <button type="button" onClick={leave} disabled={busyWaitlist} className="ma-btn ma-btn--soft ma-btn--sm mt-3">
        {busyWaitlist ? detailCopy.cohort.leaving : detailCopy.cohort.leaveWaitlist}
      </button>
      <div className="mt-3">
        <WhatsappAsk lead={detailCopy.cohort.askWhatsapp} />
      </div>
    </div>
  );

  // Why the page's cohort (or, with nothing on sale, the diploma) can't be booked now, and being told when it can.
  const ended = focus !== undefined && (focus.status === "ended" || (!isUndated(focus) && Date.parse(focus.ends_at) <= diploma.dataUpdatedAt));
  const noticeTitle = opensAt
    ? detailCopy.cohort.opensTitle(opensAt)
    : !focus
      ? detailCopy.cohort.tbaTitle
      : ended
        ? detailCopy.cohort.endedTitle(focus.cohort_number)
        : isFull(focus)
          ? detailCopy.cohort.fullTitle(focus.cohort_number)
          : detailCopy.cohort.closedTitle(focus.cohort_number);
  const noticeLead = opensAt
    ? detailCopy.cohort.opensLead
    : !focus
      ? detailCopy.cohort.tbaLead
      : scheduled
        ? detailCopy.cohort.unavailableLead
        : detailCopy.cohort.unavailableAlone;
  const notice = !scheduled || focus ? (
    <div className="flex flex-col gap-3 rounded-panel border border-line bg-surface-alt p-3">
      <p className="m-0 flex items-start gap-2 text-[15px] font-medium">
        <CalendarClock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
        {noticeTitle}
      </p>
      {focus ? (
        <p className="m-0 flex items-center gap-1.5 text-sm">
          <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
          {`${cohortName(focus)} · ${formatDateRange(focus)}`}
        </p>
      ) : null}
      {focus && focus !== own ? (
        <Link href={routes.liveCohort(catalogSlug, focus.cohort_number)} className="text-xs font-medium underline underline-offset-4">
          {detailCopy.cohort.details}
        </Link>
      ) : null}
      {waiting ? waitingBox : (
        <>
          <p className="m-0 text-sm leading-6 text-fg-muted">{noticeLead}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void join(focus)} disabled={busyWaitlist || authed === null}
              className={buttonClass({ variant: scheduled ? "soft" : "primary", size: scheduled ? "sm" : undefined, block: true })}>
              {busyWaitlist ? detailCopy.cohort.joining : detailCopy.cohort.register}
            </button>
            {scheduled ? null : (
              <button type="button" onClick={() => save(null, false)} disabled={saved !== undefined}
                className={buttonClass({ variant: "soft", size: "sm" })}>{saved ? detailCopy.cohort.saved : detailCopy.cohort.save}</button>
            )}
          </div>
        </>
      )}
    </div>
  ) : null;

  return (
    <div className="flex flex-col gap-3">
      {noticeFirst ? notice : onSale}
      {noticeFirst ? onSale : notice}

      {payItem ? <PayDialog item={payItem} checkout={checkout} onClose={() => setPaying(null)} /> : null}

      {checkout.error && !paying ? (
        <p role="alert" className={cn("m-0 border-s-4 border-pink ps-3 text-sm leading-6 font-medium")}>
          {checkout.error}
        </p>
      ) : null}
      {joinError ? (
        <p role="alert" className={cn("m-0 border-s-4 border-pink ps-3 text-sm leading-6 font-medium")}>
          {joinError}
        </p>
      ) : null}
    </div>
  );
}
