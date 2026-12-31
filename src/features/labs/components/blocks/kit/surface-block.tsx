"use client";

import { useCallback, useMemo, useState } from "react";

import type { LiveBlock } from "../../../api";
import type { ServerRunState } from "../../../model/blocks-state";
import { SurfaceFallback, SurfaceFrame, type SurfaceFailure, type SurfaceReply, type SurfaceRequest, type SurfaceState } from "../../surface/surface-frame";
import { useKit } from "./runtime";

const MIN_HEIGHT = 120;
const MAX_HEIGHT = 2400;

const clampHeight = (value: number) => Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(value)));

/** `scope: "page"`: the surface is the whole stage, so the page shows nothing else around it. */
export function isPageSurface(block: LiveBlock): boolean {
  return block.type === "surface" && block.props.scope === "page";
}

function filesOf(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/**
 * The `surface` block: custom UI as files (index.html, css, js, json), written by an author or an
 * AI agent. It runs on the sandbox host (`SurfaceFrame`) and only reports what the learner did:
 * each request goes to the server, which applies the declared event, picks the page and scores.
 * What comes back is the state the frame then shows.
 */
export function SurfaceBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const page = isPageSurface(block);
  const [height, setHeight] = useState(clampHeight(Number(props.height ?? 480)));
  const files = useMemo(() => filesOf(props.files), [props.files]);
  const source = useMemo(
    () => ({ files, libs: (props.libs as string[] | undefined) ?? [], props: props.data ?? null, assetsBase: kit.assetsBase }),
    [files, props.libs, props.data, kit.assetsBase],
  );
  // A failure belongs to the code that failed: new code gets a new try.
  const [failed, setFailed] = useState<{ source: typeof source; reason: SurfaceFailure } | null>(null);
  const emits = useMemo(() => new Set((props.emits as string[] | undefined) ?? []), [props.emits]);
  const exposeKey = ((props.expose as string[] | undefined) ?? []).join(",");
  const run = kit.state;
  // The code sees only the variables the block exposes; metrics and event counts are the lab's own.
  const shape = useCallback(
    (from: ServerRunState, page: string | null): SurfaceState => {
      const expose = exposeKey ? exposeKey.split(",") : [];
      const all = expose.includes("*");
      const pick = <T,>(record: Record<string, T> | undefined) =>
        all ? record ?? {} : Object.fromEntries(expose.filter((key) => record && key in record).map((key) => [key, (record as Record<string, T>)[key]]));
      return { vars: pick(from.vars), history: pick(from.history), metrics: from.metrics ?? {}, fired: from.fired ?? {}, page };
    },
    [exposeKey],
  );
  // `scope: "result"`: the code draws the finished run (`lab.result`); it can send nothing.
  const finished = props.scope === "result" ? kit.result : null;
  const state = useMemo<SurfaceState>(
    () => ({
      ...shape({ vars: run.vars, history: run.history, metrics: run.metrics, fired: run.fired }, kit.page),
      ...(finished ? { result: finished as unknown as Record<string, unknown> } : {}),
    }),
    [shape, run.vars, run.history, run.metrics, run.fired, kit.page, finished],
  );

  const surface = kit.surface;
  const onRequest = useCallback(
    async (request: SurfaceRequest): Promise<SurfaceReply> => {
      // Only the events this surface lists; the server checks them against the scenario again.
      if (request.type === "emit" && !emits.has(request.name)) return { refused: "undeclared" };
      const answer = await surface(block, request);
      if (!answer) return;
      return { state: answer.server ? shape(answer.server, answer.server.page ?? null) : undefined, refused: answer.refused };
    },
    [emits, surface, block, shape],
  );
  const onResize = useCallback((next: number) => setHeight(clampHeight(next)), []);
  const onFailed = useCallback((reason: SurfaceFailure) => setFailed({ source, reason }), [source]);

  const title = kit.text(props.title);
  const stopped = failed?.source === source ? failed.reason : null;
  const fallback = <SurfaceFallback text={kit.text(props.fallback)} reason={stopped} />;
  const frame =
    stopped || !files["index.html"] ? (
      fallback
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
        storageKey={kit.runKey ? `lab-surface:${kit.runKey}:${block.id}` : undefined}
      />
    );
  if (page) return <section aria-label={title || "واجهة تفاعلية"} className="overflow-hidden rounded-panel border border-line bg-surface text-fg">{frame}</section>;
  return (
    <figure className="m-0 overflow-hidden rounded-panel border border-line bg-surface text-fg">
      {title ? <figcaption className="border-b border-line px-4 py-2 text-sm font-semibold">{title}</figcaption> : null}
      {frame}
    </figure>
  );
}
