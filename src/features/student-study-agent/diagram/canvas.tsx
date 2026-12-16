"use client";

import "@xyflow/react/dist/base.css";

import { getViewportForBounds, ReactFlow, ReactFlowProvider, useReactFlow, ViewportPortal, type Node, type NodeProps } from "@xyflow/react";
import { ChevronLeft, ChevronRight, Maximize, Minus, Plus } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";

import type { StudyArtifactDetail } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { FONT_SIZE, isPill, isStrong, LINE_HEIGHT } from "./measure";
import { childrenOf, isMap, type Boxes, type Drawing, type Placed } from "./model";

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 2;
/** Moving to an opened branch never shrinks the text below this. */
const READABLE = 0.75;
const READABLE_FIRST = 0.6;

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

type DiagramNode = Node<{ placed: Placed }, "diagram">;
const NODE_TYPES = { diagram: NodeCard };

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Pan and zoom over a finished drawing. Positions come from the layout worker; nothing here moves a node. */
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
  const flow = useReactFlow<DiagramNode>();
  const before = useRef<{ drawing: Drawing; full: boolean } | null>(null);
  /** The canvas can be moved only from here on; until the first view is set it stays invisible. */
  const [started, setStarted] = useState(false);
  const nodes = useMemo(
    () =>
      drawing.nodes.map(
        (placed): DiagramNode => ({
          id: placed.node.id,
          type: "diagram",
          position: { x: placed.x, y: placed.y },
          width: placed.width,
          height: placed.height,
          data: { placed },
        }),
      ),
    [drawing],
  );

  // A new drawing: the branch just tapped stays under the finger, then its children come into view.
  useEffect(() => {
    if (!started) return;
    const last = before.current;
    if (last?.drawing === drawing && last.full === full) return;
    before.current = { drawing, full };
    const { clientWidth: width, clientHeight: height } = frame.current!;
    if (!last) {
      void flow.setViewport(firstView(drawing, item, width, height));
      return;
    }
    const old = last.drawing.nodes.find((placed) => placed.node.id === toggled);
    const now = drawing.nodes.find((placed) => placed.node.id === toggled);
    if (last.full !== full || !old || !now) {
      void flow.setViewport(fit(drawing, width, height), { duration: still() ? 0 : 250 });
      return;
    }
    const view = flow.getViewport();
    const anchored = { zoom: view.zoom, x: view.x + (old.x - now.x) * view.zoom, y: view.y + (old.y - now.y) * view.zoom };
    void flow.setViewport(anchored);
    const family = drawing.nodes.filter((placed) => placed === now || placed.node.parent === toggled);
    if (family.length > 1) void flow.setViewport(reveal(family, now, anchored, width, height), { duration: still() ? 0 : 250 });
  }, [drawing, toggled, full, item, flow, frame, started]);

  const zoom = (factor: number) => void flow.zoomTo(flow.getZoom() * factor, { duration: still() ? 0 : 150 });
  const fitAll = () => {
    const { clientWidth: width, clientHeight: height } = frame.current!;
    void flow.setViewport(fit(drawing, width, height), { duration: still() ? 0 : 250 });
  };

  return (
    <ReactFlow
      nodes={nodes}
      nodeTypes={NODE_TYPES}
      onInit={() => setStarted(true)}
      className={cn("[--xy-attribution-background-color-default:transparent]", !started && "opacity-0")}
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
          {drawing.lines.map((line) => (
            <path key={line.id} d={line.path} className="fill-none stroke-fg-muted opacity-70" strokeWidth={1.5} markerEnd={isMap(item) ? undefined : "url(#study-arrow)"} />
          ))}
        </svg>
        {drawing.lines.map(({ id, label }) =>
          label ? (
            <span
              key={id}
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

/** Where to look so an opened branch shows with its children. Stays where it is when they already do. */
function reveal(family: Placed[], branch: Placed, view: View, width: number, height: number): View {
  const left = Math.min(...family.map((placed) => placed.x));
  const top = Math.min(...family.map((placed) => placed.y));
  const right = Math.max(...family.map((placed) => placed.x + placed.width));
  const bottom = Math.max(...family.map((placed) => placed.y + placed.height));
  const seen = left * view.zoom + view.x >= 0 && right * view.zoom + view.x <= width && top * view.zoom + view.y >= 0 && bottom * view.zoom + view.y <= height;
  if (seen) return view;
  const next = getViewportForBounds({ x: left, y: top, width: right - left, height: bottom - top }, width, height, Math.min(READABLE, view.zoom), Math.max(READABLE, view.zoom), 0.06);
  // Too wide for a phone: the children matter more than the branch they came from.
  if ((right - left) * next.zoom > width) next.x = branch.x > left ? 16 - left * next.zoom : width - 16 - right * next.zoom;
  return next;
}

function NodeCard({ id, data: { placed } }: NodeProps<DiagramNode>) {
  const { item, boxes, open, selected, children, onSelect, onToggle } = useContext(Context)!;
  const flow = useReactFlow();
  const { node } = placed;
  const count = children.get(id)?.length ?? 0;
  const expanded = open.has(id);
  const english = item.language === "en";
  const Arrow = expanded === english ? ChevronLeft : ChevronRight;
  // Reached with the keyboard: the canvas follows the focus.
  const follow = (event: React.FocusEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.matches(":focus-visible")) return;
    void flow.setCenter(placed.x + placed.width / 2, placed.y + placed.height / 2, { zoom: Math.max(flow.getZoom(), READABLE), duration: 0 });
  };
  return (
    // React Flow turns pointer events off for nodes that cannot be selected or dragged.
    <div dir={english ? "ltr" : "rtl"} className="pointer-events-auto relative size-full">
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
              ? "border-accent bg-accent text-on-accent"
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
            "nopan absolute top-1/2 z-10 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-solid border-line-strong bg-surface p-0 text-fg after:absolute after:-inset-2.5 hover:bg-fg hover:text-surface",
            english ? "-right-3" : "-left-3",
          )}
        >
          <Arrow aria-hidden="true" className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
