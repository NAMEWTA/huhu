import { useSyncExternalStore } from "react";

const subscribe = (notify: () => void) => {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
};
const noSubscription = () => () => {};
const visible = () => !document.hidden;
const serverVisible = () => false;

export function useSshDocumentVisible(enabled: boolean) {
  const documentVisible = useSyncExternalStore(enabled ? subscribe : noSubscription, visible, serverVisible);
  return enabled && documentVisible;
}
