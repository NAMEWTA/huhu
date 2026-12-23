export type WorkbenchCommandRequest = "files" | "changes" | "history" | "search" | "commands";

let current: ((command: WorkbenchCommandRequest) => void) | undefined;
let pending: WorkbenchCommandRequest | undefined;

export async function requestWorkbenchCommand(
  command: WorkbenchCommandRequest,
  open?: () => boolean | void | Promise<boolean | void>,
) {
  if (deliver(command)) return;
  if (!open || (await open()) === false) return;
  if (!deliver(command)) pending = command;
}

function deliver(command: WorkbenchCommandRequest) {
  if (!current) return false;
  current(command);
  return true;
}

export function onWorkbenchCommand(listener: (command: WorkbenchCommandRequest) => void) {
  current = listener;
  if (pending) {
    const command = pending;
    pending = undefined;
    listener(command);
  }
  return () => {
    if (current === listener) current = undefined;
  };
}
