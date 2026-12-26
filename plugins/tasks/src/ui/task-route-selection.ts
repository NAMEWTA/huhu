import type { TaskDto } from "@huhu/contracts";
import {
  captureOpenRequestSource,
  requestOpenPath,
  useCapability,
  type EngineClient,
  type ModuleProps,
  type TaskDestination,
} from "@huhu/workbench";
import { useWebSelection } from "@huhu/workbench/web-location";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { bindTaskOpenReceiver } from "./task-open-receiver.js";

type Depart = (action: () => void) => void;
type ShowFailure = (message: string) => void;

export function useTaskRouteOrigin(
  paneActive: boolean,
  engine: EngineClient,
  depart: Depart,
  onNavigate: ModuleProps["onNavigate"],
  setFailure: ShowFailure,
) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [taskRequest, setTaskRequest] = useState<{ taskId: string; destination: TaskDestination | undefined } | null>(
    null,
  );
  // A note return is a one-shot locator, not a retained editor, task DTO or read capability.
  const noteReturn = useRef<{ id: string; current(): boolean } | null>(null);
  const activeTaskOrigin = useRef<string | null>(null);
  useLayoutEffect(() => {
    activeTaskOrigin.current = paneActive ? selectedId : null;
    return () => {
      activeTaskOrigin.current = null;
    };
  }, [paneActive, selectedId]);
  useLayoutEffect(() => {
    if (!paneActive) {
      setSelectedId(null);
      setTaskRequest(null);
      return;
    }
    const origin = noteReturn.current;
    noteReturn.current = null;
    if (origin?.current()) {
      setSelectedId(origin.id);
      setTaskRequest({ taskId: origin.id, destination: undefined });
    }
  }, [paneActive]);
  function openNote(id: string, path: string, stillCurrent?: () => boolean) {
    const source = captureOpenRequestSource(engine, "notes");
    const returnSource = captureOpenRequestSource(engine, "tasks");
    const isCurrent = () => activeTaskOrigin.current === id && source() && (!stillCurrent || stillCurrent());
    depart(() => {
      if (activeTaskOrigin.current !== id || !source()) return;
      if (stillCurrent && !stillCurrent()) {
        setFailure("资源已变化，请重新核对后打开。");
        return;
      }
      onNavigate?.("notes", undefined, {
        isCurrent,
        beforeEnter: () => {
          requestOpenPath(path, true);
          noteReturn.current = { id, current: returnSource };
        },
      });
    });
  }
  return { selectedId, setSelectedId, taskRequest, setTaskRequest, openNote };
}

type Route = ReturnType<typeof useTaskRouteOrigin>;

/** Subscribe at the same mounted receiver, not when its selected row changes. */
export function useTaskRouteReceivers(
  { selectedId, setSelectedId, setTaskRequest }: Route,
  engine: EngineClient,
  paneActive: boolean,
  depart: Depart,
  setNavOpen: (open: boolean) => void,
) {
  useWebSelection(
    "tasks",
    selectedId,
    (id) => {
      setSelectedId(id);
      setTaskRequest(id ? { taskId: id, destination: undefined } : null);
      setNavOpen(false);
    },
    paneActive,
  );
  useLayoutEffect(() => {
    if (!paneActive) return;
    return bindTaskOpenReceiver(engine, depart, (id, destination) => {
      setSelectedId(id);
      setTaskRequest({ taskId: id, destination });
      setNavOpen(false);
    });
  }, [paneActive, engine, depart, setSelectedId, setTaskRequest, setNavOpen]);
}

export function useSelectedTaskRecord(engine: EngineClient, tasks: TaskDto[], { selectedId, taskRequest }: Route) {
  const listedTask = tasks.find((task) => task.id === selectedId);
  // An indexed hit can precede the list refresh. Resolve that identity without waiting on the list cache.
  const requestedId = selectedId === taskRequest?.taskId && !listedTask ? selectedId : null;
  const requested = useCapability<TaskDto>("tasks.read", { id: requestedId }, { enabled: requestedId !== null });
  const [dirtyTask, retainDraft] = useState<{ vault: string; task: TaskDto } | null>(null);
  const retainEditingTask = useCallback(
    (task: TaskDto | null) => retainDraft(task ? { vault: engine.vaultId, task } : null),
    [engine.vaultId],
  );
  const editingTask = dirtyTask?.vault === engine.vaultId && dirtyTask.task.id === selectedId ? dirtyTask.task : null;
  const selected =
    listedTask ??
    (requestedId && !requested.error ? requested.data : undefined) ??
    (editingTask ? { ...editingTask, readOnly: true } : null);
  return { selected, requested, requestedId, editingTask, retainEditingTask };
}

export function useMissingTaskNotice(
  { data, error }: Pick<ReturnType<typeof useCapability<TaskDto[]>>, "data" | "error">,
  { selectedId, setSelectedId, setTaskRequest }: Route,
  { selected, requestedId, requested }: ReturnType<typeof useSelectedTaskRecord>,
  lastSeenSelection: RefObject<string | null>,
  setFailure: ShowFailure,
) {
  // 选中项被其他入口删除：关闭详情并说明原因
  useEffect(() => {
    if (requestedId !== null && !selected) {
      if (requested.error) {
        setSelectedId(null);
        setTaskRequest(null);
        setFailure(requested.error.message);
      }
      return;
    }
    if (!data || error) return;
    if (selectedId && !selected && lastSeenSelection.current === selectedId) {
      setSelectedId(null);
      setTaskRequest(null);
      setFailure("这项待办已被删除或已无法读取，详情已关闭。");
    }
    lastSeenSelection.current = selected?.id ?? null;
  }, [
    data,
    error,
    lastSeenSelection,
    requested.error,
    requestedId,
    selected,
    selectedId,
    setFailure,
    setSelectedId,
    setTaskRequest,
  ]);
}
