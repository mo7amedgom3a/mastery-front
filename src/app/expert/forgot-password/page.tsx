import type { Metadata } from "next";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { ExpertAuthFrame } from "@/features/expert-dashboard/auth/expert-auth-frame";
import { ExpertForgotPasswordForm } from "@/features/expert-dashboard/auth/expert-auth-forms";

export const metadata: Metadata = { title: "نسيت كلمة المرور" };

export default function Page() {
  return (
    <ExpertAuthFrame
      id="expert-forgot-title"
      title="نسيت كلمة المرور"
      lead="اكتب بريدك وسنرسل لك رابطًا لتعيين كلمة مرور جديدة."
      footer={<AppLink href={routes.expertLogin} className="ma-link">العودة إلى الدخول</AppLink>}
    >
      <ExpertForgotPasswordForm />
    </ExpertAuthFrame>
  );
}
