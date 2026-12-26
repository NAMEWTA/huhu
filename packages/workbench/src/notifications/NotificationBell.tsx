import { useWorkbenchFeedback } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { deferredUi } from "@huhu/ui/deferred";
import { Bell } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { t } from "../i18n/zh-CN.js";
import type { EngineEndpoint } from "../engine-client/client.js";
import { useCapability, useEngine } from "../engine-client/react.js";
import type { NotificationPanelProps } from "./NotificationPanel.js";
import type { WorkbenchNotice } from "./notice-source.js";

const presentation = deferredUi<NotificationPanelProps>("通知面板", () =>
  import("./NotificationPanel.js").then((module) => module.NotificationPanel),
);

export type OpenNotification = (
  notice: Pick<WorkbenchNotice, "id" | "module" | "occurrence">,
  endpoint: EngineEndpoint,
) => void;

/** 顶栏通知入口。只在用户主动查看时展开，不预览通知正文。 */
export function NotificationBell({
  preparePanelStyles,
  onOpenCenter,
  onOpenNotification,
}: {
  preparePanelStyles?: () => Promise<void>;
  onOpenCenter?: () => void;
  onOpenNotification?: OpenNotification;
}) {
  const engine = useEngine();
  const feedback = useWorkbenchFeedback();
  const list = useCapability<WorkbenchNotice[]>("notifications.list", {});
  const unread = (list.data ?? []).filter((n) => !n.read).length;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [Panel, setPanel] = useState<ComponentType<NotificationPanelProps> | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const abandon = useRef<(() => void) | null>(null);
  const { baseUrl, vaultId, host: authority } = engine.endpoint;
  const session = authority.kind === "browser" ? authority.sessionId : authority.token;
  const draftScope = authority.kind === "browser" ? authority.draftScopeId : undefined;
  const generation = authority.kind === "browser" ? authority.generation : undefined;

  useLayoutEffect(() => {
    setOpen(false);
    setPending(false);
    // The same title bar may receive a replacement endpoint. A late load is code, not permission
    // to open a panel against the next vault/session. Drop the old panel's row/exit state as well.
    setPanel(null);
    return () => abandon.current?.();
  }, [baseUrl, vaultId, draftScope, session, generation]);

  function requestPanel() {
    if (Panel) {
      setOpen(true);
      return;
    }
    if (abandon.current) {
      abandon.current();
      setPending(false);
      return;
    }
    const currentTrigger = trigger.current;
    if (!currentTrigger) return;
    const button: HTMLButtonElement = currentTrigger;
    const doc = button.ownerDocument;
    const existingModal = doc.querySelector("dialog[open]");
    let live = true;
    function release() {
      live = false;
      doc.removeEventListener("keydown", escape, true);
      doc.removeEventListener("focusin", leave, true);
      doc.removeEventListener("pointerdown", leave, true);
      if (abandon.current === release) abandon.current = null;
    }
    function cancel() {
      release();
      setPending(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    }
    function leave(event: Event) {
      if (!event.composedPath().includes(button)) cancel();
    }
    abandon.current = release;
    doc.addEventListener("keydown", escape, true);
    doc.addEventListener("focusin", leave, true);
    doc.addEventListener("pointerdown", leave, true);
    setPending(true);
    void Promise.all([presentation.preload(), preparePanelStyles?.()]).then(
      ([render]) => {
        if (!live) return;
        const currentModal = doc.querySelector("dialog[open]");
        cancel();
        if (!button.isConnected || trigger.current !== button || (currentModal && currentModal !== existingModal))
          return;
        setPanel(() => render);
        setOpen(true);
      },
      () => {
        if (!live) return;
        cancel();
        feedback("通知面板未能加载，请再次打开通知重试。", "error");
      },
    );
  }

  return (
    <>
      <ContentButton
        ref={trigger}
        data-notification-trigger={list.isError ? "error" : unread ? "unread" : "idle"}
        data-testid="bell"
        aria-label={
          list.isError ? "通知，读取失败" : list.isPending ? "正在读取通知" : `通知，${t.notifications.unread(unread)}`
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-busy={pending || undefined}
        onClick={requestPanel}
      >
        <Bell size={16} aria-hidden />
        {list.isError ? (
          <span aria-hidden>!</span>
        ) : unread > 0 ? (
          <span data-testid="unread-count" aria-hidden>
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </ContentButton>
      {Panel && (
        <Panel
          open={open}
          setOpen={setOpen}
          trigger={trigger}
          list={list}
          unread={unread}
          onOpenCenter={onOpenCenter}
          onOpenNotification={onOpenNotification}
        />
      )}
    </>
  );
}
