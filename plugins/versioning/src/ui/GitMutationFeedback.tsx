import { Button, Dialog } from "@huhu/ui";
import type { useGitPage } from "./useGitPage.js";

type State = ReturnType<typeof useGitPage>;
export function GitMutationReceipt({ active, mutation }: Pick<State, "active" | "mutation">) {
  const value = mutation.value;
  const committing = value.phase !== "idle" && value.target.kind === "commit";
  const discarding = value.phase !== "idle" && value.target.kind === "discard";
  const operationLabel = committing ? "提交" : discarding ? "放弃未暂存更改" : "取消暂存";
  const testPrefix = committing ? "git-commit" : discarding ? "git-discard" : "git-unstage";
  return active && value.phase !== "idle" ? (
    <section role="status" className="version-note version-unstage-receipt" data-testid={testPrefix + "-receipt"}>
      {value.phase === "sending" ? (
        "正在" + operationLabel + "…"
      ) : value.phase === "review" || value.phase === "checking" ? (
        value.reason === "accepted" ? (
          "原" + operationLabel + "已受理，回执未完成；请回查原操作。"
        ) : value.reason === "unavailable" ? (
          "暂时无法读取原" + operationLabel + "回执，不能确定是否执行；请回查原操作。"
        ) : (
          operationLabel + "回执尚未核验，请回查原操作。"
        )
      ) : value.phase === "completed" ? (
        committing ? (
          <>
            <span>已创建提交</span>
            <code>{value.target.commitId}</code>
            {!value.needsRefresh && value.postMatched === false
              ? "当前 Git 状态已变化，原提交说明仍保留，请重新核对。"
              : null}
          </>
        ) : discarding ? (
          <>
            <span>已放弃未暂存更改</span>
            <span>{value.target.discardPath}</span>
            {!value.needsRefresh && value.postMatched === false ? "当前工作文件或 Git 状态已变化，请重新核对。" : null}
          </>
        ) : (
          "已取消暂存 " + value.target.count + " 个文件"
        )
      ) : value.phase === "not-accepted" ? (
        "原" + operationLabel + "未受理，刷新状态后可重新确认。"
      ) : committing && value.target.failureCode === "INVALID_INPUT" ? (
        "当前仓库未通过原生提交条件（如签名、钩子或特殊 Git 配置）；未创建提交，说明保留。"
      ) : committing && value.target.failureCode === "VERSION_CONFLICT" ? (
        "分支、HEAD 或暂存内容已变化，原提交未创建；说明保留，请重新核对。"
      ) : discarding && value.target.failureCode === "VERSION_CONFLICT" ? (
        "工作文件或暂存基线已变化，原确认未执行；请重新核对。"
      ) : (
        "原" + operationLabel + "已失败，刷新状态后请重新确认。"
      )}
      {value.phase === "review" || value.phase === "checking" ? (
        <Button
          controlSize="compact"
          disabled={value.phase === "checking"}
          loading={value.phase === "checking"}
          data-testid={testPrefix + "-recheck"}
          onClick={() => void mutation.check()}
        >
          {"回查原" + operationLabel}
        </Button>
      ) : "needsRefresh" in value && value.needsRefresh ? (
        <>
          {value.refreshFailed ? "；刷新状态失败，请重新读取。" : "；正在刷新 Git 状态。"}
          <Button
            controlSize="compact"
            disabled={value.refreshing}
            loading={value.refreshing}
            data-testid={testPrefix + "-refresh"}
            onClick={() => void mutation.refresh()}
          >
            重新读取状态
          </Button>
        </>
      ) : null}
    </section>
  ) : null;
}
export function GitCommitDialog({ state }: { state: State }) {
  const {
    error,
    confirmation,
    setConfirmation,
    commitTrigger,
    cancelCommit,
    listSearch,
    checking,
    blocked,
    stale,
    commit,
  } = state;
  return (
    <Dialog
      open={confirmation !== null}
      title="确认提交"
      description="将提交暂存区中的全部文件，包括搜索结果以外的文件。"
      initialFocusRef={cancelCommit}
      returnFocusRef={commitTrigger}
      resolveReturnFocus={() => listSearch.current}
      onClose={() => setConfirmation(null)}
      busy={checking}
      error={stale && !checking ? "分支、HEAD 或暂存内容已变化，请取消并重新核对。" : error}
      actions={
        <>
          <Button ref={cancelCommit} disabled={checking} onClick={() => setConfirmation(null)}>
            取消
          </Button>
          <Button variant="primary" disabled={blocked || !!stale} loading={checking} onClick={() => void commit()}>
            确认提交
          </Button>
        </>
      }
    >
      {confirmation ? (
        <div className="version-confirm-target">
          <p>{confirmation.expected.symbolicRef}</p>
          <p data-testid="git-commit-message-review" className="version-commit-message-review">
            {confirmation.message}
          </p>
          <dl data-testid="git-commit-pin">
            <dt>仓库标识</dt>
            <dd>
              <code>{confirmation.expected.id}</code>
            </dd>
            <dt>已核对分支</dt>
            <dd>{confirmation.expected.symbolicRef}</dd>
            <dt>HEAD</dt>
            <dd>
              <code>{confirmation.expected.head ?? "尚无提交"}</code>
            </dd>
            <dt>暂存版本</dt>
            <dd>
              <code>{confirmation.expected.index}</code>
            </dd>
            <dt>本次提交意图</dt>
            <dd>
              <code>{confirmation.intentKey}</code>
            </dd>
          </dl>
          <p>核对的实际暂存路径 {confirmation.paths.length} 项</p>
          <ul data-testid="git-commit-paths">
            {confirmation.paths.map((file) => (
              <li key={file}>{file}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </Dialog>
  );
}
