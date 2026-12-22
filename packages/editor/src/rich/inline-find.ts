import { EditorView } from "@codemirror/view";
import { Fragment, Slice, type Node } from "@tiptap/pm/model";
import type { Surface } from "./editor-marks";

export type Hit = { from: number; to: number };
export const normalizeLines = (text: string) => text.replace(/\r\n?/g, "\n");

// Keep one editor position per UTF-16 boundary. Marks don't split a word,
// block transitions and explicit line breaks each contribute one newline.
function richText(doc: Node) {
  let text = "";
  const positions: number[] = [];
  let lastParent: Node | null = null;
  doc.descendants((block, pos, parent) => {
    if (!block.isTextblock) {
      if (block.isAtom) lastParent = null;
      return true;
    }
    // A replace must not join separate table cells or erase a non-text block.
    if (positions.length) text += lastParent === parent ? "\n" : "\uFFFC";
    lastParent = parent;
    positions.push(pos + 1);
    block.forEach((node, offset) => {
      const start = pos + 1 + offset;
      if (node.isText) {
        text += node.text;
        for (let i = 1; i <= node.nodeSize; i++) positions.push(start + i);
      } else {
        text += node.type.name === "hardBreak" || node.type.name === "softBreak" ? "\n" : "\uFFFC";
        positions.push(start + node.nodeSize);
      }
    });
    return false;
  });
  return { text, positions };
}

export function findRanges(doc: string | Node, query: string, caseSensitive: boolean, wholeWord: boolean): Hit[] {
  if (!query || query.includes("\uFFFC")) return [];
  const { text, positions } = typeof doc === "string" ? { text: normalizeLines(doc), positions: null } : richText(doc);
  // Escaped literal matching preserves offsets even when case folding changes string length.
  const pattern = new RegExp(normalizeLines(query).replace(/[.*+?^$()|[\]{}\\]/g, "\\$&"), caseSensitive ? "gu" : "giu");
  const hits: Hit[] = [];
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    const end = start + match[0].length;
    if (wholeWord && (/\w/.test(text[start - 1] ?? "") || /\w/.test(text[end] ?? ""))) continue;
    hits.push({ from: positions?.[start] ?? start, to: positions?.[end] ?? end });
  }
  return hits;
}

export function replaceRanges(surface: Surface, hits: readonly Hit[], input: string) {
  const replacement = normalizeLines(input);
  if (!hits.length) return;
  if (surface instanceof EditorView) {
    if (!surface.state.readOnly && !surface.composing) surface.dispatch({ changes: hits.map(({ from, to }) => ({ from, to, insert: replacement })), userEvent: "input.replace" });
    return;
  }
  if (!surface.isEditable || surface.view.composing) return;
  const { tr, schema } = surface.state;
  for (const { from, to } of [...hits].reverse()) {
    if (!replacement.includes("\n") || tr.doc.resolve(from).parent.type.spec.code) {
      tr.insertText(replacement, from, to);
    } else {
      const marks = tr.doc.resolve(from).marksAcross(tr.doc.resolve(to)) ?? [];
      const blocks = replacement.split("\n").map((line) => schema.node("paragraph", null, line ? schema.text(line, marks) : undefined));
      tr.replaceRange(from, to, new Slice(Fragment.fromArray(blocks), 1, 1));
    }
  }
  surface.view.dispatch(tr);
}
