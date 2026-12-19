import ELK, { type ELK as Engine, type ElkNode } from "elkjs/lib/elk-api";

import type { LearningPathStep } from "@/lib/api/learning-paths";

import type { Stage } from "../../model/path";

/** A layout that never comes back (worker blocked): the page shows the list instead. */
const TIMEOUT_MS = 10_000;
export const CARD = { width: 232, height: 84 };
const STAGE_PAD = { top: 44, side: 20, bottom: 20 };

export type PlacedStage = { stage: Stage; x: number; y: number; width: number; height: number };
export type PlacedStep = { step: LearningPathStep; x: number; y: number; width: number; height: number };
export type Link = { id: string; path: string; filled: boolean };
export type PathDrawing = { stages: PlacedStage[]; steps: PlacedStep[]; links: Link[]; width: number; height: number };

let engine: Engine | null = null;
// ELK is large: it loads and runs in a worker, off the page's thread.
const elk = () => (engine ??= new ELK({ workerFactory: () => new Worker(new URL("elkjs/lib/elk-worker.min.js", import.meta.url)) }));

/**
 * Stages as boxes (compound nodes) with their steps inside, in path order, read right to left. Each
 * step links to the next; the links up to the last finished step are filled.
 */
export async function layoutPath(stages: readonly Stage[], done: (step: LearningPathStep) => boolean): Promise<PathDrawing> {
  const ordered = stages.flatMap((stage) => stage.steps);
  const pairs = ordered.slice(1).map((step, index) => ({ id: `${ordered[index].step_id}>${step.step_id}`, source: ordered[index], target: step }));
  // Stages stack downwards; each lays its own steps out right to left (ELK lays every stage on its own).
  const graph: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "DOWN",
      "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
      "elk.layered.spacing.nodeNodeBetweenLayers": "56",
      "elk.alignment": "RIGHT",
    },
    children: stages.map((stage) => ({
      id: `stage-${stage.phase}`,
      layoutOptions: {
        "elk.algorithm": "layered",
        "elk.direction": "LEFT",
        "elk.padding": `[top=${STAGE_PAD.top},left=${STAGE_PAD.side},bottom=${STAGE_PAD.bottom},right=${STAGE_PAD.side}]`,
        "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
        "elk.layered.spacing.nodeNodeBetweenLayers": "44",
      },
      children: stage.steps.map((step) => ({ id: step.step_id, ...CARD })),
      edges: stage.steps.slice(1).map((step, index) => ({ id: `${stage.steps[index].step_id}>${step.step_id}`, sources: [stage.steps[index].step_id], targets: [step.step_id] })),
    })),
    edges: stages.slice(1).map((stage, index) => ({ id: `stage-${stages[index].phase}>${stage.phase}`, sources: [`stage-${stages[index].phase}`], targets: [`stage-${stage.phase}`] })),
  };

  const placed = await withTimeout(elk().layout(graph));
  const width = placed.width ?? 0;
  const steps: PlacedStep[] = [];
  const at = new Map<string, PlacedStep>();
  const placedStages: PlacedStage[] = (placed.children ?? []).map((box, index) => {
    const stage = stages[index];
    // Right-aligned: a stage starts on the right, as Arabic reads.
    const boxWidth = box.width ?? 0;
    const origin = { x: width - boxWidth, y: box.y ?? 0 };
    for (const child of box.children ?? []) {
      const step = stage.steps.find((item) => item.step_id === child.id);
      if (!step) continue;
      const item = { step, x: origin.x + (child.x ?? 0), y: origin.y + (child.y ?? 0), ...CARD };
      steps.push(item);
      at.set(step.step_id, item);
    }
    return { stage, x: origin.x, y: origin.y, width: boxWidth, height: box.height ?? 0 };
  });

  const links = pairs.flatMap((pair): Link[] => {
    const from = at.get(pair.source.step_id);
    const to = at.get(pair.target.step_id);
    return from && to ? [{ id: pair.id, path: curve(from, to), filled: done(pair.source) }] : [];
  });
  return { stages: placedStages, steps, links, width, height: placed.height ?? 0 };
}

type Rect = { x: number; y: number; width: number; height: number };

/** From the side of `from` that faces `to`, as a smooth curve (downwards into the next stage). */
function curve(from: Rect, to: Rect): string {
  if (to.y >= from.y + from.height) {
    const start = { x: from.x + from.width / 2, y: from.y + from.height };
    const end = { x: to.x + to.width / 2, y: to.y };
    const bend = Math.max(32, (end.y - start.y) / 2);
    return `M${start.x},${start.y} C${start.x},${start.y + bend} ${end.x},${end.y - bend} ${end.x},${end.y}`;
  }
  const leftward = to.x + to.width / 2 < from.x + from.width / 2;
  const start = { x: leftward ? from.x : from.x + from.width, y: from.y + from.height / 2 };
  const end = { x: leftward ? to.x + to.width : to.x, y: to.y + to.height / 2 };
  const bend = Math.max(24, Math.abs(end.x - start.x) / 2);
  const dir = leftward ? -1 : 1;
  return `M${start.x},${start.y} C${start.x + dir * bend},${start.y} ${end.x - dir * bend},${end.y} ${end.x},${end.y}`;
}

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
