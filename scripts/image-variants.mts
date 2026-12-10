#!/usr/bin/env node
/**
 * Pre-resizes every remote cover/portrait the storefront shows into R2, so pages link WebP files on
 * static.emasteryacademy.com instead of `/_next/image` (no Cloudflare Images transformations).
 *
 * 1. Crawls the live site's sitemap and collects every image the pages reference (legacy S3 covers,
 *    Course Studio uploads, R2 originals), in any form: raw URL, `/_next/image?url=`, or a variant link.
 * 2. Lists the variants already in the bucket and, per source, makes only the missing widths
 *    (VARIANT_WIDTHS, never wider than the original) as WebP, then uploads them as immutable.
 *
 * Keys are built by src/lib/images/variants.ts, the same module the image loader and the media
 * Worker use. Safe to rerun: existing variants are skipped, so a daily run only handles new covers.
 *
 * Usage:
 *   node scripts/image-variants.mts                 # crawl, generate, upload
 *   node scripts/image-variants.mts --dry-run       # crawl and report what is missing
 *   node scripts/image-variants.mts --out ./tmp-variants --limit 5   # write files locally, no R2
 *
 * Environment (shell or CI secrets, never a .env* file: OpenNext bundles those into the Worker):
 *   R2_MEDIA_ACCESS_KEY_ID, R2_MEDIA_SECRET_ACCESS_KEY  R2 API token with write access to the media
 *                                    bucket (falls back to R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY)
 *   CLOUDFLARE_ACCOUNT_ID            account that owns the bucket
 *   MEDIA_BUCKET                     default mastery-public-bucket
 *   SITE_URL                         site to crawl, default https://landing.emasteryacademy.com
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { AwsClient } from "aws4fetch";
import sharp from "sharp";

import {
  VARIANT_PREFIX,
  VARIANT_QUALITY,
  VARIANT_WIDTHS,
  isVariantSource,
  sourceOfVariant,
  variantKey,
} from "../src/lib/images/variants.ts";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

const dryRun = flag("--dry-run");
const outDir = option("--out");
const limit = Number(option("--limit") ?? 0) || Infinity;
const siteUrl = (process.env.SITE_URL ?? "https://landing.emasteryacademy.com").replace(/\/+$/, "");
const bucket = process.env.MEDIA_BUCKET ?? "mastery-public-bucket";
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const accessKeyId = process.env.R2_MEDIA_ACCESS_KEY_ID ?? process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_MEDIA_SECRET_ACCESS_KEY ?? process.env.R2_SECRET_ACCESS_KEY;

const PAGE_CONCURRENCY = 6;
const IMAGE_CONCURRENCY = 4;
const FETCH_TIMEOUT_MS = 30_000;
/** Pages that list cards but may be missing from the sitemap. */
const EXTRA_PAGES = ["/", "/search?type=course", "/search?type=diploma", "/search?type=package", "/search?type=consultation"];

const IMAGE_PATH = /\.(?:png|jpe?g|webp|avif|gif)$/i;

const log = (message: string) => console.log(`image-variants: ${message}`);

async function fetchText(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { "user-agent": "mastery-image-variants" } });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

/** Every page URL in the sitemap (an index's child sitemaps included). */
async function sitemapPages(url: string, seen = new Set<string>()): Promise<string[]> {
  if (seen.has(url)) return [];
  seen.add(url);
  const xml = await fetchText(url);
  if (!xml) return [];
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((match) => match[1].replaceAll("&amp;", "&"));
  if (/<sitemapindex/.test(xml)) return (await Promise.all(locs.map((loc) => sitemapPages(loc, seen)))).flat();
  return locs;
}

async function mapLimit<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await fn(items[index]);
      }
    }),
  );
  return results;
}

