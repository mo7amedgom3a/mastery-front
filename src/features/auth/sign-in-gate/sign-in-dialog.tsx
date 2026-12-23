"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { LoginForm } from "../components/login-form";
import { RegisterForm } from "../components/register-form";
import { useSignInGate } from "./store";

type Tab = "login" | "register";

const DEFAULT_LEAD = "سجّل الدخول أو أنشئ حساباً، وستكمل من حيث توقفت في هذه الصفحة.";

/**
 * Sign in or create an account over the page that asked for it (see `requestSignIn`). A native modal
 * dialog: opened over another one (the pay dialog) it goes on top, and closing it returns there.
 */
export default function SignInDialog() {
  const request = useSignInGate((state) => state.request);
  const close = useSignInGate((state) => state.close);
  const done = useSignInGate((state) => state.done);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>("login");
  const open = request !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setTab(useSignInGate.getState().request?.tab ?? "login");
      dialog.showModal();
    } else if (!open && dialog.open) dialog.close();
  }, [open]);

  // Only used if a form can't finish in place (an account made but its first code not sent): back to this page.
  const here = typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.search}`;

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      aria-labelledby="ma-sign-in-gate-title"
      className="m-auto max-h-[calc(100svh-1rem)] w-[min(30rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-panel border border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/70"
    >
      {request ? (
        <div className="flex flex-col gap-5 p-5 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <h2 id="ma-sign-in-gate-title" className="m-0 text-2xl leading-9 font-bold">
              {request.title ?? "سجّل الدخول للمتابعة"}
            </h2>
            <button type="button" onClick={close} aria-label="إغلاق" className="ma-btn ma-btn--bare ma-btn--icon size-11 shrink-0">
              <X aria-hidden="true" className="size-5 fill-none" />
            </button>
          </div>
          <p className="m-0 leading-7 text-fg-muted">{request.lead ?? DEFAULT_LEAD}</p>
          <div role="tablist" aria-label="طريقة الدخول" className="grid grid-cols-2 gap-1 rounded-control bg-(--fill-soft) p-1">
            {(
              [
                ["login", "تسجيل الدخول"],
                ["register", "إنشاء حساب"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={cn(
                  "min-h-11 rounded-control text-sm font-semibold transition-colors",
                  tab === value ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "login" ? <LoginForm next={here} onSignedIn={done} /> : <RegisterForm next={here} onSignedIn={done} />}
        </div>
      ) : null}
    </dialog>
  );
}
