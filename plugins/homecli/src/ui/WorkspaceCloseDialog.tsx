import { Button, Dialog } from "@huhu/ui";
import { useRef, type RefObject } from "react";
import type { infer as SchemaOutput } from "zod";
import type { closePreview, closePreviewOutput } from "../engine/workspace-layout.js";

export type CloseSelection = SchemaOutput<typeof closePreview>["selection"];
export type ClosePreview = SchemaOutput<typeof closePreviewOutput>;

export function WorkspaceCloseDialog({
  kind,
  preview,
  trigger,
  busy,
  onCancel,
  onConfirm,
}: {
  kind: CloseSelection["kind"];
  preview: ClosePreview;
  trigger: RefObject<HTMLElement | null>;
  busy: boolean;
  onCancel(): void;
  onConfirm(terminate: boolean): void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog
      open
      title={kind === "pane" ? "关闭分栏？" : kind === "tabs" ? "关闭选中的标签？" : "关闭 Space？"}
      testId={kind === "pane" ? "workspace-pane-close-dialog" : "workspace-close-dialog"}
      initialFocusRef={cancel}
      returnFocusRef={trigger}
      onClose={() => {
        if (!busy) onCancel();
      }}
      actions={
        <>
          <Button ref={cancel} disabled={busy} onClick={onCancel}>
            取消
          </Button>
          <Button disabled={busy} onClick={() => onConfirm(false)}>
            {kind === "pane" ? "收起分栏" : "仅收起视图"}
          </Button>
          {preview.terminals.some(({ action }) => action === "terminate") && (
            <Button disabled={busy} variant="danger" onClick={() => onConfirm(true)}>
              终止并关闭
            </Button>
          )}
        </>
      }
    >
      {preview.closesSpace ? <p>最后一个标签将随工作区视图收起。项目目录与会话记录保留。</p> : preview.closesTab ? <p>空出的标签将一起关闭。</p> : null}
      <ul className="homecli-close-impacts">
        {preview.terminals.map((entry) => (
          <li key={entry.address}>
            <strong>{entry.name}</strong> <code>{entry.address}</code>
            <span>
              {entry.action === "terminate"
                ? `终止${entry.parent ? ` · 父终端 ${entry.parent}` : ""}`
                : entry.action === "closed"
                  ? "已结束"
                  : entry.ownership === "task"
                    ? "受控 Task · 保留运行"
                    : entry.state === "unknown"
                      ? "待核对 · 保留运行"
                      : entry.ownership === "observer"
                        ? "观察视图 · 保留运行"
                        : "子终端受保护 · 保留运行"}
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
