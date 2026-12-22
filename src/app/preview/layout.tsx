import type { Metadata } from "next";
import type { ReactNode } from "react";

/** No preview is ever indexed (the `/preview/*` headers in next.config.ts also send X-Robots-Tag). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function PreviewLayout({ children }: { children: ReactNode }) {
  return children;
}
