import assert from "node:assert/strict";

import { safeNextPath } from "../src/features/auth/model/next-path";
import { allowedLiveKitUrl } from "../src/features/consultation-recorder/livekit-url";
import { hostedVideoUrl } from "../src/lib/hosted-video";
import { safeHref } from "../src/lib/safe-href";
import { proxyIngest } from "../src/lib/observability/ingest-proxy";
import { serializeJsonLd } from "../src/lib/seo/json-ld";

const hostile = {
  name: '</script><script>window.__xss = 1</script>',
  url: "https://example.test/</script>?x=<img src=x onerror=alert(1)>",
};
const serialized = serializeJsonLd(hostile);
assert.ok(!serialized.includes("</script>"), "JSON-LD must not close the script element");
assert.ok(serialized.includes("\\u003c/script>"));
assert.equal(JSON.parse(serialized).name, hostile.name);

for (const value of [
  "//evil.example",
  "/\\evil.example",
  "https://evil.example",
  "/\r\nSet-Cookie: x=1",
  "/\u0000evil",
  "/login",
  "/register?next=/",
]) {
  assert.equal(safeNextPath(value), "/", `unsafe next value: ${JSON.stringify(value)}`);
}
for (const value of ["/", "/students/orders/5", "/courses/python?ref=x#top"]) {
  assert.equal(safeNextPath(value), value);
}
assert.equal(safeNextPath(["/students/orders/5", "/evil"]), "/students/orders/5");
// Dashboard homes land on the home page (next-path.ts).
assert.equal(safeNextPath("/students"), "/");

console.log("storefront JSON-LD/redirect sanitization: ok");

// Uploaded product videos: only files under our media host's catalog folder play in our own player.
const media = "https://static.emasteryacademy.com/catalog/assets/b2c-1/intro.mp4";
assert.equal(hostedVideoUrl(` ${media}?v=1#t=5 `), media);
for (const value of [
  null,
  "",
  "0f8fad5b-d9cb-469f-a165-70867728950e",
  "https://evil.example/catalog/assets/b2c-1/intro.mp4",
  "https://static.emasteryacademy.com.evil.example/catalog/assets/intro.mp4",
  "http://static.emasteryacademy.com/catalog/assets/b2c-1/intro.mp4",
  "https://static.emasteryacademy.com/catalog/assets/b2c-1/page.html",
  "https://static.emasteryacademy.com/blog/intro.mp4",
  "https://www.youtube.com/watch?v=EpNJoMbFju4",
]) {
  assert.equal(hostedVideoUrl(value), null, `not one of our videos: ${value}`);
}
console.log("uploaded videos play from our media host only: ok");

// SEC-55: one link check for author content.
for (const value of [
  "/\\evil.example",
  "//evil.example",
  "javascript:alert(1)",
  " JaVaScRiPt:alert(1)",
  "/\tjavascript:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "http://example.com",
  "https:evil.example",
  "https:///evil.example",
  "https://user:pass@evil.example",
  "courses/x",
  "",
  undefined,
]) {
  assert.equal(safeHref(value), null, `unsafe href: ${JSON.stringify(value)}`);
}
for (const value of ["/", "/courses/x?y=1#z", "#top", "https://example.com/a", "mailto:hello@example.com"]) {
  assert.equal(safeHref(value), value);
}
assert.equal(safeHref("  https://example.com  "), "https://example.com");
console.log("safeHref: ok");

// SEC-51: the recorder joins only an allow-listed LiveKit server.
assert.equal(allowedLiveKitUrl("wss://mastery.livekit.cloud", ""), "wss://mastery.livekit.cloud");
assert.equal(allowedLiveKitUrl("wss://evil.example", ""), null);
assert.equal(allowedLiveKitUrl("wss://mastery.livekit.cloud.evil.example", ""), null);
assert.equal(allowedLiveKitUrl("https://mastery.livekit.cloud", ""), null);
assert.equal(allowedLiveKitUrl("wss://other.livekit.cloud", "wss://mastery.livekit.cloud"), null);
assert.equal(allowedLiveKitUrl("wss://lk.internal:7880/", "wss://lk.internal:7880"), "wss://lk.internal:7880");
console.log("recorder LiveKit allow-list: ok");

// SEC-16: the /ingest proxy forwards no cookies or credentials either way.
void (async () => {
  const hosts = { api: "https://eu.i.posthog.com", assets: "https://eu-assets.i.posthog.com" };
  const seen: Array<{ url: string; init: RequestInit }> = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    return new Response("{}", {
      status: 200,
      headers: { "content-type": "application/json", "set-cookie": "ph=1; Path=/", "x-other": "1" },
    });
  }) as unknown as typeof fetch;
  const request = new Request("https://emasteryacademy.com/ingest/e/?ip=0&compression=gzip-js", {
    method: "POST",
    body: "payload",
    headers: {
      cookie: "mastery_session=secret; refreshToken=lms",
      authorization: "Bearer secret",
      "content-type": "text/plain",
      "user-agent": "test-agent",
      "cf-connecting-ip": "203.0.113.7",
    },
  });
  const response = await proxyIngest(request, hosts, fakeFetch);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("set-cookie"), null, "no cookie may come back from PostHog");
  assert.equal(response.headers.get("x-other"), null);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "https://eu.i.posthog.com/e/?ip=0&compression=gzip-js");
  const sent = new Headers(seen[0].init.headers);
  assert.equal(sent.get("cookie"), null, "cookies must never reach PostHog");
  assert.equal(sent.get("authorization"), null);
  assert.equal(sent.get("content-type"), "text/plain");
  assert.equal(sent.get("user-agent"), "test-agent");
  assert.equal(sent.get("x-forwarded-for"), "203.0.113.7");
  assert.deepEqual([...sent.keys()].sort(), ["content-type", "user-agent", "x-forwarded-for"]);

  await proxyIngest(new Request("https://emasteryacademy.com/ingest/static/recorder.js?v=1"), hosts, fakeFetch);
  assert.equal(seen[1].url, "https://eu-assets.i.posthog.com/static/recorder.js?v=1");

  for (const [path, method] of [
    ["/ingest/api/projects/1/", "GET"],
    ["/ingest/../admin", "GET"],
    ["/ingest/static/../e/", "GET"],
    ["/ingest/e/", "GET"],
    ["/ingest/decide/", "DELETE"],
  ] as const) {
    const blocked = await proxyIngest(new Request(`https://emasteryacademy.com${path}`, { method }), hosts, fakeFetch);
    assert.equal(blocked.status, 404, `${method} ${path} must not be proxied`);
  }
  assert.equal(seen.length, 2);
  console.log("ingest proxy drops cookies and unknown paths: ok");
})().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
