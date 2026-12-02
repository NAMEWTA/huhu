/**
 * 图片目录与详情之间的交接：共享图片过渡需要「新界面里对应的那张图」，而新界面由框架异步提交（可能是另一个标签里的查看器）。
 * 发起方先 await 登记，新界面提交后用 announceImageArrival 报到；超时则当作没有对应图，过渡退化为普通交叉淡入。
 * 另有一个按文件身份（Vault + 路径 + 大小 + 修改时间）记住的小缓存：详情头图可以立刻用入口里已解码的同一张图，随后仍重新读取并以读取结果为准。
 */

const ARRIVAL_TIMEOUT_MS = 600;
const waiting = new Map<string, { resolve(image: HTMLImageElement | null): void; timer: ReturnType<typeof setTimeout> }>();

export const detailKey = (vaultId: string, path: string) => `detail:${vaultId}\u0000${path}`;
export const tileKey = (vaultId: string, path: string) => `tile:${vaultId}\u0000${path}`;

export function awaitImageArrival(key: string, timeoutMs = ARRIVAL_TIMEOUT_MS): Promise<HTMLImageElement | null> {
  waiting.get(key)?.resolve(null);
  return new Promise((resolve) => {
    const finish = (image: HTMLImageElement | null) => {
      const entry = waiting.get(key);
      if (entry?.resolve === finish) {
        clearTimeout(entry.timer);
        waiting.delete(key);
      }
      resolve(image);
    };
    waiting.set(key, { resolve: finish, timer: setTimeout(() => finish(null), timeoutMs) });
  });
}

/** 新界面提交后报到。返回 true 表示有人在等（即这次是用户从入口点进来的，调用方应当移交焦点）。 */
export function announceImageArrival(key: string, image: HTMLImageElement | null): boolean {
  const entry = waiting.get(key);
  if (!entry) return false;
  entry.resolve(image);
  return true;
}

const CACHE_LIMIT = 6;
const recent = new Map<string, string>();
const identity = (vaultId: string, path: string, size: number, mtimeMs: number) => `${vaultId}\u0000${path}\u0000${size}\u0000${mtimeMs}`;

export function rememberImage(vaultId: string, path: string, size: number, mtimeMs: number, src: string): void {
  const key = identity(vaultId, path, size, mtimeMs);
  recent.delete(key);
  recent.set(key, src);
  while (recent.size > CACHE_LIMIT) recent.delete(recent.keys().next().value!);
}

export function recallImage(vaultId: string, path: string, size: number, mtimeMs: number): string | undefined {
  return recent.get(identity(vaultId, path, size, mtimeMs));
}
