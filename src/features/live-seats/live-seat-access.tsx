"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { liveSeatQueries } from "@/lib/api/live-seats";

/** What a live diploma's access card offers while its course is not in the LMS: its dates, on the dashboard. */
export function LiveSeatAccess({ entitlementId, children }: { entitlementId: string; children: ReactNode }) {
  const seats = useQuery(liveSeatQueries.waiting());
  if (!seats.data?.some((seat) => seat.entitlement_id === entitlementId)) return children;
  return (
    <ButtonLink href={routes.studentHome} variant="soft" block className="gap-2">
      <CalendarDays aria-hidden="true" className="size-5 fill-none" />
      مواعيد الدبلوم ورقم واتساب
    </ButtonLink>
  );
}
