"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";
import { routes } from "@/config/routes";
import { isOnboardingSkipped } from "@/features/onboarding/model/skip";
import { getLearningProfile } from "@/lib/api/customers";
import { resendLoginCode } from "@/lib/auth/client";
import type { AuthCustomer } from "@/lib/auth/contract";
import { useAuthStore } from "@/lib/auth/store";
import { trackAuth } from "@/lib/observability/behavior";

import { authErrorMessage, retryAfterSeconds } from "../model/messages";
import { verifySchema } from "../model/schemas";
import { Field, FormError } from "./field";

type CodeStepProps = {
  /** What the visitor typed; the code goes to the account's email. */
  loginName: string;
  /** Seconds until another code may be requested. */
  resendAfter: number;
  /** Where to go once signed in (already checked to be a path on this site). */
  next: string;
  /** Signed in where the visitor already is (a dialog): called instead of leaving for `next`. */
  onSignedIn?: (customer: AuthCustomer) => void;
  onBack: () => void;
};

/**
 * Where to land after signing in. With no particular destination (`/`), a customer who hasn't set up
 * their learning profile (and didn't skip it) goes to onboarding. A real `next` (e.g. back to
 * checkout) always wins, and a failed profile read never blocks signing in.
 */
export async function landingPath(next: string, customerId: string): Promise<string> {
  if (next !== "/" || isOnboardingSkipped(customerId)) return next;
  try {
    // A slow profile read must not hold the visitor on «جارٍ التحقق…» (BUG-016).
    const profile = await withTimeout(getLearningProfile(), PROFILE_TIMEOUT_MS);
    return profile.onboarding_completed_at ? next : routes.studentOnboarding();
  } catch {
    return next;
  }
}

const VERIFY_TIMEOUT_MS = 20_000;
const PROFILE_TIMEOUT_MS = 5_000;
/** After a client-side navigation is started, how long before falling back to a full page load. */
const NAVIGATION_FALLBACK_MS = 6_000;
const TIMEOUT_MESSAGE = "استغرق التحقق وقتاً أطول من المعتاد. تأكّد من اتصالك ثم حاول مرة أخرى.";

class TimeoutError extends Error {}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError()), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Step two of signing in: the code that was emailed. Signs in and leaves for `next`. */
export function CodeStep({ loginName, resendAfter, next, onSignedIn, onBack }: CodeStepProps) {
  const router = useRouter();
  const id = useId();
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(resendAfter);
  const navigationFallback = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => () => clearTimeout(navigationFallback.current), []);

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
    let destination: string;
    try {
      const customer = await withTimeout(useAuthStore.getState().verifyCode(parsed.data.code), VERIFY_TIMEOUT_MS);
      trackAuth("signed_in");
      if (onSignedIn) {
        setPending(false);
        onSignedIn(customer);
        return;
      }
      destination = await landingPath(next, customer.customer_id);
    } catch (error) {
      setFormError(error instanceof TimeoutError ? TIMEOUT_MESSAGE : authErrorMessage(error));
      setPending(false);
      return;
    }
    // Stays pending while the next page loads. No `router.refresh()` here: fired during the pending
    // navigation it re-fetches /login and briefly renders the auth chrome over the destination. Nothing
    // server-rendered depends on the session, and the destination is fetched fresh anyway.
    router.replace(destination as Route);
    // If the client-side navigation stalls, load the page directly instead of spinning forever.
    navigationFallback.current = setTimeout(() => window.location.assign(destination), NAVIGATION_FALLBACK_MS);
  };

  const resend = async () => {
    setFormError(null);
    setNotice(null);
    setResending(true);
    try {
      const sent = await resendLoginCode();
      setSecondsLeft(sent.resendAfter);
      setNotice("أرسلنا رمزاً جديداً. الرمز السابق لم يعد صالحاً.");
    } catch (error) {
      const wait = retryAfterSeconds(error);
      if (wait) setSecondsLeft(wait);
      setFormError(authErrorMessage(error));
    } finally {
      setResending(false);
    }
  };

  return (
    <form ref={form} onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <p className="m-0 leading-7 text-fg-muted">
        إن كان{" "}
        <bdi dir="ltr" className="font-medium text-fg">
          {loginName}
        </bdi>{" "}
        مسجّلاً لدينا، فسيصلك رمز التحقق على بريدك الإلكتروني خلال لحظات. أدخله هنا لإتمام الدخول.
      </p>

      <FormError message={formError} />
      {notice ? (
        <p role="status" className="m-0 text-sm leading-6 text-fg-muted">
          {notice}
        </p>
      ) : null}

      {/* Six boxes, one digit each; pasting or the phone's autofill fills them all, and the form
          submits itself once the sixth digit is in. */}
      <Field id={id} label="رمز التحقق" error={fieldError}>
        <OtpInput
          id={id}
          name="code"
          length={6}
          label="رمز التحقق"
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

      <Button type="submit" block disabled={pending} aria-busy={pending}>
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
