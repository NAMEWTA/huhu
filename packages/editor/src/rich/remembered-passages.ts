import { Compartment, StateEffect, StateField } from "@codemirror/state";
import { Decoration as SourceDecoration, EditorView } from "@codemirror/view";
import type { KnowledgePassage } from "@huhu/contracts";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEffect } from "react";
import { buildTextIndex, findRangeInIndex } from "@/comments/anchor-search";
import { getEditorForDoc, subscribeEditorRegistry } from "@/editor/active-editor";
import { getMarkdownSourceViewForDoc, subscribeFullPageCmViewRegistry } from "@/editor/full-page-cm-views";
import { commentQuoteText } from "@inkeep/open-knowledge-core/comments/leaf-text";
import { findAllPassages } from "@inkeep/open-knowledge-core/comments/passage-match";
import type { EditorViewMode } from "./RichMarkdownEditor";

const className = "editor-remembered-passage";
const pluginKey = new PluginKey<DecorationSet>("huhu-remembered-passages");
const compartment = new Compartment();

export function rememberedPassageDecorations(doc: ProseMirrorNode, passages: readonly KnowledgePassage[]) {
  const index = buildTextIndex(doc);
  const marks = passages.flatMap(({ exact, prefix, suffix }) => {
    const range = findRangeInIndex(index, exact, { prefix, suffix, requireUnique: true });
    if (!range || range.from >= range.to) return [];
    const rendered = commentQuoteText(doc, range.from, range.to);
    if (!findAllPassages(rendered, exact, { syntaxIn: "needle" }).some(({ start, end }) => start === 0 && end === rendered.length)) return [];
    return [Decoration.inline(range.from, range.to, { nodeName: "mark", class: className })];
  });
  return DecorationSet.create(doc, marks);
}

export function useRememberedPassages(docName: string, mode: EditorViewMode, value: string, passages: readonly KnowledgePassage[] | undefined) {
  useEffect(() => {
    const matching = passages?.filter(({ exact, start, end }) => value.slice(start, end) === exact);
    if (!matching?.length) return;
    if (mode === "source") {
      let current: EditorView | null = null;
      const clear = () => {
        if (current?.dom.isConnected && compartment.get(current.state) !== undefined) {
          current.dispatch({ effects: compartment.reconfigure([]) });
        }
        current = null;
      };
      const attach = () => {
        const view = getMarkdownSourceViewForDoc(docName);
        if (!view || view === current) return;
        clear();
        current = view;
        const sourceOffset = (offset: number) => (value.includes("\r") ? value.slice(0, offset).replace(/\r\n?/g, "\n").length : offset);
        const ranges = matching.flatMap(({ exact, start, end }) => {
          const from = sourceOffset(start);
          const to = sourceOffset(end);
          return view.state.sliceDoc(from, to) === exact.replace(/\r\n?/g, "\n") ? [SourceDecoration.mark({ tagName: "mark", class: className }).range(from, to)] : [];
        });
        const field = StateField.define({
          create: () => SourceDecoration.set(ranges, true),
          update: (decorations, tx) => (tx.docChanged ? SourceDecoration.none : decorations),
          provide: (state) => EditorView.decorations.from(state),
        });
        view.dispatch({ effects: compartment.get(view.state) === undefined ? StateEffect.appendConfig.of(compartment.of(field)) : compartment.reconfigure(field) });
      };
      attach();
      const stop = subscribeFullPageCmViewRegistry(attach);
      return () => {
        stop();
        clear();
      };
    }

    let current = getEditorForDoc(docName);
    const clear = () => {
      if (current && !current.isDestroyed) current.unregisterPlugin(pluginKey);
    };
    const attach = () => {
      const editor = getEditorForDoc(docName);
      if (!editor || editor.isDestroyed || pluginKey.get(editor.state)) return;
      current = editor;
      editor.registerPlugin(
        new Plugin<DecorationSet>({
          key: pluginKey,
          state: {
            init: (_, state) => rememberedPassageDecorations(state.doc, matching),
            apply: (transaction, currentMarks) => (transaction.docChanged ? rememberedPassageDecorations(transaction.doc, matching) : currentMarks),
          },
          props: { decorations: (state) => pluginKey.getState(state) },
        }),
      );
    };
    attach();
    const stop = subscribeEditorRegistry(attach);
    return () => {
      stop();
      clear();
    };
  }, [docName, mode, value, passages]);
}
