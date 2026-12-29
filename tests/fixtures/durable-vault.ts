import { rm } from "node:fs/promises";

// Real Engine starts and multi-file commits can outlast Vitest's 5s default on Windows.
export const durableIO = process.platform === "win32" ? { timeout: 20_000 } : {};
// The preview fills both task lists past their limits and delivery can import a whole Vault.
export const bulkWrites = process.platform === "win32" ? { timeout: 40_000 } : {};

// Let pending watcher closes run between attempts to release Windows directory handles.
export async function removeTestVaults(roots: readonly string[]) {
  const results = await Promise.allSettled(
    roots.map((root) => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })),
  );
  const failures = results.flatMap((result) => (result.status === "rejected" ? [result.reason] : []));
  if (failures.length) throw new AggregateError(failures, "测试资料库清理未完成");
}
