// Labs sandbox Worker: the only place author- or agent-written lab UI (HTML/CSS/JS) runs.
//
//   storefront page ──iframe──▶ /host (our relay, a real origin that holds nothing)
//                                 └─iframe sandbox="allow-scripts"──▶ POST /run (the author's code)
//
// The storefront posts the code to /host; /host posts it to /run as a form, and /run answers with
// the document under an HTTP-header CSP. Why each part exists:
// - A host of its own: a mistake here can never reach a learner's session on the main site.
// - /run is sandboxed twice (the iframe attribute and the CSP `sandbox` directive): an opaque
//   origin, so no cookies, storage or access to any other page.
// - The CSP comes as a header on a real response, so it holds whatever the storefront's own policy
//   is. It allows no request except our own files and images from the media host: code cannot send
//   learner data anywhere.
// - /host's `frame-src` lists /run only, so the code cannot navigate its own frame to another site
//   (the one request a document can make that its own CSP does not cover).
// - /run answers a POST only when it comes from /host (the browser-set Origin header), so nobody can
//   make this host show their own HTML.
// The Worker keeps nothing: no storage, no cookies, no logs of the posted code.

const MEDIA_ORIGIN = "https://static.emasteryacademy.com";
const MAX_BODY_BYTES = 1_000_000;
const HOST_CACHE = "public, max-age=300";
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1)$/;
const THEME_KEY = /^--[a-z][a-z0-9-]{0,40}$/;
const THEME_VALUE = /^[#\w\s(),.%/+-]{1,120}$/;
const PERMISSIONS =
  "accelerometer=(), autoplay=(), camera=(), clipboard-read=(), display-capture=(), encrypted-media=(), " +
  "fullscreen=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), " +
  "picture-in-picture=(), publickey-credentials-get=(), screen-wake-lock=(), usb=(), xr-spatial-tracking=()";

/** The pages that may frame the sandbox: the storefront and the admin (its previews frame the storefront). */
function parentOrigins(env) {
  return String(env.PARENT_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter((origin) => /^https?:\/\/[\w.-]+(?::\d+)?$/.test(origin));
}

/** `frame-ancestors` sources. Under `wrangler dev` any local port may frame it. */
function ancestors(url, env) {
  const local = LOCAL_HOST.test(url.hostname) ? ["http://localhost:*", "http://127.0.0.1:*"] : [];
  return ["'self'", ...parentOrigins(env), ...local].join(" ");
}

function commonHeaders(extra) {
  return new Headers({
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "permissions-policy": PERMISSIONS,
    "cross-origin-resource-policy": "same-origin",
    "x-robots-tag": "noindex, nofollow",
    ...extra,
  });
}

function text(status, message) {
  return new Response(message, {
    status,
    headers: commonHeaders({ "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "content-security-policy": "default-src 'none'; sandbox" }),
  });
}

/** JSON safe inside an inline <script>: no `<`, so no `</script>` or `<!--` can end or hide the block. */
function scriptJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

function attribute(value) {
  return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// ── /host ────────────────────────────────────────────────────────────────────────────────────────

const HOST_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>lab</title>
<style>html,body{margin:0;height:100%;background:transparent;overflow:hidden}iframe{display:block;border:0;width:100%;height:100%}form{display:none}</style>
</head><body><script src="/host.js"></script></body></html>`;

/**
 * The relay. It waits for one `init` from an allowed parent, loads the code into a sandboxed frame
 * and hands that frame the parent's MessagePort; after that the page and the code talk directly.
 */
function hostScript(url, env) {
  return `(() => {
  "use strict";
  const PARENTS = ${scriptJson(parentOrigins(env))};
  const LOCAL = ${LOCAL_HOST.test(url.hostname)};
  const allowed = (origin) => PARENTS.includes(origin) || (LOCAL && /^http:\\/\\/(?:localhost|127\\.0\\.0\\.1)(?::\\d+)?$/.test(origin));
  if (window.parent === window) return;
  const scheme = location.hash === "#dark" ? "dark" : "light";
  document.documentElement.style.colorScheme = scheme;
  let inner = null;
  let port = null;
  let parentOrigin = null;
  let ready = false;
  let loads = 0;
  const tell = (message) => window.parent.postMessage(Object.assign({ __labHost: 1 }, message), parentOrigin || "*");
  const stop = (reason) => {
    if (inner) inner.remove();
    inner = null;
    tell({ type: "dead", reason });
  };
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (event.source === window.parent) {
      if (inner || !allowed(event.origin)) return;
      if (!data || data.__labHost !== 1 || data.type !== "init" || !event.ports[0]) return;
      if (!data.doc || typeof data.doc !== "object") return;
      parentOrigin = event.origin;
      port = event.ports[0];
      inner = document.createElement("iframe");
      inner.name = "lab-surface";
      inner.title = String(data.doc.title || "").slice(0, 200);
      inner.setAttribute("sandbox", "allow-scripts");
      // One load is the code itself. Another means the frame went somewhere else: frame-src blocks
      // that, and this ends the surface as well.
      inner.addEventListener("load", () => {
        if (!ready) return;
        loads += 1;
        if (loads > 1) stop("navigated");
      });
      document.body.appendChild(inner);
      const form = document.createElement("form");
      form.rel = "noreferrer";
      form.method = "post";
      form.action = "/run";
      form.target = "lab-surface";
      const field = document.createElement("input");
      field.type = "hidden";
      field.name = "doc";
      field.value = JSON.stringify(data.doc);
      form.appendChild(field);
      document.body.appendChild(form);
      form.submit();
      form.remove();
      return;
    }
    if (!inner || event.source !== inner.contentWindow || ready) return;
    if (!data || data.__labRun !== 1 || data.type !== "ready" || !port) return;
    ready = true;
    // The frame's origin is opaque, so "*" is the only target; the message goes to that window only.
    inner.contentWindow.postMessage({ __labRun: 1, type: "port" }, "*", [port]);
    port = null;
  });
  window.parent.postMessage({ __labHost: 1, type: "ready" }, "*");
})();`;
}

function hostCsp(url, env) {
  return [
    "default-src 'none'",
    `script-src ${url.origin}/host.js`,
    "style-src 'unsafe-inline'",
    `frame-src ${url.origin}/run`,
    `form-action ${url.origin}/run`,
    "base-uri 'none'",
    "object-src 'none'",
    `frame-ancestors ${ancestors(url, env)}`,
  ].join("; ");
}

// ── /run ─────────────────────────────────────────────────────────────────────────────────────────

/** What the code may load: our own files and images/media from the media host. Nothing else. */
function runCsp(url, env) {
  const self = url.origin;
  return [
    "default-src 'none'",
    `script-src 'unsafe-inline' ${self}`,
    `style-src 'unsafe-inline' ${self}`,
    `img-src data: blob: ${self} ${MEDIA_ORIGIN}`,
    `font-src data: ${self}`,
    `media-src data: blob: ${MEDIA_ORIGIN}`,
    "connect-src 'none'",
    "frame-src 'none'",
    "child-src 'none'",
    "worker-src 'none'",
    "manifest-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "sandbox allow-scripts",
    `frame-ancestors ${ancestors(url, env)}`,
  ].join("; ");
}

/** The `lab` bridge, first script of the document. It reaches the storefront through one MessagePort. */
function bridgeScript(init) {
  return `(() => {
  "use strict";
  const INIT = ${scriptJson(init)};
  // ── What the CSP cannot stop ──
  // WebRTC is not a fetch, so no CSP covers it (browsers do not know the \`webrtc\` directive yet): a
  // STUN or TURN server the code names would get packets, and a TURN username can carry data. So this
  // page has no WebRTC, and no child frame either: a child is a fresh page with its own WebRTC, and
  // the code could not be stopped inside it (it is another origin). Every way to make one is closed
  // below, with the browser's own functions saved first so that the code cannot swap them.
  const apply = Reflect.apply;
  const define = Object.defineProperty;
  const getter = (proto, name) => Object.getOwnPropertyDescriptor(proto, name).get;
  const lock = (target, name, value) => { try { define(target, name, { value, writable: false, configurable: false }); } catch (error) { try { delete target[name]; } catch (ignored) {} } };
  for (const name of Object.getOwnPropertyNames(window)) {
    if (name.startsWith("RTC") || name.startsWith("webkitRTC") || name.startsWith("mozRTC")) lock(window, name, undefined);
  }
  const FRAMES = "iframe,frame,frameset,object,embed,portal,fencedframe";
  const findInDocument = Document.prototype.querySelectorAll;
  const findInFragment = DocumentFragment.prototype.querySelectorAll;
  const listLength = getter(NodeList.prototype, "length");
  const parentOf = getter(Node.prototype, "parentNode");
  const removeChild = Node.prototype.removeChild;
  const observe = MutationObserver.prototype.observe;
  const Observer = MutationObserver;
  // A frame's page loads in a later task; this runs before it, as soon as the code that added the
  // frame returns. A frame that is taken out never loads.
  const clear = (root, find) => {
    const found = apply(find, root, [FRAMES]);
    for (let index = apply(listLength, found, []) - 1; index >= 0; index -= 1) {
      const parent = apply(parentOf, found[index], []);
      if (parent) apply(removeChild, parent, [found[index]]);
    }
  };
  const watch = (root, find) => {
    clear(root, find);
    apply(observe, new Observer(() => clear(root, find)), [root, { childList: true, subtree: true }]);
  };
  watch(document, findInDocument);
  // Shadow trees are not seen from the document: each one the code makes is watched as well, and the
  // ways to make one from markup (where it could be closed, so out of reach) are taken away.
  const attachShadow = Element.prototype.attachShadow;
  lock(Element.prototype, "attachShadow", function attachShadow(init) {
    const root = apply(attachShadow, this, [init]);
    watch(root, findInFragment);
    return root;
  });
  lock(Element.prototype, "setHTMLUnsafe", undefined);
  lock(ShadowRoot.prototype, "setHTMLUnsafe", undefined);
  lock(Document, "parseHTMLUnsafe", undefined);
  const lower = String.prototype.toLowerCase;
  const indexOf = String.prototype.indexOf;
  const text = String;
  for (const name of ["write", "writeln"]) {
    const original = Document.prototype[name];
    lock(Document.prototype, name, function (...parts) {
      for (let index = 0; index < parts.length; index += 1) {
        if (apply(indexOf, apply(lower, text(parts[index]), []), ["shadowroot"]) !== -1) throw new TypeError("Shadow roots from markup are not available in a lab surface.");
      }
      return apply(original, this, parts);
    });
  }
  const open = Document.prototype.open;
  lock(Document.prototype, "open", function (...args) {
    const result = apply(open, this, args);
    if (this === document) watch(document, findInDocument);
    return result;
  });
  // /host is on this document's own host. (The origin itself is opaque: location still tells the URL's.)
  const HOST = location.origin;
  const listeners = {};
  const queue = [];
  let vars = INIT.vars;
  let theme = INIT.theme;
  let port = null;
  const post = (message) => { if (port) port.postMessage(message); else if (queue.length < 200) queue.push(message); };
  const fire = (name, detail) => (listeners[name] || []).forEach((fn) => { try { fn(detail); } catch (error) { console.error(error); } });
  const receive = (data) => {
    if (!data || typeof data !== "object") return;
    if (data.type === "theme") {
      const root = document.documentElement.style;
      Object.entries(data.vars || {}).forEach(([key, value]) => { if (/^--[a-z][a-z0-9-]*$/.test(key)) root.setProperty(key, String(value)); });
      theme = data.theme === "dark" ? "dark" : "light";
      root.setProperty("color-scheme", theme);
      fire("theme", { theme });
    } else if (data.type === "state") {
      vars = data.vars || {};
      fire("state", { vars });
    }
  };
  window.lab = Object.freeze({
    get vars() { return vars; },
    locale: INIT.locale,
    get theme() { return theme; },
    on(name, fn) { if (typeof fn === "function") (listeners[name] = listeners[name] || []).push(fn); },
    emit(name, payload) { post({ type: "emit", name: String(name), payload: payload || {} }); },
    next() { post({ type: "next" }); },
    resize(height) { post({ type: "resize", height: Number(height) }); },
  });
  const onMessage = (event) => {
    if (event.source !== window.parent || port) return;
    const data = event.data;
    if (!data || data.__labRun !== 1 || data.type !== "port" || !event.ports[0]) return;
    window.removeEventListener("message", onMessage);
    port = event.ports[0];
    port.onmessage = (message) => receive(message.data);
    queue.splice(0).forEach((message) => port.postMessage(message));
  };
  window.addEventListener("message", onMessage);
  window.parent.postMessage({ __labRun: 1, type: "ready" }, HOST);
  // The body's own height: the root's scrollHeight never drops below the frame, so it could only grow.
  const report = () => post({ type: "resize", height: Math.ceil(document.body ? document.body.getBoundingClientRect().height : 0) });
  window.addEventListener("load", () => {
    report();
    if (window.ResizeObserver) new ResizeObserver(report).observe(document.body);
  });
})();`;
}

function cleanVars(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw).slice(0, 64)) {
    if (value === null || typeof value === "boolean" || typeof value === "string" || (typeof value === "number" && Number.isFinite(value))) {
      out[String(key).slice(0, 80)] = value;
    }
  }
  return out;
}

function runDocument(doc) {
  const locale = doc.locale === "en" ? "en" : "ar";
  const theme = doc.theme === "dark" ? "dark" : "light";
  const themeVars = Object.entries(doc.themeVars && typeof doc.themeVars === "object" ? doc.themeVars : {})
    .filter(([key, value]) => THEME_KEY.test(key) && typeof value === "string" && THEME_VALUE.test(value))
    .slice(0, 40);
  const rootVars = themeVars.map(([key, value]) => `${key}:${value}`).join(";");
  const init = { vars: cleanVars(doc.vars), locale, theme };
  return `<!doctype html><html lang="${locale}" dir="${locale === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${attribute(String(doc.title ?? "").slice(0, 200))}</title>
<style>:root{${rootVars};color-scheme:${theme}}html,body{margin:0}body{display:flow-root;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}</style>
<script>${bridgeScript(init)}</script></head><body>${String(doc.html ?? "")}</body></html>`;
}

/**
 * The same rule, on the way out: no frames and no shadow roots from markup in what the code ships.
 * (The guard in the page handles what the code builds later.)
 */
function withoutFrames(html) {
  return new HTMLRewriter()
    .on("iframe, frame, frameset, object, embed, portal, fencedframe, base", { element: (element) => element.remove() })
    .on("template", {
      element: (element) => {
        element.removeAttribute("shadowrootmode");
        element.removeAttribute("shadowroot");
      },
    })
    .on("meta", {
      element: (element) => {
        if (element.hasAttribute("http-equiv")) element.remove();
      },
    })
    .transform(new Response(html))
    .text();
}

async function run(request, url, env) {
  // Only /host's form may post here, into a frame. The browser sets these headers and a page cannot
  // change them: Sec-Fetch-* where the browser has them, the Origin header otherwise.
  const site = request.headers.get("sec-fetch-site");
  if (site) {
    if (site !== "same-origin" || request.headers.get("sec-fetch-dest") !== "iframe") return text(403, "Forbidden");
  } else if (request.headers.get("origin") !== url.origin) {
    return text(403, "Forbidden");
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return text(413, "Too large");
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY_BYTES) return text(413, "Too large");
  let doc;
  try {
    doc = JSON.parse(new URLSearchParams(new TextDecoder().decode(body)).get("doc") ?? "");
  } catch {
    return text(400, "Bad request");
  }
  if (!doc || typeof doc !== "object" || typeof doc.html !== "string") return text(400, "Bad request");
  return new Response(await withoutFrames(runDocument(doc)), {
    headers: commonHeaders({
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": runCsp(url, env),
    }),
  });
}

const worker = {
  /** @param {Request} request @param {{ PARENT_ORIGINS?: string }} env */
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/run") {
      return request.method === "POST" ? run(request, url, env) : text(405, "Method not allowed");
    }
    if (request.method !== "GET" && request.method !== "HEAD") return text(405, "Method not allowed");
    if (url.pathname === "/host") {
      // `same-origin`: the post to /run carries this host as its Origin; nothing goes to other hosts.
      return new Response(HOST_HTML, {
        headers: commonHeaders({ "content-type": "text/html; charset=utf-8", "cache-control": HOST_CACHE, "content-security-policy": hostCsp(url, env), "referrer-policy": "same-origin" }),
      });
    }
    if (url.pathname === "/host.js") {
      return new Response(hostScript(url, env), {
        headers: commonHeaders({ "content-type": "text/javascript; charset=utf-8", "cache-control": HOST_CACHE }),
      });
    }
    return text(404, "Not found");
  },
};

export default worker;
