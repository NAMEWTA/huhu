import { useLayoutEffect, useState, useMemo, useRef } from "react";
import type { useEngine } from "@huhu/workbench";
import type { OperationRequest } from "./plan-directory-model.js";

export function usePlanDrawer(
  engine: ReturnType<typeof useEngine>,
  id: string | null,
  active: boolean,
  beforeLeave: (() => Promise<boolean>) | undefined,
  close: () => void,
  closed: () => void,
) {
  const [request, setRequest] = useState<OperationRequest | null>(null);
  useLayoutEffect(() => {
    if (request && (!active || request.id !== id)) setRequest(null);
  }, [request, active, id]);
  const selection = useMemo(() => ({ engine, id, active }), [engine, id, active]);
  const current = useRef<typeof selection | null>(null);
  const pending = useRef<{ engine: typeof engine; offer(): void } | null>(null);
  useLayoutEffect(() => {
    current.current = selection;
    if (id || !active || pending.current?.engine !== engine) pending.current = null;
    return () => {
      current.current = null;
    };
  }, [selection, id, engine, active]);
  return {
    request: active && request?.id === id ? request : null,
    setRequest,
    handled: () => setRequest(null),
    async close(offer?: () => void) {
      // Suppress late results on a different selection. A guarded stay uses inline undo.
      if (!active || !id || current.current !== selection) return true;
      const allowed = !beforeLeave || (await beforeLeave());
      if (current.current !== selection) return true;
      if (!allowed) return false;
      pending.current = offer ? { engine, offer } : null;
      close();
      return true;
    },
    closed() {
      const deferred = pending.current;
      pending.current = null;
      closed();
      if (!id && active && deferred?.engine === engine) deferred.offer();
    },
  };
}
