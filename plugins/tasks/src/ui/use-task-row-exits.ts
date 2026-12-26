import type { TaskDto } from "@huhu/contracts";
import { MOTION_TOKENS } from "@huhu/ui";
import { useCallback, useEffect, useLayoutEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { classifyTaskCompletions } from "./task-row-completion-plan.js";

export type RowDeletion = { task: TaskDto; view: string; next: string[]; previous: string[]; sourceIndex: number };
export type RowCompletion = Omit<RowDeletion, "sourceIndex"> & { settled: boolean };
type RemovedRow = (RowDeletion & { settled?: boolean }) | null;
type FocusOwner = {
  rowView: string;
  active: boolean;
  resolveFocus(ids: string[]): HTMLElement | undefined | null;
};

export function useTaskExitFocus({ rowView, active, resolveFocus }: FocusOwner) {
  const visit = useRef<object | null>(null);
  useLayoutEffect(() => {
    const current = active ? {} : null;
    visit.current = current;
    return () => {
      if (visit.current === current) visit.current = null;
    };
  }, [active, rowView, resolveFocus]);

  return useCallback(
    (row: Pick<RowDeletion, "view" | "next" | "previous">) => {
      const origin = visit.current;
      if (!origin || row.view !== rowView) return;
      requestAnimationFrame(() => {
        if (visit.current === origin && document.activeElement === document.body)
          resolveFocus([...row.next, ...row.previous])?.focus({ preventScroll: true });
      });
    },
    [rowView, resolveFocus],
  );
}

export function useTaskRowExits(
  options: FocusOwner & {
    tasks: readonly TaskDto[];
    completions: ReadonlyMap<string, RowCompletion>;
    setCompletions: Dispatch<SetStateAction<ReadonlyMap<string, RowCompletion>>>;
    removed: RemovedRow;
    setRemoved: Dispatch<SetStateAction<RemovedRow>>;
  },
) {
  const { rowView, tasks, completions, setCompletions, removed, setRemoved } = options;
  const focusAfterRowExit = useTaskExitFocus(options);

  useEffect(() => {
    if (!completions.size) return;
    const { obsolete, active } = classifyTaskCompletions(completions, rowView, tasks);
    if (obsolete.length) {
      setCompletions((current) => {
        const next = new Map(current);
        for (const [id, entry] of obsolete) if (next.get(id) === entry) next.delete(id);
        return next;
      });
    }
    if (!active.length) return;
    // A fold, filter or navigation can remove the row before its animation reports completion.
    const timeout = setTimeout(() => {
      setCompletions((current) => {
        const next = new Map(current);
        for (const [id, entry] of active) if (next.get(id) === entry) next.set(id, { ...entry, settled: true });
        return next;
      });
    }, MOTION_TOKENS.settle * 3);
    return () => clearTimeout(timeout);
  }, [completions, rowView, tasks]);

  useEffect(() => {
    if (!removed) return;
    if (removed.settled) {
      if (!tasks.some(({ id }) => id === removed.task.id)) setRemoved(null);
      return;
    }
    // The original page may have left before the row can report its animation ending.
    const timeout = setTimeout(
      () => setRemoved((current) => (current === removed ? { ...removed, settled: true } : current)),
      600,
    );
    return () => clearTimeout(timeout);
  }, [removed, tasks]);

  const onRemoved = useCallback(
    (task: TaskDto) => {
      if (removed?.task.id === task.id) {
        setRemoved({ ...removed, settled: true });
        focusAfterRowExit(removed);
      }
      const completion = completions.get(task.id);
      if (!completion || completion.settled) return;
      setCompletions((current) =>
        current.get(task.id) === completion ? new Map(current).set(task.id, { ...completion, settled: true }) : current,
      );
      focusAfterRowExit(completion);
    },
    [removed, completions, focusAfterRowExit],
  );
  return { focusAfterRowExit, onRemoved };
}
