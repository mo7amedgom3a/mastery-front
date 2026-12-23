import type { AdPixel } from "./config";
import type { Money } from "./money";

/**
 * Sends the storefront's marketing events to the ad platforms' pixels. The platforms' scripts are
 * loaded once the browser is idle, or at once when there is a conversion to report. Like all
 * tracking here it is best-effort: a blocked or broken pixel never affects the visitor or the others.
 */
export type AdItem = { id: string; quantity: number };

export type AdEvent =
  | { name: "page_view" }
  | { name: "view_content"; id: string }
  | { name: "sign_up" }
  | { name: "add_to_cart"; items: AdItem[]; money?: Money }
  | { name: "checkout"; items: AdItem[]; money: Money }
  | { name: "purchase"; items: AdItem[]; money: Money; orderId: string };

/** Only the live site reports: a local run or a preview must never add sales to the ad accounts. */
const LIVE_HOSTS = new Set(["emasteryacademy.com", "www.emasteryacademy.com"]);
const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|lighthouse|headless|prerender/i;

const PURCHASE_KEY = "ma-ad-purchase:";

let pixels: AdPixel[] | undefined;
let vendors: typeof import("./vendors").VENDORS | undefined;
let loading = false;
/** Events reported before the pixels are known, or before the adapters are loaded. */
let queue: AdEvent[] = [];

const allowed = () =>
  typeof window !== "undefined" && LIVE_HOSTS.has(window.location.hostname) && !BOTS.test(navigator.userAgent);

/** Called once by `<AdPixels>` with what the admin set up. */
export function configureAdPixels(config: AdPixel[]): void {
  if (pixels || !allowed()) return;
  pixels = config;
  if (pixels.length === 0) queue = [];
  else if (queue.length > 0) load(queue.some((event) => event.name !== "page_view" && event.name !== "view_content"));
}

export function sendAdEvent(event: AdEvent): void {
  if (!allowed() || pixels?.length === 0) return;
  if (vendors) return dispatch(event);
  queue.push(event);
  if (pixels) load(event.name !== "page_view" && event.name !== "view_content");
}

/**
 * A paid order, reported once per browser: reloading the confirmation page must not count the sale
 * twice. The order id also goes with the event, so the platforms drop a repeat from anywhere else.
 */
export function sendPurchase(purchase: Omit<Extract<AdEvent, { name: "purchase" }>, "name">): void {
  if (!allowed() || purchase.money.value <= 0) return;
  const key = PURCHASE_KEY + purchase.orderId;
  try {
    if (window.localStorage.getItem(key)) return;
    window.localStorage.setItem(key, "1");
  } catch {
    // Blocked storage: the platforms' own check on the order id is what is left.
  }
  sendAdEvent({ name: "purchase", ...purchase });
}

function load(now: boolean): void {
  if (now) return start();
  if ("requestIdleCallback" in window) window.requestIdleCallback(start, { timeout: 4000 });
  else setTimeout(start, 2000);
}

function start(): void {
  if (loading) return;
  loading = true;
  import("./vendors")
    .then(({ VENDORS }) => {
      for (const pixel of pixels ?? []) safely(() => VENDORS[pixel.platform]?.install(pixel));
      vendors = VENDORS;
      const pending = queue;
      queue = [];
      pending.forEach(dispatch);
    })
    .catch(() => {
      loading = false; // the next event tries again
    });
}

function dispatch(event: AdEvent): void {
  for (const pixel of pixels ?? []) safely(() => vendors?.[pixel.platform]?.send(event, pixel));
}

function safely(action: () => void): void {
  try {
    action();
  } catch {
    // Tracking failures are never surfaced to the visitor.
  }
}
