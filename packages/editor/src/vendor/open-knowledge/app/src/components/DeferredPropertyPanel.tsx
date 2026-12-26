import { Trans } from '@lingui/react/macro';
import { type ComponentType, useLayoutEffect, useRef, useState } from 'react';
import { PropertyPanelController, type PropertyPanelProps } from '@/components/PropertyPanelController';
import { ReadonlyPropertyPanelController, type ReadonlyPropertyPanelProps } from '@/components/ReadonlyPropertyPanelController';
import { PropertyAddFooter } from '@/components/PropertyAddFooter';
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
  return function useDemand() {
    const [state, setState] = useState<DemandState<T>>(() =>
      loaded === undefined ? { status: 'loading' } : { status: 'ready', value: loaded },
    );
    const [attempt, setAttempt] = useState(0);
    useLayoutEffect(() => {
      let live = true;
      void request().then(
        (value) => { if (live) setState({ status: 'ready', value }); },
        () => { if (live) setState({ status: 'failed' }); },
      );
      return () => { live = false; };
    }, [attempt]);
    return {
      state,
      retry: () => { setState({ status: 'loading' }); setAttempt((current) => current + 1); },
    };
  };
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
export function createDeferredPropertyPanel(load: () => Promise<ComponentType<PropertyRowsProps>>) {
  const useDemand = createDemand(load);
  function DemandRows(props: PropertyRowsProps) {
    const { state, retry } = useDemand();
    const { pendingRef, canAutoFocus } = useDraftFocusLease(props.focusRowId, props.focusOrigin, props.panelRef);
    const cancelRef = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => {
      const button = cancelRef.current;
      if (state.status !== 'ready' && props.focusRowId !== null && button &&
        button.ownerDocument.activeElement === button.ownerDocument.body && canAutoFocus()) button.focus();
    }, [state.status, props.focusRowId, canAutoFocus]);
    if (state.status === 'ready') {
      const Rows = state.value;
      return <Rows {...props} canAutoFocus={canAutoFocus} />;
    }
    return (
      <div ref={pendingRef} onKeyDown={(event) => {
        if (event.key !== 'Escape' || (event.nativeEvent.isComposing || event.keyCode === 229) || props.drafts.length === 0) return;
        event.preventDefault();
        event.stopPropagation();
        props.cancelPendingDrafts(event.currentTarget.ownerDocument.activeElement);
      }}>
        <LoadingRows failed={state.status === 'failed'} retry={retry} />
        {props.drafts.length > 0 ? (
          <div className="ml-(--prop-drag-gutter)">
            <Button ref={cancelRef} type="button" variant="ghost" size="sm" onClick={(event) => props.cancelPendingDrafts(event.currentTarget)}>
              <Trans>Cancel</Trans>
            </Button>
          </div>
        ) : (
          <PropertyAddFooter>{props.addButton}</PropertyAddFooter>
        )}
      </div>
    );
  }
  function Rows(props: PropertyRowsProps) {
    if (props.rows.length === 0 && props.drafts.length === 0) return <PropertyAddFooter>{props.addButton}</PropertyAddFooter>;
    return <DemandRows {...props} />;
  }
  return function DeferredPropertyPanel(props: PropertyPanelProps) {
    return <PropertyPanelController {...props} Rows={Rows} />;
  };
}

export function createDeferredReadonlyPropertyPanel(load: () => Promise<ComponentType<ReadonlyPropertyRowsProps>>) {
  const useDemand = createDemand(load);
  function Rows(props: ReadonlyPropertyRowsProps) {
    const { state, retry } = useDemand();
    if (state.status !== 'ready') return <LoadingRows failed={state.status === 'failed'} retry={retry} />;
    const Content = state.value;
    return <Content {...props} />;
  }
  return function DeferredReadonlyPropertyPanel(props: ReadonlyPropertyPanelProps) {
    return <ReadonlyPropertyPanelController {...props} Rows={Rows} />;
  };
}

export const DeferredPropertyPanel = createDeferredPropertyPanel(
  () => import('@/components/PropertyPanelRows').then((module) => module.PropertyPanelRows),
);
export const DeferredReadonlyPropertyPanel = createDeferredReadonlyPropertyPanel(
  () => import('@/components/ReadonlyPropertyRows').then((module) => module.ReadonlyPropertyRows),
);
