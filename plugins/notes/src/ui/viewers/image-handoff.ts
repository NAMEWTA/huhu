import type { EngineClient } from "@huhu/workbench";

/**
 * 图片目录与详情之间的小缓存：只在同一实际 EngineClient 内，
 * 按文件身份（Vault + 路径 + 大小 + 修改时间）记住最近读过的图。
 * 同一连接的详情头图可立刻用已解码的缩略图，随后仍重新读取并以结果为准。
 * 换连接即使目录和元信息完全相同，也必须等待本连接的读取。
 */

const CACHE_LIMIT = 6;
// Only the weak map knows the client object. The globally bounded cache keys
// contain a local scope number, not a strong reference to an old client.
const clients = new WeakMap<EngineClient, number>();
let nextClientScope = 0;
const recent = new Map<string, string>();
const identity = (scope: number, vaultId: string, path: string, size: number, mtimeMs: number) =>
  `${scope}\u0000${vaultId}\u0000${path}\u0000${size}\u0000${mtimeMs}`;

export function rememberImage(client: EngineClient, path: string, size: number, mtimeMs: number, src: string): void {
  let scope = clients.get(client);
  if (scope === undefined) {
    scope = ++nextClientScope;
    clients.set(client, scope);
  }
  const key = identity(scope, client.vaultId, path, size, mtimeMs);
  recent.delete(key);
  recent.set(key, src);
  while (recent.size > CACHE_LIMIT) recent.delete(recent.keys().next().value!);
}

export function recallImage(client: EngineClient, path: string, size: number, mtimeMs: number): string | undefined {
  const scope = clients.get(client);
  return scope === undefined ? undefined : recent.get(identity(scope, client.vaultId, path, size, mtimeMs));
}