/** Sources referenced by a page, keyed by origin + path (the query never addresses a variant). */
function imageSources(html: string, into: Map<string, URL>): void {
  const text = html.replaceAll("&amp;", "&").replaceAll("\\u0026", "&").replaceAll("\\/", "/");
  const add = (raw: string) => {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return;
    }
    // A variant link (after the loader ships) names its original in the path.
    const source = sourceOfVariant(url.pathname) ?? url;
    // Videos and documents in the same buckets are linked, never resized.
    if (!IMAGE_PATH.test(source.pathname)) return;
    if (isVariantSource(source)) into.set(`${source.origin}${source.pathname}`, source);
  };
  for (const match of text.matchAll(/\/_next\/image\?url=([^&"'\\\s]+)/g)) {
    try {
      add(decodeURIComponent(match[1]));
    } catch {
      // Not a valid escape: not an image link.
    }
  }
  for (const match of text.matchAll(/https:\/\/[a-z0-9.-]+\.(?:amazonaws\.com|emasteryacademy\.com)\/[^"'\\\s<>()]+/g)) {
    add(match[0]);
  }
}

/** Keys already in the bucket under the variant prefix. */
async function existingKeys(client: AwsClient, endpoint: string): Promise<Set<string>> {
  const keys = new Set<string>();
  let token: string | undefined;
  do {
    const query = new URLSearchParams({ "list-type": "2", prefix: `${VARIANT_PREFIX}/`, "max-keys": "1000" });
    if (token) query.set("continuation-token", token);
    const response = await client.fetch(`${endpoint}?${query}`);
    if (!response.ok) throw new Error(`listing ${bucket} failed: HTTP ${response.status} ${await response.text()}`);
    const xml = await response.text();
    for (const match of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) {
      keys.add(match[1].replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&apos;", "'"));
    }
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? /<NextContinuationToken>([^<]+)</.exec(xml)?.[1] : undefined;
  } while (token);
  return keys;
}

/** S3 path segments are escaped one by one, so `/` stays a separator. */
const objectPath = (key: string) => key.split("/").map(encodeURIComponent).join("/");

async function main() {
  const pages = [...new Set([...(await sitemapPages(`${siteUrl}/sitemap.xml`)), ...EXTRA_PAGES.map((path) => `${siteUrl}${path}`)])];
  log(`crawling ${pages.length} pages on ${siteUrl}`);
  const sources = new Map<string, URL>();
  let failedPages = 0;
  await mapLimit(pages, PAGE_CONCURRENCY, async (page) => {
    const html = await fetchText(page);
    if (html) imageSources(html, sources);
    else failedPages++;
  });
  log(`found ${sources.size} image sources (${failedPages} pages failed to load)`);

  const local = Boolean(outDir);
  const canUpload = Boolean(accountId && accessKeyId && secretAccessKey);
  if (!local && !canUpload && !dryRun) {
    throw new Error("set CLOUDFLARE_ACCOUNT_ID and R2_MEDIA_ACCESS_KEY_ID/R2_MEDIA_SECRET_ACCESS_KEY (or use --dry-run / --out)");
  }
  const client = canUpload ? new AwsClient({ accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey!, service: "s3", region: "auto" }) : null;
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com/${bucket}`;
  const existing = client && !local ? await existingKeys(client, endpoint) : new Set<string>();
  if (client && !local) log(`${existing.size} variants already in ${bucket}`);

  const todo = [...sources.values()]
    .map((source) => ({ source, missing: VARIANT_WIDTHS.filter((width) => !existing.has(variantKey(source, width))) }))
    .filter((item) => item.missing.length > 0)
    .slice(0, limit);
  log(`${todo.length} sources need variants (${todo.reduce((total, item) => total + item.missing.length, 0)} files)`);
  if (dryRun) {
    for (const item of todo.slice(0, 20)) log(`  missing ${item.missing.join(",")} for ${item.source.href}`);
    return;
  }

  let written = 0;
  let bytes = 0;
  const failures: string[] = [];
  await mapLimit(todo, IMAGE_CONCURRENCY, async ({ source, missing }) => {
    try {
      const response = await fetch(source.href, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const original = Buffer.from(await response.arrayBuffer());
      for (const width of missing) {
        // Never upscaled: a narrow original is stored at its own width under each larger key.
        const body = await sharp(original, { failOn: "none" })
          .rotate()
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: VARIANT_QUALITY, effort: 4 })
          .toBuffer();
        const key = variantKey(source, width);
        if (local) {
          const file = join(outDir!, key);
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, body);
        } else {
          const put = await client!.fetch(`${endpoint}/${objectPath(key)}`, {
            method: "PUT",
            body,
            headers: { "content-type": "image/webp", "cache-control": "public, max-age=31536000, immutable" },
          });
          if (!put.ok) throw new Error(`upload ${key}: HTTP ${put.status}`);
        }
        written++;
        bytes += body.length;
      }
    } catch (error) {
      failures.push(`${source.href}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  log(`wrote ${written} variants (${(bytes / 1024 / 1024).toFixed(1)} MB) to ${local ? outDir : bucket}`);
  if (failures.length > 0) {
    log(`${failures.length} sources failed:`);
    for (const failure of failures.slice(0, 30)) log(`  ${failure}`);
    // A few dead links are normal; a mostly failed run is not.
    if (failures.length > Math.max(10, todo.length / 4)) process.exit(1);
  }
}

main().catch((error) => {
  console.error(`image-variants: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
