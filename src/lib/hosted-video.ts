import { DEFAULT_MEDIA_BASE_URL } from "@/lib/images/variants";

const VIDEO_PATH = /^\/catalog\/assets\/[\w./-]+\.(?:mp4|webm)$/i;

/**
 * The URL of a video staff uploaded to our public media bucket (R2, static.emasteryacademy.com), else null.
 * Any other host is refused: the value comes from page documents, and only our own files play in our player.
 */
export function hostedVideoUrl(value: string | null | undefined): string | null {
  const media = process.env.NEXT_PUBLIC_MEDIA_BASE_URL?.trim() || DEFAULT_MEDIA_BASE_URL;
  try {
    const url = new URL((value ?? "").trim());
    return url.origin === new URL(media).origin && VIDEO_PATH.test(url.pathname) ? `${url.origin}${url.pathname}` : null;
  } catch {
    return null;
  }
}
