import { BlockNoteEditor } from "@blocknote/core";

import { STUDIO_BLOCK_TYPES, tagsFromParagraph } from "./document";
import { studioSchema, type StudioEditor, type StudioPartialBlock } from "./schema";

type RawBlock = { type?: unknown; props?: Record<string, unknown>; content?: unknown; children?: unknown };

/** Keeps parsed blocks inside the studio's block set (ported from the admin's readme-parser.ts). */
function sanitizeParsedBlocks(blocks: unknown[]): StudioPartialBlock[] {
  const allowedTypes = new Set<string>(STUDIO_BLOCK_TYPES);
  function sanitizeBlock(raw: unknown): RawBlock | null {
    if (!raw || typeof raw !== "object") return null;
    const block = raw as RawBlock;
    let type = block.type;
    let props: Record<string, unknown> = { ...(block.props ?? {}) };
    const children = Array.isArray(block.children) ? block.children.map(sanitizeBlock).filter(Boolean) : undefined;
    if (type === "heading") {
      props.level = Math.min(3, Math.max(1, Number(props.level ?? 1)));
    } else if (type === "codeBlock" || typeof type !== "string" || !allowedTypes.has(type)) {
      // Not in the studio's block set (code, audio…): keep the text, drop the block-specific props.
      type = "paragraph";
      props = {};
    }
    return tagsFromParagraph({ ...block, type, props, content: block.content, children });
  }
  return blocks.map(sanitizeBlock).filter(Boolean) as StudioPartialBlock[];
}

let markdownParser: StudioEditor | null = null;

/**
 * Markdown → studio blocks with one headless editor (never mounted): how the consultation's README becomes the
 * first draft of its page, as in the admin Course Studio.
 */
export function markdownToStudioBlocks(markdown: string): StudioPartialBlock[] {
  if (!markdown.trim()) return [];
  markdownParser ??= BlockNoteEditor.create({ schema: studioSchema });
  return sanitizeParsedBlocks(markdownParser.tryParseMarkdownToBlocks(markdown));
}
