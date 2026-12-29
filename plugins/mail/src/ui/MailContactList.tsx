import { Banner, controlMotion, EmptyState, SearchBox, Select } from "@huhu/ui";
import { Button, ContentButton } from "@huhu/ui/controls";
import { useCapability } from "@huhu/workbench";
import { Mail, RefreshCw } from "lucide-react";
import type { MailPeriod } from "../shared/mail-calendar.js";
import { MailAvatar, MailTime } from "./MailPresentation.js";
import { MailPaneSeparator } from "./MailPaneSeparator.js";
import { graphFallbackLabels, accountTitle, conversationPageSize, syncLabel } from "./mail-module-model.js";
import type { MailboxModel, ReceivedSummary } from "./MailModuleMailbox.js";

export function renderContactList({
  account,
  folder,
  zone,
  period,
  periodControl,
  onPeriod,
  readOnly,
  listActions,
  onConversation,
  onContactWidth,
  externalSyncing,
  spinning,
  contactColumn,
  contactPaneId,
  periodId,
  refreshing,
  error,
  setOpened,
  setOrdinary,
  contactFilter,
  setContactFilter,
  contact,
  offset,
  setOffset,
  conversationId,
  setConversationId,
  contactsHeading,
  setShowConversation,
  sync,
  list,
  conversations,
  conversation,
  refresh,
  changePage,
}: MailboxModel) {
  return (
    <>
      <aside id={contactPaneId} className="hu-mail-conversation-list" aria-label="联系人对话">
        {listActions}
        <div className="hu-mail-conversation-scroll">
          <div className="hu-mail-list-filters">
            <h2 ref={contactsHeading} tabIndex={-1}>
              {account ? accountTitle(account) : "全部账号"}
            </h2>
            <div className="hu-mail-period">
              <label htmlFor={periodId}>时间</label>
              <Select
                id={periodId}
                ref={periodControl}
                disabled={!zone}
                value={period}
                onChange={(event) => onPeriod(event.target.value as MailPeriod)}
              >
                <option value="all">全部时间</option>
                <option value="today">今天</option>
                <option value="yesterday">昨天</option>
                <option value="last3">近三天</option>
              </Select>
            </div>
            {account && (
              <>
                <p className="hu-mail-help">
                  {account.definition.settings.email}
                  {account.definition.oauth && " · OAuth"}
                  {account.definition.settings.smtpEnabled ? "" : " · 只接收"}
                </p>
                <div className="hu-mail-row">
                  <span title={folder}>{folder}</span>
                  <Button
                    icon={RefreshCw}
                    aria-busy={refreshing || undefined}
                    loading={refreshing && spinning}
                    disabled={
                      readOnly ||
                      refreshing ||
                      externalSyncing ||
                      account.authState["account-password"] !== "configured"
                    }
                    onClick={() => void refresh()}
                  >
                    同步目录
                  </Button>
                  <FolderLatestButton
                    accountId={account.accountId}
                    folder={folder}
                    onOpen={(message) => {
                      setOpened(null);
                      setOrdinary(message);
                    }}
                  />
                </div>
                <p role="status">
                  {syncLabel(
                    sync.data,
                    account.definition.settings.provider === "outlook" && !!account.definition.oauth,
                    { refreshing, externalSyncing, isError: sync.isError },
                  )}
                  {account.definition.oauth?.graphFallback &&
                    ` · ${graphFallbackLabels[account.definition.oauth.graphFallback]}`}
                </p>
                {account.authState["account-password"] !== "configured" && (
                  <p>当前资料库的邮箱凭据不可用，已有缓存仍可查看。</p>
                )}
              </>
            )}
            <SearchBox
              type="search"
              placeholder="按联系人筛选"
              value={contactFilter}
              maxLength={254}
              onChange={(value) => {
                setContactFilter(value);
                setOffset(0);
                onConversation({ id: conversationId, offset: 0, contactFilter: value });
              }}
            />
            {error && <Banner tone="danger">{error}</Banner>}
            {list.isError && (
              <Banner tone="danger" action={<Button onClick={() => void list.refetch()}>重试读取</Button>}>
                无法读取本机邮件缓存。
              </Banner>
            )}
          </div>
          {list.isPending && <p role="status">正在读取联系人。</p>}
          <ul className="hu-mail-conversation-rows" role="list">
            {conversations.map((row) => {
              const participants = row.participants.join("、");
              return (
                <li key={row.conversationId} className={`hu-mail-conversation-item ${controlMotion.highlight}`}>
                  <ContentButton
                    variant="selectable"
                    data-testid="mail-conversation-row"
                    aria-current={row.conversationId === conversation?.conversationId ? "true" : undefined}
                    onClick={() => {
                      setOpened(null);
                      setOrdinary(null);
                      setConversationId(row.conversationId);
                      onConversation({ id: row.conversationId, offset, contactFilter });
                      setShowConversation(true);
                    }}
                  >
                    <span className="hu-mail-conversation-row">
                      <MailAvatar name={row.participants[0] ?? ""} group={row.participants.length > 1} />
                      <span className="hu-mail-contact-label">
                        <span className="hu-mail-contact-heading">
                          <strong title={participants}>{participants}</strong>
                          <MailTime date={row.latest.date} zone={zone} />
                        </span>
                        <span className="hu-mail-contact-subject" title={row.latest.subject}>
                          {row.latest.source === "imap" && row.latest.pendingBytes ? "待下载 · " : ""}
                          {row.latest.subject || "无主题"}
                        </span>
                        <span className="hu-mail-contact-summary hu-mail-help">
                          <span>
                            {row.count} 封邮件 · {row.latest.source === "sent" ? "本机已发" : row.latest.folder}
                          </span>
                          {row.unread > 0 && <span className="hu-mail-unread">{row.unread} 封未读</span>}
                        </span>
                      </span>
                    </span>
                  </ContentButton>
                </li>
              );
            })}
          </ul>
          {list.isSuccess && !conversations.length && (
            <EmptyState
              icon={Mail}
              title={
                contact ? "没有匹配的会话" : period === "all" ? "此邮箱暂无已缓存的公开对话。" : "所选时间没有缓存对话"
              }
              action={
                period === "all" ? null : (
                  <Button variant="ghost" controlSize="compact" onClick={() => onPeriod("all")}>
                    查看全部时间
                  </Button>
                )
              }
            />
          )}
          {list.data && (offset > 0 || list.data.nextOffset !== null) && (
            <nav className="hu-mail-row" aria-label="联系人分页">
              <Button disabled={!offset} onClick={() => changePage(Math.max(0, offset - conversationPageSize))}>
                上页
              </Button>
              <Button disabled={list.data.nextOffset === null} onClick={() => changePage(list.data!.nextOffset!)}>
                下页
              </Button>
            </nav>
          )}
        </div>
      </aside>
      <MailPaneSeparator
        label="调整联系人栏宽度"
        controls={contactPaneId}
        column={contactColumn}
        onResize={onContactWidth}
      />
    </>
  );
}
function FolderLatestButton({
  accountId,
  folder,
  onOpen,
}: {
  accountId: string;
  folder: string;
  onOpen(message: ReceivedSummary): void;
}) {
  const latest = useCapability<{ message: ReceivedSummary | null }>("mail.messages.latest", { accountId, folder });
  return (
    <Button
      disabled={!latest.data?.message}
      onClick={() => {
        if (latest.data?.message) onOpen(latest.data.message);
      }}
    >
      阅读目录最新邮件
    </Button>
  );
}
