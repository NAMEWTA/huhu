export type WorkbenchCommandRequest = "files" | "changes" | "history" | "search" | "commands";

let current: ((command: WorkbenchCommandRequest) => void) | undefined;
let pending: { command: WorkbenchCommandRequest; isCurrent: () => boolean } | undefined;

export async function requestWorkbenchCommand(
  command: WorkbenchCommandRequest,
  open: (() => boolean | void | Promise<boolean | void>) | undefined,
  isCurrent: () => boolean,
) {
  if (!isCurrent() || deliver(command)) return;
  if (!open || (await open()) === false || !isCurrent()) return;
  if (!deliver(command)) pending = { command, isCurrent };
}

export function discardInvalidWorkbenchCommand() {
  if (pending && !pending.isCurrent()) pending = undefined;
}

function deliver(command: WorkbenchCommandRequest) {
  if (!current) return false;
  current(command);
  return true;
}

export function onWorkbenchCommand(listener: (command: WorkbenchCommandRequest) => void) {
  current = listener;
  const request = pending;
  pending = undefined;
  if (request?.isCurrent()) listener(request.command);
  return () => {
    if (current === listener) current = undefined;
  };
}
