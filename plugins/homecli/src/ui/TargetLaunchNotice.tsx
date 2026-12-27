import { useEffect, useRef, useState } from "react";
import { Button } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { readOriginalTerminal, type TargetLaunchRecovery } from "./target-launch.js";

export function TargetLaunchNotice({
  recovery,
  placed,
  changed,
  rootDirectory,
  editable,
  onRetry,
  onDismiss,
}: {
  recovery: TargetLaunchRecovery;
  placed: boolean;
  changed: boolean;
  rootDirectory: string;
  editable: boolean;
  onRetry(): void;
  onDismiss(): void;
}) {
  const engine = useEngine();
  const pending = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<string>();
  useEffect(() => () => pending.current?.abort(), []);
  async function inspect() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setStatus("正在核对原终端…");
    try {
      const terminal = await readOriginalTerminal(engine, recovery, controller.signal);
      if (!controller.signal.aborted)
        setStatus(`${terminal.address} · ${terminal.exitCode === undefined ? "仍在运行" : "已退出"}`);
    } catch (error) {
      if (!controller.signal.aborted) setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      pending.current = null;
    }
  }
  const { receipt } = recovery;
  const directory = receipt?.checkoutRoot ?? recovery.checkoutRoot ?? (changed ? undefined : rootDirectory);
  return (
    <div className="hu-callout" data-testid="workspace-launch-recovery">
      <p role="status">
        {receipt ? `原终端 ${receipt.address}` : "启动结果待核对"} ·{" "}
        {recovery.name ?? recovery.template ?? recovery.provider}
        {directory && ` · ${directory}`}
        {receipt && placed && !changed && " · 标签已保存，终端保留状态待核对。"}
        {changed && " · Space 已变化，仅可核对原终端。收起提示不会停止进程。"}
        {changed && status && ` · ${status}`}
      </p>
      {changed ? (
        <>
          <Button onClick={inspect}>核对原终端</Button>
          <Button onClick={onDismiss}>收起提示</Button>
        </>
      ) : (
        <Button disabled={!editable} onClick={onRetry}>
          {!receipt ? "核对原启动" : placed ? "核对并保留原终端" : "核对并放入标签"}
        </Button>
      )}
    </div>
  );
}
