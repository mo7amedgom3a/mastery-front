"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { labsSandboxOrigin } from "@/config/labs-sandbox";

const READY_TIMEOUT_MS = 12_000;
const MAX_SNAPSHOT_CHARS = 16_384;

/** What the code reads as `lab.state`. A `custom_widget` only has `vars`. */
export type SurfaceState = {
  vars: Record<string, unknown>;
  metrics?: Record<string, unknown>;
  history?: Record<string, unknown>;
  fired?: Record<string, number>;
  /** Live AI: how the run is played and the messages written to each character. */
  ai?: { mode?: "live" | "scripted" | null; turns?: Record<string, number> };
  /** Open answers handed in so far (`lab.submit`). */
  submissions?: Record<string, { sent: boolean; length: number }>;
  page?: string | null;
  /** The finished run, for a surface on the result page (`lab.result`). */
  result?: Record<string, unknown> | null;
};

/** What the code runs: one inline document (`custom_widget`) or the files of a `surface` block. */
export type SurfaceSource =
  | { html: string }
  | { files: Record<string, string>; libs?: string[]; props?: unknown; assetsBase?: string | null };

/** What custom lab code may ask this page to do. Everything else it sends is dropped. */
export type SurfaceRequest =
  | { type: "emit"; name: string; payload: unknown }
  | { type: "next" }
  | { type: "go"; page: string }
  | { type: "finish" }
  /** `lab.ai.send`: one message to a live character of the scenario. */
  | { type: "ai.send"; persona: string; text: string }
  /** `lab.ai.history`: the conversation with one character so far. */
  | { type: "ai.history"; persona: string }
  /** `lab.submit`: an open answer handed in for AI grading. */
  | { type: "submit"; key: string; value: string };

/**
 * The answer the code's promise resolves with: the run state after the server applied the request,
 * or `answer` for the requests that return something of their own (a character's reply, a history).
 */
export type SurfaceReply = { state?: SurfaceState; refused?: string; answer?: unknown } | void;

/** A character's reply on its way to the code, piece by piece. */
export type SurfaceStream = { delta: (text: string) => void; reset: () => void };

const MAX_AI_TEXT = 2000;
const MAX_SUBMISSION = 16_384;

export type SurfaceFailure = "unreachable" | "ended";

type SurfaceFrameProps = {
  /** A change reloads the frame. */
  source: SurfaceSource;
  /** Later changes are sent on as they happen. */
  state: SurfaceState;
  locale: "ar" | "en";
  title: string;
  height: number;
  onRequest: (request: SurfaceRequest, stream?: SurfaceStream) => SurfaceReply | Promise<SurfaceReply>;
  onResize: (height: number) => void;
  /** `unreachable`: the sandbox host never answered. `ended`: it ended the code (it tried to leave its frame). */
  onFailed: (reason: SurfaceFailure) => void;
  /** Where `lab.save()` keeps its small UI snapshot (this tab only). Without it nothing is kept. */
  storageKey?: string;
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
    "--surface": read("--surface-alt", "#f6f6f7"),
    "--fg": read("--text", "#17161b"),
    "--muted": read("--text-muted", "#6b6a70"),
    "--border": read("--line", "#e5e5e5"),
    "--accent": read("--accent", "#ff6555"),
    "--accent-fg": read("--on-accent", "#17161b"),
    "--success": read("--green", "#1f9d6b"),
    "--warning": read("--yellow", "#c98a00"),
    "--danger": read("--pink", "#d6336c"),
    "--radius": read("--radius-card", "16px"),
  };
}

/** A short key for a piece of code, so the frame is rebuilt when the code changes. */
function fingerprint(text: string): string {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  return `${text.length}.${hash >>> 0}`;
}

function sourceKey(source: SurfaceSource): string {
  if ("html" in source) return fingerprint(source.html);
  const files = Object.keys(source.files).sort().map((name) => `${name}:${fingerprint(source.files[name])}`);
  return [...files, (source.libs ?? []).join(","), fingerprint(JSON.stringify(source.props ?? null)), source.assetsBase ?? ""].join("|");
}

