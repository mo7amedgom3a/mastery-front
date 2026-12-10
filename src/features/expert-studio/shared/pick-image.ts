"use client";

import { uploadExpertImage } from "@/lib/api/expert-workspace";

/**
 * The admin blocks ask the studio to "pick an asset" (banner, gallery, cover images). Experts have no asset
 * library: this opens the file chooser, uploads the image and resolves with its URL (null when cancelled).
 */
export function pickImage(): Promise<{ url: string; alt_text: string | null } | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    let settled = false;
    const done = (value: { url: string; alt_text: string | null } | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return done(null);
      try {
        done({ url: await uploadExpertImage(file), alt_text: "" });
      } catch (error) {
        window.alert(error instanceof Error ? error.message : "تعذّر رفع الصورة.");
        done(null);
      }
    });
    input.addEventListener("cancel", () => done(null));
    input.click();
  });
}
