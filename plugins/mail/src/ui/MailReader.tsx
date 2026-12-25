import { DialogPresence, CopyFeedbackButton, useTextCopy, Banner, Dialog } from "@huhu/ui";
import { Button, ContentButton, Disclosure } from "@huhu/ui/controls";
import { CapabilityError, host, useEngine, useEngineEvents } from "@huhu/workbench";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useMailReadsActive, useMailReadRevision } from "./mail-observation.js";
import type { ReplySeed } from "../engine/prepare-reply.js";
import type { ForwardSeed, NewTopicSeed } from "../engine/prepare-forward.js";
import { MailAiAssistant } from "./MailAiAssistant.js";
import { mailSize } from "./MailPresentation.js";
import { prepareMailHtml } from "./mail-html.js";

export type MessageSummary = {
  accountId: string;
  folder: string;
  localMessageId: string;
  subject: string;
  transport?: "imap" | "gmail" | "graph";
  readState?: "unread" | "local" | "synced" | undefined;
};
export type RelatedDraft =
  | { kind: "reply"; seed: ReplySeed; suggestion?: string }
  | { kind: "forward"; seed: ForwardSeed }
  | { kind: "new-topic"; seed: NewTopicSeed };
const composeActions = [
  { id: "reply", title: "引用回复" },
  { id: "reply-all", title: "回复全部" },
  { id: "forward", title: "转发" },
  { id: "new-topic", title: "新话题" },
] as const;
type ComposeAction = (typeof composeActions)[number]["id"];
type Body = { text: string | null; untrustedHtml: string | null; attachments: { name: string; mediaType: string }[] };
type PendingBody = { state: "download-required"; bytes: number };
type BodyReply = PendingBody | { state: "ready"; body: Body; sourceDigest: string } | { state: "needs-refresh" };
type RemoteImages = { images: { url: string; mediaType: string; base64: string }[]; failed: number };
export type ReaderCommand = { action: "reply" | "read" | "unread"; trigger: HTMLButtonElement };
type ReadState = "unread" | "local" | "synced" | "needs-refresh";
const readLabels = {
  unknown: "已读状态尚未核实",
  unread: "未读",
  local: "本机已读 · 待同步",
  synced: "已读 · 服务器已确认",
  "needs-refresh": "邮件定位已变化",
};

