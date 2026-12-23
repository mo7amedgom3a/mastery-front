import { hostedVideoUrl } from "@/lib/hosted-video";

/**
 * The player behind a "play" click, filling its box: our own uploaded file in the browser's player, or the
 * Bunny / YouTube page in an iframe. It starts on its own, since the click already asked for playback.
 */
export function VideoPlayer({ url, title, onError }: { url: string; title: string; onError?: () => void }) {
  const file = hostedVideoUrl(url);
  if (file) {
    return (
      <video
        src={file}
        title={title}
        aria-label={title}
        controls
        autoPlay
        playsInline
        preload="auto"
        onError={onError}
        className="absolute inset-0 block size-full bg-ink object-contain"
      />
    );
  }
  return (
    <iframe
      src={url}
      title={title}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      // YouTube refuses to play without a referrer.
      referrerPolicy="strict-origin-when-cross-origin"
      onError={onError}
      className="absolute inset-0 block size-full border-0"
    />
  );
}
