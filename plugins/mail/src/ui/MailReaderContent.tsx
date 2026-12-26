import type { useTextCopy } from "@huhu/ui";
import { Button, ContentButton, Disclosure } from "@huhu/ui/controls";
import { host } from "@huhu/workbench";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";

export type ReadState = "unread" | "local" | "synced" | "needs-refresh";
const readLabels = {
  unknown: "已读状态尚未核实",
  unread: "未读",
  local: "本机已读 · 待同步",
  synced: "已读 · 服务器已确认",
  "needs-refresh": "邮件定位已变化",
};

export function PlainBody({ text }: { text: string }) {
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

export function useMailLink(
  copyLink: ReturnType<typeof useTextCopy>["copy"],
  setLinkFeedback: (message: string) => void,
) {
  return useCallback(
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
    [copyLink, setLinkFeedback],
  );
}
export function readStatus({
  state,
  changed,
  marking,
  localMarks,
  localUnread,
  readOnly,
}: {
  state: ReadState | undefined;
  changed: boolean;
  marking: boolean;
  localMarks: boolean;
  localUnread: boolean;
  readOnly: boolean;
}) {
  let status = readLabels[state ?? "unknown"];
  if (changed) status = readLabels["needs-refresh"];
  else if (marking) status = localMarks ? "正在记录本机读信状态…" : "正在同步读信状态…";
  else if (state === "unread" && localUnread) status = "仅在本机标为未读";
  else if (state === "local" && localMarks) status = "仅在本机标为已读";
  else if (readOnly && state !== "local" && state !== "synced") status = "只读 · 不更新已读状态";
  return status;
}

export function MailBodyViewport({
  readingArea,
  children,
}: {
  readingArea: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const bodyContent = useRef<HTMLDivElement>(null);
  const contentId = useId();
  useEffect(() => {
    const viewport = readingArea.current;
    const content = bodyContent.current;
    if (!viewport || !content || expanded) return;
    const measure = () => setOverflowing(viewport.scrollHeight > viewport.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(content);
    measure();
    return () => observer.disconnect();
  }, [readingArea, expanded]);
  return (
    <>
      <div id={contentId} ref={readingArea} className="hu-mail-body-viewport" data-expanded={expanded}>
        <div ref={bodyContent} className="hu-mail-body-content" aria-label="正文" role="region">
          {children}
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
    </>
  );
}
