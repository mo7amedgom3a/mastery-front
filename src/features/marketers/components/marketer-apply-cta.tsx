"use client";

import type { ComponentProps, ReactNode } from "react";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { useMyMarketerApplication } from "@/features/marketer-application/api/my-application";

/**
 * The landing page's "apply" button. Someone who already applied gets «لوحة المسوّق» (accepted) or «حالة طلبك»
 * (anything else) instead of a fresh form (QA BUG-006); guests keep the normal button.
 */
type Href = ComponentProps<typeof AppLink>["href"];

export function MarketerApplyCta({ href, className, children }: { href: Href; className?: string; children: ReactNode }) {
  const application = useMyMarketerApplication();
  if (application.phase === "found") {
    const accepted = application.partner.status === "active";
    return (
      <AppLink href={accepted ? routes.marketerDashboard : href} className={className}>
        {accepted ? "لوحة المسوّق" : "حالة طلبك"}
      </AppLink>
    );
  }
  return (
    <AppLink href={href} className={className}>
      {children}
    </AppLink>
  );
}
