import type { VaultIndexSnapshot } from "@huhu/contracts";
import { useCallback, useRef } from "react";
import { scoreText } from "../command-palette/palette-model.js";
import { useCapability } from "../engine-client/react.js";
import { buildCandidates, type ResourceCandidate } from "./candidates.js";

/** 与 @huhu/editor 的 ReferenceCandidate 结构一致（workbench 不依赖 editor）。 */
export interface ReferenceCandidate {
  path: string;
  kind: "file" | "folder";
}

export interface ReferenceIndex {
  /** `@` 补全：按 scoreText 打分，文件写完整相对路径，文件夹以 / 结尾。 */
  search(query: string): ReferenceCandidate[];
  status: "loading" | "ready" | "unavailable";
  retry(): void;
  /** 双链目标是否存在于 Vault（文件按路径，文件夹按以 / 结尾的路径）。 */
  exists(target: string): boolean;
  /** 全部候选（文件 / 以 / 结尾的文件夹）：紧凑编辑器的 `[[` 候选与链接解析用 */
  pages: readonly { path: string }[];
}

const emptyEntries: VaultIndexSnapshot["entries"] = [];
const referenceLists = new WeakMap<
  VaultIndexSnapshot["entries"],
  { candidates: ResourceCandidate[]; known: Set<string> }
>();

// 查询缓存以新数组发布索引变化。正文、评论和其他编辑器可复用同一份排序与查找表。
function referenceList(entries: VaultIndexSnapshot["entries"]) {
  const existing = referenceLists.get(entries);
  if (existing) return existing;
  const candidates = buildCandidates(entries).map((candidate) =>
    candidate.kind === "folder" ? { ...candidate, path: candidate.path + "/" } : candidate,
  );
  const list = { candidates, known: new Set(candidates.map((candidate) => candidate.path)) };
  referenceLists.set(entries, list);
  return list;
}

/** 复用宿主已订阅的索引。清空或替换快照时，已挂载的编辑器也能即时看到新的候选。 */
export function useReferenceCandidates(entries: VaultIndexSnapshot["entries"] | undefined) {
  const { candidates, known } = referenceList(entries ?? emptyEntries);
  // 编辑器的补全扩展只在文档创建时装载一次：search 必须是稳定的函数，读取最新的候选（否则目录树加载完成前打开的编辑器永远补全不出东西）
  const latest = useRef(candidates);
  latest.current = candidates;
  const search = useCallback((query: string): ReferenceCandidate[] => {
    const all = latest.current;
    const q = query.trim();
    const ranked = q
      ? all
          .map((c) => ({ c, s: scoreText(q, c.path) }))
          .filter((x) => x.s >= 0)
          .sort((a, b) => b.s - a.s || a.c.path.localeCompare(b.c.path))
          .map((x) => x.c)
      : all.toSorted((a, b) => (b.mtimeMs ?? 0) - (a.mtimeMs ?? 0)).slice(0, 20);
    return ranked.slice(0, 30).map((c) => ({ path: c.path, kind: c.kind }));
  }, []);
  const exists = useCallback(
    (target: string) => known.has(target.replace(/#.*$/, "")) || known.has(`${target.replace(/#.*$/, "")}/`),
    [known],
  );
  return { search, exists, pages: candidates };
}

/** 未持有目录快照的入口自行订阅，保留加载状态与手动重试。 */
export function useReferenceIndex(): ReferenceIndex {
  const tree = useCapability<VaultIndexSnapshot>("vault.indexSnapshot");
  const refs = useReferenceCandidates(tree.data?.entries);
  const refetch = tree.refetch;
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);
  return {
    ...refs,
    status: tree.isError ? "unavailable" : !tree.data || tree.isFetching ? "loading" : "ready",
    retry,
  };
}
