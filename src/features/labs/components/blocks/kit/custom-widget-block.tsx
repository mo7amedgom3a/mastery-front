"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import type { LiveBlock } from "../../../api";
import { SurfaceFallback, SurfaceFrame, type SurfaceFailure, type SurfaceRequest } from "../../surface/surface-frame";
import { useKit } from "./runtime";

const MIN_HEIGHT = 120;
const MAX_HEIGHT = 1400;
const EMIT_GAP_MS = 250;

type WidgetEvent = { name: string; next_page?: string };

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

const clampHeight = (value: number) => Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(value)));

/**
 * The `custom_widget` block: author- or agent-written HTML/CSS/JS. It runs on the sandbox host
 * (`SurfaceFrame`), not in this page: no cookies, no storage, no access to this page, and no request
 * to any other host. The widget talks only through the `lab` bridge; declared events go to the
 * server, which applies their effects and scoring. Undeclared events are ignored here and refused
 * there.
 */
export function CustomWidgetBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const [height, setHeight] = useState(clampHeight(Number(props.height ?? 420)));
  const html = String(props.html ?? "");
  // A failure belongs to the code that failed: new code gets a new try.
  const [failed, setFailed] = useState<{ html: string; reason: SurfaceFailure } | null>(null);
  const exposeKey = ((props.expose as string[] | undefined) ?? []).join(",");
  const allVars = kit.state.vars;
  const vars = useMemo(() => {
    const expose = exposeKey ? exposeKey.split(",") : [];
    return expose.length ? Object.fromEntries(expose.map((key) => [key, allVars[key]])) : allVars;
  }, [allVars, exposeKey]);
  const events = useMemo(() => new Map(((props.events as WidgetEvent[] | undefined) ?? []).map((event) => [event.name, event])), [props.events]);
  const lastEmit = useRef(0);

  const onRequest = useCallback(
    (request: SurfaceRequest) => {
      if (request.type === "emit") {
        if (!events.has(request.name)) return { refused: "undeclared" };
        const now = Date.now();
        if (now - lastEmit.current < EMIT_GAP_MS) return { refused: "too fast" };
        lastEmit.current = now;
        kit.emit(block, request.name, cleanPayload(request.payload));
      } else if (request.type === "next") {
        kit.goTo("");
      }
      // `go` and `finish` belong to surfaces: a widget moves on with its declared events or `next`.
    },
    [events, kit, block],
  );
  const onResize = useCallback((next: number) => setHeight(clampHeight(next)), []);
  const onFailed = useCallback((reason: SurfaceFailure) => setFailed({ html, reason }), [html]);
  const source = useMemo(() => ({ html }), [html]);
  const state = useMemo(() => ({ vars }), [vars]);

  const title = kit.text(props.title);
  return (
    <figure className="m-0 overflow-hidden rounded-panel border border-line bg-surface text-fg">
      {title ? <figcaption className="border-b border-line px-4 py-2 text-sm font-semibold">{title}</figcaption> : null}
      {failed?.html === html ? (
        <SurfaceFallback text={kit.text(props.fallback)} reason={failed.reason} />
      ) : (
        <SurfaceFrame
          source={source}
          state={state}
          locale={kit.locale}
          title={title || "واجهة تفاعلية"}
          height={height}
          onRequest={onRequest}
          onResize={onResize}
          onFailed={onFailed}
        />
      )}
    </figure>
  );
}
