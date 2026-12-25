import type { TaskDto } from "@huhu/contracts";
import type { EngineClient, ExitRequest } from "@huhu/workbench";
import { useEffectEvent, useLayoutEffect } from "react";
import { registerTaskDetailSession, type TaskDetailSession, type TaskDetailSnapshot } from "./detail-draft.js";

interface SessionActions {
  flush(current: () => boolean): Promise<TaskDto | false>;
  leave(request: ExitRequest, current: () => boolean, flush: TaskDetailSession["flush"]): boolean | Promise<boolean>;
  freeze(): TaskDetailSnapshot | null;
}

/** Register just the mounted document, not each revision of its input fields.
 * Effect Events read committed state without rebinding. A retained old callback
 * may neither save nor freeze the next editor after this owner is disposed. */
export function useTaskDetailSessionOwner(engine: EngineClient, taskId: string | undefined, handlers: SessionActions) {
  const flushLive = useEffectEvent((current: () => boolean) => handlers.flush(current));
  const leaveLive = useEffectEvent((request: ExitRequest, current: () => boolean, flush: TaskDetailSession["flush"]) =>
    handlers.leave(request, current, flush),
  );
  const freezeLive = useEffectEvent(() => handlers.freeze());
  useLayoutEffect(() => {
    if (!taskId) return;
    let mounted = true;
    const current = () => mounted;
    const session: TaskDetailSession = {
      taskId,
      flush: () => (mounted ? flushLive(current) : Promise.resolve(false)),
      leave: (request) => mounted && leaveLive(request, current, session.flush),
      freeze: () => (mounted ? freezeLive() : null),
    };
    const unregister = registerTaskDetailSession(engine, session);
    return () => {
      mounted = false;
      unregister();
    };
  }, [engine, taskId]);
}
