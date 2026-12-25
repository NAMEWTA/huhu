import { captureOpenRequestSource, onOpenTaskRequest, type TaskDestination } from "@huhu/workbench";

/** A leave decision belongs to the request that started it, not a later receiver or target. */
export function bindTaskOpenReceiver(
  owner: object,
  depart: (action: () => void) => void,
  accept: (id: string, destination?: TaskDestination) => void,
) {
  let live = true;
  let latest = 0;
  const unsubscribe = onOpenTaskRequest((id, destination) => {
    const intent = ++latest;
    const current = captureOpenRequestSource(owner, "tasks");
    if (!current()) return;
    depart(() => {
      if (live && intent === latest && current()) accept(id, destination);
    });
  });
  return () => {
    live = false;
    unsubscribe();
  };
}
