import type { Metadata } from "next";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { ExpertAuthFrame } from "@/features/expert-dashboard/auth/expert-auth-frame";
import { ExpertResetPasswordForm } from "@/features/expert-dashboard/auth/expert-auth-forms";

export const metadata: Metadata = { title: "تعيين كلمة مرور جديدة", referrer: "no-referrer" };

export default async function Page({ searchParams }: PageProps<"/expert/reset-password">) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : undefined;
  return (
    <ExpertAuthFrame
      id="expert-reset-title"
      title="تعيين كلمة مرور جديدة"
      lead="الرابط صالح لمرة واحدة. بعد الحفظ نُخرجك من كل الأجهزة."
      footer={<AppLink href={routes.expertForgotPassword} className="ma-link">اطلب رابطًا جديدًا</AppLink>}
    >
      <ExpertResetPasswordForm token={token} />
    </ExpertAuthFrame>
  );
}
