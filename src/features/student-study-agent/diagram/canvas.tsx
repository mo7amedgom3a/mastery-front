"use client";

import "@xyflow/react/dist/base.css";

import { getViewportForBounds, ReactFlow, ReactFlowProvider, useReactFlow, ViewportPortal } from "@xyflow/react";
import { ChevronLeft, Maximize, Minus, Plus } from "lucide-react";
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";

import type { StudyArtifactDetail } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { curve } from "./layout";
import { FONT_SIZE, isPill, isStrong, LINE_HEIGHT } from "./measure";
import { childrenOf, isMap, type Boxes, type Drawing, type Line, type Placed } from "./model";
import { plan, posesAt, type Move, type Poses } from "./motion";

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 2;
/** Moving to an opened branch never shrinks the text below this. */
const READABLE = 0.75;
const READABLE_FIRST = 0.6;
/** Kept free around what is brought into view. */
const EDGE = 20;
/** As long as a branch takes to open, so the view and the branch arrive together. */
const VIEW_MS = 420;

const nodeKey = (id: string) => `node ${id}`;
const lineKey = (id: string) => `line ${id}`;
const labelKey = (id: string) => `label ${id}`;

type Actions = {
  item: StudyArtifactDetail;
  boxes: Boxes;
  open: ReadonlySet<string>;
  selected: string | null;
  children: ReadonlyMap<string, unknown[]>;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
};
const Context = createContext<Actions | null>(null);

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Pan and zoom over a finished drawing. React Flow only moves the view; the nodes and lines are drawn here, so a
 * branch can open and close smoothly. Their places come from the layout worker.
 */
export function DiagramCanvas({
  drawing,
  toggled,
  full,
  ...actions
}: Omit<Actions, "children"> & {
  drawing: Drawing;
  toggled: string | null;
  /** Full screen: the whole diagram is shown again when this changes. */
  full: boolean;
}) {
  const { item } = actions;
  const frame = useRef<HTMLDivElement>(null);
  const children = useMemo(() => childrenOf(item.nodes), [item]);
  return (
    <Context.Provider value={{ ...actions, children }}>
      {/* React Flow counts from the left; each card sets its own text direction. */}
      <div ref={frame} dir="ltr" className="absolute inset-0">
        <ReactFlowProvider>
          <Flow frame={frame} drawing={drawing} toggled={toggled} full={full} item={item} />
        </ReactFlowProvider>
      </div>
    </Context.Provider>
  );
}

