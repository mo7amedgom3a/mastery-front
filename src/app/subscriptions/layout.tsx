import type { ReactNode } from "react";

import { QueryProvider } from "@/components/providers/query-provider";

/**
 * Plan pages use React Query on the client (coupon quote on the subscribe panel, the lab picker), so the
 * whole /subscriptions tree sits under one QueryClient. Without it an individual plan page fails to render.
 */
export default function SubscriptionsLayout({ children }: { children: ReactNode }) {
  return <QueryProvider>{children}</QueryProvider>;
}
