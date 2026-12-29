import { controlMotion } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { ChevronRight, Folder } from "lucide-react";
import { mailPreset } from "../shared/presets.js";
import { MailAccountRow, type MailAccountAction } from "./MailAccountRow.js";
import type { MailModuleViewModel } from "./MailModuleController.js";
import { accountTitle, canRefreshAccount, accountStatus } from "./mail-module-model.js";

export function renderAccountSidebar(model: MailModuleViewModel, inlineAccounts: boolean) {
  const {
    account,
    accountActionTrigger,
    accountId,
    accountList,
    accountPaneId,
    accountSetupAvailable,
    accounts,
    accountsOpen,
    addAccount,
    canManageAccounts,
    canRefreshAll,
    chooseAccount,
    closeAccounts,
    collapsed,
    folder,
    groups,
    isSyncing,
    manageAccount,
    refreshAccount,
    rowSync,
    rows,
    scheduledSync,
    spinning,
    setAccountId,
    setCollapsed,
    setSelectedFolder,
  } = model.accountsView;
  const { clearLocation, readOnly } = model.navigationView;
  const { setDialog } = model.dialogsView;
  const pendingRemovals =
    canManageAccounts &&
    accountSetupAvailable &&
    accounts.data?.pendingRemovals?.map((target) => (
      <Button
        key={target.accountId}
        onClick={(event) => {
          accountActionTrigger.current = event.currentTarget;
          setDialog({ kind: "remove", target });
        }}
      >
        继续清理 {target.label}
      </Button>
    ));

  const accountSidebar = (
    <aside ref={accountList} id={accountPaneId} aria-label="邮箱账号" className="hu-mail-account-sidebar">
      {inlineAccounts && (
        <header className="hu-mail-column-head">
          <h2>邮箱</h2>
        </header>
      )}
      <div className="hu-mail-account-scroll">
        <MailAccountRow
          title="全部账号"
          selected={!account}
          unread={
            accounts.data && rows.every((row) => row.mailbox)
              ? rows.reduce((count, row) => count + (row.mailbox?.unread ?? 0), 0)
              : undefined
          }
          busy={rows.some((row) => !!isSyncing(row.accountId))}
          spinning={spinning.has(undefined)}
          {...(canRefreshAll && { onRefresh: () => rows.forEach((row) => void refreshAccount(row)) })}
          onSelect={() => {
            setAccountId(null);
            setSelectedFolder(null);
            clearLocation();
            if (accountsOpen) closeAccounts();
          }}
        />
        {[...groups].map(([provider, members]) => (
          <div key={provider} className="hu-mail-provider">
            <Button
              variant="ghost"
              layout="item"
              aria-expanded={!collapsed.has(provider)}
              onClick={() =>
                setCollapsed((current) =>
                  current.has(provider)
                    ? new Set([...current].filter((item) => item !== provider))
                    : new Set([...current, provider]),
                )
              }
            >
              <ChevronRight className={controlMotion.chevron} size={14} aria-hidden="true" />
              {mailPreset(provider).label}
            </Button>
            <div className="hu-mail-provider-accounts" hidden={collapsed.has(provider)}>
              {members.map((row) => (
                <div key={row.accountId}>
                  <MailAccountRow
                    accountId={row.accountId}
                    title={accountTitle(row)}
                    selected={row.accountId === account?.accountId}
                    unread={row.mailbox?.unread}
                    busy={!!isSyncing(row.accountId)}
                    spinning={spinning.has(row.accountId)}
                    status={accountStatus(
                      row,
                      !!isSyncing(row.accountId),
                      rowSync.get(row.accountId)?.failure,
                      scheduledSync.get(row.accountId),
                      accounts.isError,
                    )}
                    {...(!readOnly && canRefreshAccount(row) && { onRefresh: () => void refreshAccount(row) })}
                    {...(canManageAccounts &&
                      accountSetupAvailable && {
                        onManage: (kind: MailAccountAction, trigger: HTMLButtonElement) =>
                          manageAccount(row, kind, trigger),
                      })}
                    onSelect={() => {
                      if (row.accountId !== accountId) clearLocation();
                      chooseAccount(row);
                    }}
                  />
                  {row.accountId === accountId && row.definition.folders.length > 0 && (
                    <nav className="hu-mail-folder-list" aria-label="邮箱文件夹">
                      {row.definition.folders.map(({ path, name }) => (
                        <Button
                          key={path}
                          variant="ghost"
                          layout="item"
                          aria-current={folder === path ? "true" : undefined}
                          title={path}
                          onClick={() => {
                            clearLocation();
                            setSelectedFolder({ accountId: row.accountId, path });
                            if (accountsOpen) closeAccounts();
                          }}
                        >
                          <Folder size={13} aria-hidden="true" />
                          <span>{name || path}</span>
                        </Button>
                      ))}
                    </nav>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
        {pendingRemovals}
      </div>
      <footer className="hu-mail-column-foot">
        <Button
          data-mail-add-account
          disabled={!accountSetupAvailable}
          onClick={(event) => addAccount(event.currentTarget)}
        >
          添加邮箱
        </Button>
      </footer>
    </aside>
  );
  return { accountSidebar, pendingRemovals };
}
