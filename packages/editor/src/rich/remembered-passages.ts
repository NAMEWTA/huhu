import type { KnowledgePassage } from "@huhu/contracts";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useMemo } from "react";
import { markLayer, useMarks, useSurface } from "./editor-marks";
import { isSourceSurface } from "./editor-surface";
import { sourceOverlays } from "./source-view";
import { buildTextIndex, findRangeInIndex } from "@/comments/anchor-search";
import { commentQuoteText } from "@inkeep/open-knowledge-core/comments/leaf-text";
import { findAllPassages } from "@inkeep/open-knowledge-core/comments/passage-match";
import type { EditorViewMode } from "./RichMarkdownEditor";

const className = "editor-remembered-passage";
const remembered = markLayer("huhu-remembered-passages");

export function rememberedPassageDecorations(doc: ProseMirrorNode, passages: readonly KnowledgePassage[]) {
  const index = buildTextIndex(doc);
  const marks = passages.flatMap(({ exact, prefix, suffix }) => {
    const range = findRangeInIndex(index, exact, { prefix, suffix, requireUnique: true });
    if (!range || range.from >= range.to) return [];
    const rendered = commentQuoteText(doc, range.from, range.to);
    if (
      !findAllPassages(rendered, exact, { syntaxIn: "needle" }).some(
        ({ start, end }) => start === 0 && end === rendered.length,
      )
    )
      return [];
    return [Decoration.inline(range.from, range.to, { nodeName: "mark", class: className })];
  });
  return DecorationSet.create(doc, marks);
}

export function useRememberedPassages(
  docName: string,
  mode: EditorViewMode,
  value: string,
  passages: readonly KnowledgePassage[] | undefined,
) {
  const surface = useSurface(docName, mode === "source");
  const marks = useMemo(() => {
    if (!surface) return null;
    const matching =
      passages?.filter(({ exact, start, end }) => end > start && value.slice(start, end) === exact) ?? [];
    if (!isSourceSurface(surface))
      return !surface.isDestroyed && matching.length
        ? rememberedPassageDecorations(surface.state.doc, matching)
        : DecorationSet.empty;
    const { Decoration: SourceDecoration } = sourceOverlays();
    if (!matching.length) return SourceDecoration.none;
    const crlf = value.includes("\r");
    const offset = (pos: number) =>
      (crlf ? value.slice(0, pos).replace(/\r\n/g, "\n").length : pos) - Number(value.startsWith("\uFEFF"));
    return SourceDecoration.set(
      matching.flatMap(({ exact, start, end }) => {
        const from = offset(start);
        const to = offset(end);
        return from >= 0 &&
          to <= surface.state.doc.length &&
          from < to &&
          surface.state.sliceDoc(from, to) === exact.replace(/\r\n?/g, "\n")
          ? [SourceDecoration.mark({ tagName: "mark", class: className }).range(from, to)]
          : [];
      }),
      true,
    );
  }, [surface, value, passages]);
  useMarks(passages ? surface : null, remembered, marks);
}
