import assert from "node:assert/strict";

import { checkoutEvent } from "../src/lib/observability/behavior";
import { cleanException, cleanText } from "../src/lib/observability/clean-exception";

/** Payment event names and what an error report may carry. Run with `npm run test:tracking`. */
const settled = (status: string) => checkoutEvent("payment_settled", { status });
assert.equal(settled("succeeded"), "payment_completed", "the API's word for a paid order");
assert.equal(settled("paid"), "payment_completed");
assert.equal(settled("failed"), "payment_failed");
assert.equal(settled("cancelled"), "payment_cancelled");
assert.equal(settled("partially_refunded"), "order_viewed");

const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.abc-DEF";
assert.equal(cleanText(`bad token ${jwt}`), "bad token [hidden]");
assert.equal(cleanText("GET https://x.test/reset?token=abc failed for a.b@c.com"), "GET https://x.test/reset failed for [email]");
assert.equal(cleanText("x is not a function"), "x is not a function");

const view = { event: "$pageview", properties: { $current_url: "https://x.test/?utm_source=a" } };
assert.equal(cleanException(view), view, "only errors are changed: campaigns are read from page views");
assert.equal(cleanException(null), null);
const cleaned = cleanException({
  event: "$exception",
  properties: { $current_url: "https://x.test/auth?code=1#t", $exception_list: [{ type: "Error", value: "a@b.co failed" }], $session_id: "s1" },
});
assert.deepEqual(cleaned?.properties, {
  $current_url: "https://x.test/auth",
  $exception_list: [{ type: "Error", value: "[email] failed" }],
  $session_id: "s1",
});
console.log("tracking: ok");
