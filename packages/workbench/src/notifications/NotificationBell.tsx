import { Button, CrossfadeSwitch, IconButton, SlideDrawer } from "@huhu/ui";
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
  const [clearVersion, setClearVersion] = useState(0);
  const [clearSnapshot, setClearSnapshot] = useState<Notification[]>();
  const [error, setError] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useCapability<Notification[]>("notifications.list", {});
  const unread = (list.data ?? []).filter((n) => !n.read).length;
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === "notifications.list" });
  async function clearRead() {
    if (clearSnapshot) return;
    setClearSnapshot(list.data ?? []);
    setError(undefined);
    try {
      const result = await engine.call<{ changed: number }>("notifications.clearRead", {}, { write: true });
      await refresh();
      if (result.changed > 0) setClearVersion((version) => version + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setClearSnapshot(undefined);
    }
  }

  const visible = clearSnapshot ?? list.data ?? [];
  const notices = (
    <div>
      {visible.length === 0 ? (
        <p className="shell-tw-empty-group">{t.notifications.empty}</p>
      ) : (
        visible.map((n) => (
          <button
            key={n.id}
            type="button"
            className={`shell-notice-item${n.read ? "" : " shell-unread"}`}
            data-read={n.read}
            data-testid="notice-item"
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
            <Button variant="ghost" icon={ArrowRight} loading={Boolean(clearSnapshot)} onClick={() => void clearRead()}>
              {t.notifications.clearRead}
            </Button>
          </div>
        }
      >
        {error && <p role="alert">{error}</p>}
        <CrossfadeSwitch activeKey={String(clearVersion)} paneClassName="hu-stack" panes={[{ key: String(clearVersion), node: notices }]} />
      </SlideDrawer>
    </>
  );
}
