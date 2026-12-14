import type { Metadata } from "next";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { ExpertAuthFrame } from "@/features/expert-dashboard/auth/expert-auth-frame";
import { ExpertLoginForm } from "@/features/expert-dashboard/auth/expert-auth-forms";

export const metadata: Metadata = { title: "دخول الخبراء" };

export default async function Page({ searchParams }: PageProps<"/expert/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  return (
    <ExpertAuthFrame
      id="expert-login-title"
      title="دخول الخبراء"
      lead="ادخل ببريدك الإلكتروني، وسنرسل لك رمز دخول. لا تحتاج كلمة مرور."
      footer={<>لست خبيرًا؟ <AppLink href={routes.login} className="ma-link">دخول الطلاب</AppLink></>}
    >
      <ExpertLoginForm next={next} />
    </ExpertAuthFrame>
  );
}
