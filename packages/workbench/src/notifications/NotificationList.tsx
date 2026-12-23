import type { PlanOccurrenceLink } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, CollapsibleRow, EmptyState } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { Bell, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { useModuleIcons } from "../contributions.js";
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
  settings: "设置",
  gateway: "能力网关",
};

export function workbenchSourceName(module: string): string {
  return sources[module] ?? (module.trim() || "其他来源");
}

export function NotificationList({
  island,
  rows,
  pending,
  retry,
  resetFilter,
  leaving,
  onOpen,
  onExited,
  actions,
}: {
  island?: boolean;
  rows: readonly WorkbenchNotice[];
  pending?: boolean;
  retry?: (() => void) | undefined;
  resetFilter?: (() => void) | undefined;
  leaving?(id: string): boolean;
  onOpen(notice: WorkbenchNotice): void;
  onExited?(id: string): void;
  actions?(notice: WorkbenchNotice): ReactNode;
}) {
  const { lastKnownZone } = useWorkbenchTimeZone();
  const icons = useModuleIcons();
  if (retry)
    return (
      <div role="alert">
        <EmptyState title="无法读取通知" action={<Button onClick={retry}>重试读取</Button>} />
      </div>
    );
  if (pending) return <p role="status">正在读取通知…</p>;
  if (!rows.length && resetFilter)
    return (
      <EmptyState
        title="没有匹配的通知"
        action={
          <Button variant="ghost" onClick={resetFilter}>
            清除筛选
          </Button>
        }
      />
    );
  if (!rows.length) return <p className="shell-tw-empty-group">{t.notifications.empty}</p>;

  return rows.map((notice) => (
    <CollapsibleRow
      key={notice.id}
      collapsing={leaving?.(notice.id) === true}
      onCollapsed={() => onExited?.(notice.id)}
    >
      <div className="shell-notice-row">
        <ContentButton
          variant="navigation"
          data-read={notice.read}
          data-testid="notice-item"
          aria-description={notice.read ? "已读" : "未读"}
          disabled={leaving?.(notice.id) === true}
          onClick={() => onOpen(notice)}
        >
          {island ? (
            <span className="shell-notice-icon" aria-hidden>
              {icons[notice.module] ?? <Bell size={16} />}
            </span>
          ) : (
            <span className="shell-notice-dot" aria-hidden />
          )}
          <span className="shell-notice-copy">
            <strong title={notice.title}>{notice.title}</strong>
            {notice.body ? <small>{notice.body}</small> : null}
            <small className="shell-notice-meta">
              {workbenchSourceName(notice.module)}
              <time dateTime={notice.at}>
                {island ? null : " · "}
                {formatVaultInstant(notice.at, lastKnownZone)}
              </time>
            </small>
          </span>
          <ChevronRight size={14} aria-hidden />
        </ContentButton>
        {actions?.(notice)}
      </div>
    </CollapsibleRow>
  ));
}
