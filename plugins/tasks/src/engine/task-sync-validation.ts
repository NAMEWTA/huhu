import path from "node:path";
import { KINDS, TaskFrontmatterSchema } from "@huhu/contracts";
import { parseFrontmatter, parseTaskBody } from "@huhu/vault";
import { findCycle, indexDependencies, type TaskGraphNode } from "../shared/dependency-index.js";
import { taskGraphKey, withTaskGraphWrite } from "./task-dependencies.js";

export function taskSyncValidation(root: string) {
  const key = taskGraphKey(root);
  return {
    matches: (file: string) => path.posix.dirname(file) === KINDS.task.dir && file.endsWith(".md"),
    withWrite: <T>(write: () => Promise<T>) => withTaskGraphWrite(key, write),
    async validate(
      files: readonly { path: string; read: () => Promise<Uint8Array> }[],
    ): Promise<{ paths: string[]; reason: string } | undefined> {
      const nodes: (TaskGraphNode & { path: string })[] = [];
      const pathsById = new Map<string, string>();
      for (const file of files) {
        const fm = parseFrontmatter(Buffer.from(await file.read()).toString("utf8"));
        if (Object.hasOwn(fm.data, "startAt"))
          return { paths: [file.path], reason: "无法同步含已移除时间字段的任务文件" };
        const parsed = TaskFrontmatterSchema.safeParse(fm.data);
        if (fm.errors.length || !parsed.success) continue;
        const { huhu, title, status, due, folderId, order, prerequisiteIds } = parsed.data;
        const prior = pathsById.get(huhu.id);
        if (prior) return { paths: [prior, file.path], reason: `多个任务文件声明了同一个 ID（${huhu.id}）` };
        pathsById.set(huhu.id, file.path);
        const problem = parseTaskBody(fm.doc.body).problems.length ? "前置任务的文件结构有问题" : undefined;
        nodes.push({
          id: huhu.id,
          title,
          status,
          due,
          folderId,
          order,
          prerequisiteIds,
          path: file.path,
          ...(problem && { problem }),
        });
      }
      const graph = indexDependencies(nodes);
      for (const task of nodes) {
        for (const id of task.prerequisiteIds) {
          const before = graph.byId.get(id);
          if (!before || before.problem) {
            return {
              paths: before ? [task.path, before.path] : [task.path],
              reason: `任务「${task.title}」的前置不存在或无法读取（${id}）`,
            };
          }
        }
      }
      const cycle = findCycle(graph);
      if (cycle)
        return {
          paths: [...new Set(cycle.map((id) => pathsById.get(id)!))],
          reason: `任务依赖成环（${cycle.join(" → ")}）`,
        };
    },
  };
}
