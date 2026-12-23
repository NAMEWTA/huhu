import type { StoreApi } from "zustand/vanilla";
import type { UiState } from "../state/ui-store.js";

/** Focus the destination after React renders the approved navigation and the palette exits. */
export function focusOpenedModule(ui: StoreApi<UiState>, module: string): void {
  requestAnimationFrame(() => {
    const state = ui.getState();
    if (state.activeModule !== module || state.paletteOpen || document.querySelector("dialog[open]")) return;
    const collapsed = document.querySelector<HTMLElement>(
      ".shell-module-area:not([data-tabs-expanded]) [data-phone-tabs]",
    );
    if (collapsed && window.matchMedia?.("(max-width: 560px)").matches) {
      collapsed.focus({ preventScroll: true });
      return;
    }
    document.querySelector<HTMLElement>('[data-testid="workbench-tabs"] [role="tab"][aria-selected="true"]')?.focus();
  });
}
