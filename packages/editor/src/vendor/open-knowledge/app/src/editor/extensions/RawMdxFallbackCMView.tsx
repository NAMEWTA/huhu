/**
 * Architecture (Precedent #28 — direct PM dispatch, NOT y-codemirror.next): CM keystroke →
 * forwardUpdate → PM transaction → y-prosemirror → CRDT PM change → NodeView.update(node) →
 * computeChange → CM transaction Single `updating` boolean prevents feedback loops.
 */

import { Compartment } from '@codemirror/state';
import { EditorView as CMEditorView, keymap } from '@codemirror/view';
import type { NodeViewProps } from '@tiptap/core';
import type { Selection as PmSelection } from '@tiptap/pm/state';
import { NodeSelection, Selection } from '@tiptap/pm/state';
import { Trash2 } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useLayoutEffect, useRef } from 'react';
import {
  codeMirrorContentAttributes,
  relabelCodeMirrorContent,
} from '@/editor/code-mirror-content-attributes';
import { useConfigContext } from '@/lib/config-provider';
import { useOkFetch } from '@/lib/ok-fetch';
import { markUserTyping } from '../observers';
import { hostedWikiLinks, setWikiLinkHost } from '../plugins/wiki-link-source';
import { getEditorView } from '../utils/get-editor-view';
import { getYDoc } from '../utils/get-ydoc';
import { RawMdxFallbackFrame, useRawMdxLabels } from './RawMdxFallbackFrame';
import { computeChange } from './raw-mdx-text-change';
import { buildRawMdxUpgrade } from './raw-mdx-view-commands';
export { computeChange } from './raw-mdx-text-change';
export { tryParseUpgrade } from './raw-mdx-view-commands';
import { createNestedCMExtensions, darkTheme, lightTheme } from './nested-cm-extensions';

export function shouldEscapeNestedCM(
  cmView: CMEditorView,
  unit: 'line' | 'char',
  dir: -1 | 1,
): boolean {
  const { state } = cmView;
  const main = state.selection.main;
  if (!main.empty) return false;
  if (unit === 'line') {
    const line = state.doc.lineAt(main.head);
    return dir < 0 ? line.from === 0 : line.to === state.doc.length;
  }
  return dir < 0 ? main.head === 0 : main.head === state.doc.length;
}

type CMForwardAction =
  | { kind: 'noop' }
  | { kind: 'focus' }
  | { kind: 'selection'; anchor: number; head: number };

export function computeCMSelectionForwarding(opts: {
  pmSel: PmSelection;
  nodePos: number;
  nodeSize: number;
  cmDocLen: number;
  cmSel: { anchor: number; head: number };
  cmHasFocus: boolean;
}): CMForwardAction {
  const { pmSel, nodePos, nodeSize, cmDocLen, cmSel, cmHasFocus } = opts;

  if (pmSel instanceof NodeSelection && pmSel.from === nodePos) {
    return cmHasFocus ? { kind: 'noop' } : { kind: 'focus' };
  }

  const nodeStart = nodePos + 1;
  const nodeEnd = nodePos + nodeSize - 1;
  if (pmSel.from >= nodeStart && pmSel.to <= nodeEnd) {
    const anchor = Math.max(0, Math.min(pmSel.anchor - nodeStart, cmDocLen));
    const head = Math.max(0, Math.min(pmSel.head - nodeStart, cmDocLen));
    if (cmSel.anchor === anchor && cmSel.head === head && cmHasFocus) {
      return { kind: 'noop' };
    }
    return { kind: 'selection', anchor, head };
  }

  return { kind: 'noop' };
}

