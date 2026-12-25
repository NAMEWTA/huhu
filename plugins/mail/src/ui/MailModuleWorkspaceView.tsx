import { DialogPresence, Banner, controlMotion, Dialog, EmptyState, PageLayout, SlideDrawer } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { host } from "@huhu/workbench";
import { ChevronRight, Folder, Mail, Plus, Search } from "lucide-react";
import { type CSSProperties } from "react";
import { mailPreset } from "../shared/presets.js";
import { MailAccountDialog } from "./MailAccountDialog.js";
import { MailAccountNameDialog } from "./MailAccountNameDialog.js";
import { MailAccountRemovalDialog } from "./MailAccountRemovalDialog.js";
import { MailAccountRow, type MailAccountAction } from "./MailAccountRow.js";
import { MailCacheSettings } from "./MailCacheSettings.js";
import { MailAiApprovals } from "./MailAiApprovals.js";
import { MailAiSettings } from "./MailAiSettings.js";
import { submissionPending } from "./outbox-recovery.js";
import { MailDraftPlans } from "./MailDraftPlans.js";
import { MailTime } from "./MailPresentation.js";
import { deliveryLabels, MailOutbox } from "./MailOutbox.js";
import { MailPaneSeparator } from "./MailPaneSeparator.js";
import { MailSearch } from "./MailSearch.js";
import { MailSyncSettings } from "./MailSyncSettings.js";
import { MailSubsetSettings } from "./MailSubsetSettings.js";
import { MailReadRevision } from "./mail-observation.js";
import type { MailModuleViewModel } from "./MailModuleController.js";
import { Mailbox } from "./MailModuleMailbox.js";
import { accountTitle, canRefreshAccount, accountStatus } from "./mail-module-model.js";

