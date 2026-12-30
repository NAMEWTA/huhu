type Snapshot<View> = { state: "cold" | "loading" | "failed" } | { state: "ready"; view: View };

/** Only share renderer code. Node props, documents and the selection belong to each mounted view. */
export function createViewOwner<View>(importer: () => Promise<View>) {
  let current: Snapshot<View> = { state: "cold" };
  let pending: Promise<View> | undefined;
  const listeners = new Set<() => void>();
  const publish = (next: Snapshot<View>) => {
    current = next;
    for (const listener of listeners) listener();
  };
  const request = () => {
    if (current.state === "ready") return Promise.resolve(current.view);
    if (pending) return pending;
    // Set pending first, so synchronous subscribers cannot issue a second request.
    pending = Promise.resolve()
      .then(importer)
      .then(
        (view) => {
          pending = undefined;
          publish({ state: "ready", view });
          return view;
        },
        (cause: unknown) => {
          pending = undefined;
          publish({ state: "failed" });
          throw cause;
        },
      );
    publish({ state: "loading" });
    return pending;
  };
  return {
    get: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    request,
    begin() {
      // Remounts and Activity resumes must not repeat a failed transfer without an explicit retry.
      if (current.state === "cold") void request().catch(() => undefined);
    },
  };
}
