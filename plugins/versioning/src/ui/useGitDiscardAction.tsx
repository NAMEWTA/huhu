import { Button, Dialog } from "@huhu/ui";
import { CapabilityError, createPlanIntentId, type EngineClient } from "@huhu/workbench";
import { useLayoutEffect, useRef, useState } from "react";
import type { WorkbenchRepositoryBaseline } from "../shared/workbench-baseline.js";
import { WorkbenchDiscardReview } from "../shared/workbench-discard.js";

interface DiscardActionProps {
  engine: EngineClient;
  target: { path: string; index: string; worktree: string } | null;
  discardBaseline: WorkbenchRepositoryBaseline | null | undefined;
  active: boolean;
  writable: boolean;
  statusReady: boolean;
  blocked: boolean;
  isBlocked(): boolean;
  submit(approval: WorkbenchDiscardReview, intentKey: string): string | null;
  resolveReturnFocus(): HTMLElement | null;
}
/** Owns the single original worktree preview/confirmation, never the durable
 * mutation itself. The existing Git receipt owner settles the submitted intent. */
export function useGitDiscardAction({
  engine,
  target,
  discardBaseline,
  active,
  writable,
  statusReady,
  blocked,
  isBlocked,
  submit,
  resolveReturnFocus,
}: DiscardActionProps) {
  const [discardReview, setDiscardReview] = useState<{ approval: WorkbenchDiscardReview; intentKey: string } | null>(
    null,
  );
  const [discardLoading, setDiscardLoading] = useState(false);
  const [discardError, setDiscardError] = useState<string | null>(null);
  const discardTrigger = useRef<HTMLButtonElement>(null);
  const discardCancel = useRef<HTMLButtonElement>(null);
  const discardRequest = useRef<{ controller: AbortController; scope: string } | null>(null);
  const discardScopeRef = useRef("");

  const discardEligible =
    !!target && target.index !== "?" && ["M", "D"].includes(target.worktree) && !!discardBaseline?.index && statusReady;
  const discardScope = JSON.stringify([
    engine.vaultId,
    engine.connectionGeneration,
    active,
    writable,
    statusReady,
    blocked,
    target?.path,
    discardBaseline,
  ]);
  useLayoutEffect(() => {
    discardScopeRef.current = discardScope;
    const pending = discardRequest.current;
    if (pending && pending.scope !== discardScope) {
      pending.controller.abort();
      discardRequest.current = null;
      setDiscardLoading(false);
    }
  }, [discardScope]);
  useLayoutEffect(() => () => discardRequest.current?.controller.abort(), [engine]);
  const reviewedDiscardPath = discardReview?.approval.path;
  useLayoutEffect(() => {
    if (!active || !writable || (reviewedDiscardPath && reviewedDiscardPath !== target?.path)) setDiscardReview(null);
    setDiscardError(null);
  }, [active, writable, target?.path, reviewedDiscardPath]);
  const discardStale =
    !!discardReview &&
    (!discardEligible ||
      JSON.stringify(discardBaseline) !== JSON.stringify(discardReview.approval.repository) ||
      discardReview.approval.path !== target?.path);
  const canPreviewDiscard = discardEligible && !blocked && !discardLoading;
  async function beginDiscard() {
    if (!canPreviewDiscard || !target || !discardBaseline || isBlocked() || discardRequest.current) return;
    const request = { controller: new AbortController(), scope: discardScope };
    discardRequest.current = request;
    setDiscardLoading(true);
    setDiscardError(null);
    const path = target.path;
    try {
      const result = await engine.call<unknown>(
        "git.discard.preview",
        { path, expected: discardBaseline },
        { signal: request.controller.signal },
      );
      if (
        discardRequest.current !== request ||
        request.controller.signal.aborted ||
        discardScopeRef.current !== request.scope
      )
        return;
      const parsed = WorkbenchDiscardReview.safeParse(result);
      if (
        !parsed.success ||
        parsed.data.path !== path ||
        JSON.stringify(parsed.data.repository) !== JSON.stringify(discardBaseline)
      ) {
        setDiscardError("无法核对当前工作文件及暂存版本，请重新读取。");
        return;
      }
      setDiscardReview({ approval: parsed.data, intentKey: createPlanIntentId() });
    } catch (error) {
      if (
        discardRequest.current !== request ||
        request.controller.signal.aborted ||
        discardScopeRef.current !== request.scope
      )
        return;
      setDiscardError(
        error instanceof CapabilityError && error.code === "INVALID_INPUT"
          ? "此文件类型或 Git 属性尚不能安全弃用；原文件未变。"
          : "无法核对当前未暂存更改，请重新读取。",
      );
    } finally {
      if (discardRequest.current === request) {
        discardRequest.current = null;
        setDiscardLoading(false);
      }
    }
  }
  function confirmDiscard() {
    if (!discardReview || discardStale || !canPreviewDiscard || isBlocked()) return;
    const { approval, intentKey } = discardReview;
    if (submit(approval, intentKey)) setDiscardReview(null);
  }

  return {
    trigger: target ? (
      <Button
        ref={discardTrigger}
        controlSize="compact"
        data-testid="git-discard-preview"
        disabled={!canPreviewDiscard}
        loading={discardLoading}
        onClick={() => void beginDiscard()}
      >
        放弃未暂存更改
      </Button>
    ) : null,
    notice: (
      <>
        {" "}
        {target && target.index === "?" ? (
          <p role="status" className="muted small">
            未跟踪文件不会由弃用操作删除。
          </p>
        ) : null}
        {discardError ? (
          <p role="alert" className="version-error">
            {discardError}
          </p>
        ) : null}{" "}
      </>
    ),
    dialog: (
      <Dialog
        open={discardReview !== null}
        title="放弃未暂存更改？"
        description="只将当前文件恢复到已核对的暂存区版本。已暂存内容、其他文件和未保存编辑器草稿不变。不会删除未跟踪文件。"
        initialFocusRef={discardCancel}
        returnFocusRef={discardTrigger}
        resolveReturnFocus={resolveReturnFocus}
        onClose={() => setDiscardReview(null)}
        error={discardStale ? "当前工作文件或暂存基线已变化，请取消并重新核对。" : null}
        actions={
          <>
            <Button ref={discardCancel} onClick={() => setDiscardReview(null)}>
              取消
            </Button>
            <Button variant="danger" disabled={discardStale || !canPreviewDiscard} onClick={confirmDiscard}>
              确认放弃未暂存更改
            </Button>
          </>
        }
      >
        {discardReview ? (
          <div className="version-confirm-target" data-testid="git-discard-pin">
            <p>{discardReview.approval.path}</p>
            <p>来源：暂存区（不重置 HEAD）</p>
            <dl>
              <dt>当前状态</dt>
              <dd>
                {discardReview.approval.before ? discardReview.approval.before.bytes + " 字节" : "工作文件已删除"}
              </dd>
              <dt>恢复版本</dt>
              <dd>{discardReview.approval.restoredBytes} 字节</dd>
              <dt>暂存版本</dt>
              <dd>
                <code>{discardReview.approval.repository.index}</code>
              </dd>
              <dt>文件版本</dt>
              <dd>
                <code>{discardReview.approval.indexBlob}</code>
              </dd>
            </dl>
          </div>
        ) : null}
      </Dialog>
    ),
  };
}