type Incoming =
  | { kind: "request"; id: number | null; request: SurfaceRequest }
  | { kind: "resize"; height: number }
  | { kind: "save"; snapshot: unknown }
  | { kind: "restore"; id: number };

function parseMessage(data: unknown): Incoming | null {
  if (!data || typeof data !== "object") return null;
  const message = data as {
    type?: unknown; id?: unknown; name?: unknown; payload?: unknown; height?: unknown; page?: unknown; snapshot?: unknown;
    persona?: unknown; text?: unknown; key?: unknown; value?: unknown;
  };
  const id = typeof message.id === "number" && Number.isInteger(message.id) && message.id > 0 ? message.id : null;
  switch (message.type) {
    case "resize":
      return typeof message.height === "number" && Number.isFinite(message.height) ? { kind: "resize", height: message.height } : null;
    case "emit":
      return typeof message.name === "string" && message.name
        ? { kind: "request", id, request: { type: "emit", name: message.name.slice(0, 80), payload: message.payload } }
        : null;
    case "next":
      return { kind: "request", id, request: { type: "next" } };
    case "finish":
      return { kind: "request", id, request: { type: "finish" } };
    case "go":
      return typeof message.page === "string" && message.page ? { kind: "request", id, request: { type: "go", page: message.page.slice(0, 80) } } : null;
    case "ai.send":
      // Answered or not at all: without an id the code could not read the reply.
      return id && typeof message.persona === "string" && message.persona && typeof message.text === "string" && message.text.trim()
        ? { kind: "request", id, request: { type: "ai.send", persona: message.persona.slice(0, 60), text: message.text.slice(0, MAX_AI_TEXT) } }
        : null;
    case "ai.history":
      return id && typeof message.persona === "string" && message.persona
        ? { kind: "request", id, request: { type: "ai.history", persona: message.persona.slice(0, 60) } }
        : null;
    case "submit":
      return typeof message.key === "string" && message.key && typeof message.value === "string" && message.value.length <= MAX_SUBMISSION
        ? { kind: "request", id, request: { type: "submit", key: message.key.slice(0, 60), value: message.value } }
        : null;
    case "save":
      return { kind: "save", snapshot: message.snapshot };
    case "restore":
      return id ? { kind: "restore", id } : null;
    default:
      return null;
  }
}

