import { Button, Dialog } from "@huhu/ui";
import { useRef, type RefObject } from "react";
import type { infer as SchemaOutput } from "zod";
import type { closePreview, closePreviewOutput, WorkspaceCloseResult } from "../engine/workspace-layout.js";

export type CloseSelection = SchemaOutput<typeof closePreview>["selection"];
export type ClosePreview = SchemaOutput<typeof closePreviewOutput>;

export function describeCloseResults(results: WorkspaceCloseResult["results"]) {
  const items = results.map(({ name, address, state }) => `${name} ${address} · ${state === "ended" ? "已退出" : state === "running" ? "仍在运行" : "退出待核对"}`).join("；");
  return results.some(({ state }) => state !== "ended") ? `${items}。再次终止前请重新核对影响范围。` : items;
}

export function WorkspaceCloseDialog({
  kind,
  preview,
  space,
  trigger,
  busy,
  onCancel,
  onConfirm,
}: {
  kind: CloseSelection["kind"];
  preview: ClosePreview;
  space?: { name: string; root: string; running: number };
  trigger: RefObject<HTMLElement | null>;
  busy: boolean;
  onCancel(): void;
  onConfirm(terminate: boolean): void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const single = kind === "pane" || kind === "session";
  return (
    <Dialog
      open
      title={single ? "终止进程" : kind === "tabs" ? "关闭选中的标签？" : "收起全部视图"}
      testId={single ? "workspace-pane-close-dialog" : kind === "space" ? "workspace-hide-all-dialog" : "workspace-close-dialog"}
      initialFocusRef={cancel}
      returnFocusRef={trigger}
      busy={busy}
      onClose={() => {
        if (!busy) onCancel();
      }}
      actions={
        <>
          <Button ref={cancel} disabled={busy} onClick={onCancel}>
            取消
          </Button>
          <Button disabled={busy} onClick={() => onConfirm(false)}>
            仅收起视图
          </Button>
          {preview.terminals.some(({ action }) => action === "terminate") && (
            <Button disabled={busy} variant="danger" onClick={() => onConfirm(true)}>
              {single ? "终止列出的进程" : "终止并关闭"}
            </Button>
          )}
        </>
      }
    >
      {space ? (
        <>
          <p>
            {space.name} 的 {preview.tabs} 个标签将收起。{space.running} 个活跃会话仍可从侧栏打开。
          </p>
          <p>
            {preview.machine} · <code>{space.root}</code>
          </p>
        </>
      ) : (
        <>
          <p>{preview.machine}</p>
          {single && <p>{preview.terminals.some(({ action }) => action === "terminate") ? "HC 会结束以下进程，Space 与项目目录保留。" : "可以收起视图，或先从原任务入口处理受保护的终端。"}</p>}
        </>
      )}
      {preview.terminals.length > 0 && (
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
                          ? entry.parent
                            ? `子终端受保护 · 父终端 ${entry.parent}`
                            : "观察视图 · 保留运行"
                          : "子终端受保护 · 保留运行"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
