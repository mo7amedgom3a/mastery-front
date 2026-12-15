"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Award, PartyPopper } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { describedBy, FormError } from "@/features/auth/components/field";
import { routes } from "@/config/routes";
import { ApiError } from "@/lib/api/client";
import { certificateKeys, claimMyCertificate, type ReadyCertificate } from "@/lib/api/certificates";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";

const LATIN_NAME = /^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ .'-]{1,118}$/;

const KIND_LABELS: Record<string, string> = {
  course: "دورة",
  diploma: "دبلوم",
  live_diploma: "دبلوم مباشر",
};

/**
 * A certificate the learner earned: they confirm (or correct) the English name it prints, then the LMS issues it in
 * its design and it appears in the list (`?issued=<code>` highlights it) to download and share. Opened from the
 * "certificate ready" email (`?claim=<product>`), which focuses this card.
 */
export function ReadyCertificateCard({
  item,
  printableName,
  focused,
  onIssued,
}: {
  item: ReadyCertificate;
  /** The LMS issued it: the page highlights the certificate with this code. */
  onIssued?: (code: string) => void;
  /** The name certificates print today (confirmed certificate name, else a Latin full name). */
  printableName: string | null;
  focused: boolean;
}) {
  const id = useId();
  const router = useRouter();
  const queryClient = useQueryClient();
  const cardRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(printableName ?? "");
  const trimmed = name.trim().replace(/\s+/g, " ");
  const invalid = trimmed.length > 0 && !LATIN_NAME.test(trimmed);

  useEffect(() => {
    if (!focused) return;
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    inputRef.current?.focus({ preventScroll: true });
  }, [focused]);

  const claim = useMutation({
    mutationFn: () => claimMyCertificate(item.product_id, trimmed === (printableName ?? "") ? null : trimmed),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: certificateKeys.all });
      if (result.certificate) {
        router.push(routes.studentCertificate(result.certificate.certificate_id));
      } else if (result.lms_certificate) {
        onIssued?.(result.lms_certificate.public_code);
        const code = encodeURIComponent(result.lms_certificate.public_code);
        router.replace(`${routes.studentCertificates}?issued=${code}`, { scroll: false });
      }
    },
  });

  const error = invalid ? "اكتب الاسم بالأحرف الإنجليزية كما تريده على الشهادة." : undefined;
  const hint = "تأكد من الاسم جيداً: يُطبع على الشهادة كما هو، مثل: Mohamed Ahmed Gomaa";
  const failure = claim.isError
    ? claim.error instanceof ApiError && claim.error.status === 409
      ? "لم تكتمل متطلبات الشهادة بعد. حدّث الصفحة بعد إكمال الدورة."
      : claim.error instanceof ApiError && claim.error.status === 422
        ? "اكتب الاسم بالأحرف الإنجليزية فقط."
        : claim.error instanceof ApiError && claim.error.status === 503
          ? "منصة التعلّم غير متاحة الآن. حاول مجدداً بعد دقائق."
          : "تعذّر إصدار الشهادة. حاول مجدداً."
    : null;

  return (
    <form
      ref={cardRef}
      aria-labelledby={`${id}-title`}
      className={cn(
        "flex flex-col gap-5 rounded-panel border-2 bg-surface p-5 sm:p-6",
        focused ? "border-accent" : "border-yellow",
      )}
      onSubmit={(event) => {
        event.preventDefault();
        if (trimmed && !invalid && !claim.isPending) claim.mutate();
      }}
    >
      <div className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-yellow text-ink">
          <PartyPopper aria-hidden="true" className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="ma-tag ma-tag--green self-start">
            <Award aria-hidden="true" className="size-3.5" /> جاهزة للإصدار
          </span>
          <h2 id={`${id}-title`} className="m-0 text-lg leading-8 font-bold">
            أكملت «<bdi dir="auto">{item.title}</bdi>»
          </h2>
          <p className="m-0 max-w-[60ch] text-sm leading-6 text-fg-muted">
            {KIND_LABELS[item.product_type] ?? "برنامج"}
            {item.completed_at ? ` · أكملت المتطلبات في ${formatDate(item.completed_at)}` : ""}. تأكد من اسمك بالإنجليزية
            لتُضاف شهادتك إلى منصة التعلّم بتصميمها المعتمد، ثم حمّلها وشاركها على LinkedIn.
          </p>
        </div>
      </div>

      <div className={cn("ma-field", error && "is-error")}>
        <label htmlFor={id} className="ma-label">
          الاسم على الشهادة (بالإنجليزية)
          <span className="ms-1 text-pink" aria-label="مطلوب">
            *
          </span>
        </label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            ref={inputRef}
            id={id}
            dir="ltr"
            className="ma-input min-w-0 flex-1"
            autoComplete="name"
            placeholder="Mohamed Ahmed Gomaa"
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
            {...describedBy(id, error, hint)}
          />
          <Button type="submit" className="shrink-0" disabled={!trimmed || invalid || claim.isPending}>
            {claim.isPending ? "جارٍ إضافة الشهادة…" : "تأكيد الاسم وطلب الشهادة"}
          </Button>
        </div>
        {error ? (
          <p id={`${id}-error`} className="ma-help m-0">
            {error}
          </p>
        ) : (
          <p id={`${id}-hint`} className="ma-help m-0">
            {hint}
          </p>
        )}
      </div>

      {trimmed && !invalid ? (
        <p className="m-0 flex flex-wrap items-baseline gap-x-2 rounded-control bg-surface-alt px-4 py-3 text-sm">
          <span className="text-fg-muted">سيظهر على الشهادة:</span>
          <bdi dir="ltr" className="text-base font-bold">
            {trimmed}
          </bdi>
        </p>
      ) : null}

      <FormError message={failure} />
    </form>
  );
}
