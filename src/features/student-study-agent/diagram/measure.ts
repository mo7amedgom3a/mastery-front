import type { StudyDiagramNode } from "@/lib/api/study";

import type { Boxes } from "./model";

export const FONT_SIZE = 15;
export const LINE_HEIGHT = 22;
const MAX_TEXT = 216;
const PAD_X = 18;
const PAD_Y = 11;
/** Rounded ends need more room beside the text. */
const PAD_PILL = 26;

export const isPill = (node: StudyDiagramNode) => node.kind === "start" || node.kind === "end";
export const isStrong = (node: StudyDiagramNode) => node.level === 0 || node.level === 1 || node.kind === "decision" || isPill(node);

export const canvasFont = (bold: boolean, family: string, size = FONT_SIZE) => `${bold ? 700 : 500} ${size}px ${family}`;

/**
 * Wraps every label and sizes its box with the page's own font. The screen and the downloads both draw
 * these lines, so they cannot disagree, and the layout knows each size before anything is drawn.
 */
export async function measure(nodes: readonly StudyDiagramNode[], family: string): Promise<Boxes> {
  const sample = nodes.map((node) => node.label).join(" ");
  // A font that does not load is replaced by the next one in the list, on screen and here alike.
  await Promise.allSettled([500, 700].map((weight) => document.fonts.load(`${weight} ${FONT_SIZE}px ${family}`, sample)));
  const context = document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("No canvas");
  const boxes: Boxes = {};
  for (const node of nodes) {
    context.font = canvasFont(isStrong(node), family);
    const width = (text: string) => context.measureText(text).width;
    const lines = wrap(node.label, width);
    const widest = Math.max(...lines.map(width));
    boxes[node.id] = {
      lines,
      width: Math.ceil(widest) + (isPill(node) ? PAD_PILL : PAD_X) * 2,
      height: lines.length * LINE_HEIGHT + PAD_Y * 2,
    };
  }
  return boxes;
}

function wrap(text: string, width: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && width(longer) > MAX_TEXT) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return [...lines, line];
}
