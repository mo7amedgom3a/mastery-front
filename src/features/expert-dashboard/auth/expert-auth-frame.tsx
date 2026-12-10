import Image from "next/image";
import type { ReactNode } from "react";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";

/** The expert sign-in pages' frame: the brand, a heading and the form in a panel. No site header. */
export function ExpertAuthFrame({ id, title, lead, children, footer }: {
  id: string; title: string; lead: string; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <main id="main" tabIndex={-1} className="grid min-h-dvh place-items-center px-4 py-10 outline-none">
      <section aria-labelledby={id} className="flex w-full max-w-[28rem] flex-col gap-6">
        <AppLink href={routes.home} className="flex items-center gap-2.5 self-start no-underline" aria-label="ماستري أكاديمي">
          <Image src="/brand/ma-mark-coral.svg" alt="" width={53} height={22} unoptimized />
          <span className="flex flex-col leading-tight">
            <span className="text-[17px] font-bold text-fg">ماستري</span>
            <span className="text-[11px] text-fg-muted">لوحة الخبراء</span>
          </span>
        </AppLink>
        <header className="flex flex-col gap-2">
          <h1 id={id} className="t-h3 m-0">{title}</h1>
          <p className="m-0 leading-7 text-fg-muted">{lead}</p>
        </header>
        <div className="rounded-panel border border-line-strong bg-surface p-5 sm:p-7">{children}</div>
        {footer ? <div className="text-sm text-fg-muted">{footer}</div> : null}
      </section>
    </main>
  );
}
