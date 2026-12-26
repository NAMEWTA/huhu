import { DialogPresence, Banner, Dialog } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { MailAccountDialog } from "./MailAccountDialog.js";
import { MailAccountNameDialog } from "./MailAccountNameDialog.js";
import { MailAccountRemovalDialog } from "./MailAccountRemovalDialog.js";
import { submissionPending } from "./outbox-recovery.js";
import { MailDraftPlans } from "./MailDraftPlans.js";
import { MailTime } from "./MailPresentation.js";
import { deliveryLabels, MailOutbox } from "./MailOutbox.js";
import type { MailModuleViewModel } from "./MailModuleController.js";

export function MailWorkspaceDialogs({ model }: { model: MailModuleViewModel }) {
  const { accountActionTrigger, accountId, accountList, accountsOpen, closeAccounts, rows, setAccountId } =
    model.accountsView;
  const { onNavigate, readOnly, zone } = model.navigationView;
  const {
    activeOperationId,
    deliveries,
    draft,
    drafts,
    library,
    libraryError,
    libraryQuery,
    loadingDraft,
    resume,
    setDraftId,
    setError,
    setLibrary,
    setOperationId,
    showDelivery,
  } = model.libraryView;
  const { composerSender, composing, setComposer } = model.composeView;
  const { changed, closeAccountDialog, dialog, restoreAccountFocus, setSync, engine } = model.dialogsView;
  return (
    <>
      <Dialog
        open={library !== null}
        title={library === "drafts" ? "草稿" : "发件箱"}
        wide
        error={libraryError}
        onClose={() => {
          setLibrary(null);
          setError("");
        }}
      >
        {libraryQuery.isPending && <Banner>正在读取邮件工作区…</Banner>}
        {libraryQuery.isError && (
          <Banner tone="danger" action={<Button onClick={() => void libraryQuery.refetch()}>重试</Button>}>
            无法读取邮件工作区。
          </Banner>
        )}
        {library === "drafts" && drafts.isSuccess && (
          <div className="hu-mail-library">
            <aside className="hu-mail-list" aria-label="草稿列表">
              {drafts.data.drafts.map((row) => (
                <Button
                  layout="choice"
                  key={row.draftId}
                  aria-pressed={row.draftId === draft?.draftId}
                  onClick={() => setDraftId(row.draftId)}
                >
                  {row.subject || "未填写主题"}
                </Button>
              ))}
              {!draft && <p>暂无草稿。</p>}
            </aside>
            {draft && (
              <article className="hu-mail-detail">
                <h3>{draft.subject || "未填写主题"}</h3>
                <p>
                  {rows.find((row) => row.accountId === draft.accountId)?.definition.settings.email ?? "未选发件人"}
                </p>
                <MailDraftPlans
                  key={draft.draftId}
                  draftId={draft.draftId}
                  revision={draft.revision}
                  writable={
                    !readOnly &&
                    !submissionPending(engine.vaultId, draft.draftId, draft.revision) &&
                    !deliveries.data?.operations.some((record) => record.draftId === draft.draftId)
                  }
                  onNavigate={onNavigate}
                />
                <Button variant="primary" loading={loadingDraft} onClick={() => void resume(draft.draftId)}>
                  {readOnly ? "查看草稿" : "继续编辑"}
                </Button>
              </article>
            )}
          </div>
        )}
        {library === "outbox" && deliveries.isSuccess && (
          <div className="hu-mail-library">
            <aside className="hu-mail-list" aria-label="投递记录列表">
              {deliveries.data.operations.map((row) => (
                <Button
                  layout="choice"
                  key={row.operationId}
                  aria-pressed={row.operationId === activeOperationId}
                  onClick={() => setOperationId(row.operationId)}
                >
                  {row.retained ? "保留的投递记录" : row.subject || "未填写主题"} · {deliveryLabels[row.state]}
                  {row.retained && <MailTime date={row.claimedAt} zone={zone} />}
                </Button>
              ))}
              {!activeOperationId && <p>暂无投递记录。</p>}
            </aside>
            {activeOperationId && (
              <MailOutbox
                key={activeOperationId}
                operationId={activeOperationId}
                zone={zone}
                accounts={rows}
                readOnly={readOnly}
                onChanged={changed}
                onRetry={showDelivery}
                onDeleted={() => {
                  setOperationId(null);
                  changed("已删除本机投递记录。");
                }}
              />
            )}
          </div>
        )}
      </Dialog>
      <DialogPresence afterClose={restoreAccountFocus}>
        {(presentation) =>
          dialog?.kind === "add" && (
            <MailAccountDialog
              presentation={presentation}
              onClose={closeAccountDialog}
              onSaved={(id) => {
                closeAccountDialog();
                setLibrary(null);
                setAccountId(id);
                if (accountsOpen) closeAccounts();
                changed("邮箱已保存。");
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence afterClose={restoreAccountFocus}>
        {(presentation) =>
          dialog?.kind === "repair" && (
            <MailAccountDialog
              presentation={presentation}
              key={dialog.account.accountId}
              repair={dialog.account}
              onClose={closeAccountDialog}
              onSaved={() => {
                setSync(dialog.account.accountId, { busy: false });
                closeAccountDialog();
                changed("邮箱认证已更新。");
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence afterClose={restoreAccountFocus}>
        {(presentation) =>
          dialog?.kind === "rename" && (
            <MailAccountNameDialog
              presentation={presentation}
              key={dialog.account.accountId}
              account={dialog.account}
              onClose={closeAccountDialog}
              onSaved={() => {
                closeAccountDialog();
                changed("邮箱名称已更新。");
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence afterClose={restoreAccountFocus}>
        {(presentation) =>
          dialog?.kind === "remove" && (
            <MailAccountRemovalDialog
              presentation={presentation}
              key={dialog.target.accountId}
              target={dialog.target}
              onClose={closeAccountDialog}
              onProgress={(state) => {
                if (state) {
                  setSync(dialog.target.accountId, { busy: false });
                  if (composerSender.current === dialog.target.accountId) {
                    composing.current = false;
                    composerSender.current = null;
                    setComposer(null);
                  }
                  if (accountId === dialog.target.accountId) {
                    setAccountId(null);
                  }
                }
                if (state === "removed") {
                  accountActionTrigger.current =
                    accountList.current?.querySelector<HTMLButtonElement>("[data-mail-all-accounts]") ?? null;
                  closeAccountDialog();
                }
                changed(state === "removed" ? "已删除该邮箱的本机资料。" : "");
              }}
            />
          )
        }
      </DialogPresence>
    </>
  );
}
