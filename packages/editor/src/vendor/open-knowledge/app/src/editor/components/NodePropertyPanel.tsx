import { codeInputView } from '../../../../../../rich/code-input-view';
import { Button } from '@huhu/ui/controls';
import { Trans } from '@lingui/react/macro';
import type { NodeViewProps } from '@tiptap/core';
import { useLayoutEffect, useReducer, useState } from 'react';
import { getEditorView } from '../utils/get-editor-view';
import type { PropPanel } from './PropPanel';

type Panel = typeof PropPanel;
type PanelProps = Parameters<Panel>[0];
type Phase = 'closed' | 'waiting' | 'ready' | 'failed' | 'retrying';
export type PanelTarget = { anchor: Element; current(): boolean };
type Lease = { cancel(): void; dispose(): void };

// Only code is shared. A cancelled request unsubscribes immediately; the in-flight import
// does not retain its old document, node, selection or React state setter.
export function createNodePropertyPanel(load: () => Promise<Panel>) {
  let resolved: Panel | undefined;
  let flight: Promise<Panel> | undefined;
  const listeners = new Set<(ok: boolean) => void>();
  const documents = new WeakMap<Document, Lease>();
  function subscribeCode(notify: (ok: boolean) => void) {
    listeners.add(notify);
    if (!flight) {
      const current = Promise.resolve().then(load);
      flight = current;
      function publish(panel?: Panel) {
        if (flight !== current) return;
        resolved = panel;
        flight = undefined;
        const pending = [...listeners];
        listeners.clear();
        for (const listener of pending) queueMicrotask(() => listener(!!panel));
      }
      void current.then(
        (panel) => publish(panel),
        () => publish(),
      );
    }
    return () => {
      listeners.delete(notify);
    };
  }

  type PanelMachine = {
    setOpen(value: boolean): void;
    suspend(): void;
    resume(): void;
    status(): Phase;
    panel(): Panel;
    radixOpen(next: boolean): boolean;
  };
  type TriggerCapture = {
    onPointerDownCapture(event: { button: number }): void;
    onPointerCancelCapture(): void;
    onKeyDownCapture(event: { key: string; nativeEvent: { isComposing?: boolean } }): void;
    onClick(): void;
  };
  type Binding = {
    triggerCapture: TriggerCapture;
    owner: object;
    identity: string;
    read(): PanelTarget | null;
    present: boolean;
    machine?: PanelMachine;
    setOpen(value: boolean): void;
    radixOpen(value: boolean): boolean;
  };
  const Closed: Panel = () => null;
  function machine(binding: Binding, redraw: () => void): PanelMachine {
    // Radix Presence may still be animating the last actual fields after open becomes false.
    let displayed: Panel = Closed;
    let phase: Phase = 'closed';
    let sawTrigger = false,
      laterGesture = false;
    let outstanding: Lease | undefined;
    function change(next: Phase) {
      if (next === phase) return;
      phase = next;
      if (next === 'ready' && resolved) displayed = resolved;
      if (next === 'failed') displayed = ErrorPanel;
      if (binding.present) redraw();
    }
    function close() {
      outstanding?.dispose();
      sawTrigger = false;
      laterGesture = false;
      change('closed');
    }
    function start() {
      const intent = binding.read();
      if (!intent?.current()) {
        close();
        return;
      }
      const { anchor } = intent;
      const doc = anchor.ownerDocument;
      documents.get(doc)?.cancel();
      if (resolved) {
        change('ready');
        return;
      }
      const retrying = phase === 'failed' || phase === 'retrying';
      const focused = doc.activeElement;
      let unsubscribe: () => void = () => {};
      function escape(event: KeyboardEvent) {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key !== 'Escape') {
          if ((event.key === 'Enter' || event.key === ' ') && event.composedPath().includes(anchor))
            laterGesture = true;
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        close();
      }
      function outside(event: Event) {
        if (event.composedPath().includes(anchor)) {
          if (event.type === 'pointerdown') laterGesture = true;
          return;
        }
        if (
          event.type === 'focusin' &&
          focused !== doc.body &&
          focused?.contains(anchor) &&
          event.target === focused
        )
          return;
        if (!retrying) close(); // on retry the already mounted Radix popover owns outside dismissal
      }
      function hidden() {
        if (doc.hidden) close();
      }
      const ticket: Lease = {
        cancel: close,
        dispose() {
          unsubscribe();
          doc.removeEventListener('keydown', escape, true);
          doc.removeEventListener('pointerdown', outside, true);
          doc.removeEventListener('focusin', outside, true);
          doc.removeEventListener('visibilitychange', hidden);
          doc.defaultView?.removeEventListener('pagehide', close);
          if (documents.get(doc) === ticket) documents.delete(doc);
          if (outstanding === ticket) outstanding = undefined;
        },
      };
      outstanding = ticket;
      documents.set(doc, ticket);
      doc.addEventListener('keydown', escape, true);
      doc.addEventListener('pointerdown', outside, true);
      doc.addEventListener('focusin', outside, true);
      doc.addEventListener('visibilitychange', hidden);
      doc.defaultView?.addEventListener('pagehide', close);
      change(retrying ? 'retrying' : 'waiting');
      unsubscribe = subscribeCode((ok) => {
        if (!binding.present || outstanding !== ticket || documents.get(doc) !== ticket) return;
        if (!intent.current()) {
          close();
          return;
        }
        ticket.dispose();
        change(ok ? 'ready' : 'failed');
      });
    }
    function ErrorPanel({ onDismiss }: PanelProps) {
      return (
        <div role="alert" className="flex items-center gap-2">
          <span>
            <Trans>Error</Trans>
          </span>
          <Button
            controlSize="compact"
            type="button"
            onClick={() => {
              if (phase === 'failed') start();
            }}
          >
            <Trans>Retry</Trans>
          </Button>
          <Button controlSize="compact" variant="ghost" type="button" onClick={onDismiss}>
            <Trans>Cancel</Trans>
          </Button>
        </div>
      );
    }
    return {
      setOpen(value: boolean) {
        if (!value) close();
        else if (phase === 'closed') start();
      },
      suspend() {
        outstanding?.dispose();
      },
      resume() {
        if (phase === 'waiting' || phase === 'retrying') start();
      },
      status() {
        return phase;
      },
      panel() {
        return displayed;
      },
      radixOpen(next: boolean) {
        if (!next) return false;
        // NodeSelection can auto-request during pointerdown, before the SAME click reaches
        // the Radix trigger. Acknowledge that first trigger; only a later activation toggles it off.
        if (phase === 'waiting' && (sawTrigger || laterGesture)) return false;
        sawTrigger = true;
        return true;
      },
    };
  }

  return function usePropertyPanel(
    owner: object,
    identity: string,
    target: () => PanelTarget | null,
  ) {
    const [, redraw] = useReducer((value: number) => value + 1, 0);
    // Closed document nodes do not allocate a state machine or a subscription.
    const [binding] = useState<Binding>(() => {
      let closedAtActivation = false;
      let clickSerial = 0;
      let preserveClick = 0;
      const begin = () => {
        closedAtActivation = (entry.machine?.status() ?? 'closed') === 'closed';
      };
      const entry: Binding = {
        triggerCapture: {
          onPointerDownCapture(event) {
            if (event.button === 0) begin();
          },
          onPointerCancelCapture() {
            closedAtActivation = false;
          },
          onKeyDownCapture(event) {
            if (!event.nativeEvent.isComposing && (event.key === 'Enter' || event.key === ' '))
              begin();
          },
          onClick() {
            const token = ++clickSerial;
            // A cached field may already be visible because the SAME pointer selected its node.
            // Radix Slot composes this bubble handler and the toggle in one listener. A native
            // click can drain microtasks between capture and bubble, losing the one-click guard.
            preserveClick = closedAtActivation && entry.machine?.status() === 'ready' ? token : 0;
            closedAtActivation = false;
            if (preserveClick)
              queueMicrotask(() => {
                if (preserveClick === token) preserveClick = 0;
              });
          },
        },
        owner,
        identity,
        read: target,
        present: false,
        setOpen(value) {
          if (!entry.present) return;
          if (value && !entry.machine) entry.machine = machine(entry, redraw);
          entry.machine?.setOpen(value);
        },
        radixOpen(value) {
          if (!entry.present) return false;
          if (!value && preserveClick) {
            preserveClick = 0;
            return true;
          }
          if (!value) return false;
          entry.machine ??= machine(entry, redraw);
          return entry.machine.radixOpen(value);
        },
      };
      return entry;
    });
    useLayoutEffect(() => {
      const changed = binding.owner !== owner || binding.identity !== identity;
      binding.owner = owner;
      binding.identity = identity;
      binding.read = target;
      if (changed) binding.machine?.setOpen(false);
    });
    useLayoutEffect(() => {
      binding.present = true;
      binding.machine?.resume();
      return () => {
        binding.present = false;
        binding.machine?.suspend();
      };
    }, [binding]);
    const phase = binding.machine?.status() ?? 'closed';
    return {
      open: phase === 'ready' || phase === 'failed' || phase === 'retrying',
      pending: phase === 'waiting',
      setOpen: binding.setOpen,
      radixOpen: binding.radixOpen,
      triggerCapture: binding.triggerCapture,
      Panel: binding.machine?.panel() ?? Closed,
    };
  };
}

