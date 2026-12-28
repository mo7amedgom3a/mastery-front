import type { ReactNode } from "react";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { QueryProvider } from "@/components/providers/query-provider";

/**
 * Practice labs (demo): scripted simulations that run entirely in the browser, progress kept in
 * localStorage (only the course/diploma recommendations call the API). Public without an account.
 * The hub is indexed; a lab's own page (rendered in the browser) sets noindex itself.
 */
export default function LabsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        {/* React Query: each lab recommends catalog courses and diplomas. */}
        <QueryProvider>{children}</QueryProvider>
      </main>
      <SiteFooter />
    </>
  );
}
