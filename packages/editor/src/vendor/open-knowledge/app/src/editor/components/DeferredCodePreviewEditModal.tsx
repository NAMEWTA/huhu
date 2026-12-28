import { codeInputView } from '../../../../../../rich/code-input-view';
import { Button } from '@huhu/ui/controls';
import { useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import type { CodePreviewEditModalProps } from './CodePreviewEditModal';

type Modal = ComponentType<CodePreviewEditModalProps>;
type ModalLease = { ready: boolean; cancel(): void };
type DeferredProps = CodePreviewEditModalProps & {
  owner: object;
  identity: string;
  ownerDocument(): Document;
  openingTrigger?(): HTMLElement | null;
  labels: { error: string; retry: string; cancel: string };
};

// Loading belongs to an actual edit intent, never the existence of a preview in the document.
export function createDeferredCodePreviewEditModal(load: () => Promise<Modal>) {
  const owners = new WeakMap<Document, ModalLease>();
  let resolved: Modal | null = null;
  let pending: Promise<Modal> | null = null;
  function resolveModal() {
    if (resolved) return Promise.resolve(resolved);
    if (!pending) {
      const request = Promise.resolve().then(load);
      pending = request;
      void request.then(
        (result) => {
          if (pending === request) {
            resolved = result;
            pending = null;
          }
        },
        () => {
          if (pending === request) pending = null;
        },
      );
    }
    return pending;
  }

  return function DeferredCodePreviewEditModal({
    owner,
    identity,
    ownerDocument,
    openingTrigger,
    labels,
    ...props
  }: DeferredProps) {
    const [Mounted, setMounted] = useState<Modal | null>(null);
    const [phase, setPhase] = useState<'closed' | 'waiting' | 'ready' | 'failed'>('closed');
    const [attempt, setAttempt] = useState(0);
    const callbacks = useRef({ ownerDocument, openingTrigger, change: props.onOpenChange });
    const original = useRef<Element | null>(null);
    const priorOpen = useRef(false);
    const lastLease = useRef<ModalLease | null>(null);
    const previous = useRef({ owner, identity });
    const failure = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
      callbacks.current = { ownerDocument, openingTrigger, change: props.onOpenChange };
    });
    function restoreOpeningFocus(): boolean {
      const target = original.current;
      const view = target?.ownerDocument.defaultView;
      if (
        !target?.isConnected ||
        !view ||
        !(target instanceof view.HTMLElement) ||
        target.closest('[inert], [hidden]')
      )
        return false;
      const current = owners.get(target.ownerDocument);
      if (current && current !== lastLease.current) return false;
      target.focus({ preventScroll: true });
      return target.matches(':focus') || target.ownerDocument.activeElement === target;
    }
    useLayoutEffect(() => {
      const changed = previous.current.owner !== owner || previous.current.identity !== identity;
      previous.current = { owner, identity };
      if (!props.open || changed) {
        setPhase('closed');
        priorOpen.current = false;
        if (changed && props.open) callbacks.current.change(false);
        return;
      }
      const doc = callbacks.current.ownerDocument();
      const prior = owners.get(doc);
      if (prior?.ready) {
        setPhase('closed');
        callbacks.current.change(false);
        return;
      }
      prior?.cancel();
      if (!priorOpen.current || !original.current?.isConnected) {
        const explicit = callbacks.current.openingTrigger?.();
        let focused: Element | null =
          explicit?.isConnected && explicit.ownerDocument === doc ? explicit : doc.activeElement;
        while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
        original.current = focused;
      }
      priorOpen.current = true;
      let live = true;
      const lease: ModalLease = {
        ready: false,
        cancel() {
          if (!live) return;
          dispose();
          setPhase('closed');
          callbacks.current.change(false);
        },
      };
      function escape(event: KeyboardEvent) {
        if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229) return;
        event.preventDefault();
        event.stopPropagation();
        if (failure.current?.contains(doc.activeElement)) restoreOpeningFocus();
        lease.cancel();
      }
      function departed(event: Event) {
        const target = original.current;
        if (
          target &&
          target !== doc.body &&
          event.target !== doc.body &&
          !event.composedPath().includes(target)
        )
          lease.cancel();
      }
      function detachPending() {
        doc.removeEventListener('keydown', escape, true);
        doc.removeEventListener('pointerdown', departed, true);
        doc.removeEventListener('focusin', departed, true);
      }
      function dispose() {
        live = false;
        detachPending();
        if (owners.get(doc) === lease) owners.delete(doc);
      }
      function reveal(result: Modal) {
        if (!live || owners.get(doc) !== lease) return;
        detachPending();
        lease.ready = true;
        setMounted(() => result);
        setPhase('ready');
      }
      lastLease.current = lease;
      owners.set(doc, lease);
      if (resolved) reveal(resolved);
      else {
        setPhase('waiting');
        doc.addEventListener('keydown', escape, true);
        doc.addEventListener('pointerdown', departed, true);
        doc.addEventListener('focusin', departed, true);
        void resolveModal().then(reveal, () => {
          if (!live || owners.get(doc) !== lease) return;
          doc.removeEventListener('pointerdown', departed, true);
          doc.removeEventListener('focusin', departed, true);
          setPhase('failed');
        });
      }
      return dispose;
    }, [attempt, identity, owner, props.open]);

    if (props.open && phase === 'failed')
      return (
        <span contentEditable={false} role="alert" ref={failure} data-code-preview-load-error="">
          {props.title}: {labels.error}{' '}
          <Button
            controlSize="compact"
            type="button"
            onClick={() => {
              restoreOpeningFocus();
              setAttempt((n) => n + 1);
            }}
          >
            {labels.retry}
          </Button>
          <Button
            controlSize="compact"
            variant="ghost"
            type="button"
            onClick={() => {
              restoreOpeningFocus();
              props.onOpenChange(false);
            }}
          >
            {labels.cancel}
          </Button>
        </span>
      );
    // After the first real opening keep the original Radix owner available for its normal close
    // animation, keyboard handlers, draft reset and focus restoration. Never mount it on speculation.
    return Mounted ? (
      <Mounted
        {...props}
        restoreOpeningFocus={restoreOpeningFocus}
        open={props.open && phase === 'ready'}
      />
    ) : null;
  };
}

export const DeferredCodePreviewEditModal = createDeferredCodePreviewEditModal(
  codeInputView(() => import('./CodePreviewEditModal').then((module) => module.CodePreviewEditModal)),
);
