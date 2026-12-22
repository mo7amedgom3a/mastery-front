import type { Metadata } from "next";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { EmailSettingsCard } from "@/features/email-settings/email-settings-card";

export const metadata: Metadata = {
  title: "إعدادات الرسائل",
  robots: { index: false, follow: false },
};

function tokenOf(value: string | string[] | undefined): string | null {
  const token = Array.isArray(value) ? value[0] : value;
  return token?.trim() || null;
}

/** The link at the bottom of learning / marketing e-mails: turn them off (or back on) without signing in. */
export default async function EmailUnsubscribeRoute({ searchParams }: PageProps<"/emails/unsubscribe">) {
  const params = await searchParams;
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="ma-container py-16 outline-none md:py-24">
        <EmailSettingsCard token={tokenOf(params.token)} />
      </main>
      <SiteFooter />
    </>
  );
}