function PlainBody({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const quoted = lines.findIndex((line, index) => index > 0 && /^\s*(?:>|--\s*$)/.test(line));
  if (quoted === -1) return <div className="hu-mail-plain">{text}</div>;
  return (
    <>
      <div className="hu-mail-plain">{lines.slice(0, quoted).join("\n").trimEnd()}</div>
      <Disclosure label="引用与签名">
        <div className="hu-mail-plain">{lines.slice(quoted).join("\n")}</div>
      </Disclosure>
    </>
  );
}

type MailReaderProps = {
  command?: ReaderCommand;
  message: MessageSummary;
  view: "conversation" | "mailbox";
  readOnly: boolean;
  onRead(): Promise<{ isError: boolean }>;
  onRefresh(): Promise<void>;
  onCompose(draft: RelatedDraft, quote: string, trigger: HTMLElement | null): void;
  onRevoked?(): void;
};

export function MailReader(props: MailReaderProps) {
  const engine = useEngine();
  const { accountId, folder, localMessageId } = props.message;
  // A new authenticated engine identity cannot display an old accepted body or
  // source while revalidating. Normal park/resume and socket reconnect keep the
  // same mounted identity; the read owner below revalidates without resetting.
  return (
    <MailReaderBody
      key={JSON.stringify([engine.connectionGeneration, engine.vaultId, accountId, folder, localMessageId, props.view])}
      {...props}
    />
  );
}

function MailReaderBody({
  message,
  view,
  readOnly,
  onRead,
  onRefresh,
  onCompose,
  onRevoked,
  command,
}: MailReaderProps) {
  const engine = useEngine();
  const { accountId, folder, localMessageId } = message;
  const identity = useMemo(() => ({ accountId, folder, localMessageId }), [accountId, folder, localMessageId]);
  const lastCommand = useRef<ReaderCommand | null>(null);
  const [attempt, setAttempt] = useState(0);
  const readRevision = useMailReadRevision();
  const readsActive = useMailReadsActive();
  const activeRead = useRef(readsActive);
  activeRead.current = readsActive;
  const [visible, setVisible] = useState(false);
  const [body, setBody] = useState<(Body & { sourceDigest: string }) | null>(null);
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [pendingBytes, setPendingBytes] = useState<number>();
  const [downloading, setDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const downloadRequest = useRef<AbortController | null>(null);
  const [stale, setStale] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState(false);
  const [loadingSource, setLoadingSource] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [plain, setPlain] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const [readResult, setReadResult] = useState<ReadState | null>(null);
  const [marking, setMarking] = useState(false);
  const [localUnread, setLocalUnread] = useState(false);
  const [markError, setMarkError] = useState(false);
  const [linkFeedback, setLinkFeedback] = useState("");
  const clipboard = useTextCopy(host()?.copyText);
  const copyLink = clipboard.copy;
  const [images, setImages] = useState<{ digest: string; sources: ReadonlyMap<string, string>; failed: number }>();
  const [imageFeedback, setImageFeedback] = useState("");
  const [loadingImages, setLoadingImages] = useState(false);
  const [composeMenu, setComposeMenu] = useState(false);
  const [preparing, setPreparing] = useState<ComposeAction | null>(null);
  const [composeError, setComposeError] = useState("");
  const composeRequest = useRef<AbortController | null>(null);
  const composeButtons = useRef<HTMLDivElement>(null);
  const marked = useRef(false);
  const activeWrite = useRef<AbortController | null>(null);
  const reader = useRef<HTMLElement>(null);
  const readingArea = useRef<HTMLDivElement>(null);
  const bodyContent = useRef<HTMLDivElement>(null);
  const sourceRequest = useRef<AbortController | null>(null);
  const sourceInterrupted = useRef(false);
  const imageRequest = useRef<AbortController | null>(null);
  const revoke = useRef(onRevoked);
  revoke.current = onRevoked;
  const contentId = useId();

  useEngineEvents((event) => {
    if (
      activeRead.current &&
      event.type === "entity.changed" &&
      "kind" in event.payload &&
      "id" in event.payload &&
      event.payload.id === accountId &&
      (event.payload.kind === "mail-message" || event.payload.kind === "mail-mailbox")
    )
      setAttempt((value) => value + 1);
  });

  useEffect(() => {
    const region = reader.current;
    if (!region) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(region);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !readsActive) return;
    const controller = new AbortController();
    const capability = view === "conversation" ? "mail.conversations.loadBody" : "mail.messages.loadBody";
    void engine.call<BodyReply>(capability, identity, { signal: controller.signal }).then(
      (result) => {
        if (controller.signal.aborted || !activeRead.current) return;
        setBodyError(null);
        setPendingBytes(result.state === "download-required" ? result.bytes : undefined);
        if (result.state === "ready") {
          setBody({ ...result.body, sourceDigest: result.sourceDigest });
          setStale(false);
        } else {
          setBody(null);
          setStale(result.state === "needs-refresh");
          setSource(null);
          setShowSource(false);
          if (result.state === "needs-refresh") revoke.current?.();
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted && activeRead.current)
          setBodyError(error instanceof CapabilityError ? error.message : "无法读取邮件正文。");
      },
    );
    return () => controller.abort();
  }, [engine, identity, attempt, readRevision, view, visible, readsActive]);

  const currentDigest = body?.sourceDigest;
  useEffect(() => {
    setImages(undefined);
    setImageFeedback("");
    setLoadingImages(false);
    return () => imageRequest.current?.abort();
  }, [engine, identity, currentDigest]);

  useEffect(
    () => () => {
      activeWrite.current?.abort();
      sourceRequest.current?.abort();
      downloadRequest.current?.abort();
      composeRequest.current?.abort();
    },
    [engine, identity],
  );

  const markRead = useCallback(
    async (unread = false) => {
      if (readOnly || activeWrite.current) return;
      const controller = new AbortController();
      marked.current = true;
      activeWrite.current = controller;
      setMarking(true);
      setMarkError(false);
      try {
        const response = await engine.call<{ state: ReadState; remoteSynced: boolean }>(
          unread ? "mail.messages.markUnread" : "mail.messages.markRead",
          identity,
          { write: true, signal: controller.signal },
        );
        if (!controller.signal.aborted) {
          setLocalUnread(response.state === "unread" && !response.remoteSynced);
          setReadResult(response.state);
          const latest = await onRead();
          if (!controller.signal.aborted && !latest.isError && response.state !== "needs-refresh") setReadResult(null);
        }
      } catch {
        if (!controller.signal.aborted) {
          setMarkError(true);
          await onRead();
        }
      } finally {
        if (activeWrite.current === controller) activeWrite.current = null;
        if (!controller.signal.aborted) setMarking(false);
      }
    },
    [engine, identity, onRead, readOnly],
  );

  useEffect(() => {
    const element = readingArea.current;
    if (
      !body ||
      !element ||
      !readsActive ||
      readOnly ||
      marked.current ||
      message.readState === "synced" ||
      message.readState === "local"
    )
      return;
    let visible = false;
    const tryMark = () => {
      if (!visible || !activeRead.current || document.visibilityState !== "visible" || marked.current) return;
      marked.current = true;
      observer.disconnect();
      void markRead();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0;
      tryMark();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", tryMark);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", tryMark);
    };
  }, [body, markRead, message.readState, readOnly, readsActive]);

  useEffect(() => {
    if (!bodyContent.current) return;
    const element = bodyContent.current;
    const measure = () => setOverflowing(element.getBoundingClientRect().height > 280);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [body]);

  async function downloadSource() {
    if (downloadRequest.current || readOnly) return;
    const controller = new AbortController();
    downloadRequest.current = controller;
    setDownloading(true);
    setDownloadFailed(false);
    try {
      const result = await engine.call<{ state: "ready" | "needs-refresh" }>("mail.messages.downloadSource", identity, {
        write: true,
        signal: controller.signal,
      });
      controller.signal.throwIfAborted();
      if (result.state === "needs-refresh") setStale(true);
      else setAttempt((value) => value + 1);
    } catch {
      if (!controller.signal.aborted) setDownloadFailed(true);
    } finally {
      if (downloadRequest.current === controller) downloadRequest.current = null;
      if (!controller.signal.aborted) setDownloading(false);
    }
  }

  const viewSource = useCallback(async () => {
    if (!activeRead.current) return;
    setShowSource(true);
    if (source !== null || sourceRequest.current) return;
    const controller = new AbortController();
    sourceRequest.current = controller;
    setSourceError(false);
    setLoadingSource(true);
    try {
      const response = await engine.call<PendingBody | { state: "ready"; source: string } | { state: "needs-refresh" }>(
        "mail.messages.loadSource",
        identity,
        { signal: controller.signal },
      );
      if (controller.signal.aborted || !activeRead.current) return;
      if (response.state === "needs-refresh") setStale(true);
      else if (response.state === "download-required") setAttempt((value) => value + 1);
      else
        setSource(
          new TextDecoder().decode(Uint8Array.from(atob(response.source), (character) => character.charCodeAt(0))),
        );
    } catch {
      if (!controller.signal.aborted && activeRead.current) setSourceError(true);
    } finally {
      if (sourceRequest.current === controller) sourceRequest.current = null;
      if (!controller.signal.aborted) setLoadingSource(false);
    }
  }, [engine, identity, source]);

  const sourceIntent = useRef({ shown: showSource, source, read: viewSource });
  sourceIntent.current = { shown: showSource, source, read: viewSource };
  useEffect(() => {
    if (!readsActive) return;
    if (sourceInterrupted.current) {
      sourceInterrupted.current = false;
      setLoadingSource(false);
      const intent = sourceIntent.current;
      // Resume only an explicitly opened raw-source read that was interrupted;
      // never start source reads from a general body refresh or timer.
      if (intent.shown && intent.source === null) void intent.read();
    }
    return () => {
      const request = sourceRequest.current;
      if (request) {
        sourceInterrupted.current = true;
        request.abort();
        sourceRequest.current = null;
      }
    };
  }, [readsActive]);

  const link = useCallback(
    (href: string, children: ReactNode) => {
      const desktop = host();
      if (!desktop?.openExternal)
        return (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        );
      return (
        <ContentButton
          variant="link"
          title={href}
          onClick={() =>
            void (async () => {
              try {
                if (desktop.openExternal && (await desktop.openExternal(href))) return;
                if ((await copyLink(href)) === "copied") setLinkFeedback("已复制链接。");
              } catch {
                setLinkFeedback(href);
              }
            })()
          }
        >
          {children}
        </ContentButton>
      );
    },
    [copyLink],
  );
  const displayedImages =
    !stale && readResult !== "needs-refresh" && images?.digest === currentDigest ? images : undefined;
  const prepared = useMemo(
    () => (body?.untrustedHtml ? prepareMailHtml(body.untrustedHtml, link, displayedImages?.sources) : null),
    [body?.untrustedHtml, displayedImages, link],
  );
  const state = readResult ?? message.readState;
  const changed = stale || state === "needs-refresh";
  const currentText = body?.text ?? prepared?.text ?? "";
  const canCompose = !!body && !changed && !readOnly;

  async function showRemoteImages() {
    if (!currentDigest || changed || imageRequest.current) return;
    const controller = new AbortController();
    imageRequest.current = controller;
    setLoadingImages(true);
    setImageFeedback("");
    try {
      const result = await engine.call<RemoteImages>(
        "mail.messages.loadRemoteImages",
        { ...identity, sourceDigest: currentDigest, view },
        { write: true, signal: controller.signal },
      );
      controller.signal.throwIfAborted();
      setImages({
        digest: currentDigest,
        sources: new Map(
          result.images.map(({ url, mediaType, base64 }) => [url, `data:${mediaType};base64,${base64}`]),
        ),
        failed: result.failed,
      });
    } catch {
      if (!controller.signal.aborted) setImageFeedback("无法加载外部图片，请重试。");
    } finally {
      if (imageRequest.current === controller) imageRequest.current = null;
      if (!controller.signal.aborted) setLoadingImages(false);
    }
  }

  async function startCompose(action: ComposeAction, trigger: HTMLElement | null, suggestion?: string) {
    if (!canCompose || composeRequest.current) return;
    setComposeMenu(false);
    setComposeError("");
    const controller = new AbortController();
    composeRequest.current = controller;
    setPreparing(action);
    const { signal } = controller;
    try {
      let draft: RelatedDraft;
      if (action === "forward") {
        const seed = await engine.call<ForwardSeed>("mail.messages.prepareForward", identity, { signal });
        if (signal.aborted) return;
        if (seed.forward.sourceDigest !== body?.sourceDigest) {
          setComposeError("原邮件刚更新，请核对正文后再转发。");
          setAttempt((value) => value + 1);
          return;
        }
        draft = { kind: action, seed };
      } else if (action === "new-topic")
        draft = {
          kind: action,
          seed: await engine.call<NewTopicSeed>("mail.messages.prepareNewTopic", identity, { signal }),
        };
      else
        draft = {
          kind: "reply",
          seed: await engine.call<ReplySeed>("mail.messages.prepareReply", { ...identity, mode: action }, { signal }),
          ...(suggestion && { suggestion }),
        };
      if (!signal.aborted) onCompose(draft, currentText, trigger);
    } catch (err) {
      if (!signal.aborted)
        setComposeError(err instanceof CapabilityError ? err.message : "无法从当前邮件准备草稿，请重试。");
    } finally {
      if (composeRequest.current === controller) composeRequest.current = null;
      if (!signal.aborted) setPreparing(null);
    }
  }
  useEffect(() => {
    if (!command || command === lastCommand.current || readOnly || changed) return;
    if (command.action === "reply") {
      if (!visible) setVisible(true);
      if (!canCompose) return;
      lastCommand.current = command;
      void startCompose("reply", command.trigger);
    } else {
      if (marking) return;
      lastCommand.current = command;
      void markRead(command.action === "unread");
    }
  });
  const localMarks = message.transport === "gmail" || message.transport === "graph";
  let status = readLabels[state ?? "unknown"];
  if (changed) status = readLabels["needs-refresh"];
  else if (marking) status = localMarks ? "正在记录本机读信状态…" : "正在同步读信状态…";
  else if (state === "unread" && localUnread) status = "仅在本机标为未读";
  else if (state === "local" && localMarks) status = "仅在本机标为已读";
  else if (readOnly && state !== "local" && state !== "synced") status = "只读 · 不更新已读状态";

  return (
    <section
      ref={reader}
      className="hu-mail-reader"
      aria-label="邮件阅读"
      onContextMenu={(event) => {
        if (
          !canCompose ||
          preparing ||
          (event.target instanceof Element && event.target.closest("a,button,input,dialog"))
        )
          return;
        event.preventDefault();
        setComposeMenu(true);
      }}
    >
      <div className="hu-mail-row">
        <p role="status">{status}</p>
        {!readOnly && !changed && (
          <Button disabled={marking} onClick={() => void markRead(state === "local" || state === "synced")}>
            {state === "local" || state === "synced" ? "标为未读" : "标为已读"}
          </Button>
        )}
        {!readOnly && !changed && state === "unread" && localUnread && !localMarks && (
          <Button loading={marking} onClick={() => void markRead(true)}>
            重试同步未读
          </Button>
        )}
        {!readOnly && !changed && state === "local" && !localMarks && (
          <Button loading={marking} onClick={() => void markRead()}>
            重试同步已读
          </Button>
        )}
      </div>
      {markError && <Banner tone="danger">无法确认读信状态，请重试。</Banner>}
      {changed && (
        <Banner
          action={
            <Button disabled={readOnly} onClick={() => void onRefresh()}>
              重新同步目录
            </Button>
          }
        >
          邮件列表已更新，请点击重新同步。
        </Banner>
      )}
      {bodyError && (
        <Banner
          tone="danger"
          action={
            <Button
              onClick={() => {
                setBodyError(null);
                setAttempt((value) => value + 1);
              }}
            >
              重试加载正文
            </Button>
          }
        >
          {bodyError}
        </Banner>
      )}
      {pendingBytes && !changed && (
        <Banner
          tone={downloadFailed ? "danger" : "blue"}
          action={
            <Button
              type="button"
              disabled={readOnly || downloading}
              loading={downloading}
              onClick={() => void downloadSource()}
            >
              {downloadFailed ? "重试下载正文" : "按需下载正文"}
            </Button>
          }
        >
          邮件大小 {mailSize(pendingBytes)}，当前仅缓存摘要。
          {readOnly
            ? "请在可写资料库中下载。"
            : downloadFailed
              ? "下载失败，摘要已保留。请检查网络和邮箱授权后重试。"
              : "下载完整原文需要联网，离线时可稍后重试。"}
        </Banner>
      )}
      {!body && !pendingBytes && !bodyError && !changed && <p>正在读取邮件正文…</p>}
      <div className="hu-mail-row hu-mail-reader-actions">
        <Button
          disabled={!!pendingBytes || changed}
          aria-pressed={showSource}
          loading={loadingSource}
          onClick={() => {
            if (showSource) setShowSource(false);
            else void viewSource();
          }}
        >
          {showSource ? "收起原文" : "查看原文"}
        </Button>
        {currentText ? (
          <CopyFeedbackButton
            label="复制邮件内容"
            text="复制邮件内容"
            value={currentText}
            writeText={host()?.copyText}
            successMessage="已复制邮件内容。"
          />
        ) : null}
        {prepared && (
          <Button aria-pressed={plain} onClick={() => setPlain(!plain)}>
            {plain ? "HTML 显示" : "纯文本显示"}
          </Button>
        )}
      </div>
      {clipboard.dialog}
      {showSource && sourceError && (
        <Banner tone="danger" action={<Button onClick={() => void viewSource()}>重试读取原文</Button>}>
          无法读取邮件原文。
        </Banner>
      )}
      {showSource && source !== null && <pre className="hu-mail-source">{source}</pre>}
      {body && (
        <div>
          {prepared?.blockedImages && !plain && !showSource && (
            <div className="hu-mail-row">
              {!displayedImages && <p className="hu-mail-help">邮件中的外部图片已屏蔽。</p>}
              {prepared.canLoadImages && !changed && (!displayedImages || displayedImages.failed > 0) && (
                <Button type="button" loading={loadingImages} onClick={() => void showRemoteImages()}>
                  {displayedImages ? "重试本封外部图片" : "加载本封外部图片"}
                </Button>
              )}
              {imageFeedback || displayedImages?.failed ? (
                <p role="status">{imageFeedback || "部分外部图片无法加载。"}</p>
              ) : null}
            </div>
          )}
          <div id={contentId} ref={readingArea} className="hu-mail-body-viewport" data-expanded={expanded}>
            <div ref={bodyContent} className="hu-mail-body-content" aria-label="正文" role="region">
              {prepared && !plain ? (
                prepared.content
              ) : currentText ? (
                <PlainBody text={currentText} />
              ) : (
                <p>没有可显示的正文。</p>
              )}
            </div>
          </div>
          {overflowing && (
            <Button
              variant="ghost"
              aria-controls={contentId}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "收起正文" : "展开全文"}
            </Button>
          )}
          {linkFeedback && <p role="status">{linkFeedback}</p>}
          {!!body.attachments.length && (
            <ul aria-label="邮件附件">
              {body.attachments.map(({ name, mediaType }, index) => (
                <li key={index}>
                  {name} · {mediaType} · 仅显示文件名，暂未下载
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {composeError && <Banner tone="danger">{composeError}</Banner>}
      {canCompose && (
        <div className="hu-mail-row hu-mail-reader-actions" ref={composeButtons}>
          {composeActions.map(({ id, title }) => (
            <Button
              key={id}
              type="button"
              data-mail-compose-action={id}
              loading={preparing === id}
              disabled={preparing !== null}
              onClick={(event) => void startCompose(id, event.currentTarget)}
            >
              {title}
            </Button>
          ))}
          {body && currentText.trim() && (
            <MailAiAssistant
              key={`${engine.endpoint.baseUrl}:${body.sourceDigest}`}
              body={currentText}
              onAdopt={(text, trigger) => void startCompose("reply", trigger, text)}
            />
          )}
        </div>
      )}
      <DialogPresence>
        {(presentation) =>
          composeMenu &&
          canCompose && (
            <Dialog
              {...presentation}
              title="邮件操作"
              onClose={() => {
                setComposeMenu(false);
                requestAnimationFrame(() => composeButtons.current?.querySelector("button")?.focus());
              }}
            >
              <div className="hu-mail-row">
                {composeActions.map(({ id, title }) => (
                  <Button
                    key={id}
                    type="button"
                    onClick={() =>
                      void startCompose(
                        id,
                        composeButtons.current?.querySelector<HTMLElement>(`[data-mail-compose-action="${id}"]`) ??
                          null,
                      )
                    }
                  >
                    {title}
                  </Button>
                ))}
              </div>
            </Dialog>
          )
        }
      </DialogPresence>
    </section>
  );
}