function Flow({
  frame,
  drawing,
  toggled,
  full,
  item,
}: {
  frame: RefObject<HTMLDivElement | null>;
  drawing: Drawing;
  toggled: string | null;
  full: boolean;
  item: StudyArtifactDetail;
}) {
  const flow = useReactFlow();
  const map = isMap(item);
  const { selected } = useContext(Context)!;
  const before = useRef<{ drawing: Drawing; full: boolean } | null>(null);
  const motion = useRef<{ move: Move; startedAt: number | null; drawing: Drawing; gone: Placed[] } | null>(null);
  /** The canvas can be moved only from here on; until the first view is set it stays invisible. */
  const [started, setStarted] = useState(false);
  /** Nodes on their way into the branch that was closed: drawn until they are in. */
  const [leaving, setLeaving] = useState<{ drawing: Drawing; nodes: Placed[]; lines: Line[] } | null>(null);
  const elements = useRef(new Map<string, SVGPathElement | HTMLElement>());
  const poses = useRef<Poses>(new Map());

  const keep = useCallback((key: string, element: SVGPathElement | HTMLElement | null) => {
    if (element) elements.current.set(key, element);
    else elements.current.delete(key);
  }, []);

  /** Writes one moment straight to the page: sixty times a second is too often to render eighty nodes. */
  const draw = useCallback(
    (now: Poses, nodes: readonly Placed[], lines: readonly Line[]) => {
      poses.current = now;
      const sizes = new Map(nodes.map((placed) => [placed.node.id, placed]));
      for (const placed of nodes) {
        const element = elements.current.get(nodeKey(placed.node.id));
        const pose = now.get(placed.node.id);
        if (!element || !pose) continue;
        element.style.transform = `translate(${pose.x}px, ${pose.y}px) scale(${pose.scale})`;
        element.style.opacity = String(pose.opacity);
      }
      for (const line of lines) {
        const path = elements.current.get(lineKey(line.id));
        const [source, target] = [now.get(line.source), now.get(line.target)];
        const [from, to] = [sizes.get(line.source), sizes.get(line.target)];
        if (!path || !source || !target || !from || !to) continue;
        if (map) {
          path.setAttribute("d", curve({ ...source, width: from.width, height: from.height }, { ...target, width: to.width, height: to.height }));
          path.style.opacity = String(Math.min(source.opacity, target.opacity));
          continue;
        }
        // A step's line is drawn towards the next one as that appears; its arrow comes last.
        const part = Math.min(source.opacity, target.opacity);
        path.style.strokeDasharray = part < 1 ? "1" : "";
        path.style.strokeDashoffset = part < 1 ? String(1 - part) : "";
        path.style.markerEnd = part < 1 ? "none" : "";
        path.style.opacity = part > 0 ? "1" : "0";
        const label = elements.current.get(labelKey(line.id));
        if (label) label.style.opacity = String(part);
      }
    },
    [map],
  );

  // A new drawing: the branch just tapped stays under the finger, its children come out of it or go back in.
  // Before paint, so the view and the nodes change together.
  useLayoutEffect(() => {
    if (!started) return;
    const last = before.current;
    if (last?.drawing === drawing && last.full === full) return;
    before.current = { drawing, full };
    const { clientWidth: width, clientHeight: height } = frame.current!;
    const old = last?.drawing.nodes.find((placed) => placed.node.id === toggled);
    const now = drawing.nodes.find((placed) => placed.node.id === toggled);
    const duration = still() ? 0 : VIEW_MS;
    if (!last) void flow.setViewport(firstView(drawing, item, width, height));
    else if (last.full !== full || !old || !now) void flow.setViewport(fit(drawing, width, height), { duration });
    else {
      const view = flow.getViewport();
      const anchored = { zoom: view.zoom, x: view.x + (old.x - now.x) * view.zoom, y: view.y + (old.y - now.y) * view.zoom };
      void flow.setViewport(anchored);
      const family = drawing.nodes.filter((placed) => placed === now || placed.node.parent === toggled);
      const next = reveal(drawing, family, now, anchored, width, height);
      if (next !== anchored) void flow.setViewport(next, { duration });
    }
    if (last?.drawing === drawing) return;

    const { move, leaving: gone } = plan(item, drawing, last?.drawing ?? null, poses.current, old && now ? { x: now.x - old.x, y: now.y - old.y } : { x: 0, y: 0 });
    const ids = new Set(gone.map((placed) => placed.node.id));
    setLeaving(gone.length > 0 ? { drawing, nodes: gone, lines: (last?.drawing.lines ?? []).filter((line) => ids.has(line.target)) } : null);
    motion.current = { move, startedAt: null, drawing, gone };
    draw(posesAt(move, still() ? move.total : 0), drawing.nodes, drawing.lines);
  }, [drawing, toggled, full, item, flow, frame, started, draw]);

  const shown = leaving?.drawing === drawing ? leaving : null;
  const nodes = shown ? [...shown.nodes, ...drawing.nodes] : drawing.nodes;
  const lines = shown ? [...shown.lines, ...drawing.lines] : drawing.lines;

  // Runs the move that the new drawing planned, over everything that is drawn now.
  useLayoutEffect(() => {
    const running = motion.current;
    if (!running || running.drawing !== drawing) return;
    // The nodes that leave are added by the render after the one that planned the move.
    if (running.gone.length > 0 && !shown) return;
    const end = () => {
      motion.current = null;
      draw(posesAt(running.move, running.move.total), nodes, lines);
      for (const placed of running.gone) poses.current.delete(placed.node.id);
      setLeaving(null);
    };
    if (still()) {
      end();
      return;
    }
    let handle = 0;
    const tick = (time: number) => {
      running.startedAt ??= time;
      const elapsed = time - running.startedAt;
      if (elapsed >= running.move.total) {
        end();
        return;
      }
      draw(posesAt(running.move, elapsed), nodes, lines);
      handle = requestAnimationFrame(tick);
    };
    draw(posesAt(running.move, running.startedAt === null ? 0 : performance.now() - running.startedAt), nodes, lines);
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
    // `nodes` and `lines` follow from `drawing` and `shown`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawing, shown, started, draw]);

  const zoom = (factor: number) => void flow.zoomTo(flow.getZoom() * factor, { duration: still() ? 0 : 150 });
  const fitAll = () => {
    const { clientWidth: width, clientHeight: height } = frame.current!;
    void flow.setViewport(fit(drawing, width, height), { duration: still() ? 0 : 250 });
  };

  return (
    <ReactFlow
      onInit={() => setStarted(true)}
      className={cn("[&_[class*=attribution]]:bg-transparent! [&_[class*=attribution]_a]:text-fg-muted!", !started && "opacity-0")}
      minZoom={MIN_ZOOM}
      maxZoom={MAX_ZOOM}
      nodesDraggable={false}
      nodesConnectable={false}
      nodesFocusable={false}
      elementsSelectable={false}
      zoomOnDoubleClick={false}
      panOnScroll
      attributionPosition="bottom-right"
    >
      <ViewportPortal>
        <svg aria-hidden="true" className="pointer-events-none absolute top-0 left-0 -z-1 overflow-visible" width={1} height={1}>
          <defs>
            <marker id="study-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" className="fill-fg-muted" />
            </marker>
          </defs>
          {lines.map((line) => {
            const marked = selected === line.source || selected === line.target;
            return (
              <path
                key={line.id}
                ref={(element) => keep(lineKey(line.id), element)}
                d={line.path}
                pathLength={map ? undefined : 1}
                className={cn("fill-none transition-[stroke]", marked ? "stroke-fg" : "stroke-[color-mix(in_srgb,var(--text)_45%,transparent)]")}
                strokeWidth={marked ? 2 : 1.5}
                markerEnd={map ? undefined : "url(#study-arrow)"}
              />
            );
          })}
        </svg>
        {nodes.map((placed) => (
          <NodeCard key={placed.node.id} placed={placed} leaving={shown?.nodes.includes(placed) ?? false} keep={keep} />
        ))}
        {lines.map(({ id, label }) =>
          label ? (
            <span
              key={id}
              ref={(element) => keep(labelKey(id), element)}
              dir="auto"
              className="pointer-events-none absolute -translate-1/2 rounded-chip bg-surface px-1.5 text-[13px] leading-5 font-bold whitespace-nowrap text-fg"
              style={{ left: label.x, top: label.y }}
            >
              {label.text}
            </span>
          ) : null,
        )}
      </ViewportPortal>
      <div role="group" aria-label="حجم الرسم" className="absolute bottom-3 left-3 z-10 flex rounded-ctl border border-line bg-surface shadow-sm">
        <Control label="تكبير" onClick={() => zoom(1.3)}>
          <Plus aria-hidden="true" className="size-4" />
        </Control>
        <Control label="تصغير" onClick={() => zoom(1 / 1.3)}>
          <Minus aria-hidden="true" className="size-4" />
        </Control>
        <Control label="إظهار الرسم كاملًا" onClick={fitAll}>
          <Maximize aria-hidden="true" className="size-4" />
        </Control>
      </div>
    </ReactFlow>
  );
}

function Control({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-11 cursor-pointer place-items-center rounded-ctl border-0 bg-transparent text-fg hover:bg-(--fill-soft)">
      {children}
    </button>
  );
}

const fit = (drawing: Drawing, width: number, height: number) =>
  getViewportForBounds({ x: 0, y: 0, width: drawing.width, height: drawing.height }, width, height, MIN_ZOOM, 1, 0.08);

/** The whole diagram, or its beginning at a readable size when the whole is too small to read. */
function firstView(drawing: Drawing, item: StudyArtifactDetail, width: number, height: number): View {
  const whole = fit(drawing, width, height);
  if (whole.zoom >= READABLE_FIRST) return whole;
  const start = drawing.nodes.find((placed) => placed.node.level === 0 || placed.node.kind === "start") ?? drawing.nodes[0];
  const zoom = READABLE_FIRST;
  if (!isMap(item)) return { zoom, x: width / 2 - (start.x + start.width / 2) * zoom, y: 24 - start.y * zoom };
  const x = item.language === "en" ? 16 - start.x * zoom : width - 16 - (start.x + start.width) * zoom;
  return { zoom, x, y: height / 2 - (start.y + start.height / 2) * zoom };
}

type View = { x: number; y: number; zoom: number };

/**
 * Where to look after a branch opened or closed: the whole diagram when it fits at this size, otherwise the branch with
 * its children. Moves no further than it must, so the student does not lose the place.
 */
function reveal(drawing: Drawing, family: Placed[], branch: Placed, view: View, width: number, height: number): View {
  const left = Math.min(...family.map((placed) => placed.x));
  const top = Math.min(...family.map((placed) => placed.y));
  const right = Math.max(...family.map((placed) => placed.x + placed.width));
  const bottom = Math.max(...family.map((placed) => placed.y + placed.height));
  const fits = (w: number, h: number) => w * view.zoom <= width - EDGE * 2 && h * view.zoom <= height - EDGE * 2;
  const near = (from: number, to: number, at: number, room: number) => at + Math.max(0, EDGE - (from * view.zoom + at)) - Math.max(0, to * view.zoom + at - (room - EDGE));
  if (fits(drawing.width, drawing.height)) return { ...view, x: near(0, drawing.width, view.x, width), y: near(0, drawing.height, view.y, height) };
  if (fits(right - left, bottom - top)) return { ...view, x: near(left, right, view.x, width), y: near(top, bottom, view.y, height) };
  const next = getViewportForBounds({ x: left, y: top, width: right - left, height: bottom - top }, width, height, Math.min(READABLE, view.zoom), Math.max(READABLE, view.zoom), 0.06);
  // Too wide for a phone: the children matter more than the branch they came from.
  if ((right - left) * next.zoom > width) next.x = branch.x > left ? 16 - left * next.zoom : width - 16 - right * next.zoom;
  return next;
}

function NodeCard({ placed, leaving, keep }: { placed: Placed; leaving: boolean; keep: (key: string, element: HTMLElement | null) => void }) {
  const { item, boxes, open, selected, children, onSelect, onToggle } = useContext(Context)!;
  const flow = useReactFlow();
  const { id } = placed.node;
  const ref = useCallback((element: HTMLDivElement | null) => keep(nodeKey(id), element), [id, keep]);
  const { node } = placed;
  const count = children.get(id)?.length ?? 0;
  const expanded = open.has(id);
  const english = item.language === "en";
  // Reached with the keyboard: the canvas follows the focus.
  const follow = (event: React.FocusEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.matches(":focus-visible")) return;
    void flow.setCenter(placed.x + placed.width / 2, placed.y + placed.height / 2, { zoom: Math.max(flow.getZoom(), READABLE), duration: 0 });
  };
  return (
    // `transform` and `opacity` are written by `draw`. It grows from the side that its line arrives at.
    <div
      ref={ref}
      inert={leaving}
      dir={english ? "ltr" : "rtl"}
      className={cn("pointer-events-auto absolute top-0 left-0 will-change-transform", english ? "origin-left" : "origin-right")}
      style={{ width: placed.width, height: placed.height }}
    >
      <button
        type="button"
        data-node={id}
        onClick={() => onSelect(id)}
        onFocus={follow}
        aria-label={node.label}
        aria-haspopup="dialog"
        className={cn(
          "nopan flex size-full cursor-pointer flex-col items-center justify-center border-[1.5px] border-solid p-0 text-center font-[inherit]",
          isPill(node) ? "rounded-full" : "rounded-[12px]",
          isStrong(node) ? "font-bold" : "font-medium",
          node.level === 0 || isPill(node)
            ? "border-fg bg-fg text-surface"
            : node.level === 1
              ? "border-transparent bg-[color-mix(in_srgb,var(--accent)_22%,var(--surface))] text-fg"
              : node.level === 2
                ? "border-transparent bg-(--fill-soft) text-fg"
                : node.kind === "decision"
                  ? "border-accent bg-[color-mix(in_srgb,var(--accent)_14%,var(--surface))] text-fg"
                  : "border-line-strong bg-surface text-fg",
          selected === id ? "outline-3 outline-offset-2 outline-focus" : "hover:outline-2 hover:outline-offset-2 hover:outline-line-strong focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus",
        )}
        style={{ fontSize: FONT_SIZE, lineHeight: `${LINE_HEIGHT}px` }}
      >
        {boxes[id].lines.map((line, index) => (
          <span key={index} className="whitespace-nowrap">
            {line}
          </span>
        ))}
      </button>
      {count > 0 ? (
        <button
          type="button"
          onClick={() => onToggle(id)}
          onFocus={follow}
          aria-expanded={expanded}
          aria-label={expanded ? `إخفاء فروع ${node.label}` : `إظهار فروع ${node.label}: ${formatNumber(count)}`}
          className={cn(
            "nopan absolute top-1/2 z-10 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-solid border-line-strong bg-surface p-0 text-fg after:absolute after:-inset-2.5 transition-colors hover:bg-fg hover:text-surface",
            english ? "-right-3" : "-left-3",
          )}
        >
          {/* Points to where the branches are, or back to the node when they show. */}
          <ChevronLeft aria-hidden="true" className={cn("size-3.5 transition-transform duration-300 motion-reduce:transition-none", expanded !== english && "rotate-180")} />
        </button>
      ) : null}
    </div>
  );
}
