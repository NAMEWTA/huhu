import { useEngine, useQueryClient } from "@huhu/workbench";
import { useLayoutEffect, useState } from "react";
import type { Book } from "../shared/books.js";
export { displayMoney } from "../shared/money.js";

export const currencies = ["CNY", "TWD", "USD", "JPY"];
export const bookVersion = (book: Book) => ({ bookId: book.id, expectedRevision: book.revision });
export const fieldValue = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export async function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("error", () => reject(new Error("无法读取文件")), { once: true });
    reader.addEventListener("load", () => resolve(String(reader.result).split(",")[1] ?? ""), { once: true });
    reader.readAsDataURL(file);
  });
}

export function downloadFile(fileName: string, content: Blob) {
  const url = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/**
 * 账本页面自己的容器宽度（与 ledger.css 的 ledger-page 容器同一个盒子）。`attach` 挂在页面里任意一个节点上，
 * 宽度不大于 `maxWidth` 时 `narrow` 为真。零宽度（尚未布局或被隐藏）保留上一次的答案。
 */
export function useNarrowContainer(maxWidth: number) {
  const [element, attach] = useState<HTMLElement | null>(null);
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const root = element?.closest<HTMLElement>(".ledger-content");
    if (!root) return;
    const apply = (width: number) => {
      if (width > 0) setNarrow(width <= maxWidth);
    };
    apply(root.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) apply(entry.contentRect.width);
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [element, maxWidth]);
  return { narrow, attach };
}

// 每次写入都会改变账本版本，包括使用它做并发检查的明细和偏好。
export function refreshBook(queries: ReturnType<typeof useQueryClient>, vaultId: string, input: unknown) {
  const bookId = (input as { bookId?: string } | undefined)?.bookId;
  return queries.invalidateQueries({
    predicate: ({ queryKey: [vault, name, params] }) =>
      vault === vaultId &&
      (name === "ledger.books.list" ||
        (!!bookId &&
          typeof name === "string" &&
          name.startsWith("ledger.") &&
          (params as { bookId?: string } | undefined)?.bookId === bookId)),
  });
}
export function useLedgerAction() {
  const engine = useEngine();
  const queries = useQueryClient();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  async function run<T>(capability: string, input: unknown, write = true, intentKey?: string): Promise<T | undefined> {
    setError(undefined);
    setWorking(true);
    try {
      const reply = await engine.call<T>(capability, input, {
        write,
        ...(intentKey && { intentKey, idempotencyKey: intentKey }),
      });
      if (write) await refreshBook(queries, engine.vaultId, input);
      return reply;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "账本操作失败");
      return undefined;
    } finally {
      setWorking(false);
    }
  }
  return { run, working, error, setError, clearError: () => setError(undefined) };
}
