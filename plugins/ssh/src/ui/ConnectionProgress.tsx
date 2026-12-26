import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Disclosure, Badge } from "@huhu/ui";
import { useWorkbenchTimeZone } from "@huhu/workbench";
import type { ReactNode } from "react";
import type { ConnectionHop, ConnectionStatus } from "../shared/trust.js";
import { hostEndpoint } from "./HostKeyDialog.js";
import { ConnectionDot } from "./HostSidebar.js";
import { resolveRoute } from "./HostOverview.js";
import type { Host } from "./host-record.js";
const routeStages: Record<ConnectionHop["stage"], string> = {
  dialing: "拨号",
  trust: "核对指纹",
  authenticating: "认证中",
  answering: "等待回答",
  forwarding: "打开跳板连接",
  proxy: "建立首段出站代理",
  connected: "已就绪",
  failed: "失败",
};

/** 主动取消与认证失败、端口不通都以 failed 状态到达：取消只在消息里体现，拒绝主机指纹仍按安全警告呈现。 */
export const connectionCancelled = (status: ConnectionStatus | undefined) =>
  status?.state === "failed" && status.message.includes("已取消") && !status.message.includes("拒绝");

export function ConnectionProgress({
  host,
  hosts,
  status,
  pending,
  actions,
}: {
  host: Host;
  hosts: readonly Host[];
  status: ConnectionStatus | undefined;
  pending: boolean;
  actions: ReactNode;
}) {
  const { zone } = useWorkbenchTimeZone();
  const { chain, error: routeError } = resolveRoute(hosts, host.id);
  const established = new Map(status?.route?.map((hop) => [hop.id, hop]));
  const display = chain.length ? chain : [host];
  const log = (status?.route ?? [])
    .flatMap((hop, index) => hop.timeline.map(({ at, stage }) => ({ at, stage, index })))
    .sort((a, b) => a.at.localeCompare(b.at));
  const cancelled = connectionCancelled(status);
  const failed = !cancelled && (status?.state === "failed" || status?.state === "key-changed" || Boolean(routeError));
  const failure = status?.state === "failed" ? status.message : routeError;
  return (
    <div className="ssh-progress">
      <section className="hu-card ssh-progress-card" data-testid="ssh-connection-progress">
        <header className="ssh-card-heading">
          <div>
            <h2>
              {pending
                ? "正在连接"
                : cancelled
                  ? "已取消"
                  : failure || status?.state === "key-changed"
                    ? "连接失败"
                    : "已断开"}{" "}
              · {host.name}
            </h2>
            <p className="muted">服务端 → {display.map(({ name }) => name).join(" → ")}</p>
          </div>
          <div className="ssh-workspace-controls">{actions}</div>
        </header>
        <ol className="ssh-progress-hops" aria-label="逐跳进度">
          {display.map((item, index) => {
            const hop = established.get(item.id);
            return (
              <li key={item.id}>
                <ConnectionDot
                  tone={
                    hop?.stage === "connected"
                      ? "on"
                      : hop?.stage === "failed"
                        ? cancelled
                          ? "idle"
                          : "off"
                        : hop
                          ? "busy"
                          : "idle"
                  }
                />
                <div>
                  <strong>{item.name}</strong>{" "}
                  <code>
                    {item.user}@{hostEndpoint(item)}
                  </code>
                  <div>{hop ? (cancelled && hop.stage === "failed" ? "已取消" : routeStages[hop.stage]) : "等待"}</div>
                </div>
                <Badge>{item.id === host.id ? "目标" : `第 ${index + 1} 跳`}</Badge>
              </li>
            );
          })}
        </ol>
        {failure && (
          <p role={cancelled ? "status" : "alert"} className={cancelled ? "hu-callout" : "hu-callout danger"}>
            {status?.state === "failed" && status.server && `第 ${(status.hop ?? 0) + 1} 跳 · ${status.server.name} · `}
            {failure}
          </p>
        )}
        {status?.state === "key-changed" && (
          <div className="hu-callout danger" role="alert">
            <p>
              第 {status.prompt.hop + 1} 跳 · {status.prompt.server.name} 的主机指纹发生变化
            </p>
            {status.prompt.recorded.map((fingerprint) => (
              <p key={fingerprint}>
                原指纹 <code>{fingerprint}</code>
              </p>
            ))}
            <p>
              新指纹 <code>{status.prompt.fingerprint}</code>
            </p>
          </div>
        )}
        <Disclosure key={failed ? "failed" : "progress"} label="连接日志" count={log.length} defaultOpen={failed}>
          <ol className="ssh-connection-log">
            {log.map(({ at, stage, index }, row) => (
              <li key={row}>
                <time dateTime={at}>{formatVaultInstant(at, zone, { seconds: true })}</time> 第 {index + 1} 跳 ·{" "}
                {cancelled && stage === "failed" ? "已取消" : routeStages[stage]}
              </li>
            ))}
          </ol>
        </Disclosure>
      </section>
    </div>
  );
}