export function MailModuleWorkspaceView({ model }: { model: MailModuleViewModel }) {
  const {
    access,
    account,
    accountActionTrigger,
    accountColumn,
    accountId,
    accountList,
    accountNames,
    accountPaneId,
    accountSetup,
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
    setAccountId,
    setCollapsed,
    setSelectedFolder,
    switchAccounts,
    toggleAccounts,
  } = model.accountsView;
  const {
    cacheRevision,
    clearLocation,
    contactWidth,
    location,
    navigation,
    onNavigate,
    paneSaveFailed,
    period,
    periodControl,
    readOnly,
    readRevision,
    rememberedConversations,
    resizePane,
    retryPaneSaves,
    selectionKey,
    setPeriod,
    setReadingMessage,
    setReadingTarget,
    time,
    zone,
  } = model.navigationView;
  const {
    accountEpoch,
    accountVersions,
    detailSearch,
    locate,
    openSearch,
    searchOpen,
    searchReturn,
    searchRevision,
    searchTrigger,
    setSearchOpen,
  } = model.searchView;
  const {
    activeOperationId,
    deliveries,
    draft,
    drafts,
    draftsTrigger,
    error,
    library,
    libraryError,
    libraryQuery,
    loadingDraft,
    openDelivery,
    resume,
    setDraftId,
    setError,
    setLibrary,
    setOperationId,
    showDelivery,
  } = model.libraryView;
  const {
    aiSettings,
    settings,
    settingsFromPlan,
    settingsOpen,
    setSettingsFromPlan,
    setSettingsOpen,
    sourceAccount,
    syncSettings,
    syncTrigger,
  } = model.settingsView;
  const {
    composeFromMessage,
    composerSender,
    composing,
    inlineComposer,
    renderComposer,
    restoreComposerFocus,
    setComposer,
    showComposer,
  } = model.composeView;
  const { changed, closeAccountDialog, dialog, restoreAccountFocus, setDialog, setSync, engine } = model.dialogsView;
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

  const libraryButtons = (
    <>
      <Button type="button" ref={draftsTrigger} onClick={() => setLibrary("drafts")}>
        草稿
      </Button>
      <Button onClick={() => setLibrary("outbox")}>发件箱</Button>
    </>
  );
  const inlineAccounts = accountColumn.space === 0 || accountColumn.space >= 920;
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
  const listActions = (
    <div className="hu-mail-list-actions">
      <span className="hu-mail-switch-accounts">
        <Button
          type="button"
          aria-haspopup="dialog"
          ref={switchAccounts}
          aria-expanded={accountsOpen}
          aria-controls={accountPaneId}
          onClick={toggleAccounts}
        >
          切换邮箱
        </Button>
      </span>
      <Button
        type="button"
        aria-label="搜索邮件"
        layout="item"
        rowAppearance="search"
        ref={searchTrigger}
        onClick={openSearch}
      >
        <Search size={14} aria-hidden="true" />
        <span>搜索邮件</span>
        <kbd className="hu-mail-search-shortcut" aria-hidden="true">
          {host()?.windowChrome?.platform === "darwin" ? "⌘ K" : "Ctrl K"}
        </kbd>
      </Button>
      <Button
        variant="primary"
        disabled={readOnly}
        onClick={(event) => showComposer(null, undefined, event.currentTarget)}
      >
        写信
      </Button>
    </div>
  );

  return (
    <div
      className="hu-mail-workspace"
      data-testid="mail-workspace"
      style={
        {
          "--mail-account-width": `${accountColumn.width}px`,
          "--mail-contact-width": `${contactWidth}px`,
        } as CSSProperties
      }
      onKeyDown={(event) => {
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        const inDialog = event.target instanceof Element && !!event.target.closest("dialog");
        const searchKey =
          (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k";
        if (searchKey && searchOpen) event.preventDefault();
        else if (
          searchKey &&
          !inDialog &&
          !(event.target instanceof Element && event.target.closest("[contenteditable]"))
        ) {
          event.preventDefault();
          openSearch();
        }
      }}
    >
      <PageLayout
        title="邮件"
        actions={
          <>
            {!rows.length && accounts.isSuccess && (
              <>
                <Button ref={searchTrigger} variant="ghost" icon={Search} onClick={openSearch}>
                  搜索邮件
                </Button>
                <Button
                  variant="ghost"
                  disabled={readOnly}
                  onClick={(event) => showComposer(null, undefined, event.currentTarget)}
                >
                  写信
                </Button>
              </>
            )}
            {libraryButtons}
            <Button variant="ghost" onClick={() => setSettingsOpen(true)}>
              邮件设置
            </Button>
            <MailAiApprovals key={engine.endpoint.baseUrl} readOnly={readOnly} />
          </>
        }
      >
        <Dialog
          open={settingsOpen}
          wide
          title="邮件设置"
          {...(settingsFromPlan && { initialFocusRef: syncTrigger })}
          onClose={() => {
            setSettingsOpen(false);
            setSettingsFromPlan(false);
          }}
        >
          <div className="hu-mail-settings">
            <MailSyncSettings
              selectedAccount={sourceAccount}
              readOnly={readOnly}
              accountNames={accountNames}
              settings={syncSettings}
              onNavigate={onNavigate}
              {...(settingsFromPlan && { openInitially: true, triggerRef: syncTrigger })}
            />
            <MailAiSettings key={engine.endpoint.baseUrl} readOnly={readOnly} desktop={aiSettings} />
            <MailCacheSettings readOnly={readOnly} />
            <MailSubsetSettings
              readOnly={readOnly}
              canRestore={accounts.data?.available === true}
              accounts={accountNames}
            />
          </div>
        </Dialog>
        <MailSearch
          open={searchOpen}
          zone={zone}
          accounts={rows}
          sourceRevision={`${accountEpoch}:${accountVersions}:${searchRevision}:${readRevision}:${cacheRevision}`}
          returnFocusRef={searchReturn}
          onClose={() => setSearchOpen(false)}
          onLocate={locate}
        />
        {error && !library && <Banner tone="danger">{error}</Banner>}
        {paneSaveFailed && (
          <Banner tone="danger" action={<Button onClick={retryPaneSaves}>重试保存分栏</Button>}>
            无法保存邮件分栏宽度。
          </Banner>
        )}
        {accounts.isError && (
          <Banner tone="danger" action={<Button onClick={() => void accounts.refetch()}>重试</Button>}>
            无法读取邮件工作区。
          </Banner>
        )}
        {access.isError && (
          <Banner tone="danger" action={<Button onClick={() => void access.refetch()}>重试</Button>}>
            无法确认资料库的写入状态。
          </Banner>
        )}
        {accounts.isPending && <Banner>正在读取邮箱…</Banner>}
        {!zone && !settings.isPending && (
          <Banner
            tone="warning"
            action={
              <>
                <Button onClick={() => void settings.refetch()}>重试</Button>
                {period !== "all" && <Button onClick={() => setPeriod("all")}>查看全部时间</Button>}
              </>
            }
          >
            无法读取资料库时区，请检查全局设置。
          </Banner>
        )}
        {rows.length && (zone || period === "all") ? (
          <div ref={accountColumn.attachGrid} className="hu-mail-account-columns" data-accounts-inline={inlineAccounts}>
            {inlineAccounts ? (
              accountSidebar
            ) : (
              <SlideDrawer
                open={accountsOpen && !inlineAccounts}
                onClose={closeAccounts}
                title="邮箱账号"
                side="left"
                variant="navigation"
                returnFocusRef={switchAccounts}
                keepMounted
              >
                {accountSidebar}
              </SlideDrawer>
            )}
            {inlineAccounts && (
              <MailPaneSeparator
                label="调整账号栏宽度"
                controls={accountPaneId}
                column={accountColumn}
                onResize={(width) => resizePane("accountWidth", width)}
              />
            )}
            <MailReadRevision.Provider value={readRevision}>
              <Mailbox
                key={`${selectionKey}:${navigation.revision}`}
                account={account}
                folder={folder}
                accounts={rows}
                zone={zone}
                period={period}
                time={time}
                location={location}
                periodControl={periodControl}
                onPeriod={(next) => {
                  clearLocation();
                  setPeriod(next);
                  requestAnimationFrame(() => periodControl.current?.focus());
                }}
                readOnly={readOnly}
                contactWidth={contactWidth}
                onContactWidth={(width) => resizePane("contactWidth", width)}
                externalSyncing={account ? !!isSyncing(account.accountId) : false}
                onFolderSync={setSync}
                onCompose={composeFromMessage}
                onCheckDelivery={openDelivery}
                onReading={setReadingMessage}
                onReadingTarget={setReadingTarget}
                remembered={rememberedConversations.current.get(selectionKey)}
                onConversation={(selection) => rememberedConversations.current.set(selectionKey, selection)}
                listActions={listActions}
                detailActions={
                  <div className="hu-mail-detail-actions">
                    <Button ref={detailSearch} icon={Search} onClick={openSearch}>
                      搜索邮件
                    </Button>
                    <Button
                      variant="primary"
                      disabled={readOnly}
                      onClick={(event) => showComposer(null, undefined, event.currentTarget)}
                    >
                      写信
                    </Button>
                  </div>
                }
              />
            </MailReadRevision.Provider>
          </div>
        ) : accounts.isSuccess && !rows.length ? (
          <section className="hu-mail-no-accounts" data-testid="mail-no-accounts" aria-labelledby={accountPaneId}>
            <header>
              <h2 id={accountPaneId}>邮箱账户</h2>
              {accountSetupAvailable && (
                <Button
                  variant="primary"
                  icon={Plus}
                  data-mail-add-account
                  onClick={(event) => addAccount(event.currentTarget)}
                >
                  添加第一个邮箱
                </Button>
              )}
            </header>
            <div className="hu-mail-account-empty-card">
              <EmptyState
                icon={Mail}
                variant="page"
                title="还没有邮箱账户"
                hint={
                  !accountSetup
                    ? "当前连接无法添加邮箱。"
                    : readOnly
                      ? "此 Vault 为只读。"
                      : accounts.data?.available
                        ? "添加账户后，在这里查看已接入的邮箱。"
                        : "此主机的本机邮箱凭据存储不可用。"
                }
              />
            </div>
            {pendingRemovals}
          </section>
        ) : null}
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
        {inlineComposer ? (
          renderComposer()
        ) : (
          <DialogPresence afterClose={restoreComposerFocus}>{renderComposer}</DialogPresence>
        )}
      </PageLayout>
    </div>
  );
}
