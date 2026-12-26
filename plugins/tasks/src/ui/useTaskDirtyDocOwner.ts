import { registerDirtyDoc, type DirtyDoc, type EngineClient } from "@huhu/workbench";
import { useCallback, useEffectEvent, useLayoutEffect, useRef } from "react";

export interface TaskDirtyActions extends Omit<DirtyDoc, "drain"> {
  drain(current: () => boolean): Promise<void>;
}

/** One registration per committed task or new-draft scope. A retained handle
 * never resolves itself against a later document, even while a save is pending. */
export function useTaskDirtyDocOwner(
  engine: EngineClient,
  identity: string,
  enabled: boolean,
  actions: TaskDirtyActions,
) {
  const live = useEffectEvent(() => actions);
  const owner = useRef<{ changed?: () => void } | null>(null);

  useLayoutEffect(() => {
    if (!enabled) return;
    let mounted = true;
    let label = live().label;
    const current = () => mounted;
    const entry: { changed?: () => void } = {};
    owner.current = entry;
    const off = registerDirtyDoc({
      get label() {
        if (mounted) label = live().label;
        return label;
      },
      subscribe(changed) {
        if (mounted) entry.changed = changed;
        return () => {
          if (entry.changed === changed) delete entry.changed;
        };
      },
      revision: () => (mounted ? live().revision() : -1),
      drain: () => (mounted ? live().drain(current) : Promise.resolve()),
      isDirty: () => mounted && live().isDirty(),
      save: () => (mounted ? live().save() : Promise.resolve(false)),
      saveRevision: (permit) =>
        mounted
          ? live().saveRevision({ revision: permit.revision, current: () => mounted && permit.current() })
          : Promise.resolve(false),
      keepDraft: () =>
        mounted ? live().keepDraft() : Promise.reject(new DOMException("任务编辑器已切换", "AbortError")),
      checkpoint: () => mounted && live().checkpoint?.(),
    });
    return () => {
      mounted = false;
      if (owner.current === entry) owner.current = null;
      off();
    };
  }, [engine, identity, enabled]);
  return useCallback(() => owner.current?.changed?.(), []);
}
