#!/usr/bin/env node
/**
 * Deletes stale OpenNext page-cache entries from the R2 bucket.
 *
 * The R2 incremental cache stores every page under `incremental-cache/<BUILD_ID>/…`, and each deploy
 * populates a full copy under its new build id. The Worker only ever reads its own build id, so older
 * copies are dead weight. Kept, always:
 *   - the live build, read from the site itself (`/BUILD_ID`, a static asset OpenNext ships);
 *   - this checkout's build (`.next/BUILD_ID`), when there is one;
 *   - the most recently written other builds, up to CF_CACHE_KEEP in total, so `wrangler rollback`
 *     to the previous version still starts with a warm cache;
 *   - any build written to in the last hour: it may be a deploy still filling its cache.
 * When neither the live nor the local build is known, or it has no entries, nothing is deleted.
 *
 * Usage (.github/workflows/cache-prune.yml after each deploy, and the end of `npm run cf:deploy`):
 *   node scripts/cf-cache-prune.mjs [--dry-run]
 *
 * Environment (never put these in a .env* file: OpenNext bundles .env* files into the Worker):
 *   R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY   R2 API token with write access to the bucket
 *   CLOUDFLARE_ACCOUNT_ID                    account that owns the bucket
 *   CF_CACHE_BUCKET                          default: the NEXT_INC_CACHE_R2_BUCKET bucket in wrangler.jsonc
 *   CF_CACHE_KEEP                            builds to keep including the current one (default 2, min 1)
 *   SITE_URL                                 default https://emasteryacademy.com
 *   CF_CACHE_ENDPOINT                        S3 endpoint override, for scripts/test-page-cache.ts
 *
 * Missing credentials only print a warning. A failure exits 1 in CI, where pruning has its own
 * workflow; locally it only warns, because the deploy before it has already succeeded.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AwsClient } from "aws4fetch";

const PREFIX = "incremental-cache/";
const GRACE_MS = 60 * 60 * 1000;
/** Cache keys are sha256 hex, so a build splits into 16 even parts that list in parallel. */
const SHARDS = [..."0123456789abcdef"];
const LIST_CONCURRENCY = 16;
const DELETE_CONCURRENCY = 8;
const dryRun = process.argv.includes("--dry-run");
const root = process.cwd();

function log(message) {
  console.log(`cf-cache-prune: ${message}`);
}

function bucketFromWrangler() {
  const file = resolve(root, "wrangler.jsonc");
  if (!existsSync(file)) return null;
  const match = readFileSync(file, "utf8").match(
    /"binding"\s*:\s*"NEXT_INC_CACHE_R2_BUCKET"\s*,\s*"bucket_name"\s*:\s*"([^"]+)"/,
  );
  return match?.[1] ?? null;
}

const { R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, CLOUDFLARE_ACCOUNT_ID } = process.env;
const bucket = process.env.CF_CACHE_BUCKET || bucketFromWrangler();
const keep = Math.max(1, Number.parseInt(process.env.CF_CACHE_KEEP ?? "2", 10) || 2);
const siteUrl = (process.env.SITE_URL || "https://emasteryacademy.com").replace(/\/+$/, "");

if (!R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !CLOUDFLARE_ACCOUNT_ID || !bucket) {
  log("skipped (set R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and CLOUDFLARE_ACCOUNT_ID to prune old builds)");
  process.exit(0);
}

const endpoint = `${process.env.CF_CACHE_ENDPOINT || `https://${CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`}/${bucket}`;
const s3 = new AwsClient({
  accessKeyId: R2_ACCESS_KEY_ID,
  secretAccessKey: R2_SECRET_ACCESS_KEY,
  service: "s3",
  region: "auto",
});

const xmlValues = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, "g"))].map((m) => m[1]);
const unescapeXml = (s) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const escapeXml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

async function mapLimit(items, concurrency, fn) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}

