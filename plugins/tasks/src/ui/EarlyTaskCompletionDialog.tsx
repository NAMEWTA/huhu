import type { TaskDto } from "@huhu/contracts";
import { Button, Dialog } from "@huhu/ui";
import { useRef } from "react";

export function EarlyTaskCompletionDialog({ task, onCancel, onConfirm }: { task: TaskDto; onCancel(): void; onConfirm(): void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog
      open
      title="提前完成任务"
      description={task.title}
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
        {task.waitingReasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </Dialog>
  );
}
