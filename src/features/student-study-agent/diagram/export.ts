import type { StudyArtifactDetail, StudyDiagramNode } from "@/lib/api/study";

import { canvasFont, isPill, isStrong, LINE_HEIGHT } from "./measure";
import type { Boxes, Drawing } from "./model";

/** Downloads are always on white, whatever the site's theme, so they print and paste well. */
const INK = "#17161b";
const CORAL = "#ff6454";
const LINE = "#8d8c93";
const MARGIN = 32;
const SCALE = 2;
/** Phones refuse larger canvases. */
const MAX_PIXELS = 16_000_000;

type Look = { fill: string; stroke: string; text: string; radius: number };

function look(node: StudyDiagramNode, height: number): Look {
  if (node.level === 0) return { fill: INK, stroke: INK, text: "#ffffff", radius: 12 };
  if (node.level === 1) return { fill: "#ffddd9", stroke: "#ffddd9", text: INK, radius: 12 };
  if (node.level === 2) return { fill: "#f0eff1", stroke: "#f0eff1", text: INK, radius: 12 };
  if (isPill(node)) return { fill: INK, stroke: INK, text: "#ffffff", radius: height / 2 };
  if (node.kind === "decision") return { fill: "#ffe9e6", stroke: CORAL, text: INK, radius: 12 };
  return { fill: "#ffffff", stroke: LINE, text: INK, radius: 12 };
}

/** The text's first baseline, so that its lines sit in the middle of the box. */
const firstLine = (y: number, height: number, count: number) => y + height / 2 - ((count - 1) * LINE_HEIGHT) / 2;

export function toSvg(item: StudyArtifactDetail, drawing: Drawing, boxes: Boxes, family: string): string {
  const safe = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const width = Math.ceil(drawing.width + MARGIN * 2);
  const height = Math.ceil(drawing.height + MARGIN * 2);
  const dir = item.language === "en" ? "ltr" : "rtl";
  const lines = drawing.lines.map((line) => {
    const arrow = item.kind === "flowchart" ? ' marker-end="url(#arrow)"' : "";
    return `<path d="${line.path}" fill="none" stroke="${LINE}" stroke-width="1.5"${arrow}/>`;
  });
  const labels = drawing.lines.flatMap(({ label }) =>
    label
      ? [`<text x="${label.x}" y="${label.y}" font-size="13" font-weight="700" fill="${INK}" stroke="#ffffff" stroke-width="5" paint-order="stroke" text-anchor="middle" dominant-baseline="central" direction="${dir}">${safe(label.text)}</text>`]
      : [],
  );
  const nodes = drawing.nodes.map(({ node, x, y, width: w, height: h }) => {
    const style = look(node, h);
    const text = boxes[node.id].lines;
    const spans = text.map((line, index) => `<tspan x="${x + w / 2}" y="${firstLine(y, h, text.length) + index * LINE_HEIGHT}">${safe(line)}</tspan>`).join("");
    return (
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${style.radius}" fill="${style.fill}" stroke="${style.stroke}" stroke-width="1.5"/>` +
      `<text font-size="15" font-weight="${isStrong(node) ? 700 : 500}" fill="${style.text}" text-anchor="middle" dominant-baseline="central" direction="${dir}">${spans}</text>`
    );
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${-MARGIN} ${-MARGIN} ${width} ${height}" font-family="${safe(family)}">` +
    `<title>${safe(item.title)}</title>` +
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${LINE}"/></marker></defs>` +
    `<rect x="${-MARGIN}" y="${-MARGIN}" width="${width}" height="${height}" fill="#ffffff"/>` +
    `${lines.join("")}${labels.join("")}${nodes.join("")}</svg>`
  );
}

/** Drawn with canvas, which can use the page's Arabic font; an SVG turned into an image cannot. */
export async function toPng(item: StudyArtifactDetail, drawing: Drawing, boxes: Boxes, family: string): Promise<Blob> {
  const width = drawing.width + MARGIN * 2;
  const height = drawing.height + MARGIN * 2;
  const scale = Math.min(SCALE, Math.sqrt(MAX_PIXELS / (width * height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(scale, 0, 0, scale, MARGIN * scale, MARGIN * scale);
  context.direction = item.language === "en" ? "ltr" : "rtl";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineWidth = 1.5;
  for (const line of drawing.lines) {
    context.strokeStyle = LINE;
    context.stroke(new Path2D(line.path));
    if (item.kind === "flowchart") arrowHead(context, line.path);
  }
  for (const { label } of drawing.lines) {
    if (!label) continue;
    context.font = canvasFont(true, family, 13);
    context.strokeStyle = "#ffffff";
    context.lineWidth = 5;
    context.strokeText(label.text, label.x, label.y);
    context.lineWidth = 1.5;
    context.fillStyle = INK;
    context.fillText(label.text, label.x, label.y);
  }
  for (const { node, x, y, width: w, height: h } of drawing.nodes) {
    const style = look(node, h);
    context.beginPath();
    context.roundRect(x, y, w, h, style.radius);
    context.fillStyle = style.fill;
    context.fill();
    context.strokeStyle = style.stroke;
    context.stroke();
    context.fillStyle = style.text;
    context.font = canvasFont(isStrong(node), family);
    const text = boxes[node.id].lines;
    text.forEach((line, index) => context.fillText(line, x + w / 2, firstLine(y, h, text.length) + index * LINE_HEIGHT));
  }
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No image"))), "image/png"));
}

function arrowHead(context: CanvasRenderingContext2D, path: string) {
  const numbers = path.match(/-?[\d.]+/g)?.map(Number) ?? [];
  const [fromX, fromY, x, y] = numbers.slice(-4);
  const angle = Math.atan2(y - fromY, x - fromX);
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(-9, -5);
  context.lineTo(-9, 5);
  context.closePath();
  context.fillStyle = LINE;
  context.fill();
  context.restore();
}

export function download(blob: Blob, title: string, extension: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${title.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "mastery"}.${extension}`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
