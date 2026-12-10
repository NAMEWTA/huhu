import type { PlanOccurrenceLink } from "@huhu/contracts";
import { CollapsibleRow } from "@huhu/ui";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "../i18n/zh-CN.js";
import { useWorkbenchTimeZone } from "../settings/WorkbenchTimeZone.js";

export interface WorkbenchNotice {
  id: string;
  title: string;
  module: string;
  body?: string;
  occurrence?: PlanOccurrenceLink;
  at: string;
  read: boolean;
}

const sources: Readonly<Record<string, string>> = {
  tasks: "任务",
  notes: "知识库",
  inbox: "收件箱",
  mail: "邮件",
  archives: "档案",
  safe: "保险箱",
  automations: "自动化",
  homecli: "HomeCLI",
  ssh: "远程连接",
  versioning: "版本历史",
  ledger: "账本",
  home: "工作台",
  plugins: "插件中心",
  health: "健康中心",
  kernel: "工作台",
};

export function workbenchSourceName(module: string): string {
  return sources[module] ?? "其他来源";
}

export function NotificationList({
  rows,
  leaving,
  onOpen,
  onExited,
  actions,
}: {
  rows: readonly WorkbenchNotice[];
  leaving?(id: string): boolean;
  onOpen(notice: WorkbenchNotice): void;
  onExited?(id: string): void;
  actions?(notice: WorkbenchNotice): ReactNode;
}) {
  const { lastKnownZone } = useWorkbenchTimeZone();
  const formatter = lastKnownZone ? new Intl.DateTimeFormat("zh-CN", { timeZone: lastKnownZone, hour12: false, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : null;
  if (!rows.length) return <p className="shell-tw-empty-group">{t.notifications.empty}</p>;

  return rows.map((notice) => (
    <CollapsibleRow key={notice.id} collapsing={leaving?.(notice.id) === true} onCollapsed={() => onExited?.(notice.id)}>
      <div className="shell-notice-row">
        <button type="button" className={`shell-notice-item${notice.read ? "" : " shell-unread"}`} data-read={notice.read} data-testid="notice-item" disabled={leaving?.(notice.id)} onClick={() => onOpen(notice)}>
          <span className="shell-notice-dot" />
          <span>
            <strong>{notice.title}</strong>
            {notice.body ? <small>{notice.body}</small> : null}
            <small>
              {workbenchSourceName(notice.module)}
              {formatter ? ` · ${formatter.format(new Date(notice.at))}` : ""}
            </small>
          </span>
          <ChevronRight size={14} aria-hidden />
        </button>
        {actions?.(notice)}
      </div>
    </CollapsibleRow>
  ));
}
