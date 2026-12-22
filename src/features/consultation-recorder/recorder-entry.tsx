"use client";

import dynamic from "next/dynamic";

// The page only makes sense in a browser (it reads the egress query string and joins the room).
const RecorderRoot = dynamic(() => import("./recorder-root"), { ssr: false });

/** `serverUrl` is the egress's `?url=` after the server checked it against the allow-list. */
export function RecorderEntry({ serverUrl }: { serverUrl: string | null }) {
  return <RecorderRoot serverUrl={serverUrl} />;
}
