import { codeMirrorView } from '../../../../../../rich/codemirror-view';
import type { NodeViewProps } from '@tiptap/core';
import type { ComponentType } from 'react';

type View = ComponentType<NodeViewProps>;
type Snapshot = { state: 'cold' | 'loading' | 'failed' } | { state: 'ready'; view: View };

export function createRawMdxViewOwner(importer: () => Promise<View>) {
  let current: Snapshot = { state: 'cold' };
  let pending: Promise<View> | undefined;
  const listeners = new Set<() => void>();
  const publish = (next: Snapshot) => {
    current = next;
    for (const listener of listeners) listener();
  };
  const request = () => {
    if (current.state === 'ready') return Promise.resolve(current.view);
    if (pending) return pending;
    // Set pending first, so synchronous React/store subscribers cannot issue a second request.
    pending = Promise.resolve().then(importer).then(
      (view) => { pending = undefined; publish({ state: 'ready', view }); return view; },
      (cause: unknown) => { pending = undefined; publish({ state: 'failed' }); throw cause; },
    );
    publish({ state: 'loading' });
    return pending;
  };
  return {
    get: () => current,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    request,
    begin() {
      // A rerender, a second node, or a hidden/show transition must not redo an
      // offline transfer. Only the real Retry control starts another attempt.
      if (current.state === 'cold') void request().catch(() => undefined);
    },
  };
}

export const rawMdxView = createRawMdxViewOwner(
  codeMirrorView(() => import('./RawMdxFallbackCMView').then((module) => module.RawMdxFallbackView)),
);
