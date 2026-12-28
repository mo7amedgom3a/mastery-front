"use client";

import { Hourglass, LifeBuoy, LoaderCircle, PlayCircle } from "lucide-react";
import type { Route } from "next";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { AppLink } from "@/components/ui/app-link";
import { buttonClass, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import { commerceKeys } from "@/lib/api/commerce";
import { launchLms, lmsKeys } from "@/lib/api/lms";
import { cn } from "@/lib/cn";
import { usePageRestored } from "@/lib/use-page-restored";

type ContinueLearningButtonProps = {
  /** The B2C purchase to open. Without one, `lmsCourseId`: a course the LMS itself enrolled them in. */
  entitlementId?: string | null;
  lmsCourseId?: number | null;
  /** `fulfilled`, `in_progress`, `attention_required`, or null when nothing is delivered by the LMS. */
  fulfillmentStatus?: string | null;
  /** Read by screen readers after the visible label (the program's name). */
  title?: string;
  /** Button styling; the coral resume hero uses `on-color` and the compact list uses `soft`. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Full-width by default, as on cards; the list action and hero opt out. */
  block?: boolean;
  /** Visible label; defaults to «كمّل التعلّم». */
  label?: string;
};

/**
 * Opens the LMS (lms.emasteryacademy.com) already signed in: `/api/lms/launch` sets the LMS
 * session cookie, then the browser goes there. Until the LMS enrollment is delivered the button
 * says so instead.
 */
export function ContinueLearningButton({
  entitlementId,
  lmsCourseId,
  fulfillmentStatus,
  title,
  variant = "primary",
  size = "md",
  block = true,
  label = "كمّل التعلّم",
}: ContinueLearningButtonProps) {
  const queryClient = useQueryClient();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Back from the LMS with the browser's back button: the button is still as it was left, spinning.
  usePageRestored(() => setOpening(false));
  const className = cn(buttonClass({ variant, size, block }), "gap-2");
  const wrapperClassName = cn("grid gap-2", !block && "w-fit");

  if (fulfillmentStatus === "in_progress") {
    return (
      <button type="button" disabled className={cn(buttonClass({ variant: "soft", size, block }), "gap-2")}>
        <Hourglass aria-hidden="true" className="size-5 fill-none" />
        جاري تجهيز وصولك
      </button>
    );
  }
  if (fulfillmentStatus === "attention_required") {
    return (
      <AppLink
        href={"/students/support" as Route}
        className={cn(buttonClass({ variant: "soft", size, block }), "gap-2")}
      >
        <LifeBuoy aria-hidden="true" className="size-5 fill-none" />
        تواصل مع الدعم لتفعيل الوصول
      </AppLink>
    );
  }

  async function open() {
    setOpening(true);
    setError(null);
    try {
      const target = entitlementId ? { entitlementId } : lmsCourseId ? { lmsCourseId } : null;
      if (!target) throw new ApiError(404, "لا يوجد برنامج لفتحه.", {});
      const { redirectUrl } = await launchLms(target);
      window.location.assign(redirectUrl);
    } catch (caught) {
      setOpening(false);
      setError(caught instanceof ApiError ? caught.message : "تعذّر فتح منصة التعلّم حالياً.");
      // The access changed since the list loaded (suspended, revoked or expired): show its real state.
      if (caught instanceof ApiError && (caught.status === 403 || caught.status === 404)) {
        void queryClient.invalidateQueries({ queryKey: commerceKeys.all });
        void queryClient.invalidateQueries({ queryKey: lmsKeys.all });
      }
    }
  }

  return (
    <div className={wrapperClassName}>
      <button
        type="button"
        onClick={open}
        disabled={opening}
        aria-label={title ? `${label}: ${title}` : undefined}
        className={className}
      >
        {opening ? (
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin fill-none" />
        ) : (
          <PlayCircle aria-hidden="true" className="size-5 fill-none" />
        )}
        {label}
      </button>
      {error ? (
        <p role="alert" className="m-0 text-center text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
