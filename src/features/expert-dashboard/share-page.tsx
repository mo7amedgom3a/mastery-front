"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Download, ExternalLink, ImageIcon, Link2 } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { getSiteUrl } from "@/config/env";
import { refreshExpertOnce } from "@/lib/auth/expert-client";
import { productHref } from "@/lib/catalog/product-href";
import {
  expertWorkspaceQueries,
  shareImageUrl,
  type ExpertShareStats,
  type ShareImageFormat,
  type ShareImageItem,
} from "@/lib/api/expert-workspace";
import { SHARE_PLATFORMS, SOURCE_LABELS, trackedLink } from "@/lib/expert-share";
import { formatNumber } from "@/lib/format";

import { useExpert } from "./model/session";

type ShareItem = ShareImageItem & { key: string; label: string; kind: string; path: string; productId?: string };

const PERIODS = [7, 30, 90] as const;
const FORMATS: { id: ShareImageFormat; label: string; hint: string }[] = [
  { id: "square", label: "منشور مربع", hint: "1080×1080 لإنستجرام ولينكدإن وفيسبوك" },
  { id: "story", label: "ستوري", hint: "1080×1920 للقصص وريلز وتيك توك" },
  { id: "landscape", label: "صورة رابط", hint: "1200×630 لإكس وتيليجرام ومعاينة الروابط" },
];
const KIND_LABELS: Record<string, string> = {
  course: "دورة", diploma: "دبلومة", package: "باقة", bundle: "باقة", live_diploma: "تدريب مباشر",
  consultation: "استشارة", post: "مقال", profile: "صفحتي",
};

/**
 * «روابط المشاركة»: tracked links per platform and share images for the expert's page, published products and
 * published posts, with what the links brought (visits per platform and campaign, and the paid orders of their
 * products that followed, counts only).
 */
