import type { Metadata } from "next";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { QueryProvider } from "@/components/providers/query-provider";
import { GiftPage } from "@/features/gifts/gift-page";

export const metadata: Metadata = {
  title: "هديتك",
  robots: { index: false, follow: false },
  // The address holds the token that opens the gift: links out of this page must not carry it.
  referrer: "no-referrer",
};

/** Where a gift's e-mail leads: who sent it, their message, and the button that opens it. */
export default async function GiftRoute({ searchParams }: PageProps<"/gift">) {
  const { token } = await searchParams;
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="ma-container py-12 outline-none md:py-20">
        <QueryProvider>
          <GiftPage token={(Array.isArray(token) ? token[0] : token)?.trim() || null} />
        </QueryProvider>
      </main>
      <SiteFooter />
    </>
  );
}
