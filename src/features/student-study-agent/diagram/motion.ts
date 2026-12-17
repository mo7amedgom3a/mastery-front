import { isMap, type Drawing, type Placed } from "./model";
import type { StudyArtifactDetail } from "@/lib/api/study";

/** Where a node is drawn at one moment. */
export type Pose = { x: number; y: number; scale: number; opacity: number };
export type Poses = Map<string, Pose>;
type Track = { placed: Placed; from: Pose; to: Pose; delay: number };
export type Move = { tracks: Track[]; duration: number; total: number };

const OPEN_MS = 420;
const CLOSE_MS = 320;
/** Between one child and the next, and the most a child waits. */
const STAGGER_MS = 28;
const MAX_STAGGER_MS = 220;
const LEVEL_MS = 140;
const STEP_MS = 70;
const MAX_STEPS_MS = 900;

/**
 * From what is on screen to a new drawing. Children come out of the branch that was opened and go back into it;
 * everything else slides to its new place. The branch itself does not move: the view is shifted with it (`shift`).
 */
export function plan(item: StudyArtifactDetail, drawing: Drawing, previous: Drawing | null, shown: Poses, shift: { x: number; y: number }): { move: Move; leaving: Placed[] } {
  const map = isMap(item);
  const now = new Map(drawing.nodes.map((placed) => [placed.node.id, placed]));
  const before = new Map([...shown].map(([id, pose]) => [id, { ...pose, x: pose.x + shift.x, y: pose.y + shift.y }]));
  const parents = new Map(item.nodes.map((node) => [node.id, node.parent]));
  const nearest = <T,>(id: string, among: ReadonlyMap<string, T>): string | null => {
    let parent = parents.get(id);
    while (parent && !among.has(parent)) parent = parents.get(parent);
    return parent ?? null;
  };
  const rest = ({ x, y }: Placed): Pose => ({ x, y, scale: 1, opacity: 1 });
  /** Folded against the side of the parent that its children grow from. */
  const folded = (placed: Placed, parent: Pose, size: { width: number; height: number }): Pose => ({
    x: item.language === "en" ? parent.x + size.width : parent.x - placed.width,
    y: parent.y + size.height / 2 - placed.height / 2,
    scale: 0.6,
    opacity: 0,
  });

  let entered = 0;
  const steps = map ? [] : [...drawing.nodes].sort((a, b) => a.y - b.y || a.x - b.x).map((placed) => placed.node.id);
  const tracks = drawing.nodes.map((placed): Track => {
    const { id } = placed.node;
    const to = rest(placed);
    const from = before.get(id);
    if (from) return { placed, from, to, delay: 0 };
    if (!map) return { placed, from: { ...to, y: to.y - 14, scale: 0.94, opacity: 0 }, to, delay: Math.min(steps.indexOf(id) * STEP_MS, MAX_STEPS_MS) };
    const order = Math.min(entered++ * STAGGER_MS, MAX_STAGGER_MS);
    const parent = previous ? nearest(id, before) : placed.node.parent;
    const box = parent ? now.get(parent) : undefined;
    if (!parent || !box) return { placed, from: { ...to, scale: 0.9, opacity: 0 }, to, delay: 0 };
    return { placed, from: folded(placed, before.get(parent) ?? rest(box), box), to, delay: previous ? order : LEVEL_MS + order };
  });
  const leaving = (previous?.nodes ?? []).filter((placed) => !now.has(placed.node.id) && before.has(placed.node.id));
  for (const placed of leaving) {
    const box = now.get(nearest(placed.node.id, now) ?? "");
    const from = before.get(placed.node.id)!;
    tracks.push({ placed, from, to: box ? folded(placed, rest(box), box) : { ...from, opacity: 0 }, delay: 0 });
  }
  const duration = leaving.length > 0 && entered === 0 ? CLOSE_MS : OPEN_MS;
  return { move: { tracks, duration, total: duration + Math.max(0, ...tracks.map((track) => track.delay)) }, leaving };
}

const ease = (part: number) => 1 - (1 - part) ** 3;
const between = (from: number, to: number, part: number) => from + (to - from) * part;

/** Every pose, `elapsed` ms into the move. */
export function posesAt({ tracks, duration }: Move, elapsed: number): Poses {
  return new Map(
    tracks.map(({ placed, from, to, delay }) => {
      const part = ease(Math.min(1, Math.max(0, (elapsed - delay) / duration)));
      return [
        placed.node.id,
        { x: between(from.x, to.x, part), y: between(from.y, to.y, part), scale: between(from.scale, to.scale, part), opacity: between(from.opacity, to.opacity, part) },
      ];
    }),
  );
}
