import { HuhuError } from "@huhu/contracts";

/** Largest host batch one route edit may change; shared by the editor UI and the Engine schema. */
export const maxRouteEditTargets = 100;
export const maxRouteHops = 4;

type RouteNode = { id: string; jumpHostIds: string[]; routeDisabled?: true | undefined };

export function directJumpIds(host: Pick<RouteNode, "jumpHostIds" | "routeDisabled">): readonly string[] {
  return host.routeDisabled ? [] : host.jumpHostIds;
}

export function routeForHost<T extends RouteNode>(hosts: Pick<ReadonlyMap<string, T>, "get">, hostId: string): T[] {
  const chain: T[] = [];
  const visiting = new Set<string>();
  let id: string | undefined = hostId;
  while (id !== undefined) {
    const path = [...visiting, id];
    const invalid = (message: string) =>
      new HuhuError("INVALID_INPUT", `${message}（${path.join(" → ")}）`, { details: { path } });
    if (visiting.has(id)) throw invalid("SSH 跳板链不能形成循环");
    const host = hosts.get(id);
    if (!host) throw new HuhuError("NOT_FOUND", `SSH 主机或跳板已移除（${path.join(" → ")}）`, { details: { path } });
    const jumps = directJumpIds(host);
    if (jumps.length > 1) throw invalid("每台 SSH 主机只允许一个直接跳板");
    if (chain.length >= maxRouteHops) throw invalid(`SSH 路由最多 ${maxRouteHops} 个节点`);
    visiting.add(id);
    chain.push(host);
    id = jumps[0];
  }
  return chain.reverse();
}

export function validateConfiguredRoutes(hosts: ReadonlyMap<string, RouteNode>, changed: ReadonlySet<string>) {
  const affected = new Set(changed);
  for (let added = true; added;) {
    added = false;
    for (const [id, host] of hosts) {
      if (affected.has(id) || !host.jumpHostIds.some((jump) => affected.has(jump))) continue;
      affected.add(id);
      added = true;
    }
  }
  const configured = {
    get: (id: string) => {
      const host = hosts.get(id);
      return host && { id, jumpHostIds: host.jumpHostIds };
    },
  };
  for (const id of affected) routeForHost(configured, id);
}
