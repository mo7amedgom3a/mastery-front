/**
 * The R2 page cache stays small and its cleanup never touches a build in use.
 *   npm run test:page-cache
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { apiRequest, type ApiRequestOptions } from "../src/lib/api/client";

process.env.API_BASE_URL ??= "http://api.test/api/v1";

/** The X-Request-ID a read sends. Next keys its data cache on the headers, so a cached read must send none. */
async function sentRequestId(options: ApiRequestOptions): Promise<string | null> {
  const realFetch = globalThis.fetch;
  let sent: string | null = null;
  globalThis.fetch = async (_url, init) => {
    sent = new Headers(init?.headers).get("X-Request-ID");
    return Response.json({});
  };
  try {
    await apiRequest("GET", "/api/v1/catalog/live-diplomas", options);
  } finally {
    globalThis.fetch = realFetch;
  }
  return sent;
}

const HOUR = 60 * 60 * 1000;
type Build = { objects: number; ageHours: number };

/** Runs the prune script against an in-memory R2 and site; returns what is left and the script's result. */
async function prune(builds: Record<string, Build>, live: string | null, args: string[] = []) {
  const store = new Map<string, string>();
  for (const [id, { objects, ageHours }] of Object.entries(builds)) {
    const modified = new Date(Date.now() - ageHours * HOUR).toISOString();
    for (let i = 0; i < objects; i++) {
      store.set(`incremental-cache/${id}/${createHash("sha256").update(`${id}${i}`).digest("hex")}.fetch`, modified);
    }
  }
  const server = createServer((req, res) => {
    const url = new URL(req.url!, "http://localhost");
    if (url.pathname === "/BUILD_ID") {
      res.statusCode = live ? 200 : 503;
      return res.end(live ?? "down");
    }
    if (req.method === "POST") {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        const keys = [...body.matchAll(/<Key>([^<]+)<\/Key>/g)].map((match) => match[1]);
        assert.ok(keys.length <= 1000, "S3 deletes at most 1000 keys per call");
        for (const key of keys) store.delete(key);
        res.end("<DeleteResult></DeleteResult>");
      });
      return;
    }
    const prefix = url.searchParams.get("prefix")!;
    const keys = [...store.keys()].filter((key) => key.startsWith(prefix)).sort();
    if (url.searchParams.get("delimiter")) {
      const ids = new Set(keys.map((key) => key.split("/")[1]));
      return res.end([...ids].map((id) => `<CommonPrefixes><Prefix>${prefix}${id}/</Prefix></CommonPrefixes>`).join(""));
    }
    const start = Number(url.searchParams.get("continuation-token") ?? 0);
    const more = start + 1000 < keys.length;
    res.end(
      `<IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${start + 1000}</NextContinuationToken>` : ""}` +
        keys
          .slice(start, start + 1000)
          .map((key) => `<Contents><Key>${key}</Key><Size>10</Size><LastModified>${store.get(key)}</LastModified></Contents>`)
          .join(""),
    );
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const child = spawn(process.execPath, [new URL("./cf-cache-prune.mjs", import.meta.url).pathname, ...args], {
    // Away from the repo, whose own .next/BUILD_ID would count as a current build.
    cwd: process.env.RUNNER_TEMP ?? "/tmp",
    env: {
      NODE_ENV: "test",
      PATH: process.env.PATH,
      CI: "true",
      R2_ACCESS_KEY_ID: "test",
      R2_SECRET_ACCESS_KEY: "test",
      CLOUDFLARE_ACCOUNT_ID: "test",
      CF_CACHE_BUCKET: "test",
      CF_CACHE_ENDPOINT: origin,
      SITE_URL: origin,
    },
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  const code = await new Promise<number | null>((done) => child.on("close", done));
  server.close();
  const left: Record<string, number> = {};
  for (const key of store.keys()) left[key.split("/")[1]] = (left[key.split("/")[1]] ?? 0) + 1;
  return { left, code, output };
}

async function main() {
  assert.equal(await sentRequestId({ next: { revalidate: 300 } }), null, "a revalidated read is cached");
  assert.equal(await sentRequestId({ next: { revalidate: false } }), null);
  assert.equal(await sentRequestId({ cache: "force-cache" }), null);
  assert.equal(await sentRequestId({ next: { revalidate: 300 }, context: { requestId: undefined } }), null);
  assert.ok(await sentRequestId({}), "an uncached request keeps its id for tracing");
  assert.ok(await sentRequestId({ next: { revalidate: 0 } }));

  // Live + previous stay; older ones go, across more than one listing page and delete batch.
  const old = { live0000: { objects: 300, ageHours: 0 }, prev0000: { objects: 200, ageHours: 2 }, old10000: { objects: 20_000, ageHours: 5 }, old20000: { objects: 40, ageHours: 9 } };
  let run = await prune(old, "live0000");
  assert.deepEqual(run.left, { live0000: 300, prev0000: 200 }, run.output);
  assert.equal(run.code, 0);

  run = await prune(old, "live0000", ["--dry-run"]);
  assert.equal(run.left.old10000, 20_000, "a dry run deletes nothing");

  // After a rollback the live build is not the newest one.
  run = await prune({ live0000: { objects: 5, ageHours: 50 }, prev0000: { objects: 5, ageHours: 2 }, old10000: { objects: 5, ageHours: 60 } }, "live0000");
  assert.deepEqual(run.left, { live0000: 5, prev0000: 5 }, run.output);

  // A deploy filling its cache beside the prune, and builds that were live within the hour.
  run = await prune({ live0000: { objects: 5, ageHours: 0 }, next0000: { objects: 5, ageHours: 0.01 }, prev0000: { objects: 5, ageHours: 0.5 }, old10000: { objects: 5, ageHours: 3 } }, "live0000");
  assert.deepEqual(run.left, { live0000: 5, next0000: 5, prev0000: 5 }, run.output);

  // Unknown or unlisted live build: nothing is deleted, and CI shows the failure.
  for (const live of [null, "elsewhere"]) {
    run = await prune(old, live);
    assert.equal(run.left.old10000, 20_000, run.output);
    assert.equal(run.code, 1);
  }
  console.log("page-cache tests passed");
}

void main();
