import { useSyncExternalStore } from "react";
import { APPEARANCE_CHANGED, appearanceController } from "../theme.js";

export function subscribeToAppearance(notify: () => void) {
  window.addEventListener(APPEARANCE_CHANGED, notify);
  return () => window.removeEventListener(APPEARANCE_CHANGED, notify);
}

function resolvedMode() {
  return appearanceController().getResolvedMode();
}

/** 按钮和提示跟随已应用的外观，包括系统明暗变化和保存前的预览。 */
export function useResolvedMode() {
  return useSyncExternalStore(subscribeToAppearance, resolvedMode, () => "light" as const);
}
