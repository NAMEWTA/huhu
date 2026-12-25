import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, TabStrip } from "@huhu/ui";
import { CalendarDateRangeField, type DateRange } from "@huhu/ui/date-controls";
import { DataTable } from "@huhu/ui/data-table";
import { useWorkbenchTimeZone } from "@huhu/workbench";
import { Folder, List } from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";
import type { FileSession } from "../shared/files.js";
import type { Shell } from "./ConnectionWorkspace.js";
import type { SshAuditEntry } from "./HostOverview.js";
import { ConnectionDot, HostSidebar, connectionTone } from "./HostSidebar.js";
import type { QuickSession } from "./QuickConnectionDialog.js";
import type { Host } from "./host-record.js";

export const settingsLabels = {
  grants: "授权",
  known: "已知主机",
  routes: "跳板路由",
  keys: "密钥",
  logs: "会话日志",
  shortcuts: "快捷命令",
  tools: "监控与工作区模板",
  directory: "分组管理",
  device: "设备与连接",
};
export type Setting = keyof typeof settingsLabels;

export function SessionsAudit({ entries, hosts }: { entries: readonly SshAuditEntry[]; hosts: readonly Host[] }) {
  const { zone } = useWorkbenchTimeZone();
  const [dates, setDates] = useState<DateRange | null>(null);
  const calendar =
    dates && zone
      ? new Intl.DateTimeFormat("sv-SE", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" })
      : null;
  const rows = entries
    .map((entry, i) => ({ ...entry, key: i }))
    .filter(({ at }) => {
      if (!dates) return true;
      if (!calendar || !Number.isFinite(Date.parse(at))) return false;
      const day = calendar.format(Date.parse(at));
      return day >= dates.from && day <= dates.to;
    });
  return (
    <section className="hu-stack" data-testid="ssh-audit">
      <h2>连接审计</h2>
      {zone ? (
        <CalendarDateRangeField label="会话日期" timeZone={zone} value={dates} onChange={setDates} showLabel />
      ) : (
        <p role="status">时间暂不可用，请核对资料库时区。</p>
      )}
      <DataTable
        label="连接审计"
        rows={rows}
        rowKey={({ key }) => String(key)}
        rowTestId="ssh-audit-row"
        columns={[
          {
            id: "at",
            header: "时间",
            width: 170,
            format: "mono",
            cell: ({ at }) => formatVaultInstant(at, zone, { seconds: true }),
          },
          { id: "action", header: "动作", width: 140, cell: ({ action }) => action },
          {
            id: "host",
            header: "主机",
            width: 180,
            cell: ({ hostId }) => hosts.find(({ id }) => id === hostId)?.name ?? "—",
          },
          {
            id: "result",
            header: "结果",
            width: 220,
            cell: ({ result, detail }) => [result, detail].filter(Boolean).join(" · "),
          },
        ]}
      />
    </section>
  );
}

type SidebarTab = {
  id: string;
  hostId: string;
  file?: FileSession;
  quick?: QuickSession;
};
type HostSidebarProps = Omit<ComponentProps<typeof HostSidebar>, "tabs" | "status">;
type TabStripProps = ComponentProps<typeof TabStrip>;

interface SidebarChromeProps {
  sidebar: HostSidebarProps;
  tabs: readonly SidebarTab[];
  tabsId: string;
  activeTab: string | null;
  shells: readonly (Shell & { hostId: string })[] | undefined;
  connectionRead: { isPending: boolean; isError: boolean };
  connectedCount: number;
  onActivate: TabStripProps["onActivate"];
  onClose: NonNullable<TabStripProps["onClose"]>;
  closeImpact: NonNullable<TabStripProps["closeImpact"]>;
  onTransfers(): void;
}

/** Render the existing sidebar/tab elements directly; the module still owns
 * membership, session identity, close-impact reads and every actual action. */
export function renderSshSidebar({
  sidebar,
  tabs,
  tabsId,
  activeTab,
  shells,
  connectionRead,
  connectedCount,
  onActivate,
  onClose,
  closeImpact,
  onTransfers,
}: SidebarChromeProps): ReactNode {
  const { hosts, statuses, pending, settings } = sidebar;
  return (
    <HostSidebar
      {...sidebar}
      tabs={
        tabs.length > 0 && (
          <TabStrip
            label="已打开的连接"
            idBase={tabsId}
            tabTestId="ssh-session-tab"
            tabs={tabs.map((tab) => {
              const status = statuses.get(tab.hostId);
              return {
                id: tab.id,
                label: tab.quick
                  ? `临时 · ${tab.quick.endpoint}`
                  : tab.file
                    ? `文件 · ${tab.file.name}`
                    : (hosts.find(({ id }) => id === tab.hostId)?.name ?? tab.hostId),
                icon: tab.file ? (
                  <Folder size={13} aria-hidden />
                ) : (
                  <ConnectionDot tone={pending.has(tab.id) ? "busy" : connectionTone(status?.state)} />
                ),
                running:
                  !tab.quick &&
                  !tab.file &&
                  Boolean(
                    shells?.some(
                      ({ hostId, source, state }) =>
                        hostId === tab.hostId && source !== "external" && state === "running",
                    ),
                  ),
              };
            })}
            activeId={settings ? null : activeTab}
            onActivate={onActivate}
            onClose={onClose}
            closeImpact={closeImpact}
          />
        )
      }
      status={
        <footer className="ssh-module-status">
          <ConnectionDot tone={connectionRead.isError ? "off" : connectionRead.isPending ? "busy" : "on"} />
          <span>{connectionRead.isError ? "引擎不可用" : connectionRead.isPending ? "正在读取引擎" : "引擎就绪"}</span>
          <span>{connectedCount} 个连接</span>
          <Button variant="ghost" controlSize="compact" onClick={onTransfers}>
            传输中心
          </Button>
          <span className="ssh-status-hosts">{hosts.length} 台主机</span>
        </footer>
      }
    />
  );
}

interface SettingsFrameProps {
  page: Setting | undefined;
  current: Setting | undefined;
  pages: readonly Setting[];
  returnLabel: string;
  onReturn(): void;
  onSelect(page: Setting): void;
  content: ReactNode;
}

/** Only the existing frame and category controls; pane content and all
 * owner decisions stay at the call site, including the retained-inactive page. */
export function renderSshSettingsFrame({
  page,
  current,
  pages,
  returnLabel,
  onReturn,
  onSelect,
  content,
}: SettingsFrameProps): ReactNode {
  return (
    page && (
      <section hidden={!current} className="ssh-settings-view" data-section={page} aria-label="SSH 设置">
        <header>
          <h1>设置</h1>
          <Button icon={List} onClick={onReturn}>
            {returnLabel}
          </Button>
        </header>
        <nav aria-label="SSH 设置分类">
          {pages.map((item) => (
            <Button key={item} variant="ghost" aria-current={current === item} onClick={() => onSelect(item)}>
              {settingsLabels[item]}
            </Button>
          ))}
        </nav>
        <div className="ssh-settings-content">{content}</div>
      </section>
    )
  );
}
