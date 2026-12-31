"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { labsSandboxOrigin } from "@/config/labs-sandbox";

const READY_TIMEOUT_MS = 12_000;

/** What custom lab code may tell this page. Everything else it sends is dropped. */
export type SurfaceMessage =
  | { type: "emit"; name: string; payload: unknown }
  | { type: "next" }
  | { type: "resize"; height: number };

type SurfaceFrameProps = {
  /** The author's HTML/CSS/JS. A change reloads the frame. */
  html: string;
  /** Values the code may read as `lab.vars`; later changes are sent on as they happen. */
  vars: Record<string, unknown>;
  locale: "ar" | "en";
  title: string;
  height: number;
  onMessage: (message: SurfaceMessage) => void;
  /** The sandbox could not start, or it ended the code (it tried to leave its frame). */
  onFailed: () => void;
  className?: string;
};

const subscribeNothing = () => () => {};

function isDark(): boolean {
  const forced = document.documentElement.dataset.theme;
  return forced === "dark" || (forced !== "light" && Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches));
}

function themeVars(): Record<string, string> {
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

/** A short key for a piece of code, so the frame is rebuilt when the code changes. */
function fingerprint(text: string): string {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  return `${text.length}.${hash >>> 0}`;
}

function parseMessage(data: unknown): SurfaceMessage | null {
  if (!data || typeof data !== "object") return null;
  const message = data as { type?: unknown; name?: unknown; payload?: unknown; height?: unknown };
  if (message.type === "next") return { type: "next" };
  if (message.type === "resize" && typeof message.height === "number" && Number.isFinite(message.height)) {
    return { type: "resize", height: message.height };
  }
  if (message.type === "emit" && typeof message.name === "string" && message.name) {
    return { type: "emit", name: message.name.slice(0, 80), payload: message.payload };
  }
  return null;
}

/**
 * Runs custom lab UI on the sandbox host (workers/labs-sandbox), never in this page: the code gets
 * an opaque origin and a CSP that lets no request out, and reaches this page only through one
 * MessagePort. This page trusts nothing that comes through it: the caller checks every message
 * against what the lab declared, and the server checks it again.
 */
export function SurfaceFrame({ html, vars, locale, title, height, onMessage, onFailed, className }: SurfaceFrameProps) {
  const origin = labsSandboxOrigin();
  // The frame reads the page theme, so it exists in the browser only.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const frame = useRef<HTMLIFrameElement>(null);
  const port = useRef<MessagePort | null>(null);
  const [scheme] = useState(() => (typeof document !== "undefined" && isDark() ? "dark" : "light"));
  const frameKey = useMemo(() => `${locale}:${fingerprint(html)}`, [html, locale]);
  const latest = useRef({ html, vars, locale, title, onMessage, onFailed });
  useEffect(() => {
    latest.current = { html, vars, locale, title, onMessage, onFailed };
  });

  // One handshake per frame: the host says it is ready, this page sends the code and one end of a
  // channel. A host that never answers (blocked, offline, not deployed) counts as failed.
  useEffect(() => {
    if (!mounted) return;
    let started = false;
    const timer = window.setTimeout(() => {
      if (!started) latest.current.onFailed();
    }, READY_TIMEOUT_MS);
    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return;
      const data = event.data as { __labHost?: number; type?: string } | null;
      if (!data || data.__labHost !== 1) return;
      if (data.type === "dead") {
        port.current?.close();
        port.current = null;
        latest.current.onFailed();
        return;
      }
      if (data.type !== "ready" || started) return;
      started = true;
      window.clearTimeout(timer);
      const channel = new MessageChannel();
      channel.port1.onmessage = (message) => {
        const parsed = parseMessage(message.data);
        if (parsed) latest.current.onMessage(parsed);
      };
      port.current = channel.port1;
      const current = latest.current;
      frame.current?.contentWindow?.postMessage(
        {
          __labHost: 1,
          type: "init",
          doc: { html: current.html, vars: current.vars, locale: current.locale, title: current.title, theme: isDark() ? "dark" : "light", themeVars: themeVars() },
        },
        origin,
        [channel.port2],
      );
    };
    window.addEventListener("message", onWindowMessage);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onWindowMessage);
      port.current?.close();
      port.current = null;
    };
  }, [mounted, origin, frameKey]);

  // State changes after the start go through the port. Before it, the start message carries them.
  useEffect(() => {
    port.current?.postMessage({ type: "state", vars });
  }, [vars]);

  // Theme switches after load (the site toggle or the OS) are sent to the frame as new variables.
  useEffect(() => {
    if (!mounted) return;
    const send = () => port.current?.postMessage({ type: "theme", vars: themeVars(), theme: isDark() ? "dark" : "light" });
    const observer = new MutationObserver(send);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    media?.addEventListener("change", send);
    return () => {
      observer.disconnect();
      media?.removeEventListener("change", send);
    };
  }, [mounted]);

  if (!mounted) {
    return <div className="grid place-items-center text-sm text-fg-muted" style={{ height }}>جارٍ التحميل…</div>;
  }
  return (
    <iframe
      key={frameKey}
      ref={frame}
      title={title}
      src={`${origin}/host#${scheme}`}
      // The host page is ours and needs its own origin to post the code on; the code itself runs one
      // frame deeper, with scripts only.
      sandbox="allow-scripts allow-same-origin allow-forms"
      referrerPolicy="no-referrer"
      onError={() => latest.current.onFailed()}
      className={className ?? "block w-full border-0"}
      style={{ height }}
    />
  );
}
