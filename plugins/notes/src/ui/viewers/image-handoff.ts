/**
 * 图片目录与详情之间的小缓存：按文件身份（Vault + 路径 + 大小 + 修改时间）记住最近读过的图，
 * 详情头图可以立刻用入口里已解码的同一张图，随后仍重新读取并以读取结果为准。
 * 共享过渡所需的「到达」交接在 @huhu/ui 的 awaitImageArrival / announceImageArrival。
 */

const CACHE_LIMIT = 6;
const recent = new Map<string, string>();
const identity = (vaultId: string, path: string, size: number, mtimeMs: number) =>
  `${vaultId}\u0000${path}\u0000${size}\u0000${mtimeMs}`;

export function rememberImage(vaultId: string, path: string, size: number, mtimeMs: number, src: string): void {
  const key = identity(vaultId, path, size, mtimeMs);
  recent.delete(key);
  recent.set(key, src);
  while (recent.size > CACHE_LIMIT) recent.delete(recent.keys().next().value!);
}

export function recallImage(vaultId: string, path: string, size: number, mtimeMs: number): string | undefined {
  return recent.get(identity(vaultId, path, size, mtimeMs));
}
