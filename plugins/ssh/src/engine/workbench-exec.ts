import { HuhuError, errors, newId } from "@huhu/contracts";
import type { ClientChannel } from "ssh2";
import { execDispatchTimeoutMs, execStopGraceMs, interruptExecChannel, readExecExit } from "./exec-interrupt.js";
import { ExecOutput } from "./job-output.js";
import type { WorkbenchExecResult } from "../shared/exec.js";
import type { AuditEntry, Conn } from "./manager-types.js";
/** Run on the current workbench connection and retain one bounded page per stream. */
export async function runWorkbenchExec(
  conn: Conn | undefined,
  execs: Map<string, () => boolean>,
  audit: (entry: Omit<AuditEntry, "at">) => void,
  hostId: string,
  command: string,
  opts: { timeoutSec?: number; execId?: string; signal?: AbortSignal } = {},
): Promise<WorkbenchExecResult> {
  if (!conn) throw new HuhuError("SSH_DISCONNECTED", "尚未连接该主机");
  if (!command.trim()) throw errors.invalidInput("命令不能为空");
  opts.signal?.throwIfAborted();
  const execId = opts.execId ?? newId("cap").replace("cap", "exec");
  if (execs.has(execId)) throw errors.invalidInput("SSH 命令正在执行");
  if (execs.size >= 8) throw errors.invalidInput("SSH 工作台命令并发数量已达上限");
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const stdout = new ExecOutput();
    const stderr = new ExecOutput();
    const appendStdout = (data: Buffer) => stdout.append(data);
    const appendStderr = (data: Buffer) => stderr.append(data);
    let stream: ClientChannel | undefined;
    let timer: NodeJS.Timeout | undefined;
    let exit: ReturnType<typeof readExecExit>;
    let stopRequested: WorkbenchExecResult["stopRequested"] = null;
    let finished = false;

    const schedule = (delay: number, callback: () => void) => {
      clearTimeout(timer);
      timer = setTimeout(callback, delay);
      timer.unref();
    };
    const cleanup = () => {
      finished = true;
      clearTimeout(timer);
      conn.target.off("close", lost);
      opts.signal?.removeEventListener("abort", cancel);
      execs.delete(execId);
      stream?.off("data", appendStdout);
      stream?.stderr.off("data", appendStderr);
    };
    const finish = (fallback: "dispatch-timeout" | "disconnected" | "exit-unreported") => {
      if (finished) return;
      cleanup();
      stream?.close();
      stdout.finish();
      stderr.finish();
      const reason =
        exit?.reason ??
        (stopRequested === "cancel"
          ? "cancel-unconfirmed"
          : stopRequested === "timeout"
            ? "timeout-unconfirmed"
            : fallback);
      const exitCode = exit && "exitCode" in exit ? exit.exitCode : null;
      const exitSignal = exit && "exitSignal" in exit ? (exit.exitSignal ?? null) : null;
      const state = exit?.state ?? "unknown";
      audit({
        hostId,
        action: "exec",
        result: state === "unknown" ? "unknown" : exitCode === 0 ? "ok" : "failed",
        detail: `命令长度 ${command.length}`,
      });
      resolve({
        execId,
        state,
        reason,
        exitCode,
        exitSignal,
        stopRequested,
        ms: Date.now() - started,
        stdout: stdout.tail(),
        stderr: stderr.tail(),
      });
    };
    const lost = () => finish("disconnected");
    const requestStop = (why: "cancel" | "timeout") => {
      if (finished || stopRequested || exit) return false;
      stopRequested = why;
      if (stream) interruptExecChannel(stream);
      schedule(execStopGraceMs, () => finish("exit-unreported"));
      return true;
    };
    const cancel = () => requestStop("cancel");
    const refused = () => {
      cleanup();
      reject(new HuhuError("SSH_DISCONNECTED", "服务器拒绝打开 SSH 命令通道"));
    };

    execs.set(execId, cancel);
    conn.target.once("close", lost);
    opts.signal?.addEventListener("abort", cancel, { once: true });
    schedule(execDispatchTimeoutMs, () => finish("dispatch-timeout"));
    try {
      conn.target.exec(command, (error, channel) => {
        if (finished) {
          if (channel) {
            interruptExecChannel(channel);
            channel.close();
          }
          return;
        }
        if (error) return error.message === "Unable to exec" ? refused() : lost();
        stream = channel;
        channel.on("data", appendStdout);
        channel.stderr.on("data", appendStderr);
        channel.once("exit", (code: number | null, signal?: string) => {
          exit = readExecExit(code, signal);
        });
        channel.once("close", () => finish("exit-unreported"));
        channel.on("error", lost);
        if (stopRequested) interruptExecChannel(channel);
        else schedule((opts.timeoutSec ?? 60) * 1000, () => requestStop("timeout"));
      });
    } catch (error) {
      if (error instanceof Error && error.message === "Not connected") refused();
      else lost();
    }
  });
}
