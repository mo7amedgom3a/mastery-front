"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";

import { useExpertSession } from "../model/session";

/**
 * Shows the dashboard to a signed-in expert: their own expert sign-in, or a customer account linked
 * to a consultant. A guest goes to the expert sign-in page; an expert still on the emailed password
 * changes it first. The backend checks every call anyway.
 */
export function ExpertGate({ children }: { children: ReactNode }) {
  const session = useExpertSession();
  const router = useRouter();
  const pathname = usePathname();
  const data = session.data;
  const signedOut = data && !data.expert && !data.notExpert && !data.disabled;
  const mustChange = data?.expert?.must_change_password === true;

  useEffect(() => {
    if (signedOut) router.replace(`${routes.expertLogin}?next=${encodeURIComponent(pathname)}`);
    else if (mustChange) router.replace(routes.expertChangePassword);
  }, [signedOut, mustChange, pathname, router]);

  if (session.isPending || signedOut || mustChange) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">جارٍ التحميل…</span>
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (session.isError) {
    return (
      <div className="ma-alert ma-alert--warning" role="alert">
        <div>
          <p className="ma-alert__title">تعذّر التحميل</p>
          <p className="ma-alert__text">تحقّق من اتصالك ثم حدّث الصفحة.</p>
        </div>
      </div>
    );
  }
  if (!data?.expert) {
    return (
      <div className="ma-alert ma-alert--warning flex-col items-start gap-3" role="alert">
        <div>
          <p className="ma-alert__title">{data?.disabled ? "لوحة الخبراء غير متاحة حاليًا" : "هذا الحساب غير مرتبط بخبير"}</p>
          <p className="ma-alert__text">
            {data?.disabled
              ? "حاول لاحقًا أو تواصل مع فريق ماستري."
              : "إذا وصلتك بيانات دخول الخبراء بالبريد، فادخل بها من صفحة دخول الخبراء."}
          </p>
        </div>
        {data?.disabled ? null : <ButtonLink href={routes.expertLogin} variant="soft" size="sm">دخول الخبراء</ButtonLink>}
      </div>
    );
  }
  return <>{children}</>;
}
