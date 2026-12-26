import { IconButton } from "@huhu/ui";
import { GripVertical } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { AgentIcon } from "./AgentIcon.js";

export const paneDragThreshold = 6;

export function WorkspacePaneHeader({
  compact,
  editable,
  name,
  session,
  status,
  moveLabel,
  onMove,
  grab,
  children,
}: {
  compact: boolean;
  editable: boolean;
  name: string;
  session: { provider: string; terminalId: string | null } | undefined;
  status: ReactNode;
  moveLabel: string;
  onMove(): void;
  grab(event: PointerEvent<HTMLElement>, active: boolean): void;
  children: ReactNode;
}) {
  const press = useRef<{ id: number; x: number; y: number; button: HTMLButtonElement } | null>(null);
  const suppressClick = useRef(false);
  const cancelPress = useCallback(() => {
    const start = press.current;
    if (!start) return;
    press.current = null;
    suppressClick.current = true;
    if (start.button.hasPointerCapture(start.id)) start.button.releasePointerCapture(start.id);
  }, []);

  useLayoutEffect(() => {
    if (!compact || !editable) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (event.target instanceof Element && event.target.closest("dialog[open]")) return;
      cancelPress();
    };
    // Let a nested menu consume Escape before a pending grip sees it.
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", cancelPress);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", cancelPress);
      cancelPress();
    };
  }, [compact, editable, cancelPress]);

  if (compact) {
    return (
      <header
        className="homecli-inline-actions"
        onPointerCancel={(event) => {
          if (press.current?.id === event.pointerId) cancelPress();
        }}
      >
        <IconButton
          variant="drag"
          controlSize="micro"
          icon={GripVertical}
          label={moveLabel}
          data-testid="workspace-pane-drag"
          disabled={!editable}
          onClick={(event) => {
            // Releasing capture can still produce a click when the pointer ends
            // over the button. Keyboard and assistive activations have no click count.
            if (suppressClick.current && event.detail !== 0) {
              suppressClick.current = false;
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            onMove();
          }}
          onPointerDown={(event) => {
            if (!editable || !event.isPrimary || event.button !== 0 || press.current) return;
            const button = event.currentTarget;
            button.setPointerCapture(event.pointerId);
            suppressClick.current = false;
            press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, button };
          }}
          onPointerMove={(event) => {
            const start = press.current;
            if (!start || start.id !== event.pointerId) return;
            if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < paneDragThreshold) return;
            // Transfer capture to the persistent canvas before tab hover replaces this handle.
            press.current = null;
            suppressClick.current = true;
            grab(event, true);
          }}
          onPointerUp={(event) => {
            if (press.current?.id === event.pointerId) press.current = null;
          }}
          onLostPointerCapture={(event) => {
            if (event.target === event.currentTarget && press.current?.id === event.pointerId) cancelPress();
          }}
        />
        {children}
      </header>
    );
  }
  return (
    <header
      className="homecli-workspace-pane-header homecli-panel-heading"
      onPointerDown={(event) => {
        if (event.isPrimary && event.button === 0 && !(event.target as Element).closest("button")) grab(event, false);
      }}
    >
      <div className="homecli-pane-drag-handle">
        <AgentIcon id={session?.provider ?? "shell"} name={name} size={14} />
        <strong title={name}>{name}</strong>
        {status}
      </div>
      {session?.terminalId && (
        <code className="homecli-pane-address" title={session.terminalId}>
          {session.terminalId}
        </code>
      )}
      {children}
    </header>
  );
}
