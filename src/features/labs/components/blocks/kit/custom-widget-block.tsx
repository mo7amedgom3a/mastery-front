"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import type { LiveBlock } from "../../../api";
import { SurfaceFrame, type SurfaceMessage } from "../../surface/surface-frame";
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
  const [failedHtml, setFailedHtml] = useState<string | null>(null);
  const exposeKey = ((props.expose as string[] | undefined) ?? []).join(",");
  const allVars = kit.state.vars;
  const vars = useMemo(() => {
    const expose = exposeKey ? exposeKey.split(",") : [];
    return expose.length ? Object.fromEntries(expose.map((key) => [key, allVars[key]])) : allVars;
  }, [allVars, exposeKey]);
  const events = useMemo(() => new Map(((props.events as WidgetEvent[] | undefined) ?? []).map((event) => [event.name, event])), [props.events]);
  const lastEmit = useRef(0);

  const onMessage = useCallback(
    (message: SurfaceMessage) => {
      if (message.type === "resize") {
        setHeight(clampHeight(message.height));
      } else if (message.type === "emit") {
        if (!events.has(message.name)) return;
        const now = Date.now();
        if (now - lastEmit.current < EMIT_GAP_MS) return;
        lastEmit.current = now;
        kit.emit(block, message.name, cleanPayload(message.payload));
      } else {
        kit.goTo("");
      }
    },
    [events, kit, block],
  );
  const onFailed = useCallback(() => setFailedHtml(html), [html]);

  const title = kit.text(props.title);
  return (
    <figure className="m-0 overflow-hidden rounded-panel border border-line bg-surface text-fg">
      {title ? <figcaption className="border-b border-line px-4 py-2 text-sm font-semibold">{title}</figcaption> : null}
      {failedHtml === html ? (
        <p className="m-0 p-4 text-sm leading-7 text-fg-muted">{kit.text(props.fallback) || "تعذر تشغيل هذه الواجهة."}</p>
      ) : (
        <SurfaceFrame
          html={html}
          vars={vars}
          locale={kit.locale}
          title={title || "واجهة تفاعلية"}
          height={height}
          onMessage={onMessage}
          onFailed={onFailed}
        />
      )}
    </figure>
  );
}
