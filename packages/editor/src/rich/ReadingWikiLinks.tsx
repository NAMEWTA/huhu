import { parseWikiLink } from "@inkeep/open-knowledge-core/extensions/wiki-link";
import type { Node } from "@tiptap/pm/model";
import { Decoration, DecorationSet, type EditorView, type NodeView } from "@tiptap/pm/view";
import { useLayoutEffect, useMemo, useReducer } from "react";
import { OPT_OUT_ATTR } from "@/editor/clipboard/clipboard-sanitize";
import { RAW_SOURCE_NODE_TYPES } from "@/editor/literal-text-context";
import { markLayer, useMarks, type Surface } from "./editor-marks";
import { isSourceSurface } from "./editor-surface";
import type { Hit } from "./inline-find";

const layer = markLayer("huhu-reading-wiki-links");
type ReadingLink = Hit & { chip?: NodeView };

// Typing the closing brackets without accepting a suggestion leaves ordinary text.
// Project only those runs. Replacing the document on a mode switch would disturb
// the user's selection and the shared rich/source undo history.
function readingLinks(doc: Node, view: EditorView) {
  const renderLink = view.props.nodeViews?.wikiLink;
  const wikiLink = doc.type.schema.nodes.wikiLink;
  if (!renderLink || !wikiLink) return null;
  const marks: Decoration[] = [];
  const links: ReadingLink[] = [];
  doc.descendants((node, pos) => {
    if (node.type.spec.code || RAW_SOURCE_NODE_TYPES.includes(node.type.name)) return false;
    if (!node.text?.includes("[[")) return;
    if (node.marks.some((mark) => ["code", "link", "escapeMark", "sourceLiteral"].includes(mark.type.name))) return;
    for (const match of node.text.matchAll(/(?<![!\\])\[\[[^[\]\r\n]+\]\]/g)) {
      const attrs = parseWikiLink(match[0]);
      if (!attrs) continue;
      const from = pos + match.index;
      const link: ReadingLink = { from, to: from + attrs.raw.length };
      links.push(link);
      marks.push(
        // The HTML clipboard walker already emits the visible chip as an anchor.
        Decoration.inline(from, link.to, { hidden: "", [OPT_OUT_ATTR]: "true" }),
        Decoration.widget(
          from,
          (current) => {
            // Reuse the live editor's resolution, authorization and activation.
            // A preview has no editable node position for the property panel.
            link.chip = renderLink(wikiLink.create(attrs), current, () => undefined, [], DecorationSet.empty);
            return link.chip.dom;
          },
          { side: -1, marks: node.marks, destroy: () => link.chip?.destroy?.() },
        ),
      );
    }
  });
  return links.length ? { marks: DecorationSet.create(doc, marks), links } : null;
}

export function useReadingWikiLinks(surface: Surface | null, hits: readonly Hit[], current: number) {
  const editor = surface && !isSourceSurface(surface) && !surface.isDestroyed ? surface : null;
  const [, changed] = useReducer((revision: number) => revision + 1, 0);
  const doc = editor?.state.doc;
  const view = editor?.view;
  const projection = useMemo(() => (doc && view ? readingLinks(doc, view) : null), [doc, view]);
  useMarks(projection ? editor : null, layer, projection?.marks ?? null, changed);

  // Both lists are in document order. Highlight the visible control before
  // InlineFind scrolls, without replacing it when the query or active hit changes.
  useLayoutEffect(() => {
    if (!projection) return;
    let index = 0;
    const active = hits[current];
    for (const { from, to, chip } of projection.links) {
      if (!(chip?.dom instanceof HTMLElement)) continue;
      while (index < hits.length && hits[index]!.to <= from) index++;
      chip.dom.classList.toggle("editor-find-match", index < hits.length && hits[index]!.from < to);
      chip.dom.classList.toggle("editor-find-match-active", !!active && active.from < to && active.to > from);
    }
  }, [projection, hits, current]);
}
