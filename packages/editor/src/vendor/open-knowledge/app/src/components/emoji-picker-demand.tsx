import { Trans } from '@lingui/react/macro';
import { type ComponentType, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

type Picker = ComponentType<{ onSelect: (emoji: string) => void }>;
type DemandProps = { onSelect: (emoji: string) => void; onCancel: () => void };
type LoadState =
  | { phase: 'loading' | 'failed' }
  | { phase: 'ready'; Picker: Picker };

// Both real popover owners mount this only after the user opens their picker. The shared
// request may outlive one popover; an unmounted owner must never reveal its result.
export function createDeferredEmojiPicker(load: () => Promise<Picker>) {
  let resolved: Picker | null = null;
  let pending: Promise<Picker> | null = null;

  function requestPicker(): Promise<Picker> {
    if (resolved) return Promise.resolve(resolved);
    if (!pending) {
      const request = Promise.resolve().then(load);
      pending = request;
      void request.then(
        (result) => {
          if (pending !== request) return;
          pending = null;
          resolved = result;
        },
        () => {
          if (pending === request) pending = null;
        },
      );
    }
    return pending;
  }

  return function DeferredEmojiPicker({ onSelect, onCancel }: DemandProps) {
    const [state, setState] = useState<LoadState>(() =>
      resolved ? { phase: 'ready', Picker: resolved } : { phase: 'loading' },
    );
    const [attempt, setAttempt] = useState(0);
    const fallback = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
      if (resolved) {
        setState({ phase: 'ready', Picker: resolved });
        return;
      }
      let live = true;
      setState({ phase: 'loading' });
      void requestPicker().then(
        (result) => {
          if (live) setState({ phase: 'ready', Picker: result });
        },
        () => {
          if (live) setState({ phase: 'failed' });
        },
      );
      return () => {
        live = false;
      };
    }, [attempt]);

    if (state.phase === 'ready') return <state.Picker onSelect={onSelect} />;

    return (
      <div
        ref={fallback}
        tabIndex={-1}
        className="isolate flex h-[326px] w-[320px] flex-col items-center justify-center gap-2 bg-popover text-popover-foreground outline-none"
      >
        {state.phase === 'loading' ? (
          <div role="status" className="text-muted-foreground text-sm">
            <Trans>Loading</Trans>
          </div>
        ) : (
          <>
            <div role="alert" className="text-sm">
              <Trans>Something went wrong</Trans>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  fallback.current?.focus({ preventScroll: true });
                  setAttempt((current) => current + 1);
                }}
              >
                <Trans>Retry</Trans>
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
                <Trans>Cancel</Trans>
              </Button>
            </div>
          </>
        )}
      </div>
    );
  };
}

export const DeferredEmojiPicker = createDeferredEmojiPicker(() =>
  import('./emoji-picker').then((module) => module.FrimousseEmojiPicker),
);
