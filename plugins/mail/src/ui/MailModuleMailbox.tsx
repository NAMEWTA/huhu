import { Banner, controlMotion, CrossfadeSwitch, EmptyState, SearchBox, Select } from "@huhu/ui";
import { MasterDetailPane } from "@huhu/ui/master-detail";
import { Button, ContentButton } from "@huhu/ui/controls";
import { useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { Mail } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import type { ConversationMessage, ConversationsPage, LocatedMessage } from "../engine/conversations.js";
import type { MailFolderSyncStatus } from "../engine/message-cache.js";
import type { MailPeriod } from "../shared/mail-calendar.js";
import { isPublicMailFolder } from "../shared/mail-folder-visibility.js";
import { MailAvatar, MailTime } from "./MailPresentation.js";
import { MailReader, type RelatedDraft } from "./MailReader.js";
import { MailPaneSeparator, useMailColumn } from "./MailPaneSeparator.js";
import type { MailAccount } from "./mail-types.js";
import { ConversationTimeline } from "./MailModuleTimeline.js";
import {
  isMailboxQuery,
  graphFallbackLabels,
  accountTitle,
  refreshErrorMessage,
  conversationPageSize,
  syncLabel,
  type ConversationSelection,
  type MailTimeWindow,
} from "./mail-module-model.js";

export function Mailbox({
  account,
  folder,
  accounts,
  zone,
  period,
  time,
  location,
  periodControl,
  onPeriod,
  readOnly,
  listActions,
  detailActions,
  onReading,
  onReadingTarget,
  remembered,
  onConversation,
  onCompose,
  onCheckDelivery,
  contactWidth,
  onContactWidth,
  externalSyncing,
  onFolderSync,
}: {
  account: MailAccount | undefined;
  folder: string;
  accounts: MailAccount[];
  zone: string | null;
  period: MailPeriod;
  time: MailTimeWindow;
  location: LocatedMessage | null;
  periodControl: Ref<HTMLSelectElement>;
  onPeriod(period: MailPeriod): void;
  readOnly: boolean;
  listActions: ReactNode;
  detailActions?: ReactNode;
  onReadingTarget(path: string | null): void;
  onReading(id: string | null): void;
  remembered?: ConversationSelection | undefined;
  onConversation(selection: ConversationSelection): void;
  onCompose(draft: RelatedDraft, quote: string, trigger: HTMLElement | null): void;
  onCheckDelivery(operationId: string): void;
  contactWidth: number;
  onContactWidth(width: number): void;
  externalSyncing: boolean;
  onFolderSync(accountId: string, state: { busy: boolean; failure?: string }): void;
}) {
  const engine = useEngine();
  const query = useQueryClient();
  const contactColumn = useMailColumn("contactWidth", contactWidth);
  const contactPaneId = useId();
  const periodId = useId();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState<ConversationMessage | null>(location?.message ?? null);
  const [ordinary, setOrdinary] = useState<ReceivedSummary | null>(null);
  const [contactFilter, setContactFilter] = useState(location ? "" : (remembered?.contactFilter ?? ""));
  const contact = contactFilter.trim();
  const [offset, setOffset] = useState(location?.contactOffset ?? remembered?.offset ?? 0);
  const [conversationId, setConversationId] = useState(location?.conversationId ?? remembered?.id ?? "");
  const request = useRef<{ controller: AbortController; accountId: string } | null>(null);
  const contactsHeading = useRef<HTMLHeadingElement>(null);
  const [showConversation, setShowConversation] = useState(!!location);
  const previousFolder = useRef(folder);
  const sync = useCapability<MailFolderSyncStatus | null>(
    "mail.sync.status",
    { accountId: account?.accountId, folder },
    { enabled: !!account },
  );
  const list = useCapability<ConversationsPage>("mail.conversations.list", {
    ...(contact && { contact }),
    ...(account && { accountId: account.accountId }),
    ...(time && { time }),
    offset,
    limit: conversationPageSize,
  });
  const conversations = list.data?.conversations ?? [];
  const conversation = conversations.find((row) => row.conversationId === conversationId) ?? conversations[0];
  const owner = opened && accounts.find((row) => row.accountId === opened.accountId);
  const visible =
    opened &&
    owner &&
    (opened.source === "sent" ||
      owner.definition.folders.some((row) => row.path === opened.folder && isPublicMailFolder(row)));
  const activeMessage = visible && conversation?.conversationId === conversationId ? opened : null;
  const ordinaryMessage =
    ordinary &&
    ordinary.accountId === account?.accountId &&
    ordinary.folder === folder &&
    account.definition.folders.some(({ path }) => path === ordinary.folder)
      ? ordinary
      : null;
  const reading = showConversation || !!(activeMessage || ordinaryMessage);

  const revokeOpened = useCallback(() => {
    setOpened(null);
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) contactsHeading.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (previousFolder.current === folder) return;
    previousFolder.current = folder;
    setOpened(null);
    setOrdinary(null);
    setShowConversation(false);
  }, [folder]);

  useEffect(() => {
    if (opened && (!visible || (list.isSuccess && !list.isFetching && activeMessage === null))) revokeOpened();
  }, [activeMessage, list.isFetching, list.isSuccess, opened, revokeOpened, visible]);
  useEffect(() => {
    if (ordinary && !ordinaryMessage) setOrdinary(null);
  }, [ordinary, ordinaryMessage]);

  useEffect(() => {
    if (!ordinaryMessage && activeMessage?.source === "sent") {
      onReadingTarget([activeMessage.accountId, "sent", activeMessage.operationId].join("/"));
      return;
    }
    const message = ordinaryMessage ?? (activeMessage?.source === "sent" ? null : activeMessage);
    if (!message) {
      onReadingTarget(null);
      return;
    }
    if (message.transport === "imap") {
      onReadingTarget(
        [message.accountId, "imap", message.localMessageId, message.uidValidity, message.uid, message.folder].join("/"),
      );
    } else {
      onReadingTarget(
        [
          message.accountId,
          message.transport,
          message.localMessageId,
          encodeURIComponent(message.nativeId),
          "id",
          message.folder,
        ].join("/"),
      );
    }
  }, [ordinaryMessage, activeMessage, onReadingTarget]);
  useEffect(() => {
    onReading(
      ordinaryMessage?.localMessageId ??
        (activeMessage && activeMessage.source !== "sent" ? activeMessage.localMessageId : null),
    );
    return () => onReading(null);
  }, [onReading, activeMessage, ordinaryMessage]);

  // A refresh can renew this account's credentials and change its revision while the same mailbox stays open.
  useEffect(() => {
    setError("");
    setRefreshing(false);
    return () => {
      if (request.current) {
        request.current.controller.abort();
        onFolderSync(request.current.accountId, { busy: false });
      }
      request.current = null;
    };
  }, [engine, account?.accountId, folder, onFolderSync]);

  useEngineEvents((event) => {
    if (event.type !== "entity.changed" || !("kind" in event.payload) || event.payload.kind !== "mail-mailbox") return;
    const { id } = event.payload;
    setOpened((current) => (current && current.accountId === id && current.source !== "sent" ? null : current));
    setOrdinary((current) => (current?.accountId === id ? null : current));
  });

  async function refresh(sourceFolder = folder, sourceAccount = account?.accountId) {
    if (request.current || !sourceAccount || externalSyncing) return;
    const controller = new AbortController();
    request.current = { controller, accountId: sourceAccount };
    setRefreshing(true);
    onFolderSync(sourceAccount, { busy: true });
    setError("");
    let failure: string | undefined;
    try {
      const result = await engine.call<{ mailboxChanged: boolean }>(
        "mail.sync.refresh",
        { accountId: sourceAccount, folder: sourceFolder },
        { write: true, signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      await query.invalidateQueries({
        predicate: (entry) => entry.queryKey[0] === engine.vaultId && isMailboxQuery(entry.queryKey[1]),
      });
      if (!controller.signal.aborted && result.mailboxChanged) {
        setOpened((current) =>
          current && current.source !== "sent" && current.accountId === sourceAccount && current.folder === sourceFolder
            ? null
            : current,
        );
        setOrdinary((current) =>
          current?.accountId === sourceAccount && current.folder === sourceFolder ? null : current,
        );
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        failure = refreshErrorMessage(err);
        setError(failure);
      }
    } finally {
      if (request.current?.controller === controller) request.current = null;
      if (!controller.signal.aborted) {
        setRefreshing(false);
        onFolderSync(sourceAccount, { busy: false, ...(failure && { failure }) });
      }
    }
  }

  function changePage(nextOffset: number) {
    setOpened(null);
    setShowConversation(false);
    setConversationId("");
    setOffset(nextOffset);
    onConversation({ id: "", offset: nextOffset, contactFilter });
    contactsHeading.current?.focus();
  }

  // 阅读栏的三种同级内容：本目录里单封邮件、联系人对话、空占位。按种类淡入淡出，同一种类内换对象就地更新。
  const readingKind = ordinaryMessage ? "message" : conversation ? "conversation" : "empty";
  const readingNode = (
    <>
      {ordinaryMessage ? (
        <MailReader
          key={JSON.stringify([ordinaryMessage.accountId, ordinaryMessage.folder, ordinaryMessage.localMessageId])}
          view="mailbox"
          message={ordinaryMessage}
          readOnly={readOnly}
          onCompose={onCompose}
          onRefresh={refresh}
          onRevoked={() => setOrdinary(null)}
          onRead={async () => {
            const latest = await engine.call<{ message: ReceivedSummary | null }>("mail.messages.latest", {
              accountId: ordinaryMessage.accountId,
              folder: ordinaryMessage.folder,
            });
            setOrdinary((current) =>
              current?.localMessageId === latest.message?.localMessageId ? latest.message : current,
            );
            return list.refetch();
          }}
        />
      ) : conversation ? (
        <ConversationTimeline
          key={conversation.conversationId}
          conversation={conversation}
          accountId={account?.accountId}
          accounts={accounts}
          time={time}
          zone={zone}
          location={location?.conversationId === conversation.conversationId ? location : null}
          opened={activeMessage}
          readOnly={readOnly}
          onCompose={onCompose}
          onCheckDelivery={onCheckDelivery}
          onRefresh={refresh}
          onChanged={list.refetch}
          onRevoked={revokeOpened}
          onOpen={(message) => {
            setConversationId(conversation.conversationId);
            onConversation({ id: conversation.conversationId, offset, contactFilter });
            setOpened(message);
          }}
        />
      ) : (
        <div className="hu-mail-reading-empty">
          <EmptyState icon={Mail} title="选择一段对话" />
        </div>
      )}
    </>
  );

  // 单栏时「返回邮件列表」：目录一直挂着，滚动位置与选中项不变，焦点由 MasterDetailPane 交还给打开它的那一行。
  function leaveReading() {
    setShowConversation(false);
    setOpened(null);
    setOrdinary(null);
  }

  return (
    <div
      ref={contactColumn.attachGrid}
      className="hu-mail-contact-columns"
      style={{ "--mail-contact-width": `${contactColumn.width}px` } as CSSProperties}
    >
      <MasterDetailPane
        breakpoint={700}
        containerSelector=".hu-mail-workspace"
        masterWidth="calc(min(var(--mail-contact-width), 55%) + var(--pane-separator-size))"
        open={reading}
        backLabel="邮件列表"
        onBack={leaveReading}
        resolveReturnFocus={() => contactsHeading.current}
        testId="mail-pane"
        master={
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
                          loading={refreshing}
                          disabled={
                            readOnly || externalSyncing || account.authState["account-password"] !== "configured"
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
                        {sync.isError
                          ? "无法读取目录同步状态"
                          : syncLabel(
                              sync.data,
                              account.definition.settings.provider === "outlook" && !!account.definition.oauth,
                            )}
                        {account.definition.oauth?.graphFallback &&
                          ` · ${graphFallbackLabels[account.definition.oauth.graphFallback]}`}
                      </p>
                      {account.authState["account-password"] !== "configured" && (
                        <p>本机邮箱凭据当前不可用，已有缓存仍可查看。</p>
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
                      contact
                        ? "没有匹配的会话"
                        : period === "all"
                          ? "此邮箱暂无已缓存的公开对话。"
                          : "所选时间没有缓存对话"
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
        }
        detail={
          <div className="hu-mail-reading-column">
            {detailActions}
            <CrossfadeSwitch
              className="hu-mail-reading-switch"
              activeKey={readingKind}
              panes={[{ key: readingKind, node: readingNode }]}
            />
          </div>
        }
      />
    </div>
  );
}

type ReceivedSummary =
  | Omit<Extract<ConversationMessage, { source: "imap" }>, "source" | "date" | "delivery">
  | Omit<Extract<ConversationMessage, { source: "gmail" }>, "source" | "date" | "delivery">
  | Omit<Extract<ConversationMessage, { source: "graph" }>, "source" | "date" | "delivery">;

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
