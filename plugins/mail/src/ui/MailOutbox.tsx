import { DialogPresence, Banner, Dialog } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { CapabilityError, useCapability, useEngine } from "@huhu/workbench";
import { useEffect, useRef, useState } from "react";
import type { Delivery, DeliverySummary, Draft, MailAccount } from "./mail-types.js";
import { MailTime } from "./MailPresentation.js";

export const deliveryLabels = {
  sending: "正在投递",
  unknown: "待核实",
  "not-delivered": "明确未投递",
  accepted: "服务端已接受",
  "partially-accepted": "部分接受",
} satisfies Record<DeliverySummary["state"], string>;

const failureByStage = {
  prepare: "无法准备邮件，请检查正文和附件。",
  credential: "发件账户不可用，请检查账户设置并重新授权。",
  connect: "无法连接发件服务器，请检查网络和服务器设置。",
  auth: "发件服务器未通过身份验证，请检查邮箱凭据。",
  envelope: "服务器未接受发件人或收件人，请核对邮箱地址。",
  data: "邮件服务商拒绝接收邮件，请核对邮件内容和发送限制。",
};

function deliveryFailure(row: Delivery) {
  if (row.state === "unknown") return "尚未确认邮件服务商是否接收。请核对已发送邮件，避免重复发送。";
  if (row.state === "partially-accepted") return "部分收件人未收到邮件，请核对下方投递结果。";
  if (row.state !== "not-delivered" || !("stage" in row)) return null;
  if (row.reason === "graph-send-permission") return "此账户缺少发送权限，请重新授权并允许发送邮件。";
  if (row.graphStatus === 403) return "Microsoft 拒绝发送，请核对账户的发送权限。";
  return failureByStage[row.stage];
}

const missingDraftMessage = "源草稿已丢弃，无法从这条记录创建重试。";

export function RecipientDeliveryList({
  recipients,
}: {
  recipients: Extract<Delivery, { recipients: unknown }>["recipients"];
}) {
  if (!recipients.length) return null;
  return (
    <ul aria-label="收件人投递结果">
      {recipients.map(({ address, state }) => (
        <li key={address}>
          <span>{address}</span> · {deliveryLabels[state]}
        </li>
      ))}
    </ul>
  );
}