export function ExpertSharePage() {
  const expert = useExpert();
  const products = useQuery(expertWorkspaceQueries.products());
  const posts = useQuery(expertWorkspaceQueries.posts());
  const coupons = useQuery(expertWorkspaceQueries.coupons());
  const [selected, setSelected] = useState("profile");
  const [campaign, setCampaign] = useState("");
  const [couponId, setCouponId] = useState("");
  const ids = { item: useId(), campaign: useId(), coupon: useId() };

  const items = useMemo<ShareItem[]>(() => {
    const out: ShareItem[] = [];
    if (expert) {
      out.push({ key: "profile", item_type: "profile", label: expert.display_name ?? "صفحتي", kind: "profile",
        path: routes.expert(expert.expert_key, expert.display_name) });
    }
    for (const product of products.data ?? []) {
      // Without the title: product pages answer on `/courses/{id}` and redirect any other name, and a
      // redirect drops the link's query (and with it the tracking).
      const href = product.status === "published" ? productHref(product) : null;
      if (href) {
        out.push({ key: `product:${product.product_id}`, item_type: "product", item_id: product.product_id,
          productId: product.product_id, label: product.title ?? product.slug, kind: product.product_type, path: href });
      }
    }
    for (const post of posts.data ?? []) {
      if (post.status === "published") {
        out.push({ key: `post:${post.post_id}`, item_type: "post", item_id: post.post_id, label: post.title, kind: "post",
          path: routes.blogPost(post.slug) });
      }
    }
    return out;
  }, [expert, products.data, posts.data]);

  const item = items.find((candidate) => candidate.key === selected) ?? items[0] ?? null;
  // A coupon only discounts its own courses: on a course, offer only the coupons that cover it.
  const usable = (coupons.data?.coupons ?? []).filter(
    (coupon) =>
      (coupon.status === "live" || coupon.status === "scheduled") &&
      (!item?.productId || coupon.products.some((p) => p.product_id.toLowerCase() === item.productId?.toLowerCase())),
  );
  const coupon = usable.find((candidate) => candidate.promotion_id === couponId) ?? null;

  return (
    <div className="flex flex-col gap-8">
      <ShareResults />

      <section aria-labelledby="share-build" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="share-build" className="m-0 text-base font-bold">أنشئ رابطاً وصورة</h2>
          <p className="m-0 max-w-[70ch] text-sm leading-6 text-fg-muted">
            كل منصة لها رابط خاص بها، فنعرف من أين جاء كل زائر. اكتب اسماً للحملة إن أردت مقارنة حملاتك، وأضف كوبونك ليظهر
            على الصورة ويُطبّق تلقائياً عند الدفع.
          </p>
        </div>

        {!items.length ? (
          products.isPending || posts.isPending ? (
            <Skeleton className="h-40 w-full rounded-panel" />
          ) : (
            <div className="ma-alert ma-alert--info" role="note">
              <p className="ma-alert__text">لا يوجد ما يمكن مشاركته بعد.</p>
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4 rounded-panel border border-line-strong bg-surface p-5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={ids.item} className="text-sm font-bold">ما الذي تشاركه؟</label>
                <select
                  id={ids.item}
                  className="ma-input"
                  value={item?.key ?? ""}
                  onChange={(event) => {
                    setSelected(event.target.value);
                    setCouponId("");
                  }}
                >
                  {items.map((candidate) => (
                    <option key={candidate.key} value={candidate.key}>
                      {KIND_LABELS[candidate.kind] ?? "عنصر"}: {candidate.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={ids.campaign} className="text-sm font-bold">اسم الحملة (اختياري)</label>
                  <input
                    id={ids.campaign}
                    className="ma-input"
                    maxLength={60}
                    value={campaign}
                    placeholder="مثلاً: رمضان"
                    onChange={(event) => setCampaign(event.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={ids.coupon} className="text-sm font-bold">الكوبون (اختياري)</label>
                  <select id={ids.coupon} className="ma-input" value={coupon?.promotion_id ?? ""} onChange={(e) => setCouponId(e.target.value)}>
                    <option value="">بدون كوبون</option>
                    {usable.map((candidate) => (
                      <option key={candidate.promotion_id} value={candidate.promotion_id}>
                        {candidate.code} ({candidate.kind === "percent" ? `${Number(candidate.value)}٪` : `${candidate.value}$`})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {item ? <ShareLinks path={item.path} label={item.label} expertKey={expert?.expert_key ?? ""} campaign={campaign} coupon={coupon?.code ?? null} /> : null}
            </div>
            {item ? <ShareImage item={item} couponId={coupon?.promotion_id ?? null} /> : null}
          </div>
        )}
      </section>
    </div>
  );
}

function ShareLinks({ path, label, expertKey, campaign, coupon }: { path: string; label: string; expertKey: string; campaign: string; coupon: string | null }) {
  const origin = getSiteUrl();
  const [copied, setCopied] = useState<string | null>(null);

  async function copy(id: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(id);
      window.setTimeout(() => setCopied((current) => (current === id ? null : current)), 1600);
    } catch {
      setCopied(null);
    }
  }

  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="روابط المنصات">
      {[...SHARE_PLATFORMS, { id: "copy", label: "رابط عام", intent: null }].map((platform) => {
        const url = trackedLink(origin, path, { expertKey, source: platform.id, campaign, coupon });
        return (
          <li key={platform.id} className="flex items-center gap-2 rounded-ctl border border-line px-3 py-2">
            <span className="w-20 shrink-0 text-sm font-bold">{platform.label}</span>
            <span dir="ltr" className="min-w-0 flex-1 truncate text-start text-xs text-fg-muted" title={url}>
              {url.replace(/^https?:\/\//, "")}
            </span>
            <button
              type="button"
              onClick={() => void copy(platform.id, url)}
              className="ma-btn ma-btn--ghost ma-btn--sm gap-1.5"
              aria-label={`نسخ رابط ${platform.label}`}
            >
              {copied === platform.id ? <Check aria-hidden="true" className="size-4 text-green" /> : <Copy aria-hidden="true" className="size-4" />}
              <span className="hidden sm:inline">{copied === platform.id ? "نُسخ" : "نسخ"}</span>
            </button>
            {platform.intent ? (
              <a
                href={platform.intent(url, label)}
                target="_blank"
                rel="noopener noreferrer"
                className="ma-btn ma-btn--ghost ma-btn--sm"
                aria-label={`مشاركة على ${platform.label}`}
              >
                <ExternalLink aria-hidden="true" className="size-4" />
              </a>
            ) : (
              <span aria-hidden="true" className="inline-block w-9" />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Loads the PNG with the expert session (renewed once on 401) and offers it for download. */
function ShareImage({ item, couponId }: { item: ShareItem; couponId: string | null }) {
  const [format, setFormat] = useState<ShareImageFormat>("square");
  const src = shareImageUrl(item, format, couponId);
  const [image, setImage] = useState<{ src: string; url: string | null; failed: boolean }>({ src: "", url: null, failed: false });

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    (async () => {
      let response = await fetch(src, { credentials: "same-origin" });
      if (response.status === 401 && (await refreshExpertOnce())) response = await fetch(src, { credentials: "same-origin" });
      if (!response.ok) throw new Error(String(response.status));
      objectUrl = URL.createObjectURL(await response.blob());
      if (cancelled) URL.revokeObjectURL(objectUrl);
      else setImage({ src, url: objectUrl, failed: false });
    })().catch(() => {
      if (!cancelled) setImage({ src, url: null, failed: true });
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  const ready = image.src === src ? image : null;
  const meta = FORMATS.find((candidate) => candidate.id === format) ?? FORMATS[0];

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-panel border border-line-strong bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="m-0 flex items-center gap-2 text-sm font-bold">
          <ImageIcon aria-hidden="true" className="size-4" />
          صورة للمشاركة
        </h3>
        <div role="radiogroup" aria-label="مقاس الصورة" className="flex rounded-full bg-surface-alt p-0.5">
          {FORMATS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={format === option.id}
              onClick={() => setFormat(option.id)}
              className={`h-9 rounded-full px-3 text-xs font-bold ${format === option.id ? "border border-line bg-surface text-fg" : "text-fg-muted"}`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <p className="m-0 text-xs text-fg-muted">{meta.hint}</p>
      <div className="grid min-h-64 place-items-center rounded-ctl bg-surface-alt p-3">
        {ready?.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a generated blob, not a site asset
          <img src={ready.url} alt={`صورة مشاركة: ${item.label}`} className="max-h-[28rem] w-auto max-w-full rounded-ctl shadow-sm" />
        ) : ready?.failed ? (
          <p className="m-0 text-sm text-fg-muted">تعذّر تجهيز الصورة. حاول مرة أخرى.</p>
        ) : (
          <Skeleton className={format === "story" ? "h-[28rem] w-60 rounded-ctl" : format === "square" ? "size-80 rounded-ctl" : "h-48 w-80 rounded-ctl"} />
        )}
      </div>
      <a
        href={ready?.url ?? undefined}
        download={`mastery-${item.kind}-${format}.png`}
        aria-disabled={!ready?.url}
        className={`ma-btn ma-btn--primary ma-btn--sm gap-2 self-start ${ready?.url ? "" : "pointer-events-none opacity-60"}`}
      >
        <Download aria-hidden="true" className="size-4" />
        تنزيل الصورة
      </a>
      <p className="m-0 text-xs leading-5 text-fg-muted">
        انشر الصورة مع الرابط الخاص بالمنصة نفسها، فتُحسب الزيارة لها. على إنستجرام وتيك توك ضع الرابط في البايو أو في
        ملصق الرابط.
      </p>
    </div>
  );
}

function ShareResults() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const stats = useQuery(expertWorkspaceQueries.shareStats(days));
  const data = stats.data;

  return (
    <section aria-labelledby="share-results" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="share-results" className="m-0 flex items-center gap-2 text-base font-bold">
          <Link2 aria-hidden="true" className="size-4" />
          ماذا جلبت روابطك
        </h2>
        <div role="radiogroup" aria-label="المدة" className="flex rounded-full bg-surface-alt p-0.5">
          {PERIODS.map((period) => (
            <button
              key={period}
              type="button"
              role="radio"
              aria-checked={days === period}
              onClick={() => setDays(period)}
              className={`h-9 rounded-full px-3 text-xs font-bold ${days === period ? "border border-line bg-surface text-fg" : "text-fg-muted"}`}
            >
              آخر {formatNumber(period)} يوماً
            </button>
          ))}
        </div>
      </div>
      {stats.isError ? (
        <div className="ma-alert ma-alert--warning" role="alert">
          <p className="ma-alert__text">تعذّر تحميل النتائج.</p>
        </div>
      ) : !data ? (
        <Skeleton className="h-32 w-full rounded-panel" />
      ) : (
        <ResultsBody data={data} />
      )}
    </section>
  );
}

function ResultsBody({ data }: { data: ExpertShareStats }) {
  const tiles = [
    { label: "زيارات", value: data.visits, hint: "مرة لكل زائر في اليوم لكل صفحة ومنصة" },
    { label: "زوار", value: data.visitors, hint: "أشخاص مختلفون" },
    { label: "عملاء مسجّلون", value: data.signed_in, hint: "زوار سجّلوا الدخول" },
    { label: "طلبات مدفوعة", value: data.orders, hint: "لمنتجاتك خلال 30 يوماً من الزيارة" },
  ];
  const top = Math.max(1, ...data.by_source.map((row) => row.visits));

  return (
    <div className="flex flex-col gap-4">
      <dl className="m-0 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="flex flex-col gap-1 rounded-panel border border-line bg-surface p-4">
            <dt className="text-xs text-fg-muted">{tile.label}</dt>
            <dd className="m-0 text-2xl font-bold tabular-nums">{formatNumber(tile.value)}</dd>
            <dd className="m-0 text-[11px] leading-4 text-fg-muted">{tile.hint}</dd>
          </div>
        ))}
      </dl>
      {!data.visits ? (
        <p className="m-0 text-sm text-fg-muted">لا زيارات من روابطك في هذه المدة بعد. انسخ رابطاً من الأسفل وشاركه.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
            <h3 className="m-0 text-sm font-bold">حسب المنصة</h3>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {data.by_source.map((row) => (
                <li key={row.source} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span>{SOURCE_LABELS[row.source] ?? row.source}</span>
                    <span className="text-xs text-fg-muted tabular-nums">
                      {formatNumber(row.visits)} زيارة{row.orders ? ` · ${formatNumber(row.orders)} طلب` : ""}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-alt" aria-hidden="true">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(row.visits / top) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-4">
            {data.by_campaign.length ? (
              <div className="flex flex-col gap-2">
                <h3 className="m-0 text-sm font-bold">حسب الحملة</h3>
                <Rows rows={data.by_campaign.map((row) => ({ key: row.campaign, label: row.campaign, ...row }))} />
              </div>
            ) : null}
            <div className="flex flex-col gap-2">
              <h3 className="m-0 text-sm font-bold">أكثر الصفحات زيارة</h3>
              <Rows rows={data.by_page.slice(0, 6).map((row) => ({ key: row.page_path, label: decodePath(row.page_path), ...row }))} ltr />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Rows({ rows, ltr = false }: { rows: { key: string; label: string; visits: number; orders: number }[]; ltr?: boolean }) {
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
      {rows.map((row) => (
        <li key={row.key} className="flex items-center justify-between gap-3 py-1.5 text-sm">
          <span dir={ltr ? "auto" : undefined} className="min-w-0 truncate">{row.label}</span>
          <span className="shrink-0 text-xs text-fg-muted tabular-nums">
            {formatNumber(row.visits)} زيارة{row.orders ? ` · ${formatNumber(row.orders)} طلب` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

function decodePath(path: string): string {
  try {
    return decodeURIComponent(path).replace(/_/g, " ");
  } catch {
    return path;
  }
}
