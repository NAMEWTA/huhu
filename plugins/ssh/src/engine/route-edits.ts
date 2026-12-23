import { CapabilityIntentKeySchema, errors } from "@huhu/contracts";
import { z } from "zod";
import { HostRevision, OwnedHostId, SshRouteRevision, type HostDefinition } from "./auth-profile.js";
import { maxRouteEditTargets, validateConfiguredRoutes } from "../shared/route.js";
import { RouteBinding } from "./public-resources.js";

export { maxRouteEditTargets };

export const EditHostRoutes = z.strictObject({
  targets: z
    .array(HostRevision)
    .min(1)
    .max(maxRouteEditTargets)
    .refine((targets) => new Set(targets.map(({ hostId }) => hostId)).size === targets.length, "批量路由目标不能重复"),
  change: z.discriminatedUnion("action", [
    z.strictObject({ action: z.literal("associate"), jumpHostId: OwnedHostId, ifExists: z.enum(["skip", "replace"]) }),
    z.strictObject({ action: z.literal("setEnabled"), enabled: z.boolean() }),
    z.strictObject({
      action: z.literal("setJump"),
      jumpHostId: OwnedHostId.nullable(),
      enabled: z.boolean().optional(),
    }),
  ]),
  previewRevision: SshRouteRevision.optional(),
});
export type EditHostRoutes = z.infer<typeof EditHostRoutes>;
export const EditOwnedRoutes = EditHostRoutes.extend({
  intentKey: CapabilityIntentKeySchema,
  bindings: z
    .array(RouteBinding)
    .min(1)
    .max(2 * maxRouteEditTargets),
});

export const HostRouteEditResult = z.strictObject({ updated: z.array(OwnedHostId), skipped: z.array(OwnedHostId) });
export type HostRouteEditResult = z.infer<typeof HostRouteEditResult>;

export const HostRouteImpact = z.strictObject({
  revision: SshRouteRevision,
  hosts: z.array(
    z.strictObject({ id: OwnedHostId, name: z.string(), before: z.array(z.string()), after: z.array(z.string()) }),
  ),
  templates: z.array(z.string()),
  rules: z.array(z.string()),
});
export type HostRouteImpact = z.infer<typeof HostRouteImpact>;

export function planRouteEdits(graph: ReadonlyMap<string, HostDefinition>, { targets, change }: EditHostRoutes) {
  const next = new Map<string, HostDefinition>();
  if ("jumpHostId" in change && change.jumpHostId !== null && !graph.has(change.jumpHostId))
    throw errors.notFound("所选 SSH 跳板不存在");
  for (const { hostId } of targets) {
    const host = graph.get(hostId);
    if (!host) throw errors.notFound("SSH 主机不存在");
    const directJump = host.jumpHostIds[0];
    if (change.action === "setEnabled") {
      if (!directJump) throw errors.invalidInput(`「${host.name}」尚未设置跳板，无法启停路由`);
      if (change.enabled === !host.routeDisabled) continue;
      const { routeDisabled: _disabled, ...definition } = host;
      next.set(hostId, change.enabled ? definition : { ...definition, routeDisabled: true });
    } else {
      const jump = change.jumpHostId ?? undefined;
      if (jump === hostId) throw errors.invalidInput(`「${host.name}」不能用自身作为跳板`);
      const enabled = change.action === "setJump" ? change.enabled : undefined;
      if (
        (jump === directJump && (enabled === undefined || enabled === !host.routeDisabled)) ||
        (directJump && change.action === "associate" && change.ifExists === "skip")
      )
        continue;
      const { viaShell: _transport, routeDisabled, ...definition } = host;
      const disabled = enabled === undefined ? routeDisabled : !enabled;
      next.set(hostId, {
        ...definition,
        jumpHostIds: jump ? [jump] : [],
        ...(jump && disabled && { routeDisabled: true }),
        ...(jump === directJump && _transport && { viaShell: _transport }),
      });
    }
  }
  const proposed = new Map([...graph, ...next]);
  validateConfiguredRoutes(new Map([...proposed].map(([id, host]) => [id, { ...host, id }])), new Set(next.keys()));
  return { next, proposed };
}
