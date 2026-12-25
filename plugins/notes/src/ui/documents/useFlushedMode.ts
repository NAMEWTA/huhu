import { useCallback, useLayoutEffect, useRef, useState, type SetStateAction } from "react";
import type { DocumentSession } from "./DocumentSession.js";

type Transition = "changed" | "superseded" | "admission-failed" | "save-failed";
type Admission<Mode> = { mode: Mode; state: "pending" | "failed" };

/** An asynchronous view admission must not detach the current editor or save a stale
 * snapshot. Flush after code is ready, then capture the current anchor immediately
 * before committing the transition. Session replacement, cancellation or a later view wins. */
export function useFlushedMode<Mode>(
  initial: Mode,
  session: DocumentSession | null,
  {
    flushTarget,
    prepare,
    admit,
  }: {
    flushTarget?: Mode;
    prepare?(next: Mode): void;
    admit?(next: Mode): Promise<void> | undefined;
  } = {},
) {
  const [mode, commitMode] = useState(initial);
  const [phase, setPhase] = useState<{ owner: DocumentSession | null; ticket: number; value: Admission<Mode> } | null>(
    null,
  );
  const request = useRef(0);
  useLayoutEffect(
    () => () => {
      request.current++;
    },
    [session],
  );
  const cancelAdmission = useCallback(() => {
    request.current++;
    setPhase(null);
  }, []);
  const setMode = useCallback(
    (next: SetStateAction<Mode>) => {
      cancelAdmission();
      commitMode(next);
    },
    [cancelAdmission],
  );

  const requestMode = useCallback(
    async (next: Mode): Promise<Transition> => {
      const id = ++request.current;
      setPhase(null);
      if (next === mode) return "changed";
      try {
        const ready = admit?.(next);
        if (ready) {
          setPhase({ owner: session, ticket: id, value: { mode: next, state: "pending" } });
          await ready;
          if (request.current !== id) return "superseded";
          setPhase(null);
        }
      } catch {
        if (request.current !== id) return "superseded";
        setPhase({ owner: session, ticket: id, value: { mode: next, state: "failed" } });
        return "admission-failed";
      }
      if (session && (flushTarget === undefined || next === flushTarget)) {
        const saved = await session.flush({ untilClean: true });
        if (request.current !== id) return "superseded";
        if (!saved) return "save-failed";
        prepare?.(next);
      }
      commitMode(next);
      return "changed";
    },
    [admit, flushTarget, mode, prepare, session],
  );
  const changeMode = useCallback(async (next: Mode) => (await requestMode(next)) === "changed", [requestMode]);
  return {
    mode,
    setMode,
    changeMode,
    requestMode,
    admission: phase?.owner === session && phase.ticket === request.current ? phase.value : null,
    cancelAdmission,
  };
}
