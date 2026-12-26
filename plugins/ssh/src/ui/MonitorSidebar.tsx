import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  ActionMenuButton,
  type ActionMenuEntry,
  DialogPresence,
  Button,
  Dialog,
  Segmented,
  controlMotion,
} from "@huhu/ui";
import { Activity, Cpu, HardDrive, MemoryStick } from "lucide-react";
import { useWorkbenchTimeZone, host as desktopHost, useCapability, useEngine } from "@huhu/workbench";
import { useEffect, useState } from "react";
import {
  SESSION_INTERVALS,
  SessionInterval,
  type MonitorHost,
  type MonitorSession,
  type MonitorSessionChange,
} from "../shared/monitoring.js";
import type { z } from "zod";
import type { SshToolWindowHost } from "../shared/tool-window.js";
import { MonitorTools } from "./MonitorTools.js";

const phase: Record<MonitorHost["state"], string> = {
  connecting: "正在连接",
  trust: "等待核对主机指纹",
  sampling: "等待样本",
  running: "正在采样",
  paused: "已暂停",
  stopped: "已停止",
  disconnected: "原连接已关闭",
  unsupported: "当前系统不支持",
  denied: "读取权限不足",
  failed: "监控失败",
  missing: "主机已移除",
};

export function useMonitorVisibility() {
  const [visible, setVisible] = useState(() => typeof document === "undefined" || !document.hidden);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

export function useMonitorPoll(enabled: boolean, refresh: () => Promise<unknown>) {
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 1000);
    return () => clearInterval(timer);
  }, [enabled, refresh]);
}

const size = (value: number) =>
  value >= 1024 ** 3 ? `${(value / 1024 ** 3).toFixed(1)} GiB` : `${(value / 1024 ** 2).toFixed(1)} MiB`;
