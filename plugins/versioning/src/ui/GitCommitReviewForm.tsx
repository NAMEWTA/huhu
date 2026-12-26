import { Button } from "@huhu/ui";
import { useId, type RefObject } from "react";
import { t } from "./i18n.js";
import type { CommitApproval } from "./git-commit-approval.js";
import type { useGitCommitReviewIntent } from "./useGitCommitReviewIntent.js";

type Props = {
  hasBaseline: boolean;
  approval: CommitApproval | null;
  waitingApproval: boolean;
  enabled: boolean;
  blocked: boolean;
  writable: boolean;
  mutationBlocked: boolean;
  isBlocked(): boolean;
  message: string;
  intent: ReturnType<typeof useGitCommitReviewIntent>;
  trigger: RefObject<HTMLButtonElement | null>;
  open(approval: CommitApproval, message: string): void;
  onMessage(message: string): void;
};

// This form can request a LOCAL read-only review, but never calls a Git writer.
export function GitCommitReviewForm({
  hasBaseline,
  approval,
  waitingApproval,
  enabled,
  blocked,
  writable,
  mutationBlocked,
  isBlocked,
  message,
  intent,
  trigger,
  open,
  onMessage,
}: Props) {
  const statusId = useId();
  return (
    <div className="version-git-manual">
      {!hasBaseline ? (
        <p role="status" className="muted small">
          暂存基线尚未核验，仍可浏览文件；请刷新后再核对提交。
        </p>
      ) : intent.notice || waitingApproval ? (
        <p id={statusId} role="status" className="muted small">
          {intent.notice ||
            (intent.waiting
              ? "正在核对：已请求打开确认窗口，不会执行 Git。"
              : "正在重新核对暂存基线；此时提交仅请求打开确认窗口，不会执行 Git。")}
        </p>
      ) : null}
      <form
        className="version-sidebar-actions"
        onSubmit={(event) => {
          event.preventDefault();
          if (!enabled || isBlocked() || !message.trim()) return;
          if (approval) {
            intent.cancel();
            open(approval, message);
          } else if (waitingApproval) intent.request();
        }}
      >
        <textarea
          className="hu-input"
          rows={3}
          maxLength={1_000_000}
          disabled={!writable || mutationBlocked}
          aria-label={t.git.message}
          placeholder={t.git.message}
          value={message}
          onChange={(event) => onMessage(event.target.value)}
        />
        <Button
          ref={trigger}
          type="submit"
          variant="primary"
          disabled={!message.trim() || blocked || (!approval && !waitingApproval)}
          aria-describedby={waitingApproval || intent.notice ? statusId : undefined}
          aria-busy={waitingApproval || intent.waiting || undefined}
          onBlur={intent.cancel}
        >
          {t.git.commit}
        </Button>
        {intent.waiting ? (
          <Button controlSize="compact" type="button" onClick={intent.cancel}>
            取消核对
          </Button>
        ) : null}
      </form>
    </div>
  );
}
