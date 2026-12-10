"use client";

import { queryOptions, useQuery } from "@tanstack/react-query";

import { getExpertSession, refreshExpertOnce, type ExpertSession } from "@/lib/auth/expert-client";

export const expertSessionKey = ["expert-portal", "session"] as const;

/** The signed-in expert; renews an expired expert session once before answering "signed out". */
export const expertSessionQuery = queryOptions({
  queryKey: expertSessionKey,
  queryFn: async (): Promise<ExpertSession> => {
    const session = await getExpertSession();
    if (session.expert || !session.refreshable) return session;
    return (await refreshExpertOnce()) ? getExpertSession() : session;
  },
  staleTime: 60_000,
  retry: false,
});

export function useExpertSession() {
  return useQuery(expertSessionQuery);
}

/** The expert, once the session is known to be signed in. */
export function useExpert() {
  const session = useExpertSession();
  return session.data?.expert ?? null;
}