function readSnapshot(key: string | undefined): unknown {
  if (!key) return null;
  try {
    const text = window.sessionStorage.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function writeSnapshot(key: string | undefined, snapshot: unknown) {
  if (!key) return;
  try {
    const text = JSON.stringify(snapshot ?? null);
    if (text.length <= MAX_SNAPSHOT_CHARS) window.sessionStorage.setItem(key, text);
  } catch {
    // Not serialisable, or storage is off: the snapshot is a convenience, never required.
  }
}

/**
 * What a learner sees in place of custom UI that could not run. A development server adds why,
 * when the reason is that the local sandbox Worker is not running.
 */
export function SurfaceFallback({ text, reason }: { text: string; reason: SurfaceFailure | null }) {
  return (
    <div className="flex flex-col gap-2 p-4">
      <p className="m-0 text-sm leading-7 text-fg-muted">{text || "تعذر تشغيل هذه الواجهة."}</p>
      {process.env.NODE_ENV === "development" && reason === "unreachable" ? (
        <p dir="ltr" className="m-0 rounded-photo border border-yellow/60 bg-yellow/15 px-3 py-2 text-start text-xs leading-6 text-fg">
          Development: the labs sandbox at <code>{labsSandboxOrigin()}</code> did not answer. Start it with <code>npm run dev</code> (it runs the
          sandbox too) or <code>npm run labs:sandbox</code>, then reload this page.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Runs custom lab UI on the sandbox host (workers/labs-sandbox), never in this page: the code gets
 * an opaque origin and a CSP that lets no request out, and reaches this page only through one
 * MessagePort. This page trusts nothing that comes through it: the caller checks every request
 * against what the lab declared, and the server checks it again.
 */
export function SurfaceFrame({ source, state, locale, title, height, onRequest, onResize, onFailed, storageKey, className }: SurfaceFrameProps) {
  const origin = labsSandboxOrigin();
  // The frame reads the page theme, so it exists in the browser only.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const frame = useRef<HTMLIFrameElement>(null);
  const port = useRef<MessagePort | null>(null);
  const [scheme] = useState(() => (typeof document !== "undefined" && isDark() ? "dark" : "light"));
  const frameKey = useMemo(() => `${locale}:${sourceKey(source)}`, [source, locale]);
  const latest = useRef({ source, state, locale, title, onRequest, onResize, onFailed, storageKey });
  useEffect(() => {
    latest.current = { source, state, locale, title, onRequest, onResize, onFailed, storageKey };
  });

  // One handshake per frame: the host says it is ready, this page sends the code and one end of a
  // channel. A host that never answers (blocked, offline, not deployed) counts as failed.
  useEffect(() => {
    if (!mounted) return;
    let started = false;
    let closed = false;
    const timer = window.setTimeout(() => {
      if (!started) latest.current.onFailed("unreachable");
    }, READY_TIMEOUT_MS);
    const answer = (id: number | null, name: string | undefined, reply: SurfaceReply) => {
      if (id === null || closed) return;
      // No state in the reply: the code keeps the one it has (sent on by the effect below).
      port.current?.postMessage({ type: "result", id, name, state: reply?.state, refused: reply?.refused, answer: reply?.answer });
    };
    const handle = (incoming: Incoming) => {
      const current = latest.current;
      if (incoming.kind === "resize") current.onResize(incoming.height);
      else if (incoming.kind === "save") writeSnapshot(current.storageKey, incoming.snapshot);
      else if (incoming.kind === "restore") port.current?.postMessage({ type: "result", id: incoming.id, snapshot: readSnapshot(current.storageKey) });
      else {
        const name = incoming.request.type === "emit" ? incoming.request.name : undefined;
        const id = incoming.id;
        const stream: SurfaceStream | undefined =
          id !== null && incoming.request.type === "ai.send"
            ? {
                delta: (text) => !closed && port.current?.postMessage({ type: "ai.delta", id, text }),
                reset: () => !closed && port.current?.postMessage({ type: "ai.reset", id }),
              }
            : undefined;
        Promise.resolve()
          .then(() => current.onRequest(incoming.request, stream))
          .then(
            (reply) => answer(incoming.id, name, reply),
            () => answer(incoming.id, name, { refused: "failed" }),
          );
      }
    };
    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return;
      const data = event.data as { __labHost?: number; type?: string } | null;
      if (!data || data.__labHost !== 1) return;
      if (data.type === "dead") {
        port.current?.close();
        port.current = null;
        latest.current.onFailed("ended");
        return;
      }
      if (data.type !== "ready" || started) return;
      started = true;
      window.clearTimeout(timer);
      const channel = new MessageChannel();
      channel.port1.onmessage = (message) => {
        const parsed = parseMessage(message.data);
        if (parsed) handle(parsed);
      };
      port.current = channel.port1;
      const current = latest.current;
      const code = "html" in current.source
        ? { html: current.source.html }
        : { files: current.source.files, libs: current.source.libs ?? [], props: current.source.props ?? null, assetsBase: current.source.assetsBase ?? null };
      frame.current?.contentWindow?.postMessage(
        {
          __labHost: 1,
          type: "init",
          doc: { ...code, state: current.state, locale: current.locale, title: current.title, theme: isDark() ? "dark" : "light", themeVars: themeVars() },
        },
        origin,
        [channel.port2],
      );
    };
    window.addEventListener("message", onWindowMessage);
    return () => {
      closed = true;
      window.clearTimeout(timer);
      window.removeEventListener("message", onWindowMessage);
      port.current?.close();
      port.current = null;
    };
  }, [mounted, origin, frameKey]);

  // State changes after the start go through the port. Before it, the start message carries them.
  useEffect(() => {
    port.current?.postMessage({ type: "state", state });
  }, [state]);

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
      onError={() => latest.current.onFailed("unreachable")}
      className={className ?? "block w-full border-0"}
      style={{ height }}
    />
  );
}
