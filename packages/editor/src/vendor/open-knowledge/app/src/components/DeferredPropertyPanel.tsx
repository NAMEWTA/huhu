import { detectOpenFencePrefix, FRONTMATTER_RE, touchesFmRegion } from '@inkeep/open-knowledge-core/extensions/frontmatter';
import { Trans } from '@lingui/react/macro';
import { type ComponentType, createContext, use, useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { YTextEvent } from 'yjs';
import { PropertyPanelController, type PropertyPanelProps } from '@/components/PropertyPanelController';
import type { ReadonlyPropertyPanelProps } from '@/components/ReadonlyPropertyPanelController';
import type { PropertyRowsProps, ReadonlyPropertyRowsProps } from '@/components/property-rows-contract';
import { Button } from '@/components/ui/button';

type DemandState<T> = { status: 'loading' | 'failed' } | { status: 'ready'; value: T };

// Share the actual module request across panels, not the document/draft state.
// Rejections are never cached. A closed or replaced panel never receives state.
function createDemand<T>(load: () => Promise<T>) {
  let loaded: T | undefined;
  let pending: Promise<T> | null = null;
  function request(): Promise<T> {
    if (loaded !== undefined) return Promise.resolve(loaded);
    if (pending === null) {
      pending = Promise.resolve().then(load).then(
        (value) => { loaded = value; pending = null; return value; },
        (error: unknown) => { pending = null; throw error; },
      );
    }
    return pending;
  }
  return function useDemand(provider?: PropertyPanelProps['provider']) {
    const [state, setState] = useState<DemandState<T>>(() =>
      loaded === undefined ? { status: 'loading' } : { status: 'ready', value: loaded },
    );
    const [requested, setRequested] = useState(false);
    const fenced = useHasFence(state.status === 'ready' ? undefined : provider);
    const enabled = !provider || requested || fenced;
    useLayoutEffect(() => {
      if (!enabled || state.status !== 'loading') return;
      let live = true;
      void request().then(
        (value) => { if (live) setState({ status: 'ready', value }); },
        () => { if (live) setState({ status: 'failed' }); },
      );
      return () => { live = false; };
    }, [enabled, state.status]);
    return {
      state,
      fenced,
      retry: () => setState({ status: 'loading' }),
      requestDocument: () => {
        if (state.status === 'failed') setState({ status: 'loading' });
        setRequested(true);
      },
    };
  };
}

// Before the binding is available, source edits can still introduce or remove
// a fence. Once bound, let the existing Y.Text observer own all subsequent edits.
function useHasFence(provider?: PropertyPanelProps['provider']) {
  const text = provider?.document.getText('source');
  const subscribe = useCallback((notify: () => void) => {
    if (!text) return () => {};
    let opening = detectOpenFencePrefix(text.toString());
    const changed = (event: YTextEvent) => {
      if (!touchesFmRegion(event, 0, opening)) return;
      opening = detectOpenFencePrefix(text.toString());
      notify();
    };
    text.observe(changed);
    return () => text.unobserve(changed);
  }, [text]);
  const snapshot = useCallback(() => !!text && FRONTMATTER_RE.test(text.toString()), [text]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

function LoadingRows({ failed, retry }: { failed: boolean; retry: () => void }) {
  return failed ? (
    <div role="alert" className="ml-(--prop-drag-gutter) flex items-center gap-1">
      <Trans>Something went wrong</Trans>
      <Button type="button" variant="ghost" size="sm" onClick={retry}><Trans>Retry</Trans></Button>
    </div>
  ) : (
    <div role="status" className="ml-(--prop-drag-gutter) text-sm text-muted-foreground"><Trans>Loading</Trans></div>
  );
}

// The initial user action owns autofocus, not an asynchronous module arrival.
// Revoke it on focus or pointer activity outside the loading region, including
// a subsequent click into the document body. Do not borrow document focus.
function useDraftFocusLease(focusRowId: string | null, origin: Element | null, panelRef: PropertyRowsProps['panelRef']) {
  const pendingRef = useRef<HTMLDivElement>(null);
  const lease = useRef<{ document: Document; origin: Element | null; revoked: boolean } | null>(null);
  useLayoutEffect(() => {
    if (focusRowId === null) return;
    const owner = panelRef.current?.ownerDocument ?? origin?.ownerDocument;
    if (!owner) return;
    const next = { document: owner, origin, revoked: false };
    lease.current = next;
    const revoke = (event: Event) => {
      const target = event.target;
      if (!owner.defaultView || !(target instanceof owner.defaultView.Node) || target === origin || pendingRef.current?.contains(target)) return;
      next.revoked = true;
    };
    owner.addEventListener('focusin', revoke, true);
    owner.addEventListener('pointerdown', revoke, true);
    return () => {
      owner.removeEventListener('focusin', revoke, true);
      owner.removeEventListener('pointerdown', revoke, true);
      if (lease.current === next) lease.current = null;
    };
  }, [focusRowId, origin, panelRef]);
  function canAutoFocus() {
    const current = lease.current;
    if (!current || current.revoked) return false;
    const active = current.document.activeElement;
    return active === current.origin || active === current.document.body || Boolean(pendingRef.current?.contains(active));
  }
  return { pendingRef, canAutoFocus };
}

// Injection seams use the actual synchronous controller and actual row props;
// tests can stop a demand before arrival, rather than mocking the panel.
export function createDeferredPropertyPanel(
  load: () => Promise<ComponentType<PropertyRowsProps>>,
  documentLoader = () => import('@/components/property-document'),
) {
  const useDocument = createDemand(documentLoader);
  const useRows = createDemand(load);
  const DocumentDemand = createContext<ReturnType<typeof useDocument> | null>(null);
  function DemandRows(props: PropertyRowsProps) {
    const binding = use(DocumentDemand)!;
    const rows = useRows();
    const Content = binding.state.status === 'ready' && rows.state.status === 'ready' ? rows.state.value : null;
    const failed = binding.state.status === 'failed' || rows.state.status === 'failed';
    const retry = () => {
      if (binding.state.status === 'failed') binding.retry();
      if (rows.state.status === 'failed') rows.retry();
    };
    const { pendingRef, canAutoFocus } = useDraftFocusLease(props.focusRowId, props.focusOrigin, props.panelRef);
    const cancelRef = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => {
      const button = cancelRef.current;
      if (!Content && props.focusRowId !== null && button &&
        button.ownerDocument.activeElement === button.ownerDocument.body && canAutoFocus()) button.focus();
    }, [Content, props.focusRowId, canAutoFocus]);
    if (Content) return <Content {...props} canAutoFocus={canAutoFocus} />;
    return (
      <div ref={pendingRef} onKeyDown={(event) => {
        if (event.key !== 'Escape' || (event.nativeEvent.isComposing || event.keyCode === 229) || props.drafts.length === 0) return;
        event.preventDefault();
        event.stopPropagation();
        props.cancelPendingDrafts(event.currentTarget.ownerDocument.activeElement);
      }}>
        <LoadingRows failed={failed} retry={retry} />
        {props.drafts.length > 0 ? (
          <div className="ml-(--prop-drag-gutter)">
            <Button ref={cancelRef} type="button" variant="ghost" size="sm" onClick={(event) => props.cancelPendingDrafts(event.currentTarget)}>
              <Trans>Cancel</Trans>
            </Button>
          </div>
        ) : null}
      </div>
    );
  }
  function Rows(props: PropertyRowsProps) {
    if (props.rows.length === 0 && props.drafts.length === 0) return null;
    return <DemandRows {...props} />;
  }
  function DocumentPanel(props: PropertyPanelProps) {
    const demand = useDocument(props.provider);
    const { state, retry, fenced, requestDocument } = demand;
    return (
      <DocumentDemand value={demand}>
        <PropertyPanelController
          {...props}
          Rows={Rows}
          bridge={state.status === 'ready' ? state.value : null}
          requestDocument={requestDocument}
          pendingDocument={fenced && state.status !== 'ready' ? (
            <LoadingRows failed={state.status === 'failed'} retry={retry} />
          ) : null}
        />
      </DocumentDemand>
    );
  }
  return function DeferredPropertyPanel(props: PropertyPanelProps) {
    return <DocumentPanel key={props.provider.document.guid} {...props} />;
  };
}

export function createDeferredReadonlyPropertyPanel(load: () => Promise<ComponentType<ReadonlyPropertyRowsProps>>) {
  const useDocument = createDemand(() => import('@/components/ReadonlyPropertyPanelController'));
  const useRows = createDemand(load);
  function Rows(props: ReadonlyPropertyRowsProps) {
    const { state, retry } = useRows();
    if (state.status !== 'ready') return <LoadingRows failed={state.status === 'failed'} retry={retry} />;
    const Content = state.value;
    return <Content {...props} />;
  }
  function DocumentPanel(props: ReadonlyPropertyPanelProps) {
    const { state, retry } = useDocument();
    if (state.status !== 'ready') return <LoadingRows failed={state.status === 'failed'} retry={retry} />;
    const { ReadonlyPropertyPanelController } = state.value;
    return <ReadonlyPropertyPanelController {...props} Rows={Rows} />;
  }
  return function DeferredReadonlyPropertyPanel(props: ReadonlyPropertyPanelProps) {
    return FRONTMATTER_RE.test(props.text) ? <DocumentPanel {...props} /> : null;
  };
}

export const DeferredPropertyPanel = createDeferredPropertyPanel(
  () => import('@/components/PropertyPanelRows').then((module) => module.PropertyPanelRows),
);
export const DeferredReadonlyPropertyPanel = createDeferredReadonlyPropertyPanel(
  () => import('@/components/ReadonlyPropertyRows').then((module) => module.ReadonlyPropertyRows),
);
