import { type DialogPresentation, Button, Dialog } from "@huhu/ui";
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
  presentation,
  kind,
  preview,
  sessions,
  space,
  trigger,
  busy,
  onCancel,
  onConfirm,
}: {
  kind: CloseSelection["kind"];
  preview: ClosePreview;
  sessions?: readonly { terminalId: string | null; cwd?: string | undefined }[];
  space?: { name: string; root?: string; running: number };
  trigger: RefObject<HTMLElement | null>;
  busy: boolean;
  onCancel(): void;
  onConfirm(terminate: boolean): void;
} & { presentation?: DialogPresentation }) {
  const cancel = useRef<HTMLButtonElement>(null);
  const single = kind === "pane" || kind === "session";
  const canTerminate = preview.terminals.some(({ action }) => action === "terminate");
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      compact={single || kind === "space"}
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
          <Button ref={cancel} controlSize={single || kind === "space" ? "compact" : "standard"} variant={single || kind === "space" ? "ghost" : "secondary"} disabled={busy} onClick={onCancel}>
            {single && !canTerminate ? "返回" : "取消"}
          </Button>
          {(!single || !canTerminate) && (
            <Button disabled={busy} controlSize={kind === "space" ? "compact" : "standard"} variant={kind === "space" ? "primary" : "secondary"} onClick={() => onConfirm(false)}>
              仅收起视图
            </Button>
          )}
          {kind !== "space" && canTerminate && (
            <Button disabled={busy} variant="danger" controlSize={single ? "compact" : "standard"} onClick={() => onConfirm(true)}>
              {single ? "终止列出的进程" : "终止并关闭"}
            </Button>
          )}
        </>
      }
    >
      {space ? (
        <>
          <p className="homecli-close-summary">
            {space.name} 的 {preview.tabs} 个标签将收起。{space.running} 个活跃会话仍可从侧栏打开。
          </p>
          {space.root !== undefined && (
            <small className="homecli-close-space-context">
              {preview.machine} · <code>{space.root}</code>
            </small>
          )}
        </>
      ) : single ? (
        <p className="homecli-close-summary">{canTerminate ? "确认后结束以下进程，工作空间与项目目录会保留。" : "可以收起视图，或先从原任务入口处理受保护的终端。"}</p>
      ) : (
        <p>{preview.machine}</p>
      )}
      {preview.terminals.length > 0 && (
        <ul className={single || kind === "space" ? "homecli-close-impacts homecli-close-impact-list" : "homecli-close-impacts"}>
          {preview.terminals.map((entry) => (
            <li key={entry.address}>
              <strong>{entry.name}</strong> · <code>{entry.address}</code>
              <small className="homecli-close-space-context">
                {entry.state === "running" ? "运行中" : entry.state === "ended" ? "已结束" : "状态待核对"} · {sessions?.find(({ terminalId }) => terminalId === entry.address)?.cwd ?? "目录待核对"}
              </small>
              {(!single || entry.action !== "terminate" || entry.parent) && (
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
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
