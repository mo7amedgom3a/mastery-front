const VIDEO_ID = /^[\w-]{11}$/;
const HOSTS = new Set(["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"]);
const PATHS = new Set(["embed", "shorts", "live", "v"]);

/** The video id of a YouTube link (watch, youtu.be, embed, shorts, live), else null. */
export function youtubeId(value: string | null | undefined): string | null {
  let url: URL;
  try {
    url = new URL((value ?? "").trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^www\./, "");
  const segments = url.pathname.split("/").filter(Boolean);
  let id: string | null | undefined = null;
  if (host === "youtu.be") id = segments[0];
  else if (HOSTS.has(host)) id = segments.length > 1 && PATHS.has(segments[0]) ? segments[1] : url.searchParams.get("v");
  return id && VIDEO_ID.test(id) ? id : null;
}

/** The player for a video started by a click, so it autoplays. No cookies until then. */
export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
}

/** A thumbnail that exists for every video. */
export function youtubePoster(id: string): string {
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}