export function MailOutbox({
  operationId,
  zone,
  accounts,
  readOnly,
  onChanged,
  onRetry,
  onDeleted,
}: {
  operationId: string;
  zone: string | null;
  accounts: MailAccount[];
  readOnly: boolean;
  onChanged(message: string): void;
  onRetry(operationId: string): void;
  onDeleted(): void;
}) {
  const engine = useEngine();
  const status = useCapability<Delivery | null>("mail.outbox.status", { operationId });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const keepRecord = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [recheck, setRecheck] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const row = status.data;
  const draftId = row?.retryableRecipients.length ? row.draftId : undefined;
  const draft = useCapability<{ draft: Draft | null }>("mail.drafts.get", { draftId }, { enabled: !!draftId });
  const refresh = status.refetch;

  useEffect(() => {
    if (row?.state !== "sending") return;
    const timer = window.setTimeout(() => {
      void refresh().then((result) => {
        if (result.data?.state !== "sending") onChanged("");
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [row?.state, refresh, status.dataUpdatedAt, onChanged]);

  if (status.isPending) return <p>正在读取投递记录…</p>;
  if (!row)
    return (
      <Banner
        tone={status.isError ? "danger" : "warning"}
        action={<Button onClick={() => void refresh()}>刷新</Button>}
      >
        {status.isError ? "无法读取投递记录。" : "这条投递记录已不存在。"}
      </Banner>
    );

  const delivery = row;
  const failure = deliveryFailure(row);
  const sender = accounts.find(({ accountId }) => accountId === draft.data?.draft?.accountId);
  const canRetry = sender?.definition.settings.smtpEnabled && sender.authState["account-password"] === "configured";
  const retryable = canRetry ? row.retryableRecipients : [];
  const recipients = "recipients" in row ? row.recipients : [];
  const destinations = retryable.filter((address) => selected.has(address));
  const sourceDraftMissing = draftId !== undefined && draft.isSuccess && draft.data.draft === null;
  const detailError = sourceDraftMissing ? missingDraftMessage : error;

  async function retry() {
    if (!destinations.length || busy || readOnly) return;
    setBusy(true);
    setError(null);
    try {
      const { draft } = await engine.call<{ draft: Draft | null }>("mail.drafts.get", { draftId: delivery.draftId });
      if (!draft) {
        setError(missingDraftMessage);
        return;
      }
      const { operationId: retryId } = await engine.call<{ operationId: string }>(
        "mail.outbox.retry",
        { parentOperationId: operationId, expectedRevision: draft.revision, recipients: destinations },
        { write: true },
      );
      onRetry(retryId);
    } catch (err) {
      setError(err instanceof CapabilityError ? err.message : "暂时无法确认重试是否已受理，请刷新发件箱。");
      await refresh();
      onChanged("");
    } finally {
      setBusy(false);
    }
  }

  async function deleteRecord() {
    setConfirmDelete(false);
    setBusy(true);
    setError(null);
    try {
      await engine.call("mail.outbox.deleteLocal", { operationId }, { write: true });
      onDeleted();
    } catch (err) {
      setError(err instanceof CapabilityError ? err.message : "删除本地投递记录失败。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="hu-mail-detail" aria-busy={draftId ? draft.isPending || draft.isFetching : undefined}>
      <h2>{row.retained ? "保留的投递记录" : row.subject || "未填写主题"}</h2>
      <p role="status">
        {deliveryLabels[row.state]} · <MailTime date={row.claimedAt} zone={zone} />
      </p>
      {row.retained && <p className="hu-mail-help">来源邮箱已移除。可用下方记录核对投递。</p>}
      {failure && <Banner tone="warning">{failure}</Banner>}
      {recheck && <p role="status">本机记录仍待核实。请与邮件服务商核对这次投递。</p>}
      {draftId && draft.isError && (
        <Banner tone="danger" action={<Button onClick={() => void draft.refetch()}>重新读取草稿</Button>}>
          暂时无法读取源草稿。
        </Banner>
      )}
      {draft.data?.draft && !canRetry && <Banner>请先在邮箱账户中恢复发信权限，再重试。</Banner>}
      <RecipientDeliveryList recipients={recipients} />
      {!!retryable.length && (
        <fieldset className="hu-mail-group" disabled={busy || readOnly}>
          <legend>选择明确未投递的收件人</legend>
          {retryable.map((address) => (
            <label className="hu-mail-check" key={address}>
              <input
                type="checkbox"
                checked={selected.has(address)}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSelected((current) => {
                    const next = new Set(current);
                    if (checked) next.add(address);
                    else next.delete(address);
                    return next;
                  });
                }}
              />
              {address}
            </label>
          ))}
          <Button variant="primary" disabled={!destinations.length} onClick={() => void retry()}>
            重试所选收件人
          </Button>
        </fieldset>
      )}
      {detailError && <Banner tone="danger">{detailError}</Banner>}
      <div className="hu-mail-row">
        {row.state === "unknown" && (
          <Button
            loading={status.isFetching}
            onClick={() =>
              void refresh().then((result) => {
                setRecheck(result.data?.state === "unknown" && !result.isError);
                setError(result.isError ? "无法刷新本机投递记录，请重试。" : null);
                onChanged("");
              })
            }
          >
            核对投递记录
          </Button>
        )}
        {row.state !== "unknown" && (
          <Button loading={status.isFetching} onClick={() => void refresh().then(() => onChanged(""))}>
            刷新投递状态
          </Button>
        )}
        <Button
          variant="danger"
          disabled={readOnly || busy || row.state === "sending"}
          onClick={() => setConfirmDelete(true)}
        >
          删除本地记录
        </Button>
      </div>
      <DialogPresence>
        {(presentation) =>
          confirmDelete && (
            <Dialog
              {...presentation}
              title="删除本地记录？"
              initialFocusRef={keepRecord}
              busy={busy}
              onClose={() => setConfirmDelete(false)}
              actions={
                <>
                  <Button ref={keepRecord} disabled={busy} onClick={() => setConfirmDelete(false)}>
                    取消
                  </Button>
                  <Button variant="danger" disabled={busy} onClick={() => void deleteRecord()}>
                    删除本地记录
                  </Button>
                </>
              }
            >
              此操作只删除 Vault 中的投递详情。服务商已接受的邮件仍保留在服务端。
            </Dialog>
          )
        }
      </DialogPresence>
    </article>
  );
}
