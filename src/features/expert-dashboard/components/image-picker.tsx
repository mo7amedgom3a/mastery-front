"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";

import { uploadExpertImage } from "@/lib/api/expert-workspace";
import { cn } from "@/lib/cn";

type ImagePickerProps = {
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
  /** `avatar` previews round, `cover` and `inline` wide. */
  shape?: "avatar" | "cover" | "inline";
  hint?: string;
};

/** Upload (PNG, JPEG, WebP up to 5 MB) and preview one image; stores its URL in the draft. */
export function ImagePicker({ label, value, onChange, shape = "inline", hint }: ImagePickerProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadExpertImage(file));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "تعذّر رفع الصورة.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="ma-field">
      <span className="ma-label" id={`${id}-label`}>{label}</span>
      <div className="flex flex-wrap items-center gap-3">
        <div
          className={cn(
            "overflow-hidden border border-line bg-surface-alt",
            shape === "avatar" ? "size-20 rounded-full" : shape === "cover" ? "aspect-[3/1] w-full max-w-md rounded-ctl" : "aspect-video w-full max-w-sm rounded-ctl",
          )}
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element -- uploaded asset preview
            <img src={value} alt="" className="h-full w-full object-cover" />
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ma-btn ma-btn--soft ma-btn--sm gap-1.5" disabled={busy} onClick={() => input.current?.click()} aria-describedby={`${id}-label`}>
            <ImageUp aria-hidden size={16} />
            {busy ? "جارٍ الرفع…" : value ? "تغيير" : "رفع صورة"}
          </button>
          {value ? (
            <button type="button" className="ma-btn ma-btn--soft ma-btn--sm gap-1.5" onClick={() => onChange(null)}>
              <Trash2 aria-hidden size={16} />
              إزالة
            </button>
          ) : null}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(event) => void pick(event.target.files?.[0])} />
      </div>
      {error ? <p className="ma-help m-0 text-pink" role="alert">{error}</p> : hint ? <p className="ma-help m-0">{hint}</p> : null}
    </div>
  );
}
