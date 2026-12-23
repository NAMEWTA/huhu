import { useCallback, useLayoutEffect, useReducer, useRef, type ReactElement } from "react";

import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";

export interface DialogPresentation {
  open: boolean;
  onClosed(): void;
}

/** Keep the last requested dialog and its form values until native close.
 * Unmounting the owner (e.g. leaving a Vault) still removes it immediately. */
export function DialogPresence({
  children,
  afterClose,
}: {
  afterClose?(): void;
  children(presentation: DialogPresentation): ReactElement | false | null | undefined | "";
}) {
  const active = useCrossfadePaneActive();
  const last = useRef<typeof children | null>(null);
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const onClosed = useCallback(() => {
    last.current = null;
    refresh();
    afterClose?.();
  }, [afterClose]);
  const requested = children({ open: true, onClosed });
  useLayoutEffect(() => {
    if (!active) last.current = null;
    else if (requested) last.current = children;
  }, [requested, children, active]);
  return requested || (active && last.current?.({ open: false, onClosed })) || null;
}
