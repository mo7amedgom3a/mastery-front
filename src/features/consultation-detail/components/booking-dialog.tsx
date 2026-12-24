"use client";

import { ArrowRight, CalendarX, Globe, Info, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

import { requestSignIn } from "@/features/auth/sign-in-gate/store";
import { usePaymentRedirect } from "@/features/checkout/api/use-payment-redirect";
import { CheckoutRedirectOverlay } from "@/features/checkout/components/checkout-redirect-overlay";
import { AvailabilityCalendar, startOfMonth } from "@/components/ui/availability-calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { ApiError } from "@/lib/api/client";
import {
  CONSULTATION_TERMS_VERSION,
  createBookingCheckout,
  getAvailability,
  type AvailabilityResponse,
} from "@/lib/api/consultations";
import { getConsultationPerks, type ConsultationPerks } from "@/lib/api/subscriptions";
import { formatLongDate, formatMoney, formatTimeOfDay } from "@/lib/format";
import { ensureAuthStatus } from "@/lib/shop/use-shop-actions";

import {
  consecutiveRun,
  findSlotByStart,
  groupSlotsByDay,
  maxRunLength,
  pendingSlotKey,
} from "../model/availability";
import type { BookingVM, SlotVM } from "../model/types";
import { SessionCountToggle, SessionRail, sessionsWord } from "./session-rail";

type Step = "pick" | "signin" | "summary";

type BookingDialogProps = {
  booking: BookingVM;
  /** Slot to reopen on (ISO start), e.g. after the visitor signed in. */
  initialStart: string | null;
  onClose: () => void;
};

type AvailabilityState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: AvailabilityResponse };

function localTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

function newBookingKey(): string {
  return `consultation-${crypto.randomUUID()}`;
}

function errorCode(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const detail = error.details.detail;
  return typeof detail === "object" && detail !== null && "code" in detail && typeof detail.code === "string"
    ? detail.code
    : null;
}

function bookingErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      switch (errorCode(error)) {
        case "checkout_in_progress":
          return "ما زلنا نجهّز صفحة الدفع. حاول مجدداً بعد لحظات.";
        case "own_consultation":
          return "لا يمكنك حجز استشارتك الخاصة. سجّل الدخول بحساب آخر لتجربة الحجز.";
        case "customer_overlap":
          return "لديك استشارة أخرى في هذا الوقت. اختر موعداً آخر.";
        case "too_soon":
          return "هذا الموعد قريب جداً. اختر موعداً لاحقاً.";
        case "slot_started":
          return "بدأ هذا الموعد بالفعل. اختر موعداً آخر.";
        case "terms_changed":
          return "تغيّرت شروط الاستشارة. حدّث الصفحة وراجعها مجدداً.";
        case "credits_exhausted":
          return "لم تعد لديك جلسات مجانية كافية في اشتراكك. حدّث الصفحة لإتمام الحجز بالدفع.";
        default:
          return "لم يعد هذا الموعد متاحاً. اختر موعداً آخر.";
      }
    }
    if (error.status === 404) return "هذه الاستشارة غير متاحة للحجز حالياً.";
    if (error.status === 422) return "تعذّر حجز هذا الموعد. حدّث الصفحة واختر الموعد مجدداً.";
    if (error.status === 429) return "محاولات كثيرة في وقت قصير. انتظر قليلاً ثم حاول مجدداً.";
    if (error.status >= 500) return "الحجز غير متاح حالياً. حاول مجدداً بعد قليل.";
  }
  return "تعذّر بدء الدفع. تحقّق من اتصالك وحاول مجدداً.";
}

/**
 * Booking flow in a modal: pick a day, a start time and how many back-to-back sessions, accept the
 * terms, then pay on Stripe. Guests are asked to sign in first. The slots are held for the visitor
 * while they pay; the expert confirms the booking afterwards.
 */
