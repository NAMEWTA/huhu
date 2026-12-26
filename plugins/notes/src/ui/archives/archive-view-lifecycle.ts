import { refreshNoteReads } from "../note-read-models.js";
import { useEngine, useQueryClient } from "@huhu/workbench";
import { useEffect } from "react";

/** 档案写操作的公共外壳：调用能力、刷新档案与关联文件列表、把错误交给调用方显示。 */
export function useArchiveCall() {
  const engine = useEngine();
  const qc = useQueryClient();
  return async <T>(capability: string, input: unknown, signal?: AbortSignal): Promise<T> => {
    const r = await engine.call<T>(capability, input, { write: true, ...(signal && { signal }) });
    await refreshNoteReads(qc, engine.vaultId, "archives");
    return r;
  };
}
export const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** 打开窗口或重新聚焦时重新读取（空文件夹不进索引，命令行新建的目录靠这里发现）。 */
export function useRefetchOnFocus(refetch: () => unknown): void {
  useEffect(() => {
    const on = () => void refetch();
    window.addEventListener("focus", on);
    return () => window.removeEventListener("focus", on);
  }, [refetch]);
}

export type ArchiveDeletion = { path: string; expectedVersion: string };
