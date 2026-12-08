"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";

import type { LiveBlock } from "../../../api";
import { useKit } from "./runtime";

const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https:; font-src data:; media-src data:";
const MIN_HEIGHT = 120;
const MAX_HEIGHT = 1400;
const EMIT_GAP_MS = 250;

type WidgetEvent = { name: string; next_page?: string };

const subscribeNothing = () => () => {};

function cleanPayload(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>).slice(0, 20)) {
    if (value === null || typeof value === "boolean") out[key.slice(0, 60)] = value;
    else if (typeof value === "number" && Number.isFinite(value)) out[key.slice(0, 60)] = value;
    else if (typeof value === "string") out[key.slice(0, 60)] = value.slice(0, 200);
  }
  return out;
}

function themeVars(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    "--bg": read("--surface", "#ffffff"),
    "--fg": read("--text", "#17161b"),
    "--muted": read("--text-muted", "#6b6a70"),
    "--accent": read("--accent", "#ff6555"),
    "--border": read("--line", "#e5e5e5"),
  };
}

/** The document served into the sandbox: CSP, theme variables, the `lab` bridge, then the author's code. */
function isDark(): boolean {
  const forced = document.documentElement.dataset.theme;
  return forced === "dark" || (forced !== "light" && Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches));
}

function buildDocument(html: string, token: string, vars: Record<string, unknown>, locale: string): string {
  const theme = themeVars();
  const dark = isDark();
  const bridge = `(() => {
  const TOKEN = ${JSON.stringify(token)};
  const listeners = {};
  let vars = ${JSON.stringify(vars)};
  let theme = ${JSON.stringify(dark ? "dark" : "light")};
  const post = (message) => window.parent.postMessage(Object.assign({ __lab: TOKEN }, message), "*");
  window.lab = Object.freeze({
    get vars() { return vars; },
    locale: ${JSON.stringify(locale)},
    get theme() { return theme; },
    on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    emit(name, payload) { post({ type: "emit", name: String(name), payload: payload || {} }); },
    next() { post({ type: "next" }); },
    resize(height) { post({ type: "resize", height: Number(height) }); },
  });
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data;
    if (!data || data.__lab !== TOKEN) return;
    if (data.type === "theme") {
      const root = document.documentElement.style;
      Object.entries(data.vars || {}).forEach(([key, value]) => { if (/^--[a-z]+$/.test(key)) root.setProperty(key, String(value)); });
      root.setProperty("color-scheme", data.theme === "dark" ? "dark" : "light");
      theme = data.theme === "dark" ? "dark" : "light";
      (listeners.theme || []).forEach((fn) => { try { fn({ theme }); } catch (error) { console.error(error); } });
      return;
    }
    if (data.type !== "state") return;
    vars = data.vars || {};
    (listeners.state || []).forEach((fn) => { try { fn({ vars }); } catch (error) { console.error(error); } });
  });
  // The body's own height: the root's scrollHeight never drops below the frame, so it could only grow.
  const report = () => post({ type: "resize", height: Math.ceil(document.body ? document.body.getBoundingClientRect().height : 0) });
  window.addEventListener("load", () => {
    report();
    if (window.ResizeObserver) new ResizeObserver(report).observe(document.body);
  });
})();`;
  const rootVars = Object.entries(theme).map(([key, value]) => `${key}:${value}`).join(";");
  return `<!doctype html><html lang="${locale}" dir="${locale === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>:root{${rootVars};color-scheme:${dark ? "dark" : "light"}}html,body{margin:0}body{display:flow-root;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}</style>
<script>${bridge}</script></head><body>${html}</body></html>`;
}

/**
 * The `custom_widget` block: author- or agent-written HTML/CSS/JS in `<iframe sandbox="allow-scripts">`
 * (no same-origin, so no cookies, storage or access to this page) with a CSP that blocks every
 * request. The widget talks only through the `lab` bridge; declared events go to the server, which
 * applies their effects and scoring. Undeclared events are ignored here and refused there.
 */
export function CustomWidgetBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Number(props.height ?? 420))));
  const [failed, setFailed] = useState(false);
  // The sandbox document reads the page theme, so it is built in the browser only.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  // Tags messages from this mount's frame; the frame's window is checked as well.
  const token = `lab${useId().replace(/[^\w]/g, "")}`;
  const exposeKey = ((props.expose as string[] | undefined) ?? []).join(",");
  const allVars = kit.state.vars;
  const vars = useMemo(() => {
    const expose = exposeKey ? exposeKey.split(",") : [];
    return expose.length ? Object.fromEntries(expose.map((key) => [key, allVars[key]])) : allVars;
  }, [allVars, exposeKey]);
  const events = useMemo(() => new Map(((props.events as WidgetEvent[] | undefined) ?? []).map((event) => [event.name, event])), [props.events]);
  // The document is built once per code change; later state arrives by postMessage.
  const [initialVars] = useState(vars);
  const html = String(props.html ?? "");
  const locale = kit.locale;
  const srcDoc = useMemo(
    () => (mounted ? buildDocument(html, token, initialVars, locale) : ""),
    [mounted, html, token, initialVars, locale],
  );
  const lastEmit = useRef(0);
  const kitRef = useRef(kit);
  useEffect(() => {
    kitRef.current = kit;
  });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const data = event.data as { __lab?: string; type?: string; name?: string; payload?: unknown; height?: number };
      if (!data || data.__lab !== token) return;
      if (data.type === "resize" && Number.isFinite(data.height)) {
        setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(Number(data.height)))));
      } else if (data.type === "emit" && data.name && events.has(data.name)) {
        const now = Date.now();
        if (now - lastEmit.current < EMIT_GAP_MS) return;
        lastEmit.current = now;
        kitRef.current.emit(block, data.name, cleanPayload(data.payload));
      } else if (data.type === "next") {
        kitRef.current.goTo("");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [token, events, block]);

  useEffect(() => {
    frame.current?.contentWindow?.postMessage({ __lab: token, type: "state", vars }, "*");
  }, [vars, token]);

  // Theme switches after load (the site toggle or the OS) are sent to the frame as new variables.
  useEffect(() => {
    const send = () => frame.current?.contentWindow?.postMessage({ __lab: token, type: "theme", vars: themeVars(), theme: isDark() ? "dark" : "light" }, "*");
    const observer = new MutationObserver(send);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    media?.addEventListener("change", send);
    return () => {
      observer.disconnect();
      media?.removeEventListener("change", send);
    };
  }, [token]);

  const title = kit.text(props.title);
  return (
    <figure className="m-0 overflow-hidden rounded-panel border border-line bg-surface text-fg">
      {title ? <figcaption className="border-b border-line px-4 py-2 text-sm font-semibold">{title}</figcaption> : null}
      {!mounted ? (
        <div className="grid place-items-center text-sm text-fg-muted" style={{ height }}>جارٍ التحميل…</div>
      ) : failed ? (
        <p className="m-0 p-4 text-sm leading-7 text-fg-muted">{kit.text(props.fallback) || "تعذر تشغيل هذه الواجهة."}</p>
      ) : (
        <iframe
          ref={frame}
          title={title || "واجهة تفاعلية"}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={srcDoc}
          onError={() => setFailed(true)}
          onLoad={() => frame.current?.contentWindow?.postMessage({ __lab: token, type: "state", vars }, "*")}
          className="block w-full border-0"
          style={{ height }}
        />
      )}
    </figure>
  );
}
