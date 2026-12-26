import { type TaskDto } from "@huhu/contracts";
import { Button, IconButton } from "@huhu/ui";
import { SquareCheck } from "lucide-react";
import type { TaskOperation } from "./TaskOrganization.js";

export function BatchHeader({
  active,
  disabled,
  visible,
  picked,
  onToggle,
  onSelectAll,
}: {
  active: boolean;
  disabled: boolean;
  visible: readonly TaskDto[];
  picked: readonly TaskDto[];
  onToggle(): void;
  onSelectAll(): void;
}) {
  if (!active) return <IconButton icon={SquareCheck} label="批量选择" disabled={disabled} onClick={onToggle} />;
  const all = visible.length > 0 && picked.length === visible.length;
  return (
    <>
      <span role="status">已选 {picked.length} 项</span>
      <Button
        controlSize="compact"
        variant="ghost"
        disabled={!visible.length}
        aria-pressed={all}
        aria-label={all ? "全不选" : "全选"}
        onClick={onSelectAll}
      >
        {all ? "全不选" : "全选"}
      </Button>
      <Button controlSize="compact" variant="ghost" onClick={onToggle}>
        退出
      </Button>
    </>
  );
}

export function BatchToolbar({
  tasks,
  completed,
  disabled,
  onAction,
}: {
  tasks: readonly TaskDto[];
  completed: boolean;
  disabled: boolean;
  onAction(operation: TaskOperation): void;
}) {
  const empty = !tasks.length || disabled;
  const hasOpen = tasks.some((task) => task.status === "open");
  const hasCompleted = tasks.some((task) => task.status === "completed");
  return (
    <div className="tasks-organization-bar" role="group" aria-label="批量操作">
      {!completed && (hasOpen || !tasks.length) ? (
        <Button
          controlSize="compact"
          variant="ghost"
          disabled={empty}
          onClick={() => onAction({ kind: "status", tasks, status: "completed" })}
        >
          完成
        </Button>
      ) : null}
      {completed || hasCompleted ? (
        <Button
          controlSize="compact"
          variant="ghost"
          disabled={empty || !hasCompleted}
          onClick={() => onAction({ kind: "status", tasks, status: "open" })}
        >
          重开
        </Button>
      ) : null}
      {!completed ? (
        <>
          <Button
            controlSize="compact"
            variant="ghost"
            disabled={empty || tasks.length < 2}
            onClick={() => onAction({ kind: "chain", tasks })}
          >
            按顺序串联
          </Button>
          <Button
            controlSize="compact"
            variant="ghost"
            disabled={empty}
            onClick={() => onAction({ kind: "move", tasks })}
          >
            移动
          </Button>
        </>
      ) : null}
      <Button
        controlSize="compact"
        variant="danger"
        disabled={empty}
        onClick={() => onAction({ kind: "batch-delete", tasks })}
      >
        删除
      </Button>
    </div>
  );
}
