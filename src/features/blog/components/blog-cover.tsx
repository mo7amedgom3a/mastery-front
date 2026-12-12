"use client";

import { Newspaper } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type BlogCoverProps = {
  src: string | null;
  alt: string;
  /** `card`: the 2:1 cover of a card; `thumb`: the square thumbnail of an index row. */
  variant?: "card" | "thumb";
  loading?: "eager" | "lazy";
  /** Only for the page's first, largest image. */
  priority?: boolean;
  /** The post's title, written on a card's placeholder when there is no image. */
  title?: string;
};

/**
 * A post's cover, or a placeholder in the blog's colours when the post has none or its image does
 * not load (BUG-005: prod covers pointed at missing files). The placeholder fills the same box, so
 * a card keeps its shape either way.
 */
export function BlogCover({ src, alt, variant = "card", loading = "lazy", priority = false, title }: BlogCoverProps) {
  const [failed, setFailed] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  const thumb = variant === "thumb";

  // An image that failed before hydration fired its error event before React listened for it.
  useEffect(() => {
    const element = image.current;
    if (element?.complete && element.naturalWidth === 0) setFailed(true);
  }, [src]);

  if (!src || failed) {
    if (!thumb && title) {
      return (
        <span className="cover-placeholder cover-placeholder--title" aria-hidden="true">
          <span className="cover-placeholder__title">{title}</span>
        </span>
      );
    }
    return (
      <span className={thumb ? "index-thumb cover-placeholder" : "cover-placeholder"} aria-hidden="true">
        <Newspaper className={thumb ? "size-6" : "size-10"} strokeWidth={1.5} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- blog asset URLs are presigned redirects
    <img
      ref={image}
      src={src}
      alt={thumb ? "" : alt}
      aria-hidden={thumb || undefined}
      width={thumb ? 72 : undefined}
      height={thumb ? 72 : undefined}
      className={thumb ? "index-thumb" : undefined}
      loading={loading}
      decoding="async"
      onError={() => setFailed(true)}
      {...(priority ? { fetchpriority: "high" } : {})}
    />
  );
}