const useRequestedPanel = createNodePropertyPanel(
  codeInputView(() => import('./PropPanel').then((module) => module.PropPanel)),
);

export function readNodePropertyTarget(
  editor: NodeViewProps['editor'],
  node: NodeViewProps['node'],
  getPos: NodeViewProps['getPos'],
): PanelTarget | null {
  const original = getEditorView(editor);
  if (!original || original.isDestroyed) return null;
  const view = original;
  function position() {
    let pos: number | undefined;
    try {
      pos = getPos();
    } catch (error) {
      // ProseMirror can invalidate a NodeView's position before its asynchronous resource settles.
      if (error instanceof RangeError) return null;
      throw error;
    }
    return typeof pos === 'number' &&
      Number.isInteger(pos) &&
      pos >= 0 &&
      pos < view.state.doc.content.size &&
      view.state.doc.nodeAt(pos)?.eq(node)
      ? pos
      : null;
  }
  const pos = position();
  if (pos === null) return null;
  const root = view.nodeDOM(pos);
  const anchor = root?.nodeType === 1 ? (root as Element) : root?.parentElement;
  if (!anchor) return null;
  return {
    anchor,
    current() {
      if (
        getEditorView(editor) !== view ||
        view.isDestroyed ||
        !anchor.isConnected ||
        anchor.closest('[inert],[hidden]')
      )
        return false;
      const live = position();
      return live !== null && view.nodeDOM(live) === root;
    },
  };
}

export function useNodePropertyPanel(
  editor: NodeViewProps['editor'],
  node: NodeViewProps['node'],
  getPos: NodeViewProps['getPos'],
  identity: string,
) {
  return useRequestedPanel(editor, identity, () => readNodePropertyTarget(editor, node, getPos));
}
