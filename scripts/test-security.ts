import assert from "node:assert/strict";

import { safeNextPath } from "../src/features/auth/model/next-path";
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
for (const value of ["/", "/students", "/courses/python?ref=x#top"]) {
  assert.equal(safeNextPath(value), value);
}
assert.equal(safeNextPath(["/students", "/evil"]), "/students");

console.log("storefront JSON-LD/redirect sanitization: ok");
