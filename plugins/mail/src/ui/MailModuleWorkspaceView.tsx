import { DialogPresence, Banner, Dialog, EmptyState, PageLayout, SlideDrawer, useCrossfadePaneActive } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { host, ModuleReadsActive } from "@huhu/workbench";
import { Mail, Plus, Search } from "lucide-react";
import { type CSSProperties, useContext } from "react";
import { MailCacheSettings } from "./MailCacheSettings.js";
import { MailAiApprovals } from "./MailAiApprovals.js";
import { MailAiSettings } from "./MailAiSettings.js";
import { MailPaneSeparator } from "./MailPaneSeparator.js";
import { MailSearch } from "./MailSearch.js";
import { mailSearchShortcut } from "./mail-search-shortcut.js";
import { MailSyncSettings } from "./MailSyncSettings.js";
import { MailSubsetSettings } from "./MailSubsetSettings.js";
import { MailReadRevision } from "./mail-observation.js";
import type { MailModuleViewModel } from "./MailModuleController.js";
import { Mailbox } from "./MailModuleMailbox.js";
import { renderAccountSidebar } from "./MailAccountSidebar.js";
import { MailWorkspaceDialogs } from "./MailWorkspaceDialogs.js";

export function MailModuleWorkspaceView({ model }: { model: MailModuleViewModel }) {
  const paneActive = useCrossfadePaneActive();
  const moduleActive = useContext(ModuleReadsActive);
  const {
    access,
    account,
    accountColumn,
    accountNames,
    accountPaneId,
    accountSetup,
    accountSetupAvailable,
    accounts,
    accountsOpen,
    addAccount,
    closeAccounts,
    folder,
    isSyncing,
    spinning,
    rows,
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
  const { draftsTrigger, error, library, openDelivery, setLibrary } = model.libraryView;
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
  const { composeFromMessage, inlineComposer, renderComposer, restoreComposerFocus, showComposer } = model.composeView;
  const { setSync, engine } = model.dialogsView;
  const libraryButtons = (
    <>
      <Button type="button" ref={draftsTrigger} onClick={() => setLibrary("drafts")}>
        草稿
      </Button>
      <Button onClick={() => setLibrary("outbox")}>发件箱</Button>
    </>
  );
  const inlineAccounts = accountColumn.space === 0 || accountColumn.space >= 920;
  const { accountSidebar, pendingRemovals } = renderAccountSidebar(model, inlineAccounts);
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
        if (event.defaultPrevented) return;
        const action = mailSearchShortcut(
          event.nativeEvent,
          event.currentTarget,
          paneActive && moduleActive,
          searchOpen,
        );
        if (!action) return;
        event.preventDefault();
        if (action === "open") openSearch();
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
                spinning={!!account && spinning.has(account.accountId)}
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
                        : "当前资料库的邮箱凭据存储不可用。"
                }
              />
            </div>
            {pendingRemovals}
          </section>
        ) : null}
        <MailWorkspaceDialogs model={model} />
        {inlineComposer ? (
          renderComposer()
        ) : (
          <DialogPresence afterClose={restoreComposerFocus}>{renderComposer}</DialogPresence>
        )}
      </PageLayout>
    </div>
  );
}
