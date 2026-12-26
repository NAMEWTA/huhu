import { Button, FormDialog, Select, type DialogPresentation } from "@huhu/ui";
import type { Confirmation, Destination } from "./HistoryPanel.js";

export function HistoryLaunchDialog({
  presentation,
  confirmation,
  machine,
  remote,
  destination,
  busy,
  canLaunch,
  error,
  onClose,
  onCheck,
  onDestination,
  onLaunch,
}: {
  presentation: DialogPresentation;
  confirmation: Confirmation;
  machine: string;
  remote: boolean;
  destination: Destination;
  busy: boolean;
  canLaunch: boolean;
  error: string | undefined;
  onClose(): void;
  onCheck(): void;
  onDestination(value: Destination): void;
  onLaunch(): void;
}) {
  const { row, action, plan, checked } = confirmation;
  const disabled = busy || !canLaunch || !checked || !!error;
  return (
    <FormDialog
      {...presentation}
      title={action === "resume" ? "恢复原会话" : "创建会话分支"}
      description={row.title}
      testId="history-launch"
      onClose={onClose}
      busy={busy}
      error={error ?? (!canLaunch && !busy ? "当前工作区不可启动会话，请重新核对连接与权限。" : null)}
      onSubmit={(event) => {
        event.preventDefault();
        if (presentation.open && !disabled) onLaunch();
      }}
      actions={(form) => (
        <>
          <Button disabled={busy} onClick={onClose}>
            取消
          </Button>
          <Button form={form} type="submit" variant="primary" disabled={disabled}>
            {action === "resume" ? "恢复会话" : "创建分支"}
          </Button>
        </>
      )}
      main={
        <>
          <p>
            {machine} · {row.owner.space.name} · {row.nativeSessionId}
          </p>
          <code>{action === "fork" && row.provider === "pi" && !remote ? row.owner.root : row.cwd}</code>
          {remote && (
            <Button disabled={busy} aria-pressed={checked} onClick={onCheck}>
              {checked ? "已核对，原会话未运行" : "确认已核对目标机，原会话未运行"}
            </Button>
          )}
          <label>
            打开位置
            <Select
              disabled={busy}
              value={destination}
              onChange={(event) => onDestination(event.currentTarget.value as Destination)}
            >
              <option value="tab">打开新标签页</option>
              {plan.pane && <option value="pane">在当前空分栏打开</option>}
              {plan.split && (
                <>
                  <option value="left">向左分栏</option>
                  <option value="right">向右分栏</option>
                  <option value="up">向上分栏</option>
                  <option value="down">向下分栏</option>
                </>
              )}
            </Select>
          </label>
        </>
      }
    />
  );
}