export function MonitorMetrics({
  host,
  details = true,
  status = true,
}: {
  host: MonitorHost;
  details?: boolean;
  status?: boolean;
}) {
  const { zone } = useWorkbenchTimeZone();
  const time = (at: number) => formatVaultInstant(at, zone, { seconds: true });
  const sample = host.latest?.sample;
  const unknown = "暂无样本";
  return (
    <div className="hu-stack" data-testid="ssh-monitor-metrics">
      {status && (
        <p role="status">
          {phase[host.state]}
          {host.platform ? ` · ${host.platform === "linux" ? "Linux" : "Windows"}` : ""}
        </p>
      )}
      {host.message && <p role={host.state === "disconnected" ? "status" : "alert"}>{host.message}</p>}
      {host.interval !== undefined && (
        <p>
          共享周期 {host.interval} 秒 · {host.subscribers} 个订阅
        </p>
      )}
      {host.latest && (
        <p>
          最近样本 <time dateTime={new Date(host.latest.at).toISOString()}>{time(host.latest.at)}</time>
        </p>
      )}
      {sample && (
        <dl className="ssh-key-details">
          <dt>CPU</dt>
          <dd>{sample.cpu === undefined ? unknown : `${sample.cpu.toFixed(1)}%`}</dd>
          <dt>内存</dt>
          <dd>
            {sample.memory
              ? `${size(sample.memory.total - sample.memory.available)} / ${size(sample.memory.total)}`
              : unknown}
          </dd>
          {details && (
            <>
              <dt>磁盘</dt>
              <dd>
                {sample.disk
                  ? `${sample.disk.mount} · ${size(sample.disk.available)} 可用 / ${size(sample.disk.total)}`
                  : unknown}
              </dd>
              <dt>网络</dt>
              <dd>
                {sample.network ? `接收 ${rate(sample.network.received)} · 发送 ${rate(sample.network.sent)}` : unknown}
              </dd>
              <dt>负载</dt>
              <dd>{sample.load ?? (host.platform === "windows" ? "本采样器未提供" : unknown)}</dd>
              <dt>运行时长</dt>
              <dd>{sample.uptimeSec === undefined ? unknown : uptime(sample.uptimeSec)}</dd>
            </>
          )}
        </dl>
      )}
      {details && host.platform === "linux" && sample && (
        <section className="ssh-monitor-section">
          <h4>CPU 核心与网络接口</h4>
          <dl className="ssh-key-details">
            <dt>每核 CPU</dt>
            <dd>
              {sample.cores?.map(({ index, percent }) => `CPU ${index} · ${percent.toFixed(1)}%`).join(" / ") ||
                unknown}
            </dd>
            <dt>网卡吞吐</dt>
            <dd>
              {sample.interfaces?.length ? (
                <ul>
                  {sample.interfaces.map(({ name, received, sent }) => (
                    <li key={name}>
                      {name} · 接收 {rate(received)} · 发送 {rate(sent)}
                    </li>
                  ))}
                </ul>
              ) : (
                unknown
              )}
            </dd>
          </dl>
        </section>
      )}
      {details && host.history.length > 0 && (
        <section className="ssh-monitor-section">
          <h4>样本历史</h4>
          <div className="ssh-monitor-history" role="region" aria-label="样本历史" tabIndex={0}>
            <table>
              <caption className="ssh-visually-hidden">当前连接的采样与空隙</caption>
              <thead>
                <tr>
                  <th scope="col">时间</th>
                  <th scope="col">CPU</th>
                  <th scope="col">内存</th>
                </tr>
              </thead>
              <tbody>
                {host.history
                  .slice()
                  .reverse()
                  .map(({ at, sample }, index) => (
                    <tr key={`${at}-${index}`}>
                      <th scope="row">{time(at)}</th>
                      {sample ? (
                        <>
                          <td>{sample.cpu === undefined ? "—" : `${sample.cpu.toFixed(1)}%`}</td>
                          <td>{sample.memory ? size(sample.memory.total - sample.memory.available) : "—"}</td>
                        </>
                      ) : (
                        <td colSpan={2}>采样空隙</td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

const rate = (value: number) =>
  value < 1024
    ? `${Math.round(value)} 字节/秒`
    : value < 1024 ** 2
      ? `${(value / 1024).toFixed(1)} KiB/秒`
      : `${size(value)}/秒`;
function uptime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (!minutes) return `${Math.floor(seconds)} 秒`;
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes} 分钟`;
  const days = Math.floor(hours / 24);
  return days ? `${days} 天 ${hours % 24} 小时` : `${hours} 小时 ${minutes % 60} 分钟`;
}
const SERIES_POINTS = 12;

/** 取最近若干个有样本的历史点，换算成 0–100 的柱高；全为空时没有曲线。 */
function series(
  host: MonitorHost,
  pick: (sample: NonNullable<NonNullable<MonitorHost["latest"]>["sample"]>) => number | undefined,
): number[] {
  const values = host.history
    .flatMap(({ sample }) => (sample ? [pick(sample)] : []))
    .filter((value): value is number => value !== undefined);
  const recent = values.slice(-SERIES_POINTS);
  const top = Math.max(...recent, 1);
  return recent.map((value) => Math.max(2, Math.round((value / top) * 100)));
}

/** 紧凑指标卡（CPU / 内存 / 磁盘 / 网络）：当前读数 + 最近样本的小柱图。 */
function MonitorCards({ host }: { host: MonitorHost }) {
  const sample = host.latest?.sample;
  const cards = [
    {
      name: "CPU",
      icon: Cpu,
      value: sample?.cpu === undefined ? "—" : `${sample.cpu.toFixed(1)}%`,
      points: series(host, (value) => value.cpu),
    },
    {
      name: "内存",
      icon: MemoryStick,
      value: sample?.memory
        ? `${size(sample.memory.total - sample.memory.available)} / ${size(sample.memory.total)}`
        : "—",
      points: series(host, (value) =>
        value.memory ? ((value.memory.total - value.memory.available) / value.memory.total) * 100 : undefined,
      ),
    },
    {
      name: "磁盘",
      icon: HardDrive,
      value: sample?.disk
        ? `${Math.round(((sample.disk.total - sample.disk.available) / sample.disk.total) * 100)}%`
        : "—",
      points: series(host, (value) =>
        value.disk ? ((value.disk.total - value.disk.available) / value.disk.total) * 100 : undefined,
      ),
    },
    {
      name: "网络",
      icon: Activity,
      value: sample?.network ? `↓${rate(sample.network.received)} ↑${rate(sample.network.sent)}` : "—",
      points: series(host, (value) => (value.network ? value.network.received + value.network.sent : undefined)),
    },
  ];
  return (
    <div className="ssh-monitor-cards">
      {cards.map(({ name, icon: Icon, value, points }) => (
        <article key={name} className="ssh-monitor-card" aria-label={name}>
          <p className="ssh-monitor-card-name">
            <Icon size={14} aria-hidden /> {name}
          </p>
          <strong>{value}</strong>
          <div className="ssh-monitor-bars" aria-hidden="true">
            {points.map((point, index) => (
              <i key={index} className={controlMotion.transform} style={{ transform: `scaleY(${point / 100})` }} />
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}

/** 运行布局里的监控侧栏可左右停靠并关闭；连接抽屉的监控页签是固定页签，不提供这两项。 */
type SidebarProps = {
  hostId: string;
  shellId: string;
  name: string;
  shown: boolean;
  dock?: "left" | "right";
  onDock?(value: "left" | "right"): void;
  onClose?(): void;
};

export function MonitorSidebar(props: SidebarProps) {
  if (desktopHost()) return <ActiveMonitorSidebar {...props} />;
  return (
    <aside className="ssh-monitor-side hu-stack" data-testid="ssh-monitor-sidebar" aria-label="活动分栏监控">
      <h3>{props.name} · 监控</h3>
      <p>请在桌面应用中打开分栏监控和服务器工具。此浏览器可查看已启动的监控面板。</p>
      {props.onClose && <Button onClick={props.onClose}>关闭监控</Button>}
    </aside>
  );
}

function ActiveMonitorSidebar({ hostId, shellId, name, shown, dock, onDock, onClose }: SidebarProps) {
  const engine = useEngine();
  const active = useMonitorVisibility() && shown;
  const [session, setSession] = useState<MonitorSession>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tools, showTools] = useState(false);
  const [sudo, setSudo] = useState(false);
  const [detail, setDetail] = useState(false);
  const toolHost = (globalThis as { huhuHost?: SshToolWindowHost }).huhuHost;
  const reading = useCapability<MonitorSession>(
    "ssh.monitor.session.get",
    { id: session?.id ?? "" },
    { enabled: Boolean(session && active) },
  );
  useMonitorPoll(Boolean(session && active), reading.refetch);
  useEffect(() => {
    let cancelled = false;
    let id: string | undefined;
    const close = (value: string) =>
      void engine
        .call("ssh.monitor.session.change", { id: value, action: "close" }, { write: true })
        .catch(() => undefined);
    void engine
      .call<MonitorSession>("ssh.monitor.session.open", { hostId, shellId, interval: 2, sudo }, { write: true })
      .then(
        (result) => {
          id = result.id;
          if (cancelled) close(id);
          else setSession(result);
        },
        (cause: unknown) => {
          if (!cancelled) setError(cause instanceof Error ? cause.message : "无法打开分栏监控");
        },
      );
    return () => {
      cancelled = true;
      if (id) close(id);
    };
  }, [engine, hostId, shellId, sudo]);
  const current = reading.data ?? session;
  async function change(
    action:
      | Omit<z.infer<typeof MonitorSessionChange>, "id">
      | { action: "interval"; interval: z.infer<typeof SessionInterval> },
  ) {
    if (!session || busy) return;
    setBusy(true);
    setError("");
    try {
      await engine.call("ssh.monitor.session.change", { ...action, id: session.id }, { write: true });
      await reading.refetch();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法更新分栏监控");
    } finally {
      setBusy(false);
    }
  }
  const disconnected = current?.host.state === "disconnected";
  const entries: ActionMenuEntry[] = [
    ...(onDock
      ? ([
          { label: "停靠在左侧", checked: dock === "left", run: () => onDock("left") },
          { label: "停靠在右侧", checked: dock === "right", run: () => onDock("right") },
          "separator",
        ] as ActionMenuEntry[])
      : []),
    current?.host.state === "paused"
      ? { label: "继续", disabled: busy, run: () => void change({ action: "continue" }) }
      : { label: "暂停", disabled: busy || !current || disconnected, run: () => void change({ action: "pause" }) },
    ...(current && ["denied", "unsupported", "failed"].includes(current.host.state)
      ? [{ label: "重试", disabled: busy, run: () => void change({ action: "retry" }) }]
      : []),
    {
      label: "监控 sudo",
      checked: sudo,
      disabled: !current || busy || disconnected,
      run: () => {
        setSession(undefined);
        setError("");
        setSudo(!sudo);
      },
    },
    "separator",
    ...(disconnected ? [] : [{ label: "服务器工具", run: () => showTools(true) }]),
    ...(toolHost?.openSshToolWindow && !disconnected
      ? [
          {
            label: "在新窗口打开服务器工具",
            run: () =>
              void toolHost
                .openSshToolWindow?.({ vaultId: engine.vaultId, hostId, shellId, name })
                .catch((cause: unknown) => {
                  setError(cause instanceof Error ? cause.message : "无法打开服务器工具窗口");
                }),
          },
        ]
      : []),
    ...(onClose ? (["separator", { label: "关闭监控", run: onClose }] as ActionMenuEntry[]) : []),
  ];
  return (
    <aside className="ssh-monitor-side ssh-panel-stack" data-testid="ssh-monitor-sidebar" aria-label="活动分栏监控">
      <header className="ssh-panel-head">
        <h3>{name} · 监控</h3>
        <ActionMenuButton label="监控操作" entries={entries} />
      </header>
      <Segmented<string>
        label="采样周期"
        value={String(current?.interval ?? 2)}
        options={SESSION_INTERVALS.map((seconds) => ({ value: String(seconds), label: `${seconds} 秒` }))}
        onChange={(value) => {
          if (!current || busy) return;
          void change({ action: "interval", interval: SessionInterval.parse(Number(value)) });
        }}
      />
      {(error || reading.error) && <p role="alert">{error || reading.error?.message}</p>}
      {current && (
        <>
          <p role="status" className="ssh-monitor-state">
            {phase[current.host.state]}
            {current.host.platform ? ` · ${current.host.platform === "linux" ? "Linux" : "Windows"}` : ""}
          </p>
          <MonitorCards host={current.host} />
          <div>
            <Button variant="ghost" onClick={() => setDetail(true)}>
              详细采样
            </Button>
          </div>
        </>
      )}
      <DialogPresence>
        {(presentation) =>
          detail &&
          current && (
            <Dialog {...presentation} wide title={`详细采样 · ${name}`} onClose={() => setDetail(false)}>
              <MonitorMetrics host={current.host} status={false} />
            </Dialog>
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          tools && (
            <MonitorTools
              presentation={presentation}
              hostId={hostId}
              shellId={shellId}
              name={name}
              onClose={() => showTools(false)}
            />
          )
        }
      </DialogPresence>
    </aside>
  );
}
