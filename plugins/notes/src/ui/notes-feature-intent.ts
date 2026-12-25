/** A loaded module includes its Vite-owned CSS. Do not start an import from render:
 * opening one feature must never blank, disable, or remount the visible document. */
export interface NotesFeature {
  ready(): boolean;
  load(): Promise<unknown>;
}
export function notesFeature<M extends object>(load: () => Promise<M>) {
  let current: M | undefined;
  let inFlight: Promise<M> | undefined;
  return {
    ready: () => current !== undefined,
    peek: () => current,
    load() {
      if (current) return Promise.resolve(current);
      return (inFlight ??= load().then(
        (module) => {
          current = module;
          inFlight = undefined;
          return module;
        },
        (error: unknown) => {
          inFlight = undefined;
          throw error;
        },
      ));
    },
  };
}
/** One independent channel for a view, a drawer, or a modal. The latest choice is
 * the only one allowed to publish state; shared code may finish warming its cache. */
export function latestNotesFeatureIntent() {
  let generation = 0;
  let pending = false;
  const cancel = () => {
    generation++;
    pending = false;
  };
  return {
    cancel,
    pending: () => pending,
    run(feature: NotesFeature | null, commit: () => void, failed: (reason: unknown) => void) {
      const token = ++generation;
      pending = false;
      if (!feature || feature.ready()) {
        commit();
        return;
      }
      pending = true;
      void feature.load().then(
        () => {
          if (token === generation) {
            pending = false;
            commit();
          }
        },
        (reason: unknown) => {
          if (token === generation) {
            pending = false;
            failed(reason);
          }
        },
      );
    },
  };
}
