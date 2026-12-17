import ELK, { type ELK as Engine, type ElkNode, type ElkPoint } from "elkjs/lib/elk-api";

import type { StudyArtifactDetail, StudyDiagramNode } from "@/lib/api/study";

import { isMap, type Boxes, type Drawing, type Line, type Placed } from "./model";

/** A worker that does not start (blocked, or an old browser) never answers; the page then shows the list instead. */
const TIMEOUT_MS = 10_000;
const CORNER = 10;
const LABEL_HEIGHT = 22;

let engine: Engine | null = null;
// ELK is 1.5 MB of JavaScript and can take a second on a phone: it loads and runs outside the page's thread.
const elk = () =>
  (engine ??= new ELK({ workerFactory: () => new Worker(new URL("elkjs/lib/elk-worker.min.js", import.meta.url)) }));

const COMMON = {
  "elk.algorithm": "layered",
  // Children stay in the order the map gives them.
  "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
  "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
};

/** Places the visible nodes. Arabic maps grow to the left, English ones to the right, flowcharts downwards. */
export async function layout(item: StudyArtifactDetail, nodes: readonly StudyDiagramNode[], boxes: Boxes): Promise<Drawing> {
  const map = isMap(item);
  const edges = map
    ? nodes.flatMap((node) => (node.parent ? [{ id: `${node.parent}-${node.id}`, source: node.parent, target: node.id, label: "" }] : []))
    : item.edges;
  const graph: ElkNode = {
    id: "root",
    layoutOptions: map
      ? {
          ...COMMON,
          "elk.direction": item.language === "en" ? "RIGHT" : "LEFT",
          "elk.layered.crossingMinimization.forceNodeModelOrder": "true",
          "elk.layered.spacing.nodeNodeBetweenLayers": "72",
          "elk.spacing.nodeNode": "14",
        }
      : {
          ...COMMON,
          "elk.direction": "DOWN",
          "elk.edgeRouting": "ORTHOGONAL",
          "elk.layered.spacing.nodeNodeBetweenLayers": "44",
          "elk.spacing.nodeNode": "48",
          "elk.spacing.edgeNode": "24",
          "elk.spacing.edgeEdge": "16",
          "elk.spacing.edgeLabel": "6",
        },
    children: nodes.map((node) => ({ id: node.id, width: boxes[node.id].width, height: boxes[node.id].height })),
    edges: edges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
      ...(edge.label ? { labels: [{ id: `${edge.id}-label`, text: edge.label, width: 18 + edge.label.length * 8, height: LABEL_HEIGHT }] } : {}),
    })),
  };
  const placed = await withTimeout(elk().layout(graph));
  const at = new Map((placed.children ?? []).map((child) => [child.id, child]));
  const result: Placed[] = nodes.map((node) => ({ node, x: at.get(node.id)?.x ?? 0, y: at.get(node.id)?.y ?? 0, ...size(boxes, node.id) }));
  const find = new Map(result.map((item_) => [item_.node.id, item_]));
  const lines = edges.map((edge): Line => {
    const base = { id: edge.id, source: edge.source, target: edge.target };
    if (map) return { ...base, path: curve(find.get(edge.source)!, find.get(edge.target)!) };
    const routed = placed.edges?.find((item_) => item_.id === edge.id);
    const section = routed?.sections?.[0];
    const label = routed?.labels?.[0];
    return {
      ...base,
      path: section ? rounded([section.startPoint, ...(section.bendPoints ?? []), section.endPoint]) : "",
      label: label ? { text: edge.label, x: (label.x ?? 0) + (label.width ?? 0) / 2, y: (label.y ?? 0) + LABEL_HEIGHT / 2 } : undefined,
    };
  });
  return { nodes: result, lines, width: placed.width ?? 0, height: placed.height ?? 0 };
}

const size = (boxes: Boxes, id: string) => ({ width: boxes[id].width, height: boxes[id].height });

async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer = 0;
  const late = new Promise<never>((_resolve, reject) => {
    timer = window.setTimeout(() => {
      engine?.terminateWorker();
      engine = null;
      reject(new Error("The layout worker did not answer"));
    }, TIMEOUT_MS);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    window.clearTimeout(timer);
  }
}

type Rect = Pick<Placed, "x" | "y" | "width" | "height">;

/** From the side of the parent that faces the child. */
export function curve(parent: Rect, child: Rect): string {
  const toLeft = child.x < parent.x;
  const from = { x: toLeft ? parent.x : parent.x + parent.width, y: parent.y + parent.height / 2 };
  const to = { x: toLeft ? child.x + child.width : child.x, y: child.y + child.height / 2 };
  const middle = (from.x + to.x) / 2;
  return `M${from.x} ${from.y} C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`;
}

function rounded(points: ElkPoint[]): string {
  let path = `M${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const [before, corner, after] = [points[index - 1], points[index], points[index + 1]];
    const start = towards(corner, before);
    const end = towards(corner, after);
    path += ` L${start.x} ${start.y} Q${corner.x} ${corner.y} ${end.x} ${end.y}`;
  }
  const last = points[points.length - 1];
  return `${path} L${last.x} ${last.y}`;
}

/** The point near `corner` where its curve begins, at most half way to the neighbour. */
function towards(corner: ElkPoint, neighbour: ElkPoint): ElkPoint {
  const length = Math.hypot(neighbour.x - corner.x, neighbour.y - corner.y) || 1;
  const part = Math.min(CORNER, length / 2) / length;
  return { x: corner.x + (neighbour.x - corner.x) * part, y: corner.y + (neighbour.y - corner.y) * part };
}