export default function BookingDialog({ booking, initialStart, onClose }: BookingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const timesId = useId();
  const termsId = useId();
  const recordingId = useId();
  const [availability, setAvailability] = useState<AvailabilityState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    getAvailability(booking.productRef, undefined, { signal: controller.signal })
      .then((data) => setAvailability({ status: "ready", data }))
      .catch(() => {
        if (!controller.signal.aborted) setAvailability({ status: "error" });
      });
    return () => controller.abort();
  }, [booking.productRef]);

  const days = useMemo(
    () => (availability.status === "ready" ? groupSlotsByDay(availability.data.slots) : new Map<string, SlotVM[]>()),
    [availability],
  );
  const freeDays = useMemo(() => [...days.keys()], [days]);
  const maxSlots = availability.status === "ready" ? availability.data.max_slots : 1;

  const restored = initialStart ? findSlotByStart(days, initialStart) : null;

  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [shownMonth, setShownMonth] = useState<Date | null>(null);
  // A short note when we adjust the choice for the visitor (fewer sessions, a moved start).
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const reduceMotion = Boolean(useReducedMotion());
  const countLayoutId = useId();
  const [pickedSlot, setPickedSlot] = useState<string | null>(null);
  const [hours, setHours] = useState(1);
  const [step, setStep] = useState<Step>("pick");
  const [checking, setChecking] = useState(false);
  const [accepted, setAccepted] = useState(false);
  // The session is always recorded; this only decides whether the customer can watch it.
  const [recordingAccess, setRecordingAccess] = useState(true);
  const [paying, setPaying] = useState(false);
  const redirect = usePaymentRedirect(() => setPaying(false));
  const [payError, setPayError] = useState<string | null>(null);
  // One key per selection, so a retry (double click, flaky network) reuses the same booking.
  const keys = useRef(new Map<string, string>());
  // Subscriber perks (free sessions or a discount), read once the customer reaches the summary.
  const [perks, setPerks] = useState<ConsultationPerks | null>(null);

  useEffect(() => {
    if (step !== "summary") return;
    let live = true;
    getConsultationPerks()
      .then((value) => live && setPerks(value))
      .catch(() => live && setPerks(null));
    return () => {
      live = false;
    };
  }, [step]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => clearTimeout(noteTimer.current);
  }, []);

  const say = (text: string | null) => {
    setNote(text);
    clearTimeout(noteTimer.current);
    if (text) noteTimer.current = setTimeout(() => setNote(null), 4000);
  };

  const close = () => dialogRef.current?.close();

  const selectedDay = pickedDay ?? restored?.key ?? freeDays[0] ?? null;
  const slotId = pickedSlot ?? (pickedDay ? null : (restored?.id ?? null));
  const slots: readonly SlotVM[] = selectedDay ? (days.get(selectedDay) ?? []) : [];
  const longest = slotId ? maxRunLength(slots, slotId, maxSlots) : 1;
  // The most back-to-back sessions free anywhere on the day: longer choices are disabled.
  const dayLongest = slots.reduce((most, slot) => Math.max(most, maxRunLength(slots, slot.id, maxSlots)), 1);
  const count = slotId ? Math.min(hours, longest) : Math.min(hours, dayLongest);
  const run = slotId ? consecutiveRun(slots, slotId, count) : null;
  const startDate = run ? new Date(run[0].start) : null;
  const endDate = run ? new Date(run.at(-1)!.end) : null;
  const selectedDate = selectedDay ? dateFromKey(selectedDay) : undefined;
  const lastDay = freeDays.at(-1);
  const month = shownMonth ?? startOfMonth(selectedDate ?? new Date());

  const pickDay = (key: string) => {
    setPickedDay(key);
    setPickedSlot(null);
    say(null);
  };

  // Like the Slot Picker: a start where the chosen length does not fit takes the longest that does.
  const pickSlot = (id: string) => {
    if (!pickedDay && selectedDay) setPickedDay(selectedDay);
    setPickedSlot(id);
    const fit = maxRunLength(slots, id, maxSlots);
    if (fit < hours) {
      setHours(fit);
      say(
        fit === 1
          ? "الخبير متاح لجلسة واحدة فقط من هذا الوقت، فعدّلنا العدد."
          : `الخبير متاح لـ${sessionsWord(fit)} متتالية فقط من هذا الوقت، فعدّلنا العدد.`,
      );
    } else {
      say(null);
    }
  };

  // Changing the length grows the booking in place, or moves it to the nearest start that fits.
  const pickCount = (next: number) => {
    setHours(next);
    if (!slotId || consecutiveRun(slots, slotId, next)) return say(null);
    const current = Date.parse(slots.find((slot) => slot.id === slotId)?.start ?? "");
    const nearest = slots
      .filter((slot) => consecutiveRun(slots, slot.id, next))
      .sort((a, b) => Math.abs(Date.parse(a.start) - current) - Math.abs(Date.parse(b.start) - current))[0];
    if (nearest) {
      if (!pickedDay && selectedDay) setPickedDay(selectedDay);
      setPickedSlot(nearest.id);
      say(`نقلنا الموعد إلى ${formatTimeOfDay(new Date(nearest.start))}، أقرب وقت يتّسع لـ${sessionsWord(next)}.`);
    }
  };
  const timeZone = localTimeZone();
  const total = booking.priceAmount ? booking.priceAmount * count : null;
  const coveredBySubscription = Boolean(perks?.has_perks && perks.credits_remaining >= count);
  const discountPercent = !coveredBySubscription && perks?.discount_percent ? Number(perks.discount_percent) : null;
  const discountedTotal = total && discountPercent ? Math.round(total * (100 - discountPercent)) / 100 : null;

  const confirm = async () => {
    if (!run) return;
    setChecking(true);
    const signedIn = await ensureAuthStatus();
    setChecking(false);
    if (signedIn) {
      setStep("summary");
      return;
    }
    try {
      window.sessionStorage.setItem(pendingSlotKey(booking.id), run[0].start);
    } catch {
      // Storage blocked: the visitor picks the slot again after signing in.
    }
    setStep("signin");
  };

  const pay = async () => {
    if (!run || !accepted || availability.status !== "ready") return;
    setPaying(true);
    setPayError(null);
    const slotIds = run.map((slot) => slot.id);
    // A changed recording choice is a different request, so it gets its own idempotency key.
    const fingerprint = `${slotIds.join(",")}|${recordingAccess ? "rec" : "norec"}`;
    let key = keys.current.get(fingerprint) ?? newBookingKey();
    keys.current.set(fingerprint, key);
    const origin = window.location.origin;
    const body = {
      product_id: availability.data.product_id,
      slot_ids: slotIds,
      terms_accepted: true,
      terms_version: availability.data.terms_version || CONSULTATION_TERMS_VERSION,
      recording_access: recordingAccess,
      success_url: `${origin}${routes.studentConsultations}`,
      cancel_url: `${origin}${booking.href}`,
    };
    try {
      let result;
      try {
        result = await createBookingCheckout(body, key);
      } catch (error) {
        const code = errorCode(error);
        if (code !== "idempotency_key_reused" && code !== "idempotency_key_expired") throw error;
        key = newBookingKey();
        keys.current.set(fingerprint, key);
        result = await createBookingCheckout(body, key);
      }
      // Paid by subscription credits: already booked, nothing to pay.
      if (result.covered_by_subscription || !result.checkout) {
        window.location.assign(routes.studentConsultation(result.booking_id));
        return;
      }
      redirect.leave(result.checkout.checkout_url);
    } catch (error) {
      setPaying(false);
      setPayError(bookingErrorMessage(error));
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        // Click on the backdrop (the dialog element itself) closes it.
        if (event.target === event.currentTarget) close();
      }}
      aria-labelledby={titleId}
      // `max-w`: the browser's own dialog max-width would cost the calendar cells their touch size on phones.
      className="m-auto max-h-[calc(100svh-1rem)] w-[min(46rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-panel border border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/70"
    >
      <div className="flex flex-col gap-6 p-3 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={titleId} className="m-0 text-xl font-bold">
              {step === "summary" ? "ملخّص الحجز" : step === "signin" ? "سجّل الدخول لإتمام الحجز" : "اختر موعد الجلسة"}
            </h2>
            <p className="m-0 line-clamp-1 text-sm text-fg-muted">
              {booking.title}
              {booking.expertName ? ` · ${booking.expertName}` : null}
            </p>
          </div>
          <button type="button" onClick={close} aria-label="إغلاق" className="ma-btn ma-btn--bare ma-btn--icon size-10 min-h-10 shrink-0">
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        {step === "pick" && availability.status === "loading" ? (
          <div role="status" className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_13.5rem]">
            <span className="sr-only">جارٍ تحميل المواعيد المتاحة…</span>
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        ) : null}

        {step === "pick" && availability.status === "error" ? (
          <div className="ma-alert ma-alert--warning" role="alert">
            <div>
              <p className="ma-alert__title">تعذّر تحميل المواعيد</p>
              <p className="ma-alert__text">تحقّق من اتصالك ثم أعد فتح نافذة الحجز.</p>
            </div>
          </div>
        ) : null}

        {step === "pick" && availability.status === "ready" && freeDays.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-panel border border-line p-5">
            <CalendarX aria-hidden="true" className="size-6 text-accent" />
            <p className="m-0 font-bold">لا توجد مواعيد متاحة حالياً</p>
            <p className="m-0 text-sm leading-6 text-fg-muted">
              اكتملت مواعيد الخبير للأسابيع القادمة. احفظ الاستشارة في قائمتك وعد لاحقاً، فالمواعيد تُحدَّث باستمرار.
            </p>
          </div>
        ) : null}

        {step === "pick" && freeDays.length > 0 ? (
          <>
            {maxSlots > 1 ? (
              <div className="flex flex-col gap-2">
                <p className="m-0 text-sm font-bold">المدة</p>
                <div className="overflow-x-auto">
                  <SessionCountToggle
                    max={maxSlots}
                    available={dayLongest}
                    value={count}
                    onChange={pickCount}
                    layoutId={countLayoutId}
                  />
                </div>
                {booking.sessionLength ? (
                  <p className="m-0 text-xs text-fg-muted">مدة كل جلسة {booking.sessionLength}، والجلسات المتتالية تُحجز معاً.</p>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_16rem] sm:gap-7">
              <AvailabilityCalendar
                label="أيام الخبير المتاحة"
                month={month}
                onMonthChange={setShownMonth}
                selected={selectedDay}
                onSelect={pickDay}
                // Only months that hold a free day can be reached.
                minMonth={dateFromKey(freeDays[0])}
                maxMonth={lastDay ? dateFromKey(lastDay) : undefined}
                dayInfo={(key) => {
                  const free = days.get(key)?.length ?? 0;
                  return free
                    ? { note: String(free), description: `${free} ${free === 1 ? "موعد متاح" : "مواعيد متاحة"}` }
                    : { unavailable: true, description: "لا مواعيد" };
                }}
                footer={
                  <p className="m-0 mt-2 text-xs text-fg-muted">
                    الرقم تحت اليوم: عدد المواعيد المتاحة. الأيام المخطّطة لا مواعيد فيها.
                  </p>
                }
              />

              <div className="flex min-w-0 flex-col gap-3 sm:border-s sm:border-line sm:ps-7">
                <h3 id={timesId} className="m-0 text-sm font-bold">
                  {selectedDate ? formatLongDate(selectedDate) : "اختر يوماً"}
                </h3>
                {slots.length ? (
                  <SessionRail
                    label={selectedDate ? `المواعيد المتاحة ${formatLongDate(selectedDate)}` : "المواعيد المتاحة"}
                    slots={slots}
                    startId={slotId}
                    count={count}
                    onSelect={pickSlot}
                  />
                ) : null}
                <p className="m-0 flex items-start gap-1.5 text-xs leading-5 text-fg-muted">
                  <Globe aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
                  <span>
                    الأوقات بتوقيتك المحلي
                    {timeZone ? (
                      <>
                        {" "}
                        (<span dir="ltr">{timeZone}</span>)
                      </>
                    ) : null}
                    .
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div role="status" className="relative min-h-12 min-w-0 flex-1 overflow-hidden text-sm leading-6">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.div
                    key={note ?? (run ? `${run[0].id}-${count}` : "none")}
                    initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: reduceMotion ? 0 : -8 }}
                    transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.23, 1, 0.32, 1] }}
                    className="flex flex-col justify-center"
                  >
                    {note ? (
                      <p className="m-0 font-bold text-accent">{note}</p>
                    ) : startDate && endDate ? (
                      <>
                        <p className="m-0">
                          <strong>
                            {formatLongDate(startDate)}، {formatTimeOfDay(startDate)} – {formatTimeOfDay(endDate)}
                          </strong>
                        </p>
                        <p className="m-0 text-xs text-fg-muted">
                          {sessionsWord(count)}
                          {total ? (
                            <>
                              {" · "}
                              <span dir="ltr">{formatMoney(total)}</span>
                            </>
                          ) : null}
                        </p>
                      </>
                    ) : (
                      <p className="m-0 text-fg-muted">اختر يوماً، ثم اضغط على موعد متاح في الجدول.</p>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
              <button
                type="button"
                onClick={confirm}
                disabled={!run || checking}
                className="ma-btn ma-btn--primary shrink-0 gap-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {checking ? "لحظة…" : "تأكيد الموعد"}
              </button>
            </div>
          </>
        ) : null}

        {step === "signin" && startDate ? (
          <div className="flex flex-col gap-5">
            <p className="m-0 leading-7">
              موعدك{" "}
              <strong>
                {formatLongDate(startDate)}، {formatTimeOfDay(startDate)}
              </strong>{" "}
              محفوظ مؤقتاً. سجّل الدخول أو أنشئ حساباً لإتمام الحجز، وسنعيدك إلى هذا الموعد.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              {(["login", "register"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() =>
                    // Over this dialog: the slot stays picked and the booking goes on to its summary.
                    requestSignIn({ title: "سجّل الدخول لإتمام الحجز", tab, surface: "consultation_booking", onSignedIn: () => setStep("summary") })
                  }
                  className={tab === "login" ? "ma-btn ma-btn--primary" : "ma-btn ma-btn--soft"}
                >
                  {tab === "login" ? "تسجيل الدخول" : "إنشاء حساب"}
                </button>
              ))}
            </div>
            <BackButton onClick={() => setStep("pick")} />
          </div>
        ) : null}

        {step === "summary" && startDate && endDate ? (
          <div className="flex flex-col gap-5">
            <dl className="m-0 grid gap-x-6 gap-y-3 rounded-panel border border-line p-5 text-[15px] sm:grid-cols-[auto_minmax(0,1fr)]">
              <SummaryRow term="الاستشارة">{booking.title}</SummaryRow>
              {booking.expertName ? <SummaryRow term="الخبير">{booking.expertName}</SummaryRow> : null}
              <SummaryRow term="اليوم">{formatLongDate(startDate)}</SummaryRow>
              <SummaryRow term="الوقت">
                {formatTimeOfDay(startDate)} – {formatTimeOfDay(endDate)}
              </SummaryRow>
              <SummaryRow term="عدد الجلسات">
                {count}
                {booking.sessionLength ? ` × ${booking.sessionLength}` : null}
              </SummaryRow>
              {total ? (
                <SummaryRow term="الإجمالي">
                  {coveredBySubscription ? (
                    <span>
                      <del className="text-fg-muted" dir="ltr">{formatMoney(total)}</del>{" "}
                      <strong>مشمولة في اشتراكك</strong>
                    </span>
                  ) : discountedTotal ? (
                    <span>
                      <del className="text-fg-muted" dir="ltr">{formatMoney(total)}</del>{" "}
                      <strong dir="ltr">{formatMoney(discountedTotal)}</strong>
                    </span>
                  ) : (
                    <span dir="ltr">{formatMoney(total)}</span>
                  )}
                </SummaryRow>
              ) : null}
            </dl>

            {coveredBySubscription && perks ? (
              <div className="ma-alert ma-alert--success" role="status">
                <Info aria-hidden="true" className="fill-none" />
                <div>
                  <p className="ma-alert__title">الجلسة مشمولة في اشتراكك</p>
                  <p className="ma-alert__text">
                    يتبقّى لك {perks.credits_remaining} من {perks.credits_per_period} جلسات مجانية في هذه الفترة، وستُخصم
                    {count > 1 ? ` ${count} جلسات` : " جلسة واحدة"} عند التأكيد. لا حاجة للدفع.
                  </p>
                </div>
              </div>
            ) : discountPercent ? (
              <div className="ma-alert ma-alert--info" role="status">
                <Info aria-hidden="true" className="fill-none" />
                <div>
                  <p className="ma-alert__title">خصم المشتركين {discountPercent}٪</p>
                  <p className="ma-alert__text">يُطبَّق خصم اشتراكك تلقائياً على سعر الجلسة عند الدفع.</p>
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 rounded-panel border border-line p-5 text-sm leading-6">
              <p className="m-0 font-bold">شروط الاستشارة</p>
              <ul className="m-0 flex list-disc flex-col gap-1 ps-5 text-fg-muted">
                <li>يؤكّد الخبير الموعد بعد الدفع. إن لم يؤكّده يُردّ المبلغ كاملاً.</li>
                <li>
                  تُسجَّل كل جلسة صوتاً وصورة لضمان الجودة والرجوع إليها عند أي خلاف، ويحتفظ بالتسجيل الخبير وفريق
                  ماستري. يمكنك أن تختار أدناه مشاهدة التسجيل من حسابك بعد انتهاء الجلسة.
                </li>
                <li>يُتاح الدخول إلى الجلسة قبل موعدها بخمس دقائق، وتنتهي تلقائياً عند انتهاء المدة المحجوزة.</li>
                <li>يُردّ المبلغ إذا لم يحضر الخبير الجلسة فقط، ولا يُردّ عند غياب العميل.</li>
              </ul>
              <label htmlFor={termsId} className="flex cursor-pointer items-start gap-3 pt-1 font-bold">
                <input
                  id={termsId}
                  type="checkbox"
                  checked={accepted}
                  onChange={(event) => setAccepted(event.target.checked)}
                  className="mt-1 size-4 shrink-0 accent-current"
                />
                قرأت الشروط وأوافق عليها.
              </label>
              <label htmlFor={recordingId} className="flex cursor-pointer items-start gap-3">
                <input
                  id={recordingId}
                  type="checkbox"
                  checked={recordingAccess}
                  onChange={(event) => setRecordingAccess(event.target.checked)}
                  className="mt-1 size-4 shrink-0 accent-current"
                />
                <span>
                  أرغب في الوصول إلى تسجيل الجلسة ومشاهدته بعد انتهائها.
                  <span className="block text-xs text-fg-muted">
                    إن ألغيت هذا الخيار فلن يظهر لك التسجيل، لكنه يبقى محفوظاً لدى الخبير وفريق ماستري.
                  </span>
                </span>
              </label>
            </div>

            {payError ? (
              <div className="ma-alert ma-alert--warning" role="alert">
                <Info aria-hidden="true" className="fill-none" />
                <div>
                  <p className="ma-alert__text">{payError}</p>
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <BackButton onClick={() => setStep("pick")} label="تغيير الموعد" />
              <button
                type="button"
                onClick={pay}
                disabled={!accepted || paying}
                className="ma-btn ma-btn--primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                {coveredBySubscription
                  ? paying
                    ? "جارٍ تأكيد الحجز…"
                    : "تأكيد الحجز من اشتراكي"
                  : paying
                    ? "جارٍ تجهيز الدفع…"
                    : "المتابعة إلى الدفع"}
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <CheckoutRedirectOverlay phase={redirect.checkoutUrl ? "redirecting" : "idle"} checkoutUrl={redirect.checkoutUrl} onCancel={redirect.cancel} />
    </dialog>
  );
}

/** Local midnight of a `dayKey`, for the calendar. */
function dateFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function BackButton({ onClick, label = "العودة لاختيار الموعد" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className="ma-btn ma-btn--ghost ma-btn--sm gap-2 self-start">
      {/* Back points to the right in Arabic. */}
      <ArrowRight aria-hidden="true" className="size-4" />
      {label}
    </button>
  );
}

function SummaryRow({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-fg-muted">{term}</dt>
      <dd className="m-0 font-bold">{children}</dd>
    </>
  );
}
