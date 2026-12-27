import { queryOptions } from "@tanstack/react-query";

import { customerRequest, withAuthCookies, type AuthenticatedRequestOptions } from "@/lib/api/customers";
import type { SuccessResponse } from "@/lib/api/operation-types";

type ListWaitingSeatsOperation = "list_waiting_seats_api_v1_me_live_seats_get";

/** A paid live-diploma seat whose course is not in the LMS yet: its details, and where the sales team writes. */
export type LiveSeat = SuccessResponse<ListWaitingSeatsOperation>[number];

const liveSeatPaths = {
  list: "/api/v1/me/live-seats",
  whatsapp: "/api/v1/me/live-seats/{cohort_id}/whatsapp",
} as const;

export const liveSeatKeys = {
  waiting: () => ["live-seats", "waiting"] as const,
};

export function saveSeatWhatsapp(cohortId: string, whatsapp: string): Promise<LiveSeat> {
  return customerRequest<LiveSeat>("PUT", liveSeatPaths.whatsapp, {
    ...withAuthCookies(),
    path: { cohort_id: cohortId },
    body: { whatsapp },
  });
}

export const liveSeatQueries = {
  waiting: () =>
    queryOptions({
      queryKey: liveSeatKeys.waiting(),
      queryFn: ({ signal }) =>
        customerRequest<LiveSeat[]>("GET", liveSeatPaths.list, withAuthCookies({ signal } satisfies AuthenticatedRequestOptions)),
      staleTime: 60_000,
    }),
};