export function RawMdxFallbackView({ node, editor, getPos }: NodeViewProps) {
  const cmContainerRef = useRef<HTMLDivElement>(null);
  const cmViewRef = useRef<CMEditorView | null>(null);
  const updatingRef = useRef(false);
  const themeCompartmentRef = useRef(new Compartment());
  const wordWrapCompartmentRef = useRef(new Compartment());
  const { resolvedTheme } = useTheme();
  const { merged } = useConfigContext();
  const request = useOkFetch();
  const wordWrap = merged?.editor?.wordWrap ?? true;
  const labels = useRawMdxLabels(node);
  const contentLabel = labels.content;

  const forwardUpdate = (newText: string) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (pos === undefined) return;

    const pmView = getEditorView(editor);
    if (!pmView) return;

    const currentNode = pmView.state.doc.nodeAt(pos);
    if (!currentNode) return;
    if (currentNode.type.name !== 'rawMdxFallback') return;

    const start = pos + 1;
    const end = pos + currentNode.nodeSize - 1;

    updatingRef.current = true;
    try {
      const tr = pmView.state.tr;
      if (newText.length === 0) {
        tr.delete(start, end);
      } else {
        const textNode = pmView.state.schema.text(newText);
        tr.replaceWith(start, end, textNode);
      }
      pmView.dispatch(tr);
    } catch (err) {
      updatingRef.current = false;
      throw err;
    }
    updatingRef.current = false;
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: CM view mounts once imperatively; re-mount on deps change would destroy the editor state. Theme, word-wrap and the content label handled by separate compartment effects; content sync handled by PM→CM sync effect below.
  useLayoutEffect(() => {
    const container = cmContainerRef.current;
    if (!container) return;

    const themeCompartment = themeCompartmentRef.current;

    const undoRedoKeymap = keymap.of([
      {
        key: 'Mod-z',
        run: () => {
          editor.commands.undo();
          return true;
        },
      },
      {
        key: 'Mod-y',
        run: () => {
          editor.commands.redo();
          return true;
        },
      },
      {
        key: 'Mod-Shift-z',
        run: () => {
          editor.commands.redo();
          return true;
        },
      },
    ]);

    const escapeToPM = (dir: -1 | 1): boolean => {
      const pos = typeof getPos === 'function' ? getPos() : undefined;
      if (typeof pos !== 'number') return false;
      const pmView = getEditorView(editor);
      if (!pmView) return false;
      const currentNode = pmView.state.doc.nodeAt(pos);
      if (!currentNode) return false;
      if (currentNode.type.name !== 'rawMdxFallback') return false;
      const targetPos = dir < 0 ? pos : pos + currentNode.nodeSize;
      const selection = Selection.near(pmView.state.doc.resolve(targetPos), dir);
      pmView.dispatch(pmView.state.tr.setSelection(selection).scrollIntoView());
      pmView.focus();
      return true;
    };
    const escapeKeymap = keymap.of([
      {
        key: 'ArrowUp',
        run: (v) => (shouldEscapeNestedCM(v, 'line', -1) ? escapeToPM(-1) : false),
      },
      {
        key: 'ArrowLeft',
        run: (v) => (shouldEscapeNestedCM(v, 'char', -1) ? escapeToPM(-1) : false),
      },
      {
        key: 'ArrowDown',
        run: (v) => (shouldEscapeNestedCM(v, 'line', 1) ? escapeToPM(1) : false),
      },
      {
        key: 'ArrowRight',
        run: (v) => (shouldEscapeNestedCM(v, 'char', 1) ? escapeToPM(1) : false),
      },
    ]);

    const ydoc = getYDoc(editor);
    const extensions = createNestedCMExtensions({
      themeCompartment,
      resolvedTheme,
      ydoc: ydoc ?? undefined,
      wordWrapCompartment: wordWrapCompartmentRef.current,
      wordWrap,
      extraKeymaps: undoRedoKeymap,
    });
    extensions.push(escapeKeymap);
    extensions.push(hostedWikiLinks);
    extensions.push(codeMirrorContentAttributes(contentLabel));

    extensions.push(
      CMEditorView.updateListener.of((update) => {
        if (update.docChanged && !updatingRef.current) {
          forwardUpdate(update.state.doc.toString());
        }
        if (update.focusChanged && update.view.hasFocus && !updatingRef.current) {
          const pos = typeof getPos === 'function' ? getPos() : undefined;
          if (typeof pos !== 'number') return;
          const pmView = getEditorView(editor);
          if (!pmView) return;
          const currentSel = pmView.state.selection;
          if (currentSel instanceof NodeSelection && currentSel.from === pos) return;
          const currentNode = pmView.state.doc.nodeAt(pos);
          if (!currentNode) return;
          if (currentNode.type.name !== 'rawMdxFallback') return;
          updatingRef.current = true;
          try {
            pmView.dispatch(
              pmView.state.tr.setSelection(NodeSelection.create(pmView.state.doc, pos)),
            );
          } catch (err) {
            updatingRef.current = false;
            throw err;
          }
          updatingRef.current = false;
        }
        if (update.focusChanged && !update.view.hasFocus && !updatingRef.current) {
          const pos = typeof getPos === 'function' ? getPos() : undefined;
          if (typeof pos !== 'number') return;
          const pmView = getEditorView(editor);
          if (!pmView) return;
          const upgrade = buildRawMdxUpgrade(editor, pos, update.view.state.doc.toString());
          if (!upgrade) return;

          updatingRef.current = true;
          try {
            pmView.dispatch(upgrade);
          } catch (err) {
            updatingRef.current = false;
            throw err;
          }
          updatingRef.current = false;
        }
      }),
    );

    const cmView = new CMEditorView({
      doc: node.textContent,
      extensions,
      parent: container,
    });

    cmViewRef.current = cmView;

    const mark = () => markUserTyping();
    const dom = cmView.contentDOM;
    dom.addEventListener('keydown', mark);
    dom.addEventListener('paste', mark);
    dom.addEventListener('drop', mark);
    dom.addEventListener('cut', mark);
    const teardownTypingListeners = () => {
      dom.removeEventListener('keydown', mark);
      dom.removeEventListener('paste', mark);
      dom.removeEventListener('drop', mark);
      dom.removeEventListener('cut', mark);
    };

    return () => {
      teardownTypingListeners();
      setWikiLinkHost(cmView, null);
      cmView.destroy();
      cmViewRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const view = cmViewRef.current;
    if (view) setWikiLinkHost(view, request);
  }, [request]);

  useEffect(() => {
    const cmView = cmViewRef.current;
    if (!cmView) return;
    const theme = resolvedTheme === 'dark' ? darkTheme : lightTheme;
    cmView.dispatch({
      effects: themeCompartmentRef.current.reconfigure(theme),
    });
  }, [resolvedTheme]);

  useEffect(() => {
    const cmView = cmViewRef.current;
    if (!cmView) return;
    cmView.dispatch({
      effects: wordWrapCompartmentRef.current.reconfigure(
        wordWrap ? CMEditorView.lineWrapping : [],
      ),
    });
  }, [wordWrap]);

  useEffect(() => {
    const cmView = cmViewRef.current;
    if (!cmView) return;
    relabelCodeMirrorContent(cmView, contentLabel);
  }, [contentLabel]);

  useEffect(() => {
    const handler = () => {
      const pos = typeof getPos === 'function' ? getPos() : undefined;
      if (typeof pos !== 'number') return;
      const cmView = cmViewRef.current;
      if (!cmView) return;
      if (updatingRef.current) return;
      const pmView = getEditorView(editor);
      if (!pmView) return;
      const currentNode = pmView.state.doc.nodeAt(pos);
      if (!currentNode) return;

      const action = computeCMSelectionForwarding({
        pmSel: pmView.state.selection,
        nodePos: pos,
        nodeSize: currentNode.nodeSize,
        cmDocLen: cmView.state.doc.length,
        cmSel: {
          anchor: cmView.state.selection.main.anchor,
          head: cmView.state.selection.main.head,
        },
        cmHasFocus: cmView.hasFocus,
      });

      if (action.kind === 'noop') return;

      updatingRef.current = true;
      try {
        if (action.kind === 'selection') {
          cmView.dispatch({ selection: { anchor: action.anchor, head: action.head } });
        }
        if (!cmView.hasFocus) cmView.focus();
      } catch (err) {
        updatingRef.current = false;
        throw err;
      }
      updatingRef.current = false;
    };
    editor.on('selectionUpdate', handler);
    return () => {
      editor.off('selectionUpdate', handler);
    };
  }, [editor, getPos]);

  const textContent = node.textContent;
  useEffect(() => {
    const cmView = cmViewRef.current;
    if (!cmView || updatingRef.current) return;

    const oldText = cmView.state.doc.toString();
    const change = computeChange(oldText, textContent);
    if (!change) return;

    updatingRef.current = true;
    try {
      cmView.dispatch({
        changes: { from: change.from, to: change.to, insert: change.text },
      });
    } catch (err) {
      updatingRef.current = false;
      throw err;
    }
    updatingRef.current = false;
  }, [textContent]);

  return (
    <RawMdxFallbackFrame
      editor={editor} getPos={getPos} labels={labels}
      renderDelete={(onDelete, label) => (
        <button type="button" className="jsx-chrome-btn jsx-chrome-btn--delete" aria-label={label} onClick={onDelete}>
          <Trash2 size={12} />
        </button>
      )}
    >
      {/* biome-ignore lint/a11y/useSemanticElements: <fieldset> is for form-control groupings with <legend>; this div hosts CodeMirror's contenteditable .cm-content (which carries its own role="textbox"), and the wrapper's purpose is to give SR users an accessible name for the embedded editing surface — role="group" is the WAI-ARIA-correct primitive (matches SlashCommandMenu and Field). */}
      <div
        ref={cmContainerRef}
        className="raw-mdx-fallback-cm"
        role="group"
        aria-label={labels.content}
      />
    </RawMdxFallbackFrame>
  );
}
