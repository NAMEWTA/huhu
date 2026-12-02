import { Button, CollapsibleRow, IconButton, SlideDrawer } from "@huhu/ui";
import type { PlanOccurrenceLink } from "@huhu/contracts";
import { ArrowRight, Bell, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { t } from "../i18n/zh-CN.js";
import type { EngineEndpoint } from "../engine-client/client.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";

interface Notification {
  id: string;
  title: string;
  module: string;
  body?: string;
  occurrence?: PlanOccurrenceLink;
  at: string;
  read: boolean;
}

type LeavingNotice = { notice: Notification; index: number; before: string | undefined };

export type OpenNotification = (notice: Pick<Notification, "id" | "module" | "occurrence">, endpoint: Pick<EngineEndpoint, "vaultId" | "baseUrl">) => void;

/** 来源模块的显示名（通知里的 module 是模块 id）。 */
const SOURCE: Record<string, string> = {
  tasks: "任务",
  notes: "知识库",
  inbox: "收件箱",
  mail: "邮件",
  archives: "档案",
  safe: "保险箱",
  automations: "自动化",
  homecli: "homecli",
  ssh: "远程连接",
  versioning: "版本历史",
  home: "工作台",
  plugins: "插件中心",
  health: "健康中心",
};
const when = (iso: string): string => new Date(iso).toLocaleString("zh-CN", { hour12: false, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 面包屑栏的通知铃铛和未读圆点。 */
export function NotificationBell({ onOpenModule, onOpenNotification }: { onOpenModule?: (module: string) => void; onOpenNotification?: OpenNotification }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const clearPending = useRef(false);
  const [clearing, setClearing] = useState(false);
  const [clearSnapshot, setClearSnapshot] = useState<Notification[]>();
  // Once an animation ends, keep only its ID until the list reflects the deletion.
  const [removed, setRemoved] = useState<ReadonlyMap<string, LeavingNotice | null>>(new Map());
  const [error, setError] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useCapability<Notification[]>("notifications.list", {});
  const unread = (list.data ?? []).filter((n) => !n.read).length;
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === "notifications.list" });
  const source = clearSnapshot ?? list.data ?? [];
  const present = new Set(source.map(({ id }) => id));
  const removals = new Map([...removed].filter(([id, snapshot]) => snapshot || present.has(id)));
  if (removals.size !== removed.size) setRemoved(removals);
  const visible = source.filter(({ id }) => !removals.has(id));
  const leaving = [...removals.values()].filter((snapshot) => snapshot !== null).sort((a, b) => a.index - b.index);
  leaving.forEach(({ notice, index, before }, offset) => {
    const position = before === undefined ? visible.length : visible.findIndex(({ id }) => id === before);
    visible.splice(position < 0 ? index + offset : position, 0, notice);
  });

  async function clearRead() {
    if (clearPending.current || leaving.length) return;
    clearPending.current = true;
    setClearing(true);
    setClearSnapshot(list.data ?? []);
    setError(undefined);
    try {
      const result = await engine.call<{ changed: number }>("notifications.clearRead", {}, { write: true });
      if (result.changed > 0) {
        setRemoved((current) => {
          const next = new Map(current);
          const retained = visible.filter((notice) => !notice.read);
          // Each slot counts only surviving rows, so one exit finishing cannot move another past its neighbour.
          let index = 0;
          for (const notice of visible) {
            if (notice.read) next.set(notice.id, { notice, index, before: retained[index]?.id });
            else index += 1;
          }
          return next;
        });
      }
      setClearSnapshot(undefined);
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      clearPending.current = false;
      setClearing(false);
      setClearSnapshot(undefined);
    }
  }

  const notices = (
    <div>
      {visible.length === 0 ? (
        <p className="shell-tw-empty-group">{t.notifications.empty}</p>
      ) : (
        visible.map((n) => (
          <CollapsibleRow key={n.id} collapsing={removals.has(n.id)} onCollapsed={() => setRemoved((current) => new Map(current).set(n.id, null))}>
            <button
              type="button"
              className={`shell-notice-item${n.read ? "" : " shell-unread"}`}
              data-read={n.read}
              data-testid="notice-item"
              disabled={removals.has(n.id)}
              onClick={() => {
                void engine.call("notifications.markRead", { ids: [n.id] }, { write: true }).then(refresh);
                if (n.module && (onOpenNotification || onOpenModule)) {
                  setOpen(false);
                  if (onOpenNotification) onOpenNotification(n, engine.endpoint);
                  else onOpenModule?.(n.module);
                }
              }}
            >
              <span className="shell-notice-dot" />
              <span>
                <strong>{n.title}</strong>
                {n.body ? <small>{n.body}</small> : null}
                <small>
                  {when(n.at)} · {SOURCE[n.module] ?? n.module}
                </small>
              </span>
              <ChevronRight size={14} aria-hidden />
            </button>
          </CollapsibleRow>
        ))
      )}
    </div>
  );

  return (
    <>
      <div className="shell-notification-button">
        <IconButton ref={trigger} icon={Bell} label={t.notifications.unread(unread)} data-testid="bell" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(true)} />
        {unread > 0 ? <i data-testid="unread-count" aria-hidden /> : null}
      </div>
      <SlideDrawer
        open={open}
        side="right"
        title={t.notifications.title}
        description={t.notifications.unread(unread)}
        onClose={() => setOpen(false)}
        returnFocusRef={trigger}
        closeLabel="关闭通知"
        testId="notification-panel"
        footer={
          <div className="hu-stack">
            <Button variant="ghost" onClick={() => void engine.call("notifications.markRead", { ids: "all" }, { write: true }).then(refresh)}>
              {t.notifications.markAll}
            </Button>
            {onOpenModule && (
              <Button
                variant="ghost"
                data-testid="notice-open-health"
                onClick={() => {
                  setOpen(false);
                  onOpenModule("health");
                }}
              >
                打开健康中心通知
              </Button>
            )}
            <Button variant="ghost" icon={ArrowRight} loading={clearing || leaving.length > 0} onClick={() => void clearRead()}>
              {t.notifications.clearRead}
            </Button>
          </div>
        }
      >
        {error && <p role="alert">{error}</p>}
        {notices}
      </SlideDrawer>
    </>
  );
}
