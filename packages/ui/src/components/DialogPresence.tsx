import { useCallback, useLayoutEffect, useReducer, useRef, type ReactElement } from "react";

export interface DialogPresentation {
  open: boolean;
  onClosed(): void;
}

/** Keep the last requested dialog and its form values until native close.
 * Unmounting the owner (e.g. leaving a Vault) still removes it immediately. */
export function DialogPresence({ children }: { children(presentation: DialogPresentation): ReactElement | false | null | undefined | "" }) {
  const last = useRef<typeof children | null>(null);
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const onClosed = useCallback(() => {
    last.current = null;
    refresh();
  }, []);
  const requested = children({ open: true, onClosed });
  useLayoutEffect(() => {
    if (requested) last.current = children;
  }, [requested, children]);
  return requested || last.current?.({ open: false, onClosed }) || null;
}
