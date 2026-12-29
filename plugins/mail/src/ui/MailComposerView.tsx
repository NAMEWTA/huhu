import { DialogPresence, Banner, controlMotion, Dialog } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { browserSessionLifetime } from "@huhu/workbench";
import { Save, Send } from "lucide-react";
import { Fragment } from "react";
import { MailDraftPlans } from "./MailDraftPlans.js";
import { settleUpload } from "./attachment-receipt.js";
import type { MailComposerModel } from "./MailComposer.js";
import { renderComposerFields } from "./MailComposerFields.js";

export function renderMailComposer(model: MailComposerModel) {
  const {
    presentation,
    inline,
    readOnly,
    previousDelivery,
    priorDeliveryPending,
    onNavigate,
    onSent,
    engine,
    titleId,
    form,
    recipientControl,
    title,
    confirmSend,
    setConfirmSend,
    confirmedSendGeneration,
    cancelSend,
    keepEditing,
    selection,
    reply,
    forward,
    forwarding,
    newTopic,
    draftId,
    uploadKey,
    uploadReceipt,
    unverified,
    revision,
    attachments,
    addresses,
    subject,
    dirty,
    editGeneration,
    retiredDraft,
    error,
    setError,
    recovery,
    busy,
    busyRef,
    confirmedAction,
    discard,
    setDiscard,
    picker,
    composingInput,
    recheck,
    run,
    close,
    sender,
    canSend,
    attachmentIssue,
    missingSource,
    originalAttachments,
    blocked,
    send,
    requestClose,
    addressFields,
  } = model;
  const composerTitle = reply
    ? reply.mode === "reply-all"
      ? "回复全部"
      : "回复邮件"
    : forward
      ? "转发邮件"
      : newTopic
        ? "新话题"
        : "写信";
  const formContent = (
    <>
      <form
        ref={form}
        className={inline ? "hu-mail-form" : "hu-mail-form hu-mail-compose-window"}
        aria-labelledby={titleId}
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        onKeyDownCapture={(event) => {
          if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (
            event.key === "Enter" &&
            (event.metaKey || event.ctrlKey) &&
            event.target instanceof Element &&
            event.target.closest("[contenteditable]")
          ) {
            event.preventDefault();
            event.stopPropagation();
            send();
          }
        }}
        onKeyDown={(event) => {
          if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (event.key === "Enter" && event.target instanceof HTMLInputElement && event.target.type === "text") {
            event.preventDefault();
          } else if (inline && event.key === "Escape" && !discard) {
            event.preventDefault();
            requestClose();
          }
        }}
      >
        <header className="hu-mail-row hu-mail-spread">
          <h2 id={titleId} ref={title} tabIndex={-1} className={inline ? undefined : "hu-mail-visually-hidden"}>
            {composerTitle}
          </h2>
          <Button variant="ghost" disabled={busy !== null && busy !== "attach"} onClick={requestClose}>
            关闭写信
          </Button>
        </header>
        {reply && <p className="hu-mail-help">回复原邮件「{reply.subject || "无主题"}」，发件人沿用来源邮箱。</p>}
        {forward && <p className="hu-mail-help">转发原邮件「{forward.subject || "无主题"}」</p>}
        {readOnly && <Banner>当前 Vault 为只读，草稿可查看。</Banner>}
        {recovery?.state === "unknown" && (
          <Banner
            action={
              <Button type="button" disabled={!!busy} loading={busy === "lookup"} onClick={() => void recheck()}>
                回查投递状态
              </Button>
            }
          >
            <span role="status">发信结果待核实，草稿已保留。请联网回查，避免重复发送。</span>
          </Banner>
        )}
        {recovery?.state === "committed" && (
          <Banner
            action={
              <Button type="button" disabled={dirty || !!busy} onClick={() => onSent(recovery.operationId)}>
                查看投递记录
              </Button>
            }
          >
            原邮件已提交；后续编辑没有随该次投递发送，请先保存草稿的新内容。
          </Banner>
        )}
        {recovery && "failed" in recovery && (
          <Banner
            action={
              <Button type="button" disabled={dirty || !!busy} onClick={() => onSent(recovery.operationId)}>
                {recovery.retryable && !readOnly ? "前往发件箱重试未投递地址" : "查看投递记录"}
              </Button>
            }
          >
            <span role="status">
              {recovery.state === "partial" ? "部分收件人未投递" : "已确认未投递"}。{recovery.failed.join("、")}
            </span>
          </Banner>
        )}
        {retiredDraft && (
          <Banner tone="danger">原稿已丢弃；后到编辑仍保留，请复制需要的内容并另建草稿，勿再次保存原稿。</Banner>
        )}
        {priorDeliveryPending && <Banner>正在核对原草稿的投递记录，请稍候。</Banner>}
        {!recovery && previousDelivery && (
          <Banner>这份草稿已有投递记录。请在发件箱核对或重试明确未投递的收件人。</Banner>
        )}
        {sender && !canSend && (
          <Banner>
            {sender.definition.settings.smtpEnabled
              ? "发件邮箱需要重新配置凭据。"
              : sender.definition.oauth?.route === "graph" && sender.definition.oauth.graphSend === false
                ? "Microsoft Graph 未授予当前凭据 Mail.Send 权限。"
                : reply
                  ? "原邮箱只接收邮件，回复可以保存为草稿。"
                  : "该账号只接收邮件。请选择可发送的发件人。"}
          </Banner>
        )}
        {reply && !sender && <Banner>此回复的来源邮箱当前不可用。</Banner>}
        {unverified && (
          <Banner
            action={
              <Button
                type="button"
                disabled={!!busy || unverified.receiving || browserSessionLifetime(engine.endpoint)?.signal.aborted}
                onClick={() => {
                  if (!unverified.receiving && !browserSessionLifetime(engine.endpoint)?.signal.aborted)
                    settleUpload(uploadKey, unverified.pending, "clear");
                }}
              >
                已核对附件
              </Button>
            }
          >
            <span role="alert">附件上传结果未知。请先刷新并核对原草稿的附件状态，勿盲目重传。</span>
          </Banner>
        )}
        {uploadReceipt?.pending.rejected && (
          <Banner
            action={
              <Button
                type="button"
                onClick={() => {
                  if (!browserSessionLifetime(engine.endpoint)?.signal.aborted)
                    settleUpload(uploadKey, uploadReceipt.pending, "clear");
                }}
              >
                知道了
              </Button>
            }
          >
            <span role="status">本次附件上传未提交。请核对原草稿后再选择附件。</span>
          </Banner>
        )}
        {error && <Banner tone="danger">{error}</Banner>}
        {renderComposerFields(model)}
        {/* Outside the busy fieldset, which would otherwise disable it during the upload it cancels. */}
        {!picker && busy === "attach" && (
          <Button type="button" onClick={() => selection.current?.abort()}>
            取消上传
          </Button>
        )}
        {attachmentIssue && <Banner>请先处理无法读取的附件。</Banner>}
        {missingSource.length > 0 && <Banner>请补选同名文件，或选择不转发未下载的附件。</Banner>}
        <footer className="hu-mail-row hu-mail-compose-actions">
          <Button
            disabled={
              readOnly ||
              retiredDraft ||
              busy !== null ||
              recovery?.state === "unknown" ||
              (!dirty && revision !== null)
            }
            icon={Save}
            loading={busy === "save"}
            onClick={() => void run("save")}
          >
            保存草稿
          </Button>
          <Button
            variant="danger"
            disabled={readOnly || !!recovery || !!unverified || busy !== null}
            onClick={() => setDiscard("discard")}
          >
            丢弃
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={readOnly || busy !== null || !!blocked}
            icon={Send}
            loading={busy === "send"}
          >
            发送邮件
          </Button>
        </footer>
      </form>
      <MailDraftPlans
        key={draftId}
        draftId={draftId}
        revision={dirty ? null : revision}
        writable={
          !readOnly && !busy && !recovery && !retiredDraft && !priorDeliveryPending && !previousDelivery && !unverified
        }
        onNavigate={onNavigate}
      />
    </>
  );
  return (
    <>
      {inline ? (
        <section className={`hu-mail-compose ${controlMotion.fadeIn}`} aria-labelledby={titleId}>
          {formContent}
        </section>
      ) : (
        <Dialog
          {...(presentation ?? { open: true })}
          title={composerTitle}
          wide
          compact
          testId="mail-composer-dialog"
          onClose={requestClose}
          {...(readOnly
            ? { initialFocusRef: title }
            : forwarding || newTopic
              ? { initialFocusRef: recipientControl }
              : {})}
        >
          {formContent}
        </Dialog>
      )}
      <DialogPresence>
        {(confirmation) =>
          confirmSend && (
            <Dialog
              {...confirmation}
              title="发送这封邮件？"
              initialFocusRef={cancelSend}
              onClose={() => setConfirmSend(false)}
              actions={
                <>
                  <Button ref={cancelSend} onClick={() => setConfirmSend(false)}>
                    取消发送
                  </Button>
                  <Button
                    variant="primary"
                    disabled={readOnly || busy !== null || !!blocked}
                    onClick={() => {
                      if (blocked || busyRef.current || readOnly) return;
                      setConfirmSend(false);
                      if (confirmedSendGeneration.current !== editGeneration.current || composingInput()) {
                        setError("确认发送后又有新编辑，请核对后重新确认。");
                        return;
                      }
                      void run("send");
                    }}
                  >
                    确认发送
                  </Button>
                </>
              }
            >
              <dl className="hu-mail-summary">
                <dt>发件人</dt>
                <dd>{sender?.definition.settings.email ?? "原邮箱不可用"}</dd>
                {addressFields.map(({ key, label }) =>
                  addresses[key].trim() ? (
                    <Fragment key={key}>
                      <dt>{label}</dt>
                      <dd>{addresses[key]}</dd>
                    </Fragment>
                  ) : null,
                )}
                <dt>主题</dt>
                <dd>{subject}</dd>
                <dt>附件</dt>
                <dd>{attachments.length + originalAttachments.length} 个</dd>
              </dl>
              {blocked && <Banner>当前无法发送，请返回写信页核对邮箱和草稿状态。</Banner>}
            </Dialog>
          )
        }
      </DialogPresence>
      <DialogPresence
        afterClose={() => {
          const action = confirmedAction.current;
          confirmedAction.current = null;
          if (action === "save") close();
          if (action === "discard") void run("discard");
        }}
      >
        {(presentation) =>
          discard && (
            <Dialog
              {...presentation}
              title="丢弃草稿？"
              description="本机的草稿将被丢弃。"
              initialFocusRef={keepEditing}
              onClose={() => setDiscard(null)}
              actions={
                <>
                  <Button ref={keepEditing} onClick={() => setDiscard(null)}>
                    继续编辑
                  </Button>
                  {discard === "close" && (
                    <Button
                      disabled={retiredDraft || recovery?.state === "unknown"}
                      onClick={() => {
                        confirmedAction.current = "save";
                        setDiscard(null);
                      }}
                    >
                      保存草稿并关闭
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    onClick={() => {
                      confirmedAction.current = "discard";
                      setDiscard(null);
                    }}
                  >
                    丢弃草稿
                  </Button>
                </>
              }
            >
              已提交的投递记录仍可在发件箱查看。
            </Dialog>
          )
        }
      </DialogPresence>
    </>
  );
}
