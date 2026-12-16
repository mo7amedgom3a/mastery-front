import type { StudyArtifactDetail, StudyDiagramNode } from "@/lib/api/study";

/** A drawn node's box: its size on screen, and its text as it wraps there (the downloads write the same lines). */
export type Box = { width: number; height: number; lines: string[] };
export type Boxes = Record<string, Box>;

export type Placed = { node: StudyDiagramNode; x: number; y: number; width: number; height: number };
export type Line = { id: string; source: string; target: string; path: string; label?: { text: string; x: number; y: number } };
export type Drawing = { nodes: Placed[]; lines: Line[]; width: number; height: number };

export const isMap = (item: StudyArtifactDetail) => item.kind === "mind_map";

export function childrenOf(nodes: readonly StudyDiagramNode[]): Map<string, StudyDiagramNode[]> {
  const children = new Map<string, StudyDiagramNode[]>();
  for (const node of nodes) {
    if (node.parent) children.set(node.parent, [...(children.get(node.parent) ?? []), node]);
  }
  return children;
}

/** The nodes of a map that show: those whose every ancestor is open. A flowchart always shows whole. */
export function visibleNodes(item: StudyArtifactDetail, open: ReadonlySet<string>): StudyDiagramNode[] {
  if (!isMap(item)) return item.nodes;
  const shown = new Set<string>();
  // Parents come before their children in the list.
  return item.nodes.filter((node) => {
    const show = !node.parent || (shown.has(node.parent) && open.has(node.parent));
    if (show) shown.add(node.id);
    return show;
  });
}

/** Opens on the main branches. */
export const firstOpen = (item: StudyArtifactDetail): Set<string> => new Set(item.nodes.filter((node) => !node.parent).map((node) => node.id));
export const allOpen = (item: StudyArtifactDetail): Set<string> => new Set([...childrenOf(item.nodes).keys()]);

/** One sentence for a question about a node, in the language of its diagram. */
export const questionAbout = (node: StudyDiagramNode, item: StudyArtifactDetail): string =>
  item.language === "en" ? `Explain "${node.label}" from "${item.title}"` : `اشرح لي «${node.label}» من «${item.title}»`;