/** The build the site serves now, or null when it can't be read. */
async function liveBuild() {
  try {
    const res = await fetch(`${siteUrl}/BUILD_ID`, { signal: AbortSignal.timeout(20_000), cache: "no-store" });
    const id = (await res.text()).trim();
    return res.ok && /^[\w-]{8,64}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** This checkout's build, or null without one. */
function localBuild() {
  const file = resolve(root, ".next/BUILD_ID");
  return existsSync(file) ? readFileSync(file, "utf8").trim() || null : null;
}

/** Every page of a listing, as raw XML. */
async function* listPages(prefix, delimiter) {
  let token;
  do {
    const url = new URL(endpoint);
    url.searchParams.set("list-type", "2");
    url.searchParams.set("prefix", prefix);
    url.searchParams.set("max-keys", "1000");
    if (delimiter) url.searchParams.set("delimiter", delimiter);
    if (token) url.searchParams.set("continuation-token", token);
    const res = await s3.fetch(url);
    const xml = await res.text();
    if (!res.ok) throw new Error(`list failed (${res.status}): ${xml.slice(0, 200)}`);
    yield xml;
    token = xmlValues(xml, "IsTruncated")[0] === "true" ? unescapeXml(xmlValues(xml, "NextContinuationToken")[0]) : undefined;
  } while (token);
}

/** @returns {Promise<Map<string, {keys: string[], bytes: number, newest: number}>>} */
async function listBuilds() {
  const builds = new Map();
  for await (const xml of listPages(PREFIX, "/")) {
    for (const item of xml.split("<CommonPrefixes>").slice(1)) {
      const id = unescapeXml(xmlValues(item, "Prefix")[0] ?? "").slice(PREFIX.length, -1);
      if (id) builds.set(id, { keys: [], bytes: 0, newest: 0 });
    }
  }
  const parts = [...builds].flatMap(([id, entry]) => SHARDS.map((shard) => ({ entry, prefix: `${PREFIX}${id}/${shard}` })));
  await mapLimit(parts, LIST_CONCURRENCY, async ({ entry, prefix }) => {
    for await (const xml of listPages(prefix)) {
      for (const item of xml.split("<Contents>").slice(1)) {
        entry.keys.push(unescapeXml(xmlValues(item, "Key")[0] ?? ""));
        entry.bytes += Number(xmlValues(item, "Size")[0] ?? 0);
        entry.newest = Math.max(entry.newest, Date.parse(xmlValues(item, "LastModified")[0] ?? "") || 0);
      }
    }
  });
  return builds;
}

async function deleteBatch(batch) {
  const body = `<?xml version="1.0" encoding="UTF-8"?><Delete><Quiet>true</Quiet>${batch
    .map((k) => `<Object><Key>${escapeXml(k)}</Key></Object>`)
    .join("")}</Delete>`;
  const url = new URL(endpoint);
  url.searchParams.set("delete", "");
  const res = await s3.fetch(url, {
    method: "POST",
    body,
    headers: { "content-type": "application/xml", "content-md5": createHash("md5").update(body).digest("base64") },
  });
  const text = await res.text();
  if (!res.ok || text.includes("<Error>")) throw new Error(`delete failed (${res.status}): ${text.slice(0, 300)}`);
}

async function deleteKeys(keys) {
  const batches = [];
  for (let i = 0; i < keys.length; i += 1000) batches.push(keys.slice(i, i + 1000));
  let done = 0;
  await mapLimit(batches, DELETE_CONCURRENCY, async (batch) => {
    await deleteBatch(batch);
    if (++done % 50 === 0) log(`${done * 1000} of ${keys.length} objects deleted`);
  });
}

const mb = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;

async function main() {
  const live = await liveBuild();
  const current = [...new Set([live, localBuild()])].filter((id) => id !== null);
  if (!current.length) throw new Error(`no build id at ${siteUrl}/BUILD_ID or in .next/BUILD_ID`);

  const builds = await listBuilds();
  for (const [id, entry] of builds) {
    const written = entry.newest ? new Date(entry.newest).toISOString() : "never";
    log(`build ${id}${id === live ? " (live)" : ""}: ${entry.keys.length} objects, ${mb(entry.bytes)}, last written ${written}`);
  }
  // The deploy fills the cache first; a current build without entries means something else is off
  // (wrong bucket or site), so delete nothing.
  const absent = current.filter((id) => !builds.get(id)?.keys.length);
  if (absent.length) throw new Error(`current build ${absent.join(", ")} has no cache entries in ${bucket}`);

  const others = [...builds].filter(([id]) => !current.includes(id)).sort((a, b) => b[1].newest - a[1].newest);
  const cutoff = Date.now() - GRACE_MS;
  // A build with no readable date is left alone too.
  const stale = others.slice(Math.max(0, keep - current.length)).filter(([, entry]) => entry.newest > 0 && entry.newest < cutoff);
  const staleKeys = stale.flatMap(([, entry]) => entry.keys);
  const total = `${stale.length} build(s), ${staleKeys.length} objects, ${mb(stale.reduce((sum, [, entry]) => sum + entry.bytes, 0))}`;
  if (!stale.length) return log("nothing to prune");
  if (dryRun) return log(`dry run: would delete ${total}`);
  await deleteKeys(staleKeys);
  log(`deleted ${total}`);
}

try {
  await main();
} catch (error) {
  log(`failed, nothing more deleted: ${error instanceof Error ? error.message : error}`);
  process.exitCode = process.env.CI ? 1 : 0;
}
