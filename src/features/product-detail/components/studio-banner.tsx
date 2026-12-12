"use client";

import { useState } from "react";

import { SafeImg } from "@/components/ui/safe-img";

import { safeUrl, type StudioBannerVM } from "../model/studio-content";

/** Studio banner; hides itself when the image is missing, keeping a headline if there is one. */
export function StudioBanner({ banner }: { banner: StudioBannerVM | null }) {
  const [failed, setFailed] = useState(false);
  if (!banner || !safeUrl(banner.url)) return null;
  if (failed && !banner.headline) return null;
  return (
    <div className="relative overflow-hidden rounded-panel border border-line p-6 sm:p-8 md:p-10 min-h-48 flex flex-col justify-end bg-neutral-900">
      {failed ? null : (
        <SafeImg
          src={banner.url}
          alt={banner.alt || ""}
          onFail={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover brightness-[0.45]"
        />
      )}
      {banner.headline ? (
        <h2 className="relative z-10 m-0 text-2xl sm:text-3xl font-bold text-white max-w-[40ch] text-pretty">{banner.headline}</h2>
      ) : null}
    </div>
  );
}
