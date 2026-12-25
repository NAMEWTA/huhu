import { ActionMenu, IconButton, useTextCopy, Banner, CopyFeedbackButton, useWorkbenchFeedback } from "@huhu/ui";
import { Button, ContentButton } from "@huhu/ui/controls";
import { host, useCapability, useEngine } from "@huhu/workbench";
import { MoreHorizontal } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type {
  ConversationMessage,
  ConversationMessagesPage,
  ConversationSummary,
  LocatedMessage,
} from "../engine/conversations.js";
import { MailAvatar, MailTime } from "./MailPresentation.js";
import { MailReader, type ReaderCommand, type RelatedDraft } from "./MailReader.js";
import { RecipientDeliveryList } from "./MailOutbox.js";
import type { MailAccount } from "./mail-types.js";
import { conversationPageSize, type MailTimeWindow } from "./mail-module-model.js";

function conversationMessageKey(message: ConversationMessage) {
  return message.source === "sent" ? message.operationId : message.localMessageId;
}

export function ConversationTimeline({
  conversation,
  accountId,
  accounts,
  time,
  zone,
  location,
  opened,
  readOnly,
  onCompose,
  onCheckDelivery,
  onRefresh,
  onChanged,
  onOpen,
  onRevoked,
}: {
  conversation: ConversationSummary;
  accountId: string | undefined;
  accounts: MailAccount[];
  time: MailTimeWindow;
  zone: string | null;
  location: LocatedMessage | null;
  opened: ConversationMessage | null;
  readOnly: boolean;
  onCompose(draft: RelatedDraft, quote: string, trigger: HTMLElement | null): void;
  onCheckDelivery(operationId: string): void;
  onRefresh(folder: string, accountId: string): Promise<void>;
  onChanged(): Promise<unknown>;
  onOpen(message: ConversationMessage | null, trigger: HTMLButtonElement): void;
  onRevoked(): void;
}) {
  const engine = useEngine();
  const feedback = useWorkbenchFeedback("mail");
  const clipboard = useTextCopy(host()?.copyText);
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menu, setMenu] = useState<{ key: string; anchor: HTMLButtonElement } | null>(null);
  const [command, setCommand] = useState<(ReaderCommand & { id: string }) | null>(null);
  const [marking, setMarking] = useState(false);
  const [offset, setOffset] = useState(location?.messageOffset ?? 0);
  const [highlighted, setHighlighted] = useState(false);
  const [atEnd, setAtEnd] = useState(true);
  const timeline = useRef<HTMLDivElement>(null);
  const timelineEnd = useRef<HTMLDivElement>(null);
  const targetReader = useRef<HTMLDivElement>(null);
  const hasFocused = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const page = useCapability<ConversationMessagesPage>("mail.conversations.messages", {
    ...(accountId && { accountId }),
    ...(time && { time }),
    conversationId: conversation.conversationId,
    offset,
    limit: conversationPageSize,
  });
  const current = opened && conversationMessageKey(opened);
  const reader = current ? page.data?.messages.find((message) => conversationMessageKey(message) === current) : null;
  const readerDelivery = reader?.delivery;
  const latest = conversationMessageKey(conversation.latest);
  const isTarget = !!reader && !!location && current === conversationMessageKey(location.message);

  useEffect(() => {
    if (current && page.isSuccess && !page.isFetching && !reader) onRevoked();
  }, [current, onRevoked, page.isFetching, page.isSuccess, reader]);

  useLayoutEffect(() => {
    if (!isTarget || hasFocused.current) return;
    const frame = requestAnimationFrame(() => {
      targetReader.current?.scrollIntoView({ block: "center" });
      targetReader.current?.focus({ preventScroll: true });
      hasFocused.current = true;
      setHighlighted(true);
    });
    const timer = setTimeout(() => setHighlighted(false), 4300);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [isTarget]);

  useLayoutEffect(() => {
    if (!page.isSuccess || !timeline.current) return;
    if (location) {
      const target = Array.from(
        timeline.current.querySelectorAll<HTMLButtonElement>("[data-mail-timeline-message]"),
      ).find((button) => button.dataset["mailTimelineMessage"] === conversationMessageKey(location.message));
      if (target) {
        timeline.current.scrollTop += target.getBoundingClientRect().top - timeline.current.getBoundingClientRect().top;
        return;
      }
    }
    timeline.current.scrollTop = timeline.current.scrollHeight;
  }, [location, offset, page.isSuccess]);

  useEffect(() => {
    if (!page.isSuccess || !timelineEnd.current || !timeline.current) return;
    const observer = new IntersectionObserver(([entry]) => setAtEnd(entry?.isIntersecting === true), {
      root: timeline.current,
    });
    observer.observe(timelineEnd.current);
    return () => observer.disconnect();
  }, [page.isSuccess]);

  const menuMessage = menu && page.data?.messages.find((item) => conversationMessageKey(item) === menu.key);

  function act(message: ConversationMessage, action: ReaderCommand["action"], trigger: HTMLButtonElement) {
    if (readOnly || message.source === "sent") return;
    if (conversationMessageKey(message) === current || action === "reply") {
      setCommand({ action, trigger, id: conversationMessageKey(message) });
      onOpen(message, trigger);
      return;
    }
    // Updating a collapsed message must not open its body and trigger automatic reading.
    const { accountId, folder, localMessageId } = message;
    setMarking(true);
    const capability = action === "unread" ? "mail.messages.markUnread" : "mail.messages.markRead";
    void engine
      .call<{ state: string; remoteSynced: boolean }>(
        capability,
        { accountId, folder, localMessageId },
        { write: true },
      )
      .then((result) => {
        if (result.state === "needs-refresh") feedback("邮件定位已变化，请重新同步目录。", "info");
        else if (!result.remoteSynced) feedback(action === "unread" ? "仅在本机标为未读" : "仅在本机标为已读", "info");
        void onChanged();
        void page.refetch();
      })
      .catch(() => feedback("无法更新读信状态，请重试。", "info"))
      .finally(() => setMarking(false));
  }

  function movePage(next: number, trigger: HTMLButtonElement) {
    setCommand(null);
    onOpen(null, trigger);
    setOffset(next);
    heading.current?.focus();
  }

  return (
    <section className="hu-mail-timeline-pane" aria-label="缓存邮件往来">
      <header className="hu-mail-timeline-head" data-control-toolbar="">
        <h3 tabIndex={-1} ref={heading}>
          往来 · {conversation.count} 封邮件
        </h3>
        {conversation.participants.length > 0 && (
          <div className="hu-mail-row" aria-label="公开参与者" role="group">
            {conversation.participants.map((address) => (
              <CopyFeedbackButton
                key={address}
                text={address}
                label={`复制 ${address}`}
                value={address}
                writeText={host()?.copyText}
                successMessage="已复制地址。"
                errorMessage="无法复制地址。"
              />
            ))}
          </div>
        )}
      </header>
      {page.isPending && <p role="status">正在读取缓存邮件。</p>}
      {page.isError && (
        <Banner tone="danger" action={<Button onClick={() => void page.refetch()}>重试读取</Button>}>
          无法读取此对话。
        </Banner>
      )}
      {page.data && (
        <div ref={timeline} className="hu-mail-timeline" role="region" aria-label="往来邮件" tabIndex={0}>
          {[...page.data.messages].reverse().map((message) => {
            const key = conversationMessageKey(message);
            const selected = key === current;
            const outgoing = message.source === "sent" || !!message.delivery;
            const address = outgoing
              ? (accounts.find((owner) => owner.accountId === message.accountId)?.definition.settings.email ?? "我")
              : conversation.participants.join("、");
            const subject = message.subject || "无主题";
            const avatar = <MailAvatar name={address} group={!outgoing && conversation.participants.length > 1} />;
            return (
              <article key={key} className="hu-mail-message" data-outgoing={outgoing}>
                <div className="hu-mail-bubble">
                  <div className="hu-mail-message-meta">
                    {avatar}
                    <span className="hu-mail-sender" title={address}>
                      {address}
                    </span>
                    <MailTime date={message.date} zone={zone} />
                    <IconButton
                      icon={MoreHorizontal}
                      label={`邮件操作 ${subject}`}
                      aria-haspopup="menu"
                      aria-expanded={menuOpen && menu?.key === key}
                      aria-controls={menuOpen && menu?.key === key ? menuId : undefined}
                      onClick={(event) => {
                        setMenu({ key, anchor: event.currentTarget });
                        setMenuOpen(!menuOpen || menu?.key !== key);
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "ArrowDown") return;
                        event.preventDefault();
                        setMenuOpen(true);
                        setMenu({ key, anchor: event.currentTarget });
                      }}
                    />
                  </div>
                  <div className="hu-mail-subject-line">
                    <ContentButton
                      variant="text"
                      data-mail-timeline-message={key}
                      aria-expanded={selected}
                      onClick={(event) => {
                        setCommand(null);
                        onOpen(selected ? null : message, event.currentTarget);
                      }}
                    >
                      <span className="hu-mail-message-subject">
                        {message.source === "imap" && message.pendingBytes ? "待下载 · " : ""}
                        {subject}
                      </span>
                    </ContentButton>
                    {message.source !== "sent" && message.readState === "unread" && (
                      <span className="hu-mail-unread">未读</span>
                    )}
                  </div>
                  {selected && reader && (
                    <div
                      ref={targetReader}
                      {...(isTarget && {
                        tabIndex: -1,
                        role: "group",
                        "aria-label": "已定位邮件",
                        "data-mail-highlighted": highlighted,
                      })}
                    >
                      {readerDelivery && (
                        <>
                          <RecipientDeliveryList recipients={readerDelivery.recipients} />
                          {readerDelivery.recipients.some(({ state }) => state === "unknown") && (
                            <Button onClick={() => onCheckDelivery(readerDelivery.operationId)}>
                              在发件箱核对投递
                            </Button>
                          )}
                        </>
                      )}
                      {reader.source !== "sent" ? (
                        <MailReader
                          key={current}
                          view="conversation"
                          {...(command && command.id === current && { command })}
                          message={reader}
                          onRevoked={onRevoked}
                          readOnly={readOnly}
                          onRead={async () => {
                            void onChanged();
                            return page.refetch();
                          }}
                          onRefresh={() => onRefresh(reader.folder, reader.accountId)}
                          onCompose={onCompose}
                        />
                      ) : (
                        <SentConversationMessage key={reader.operationId} message={reader} />
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
          <div ref={timelineEnd} aria-hidden="true" />
        </div>
      )}
      {clipboard.dialog}
      {menu && menuMessage && (
        <ActionMenu
          id={menuId}
          anchor={menu.anchor}
          label={`邮件操作 ${menuMessage.subject || "无主题"}`}
          align="end"
          open={menuOpen}
          onOpenChange={setMenuOpen}
          onClosed={() => setMenu(null)}
          items={[
            ...(menuMessage.source === "sent" || readOnly
              ? []
              : [
                  { id: "reply", label: "回复", run: () => act(menuMessage, "reply", menu.anchor) },
                  {
                    id: "mark",
                    label: menuMessage.readState === "unread" ? "标为已读" : "标为未读",
                    disabled: marking,
                    run: () => act(menuMessage, menuMessage.readState === "unread" ? "read" : "unread", menu.anchor),
                  },
                ]),
            {
              id: "copy",
              label: "复制地址",
              run: () =>
                void clipboard.copy(conversation.participants.join(", ")).then((result) => {
                  if (result === "copied") feedback("已复制地址。");
                }),
            },
          ]}
        />
      )}
      <footer className="hu-mail-timeline-actions">
        {!readOnly && page.data && (reader || !offset) && (reader ?? conversation.latest).source !== "sent" && (
          <Button onClick={(event) => act(reader ?? conversation.latest, "reply", event.currentTarget)}>回复</Button>
        )}
        {page.data && (offset > 0 || !atEnd || (current && current !== latest)) && (
          <Button
            type="button"
            onClick={(event) => {
              setCommand(null);
              setOffset(0);
              if (timeline.current) {
                timeline.current.scrollTop = timeline.current.scrollHeight;
                timeline.current.focus({ preventScroll: true });
              }
              onOpen(conversation.latest, event.currentTarget);
            }}
          >
            返回最新
          </Button>
        )}
        {page.data && (offset > 0 || page.data.nextOffset !== null) && (
          <nav className="hu-mail-row" aria-label="往来分页">
            <Button
              disabled={!offset}
              onClick={(event) => movePage(Math.max(0, offset - conversationPageSize), event.currentTarget)}
            >
              上页
            </Button>
            <Button
              disabled={page.data.nextOffset === null}
              onClick={(event) => movePage(page.data!.nextOffset!, event.currentTarget)}
            >
              下页
            </Button>
          </nav>
        )}
      </footer>
    </section>
  );
}

function SentConversationMessage({ message }: { message: Extract<ConversationMessage, { source: "sent" }> }) {
  const body = useCapability<{ text: string }>("mail.conversations.sentBody", {
    accountId: message.accountId,
    operationId: message.operationId,
  });
  return (
    <section className="hu-mail-reader" aria-label="本机已发正文">
      <h3>{message.subject || "无主题"}</h3>
      {body.isPending && <p>正在读取本机已发正文…</p>}
      {body.isError && <Banner>此邮件已不在公开对话中。</Banner>}
      {body.data && <p className="hu-mail-plain">{body.data.text || "没有可显示的正文。"}</p>}
    </section>
  );
}
