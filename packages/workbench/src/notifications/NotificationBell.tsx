import { useMotionPolicy, useWorkbenchFeedback } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { deferredUi } from "@huhu/ui/deferred";
import { Bell } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { t } from "../i18n/zh-CN.js";
import type { EngineEndpoint } from "../engine-client/client.js";
import { useCapability, useEngine, useEngineEvents } from "../engine-client/react.js";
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
  const { reduced } = useMotionPolicy();
  const [ring, setRing] = useState(0);
  const icon = useRef<SVGSVGElement>(null);
  const arrivals = useRef(new Set<string>());
  const seen = useRef(new Set<string>());

  useLayoutEffect(() => {
    const node = icon.current;
    if (!ring || !node) return;
    // Each arrival replaces the SVG. Only its own animation can settle it.
    function settle(event: Event) {
      if (event.target === node) setRing((current) => (current === ring ? 0 : current));
    }
    node.addEventListener("animationend", settle);
    node.addEventListener("animationcancel", settle);
    return () => {
      node.removeEventListener("animationend", settle);
      node.removeEventListener("animationcancel", settle);
    };
  }, [ring]);

  useLayoutEffect(() => {
    arrivals.current.clear();
    seen.current.clear();
    setRing(0);
    setOpen(false);
    setPending(false);
    // The same title bar may receive a replacement endpoint. A late load is code, not permission
    // to open a panel against the next vault/session. Drop the old panel's row/exit state as well.
    setPanel(null);
    return () => abandon.current?.();
  }, [baseUrl, vaultId, draftScope, session, generation]);

  // A count or a query refresh cannot distinguish new notices from rows returning
  // to view. Match a live create to the next confirmed unread row in this vault.
  useEngineEvents((event) => {
    if (
      event.type !== "notification.created" ||
      event.vaultId !== vaultId ||
      !list.data ||
      list.isError ||
      open ||
      reduced ||
      document.hidden
    )
      return;
    const id = event.payload && typeof event.payload === "object" && "id" in event.payload && event.payload.id;
    if (typeof id === "string" && !seen.current.has(id)) arrivals.current.add(id);
  });
  useLayoutEffect(() => {
    const quiet = list.isError || reduced || open || document.hidden;
    if (quiet || !unread) setRing(0);
    if (quiet) arrivals.current.clear();
    if (list.isFetching || !list.data) return;
    let fresh = false;
    for (const row of list.data) {
      if (!row.read && arrivals.current.has(row.id) && !seen.current.has(row.id)) fresh = true;
      seen.current.add(row.id);
    }
    // NotificationStore retains the last 1,000 records. Keep a bounded replay
    // guard across mark-read, filtering, deletion and query recovery.
    if (seen.current.size > 2000) seen.current = new Set(list.data.map((row) => row.id));
    arrivals.current.clear();
    if (fresh) setRing((n) => n + 1);
  }, [
    list.data,
    list.dataUpdatedAt,
    list.isError,
    list.isFetching,
    open,
    reduced,
    unread,
    baseUrl,
    vaultId,
    draftScope,
    session,
    generation,
  ]);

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
        <Bell key={ring} ref={icon} size={16} aria-hidden data-bell-arrival={ring || undefined} />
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
