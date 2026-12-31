"use client";

import { useCallback, useEffect, useRef } from "react";

/** A message from the admin that frames a `/preview/*` page. */
export type StudioMessage = { source: "mastery-studio"; type: string } & Record<string, unknown>;

/**
 * The handshake every `/preview/*` page shares with the admin that frames it: announce `ready` until the first
 * render arrives, and pass on only messages from that parent (the framing itself is limited by `frame-ancestors`
 * in next.config.ts). Returns `post`, for the few things a preview asks its admin (never "*": only the framing
 * admin's origin gets the message).
 */
export function useStudioChannel(onMessage: (message: StudioMessage) => void): (message: Record<string, unknown>) => void {
  const handler = useRef(onMessage);
  const parent = useRef<string | null>(null);
  useEffect(() => {
    handler.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    // The admin that frames this page: Chrome lists its origin, otherwise the referrer names it.
    const referrer = document.referrer ? new URL(document.referrer).origin : null;
    // Never "*" (SEC-57): with no known parent there is nobody to announce to.
    const parentOrigin = window.location.ancestorOrigins?.[0] ?? referrer ?? null;
    parent.current = parentOrigin;
    const sendReady = () => {
      if (parentOrigin) window.parent?.postMessage({ source: "mastery-preview", type: "ready" }, parentOrigin);
    };

    // Announce quickly at first, then slowly, until the admin's first render arrives: an admin that loads its
    // data late (or remounts its frame) must still get the handshake.
    sendReady();
    let interval = setInterval(sendReady, 600);
    const timeout = setTimeout(() => {
      clearInterval(interval);
      interval = setInterval(sendReady, 2000);
    }, 6000);

    const listener = (event: MessageEvent) => {
      // Only the framing admin may drive the preview.
      if (event.source !== window.parent || event.data?.source !== "mastery-studio") return;
      if (!parentOrigin || event.origin !== parentOrigin) return;
      // The admin pings as soon as its iframe reports `load`: answer at once, in case every early
      // `ready` was posted before the admin's message listener existed.
      if (event.data.type === "hello") {
        sendReady();
        return;
      }
      if (event.data.type === "render") {
        clearTimeout(timeout);
        clearInterval(interval);
      }
      handler.current(event.data as StudioMessage);
    };

    window.addEventListener("message", listener);
    return () => {
      window.removeEventListener("message", listener);
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, []);

  return useCallback((message: Record<string, unknown>) => {
    if (parent.current) window.parent?.postMessage({ ...message, source: "mastery-preview" }, parent.current);
  }, []);
}
