import { errors } from "@huhu/contracts";
import type { SshHostProfile } from "./auth-profile.js";
import { validateConfiguredRoutes } from "../shared/route.js";

export function validateHost<T extends SshHostProfile>(
  input: T,
  id: string,
  all: (Pick<SshHostProfile, "jumpHostIds"> & { id: string })[],
): T {
  if (!input.name.trim()) throw errors.invalidInput("显示名称必填");
  if (!input.host.trim() || /[\s/\\]/.test(input.host)) throw errors.invalidInput("主机名不能含空格或路径");
  if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535)
    throw errors.invalidInput("端口范围 1–65535");
  if (!input.user.trim()) throw errors.invalidInput("用户名必填");
  if (input.connectTimeoutSec !== undefined && (input.connectTimeoutSec < 1 || input.connectTimeoutSec > 300))
    throw errors.invalidInput("连接超时 1–300 秒");
  if (input.routeDisabled && input.jumpHostIds.length === 0)
    throw errors.invalidInput("只有已设置跳板的主机可以停用路由");
  if (input.viaShell && input.jumpHostIds.length === 0) throw errors.invalidInput("ViaShell 需要配置直接跳板");
  const graph = new Map(all.map((host) => [host.id, host]));
  graph.set(id, { id, jumpHostIds: input.jumpHostIds });
  validateConfiguredRoutes(graph, new Set([id]));
  return { ...input, name: input.name.trim(), host: input.host.trim(), user: input.user.trim() };
}
