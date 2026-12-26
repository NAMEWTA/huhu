import { Button } from "@huhu/ui";
import { useCapability, useEngine } from "@huhu/workbench";
import { useState } from "react";

interface PlanReview {
  revision: string;
  target: string;
  command: string;
  shell: string;
  space: { root: string };
  approved: boolean;
  rejected: boolean;
  approvalId: string | null;
}

export function TerminalPlanApproval({ planId, revision }: { planId: string; revision: string }) {
  const engine = useEngine();
  const review = useCapability<PlanReview>("automations.terminal.approval.review", { planId });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = review.data;

  async function change(reject = false) {
    if (
      !current ||
      current.revision !== revision ||
      busy ||
      review.error ||
      (reject && (current.approved || current.rejected))
    )
      return;
    const input = { planId, expectedRevision: current.revision, expectedApprovalId: current.approvalId };
    setBusy(true);
    setError("");
    try {
      if (current.approved) {
        await engine.call("automations.terminal.approval.revoke", input, { write: true });
      } else {
        await engine.call(
          reject ? "automations.terminal.approval.reject" : "automations.terminal.approval.approve",
          { ...input, target: current.target },
          { write: true },
        );
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "无法更新本机批准。");
    } finally {
      await review.refetch();
      setBusy(false);
    }
  }

  return (
    <section aria-label="本机终端批准" className="hu-stack">
      {review.error ? (
        <p role="alert">
          {review.error.message} <Button onClick={() => void review.refetch()}>重新读取</Button>
        </p>
      ) : current ? (
        <>
          <dl>
            <dt>工作目录</dt>
            <dd>
              <code>{current.space.root}</code>
            </dd>
            <dt>{current.shell} 命令</dt>
            <dd>
              <pre className="hu-tw-source-preview">
                <code>{current.command}</code>
              </pre>
            </dd>
          </dl>
          <p role="status">
            {current.approved ? "本机已批准此命令。" : current.rejected ? "本机已拒绝此命令。" : "此命令待本机批准。"}
          </p>
          <div className="automations-plan-actions">
            <Button loading={busy} disabled={current.revision !== revision} onClick={() => void change()}>
              {current.approved ? "撤销本机批准" : "批准此命令"}
            </Button>
            {!current.approved && !current.rejected && (
              <Button disabled={busy || current.revision !== revision} onClick={() => void change(true)}>
                拒绝此命令
              </Button>
            )}
          </div>
        </>
      ) : (
        <p role="status">正在读取命令和工作目录…</p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
