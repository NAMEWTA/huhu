import { useLayoutEffect, useRef, useState, type RefObject, type PointerEvent } from "react";
import type { PaneDrop, PaneLeaf } from "../shared/workspace-layout.js";

export type Divider = {
  id: string;
  vertical: boolean;
  bounds: { top: number; left: number; width: number; height: number };
  span: number;
  ratio: number;
  savedRatio: number;
  min: number;
  max: number;
};
export type Preview = { id: string; ratio: number };

export function useCanvasGestures(
  host: RefObject<HTMLDivElement | null>,
  remote: boolean,
  editable: boolean,
  retained: PaneLeaf | null,
  onMoveStart: (leaf: PaneLeaf) => void,
  onMoveCancel: () => void,
) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [drop, setDrop] = useState<{ id: string; direction: PaneDrop } | null>(null);
  const moving = useRef<{ leaf: PaneLeaf; pointer: number; x: number; y: number; active: boolean } | null>(null);
  const latestCancel = useRef(onMoveCancel);
  latestCancel.current = onMoveCancel;
  const drag = useRef<{
    divider: Divider;
    start: number;
    pointer: number;
    ratio: number;
    element: HTMLElement;
    commit(id: string, ratio: number): void;
  } | null>(null);

  const targetMove = remote && !!retained;
  const targetLocked = remote && !editable;
  useLayoutEffect(() => {
    const cancel = (event?: Event) => {
      if (
        event instanceof KeyboardEvent &&
        (event.key !== "Escape" ||
          (remote &&
            (event.defaultPrevented ||
              event.isComposing ||
              event.keyCode === 229 ||
              (event.target instanceof Element && event.target.closest("dialog[open]")))))
      )
        return;
      const active = moving.current?.active || targetMove;
      if (moving.current) {
        const pointer = moving.current.pointer;
        moving.current = null;
        setDrop(null);
        if (host.current?.hasPointerCapture(pointer)) host.current.releasePointerCapture(pointer);
      }
      if (drag.current) {
        const current = drag.current;
        drag.current = null;
        setPreview(null);
        if (current.element.hasPointerCapture(current.pointer)) current.element.releasePointerCapture(current.pointer);
      }
      if (active && event) {
        if (targetMove) event.preventDefault();
        latestCancel.current();
      }
    };
    // A capture must not survive a lost write grant and submit on a later pointerup.
    if (targetLocked || (remote && !targetMove && moving.current?.active)) cancel();
    window.addEventListener("blur", cancel);
    // A nested action menu owns the first Escape at document capture.
    window.addEventListener("keydown", cancel, !remote);
    return () => {
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", cancel, !remote);
    };
  }, [remote, targetLocked, targetMove]);

  function grab(event: PointerEvent<HTMLElement>, leaf: PaneLeaf, active: boolean) {
    if (!editable || !host.current || moving.current) return;
    host.current.setPointerCapture(event.pointerId);
    moving.current = { leaf, pointer: event.pointerId, x: event.clientX, y: event.clientY, active };
    if (active) onMoveStart(leaf);
  }

  function cancelMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = moving.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    moving.current = null;
    setDrop(null);
    if (gesture.active) onMoveCancel();
  }

  function cancelDrag() {
    drag.current = null;
    setPreview(null);
  }

  return { preview, setPreview, drop, setDrop, moving, drag, grab, cancelMove, cancelDrag };
}
