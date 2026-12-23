import { type DialogPresentation, Button, Dialog } from "@huhu/ui";
import type { HostRouteImpact } from "../engine/route-edits.js";

export function hasSharedRouteImpact(impact: HostRouteImpact, targets: readonly { hostId: string }[]): boolean {
  return (
    impact.hosts.some(({ id }) => !targets.some(({ hostId }) => hostId === id)) ||
    impact.templates.length > 0 ||
    impact.rules.length > 0
  );
}

export function RouteImpactDialog({
  presentation,
  impact,
  title = "确认修改 SSH 路由",
  onClose,
  onConfirm,
}: { impact: Omit<HostRouteImpact, "revision">; title?: string; onClose(): void; onConfirm(): void } & {
  presentation?: DialogPresentation;
}) {
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button autoFocus onClick={onClose}>
            返回编辑
          </Button>
          <Button variant="primary" onClick={onConfirm}>
            确认修改
          </Button>
        </>
      }
    >
      <div className="hu-stack" data-testid="ssh-route-impact">
        <section>
          <h3>受影响的主机</h3>
          <ul>
            {impact.hosts.map(({ id, name, before, after }) => (
              <li key={id}>
                <strong>{name}</strong>
                <div>当前 · 服务端 → {before.join(" → ")}</div>
                <div>修改后 · 服务端 → {after.join(" → ")}</div>
              </li>
            ))}
          </ul>
        </section>
        {impact.templates.length > 0 && (
          <section>
            <h3>工作区模板</h3>
            <ul>
              {impact.templates.map((name, index) => (
                <li key={index}>{name}</li>
              ))}
            </ul>
          </section>
        )}
        {impact.rules.length > 0 && (
          <section>
            <h3>转发规则</h3>
            <ul>
              {impact.rules.map((name, index) => (
                <li key={index}>{name}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Dialog>
  );
}
