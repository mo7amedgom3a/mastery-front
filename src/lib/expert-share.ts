import { getClientFingerprint } from "@/lib/customer-tracking";

/**
 * Expert share links: any storefront page with `?expert=<expert key>&utm_source=<platform>&utm_medium=expert_share`
 * (and optionally `utm_campaign`, `coupon`). The landing is reported once to the backend, which counts it for the
 * expert's dashboard; the visit ids are kept here (30 days) so they can be linked to the visitor once they sign in.
 */
export const SHARE_MEDIUM = "expert_share";
export const SHARE_PARAM = "expert";

export type SharePlatform = {
  id: string;
  label: string;
  /** Opens the platform's own share screen with the link; null = copy only (Instagram, TikTok, …). */
  intent: ((url: string, text: string) => string) | null;
};

export const SHARE_PLATFORMS: SharePlatform[] = [
  { id: "whatsapp", label: "واتساب", intent: (url, text) => `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}` },
  { id: "linkedin", label: "لينكدإن", intent: (url) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}` },
  { id: "facebook", label: "فيسبوك", intent: (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
  { id: "x", label: "إكس", intent: (url, text) => `https://x.com/intent/post?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}` },
  { id: "telegram", label: "تيليجرام", intent: (url, text) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}` },
  { id: "instagram", label: "إنستجرام", intent: null },
  { id: "tiktok", label: "تيك توك", intent: null },
  { id: "snapchat", label: "سناب شات", intent: null },
  { id: "youtube", label: "يوتيوب", intent: null },
  { id: "email", label: "البريد", intent: (url, text) => `mailto:?subject=${encodeURIComponent(text)}&body=${encodeURIComponent(url)}` },
];

export const SOURCE_LABELS: Record<string, string> = {
  ...Object.fromEntries(SHARE_PLATFORMS.map((platform) => [platform.id, platform.label])),
  sms: "رسائل SMS",
  qr: "رمز QR",
  copy: "رابط منسوخ",
  other: "أخرى",
};

/** A page's tracked link for one platform. `path` is a storefront path such as `/courses/12-…`. */
export function trackedLink(
  origin: string,
  path: string,
  options: { expertKey: string; source: string; campaign?: string; coupon?: string | null },
): string {
  const url = new URL(path, origin);
  url.searchParams.set(SHARE_PARAM, options.expertKey);
  url.searchParams.set("utm_source", options.source);
  url.searchParams.set("utm_medium", SHARE_MEDIUM);
  const campaign = options.campaign?.trim();
  if (campaign) url.searchParams.set("utm_campaign", campaign);
  if (options.coupon) url.searchParams.set("coupon", options.coupon);
  return url.toString();
}

// ---- landing capture (storefront) ----------------------------------------------------------

const STORE_KEY = "ma_expert_share_visits";
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const KEY_RE = /^([1-9]\d{0,9}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

type StoredVisit = { id: string; at: number };

function readVisits(): StoredVisit[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    const now = Date.now();
    return raw
      .filter((item): item is StoredVisit => typeof item?.id === "string" && typeof item?.at === "number")
      .filter((item) => now - item.at < KEEP_MS)
      .slice(-20);
  } catch {
    return [];
  }
}

function writeVisits(visits: StoredVisit[]) {
  try {
    if (visits.length) window.localStorage.setItem(STORE_KEY, JSON.stringify(visits.slice(-20)));
    else window.localStorage.removeItem(STORE_KEY);
  } catch {
    // Storage full or blocked: tracking is best effort.
  }
}

function post(path: string, body: unknown): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const fingerprint = getClientFingerprint();
  if (fingerprint) headers["X-Client-Fingerprint"] = fingerprint;
  return fetch(`/api/b2c/${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    credentials: "same-origin",
    keepalive: true,
  });
}

/** Reports a landing through an expert's share link, if this page view is one. Browser only; never throws. */
export async function captureExpertShare(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const expert = params.get(SHARE_PARAM)?.trim() ?? "";
  if (!KEY_RE.test(expert) || params.get("utm_medium") !== SHARE_MEDIUM) return;
  try {
    const response = await post("share/visits", {
      ref: expert,
      path: window.location.pathname,
      utm_source: params.get("utm_source")?.slice(0, 60) ?? null,
      utm_medium: SHARE_MEDIUM,
      utm_campaign: params.get("utm_campaign")?.slice(0, 120) ?? null,
    });
    if (!response.ok) return;
    const body = (await response.json().catch(() => null)) as { visit_id?: string | null } | null;
    if (body?.visit_id) {
      const visits = readVisits().filter((visit) => visit.id !== body.visit_id);
      writeVisits([...visits, { id: body.visit_id, at: Date.now() }]);
    }
  } catch {
    // Offline or blocked: nothing to count.
  }
}

/** Once signed in, gives the visits this browser kept to the customer (so their orders can be counted). */
export async function linkExpertShareVisits(): Promise<void> {
  const visits = readVisits();
  if (!visits.length) return;
  try {
    const response = await post("share/visits/link", { visit_ids: visits.map((visit) => visit.id) });
    if (response.ok) writeVisits([]);
  } catch {
    // Try again on a later page view.
  }
}
