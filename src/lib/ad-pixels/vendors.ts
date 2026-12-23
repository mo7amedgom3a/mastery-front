import type { AdPixel, AdPlatform } from "./config";
import type { AdEvent } from "./events";

/**
 * One adapter per ad platform: `install` is the platform's own base snippet (a queueing stub, so
 * calls made before its script arrives are kept), `send` maps our events to its names.
 */
type Vendor = {
  install: (pixel: AdPixel) => void;
  send: (event: AdEvent, pixel: AdPixel) => void;
};

/* eslint-disable @typescript-eslint/no-explicit-any -- the platforms' globals are untyped */
const page = () => window as any;

function loadScript(src: string): void {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

/** The stub shape Meta, Snapchat and X share: hand over to the loaded script, else queue. */
function queueingStub(handler: string): any {
  const stub: any = (...args: unknown[]) => {
    if (stub[handler]) stub[handler](...args);
    else stub.queue.push(args);
  };
  stub.queue = [];
  return stub;
}

const ids = (event: { items: { id: string; quantity: number }[] }) => event.items.map((item) => item.id);
const count = (event: { items: { quantity: number }[] }) => event.items.reduce((sum, item) => sum + item.quantity, 0);

const meta: Vendor = {
  install: ({ pixel_id }) => {
    const fbq = queueingStub("callMethod");
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    // We send page views ourselves (public pages only), and no button texts or page metadata.
    fbq.disablePushState = true;
    page().fbq = page()._fbq = fbq;
    fbq("set", "autoConfig", false, pixel_id);
    fbq("init", pixel_id);
    loadScript("https://connect.facebook.net/en_US/fbevents.js");
  },
  send: (event) => {
    const { fbq } = page();
    switch (event.name) {
      case "page_view":
        return fbq("track", "PageView");
      case "sign_up":
        return fbq("track", "CompleteRegistration");
      case "view_content":
        return fbq("track", "ViewContent", { content_ids: [event.id], content_type: "product" });
      default: {
        const name = { add_to_cart: "AddToCart", checkout: "InitiateCheckout", purchase: "Purchase" }[event.name];
        const data = {
          ...event.money,
          ...(event.items.length
            ? { content_type: "product", content_ids: ids(event), contents: event.items, num_items: count(event) }
            : {}),
        };
        return event.name === "purchase"
          ? fbq("track", name, { ...data, order_id: event.orderId }, { eventID: event.orderId })
          : fbq("track", name, data);
      }
    }
  },
};

const snapchat: Vendor = {
  install: ({ pixel_id }) => {
    page().snaptr = queueingStub("handleRequest");
    page().snaptr("init", pixel_id);
    loadScript("https://sc-static.net/scevent.min.js");
  },
  send: (event) => {
    const { snaptr } = page();
    switch (event.name) {
      case "page_view":
        return snaptr("track", "PAGE_VIEW");
      case "sign_up":
        return snaptr("track", "SIGN_UP");
      case "view_content":
        return snaptr("track", "VIEW_CONTENT", { item_ids: [event.id] });
      default: {
        const name = { add_to_cart: "ADD_CART", checkout: "START_CHECKOUT", purchase: "PURCHASE" }[event.name];
        return snaptr("track", name, {
          ...(event.money ? { price: event.money.value, currency: event.money.currency } : {}),
          ...(event.items.length ? { item_ids: ids(event), number_items: count(event) } : {}),
          ...(event.name === "purchase" ? { transaction_id: event.orderId, client_dedup_id: event.orderId } : {}),
        });
      }
    }
  },
};

const TIKTOK_METHODS = [
  "page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group",
  "enableCookie", "disableCookie", "holdConsent", "revokeConsent", "grantConsent",
];

const tiktok: Vendor = {
  install: ({ pixel_id }) => {
    const src = "https://analytics.tiktok.com/i18n/pixel/events.js";
    const defer = (target: any) => {
      for (const method of TIKTOK_METHODS) target[method] = (...args: unknown[]) => void target.push([method, ...args]);
      return target;
    };
    const ttq = defer([]);
    ttq.methods = TIKTOK_METHODS;
    ttq.setAndDefer = (target: any, method: string) => {
      target[method] = (...args: unknown[]) => void target.push([method, ...args]);
    };
    ttq.instance = (id: string) => defer(ttq._i[id] ?? []);
    const instance: any = [];
    instance._u = src;
    ttq._i = { [pixel_id]: instance };
    ttq._t = { [pixel_id]: Date.now() };
    ttq._o = { [pixel_id]: {} };
    page().TiktokAnalyticsObject = "ttq";
    page().ttq = ttq;
    loadScript(`${src}?sdkid=${encodeURIComponent(pixel_id)}&lib=ttq`);
  },
  send: (event) => {
    const { ttq } = page();
    switch (event.name) {
      case "page_view":
        return ttq.page();
      case "sign_up":
        return ttq.track("CompleteRegistration", {});
      case "view_content":
        return ttq.track("ViewContent", { content_id: event.id, content_type: "product" });
      default: {
        const name = { add_to_cart: "AddToCart", checkout: "InitiateCheckout", purchase: "Purchase" }[event.name];
        const data = {
          ...event.money,
          ...(event.items.length
            ? {
                content_type: "product",
                contents: event.items.map((item) => ({ content_id: item.id, quantity: item.quantity })),
              }
            : {}),
        };
        return event.name === "purchase" ? ttq.track(name, data, { event_id: event.orderId }) : ttq.track(name, data);
      }
    }
  },
};

const x: Vendor = {
  install: ({ pixel_id }) => {
    const twq = queueingStub("exe");
    twq.version = "1.1";
    page().twq = twq;
    twq("config", pixel_id); // also reports the page view
    loadScript("https://static.ads-twitter.com/uwt.js");
  },
  send: (event, { events = {} }) => {
    const id = events[event.name];
    if (!id) return;
    page().twq("event", id, {
      ...("money" in event ? event.money : {}),
      ...("items" in event && event.items.length
        ? {
            num_items: count(event),
            contents: event.items.map((item) => ({ content_id: item.id, num_items: item.quantity })),
          }
        : {}),
      ...(event.name === "purchase" ? { conversion_id: event.orderId } : {}),
    });
  },
};

const googleAds: Vendor = {
  install: ({ pixel_id }) => {
    const dataLayer = (page().dataLayer ??= []);
    // gtag.js only understands an `arguments` object, not an array.
    page().gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      dataLayer.push(arguments);
    };
    page().gtag("js", new Date());
    page().gtag("config", pixel_id, { send_page_view: false });
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(pixel_id)}`);
  },
  send: (event, { pixel_id, events = {} }) => {
    const { gtag } = page();
    if (event.name === "page_view") return gtag("event", "page_view", { send_to: pixel_id });
    const label = events[event.name];
    if (!label) return;
    gtag("event", "conversion", {
      send_to: `${pixel_id}/${label}`,
      ...("money" in event ? event.money : {}),
      ...(event.name === "purchase" ? { transaction_id: event.orderId } : {}),
    });
  },
};

export const VENDORS: Record<AdPlatform, Vendor> = { meta, snapchat, tiktok, x, google_ads: googleAds };
