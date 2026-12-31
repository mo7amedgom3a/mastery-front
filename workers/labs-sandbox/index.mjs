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
//
// Two kinds of code arrive at /run:
// - `html`: one inline document (the `custom_widget` block).
// - `files`: a surface (the `surface` block): index.html plus css, js and json files. The Worker
//   inlines the css and js that index.html links by name, adds the approved libraries the surface
//   names (libs.json, served from /lib/) and resolves `asset:<key>` to the lab's uploaded files.
// Both get the same `lab` object (the SDK) as the first script of the document.

import manifest from "./libs.json";

const MEDIA_ORIGIN = "https://static.emasteryacademy.com";
// A surface holds up to 500,000 characters; JSON inside a form field grows about three times.
const MAX_BODY_BYTES = 4_000_000;
const MAX_STATE_CHARS = 262_144;
const MAX_LIBS = 5;
const LIB_CACHE = "public, max-age=31536000, immutable";
const LIBS = new Map(manifest.libs.map((lib) => [lib.id, lib]));
const FILE_NAME = /^[a-z0-9][a-z0-9_-]{0,40}\.(?:html|css|js|json)$/;
const ASSET_REF = /asset:([A-Za-z0-9_-][A-Za-z0-9_./-]{0,199})/g;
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
    // Scripts: the code itself (inline) and the approved libraries. Nothing else on this host.
    `script-src 'unsafe-inline' ${self}/lib/`,
    "style-src 'unsafe-inline'",
    `img-src data: blob: ${MEDIA_ORIGIN}`,
    "font-src data:",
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
  // Workers are blocked by the CSP as well. Without the constructors, libraries that would start one
  // (confetti) draw on the page instead of waiting for a worker that never answers.
  for (const name of ["Worker", "SharedWorker"]) lock(window, name, undefined);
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
  const waiting = new Map();
  const streams = new Map();
  let state = INIT.state;
  let theme = INIT.theme;
  let port = null;
  let asked = 0;
  const post = (message) => { if (port) port.postMessage(message); else if (queue.length < 200) queue.push(message); };
  const fire = (name, detail) => (listeners[name] || []).forEach((fn) => { try { fn(detail); } catch (error) { console.error(error); } });
  // A request the page answers: the promise resolves with the run state after the server applied it.
  const ask = (message, onText) => new Promise((resolve) => {
    if (waiting.size >= 100) { resolve(state); return; }
    asked += 1;
    waiting.set(asked, resolve);
    // A live character's reply is handed on as it is written.
    if (typeof onText === "function") streams.set(asked, { text: "", fn: onText });
    post(Object.assign({ id: asked }, message));
  });
  const setState = (next) => {
    if (!next || typeof next !== "object") return;
    const had = Boolean(state && state.result);
    state = Object.freeze(Object.assign({ vars: {}, metrics: {}, history: {}, fired: {}, ai: {}, submissions: {}, page: null, result: null }, next));
    fire("state", state);
    // A result surface: the finished run arrives once, with the first state that carries it.
    if (state.result && !had) fire("result", state.result);
  };
  const receive = (data) => {
    if (!data || typeof data !== "object") return;
    if (data.type === "theme") {
      const root = document.documentElement.style;
      Object.entries(data.vars || {}).forEach(([key, value]) => { if (/^--[a-z][a-z0-9-]*$/.test(key)) root.setProperty(key, String(value)); });
      theme = data.theme === "dark" ? "dark" : "light";
      root.setProperty("color-scheme", theme);
      fire("theme", { theme });
    } else if (data.type === "state") {
      // \`state\`: the whole run state (surfaces). \`vars\` alone: a custom_widget block.
      setState(data.state || Object.assign({}, state, { vars: data.vars || {} }));
    } else if (data.type === "ai.delta" || data.type === "ai.reset") {
      const stream = streams.get(data.id);
      if (!stream) return;
      stream.text = data.type === "ai.reset" ? "" : (stream.text + String(data.text || "")).slice(0, 8000);
      try { stream.fn(stream.text); } catch (error) { console.error(error); }
    } else if (data.type === "result") {
      const done = waiting.get(data.id);
      if (!done) return;
      waiting.delete(data.id);
      streams.delete(data.id);
      if (data.state) setState(data.state);
      if (data.refused) fire("refused", { name: String(data.name || ""), reason: String(data.refused) });
      done(data.answer !== undefined ? data.answer : data.snapshot !== undefined ? data.snapshot : state);
    }
  };
  const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const assetsBase = INIT.assetsBase;
  window.lab = Object.freeze({
    version: 3,
    get state() { return state; },
    get vars() { return state.vars; },
    // The finished run (a surface with scope "result"); null everywhere else.
    get result() { return state.result || null; },
    props: INIT.props,
    locale: INIT.locale,
    dir: INIT.locale === "ar" ? "rtl" : "ltr",
    get theme() { return theme; },
    on(name, fn) { if (typeof fn === "function") (listeners[name] = listeners[name] || []).push(fn); },
    off(name, fn) { listeners[name] = (listeners[name] || []).filter((item) => item !== fn); },
    emit(name, payload) { return ask({ type: "emit", name: String(name), payload: payload || {} }); },
    next() { return ask({ type: "next" }); },
    finish() { return ask({ type: "finish" }); },
    stage: Object.freeze({ go(page) { return ask({ type: "go", page: String(page) }); } }),
    // Live characters of the scenario. send() resolves with { ok, reply, mode, turns, max_turns,
    // signals, moved, ended } or { ok: false, error, message }; onText gets the reply as it is written.
    ai: Object.freeze({
      send(persona, text, onText) { return ask({ type: "ai.send", persona: String(persona), text: String(text == null ? "" : text) }, onText); },
      history(persona) { return ask({ type: "ai.history", persona: String(persona) }); },
    }),
    // An open answer handed in for AI grading (a key of ai.submissions). Resolves with { ok, refused }.
    submit(key, value) { return ask({ type: "submit", key: String(key), value: typeof value === "string" ? value : JSON.stringify(value == null ? "" : value) }); },
    t(value) {
      if (value && typeof value === "object") return String(value[INIT.locale] ?? value.ar ?? value.en ?? "");
      return value == null ? "" : String(value);
    },
    format(value, kind, unit) {
      const amount = Number(value);
      if (value === null || value === "" || !Number.isFinite(amount)) return "—";
      if (kind === "duration") {
        const seconds = Math.max(0, Math.round(amount));
        return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
      }
      const text = number.format(amount);
      if (kind === "percent") return text + "%";
      return unit ? text + " " + unit : text;
    },
    asset(key) { return assetsBase && /^[A-Za-z0-9_-][A-Za-z0-9_.\/-]{0,199}$/.test(String(key)) && !String(key).includes("..") ? assetsBase + key : ""; },
    file(name) { const found = INIT.files[String(name)]; return found === undefined ? null : JSON.parse(JSON.stringify(found)); },
    save(snapshot) { post({ type: "save", snapshot }); },
    restore() { return ask({ type: "restore" }); },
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

/** A JSON value from the storefront, bounded: what the code reads as `lab.state`, `lab.props`. */
function bounded(value, fallback, limit = MAX_STATE_CHARS) {
  try {
    const text = JSON.stringify(value);
    return text && text.length <= limit ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}

function cleanState(doc) {
  const raw = doc.state && typeof doc.state === "object" && !Array.isArray(doc.state) ? doc.state : { vars: doc.vars };
  const part = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
  return bounded(
    {
      vars: part(raw.vars), metrics: part(raw.metrics), history: part(raw.history), fired: part(raw.fired),
      ai: part(raw.ai), submissions: part(raw.submissions),
      page: typeof raw.page === "string" ? raw.page.slice(0, 80) : null,
      result: raw.result && typeof raw.result === "object" && !Array.isArray(raw.result) ? raw.result : null,
    },
    { vars: {}, metrics: {}, history: {}, fired: {}, ai: {}, submissions: {}, page: null, result: null },
  );
}

/** The surface's own files, by name. Anything that is not a plain file name is dropped. */
function cleanFiles(raw) {
  const files = new Map();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return files;
  for (const [name, content] of Object.entries(raw).slice(0, 24)) {
    if (FILE_NAME.test(name) && typeof content === "string") files.set(name, content);
  }
  return files;
}

/** `asset:<key>` → the lab's uploaded file. Only on the media host; other bases resolve nothing. */
function assetsBaseOf(doc) {
  const base = typeof doc.assetsBase === "string" ? doc.assetsBase : "";
  return base.startsWith(`${MEDIA_ORIGIN}/`) && base.endsWith("/") && !base.includes("..") && !/[\s"'<>\\]/.test(base) ? base : "";
}

function withAssets(text, base) {
  return text.replace(ASSET_REF, (match, key) => (base && !key.includes("..") ? base + key : match));
}

/** Text safe inside an inline <script> or <style>: it cannot close the element it sits in. */
const inlineScript = (code) => code.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
const inlineStyle = (css) => css.replace(/<\/(style)/gi, "<\\/$1");

function localName(reference) {
  const name = String(reference ?? "").trim().replace(/^\.\//, "");
  return FILE_NAME.test(name) ? name : null;
}

/**
 * index.html with the css and js files it links by name written inline, in place and in order.
 * A link or script that names anything else is taken out: nothing else could load anyway.
 */
async function assemble(files, base) {
  const entry = withAssets(files.get("index.html") ?? "", base);
  return new HTMLRewriter()
    .on("link", {
      element: (element) => {
        const name = localName(element.getAttribute("href"));
        const sheet = /(?:^|\s)stylesheet(?:\s|$)/i.test(element.getAttribute("rel") ?? "");
        if (sheet && name?.endsWith(".css") && files.has(name)) {
          element.replace(`<style data-file="${attribute(name)}">${inlineStyle(withAssets(files.get(name), base))}</style>`, { html: true });
        } else {
          element.remove();
        }
      },
    })
    .on("script", {
      element: (element) => {
        const source = element.getAttribute("src");
        if (source === null) return;
        const name = localName(source);
        if (name?.endsWith(".js") && files.has(name)) {
          element.replace(`<script data-file="${attribute(name)}">${inlineScript(files.get(name))}</script>`, { html: true });
        } else {
          element.remove();
        }
      },
    })
    .transform(new Response(entry))
    .text();
}

// A path, not a full address: it resolves against the document's own URL, so it is right behind
// any proxy (under `wrangler dev` the Worker sees the upstream's host, not the browser's). The
// document cannot move its base: <base> is taken out and the CSP says `base-uri 'none'`.
function libraryTags(doc) {
  const ids = Array.isArray(doc.libs) ? doc.libs.filter((id) => typeof id === "string" && LIBS.has(id)) : [];
  return [...new Set(ids)]
    .slice(0, MAX_LIBS)
    .map((id) => {
      const lib = LIBS.get(id);
      return `<script${lib.load === "defer" ? " defer" : ""} src="/lib/${lib.id}@${lib.version}/${lib.file}"></script>`;
    })
    .join("");
}

async function runDocument(doc) {
  const locale = doc.locale === "en" ? "en" : "ar";
  const theme = doc.theme === "dark" ? "dark" : "light";
  const themeVars = Object.entries(doc.themeVars && typeof doc.themeVars === "object" ? doc.themeVars : {})
    .filter(([key, value]) => THEME_KEY.test(key) && typeof value === "string" && THEME_VALUE.test(value))
    .slice(0, 40);
  const rootVars = themeVars.map(([key, value]) => `${key}:${value}`).join(";");
  const files = cleanFiles(doc.files);
  const base = assetsBaseOf(doc);
  const data = {};
  for (const [name, content] of files) {
    if (!name.endsWith(".json")) continue;
    try {
      data[name] = JSON.parse(content);
    } catch {
      // A file that is not JSON reads as null in `lab.file()`; the save-time check reports it.
    }
  }
  const init = { state: cleanState(doc), props: bounded(doc.props ?? null, null, 40_000), files: data, assetsBase: base, locale, theme };
  const body = files.size ? await assemble(files, base) : String(doc.html ?? "");
  return `<!doctype html><html lang="${locale}" dir="${locale === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${attribute(String(doc.title ?? "").slice(0, 200))}</title>
<style>:root{${rootVars};--font:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;color-scheme:${theme}}html,body{margin:0}body{display:flow-root;background:var(--bg);color:var(--fg);font-family:var(--font)}</style>
<script>${bridgeScript(init)}</script>${files.size ? libraryTags(doc) : ""}</head><body>${body}</body></html>`;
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
  if (!doc || typeof doc !== "object") return text(400, "Bad request");
  const surface = doc.files && typeof doc.files === "object" && typeof doc.files["index.html"] === "string";
  if (!surface && typeof doc.html !== "string") return text(400, "Bad request");
  return new Response(await withoutFrames(await runDocument(doc)), {
    headers: commonHeaders({
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": runCsp(url, env),
    }),
  });
}

/**
 * An approved library, exactly as libs.json pins it. The page that loads it has an opaque origin, so
 * the response must say other origins may read it; the files are public libraries.
 */
async function library(request, url, env) {
  const match = /^\/lib\/([a-z0-9]+)@([0-9][0-9a-z.-]*)\/([A-Za-z0-9._-]+)$/.exec(url.pathname);
  const lib = match ? LIBS.get(match[1]) : null;
  if (!lib || lib.version !== match[2] || lib.file !== match[3] || !env.ASSETS) return text(404, "Not found");
  const found = await env.ASSETS.fetch(new Request(url, { method: request.method }));
  if (found.status !== 200) return text(404, "Not found");
  return new Response(found.body, {
    headers: commonHeaders({
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": LIB_CACHE,
      "cross-origin-resource-policy": "cross-origin",
      "access-control-allow-origin": "*",
    }),
  });
}

const worker = {
  /** @param {Request} request @param {{ PARENT_ORIGINS?: string, ASSETS?: { fetch: typeof fetch } }} env */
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
    if (url.pathname.startsWith("/lib/")) return library(request, url, env);
    if (url.pathname === "/host.js") {
      return new Response(hostScript(url, env), {
        headers: commonHeaders({ "content-type": "text/javascript; charset=utf-8", "cache-control": HOST_CACHE }),
      });
    }
    return text(404, "Not found");
  },
};

export default worker;
