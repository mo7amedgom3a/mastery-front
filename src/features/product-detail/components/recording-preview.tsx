"use client";

import { useEffect, useMemo, useState } from "react";

import { previewFetch } from "@/features/preview/preview-fetch";
import type { CatalogProductResponse } from "@/lib/api/catalog";
import type { ProductContentResponse } from "@/lib/api/product-content";

import { mapB2CProductDetail } from "../model/mappers-b2c";
import type { IntroVideoVM } from "../model/types";
import { ProductDetailView } from "./product-detail-view";

type Extras = { product: string; content: ProductContentResponse | null; introVideo: IntroVideoVM | null };

/** The page data the admin's cohort studio posts for a cohort's recording; null for every other preview. */
export function recordingPageOf(base: unknown): CatalogProductResponse | null {
  const page = (base as { recording_page?: CatalogProductResponse } | null)?.recording_page;
  return page?.product ? page : null;
}

/**
 * The page customers see for a cohort's recording, before or after it goes on sale. The admin posts the product as
 * the catalog would return it, so a recording that has no product yet shows too, and a new price shows as typed.
 */
export function RecordingPreview({ page }: { page: CatalogProductResponse }) {
  const product = page.product.product_id;
  const video = page.intro_video_id ?? "";
  const title = page.product.title ?? "";
  const [extras, setExtras] = useState<Extras | null>(null);

  useEffect(() => {
    let cancelled = false;
    const query = new URLSearchParams({ product, video, title });
    previewFetch(`/api/preview/recording?${query}`)
      .then(async (response) => (response.ok ? ((await response.json()) as Omit<Extras, "product">) : null))
      .catch(() => null)
      .then((body) => {
        if (!cancelled) setExtras({ product, content: body?.content ?? null, introVideo: body?.introVideo ?? null });
      });
    return () => {
      cancelled = true;
    };
    // The title only names the video for screen readers: typing one must not check the video again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, video]);

  const data = useMemo(() => {
    const id = Number(/(\d+)$/.exec(page.product.slug)?.[1] ?? 0);
    const own = extras?.product === product ? extras : null;
    const mapped = mapB2CProductDetail(page, id, own?.content ?? null);
    return { ...mapped, product: { ...mapped.product, introVideo: own?.introVideo ?? null } };
  }, [page, product, extras]);

  return <ProductDetailView data={data} preview />;
}
