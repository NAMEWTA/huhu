import { type DialogPresentation } from "@huhu/ui";
import { onOpenMailDeliveryRequest, type ModuleProps } from "@huhu/workbench";
import { useCallback, useEffect } from "react";
import type { DraftContent } from "../engine/draft-content.js";
import { MailComposer, type MailComposerLeave } from "./MailComposer.js";
import { type RelatedDraft } from "./MailReader.js";
import type { Draft } from "./mail-types.js";
import { relatedDraft } from "./mail-module-model.js";
import type { MailModuleState } from "./MailModuleController.js";
import type { MailPresentationState } from "./useMailPresentation.js";

export function useMailComposeActions(
  state: MailModuleState,
  ui: MailPresentationState,
  registerComposerGuard: (owner: NonNullable<MailModuleState["composer"]>, leave: MailComposerLeave) => () => void,
  onNavigate: ModuleProps["onNavigate"],
) {
  const {
    engine,
    deliveries,
    setLibrary,
    setOperationId,
    composer,
    setComposer,
    readingMessage,
    composing,
    returnToComposeTrigger,
    composerSender,
    feedback,
  } = state;
  const { setError, composeTrigger, draftsTrigger, setLoadingDraft, rows, account, readOnly, changed } = ui;
  function closeComposer() {
    composing.current = false;
    composerSender.current = null;
    setComposer(null);
    returnToComposeTrigger.current = true;
    if (inlineComposer) requestAnimationFrame(restoreComposerFocus);
  }
  function restoreComposerFocus() {
    if (!returnToComposeTrigger.current || composing.current) return;
    returnToComposeTrigger.current = false;
    (composeTrigger.current?.isConnected ? composeTrigger.current : draftsTrigger.current)?.focus();
  }

  function showComposer(draft: Draft | null, seed?: DraftContent, trigger = document.activeElement) {
    if (composing.current) {
      document.querySelector<HTMLElement>('.hu-mail-compose [contenteditable="true"]')?.focus();
      feedback("请先完成当前草稿。", "info");
      return;
    }
    returnToComposeTrigger.current = false;
    composing.current = true;
    composerSender.current = draft
      ? draft.accountId
      : seed
        ? seed.accountId
        : account?.definition.settings.smtpEnabled
          ? account.accountId
          : null;
    composeTrigger.current = trigger instanceof HTMLElement ? trigger : null;
    // Keep this editor mounted when navigation changes the active message.
    const inline = !!seed?.reply || (readingMessage !== null && draft?.reply?.localMessageId === readingMessage);
    setComposer({ draft, ...(seed && { seed }), inline });
  }

  function composeFromMessage(draft: RelatedDraft, quote: string, trigger: HTMLElement | null) {
    showComposer(null, relatedDraft(draft, quote), trigger);
  }

  async function resume(id: string) {
    setError("");
    setLoadingDraft(true);
    try {
      const { draft: saved } = await engine.call<{ draft: Draft | null }>("mail.drafts.get", { draftId: id });
      if (!saved) throw new Error("此草稿已被丢弃或移除。");
      setLibrary(null);
      showComposer(saved, undefined, draftsTrigger.current);
    } catch (err) {
      setError(err instanceof Error ? err.message : "无法打开草稿。");
    } finally {
      setLoadingDraft(false);
    }
  }

  function openDelivery(id: string) {
    setOperationId(id);
    setLibrary("outbox");
  }

  useEffect(
    () =>
      onOpenMailDeliveryRequest(({ vaultId, operationId }) => {
        if (vaultId === engine.vaultId) openDelivery(operationId);
      }),
    [engine.vaultId],
  );

  function showDelivery(id: string) {
    openDelivery(id);
    changed("投递请求已受理，请查看逐收件人结果。", "info");
  }

  const inlineComposer = composer?.inline === true;
  const registerLeaveGuard = useCallback(
    (leave: MailComposerLeave) => {
      if (!composer) throw new Error("缺少写信会话");
      return registerComposerGuard(composer, leave);
    },
    [composer, registerComposerGuard],
  );
  const renderComposer = (presentation?: DialogPresentation) =>
    composer && (
      <MailComposer
        key={composer.draft ? JSON.stringify([engine.vaultId, composer.draft.draftId, composer.draft.revision]) : "new"}
        {...(presentation && { presentation })}
        onNavigate={onNavigate}
        draft={composer.draft}
        {...(composer.seed && { seed: composer.seed })}
        inline={inlineComposer}
        accounts={rows}
        initialAccountId={account?.definition.settings.smtpEnabled ? account.accountId : null}
        readOnly={readOnly}
        priorDeliveryPending={!!composer.draft && (!deliveries.isSuccess || deliveries.fetchStatus !== "idle")}
        previousDelivery={
          !!composer.draft && !!deliveries.data?.operations.some((record) => record.draftId === composer.draft?.draftId)
        }
        registerLeaveGuard={registerLeaveGuard}
        onChanged={changed}
        onSenderChange={(sender) => {
          composerSender.current = sender;
        }}
        onClose={closeComposer}
        onSent={(id) => {
          composing.current = false;
          composerSender.current = null;
          setComposer(null);
          showDelivery(id);
        }}
      />
    );

  return {
    restoreComposerFocus,
    showComposer,
    composeFromMessage,
    resume,
    openDelivery,
    showDelivery,
    inlineComposer,
    renderComposer,
  };
}
