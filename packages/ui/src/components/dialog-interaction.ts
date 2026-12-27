import type { PointerEvent } from "react";
import { canRestoreOverlayFocus } from "./host-ui.js";

export function firstDialogField(dialog: HTMLDialogElement) {
  return dialog
    .querySelector(".hu-modal-body")
    ?.querySelector<HTMLElement>(
      'input:not([type=hidden]):not([hidden]):not(:disabled), textarea:not(:disabled), select:not(:disabled), [data-segment][contenteditable="true"]:not([aria-disabled="true"])',
    );
}

export const isUnfocused = (active: Element | null, dialog: HTMLDialogElement) =>
  !active ||
  active === dialog.ownerDocument.body ||
  active === dialog.ownerDocument.documentElement ||
  dialog.contains(active);

export function onBackdrop(event: PointerEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}

export function restoreFocus(
  dialog: HTMLDialogElement,
  explicit: HTMLElement | null | undefined,
  invoker: Element | null,
  fallback?: () => HTMLElement | null,
) {
  const active = dialog.ownerDocument.activeElement;
  // Native close restores its invoker. An explicit target can point to the control that owned a now-closed menu.
  const resolved = canRestoreOverlayFocus(explicit) ? explicit : fallback?.();
  const target = canRestoreOverlayFocus(resolved)
    ? resolved
    : isUnfocused(active, dialog) && canRestoreOverlayFocus(invoker)
      ? invoker
      : null;
  if (target && target !== active) target.focus({ preventScroll: true });
}
