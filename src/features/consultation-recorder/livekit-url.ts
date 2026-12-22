/**
 * The LiveKit server the egress recorder may join (SEC-51). The egress passes `?url=`, but the page is
 * public, so the URL is only used when it is on the allow-list: `LIVEKIT_URL` (comma-separated, the
 * same value the backend uses, e.g. `wss://project.livekit.cloud`), or any LiveKit Cloud project when
 * that is unset.
 */
const LIVEKIT_CLOUD = /^wss:\/\/[a-z0-9-]+\.livekit\.cloud$/;

function normalise(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "wss:" && url.protocol !== "ws:") return null;
    if (url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function allowedLiveKitUrl(value: string | null | undefined, configured = process.env.LIVEKIT_URL): string | null {
  if (!value) return null;
  const origin = normalise(value);
  if (!origin) return null;
  const allowList = (configured ?? "")
    .split(",")
    .map(normalise)
    .filter((entry): entry is string => Boolean(entry));
  if (allowList.length > 0) return allowList.includes(origin) ? origin : null;
  return LIVEKIT_CLOUD.test(origin) ? origin : null;
}
