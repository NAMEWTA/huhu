import { Banner, Button, Dialog } from "@huhu/ui";
import type { PluginCenterActions } from "./usePluginCenterActions.js";

type ReviewActions = Pick<
  PluginCenterActions,
  | "review"
  | "reviewOpen"
  | "uninstall"
  | "uninstallOpen"
  | "setReview"
  | "setUninstall"
  | "acceptReview"
  | "submitUninstall"
  | "dialogError"
  | "returnFocus"
  | "cancelReview"
  | "cancelUninstall"
  | "busy"
>;

export function PluginCenterDialogs({
  actions,
  titleOf,
  writeBlocked,
}: {
  actions: ReviewActions;
  titleOf(id: string): string;
  writeBlocked: boolean;
}) {
  const {
    review,
    reviewOpen,
    uninstall,
    uninstallOpen,
    setReview,
    setUninstall,
    acceptReview,
    submitUninstall,
    dialogError,
    returnFocus,
    cancelReview,
    cancelUninstall,
    busy,
  } = actions;
  return (
    <>
      {review && (
        <Dialog
          open={reviewOpen}
          compact
          testId={review.kind === "trust" ? "plugin-trust-dialog" : "plugin-confirm"}
          title={
            review.kind === "restore"
              ? "恢复插件默认？"
              : review.kind === "trust"
                ? "核对当前扩展包"
                : review.alsoEnabled.length
                  ? "同时启用所需插件？"
                  : "以下插件将暂停运行"
          }
          description={
            review.kind === "trust"
              ? `${review.plugin.title} · 版本 ${review.plugin.version}`
              : titleOf(review.change.id)
          }
          initialFocusRef={cancelReview}
          returnFocusRef={returnFocus}
          busy={busy}
          error={dialogError}
          onClose={() => setReview(undefined)}
          actions={
            <>
              <Button ref={cancelReview} disabled={busy} onClick={() => setReview(undefined)}>
                取消
              </Button>
              <Button
                variant="primary"
                loading={busy}
                disabled={writeBlocked}
                data-testid={
                  review.kind === "restore"
                    ? "plugin-restore-confirm"
                    : review.kind === "trust"
                      ? "plugin-trust-confirm"
                      : "plugin-dependency-confirm"
                }
                onClick={acceptReview}
              >
                {review.kind === "restore" ? "恢复默认" : review.kind === "trust" ? "信任此内容" : "确认"}
              </Button>
            </>
          }
        >
          {review.kind === "restore" ? (
            <p>
              将移除此插件在当前资料库中的启停选择，恢复为默认{review.plugin.defaultEnabled ? "启用" : "停用"}
              。其他资料库和工具授权保持不变。
            </p>
          ) : review.kind === "trust" ? (
            <>
              {review.changed && (
                <Banner data-testid="plugin-trust-updated">内容再次变化。请重新核对下面的摘要。</Banner>
              )}
              <div className="shell-plugin-center-digest">
                <strong>内容摘要</strong>
                <code data-testid="plugin-trust-digest">{review.plugin.contentDigest}</code>
              </div>
              <h3>请求权限</h3>
              {review.plugin.permissions.length ? (
                <ul>
                  {review.plugin.permissions.map((permission) => (
                    <li key={permission}>
                      <code>{permission}</code>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>无</p>
              )}
            </>
          ) : (
            <>
              {review.alsoEnabled.length > 0 && (
                <>
                  <h3>将一并启用</h3>
                  <ul data-testid="plugin-also-enable">
                    {review.alsoEnabled.map((id) => (
                      <li key={id} data-plugin={id}>
                        {titleOf(id)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {review.alsoDisabled.length > 0 && (
                <>
                  <h3>将暂停运行</h3>
                  <ul data-testid="plugin-also-disable">
                    {review.alsoDisabled.map((id) => (
                      <li key={id} data-plugin={id}>
                        {titleOf(id)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <p className="muted">
                {review.alsoEnabled.length
                  ? "确认后一次保存这些选择。"
                  : "这些插件的启用设置会保留，所需插件恢复后可继续运行。"}
              </p>
            </>
          )}
        </Dialog>
      )}
      {uninstall && (
        <Dialog
          open={uninstallOpen}
          compact
          title={`卸载「${uninstall.title}」？`}
          description="扩展包会被删除。它保存的数据默认保留，重新安装后可继续使用。"
          testId="plugin-uninstall-dialog"
          initialFocusRef={cancelUninstall}
          returnFocusRef={returnFocus}
          busy={busy}
          error={dialogError}
          onClose={() => setUninstall(undefined)}
          actions={
            <>
              <Button ref={cancelUninstall} disabled={busy} onClick={() => setUninstall(undefined)}>
                取消
              </Button>
              <Button
                variant="danger"
                data-testid="plugin-uninstall-confirm"
                loading={busy}
                disabled={writeBlocked || !uninstallOpen}
                onClick={() => void submitUninstall()}
              >
                卸载
              </Button>
            </>
          }
        >
          <label className="shell-plugin-center-check">
            <input
              type="checkbox"
              checked={uninstall.erase}
              disabled={busy || !uninstallOpen || !uninstall.installationId}
              onChange={(event) => {
                const erase = event.currentTarget.checked;
                setUninstall((draft) => draft && { ...draft, erase });
              }}
            />
            同时擦除扩展数据（不可恢复）
          </label>
        </Dialog>
      )}
    </>
  );
}
