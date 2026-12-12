"use client";

import { useCallback, useState, type ImgHTMLAttributes, type ReactNode } from "react";

type SafeImgProps = ImgHTMLAttributes<HTMLImageElement> & {
  /** Rendered instead of the image when it fails to load. Nothing by default. */
  fallback?: ReactNode;
  /** Called once when the image fails, so a parent can hide its own frame. */
  onFail?: () => void;
};

/**
 * Plain `<img>` that disappears (or shows `fallback`) when the file is missing.
 *
 * Studio and legacy media point at buckets that are not guaranteed to hold the file. An image can
 * fail before React hydrates and attaches `onError`, so the ref also checks a finished load with no
 * pixels.
 */
export function SafeImg({ fallback = null, onFail, onError, alt = "", ...props }: SafeImgProps) {
  const [failed, setFailed] = useState(false);

  const fail = useCallback(() => {
    setFailed(true);
    onFail?.();
  }, [onFail]);

  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (img && img.complete && img.naturalWidth === 0) fail();
    },
    [fail],
  );

  if (failed) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- arbitrary studio URLs, not optimisable
    <img
      {...props}
      ref={ref}
      alt={alt}
      onError={(event) => {
        onError?.(event);
        fail();
      }}
    />
  );
}
