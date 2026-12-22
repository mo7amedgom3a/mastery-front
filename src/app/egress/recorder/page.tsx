import type { Metadata } from "next";

import { allowedLiveKitUrl } from "@/features/consultation-recorder/livekit-url";
import { RecorderEntry } from "@/features/consultation-recorder/recorder-entry";

// Reads the allow-list at request time (LIVEKIT_URL is a runtime variable).
export const dynamic = "force-dynamic";

// Not for people: LiveKit egress opens it (with a recorder token) to record a consultation.
export const metadata: Metadata = {
  title: "Session recorder",
  robots: { index: false, follow: false },
  // Stops Chrome offering to translate the page into the recording.
  other: { google: "notranslate" },
};

export default async function Page({ searchParams }: PageProps<"/egress/recorder">) {
  const { url } = await searchParams;
  // Only a LiveKit server on the allow-list, never whatever the query names (SEC-51).
  const serverUrl = allowedLiveKitUrl(typeof url === "string" ? url : null);
  return <RecorderEntry serverUrl={serverUrl} />;
}
