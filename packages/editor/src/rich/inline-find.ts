import { EditorView } from "@codemirror/view";
import { Fragment, Slice, type Node } from "@tiptap/pm/model";
import type { Surface } from "./editor-marks";

export type Hit = { from: number; to: number };
export const normalizeLines = (text: string) => text.replace(/\r\n?/g, "\n");

const isLineBreak = (node: Node) => node.type.name === "hardBreak" || node.type.name === "softBreak";

// Keep one editor position per UTF-16 boundary. Marks don't split a word,
// block transitions and explicit line breaks each contribute one newline.
function richText(doc: Node) {
  let text = "";
  const positions: number[] = [];
  let lastParent: Node | null = null;
  let nextIndex = 0;
  doc.descendants((block, pos, parent, index) => {
    if (!block.isTextblock) {
      lastParent = null;
      return true;
    }
    // Even empty, non-atomic components occupy a sibling slot.
    if (positions.length) text += lastParent === parent && index === nextIndex ? "\n" : "\uFFFC";
    lastParent = parent;
    nextIndex = index + 1;
    positions.push(pos + 1);
    block.forEach((node, offset) => {
      const start = pos + 1 + offset;
      if (node.isText) {
        text += node.text;
        for (let i = 1; i <= node.nodeSize; i++) positions.push(start + i);
      } else {
        text += isLineBreak(node) ? "\n" : "\uFFFC";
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
  const pattern = new RegExp(
    normalizeLines(query).replace(/[.*+?^$()|[\]{}\\]/g, "\\$&"),
    caseSensitive ? "gu" : "giu",
  );
  const hits: Hit[] = [];
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    const end = start + match[0].length;
    if (wholeWord && (/\w/.test(text[start - 1] ?? "") || /\w/.test(text[end] ?? ""))) continue;
    hits.push({ from: positions?.[start] ?? start, to: positions?.[end] ?? end });
  }
  return hits;
}

// Inspect the actual slice, including empty wrappers and inline objects, before creating a transaction.
function textOnly(doc: Node, { from, to }: Hit) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || from >= to || to >= doc.content.size)
    return false;
  if (!doc.resolve(from).parent.isTextblock || !doc.resolve(to).parent.isTextblock) return false;
  let safe = true;
  doc.slice(from, to).content.descendants((node) => {
    if (!node.isTextblock && !node.isText && !isLineBreak(node)) safe = false;
    return safe;
  });
  return safe;
}

export function replaceRanges(surface: Surface, hits: readonly Hit[], input: string, separateUndo?: () => void) {
  const replacement = normalizeLines(input);
  if (!hits.length) return false;
  if (surface instanceof EditorView) {
    if (surface.state.readOnly || surface.composing) return false;
    separateUndo?.();
    surface.dispatch({
      changes: hits.map(({ from, to }) => ({ from, to, insert: replacement })),
      userEvent: "input.replace",
    });
    separateUndo?.();
    return true;
  }
  if (!surface.isEditable || surface.view.composing) return false;
  const state = surface.state;
  if (!hits.every((hit, i) => (i === 0 || hits[i - 1]!.to <= hit.from) && textOnly(state.doc, hit))) return false;
  const { tr, schema } = state;
  for (const { from, to } of [...hits].reverse()) {
    if (!replacement.includes("\n") || tr.doc.resolve(from).parent.type.spec.code) {
      tr.insertText(replacement, from, to);
    } else {
      const marks = tr.doc.resolve(from).marksAcross(tr.doc.resolve(to)) ?? [];
      const blocks = replacement
        .split("\n")
        .map((line) => schema.node("paragraph", null, line ? schema.text(line, marks) : undefined));
      tr.replaceRange(from, to, new Slice(Fragment.fromArray(blocks), 1, 1));
    }
  }
  separateUndo?.();
  surface.view.dispatch(tr);
  separateUndo?.();
  return true;
}
