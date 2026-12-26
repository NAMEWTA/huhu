import { Button } from '@huhu/ui/controls';
import { Trash2 } from 'lucide-react';
import { useLingui } from '@lingui/react/macro';
import type { NodeViewProps } from '@tiptap/core';
import { Selection } from '@tiptap/pm/state';
import { NodeViewContent } from '@tiptap/react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useConfigContext } from '@/lib/config-provider';
import { markUserTyping } from '../observers';
import { getEditorView } from '../utils/get-editor-view';
import { RawMdxFallbackFrame, useRawMdxLabels } from './RawMdxFallbackFrame';
import { buildRawMdxUpgrade } from './raw-mdx-view-commands';
import { rawMdxView } from './raw-mdx-view-runtime';

const marker = '[data-raw-pm-source]';
function asElement(target: EventTarget | Node | null | undefined): Element | null {
  if (!target || !('nodeType' in target)) return null;
  return target.nodeType === 1 ? target as Element : (target as Node).parentElement;
}
export function isRawPmSource(target: EventTarget | Node | null | undefined): boolean {
  return !!asElement(target)?.closest(marker);
}
export function observesRawSelection(target: Node): boolean {
  const doc = target.ownerDocument;
  const selected = doc?.getSelection();
  return isRawPmSource(target) || !!(selected && (isRawPmSource(selected.anchorNode) || isRawPmSource(selected.focusNode)));
}
function focusedBody(root: HTMLElement | null): boolean {
  if (!root) return false;
  const doc = root.ownerDocument;
  if (root.contains(doc.activeElement)) return true;
  const editor = root.closest('.ProseMirror');
  if (!editor || doc.activeElement !== editor) return false;
  const selection = doc.getSelection();
  return !!selection && (root.contains(selection.anchorNode) || root.contains(selection.focusNode));
}

/** Cold or late unsupported MDX always has a synchronous editable source while
 * its enhanced editor transfers. Its actual PM contentDOM owns the undo/CRDT
 * state; there is no second text buffer, placeholder, or persistence job. */
