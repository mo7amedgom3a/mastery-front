import type { Metadata } from "next";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { ExpertAuthFrame } from "@/features/expert-dashboard/auth/expert-auth-frame";
import { ExpertLoginForm } from "@/features/expert-dashboard/auth/expert-auth-forms";

export const metadata: Metadata = { title: "دخول الخبراء" };

export default async function Page({ searchParams }: PageProps<"/expert/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const reset = params.reset === "1";
  return (
    <ExpertAuthFrame
      id="expert-login-title"
      title="دخول الخبراء"
      lead="ادخل بالبريد وكلمة المرور اللذين وصلاك من فريق ماستري."
      footer={<>لست خبيرًا؟ <AppLink href={routes.login} className="ma-link">دخول الطلاب</AppLink></>}
    >
      {reset ? (
        <div className="ma-alert ma-alert--success mb-5" role="status">
          <p className="ma-alert__text">حفظنا كلمة المرور الجديدة. ادخل بها الآن.</p>
        </div>
      ) : null}
      <ExpertLoginForm next={next} />
    </ExpertAuthFrame>
  );
}
