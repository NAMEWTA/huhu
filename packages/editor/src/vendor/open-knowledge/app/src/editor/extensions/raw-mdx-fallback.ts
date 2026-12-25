/**
 * Direct PM dispatch pattern (Precedent #28), NOT y-codemirror.next. The RawMdxFallbackView's
 * selectionUpdate effect (Precedent #31) then forwards focus + caret into the nested CM.
 */
import { RawMdxFallback as BaseRawMdxFallback } from '@inkeep/open-knowledge-core/extensions/raw-mdx-fallback';
import type { Editor } from '@tiptap/core';
import type { EditorState } from '@tiptap/pm/state';
import { Selection } from '@tiptap/pm/state';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { RawMdxViewOwner, isRawPmSource, observesRawSelection } from './raw-mdx-view-owner';
import { rawMdxView } from './raw-mdx-view-runtime';

export function computeArrowIntoTargetAtBoundary(
  state: EditorState,
  dir: 'up' | 'down' | 'left' | 'right',
): Selection | null {
  if (!state.selection.empty) return null;
  const side: -1 | 1 = dir === 'up' || dir === 'left' ? -1 : 1;
  const $head = state.selection.$head;
  const boundary = side > 0 ? $head.after() : $head.before();
  if (typeof boundary !== 'number') return null;
  const nextSel = Selection.near(state.doc.resolve(boundary), side);
  if (nextSel.$head?.parent.type.name === 'rawMdxFallback') {
    return nextSel;
  }
  return null;
}

function arrowIntoRawMdxFallback(editor: Editor, dir: 'up' | 'down' | 'left' | 'right'): boolean {
  const { state, view } = editor;
  if (!view.endOfTextblock(dir)) return false;
  const nextSel = computeArrowIntoTargetAtBoundary(state, dir);
  if (!nextSel) return false;
  view.dispatch(state.tr.setSelection(nextSel));
  return true;
}

export const RawMdxFallback = BaseRawMdxFallback.extend({
  // The temporary native PM contentDOM must retain literal spaces, tabs and newlines.
  whitespace: 'pre',

  addKeyboardShortcuts() {
    return {
      ArrowLeft: ({ editor }) => arrowIntoRawMdxFallback(editor, 'left'),
      ArrowRight: ({ editor }) => arrowIntoRawMdxFallback(editor, 'right'),
      ArrowUp: ({ editor }) => arrowIntoRawMdxFallback(editor, 'up'),
      ArrowDown: ({ editor }) => arrowIntoRawMdxFallback(editor, 'down'),
    };
  },

  addNodeView() {
    const render = ReactNodeViewRenderer(RawMdxViewOwner, {
      // Native CM forwards its own transactions; only the live PM editing surface delegates
      // ordinary DOM edits and selections to the document's existing ProseMirror view.
      stopEvent: ({ event }) => !isRawPmSource(event.target),
      ignoreMutation: ({ mutation }) => mutation.type === 'selection'
        ? !observesRawSelection(mutation.target) : !isRawPmSource(mutation.target),
    });
    return (props) => {
      // Actual ProseMirror node construction, before the view's first paint. Ordinary
      // notes do not scan or request this module; a slow enhanced view cannot stall
      // the document or the synchronous, Yjs-bound editable source for this node.
      rawMdxView.begin();
      return render(props);
    };
  },
});
