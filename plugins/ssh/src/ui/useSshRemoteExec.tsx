import { Badge, Button, Dialog, DialogPresence, Field } from "@huhu/ui";
import { createRequestId, useCapability, type useEngine } from "@huhu/workbench";
import { Play } from "lucide-react";
import { useState } from "react";
import type { WorkbenchExecResult } from "../shared/exec.js";
import { t } from "./i18n.js";
import { message } from "./ssh-module-sessions.js";

type ExecResult = { command: string; value: WorkbenchExecResult };

function execStatus(result: WorkbenchExecResult): string {
  const request =
    result.stopRequested === "cancel" ? "已请求取消，" : result.stopRequested === "timeout" ? "已超时，" : "";
  if (result.state === "unknown") return request + "远端退出状态未知";
  if (result.exitCode !== null) return request + `${t.exitCode} ${result.exitCode}`;
  return request + (result.exitSignal ? `退出信号 ${result.exitSignal}` : "远端已报告退出信号");
}

/** The remote-command dialogue owns its input, single pending request,
 * cancellation and output. Kept under the existing SshModule lifetime. */
export function useSshRemoteExec(engine: ReturnType<typeof useEngine>) {
  const [execHost, setExecHost] = useState<string>();
  const [cmd, setCmd] = useState("");
  const [result, setResult] = useState<ExecResult | null>(null);
  const [runningExec, setRunningExec] = useState<{ id: string; stopping: boolean } | null>(null);
  const [execError, setExecError] = useState("");
  const jobs = useCapability<{ jobId: string; state: string }[]>(
    "ssh.jobs.list",
    { hostId: execHost },
    { enabled: Boolean(execHost) },
  );

  async function run() {
    if (!execHost || !cmd.trim() || runningExec) return;
    const id = createRequestId();
    const command = cmd;
    setResult(null);
    setExecError("");
    setRunningExec({ id, stopping: false });
    try {
      const value = await engine.call<WorkbenchExecResult>(
        "ssh.exec.run",
        { hostId: execHost, command, execId: id, timeoutSec: 60 },
        { write: true },
      );
      setResult({ command, value });
    } catch (cause) {
      setExecError(message(cause));
    } finally {
      setRunningExec(null);
    }
  }

  async function cancelExec() {
    if (!runningExec || runningExec.stopping) return;
    const { id } = runningExec;
    setRunningExec({ id, stopping: true });
    try {
      const { requested } = await engine.call<{ requested: boolean }>(
        "ssh.exec.cancel",
        { execId: id },
        { write: true },
      );
      if (requested) return;
    } catch (cause) {
      setExecError(message(cause));
    }
    setRunningExec((current) => (current?.id === id ? { id, stopping: false } : current));
  }

  function open(hostId: string) {
    setExecHost(hostId);
    setResult(null);
    setCmd("");
    setExecError("");
  }

  function renderDialog() {
    return (
        <DialogPresence>
          {(presentation) =>
            execHost && (
              <Dialog
                {...presentation}
                wide
                title="执行远程命令"
                onClose={() => {
                  if (!runningExec) setExecHost(undefined);
                }}
                error={execError}
              >
                <form
                  className="hu-stack"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run();
                  }}
                >
                  <Field label={t.exec}>
                    <input
                      aria-label={t.exec}
                      placeholder="uname -a"
                      value={cmd}
                      onChange={(event) => setCmd(event.currentTarget.value)}
                    />
                  </Field>
                  <div className="ssh-workspace-controls">
                    {runningExec && (
                      <Button disabled={runningExec.stopping} onClick={() => void cancelExec()}>
                        {runningExec.stopping ? "正在等待退出" : "取消远程命令"}
                      </Button>
                    )}
                    <Button variant="primary" type="submit" icon={Play} disabled={!cmd.trim() || Boolean(runningExec)}>
                      {t.run}
                    </Button>
                  </div>
                </form>
                {jobs.data?.map(({ jobId, state }) => (
                  <div key={jobId} className="ssh-workspace-controls">
                    <code>{jobId}</code>
                    <span>{state}</span>
                    {["connecting", "ready", "dispatching", "running"].includes(state) && (
                      <Button
                        onClick={() =>
                          void engine.call("ssh.jobs.cancel", { jobId }, { write: true }).then(
                            () => jobs.refetch(),
                            (cause: unknown) => setExecError(message(cause)),
                          )
                        }
                      >
                        取消外部作业
                      </Button>
                    )}
                  </div>
                ))}
                {result && (
                  <div className="ssh-exec-result" role="status">
                    <code>$ {result.command}</code>{" "}
                    <Badge tone={result.value.exitCode === 0 ? "success" : "neutral"}>{execStatus(result.value)}</Badge>
                    {result.value.stdout.truncated && (
                      <p>标准输出已截断，跳过 {result.value.stdout.skippedBytes} 字节。</p>
                    )}
                    {result.value.stderr.truncated && (
                      <p>标准错误已截断，跳过 {result.value.stderr.skippedBytes} 字节。</p>
                    )}
                    <h4>标准输出</h4>
                    <pre data-testid="exec-output">{result.value.stdout.text}</pre>
                    {result.value.stderr.text && (
                      <>
                        <h4>标准错误</h4>
                        <pre data-testid="exec-stderr">{result.value.stderr.text}</pre>
                      </>
                    )}
                  </div>
                )}
              </Dialog>
            )
          }
        </DialogPresence>
    );
  }

  return { hostId: execHost, open, renderDialog };
}
