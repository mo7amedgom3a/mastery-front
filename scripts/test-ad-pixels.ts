import assert from "node:assert/strict";

import { DEFAULT_AD_PIXELS } from "../src/lib/ad-pixels/config";
import { inDollars } from "../src/lib/ad-pixels/money";

/**
 * What each ad platform is told, without a browser: a fake `window` records the calls that the real
 * vendor scripts would pick up. Run with `npm run test:ad-pixels`.
 */
assert.deepEqual(inDollars(14900, "USD"), { value: 149, currency: "USD" });
assert.deepEqual(inDollars(55875, "SAR", 149), { value: 149, currency: "USD" }, "the API's figure wins");
assert.deepEqual(inDollars(55875, "sar"), { value: 149, currency: "USD" }, "an older API: the peg");
assert.deepEqual(inDollars(54720, "AED"), { value: 149, currency: "USD" });
assert.deepEqual(inDollars(1000, "EUR"), { value: 10, currency: "EUR" }, "never euros labelled as dollars");

const storage = new Map<string, string>();
const scripts: string[] = [];
const fake = {
  location: { hostname: "localhost" },
  localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v) },
  requestIdleCallback: (run: () => void) => void setTimeout(run, 0),
};
const vendors = fake as unknown as {
  fbq: { queue: unknown[][] };
  snaptr: { queue: unknown[][] };
  ttq: unknown[][];
  twq: { queue: unknown[][] };
  dataLayer: ArrayLike<unknown>[];
};
Object.defineProperty(globalThis, "window", { value: fake, configurable: true });
Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Mozilla/5.0 Chrome/140" }, configurable: true });
Object.defineProperty(globalThis, "document", {
  value: { createElement: () => ({}), head: { appendChild: (script: { src: string }) => void scripts.push(script.src) } },
  configurable: true,
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

async function main() {
  const { configureAdPixels, sendAdEvent, sendPurchase } = await import("../src/lib/ad-pixels/events");
  const sale = { orderId: "order-1", money: { value: 149, currency: "USD" }, items: [{ id: "course-4", quantity: 1 }] };

  // A local run or a preview reports nothing, and doesn't use up the order's one report.
  configureAdPixels(DEFAULT_AD_PIXELS);
  sendPurchase(sale);
  await settle();
  assert.equal(scripts.length, 0);
  assert.equal(storage.size, 0);

  // On the live site, events sent before the pixels are configured are kept.
  fake.location.hostname = "emasteryacademy.com";
  sendPurchase(sale);
  configureAdPixels(DEFAULT_AD_PIXELS);
  await settle();
  assert.equal(scripts.length, 5);

  const last = () => ({
    meta: vendors.fbq.queue.at(-1),
    snapchat: vendors.snaptr.queue.at(-1),
    tiktok: vendors.ttq.at(-1),
    x: vendors.twq.queue.at(-1),
    google: [...Array.from(vendors.dataLayer.at(-1) ?? [])],
  });

  assert.deepEqual(last(), {
    meta: [
      "track",
      "Purchase",
      {
        value: 149,
        currency: "USD",
        content_type: "product",
        content_ids: ["course-4"],
        contents: [{ id: "course-4", quantity: 1 }],
        num_items: 1,
        order_id: "order-1",
      },
      { eventID: "order-1" },
    ],
    snapchat: [
      "track",
      "PURCHASE",
      { price: 149, currency: "USD", item_ids: ["course-4"], number_items: 1, transaction_id: "order-1", client_dedup_id: "order-1" },
    ],
    tiktok: [
      "track",
      "Purchase",
      { value: 149, currency: "USD", content_type: "product", contents: [{ content_id: "course-4", quantity: 1 }] },
      { event_id: "order-1" },
    ],
    x: [
      "event",
      "tw-o3m5r-okonh",
      { value: 149, currency: "USD", num_items: 1, contents: [{ content_id: "course-4", num_items: 1 }], conversion_id: "order-1" },
    ],
    google: [
      "event",
      "conversion",
      { send_to: "AW-16538750283/x-dCCPPhqqEdEMuapc49", value: 149, currency: "USD", transaction_id: "order-1" },
    ],
  });

  // A reload of the confirmation page, and a free enrolment, are not sales.
  const calls = vendors.fbq.queue.length;
  sendPurchase(sale);
  sendPurchase({ ...sale, orderId: "free-1", money: { value: 0, currency: "USD" } });
  assert.equal(vendors.fbq.queue.length, calls);

  sendAdEvent({ name: "add_to_cart", items: sale.items, money: sale.money });
  assert.deepEqual(last().meta?.slice(0, 2), ["track", "AddToCart"]);
  assert.deepEqual(last().snapchat?.slice(0, 2), ["track", "ADD_CART"]);
  assert.deepEqual(last().tiktok?.slice(0, 2), ["track", "AddToCart"]);
  assert.equal(last().x?.[1], "tw-o3m5r-rhhkr");
  assert.deepEqual(last().google[2], { send_to: "AW-16538750283/5N3BCLbqs6EdEMuapc49", value: 149, currency: "USD" });

  sendAdEvent({ name: "sign_up" });
  assert.deepEqual(last().meta, ["track", "CompleteRegistration"]);
  assert.deepEqual(last().snapchat, ["track", "SIGN_UP"]);
  assert.deepEqual(last().tiktok, ["track", "CompleteRegistration", {}]);
  assert.equal(last().x?.[1], "tw-o3m5r-rdw3z");

  const google = vendors.dataLayer.length;
  const x = vendors.twq.queue.length;
  sendAdEvent({ name: "checkout", items: [], money: sale.money });
  assert.deepEqual(last().meta, ["track", "InitiateCheckout", { value: 149, currency: "USD" }]);
  assert.deepEqual(last().snapchat, ["track", "START_CHECKOUT", { price: 149, currency: "USD" }]);
  assert.deepEqual(last().tiktok, ["track", "InitiateCheckout", { value: 149, currency: "USD" }]);
  assert.equal(vendors.dataLayer.length, google, "Google Ads has no checkout conversion");
  assert.equal(vendors.twq.queue.length, x, "X has no checkout event");

  console.log("ad pixels: events, USD values and one report per order: ok");
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
