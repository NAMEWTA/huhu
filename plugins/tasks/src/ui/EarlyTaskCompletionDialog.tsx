import type { TaskDto } from "@huhu/contracts";
import { Button, Dialog, useRetainedValue } from "@huhu/ui";
import { useRef } from "react";
import { readableReason } from "./format.js";

export function EarlyTaskCompletionDialog({ task, zone, onCancel, onConfirm }: { task: TaskDto | null; zone: string; onCancel(): void; onConfirm(): void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  const content = useRetainedValue(task);
  if (!content) return null;
  return (
    <Dialog
      open={task !== null}
      title="提前完成任务"
      description={content.title}
      onClose={onCancel}
      initialFocusRef={cancel}
      actions={
        <>
          <Button ref={cancel} onClick={onCancel}>
            取消
          </Button>
          <Button variant="primary" onClick={onConfirm}>
            确认提前完成
          </Button>
        </>
      }
    >
      <ul>
        {content.waitingReasons.map((reason) => (
          <li key={reason}>{readableReason(reason, zone)}</li>
        ))}
      </ul>
    </Dialog>
  );
}
