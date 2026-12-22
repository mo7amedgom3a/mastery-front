"use client";

import { CheckCircle2, MailX, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { readEmailPreferences, updateEmailPreferences, type EmailPreferences } from "@/lib/api/email-settings";
import { Switch } from "@/features/student-study-agent/components/switch";

type Kind = "learning" | "marketing";

const KINDS: { kind: Kind; label: string; hint: string }[] = [
  {
    kind: "learning",
    label: "رسائل التعلّم",
    hint: "تذكيرات مسارك وخطة التعلّم، والتشجيع عند إنجاز خطوة أو الغياب عن التعلّم.",
  },
  { kind: "marketing", label: "العروض والجديد", hint: "الخصومات والدورات الجديدة والعروض الخاصة." },
];

// StrictMode runs effects twice in dev: one read per token.
const reads = new Map<string, Promise<EmailPreferences>>();

/** Shows the customer's learning / marketing e-mail settings from the link's token and lets them turn each off. */
export function EmailSettingsCard({ token }: { token: string | null }) {
  const [prefs, setPrefs] = useState<EmailPreferences | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "invalid" | "error">(token ? "loading" : "invalid");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let pending = reads.get(token);
    if (!pending) {
      pending = readEmailPreferences(token);
      reads.set(token, pending);
    }
    pending
      .then((value) => {
        setPrefs(value);
        setState("ready");
      })
      .catch((error: unknown) => {
        reads.delete(token);
        const status = (error as { status?: number }).status;
        setState(status === 404 || status === 422 ? "invalid" : "error");
      });
  }, [token]);

  async function change(changes: Partial<Record<Kind, boolean>>, message: string) {
    if (!token) return;
    setSaving(true);
    setSaved(null);
    try {
      setPrefs(await updateEmailPreferences(token, changes));
      setSaved(message);
    } catch {
      setSaved("تعذّر الحفظ. حاول مرة أخرى بعد قليل.");
    } finally {
      setSaving(false);
    }
  }

  if (state !== "ready" || !prefs) {
    const invalid = state === "invalid";
    const Icon = state === "error" ? TriangleAlert : MailX;
    return (
      <Frame>
        <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-surface-alt">
          {state === "loading" ? (
            <span className="size-5 animate-spin rounded-full border-2 border-fg border-t-transparent" />
          ) : (
            <Icon className="size-6 fill-none" />
          )}
        </span>
        <h1 className="m-0 text-2xl font-bold" aria-live="polite">
          {state === "loading" ? "إعدادات الرسائل" : invalid ? "رابط غير صالح" : "تعذّر فتح الإعدادات"}
        </h1>
        <p className="m-0 leading-7 text-fg-muted">
          {state === "loading"
            ? "لحظة واحدة."
            : invalid
              ? "الرابط ناقص. استخدم الرابط الموجود في آخر رسالة وصلتك."
              : "حدث خطأ مؤقت. حاول فتح الرابط مرة أخرى بعد قليل."}
        </p>
      </Frame>
    );
  }

  const allOff = KINDS.every(({ kind }) => !prefs[kind] || prefs[`${kind}_locked`]);
  return (
    <Frame>
      <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-surface-alt">
        {allOff ? <CheckCircle2 className="size-6 fill-none" /> : <MailX className="size-6 fill-none" />}
      </span>
      <h1 className="m-0 text-2xl font-bold">إعدادات الرسائل</h1>
      <p className="m-0 leading-7 text-fg-muted">
        اختر ما يصلك منّا. رسائل الأمان (رموز الدخول) والطلبات والشهادات تصلك دائمًا.
      </p>
      <div className="flex w-full flex-col gap-2 text-start">
        {KINDS.map(({ kind, label, hint }) =>
          prefs[`${kind}_locked`] ? (
            <div key={kind} className="py-1.5">
              <span className="block text-sm leading-6 font-semibold">{label}</span>
              <span className="block text-[13px] leading-5 text-fg-muted">أوقفها فريقنا لحسابك. تواصل مع الدعم لإعادتها.</span>
            </div>
          ) : (
            <Switch
              key={kind}
              label={label}
              hint={hint}
              checked={prefs[kind]}
              onChange={(next) =>
                !saving && void change({ [kind]: next }, next ? `ستصلك ${label} من جديد.` : `أوقفنا ${label}.`)
              }
            />
          ),
        )}
      </div>
      <p className="m-0 min-h-6 text-sm text-fg-muted" aria-live="polite">
        {saved}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        {!allOff ? (
          <Button disabled={saving} onClick={() => void change({ learning: false, marketing: false }, "أوقفنا كل الرسائل الاختيارية.")}>
            أوقف كل هذه الرسائل
          </Button>
        ) : null}
        <ButtonLink href={routes.home} variant="soft">
          ماستري أكاديمي
        </ButtonLink>
      </div>
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-panel border border-line bg-surface p-8 text-center">
      {children}
    </div>
  );
}
