"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CircleCheck, Clock, GraduationCap, MessageCircle, UserRound } from "lucide-react";
import Image from "next/image";
import { useId, useState } from "react";

import { AppLink } from "@/components/ui/app-link";
import { Button } from "@/components/ui/button";
import { PhoneInputField } from "@/components/ui/phone-input-field";
import { routes } from "@/config/routes";
import { formatDateRange, formatHours, formatSessionDay, isUndated } from "@/features/live-training/model/enrollment-window";
import { safeImage } from "@/features/student-dashboard/model/products";
import { ApiError } from "@/lib/api/client";
import { liveSeatKeys, saveSeatWhatsapp, type LiveSeat } from "@/lib/api/live-seats";

/**
 * A live diploma the student paid for before its course was added to the LMS: when and with whom it runs, and the
 * WhatsApp number the sales team contacts them on two or three days before it starts. It leaves by itself once the
 * course opens, when the diploma joins the student's programs.
 */
export function LiveSeatCard({ seat, headingLevel: Heading = "h2" }: { seat: LiveSeat; headingLevel?: "h2" | "h3" }) {
  const titleId = useId();
  const image = safeImage(seat.image_url);
  const sessions = seat.sessions ?? [];
  const cohort = seat.cohort_title ?? `الدفعة ${seat.cohort_number}`;

  return (
    <section aria-labelledby={titleId} className="@container overflow-hidden rounded-panel border border-line-strong bg-surface">
      <div className="grid grid-cols-1 @3xl:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
        <div className="flex min-w-0 flex-col gap-5 p-5 md:p-7">
          <div className="flex flex-col gap-5 @xl:flex-row @xl:items-start">
            <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-photo bg-accent @xl:w-56">
              {image ? (
                <Image src={image} alt="" fill sizes="(min-width: 640px) 224px, 100vw" className="object-cover object-top" />
              ) : (
                <GraduationCap aria-hidden="true" className="absolute inset-0 m-auto size-12 fill-none text-ink" strokeWidth={1.5} />
              )}
            </div>
            <div className="flex min-w-0 flex-col items-start gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-1 text-xs font-semibold text-success">
                <CircleCheck aria-hidden="true" className="size-3.5 fill-none" />
                مقعدك محجوز
              </span>
              <Heading id={titleId} className="m-0 text-xl leading-8 font-bold">
                <AppLink href={routes.liveTraining(seat.slug)} className="hover:underline">
                  {seat.title}
                </AppLink>
              </Heading>
              <p className="m-0 text-sm font-medium">{cohort}</p>
              <p className="m-0 flex items-center gap-2 text-sm text-fg-muted">
                <CalendarDays aria-hidden="true" className="size-4 shrink-0 fill-none text-accent" />
                {formatDateRange(seat)}
              </p>
              {seat.trainer_name ? (
                <p className="m-0 flex items-center gap-2 text-sm text-fg-muted">
                  <UserRound aria-hidden="true" className="size-4 shrink-0 fill-none text-accent" />
                  <bdi>{seat.trainer_name}</bdi>
                </p>
              ) : null}
            </div>
          </div>

          {sessions.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="m-0 text-sm font-bold">مواعيد الجلسات المباشرة</p>
              <ul className="m-0 grid list-none gap-x-6 p-0 @xl:grid-cols-2">
                {sessions.map((session) => (
                  <li key={session.starts_at} className="flex flex-col gap-0.5 border-t border-line py-2.5 text-sm">
                    <span className="font-medium">{formatSessionDay(session.starts_at, seat.timezone_name)}</span>
                    <span className="flex items-center gap-1.5 text-fg-muted">
                      <Clock aria-hidden="true" className="size-3.5 shrink-0 fill-none" />
                      {formatHours(session, seat.timezone_name)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-4 border-t border-line bg-surface-alt p-5 md:p-7 @3xl:border-s @3xl:border-t-0">
          <div className="flex flex-col gap-1.5">
            <p className="m-0 flex items-center gap-2 font-bold">
              <MessageCircle aria-hidden="true" className="size-5 shrink-0 fill-none text-accent" />
              سنتواصل معك على واتساب
            </p>
            <p className="m-0 text-sm leading-6 text-fg-muted">
              {isUndated(seat) ? "يراسلك الفريق بموعد البداية فور اعتماده، ثم بتفاصيل الدخول قبلها." : "يراسلك فريق المبيعات قبل بداية الدبلوم بيومين أو ثلاثة لإرسال تفاصيل الدخول."} اكتب الرقم الذي تستخدمه على واتساب.
            </p>
          </div>
          <WhatsappForm key={seat.whatsapp ?? ""} seat={seat} />
        </div>
      </div>
    </section>
  );
}

function WhatsappForm({ seat }: { seat: LiveSeat }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(!seat.whatsapp);
  // The account's phone is only a suggestion, and only when it says which country it is from.
  const [number, setNumber] = useState(seat.whatsapp ?? (seat.account_phone?.startsWith("+") ? seat.account_phone : ""));
  const save = useMutation({
    // People write their number the local way after the country code: +966 05… is +966 5….
    mutationFn: () => saveSeatWhatsapp(seat.cohort_id, number.replace(/^(\+\d+) +0+/, "$1")),
    onSuccess: (saved) => {
      setEditing(false);
      queryClient.setQueryData<LiveSeat[]>(liveSeatKeys.waiting(), (seats) =>
        seats?.map((item) => (item.cohort_id === saved.cohort_id ? saved : item)),
      );
    },
  });

  if (!editing) {
    return (
      <div role="status" className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 flex items-center gap-2 text-sm">
          <CircleCheck aria-hidden="true" className="size-4 shrink-0 fill-none text-success" />
          <span>
            رقمك المسجّل:{" "}
            <bdi dir="ltr" className="font-bold tabular-nums">
              {seat.whatsapp}
            </bdi>
          </span>
        </p>
        <Button variant="soft" size="sm" onClick={() => setEditing(true)}>
          تغيير الرقم
        </Button>
      </div>
    );
  }

  const invalid = save.error instanceof ApiError && save.error.status === 422;
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <PhoneInputField
        label="رقم واتساب"
        value={number}
        onChange={(value) => {
          setNumber(value);
          if (save.isError) save.reset();
        }}
        error={invalid ? "تأكد من رمز الدولة والرقم، ثم احفظ مجدداً." : undefined}
        disabled={save.isPending}
        required
      />
      {save.isError && !invalid ? (
        <p role="alert" className="m-0 text-sm text-danger">
          تعذّر حفظ الرقم. حاول مجدداً.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending || !number.trim()}>
          {save.isPending ? "جارٍ الحفظ…" : "احفظ الرقم"}
        </Button>
        {seat.whatsapp ? (
          <Button variant="ghost" onClick={() => setEditing(false)} disabled={save.isPending}>
            إلغاء
          </Button>
        ) : null}
      </div>
    </form>
  );
}
