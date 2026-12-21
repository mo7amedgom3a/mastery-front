"use client";

import { useEffect, useState } from "react";

import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { getExpertSession, hasExpertHint, refreshExpertOnce, setExpertHint } from "@/lib/auth/expert-client";

/** One check per page load, shared by the bar and the drawer. */
let checking: Promise<boolean> | null = null;

async function expertSignedIn(): Promise<boolean> {
  const session = await getExpertSession();
  if (session.expert) return true;
  return session.refreshable ? refreshExpertOnce() : false;
}

/**
 * The way back to the expert dashboard from the public site. Experts sign in to the home page, and
 * an expert session is separate from a customer one, so the account menu doesn't know about it.
 * Plain state rather than React Query: the header renders on pages without a QueryClient.
 */
export function ExpertDashboardLink({ block = false, className }: { block?: boolean; className?: string }) {
  const [expert, setExpert] = useState(false);

  useEffect(() => {
    // Only browsers an expert signed in on ask; guests make no extra request.
    if (!hasExpertHint()) return;
    let live = true;
    checking ??= expertSignedIn().catch(() => false);
    void checking.then((signedIn) => {
      // The session ended (expired, signed out elsewhere): stop asking on every page.
      if (!signedIn) setExpertHint(false);
      if (live) setExpert(signedIn);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!expert) return null;
  return (
    <ButtonLink href={routes.expertDashboard} variant="primary" size="sm" block={block} className={className}>
      لوحة الخبير
    </ButtonLink>
  );
}
