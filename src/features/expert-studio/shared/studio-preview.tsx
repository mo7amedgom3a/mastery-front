"use client";

import { StorefrontViewport } from "../preview/storefront-frame";
import { usePreviewChannel, type PreviewDevice } from "../preview/use-preview-channel";

/**
 * The storefront's real page (`/preview/blog`, `/preview/expert/{key}`, `/preview/product`) framed from this
 * same site and driven by the admin studio protocol: `message` (memoize it) is posted on every change.
 */
export function StudioPreview({
  path,
  message,
  device,
  title,
}: {
  path: string;
  message: Record<string, unknown> | null;
  device: PreviewDevice;
  title: string;
}) {
  const { frameRef, url, ready, blocked, reload, notifyLoaded } = usePreviewChannel(path, message);
  return (
    <StorefrontViewport
      frameRef={frameRef}
      url={url}
      ready={ready}
      blocked={blocked}
      device={device}
      title={title}
      onLoad={notifyLoaded}
      onRetry={reload}
    />
  );
}
