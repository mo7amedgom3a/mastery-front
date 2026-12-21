"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";
import { routes } from "@/config/routes";
import { describedBy, Field, FormError } from "@/features/auth/components/field";
import { authErrorMessage, retryAfterSeconds } from "@/features/auth/model/messages";
import { safeNextPath } from "@/features/auth/model/next-path";
import { loginSchema, verifySchema } from "@/features/auth/model/schemas";
import { requestExpertCode, verifyExpertCode } from "@/lib/auth/expert-client";

import { expertSessionKey } from "../model/session";

const EMAIL_HINT = "البريد الذي وصلتك عليه دعوة لوحة الخبراء. سنرسل إليه رمز دخول.";

function expertNext(value: string | undefined): Route {
  const path = safeNextPath(value);
  // A page of the expert dashboard that asked for sign-in; otherwise the home page.
  return path.startsWith("/expert/") && !path.startsWith(routes.expertLogin) ? (path as Route) : routes.home;
}

/**
 * Expert sign-in in two steps, like the customer sign-in: the email, then the code emailed to it.
 * There is no password.
 */
export function ExpertLoginForm({ next }: { next?: string }) {
  const id = useId();
  const [pendingEmail, setPendingEmail] = useState<{ email: string; resendAfter: number } | null>(null);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);

  if (pendingEmail) {
    return <ExpertCodeStep {...pendingEmail} next={next} onBack={() => setPendingEmail(null)} />;
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = loginSchema.safeParse({ loginName: email });
    setFormError(null);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    setFieldError(undefined);
    setPending(true);
    try {
      const sent = await requestExpertCode(parsed.data.loginName);
      setPendingEmail({ email: parsed.data.loginName, resendAfter: sent.resendAfter });
    } catch (failure) {
      setFormError(authErrorMessage(failure));
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormError message={formError} />
      <Field id={id} label="البريد الإلكتروني" error={fieldError} hint={EMAIL_HINT}>
        <input
          id={id}
          name="email"
          type="email"
          dir="ltr"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={320}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="ma-input w-full text-end"
          {...describedBy(id, fieldError, EMAIL_HINT)}
        />
      </Field>
      <Button type="submit" variant="primary" block disabled={pending} aria-busy={pending}>
        {pending ? "جارٍ الإرسال…" : "إرسال رمز الدخول"}
      </Button>
    </form>
  );
}

function ExpertCodeStep({ email, resendAfter, next, onBack }: {
  email: string; resendAfter: number; next?: string; onBack: () => void;
}) {
  const id = useId();
  const router = useRouter();
  const queryClient = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(resendAfter);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = verifySchema.safeParse({ code: new FormData(event.currentTarget).get("code") });
    setFormError(null);
    setNotice(null);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    setFieldError(undefined);
    setPending(true);
    try {
      const expert = await verifyExpertCode(email, parsed.data.code);
      queryClient.setQueryData(expertSessionKey, { expert });
      router.replace(expertNext(next));
    } catch (failure) {
      setFormError(authErrorMessage(failure));
      setPending(false);
    }
  };

  const resend = async () => {
    setFormError(null);
    setNotice(null);
    setResending(true);
    try {
      const sent = await requestExpertCode(email);
      setSecondsLeft(sent.resendAfter);
      setNotice("أرسلنا رمزًا جديدًا. الرمز السابق لم يعد صالحًا.");
    } catch (failure) {
      const wait = retryAfterSeconds(failure);
      if (wait) setSecondsLeft(wait);
      setFormError(authErrorMessage(failure));
    } finally {
      setResending(false);
    }
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-5">
      <p className="m-0 leading-7 text-fg-muted">
        إن كان{" "}
        <bdi dir="ltr" className="font-medium text-fg">{email}</bdi>{" "}
        مسجّلًا كخبير لدينا، فسيصلك رمز دخول من ستة أرقام خلال لحظات. أدخله هنا لإتمام الدخول.
      </p>

      <FormError message={formError} />
      {notice ? <p role="status" className="m-0 text-sm leading-6 text-fg-muted">{notice}</p> : null}

      <Field id={id} label="رمز الدخول" error={fieldError}>
        <OtpInput
          id={id}
          name="code"
          length={6}
          label="رمز الدخول"
          autoFocus
          disabled={pending}
          invalid={Boolean(fieldError)}
          describedById={fieldError ? `${id}-error` : undefined}
          onChange={() => {
            if (fieldError) setFieldError(undefined);
          }}
          onComplete={() => {
            // After the render that puts the full code in the hidden field.
            setTimeout(() => {
              if (!pending) form.current?.requestSubmit();
            }, 0);
          }}
        />
      </Field>

      <Button type="submit" variant="primary" block disabled={pending} aria-busy={pending}>
        {pending ? "جارٍ التحقق…" : "تأكيد الدخول"}
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-4">
        <button
          type="button"
          onClick={resend}
          disabled={secondsLeft > 0 || resending || pending}
          className="ma-btn ma-btn--ghost ma-btn--sm min-h-11"
        >
          {secondsLeft > 0 ? `إعادة الإرسال بعد ${secondsLeft} ث` : resending ? "جارٍ الإرسال…" : "إعادة إرسال الرمز"}
        </button>
        <button type="button" onClick={onBack} disabled={pending} className="ma-btn ma-btn--ghost ma-btn--sm min-h-11">
          تغيير البريد الإلكتروني
        </button>
      </div>
    </form>
  );
}