export function RawMdxViewOwner(props: NodeViewProps) {
  const { node, editor, getPos } = props;
  const state = useSyncExternalStore(rawMdxView.subscribe, rawMdxView.get, rawMdxView.get);
  const body = useRef<HTMLDivElement>(null);
  const composing = useRef(false);
  const live = useRef(true);
  const [editing, setEditing] = useState(false);
  const labels = useRawMdxLabels(node);
  const { t } = useLingui();
  const { merged } = useConfigContext();
  const wordWrap = merged?.editor?.wordWrap ?? true;
  const updateLease = useCallback(() => {
    if (live.current) setEditing(composing.current || focusedBody(body.current));
  }, []);
  useEffect(() => {
    live.current = true;
    const document = body.current?.ownerDocument;
    document?.addEventListener('selectionchange', updateLease);
    return () => { live.current = false; document?.removeEventListener('selectionchange', updateLease); };
  }, [updateLease]);
  // Read live focus as well: a promise may resolve within the same input turn before
  // React has committed a focus/composition state update.
  if (state.state === 'ready' && !editing && !composing.current && !focusedBody(body.current)) {
    const Native = state.view;
    return <Native {...props} />;
  }
  const readablePos = () => {
    try { const pos = typeof getPos === 'function' ? getPos() : undefined; return typeof pos === 'number' ? pos : undefined; }
    catch (cause) { if (cause instanceof RangeError) return undefined; throw cause; }
  };
  const activeRange = () => {
    const pos = readablePos(), view = getEditorView(editor);
    if (pos === undefined || !view || editor.isDestroyed || !editor.isEditable) return null;
    const active = view.state.doc.nodeAt(pos);
    if (active?.type.name !== 'rawMdxFallback') return null;
    const range = view.state.selection;
    if (range.from < pos + 1 || range.to > pos + active.nodeSize - 1) return null;
    return {view,range,pos,active};
  };
  const insertLiteral = (text: string) => {
    const now=activeRange(); if (!now) return false;
    now.view.dispatch(now.view.state.tr.insertText(text,now.range.from,now.range.to).scrollIntoView());
    return true;
  };
  return (
    <RawMdxFallbackFrame editor={editor} getPos={getPos} labels={labels}
      renderDelete={(onClick, label) => <Button controlSize="micro" variant="ghost" icon={Trash2} aria-label={label} onClick={onClick} />}
    >
      <div ref={body} className="raw-mdx-fallback-cm" role="group" aria-label={labels.content}
        onBeforeInputCapture={markUserTyping}
        onFocusCapture={updateLease}
        onBlurCapture={() => { queueMicrotask(() => {
          if (!live.current || composing.current || focusedBody(body.current)) return;
          const pos = readablePos(), view = getEditorView(editor);
          if (view && pos !== undefined && !editor.isDestroyed) {
            const active = view.state.doc.nodeAt(pos);
            if (active?.type.name === 'rawMdxFallback') {
              const upgrade = buildRawMdxUpgrade(editor, pos, active.textContent);
              if (upgrade) view.dispatch(upgrade);
            }
          }
          updateLease();
        }); }}
        onCompositionStartCapture={() => { composing.current = true; updateLease(); }}
        onCompositionEndCapture={() => { composing.current = false; queueMicrotask(updateLease); }}
        onKeyDownCapture={(event) => {
          if (!isRawPmSource(event.target)) return;
          markUserTyping();
          if (composing.current || event.nativeEvent.isComposing || event.key === 'Process') return;
          const key = event.key.toLowerCase(), mod = event.metaKey || event.ctrlKey;
          if (mod && !event.altKey && (key === 'z' || key === 'y')) {
            event.preventDefault(); event.stopPropagation();
            if (key === 'y' || event.shiftKey) editor.commands.redo(); else editor.commands.undo();
            return;
          }
          if (event.key === 'Enter' && !mod && !event.altKey && insertLiteral('\n')) {
            event.preventDefault(); event.stopPropagation(); return;
          }
          if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key) || mod || event.altKey || event.shiftKey) return;
          const now=activeRange(); if (!now || !now.range.empty) return;
          const idx = now.range.head - (now.pos+1), txt=now.active.textContent;
          const previous=event.key === 'ArrowLeft' || event.key === 'ArrowUp';
          const exit = event.key === 'ArrowLeft' ? idx===0 : event.key === 'ArrowRight' ? idx===txt.length
            : previous ? !txt.slice(0,idx).includes('\n') : !txt.slice(idx).includes('\n');
          if (exit) {
            event.preventDefault(); event.stopPropagation();
            now.view.dispatch(now.view.state.tr.setSelection(Selection.near(now.view.state.doc.resolve(previous ? now.pos : now.pos+now.active.nodeSize),previous ? -1 : 1)).scrollIntoView());
            now.view.focus();
          }
        }}
        onPasteCapture={(event) => {
          if (!isRawPmSource(event.target)) return;
          markUserTyping();
          if (!composing.current && event.clipboardData.types.includes('text/plain') && insertLiteral(event.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n'))) {
            event.preventDefault(); event.stopPropagation();
          }
        }}
        onDropCapture={markUserTyping} onCutCapture={markUserTyping}
      >
        <NodeViewContent<'pre'> as="pre" data-raw-pm-source="" role="textbox" aria-label={labels.content}
          aria-multiline="true" aria-readonly={!editor.isEditable} contentEditable={editor.isEditable}
          spellCheck={false} className={wordWrap ? 'font-mono whitespace-pre-wrap' : 'font-mono whitespace-pre overflow-x-auto'} />
      </div>
      {state.state === 'failed' && (
        <div contentEditable={false}>
          <span role="status">{t`The enhanced source editor could not load. You can still edit this block.`}</span>
          <Button type="button" controlSize="compact" onClick={() => {
            const source = body.current?.querySelector<HTMLElement>(marker);
            if (source?.isConnected && !source.closest('[hidden], [inert]') && !editor.isDestroyed) {
              source.focus({ preventScroll: true });
              updateLease();
            }
            void rawMdxView.request().catch(() => undefined);
          }}>{t`Retry`}</Button>
        </div>
      )}
    </RawMdxFallbackFrame>
  );
}
