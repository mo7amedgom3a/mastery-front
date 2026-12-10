"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { describedBy, Field, FormError } from "@/features/auth/components/field";
import { authErrorMessage } from "@/features/auth/model/messages";
import { safeNextPath } from "@/features/auth/model/next-path";
import {
  changeExpertPassword,
  expertSignIn,
  requestExpertPasswordReset,
  resetExpertPassword,
} from "@/lib/auth/expert-client";

import { expertSessionKey } from "../model/session";

const PASSWORD_RULES = "10 أحرف على الأقل، تخلط الحروف مع أرقام أو رموز.";

function expertNext(value: string | undefined): Route {
  const path = safeNextPath(value);
  return path.startsWith("/expert") && !path.startsWith(routes.expertLogin) ? (path as Route) : routes.expertDashboard;
}

function PasswordInput({ id, value, onChange, autoComplete, error, hint }: {
  id: string; value: string; onChange: (value: string) => void; autoComplete: string; error?: string; hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? "text" : "password"}
        dir="ltr"
        required
        value={value}
        autoComplete={autoComplete}
        onChange={(event) => onChange(event.target.value)}
        className="ma-input w-full pe-12"
        {...describedBy(id, error, hint)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
        className="ma-btn ma-btn--bare ma-btn--icon absolute end-1 top-1/2 size-10 -translate-y-1/2"
      >
        {visible ? <EyeOff aria-hidden="true" className="size-4 fill-none" /> : <Eye aria-hidden="true" className="size-4 fill-none" />}
      </button>
    </div>
  );
}

export function ExpertLoginForm({ next }: { next?: string }) {
  const id = useId();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const expert = await expertSignIn(email.trim(), password);
      queryClient.setQueryData(expertSessionKey, { expert });
      router.replace(expert.must_change_password ? routes.expertChangePassword : expertNext(next));
    } catch (failure) {
      setError(authErrorMessage(failure));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormError message={error} />
      <Field id={`${id}-email`} label="البريد الإلكتروني" required>
        <input
          id={`${id}-email`} type="email" dir="ltr" required autoComplete="username" value={email}
          onChange={(event) => setEmail(event.target.value)} className="ma-input w-full"
        />
      </Field>
      <Field id={`${id}-password`} label="كلمة المرور" required>
        <PasswordInput id={`${id}-password`} value={password} onChange={setPassword} autoComplete="current-password" />
      </Field>
      <Button type="submit" variant="primary" block disabled={pending || !email || !password}>
        {pending ? "جارٍ الدخول…" : "دخول"}
      </Button>
      <AppLink href={routes.expertForgotPassword} className="ma-link self-center text-sm">نسيت كلمة المرور؟</AppLink>
    </form>
  );
}

export function ExpertForgotPasswordForm() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (sent) {
    return (
      <div className="ma-alert ma-alert--success" role="status">
        <p className="ma-alert__text">إذا كان البريد مسجّلًا لدينا كخبير، فستصلك رسالة فيها رابط لتعيين كلمة مرور جديدة خلال دقائق.</p>
      </div>
    );
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await requestExpertPasswordReset(email.trim());
      setSent(true);
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setPending(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormError message={error} />
      <Field id={`${id}-email`} label="البريد الإلكتروني" required>
        <input id={`${id}-email`} type="email" dir="ltr" required autoComplete="username" value={email}
          onChange={(event) => setEmail(event.target.value)} className="ma-input w-full" />
      </Field>
      <Button type="submit" variant="primary" block disabled={pending || !email}>
        {pending ? "جارٍ الإرسال…" : "أرسل رابط التعيين"}
      </Button>
    </form>
  );
}

function useNewPassword() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const mismatch = confirm.length > 0 && password !== confirm ? "كلمتا المرور غير متطابقتين." : undefined;
  return { password, setPassword, confirm, setConfirm, mismatch, ready: password.length >= 10 && password === confirm };
}

export function ExpertResetPasswordForm({ token }: { token: string | undefined }) {
  const id = useId();
  const router = useRouter();
  const fields = useNewPassword();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token) {
    return (
      <div className="ma-alert ma-alert--warning" role="alert">
        <p className="ma-alert__text">الرابط ناقص. افتح الرابط من الرسالة كما هو، أو اطلب رابطًا جديدًا.</p>
      </div>
    );
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await resetExpertPassword(token, fields.password);
      router.replace(`${routes.expertLogin}?reset=1`);
    } catch (failure) {
      setError(authErrorMessage(failure));
      setPending(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormError message={error} />
      <Field id={`${id}-new`} label="كلمة المرور الجديدة" hint={PASSWORD_RULES} required>
        <PasswordInput id={`${id}-new`} value={fields.password} onChange={fields.setPassword} autoComplete="new-password" hint={PASSWORD_RULES} />
      </Field>
      <Field id={`${id}-confirm`} label="أعد كتابتها" error={fields.mismatch} required>
        <PasswordInput id={`${id}-confirm`} value={fields.confirm} onChange={fields.setConfirm} autoComplete="new-password" error={fields.mismatch} />
      </Field>
      <Button type="submit" variant="primary" block disabled={pending || !fields.ready}>
        {pending ? "جارٍ الحفظ…" : "حفظ كلمة المرور"}
      </Button>
    </form>
  );
}

export function ExpertChangePasswordForm({ forced }: { forced: boolean }) {
  const id = useId();
  const router = useRouter();
  const queryClient = useQueryClient();
  const fields = useNewPassword();
  const [current, setCurrent] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await changeExpertPassword(current, fields.password);
      await queryClient.invalidateQueries({ queryKey: expertSessionKey });
      if (forced) router.replace(routes.expertDashboard);
      else {
        setDone(true);
        setCurrent("");
        fields.setPassword("");
        fields.setConfirm("");
      }
    } catch (failure) {
      setError(authErrorMessage(failure));
    } finally {
      setPending(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormError message={error} />
      {done ? (
        <div className="ma-alert ma-alert--success" role="status">
          <p className="ma-alert__text">تم تغيير كلمة المرور، وخرجنا من جلساتك الأخرى.</p>
        </div>
      ) : null}
      <Field id={`${id}-current`} label={forced ? "كلمة المرور المؤقتة (من البريد)" : "كلمة المرور الحالية"} required>
        <PasswordInput id={`${id}-current`} value={current} onChange={setCurrent} autoComplete="current-password" />
      </Field>
      <Field id={`${id}-new`} label="كلمة المرور الجديدة" hint={PASSWORD_RULES} required>
        <PasswordInput id={`${id}-new`} value={fields.password} onChange={fields.setPassword} autoComplete="new-password" hint={PASSWORD_RULES} />
      </Field>
      <Field id={`${id}-confirm`} label="أعد كتابتها" error={fields.mismatch} required>
        <PasswordInput id={`${id}-confirm`} value={fields.confirm} onChange={fields.setConfirm} autoComplete="new-password" error={fields.mismatch} />
      </Field>
      <Button type="submit" variant="primary" block disabled={pending || !current || !fields.ready}>
        {pending ? "جارٍ الحفظ…" : "حفظ كلمة المرور"}
      </Button>
    </form>
  );
}
