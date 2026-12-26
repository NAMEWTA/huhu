import { IconButton } from "@huhu/ui";
import { GripVertical } from "lucide-react";
import { useRef, type PointerEvent, type ReactNode } from "react";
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
  const press = useRef<{ id: number; x: number; y: number } | null>(null);
  if (compact) {
    return (
      <header className="homecli-inline-actions">
        <IconButton
          variant="drag"
          controlSize="micro"
          icon={GripVertical}
          label={moveLabel}
          data-testid="workspace-pane-drag"
          disabled={!editable}
          onClick={onMove}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            // A tap stays on the button. A drag transfers to the persistent canvas
            // before hovering another tab can replace this header.
            press.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const start = press.current;
            if (!start || start.id !== event.pointerId) return;
            if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < paneDragThreshold) return;
            press.current = null;
            grab(event, true);
          }}
          onLostPointerCapture={() => {
            press.current = null;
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
