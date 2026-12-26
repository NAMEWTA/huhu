import { useCallback } from "react";
import { type MailProvider } from "../shared/presets.js";
import { type MailAccountAction } from "./MailAccountRow.js";
import type { MailAccount } from "./mail-types.js";
import { isMailboxQuery, accountTitle, canRefreshAccount, refreshErrorMessage } from "./mail-module-model.js";
import type { MailModuleState } from "./MailModuleController.js";
import type { MailPresentationState } from "./useMailPresentation.js";

export function useMailAccountActions(state: MailModuleState, presentation: MailPresentationState) {
  const {
    engine,
    query,
    accounts,
    accountId,
    setAccountId,
    setSelectedFolder,
    dialog,
    setDialog,
    accountsOpen,
    setAccountsOpen,
    rowRequests,
    setRowSync,
    setCollapsed,
    setRestoringTarget,
    routeLookup,
  } = state;
  const { accountActionTrigger, accountList, switchAccounts, account, readOnly, isSyncing, refetchAccounts } =
    presentation;
  function closeAccountDialog() {
    if (dialog?.kind !== "add") void accounts.refetch();
    setDialog(null);
  }

  function manageAccount(row: MailAccount, kind: MailAccountAction, trigger: HTMLButtonElement) {
    accountActionTrigger.current = trigger;
    if (kind === "remove")
      setDialog({
        kind,
        target: { accountId: row.accountId, expectedRevision: row.revision, label: accountTitle(row) },
      });
    else setDialog({ kind, account: row });
  }

  const setSync = useCallback((id: string, state: { busy: boolean; failure?: string }) => {
    setRowSync((current) => {
      const next = new Map(current);
      if (state.busy || state.failure) next.set(id, { ...state, ...(state.failure && { failedAt: Date.now() }) });
      else next.delete(id);
      return next;
    });
  }, []);

  async function refreshAccount(row: MailAccount) {
    const { accountId: id } = row;
    if (readOnly || !canRefreshAccount(row) || isSyncing(id) || rowRequests.current.has(id)) return;
    const controller = new AbortController();
    rowRequests.current.set(id, controller);
    setSync(id, { busy: true });
    let failure: string | undefined;
    try {
      for (const { path: folder } of row.definition.folders) {
        if (controller.signal.aborted) return;
        try {
          await engine.call("mail.sync.refresh", { accountId: id, folder }, { write: true, signal: controller.signal });
        } catch (err) {
          failure ??= refreshErrorMessage(err);
        }
      }
    } finally {
      if (rowRequests.current.get(id) === controller) rowRequests.current.delete(id);
      if (!controller.signal.aborted) {
        setSync(id, { busy: false, ...(failure && { failure }) });
        void query.invalidateQueries({
          predicate: (entry) => entry.queryKey[0] === engine.vaultId && isMailboxQuery(entry.queryKey[1]),
        });
        void refetchAccounts();
      }
    }
  }

  function restoreAccountFocus() {
    if (dialog || !accountActionTrigger.current) return;
    const trigger = accountActionTrigger.current;
    accountActionTrigger.current = null;
    (trigger.isConnected && trigger.getClientRects().length
      ? trigger
      : accountsOpen || !switchAccounts.current?.getClientRects().length
        ? accountList.current?.querySelector<HTMLElement>("[data-mail-all-accounts], [data-mail-add-account]")
        : switchAccounts.current
    )?.focus();
  }

  function expandProvider(provider: MailProvider) {
    setCollapsed((current) =>
      current.has(provider) ? new Set([...current].filter((entry) => entry !== provider)) : current,
    );
  }

  function closeAccounts() {
    setAccountsOpen(false);
    requestAnimationFrame(() => {
      if (switchAccounts.current?.getClientRects().length) switchAccounts.current.focus();
    });
  }

  function chooseAccount(row: MailAccount) {
    routeLookup.current?.abort();
    setRestoringTarget(null);
    expandProvider(row.definition.settings.provider);
    if (row.accountId !== accountId) setSelectedFolder(null);
    setAccountId(row.accountId);
    if (accountsOpen) closeAccounts();
  }

  function toggleAccounts() {
    if (accountsOpen) {
      closeAccounts();
      return;
    }
    if (account) expandProvider(account.definition.settings.provider);
    setAccountsOpen(true);
    requestAnimationFrame(() => {
      const selector = accountId
        ? `[data-mail-account="${CSS.escape(accountId)}"]`
        : "[data-mail-all-accounts], [data-mail-add-account]";
      accountList.current?.querySelector<HTMLElement>(selector)?.focus();
    });
  }

  function addAccount(trigger: HTMLButtonElement) {
    accountActionTrigger.current = trigger;
    setDialog({ kind: "add" });
  }

  return {
    closeAccountDialog,
    manageAccount,
    setSync,
    refreshAccount,
    restoreAccountFocus,
    expandProvider,
    closeAccounts,
    chooseAccount,
    toggleAccounts,
    addAccount,
  };
}
export type MailAccountActions = ReturnType<typeof useMailAccountActions>;
