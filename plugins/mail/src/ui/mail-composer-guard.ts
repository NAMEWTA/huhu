import { useLayoutEffect, useRef } from "react";
import type { ExitParticipant, ExitRequest } from "@huhu/workbench";

export interface MailComposerLeave {
  check: ExitParticipant;
  canLeave(reason?: ExitRequest["reason"]): boolean;
  canClear(): boolean;
  version(): number;
}

export function useComposerLeaveGuard(register: (guard: MailComposerLeave) => () => void, guard: MailComposerLeave) {
  const latest = useRef(guard);
  // Only committed edits may change which draft the workbench checks or saves.
  useLayoutEffect(() => {
    latest.current = guard;
  });
  useLayoutEffect(
    () =>
      register({
        check: (request) => latest.current.check(request),
        canLeave: (reason) => latest.current.canLeave(reason),
        canClear: () => latest.current.canClear(),
        version: () => latest.current.version(),
      }),
    [register],
  );
}
