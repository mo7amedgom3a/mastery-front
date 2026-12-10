"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { AppLink } from "@/components/ui/app-link";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";

import { useExpertSession } from "../model/session";
import { ExpertAuthFrame } from "./expert-auth-frame";
import { ExpertChangePasswordForm } from "./expert-auth-forms";

/** Forced after the first sign-in with the emailed password; also reachable from the nav. */
export function ChangePasswordView() {
  const session = useExpertSession();
  const router = useRouter();
  const expert = session.data?.expert ?? null;
  const viaExpertAccount = expert?.via === "expert";

  useEffect(() => {
    if (session.data && !viaExpertAccount) router.replace(expert ? routes.expertDashboard : routes.expertLogin);
  }, [session.data, viaExpertAccount, expert, router]);

  if (!viaExpertAccount) {
    return <div className="p-8"><Skeleton className="mx-auto h-64 max-w-md" /></div>;
  }
  const forced = expert.must_change_password;
  return (
    <ExpertAuthFrame
      id="expert-change-title"
      title={forced ? "اختر كلمة مرور خاصة بك" : "تغيير كلمة المرور"}
      lead={forced
        ? "هذه أول مرة تدخل فيها. استبدل كلمة المرور المؤقتة التي وصلتك بالبريد بكلمة مرور تختارها."
        : "بعد التغيير نُخرجك من جلساتك على الأجهزة الأخرى."}
      footer={forced ? null : <AppLink href={routes.expertDashboard} className="ma-link">العودة إلى لوحة الخبير</AppLink>}
    >
      <ExpertChangePasswordForm forced={forced} />
    </ExpertAuthFrame>
  );
}
