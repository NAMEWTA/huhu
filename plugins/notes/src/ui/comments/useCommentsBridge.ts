import { commentRoutes, notifyCommentsChanged, type HostRoutes } from "@huhu/editor/rich";
import { useEngine, useEngineEvents } from "@huhu/workbench";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { documentSessions } from "../documents/useDocumentSession.js";
import { createCommentsPort, docNameOf, pathOfDocName } from "./commentAdapter.js";

/**
 * 批注在渲染进程里的宿主侧：能力端口 + hostFetch 路由 + 事件同步。
 * 只在已加载编辑器闭包的懒加载入口里使用（编辑面 / 批注页），不进首屏。
 */
export function useCommentsBridge(opts: { paths: readonly string[]; flush(): Promise<boolean> }): {
  commentRoutes: HostRoutes;
  listPaths(): readonly string[];
} {
  const engine = useEngine();
  // 路由跨渲染复用，挂起的新界面尚未接管当前文档的路径和保存回调。
  const committed = useRef(opts);
  useLayoutEffect(() => {
    committed.current = opts;
  }, [opts]);

  const listPaths = useCallback(() => committed.current.paths, []);
  const routes = useMemo<HostRoutes>(() => {
    const port = createCommentsPort((capability, input, o) => engine.call(capability, input, o));
    return commentRoutes({
      port,
      pathOf: (docName) => pathOfDocName(docName, listPaths()),
      docNameOf,
      // 引擎在“已保存的文本”上解析引用文字：先落盘；落盘失败（如冲突）就不创建，避免批注对应错误的版本（D05）
      selectionRevision: (path) => {
        const session = documentSessions.get(engine.vaultId, path);
        if (!session) return;
        const { dirtyRevision, baseVersion, loaded } = session.getSnapshot();
        if (loaded) return { ...session.id, revision: dirtyRevision, sourceVersion: baseVersion };
      },
      flush: async (_docName, path) => {
        const saved = await (path
          ? documentSessions.get(engine.vaultId, path)?.flush({ untilClean: true })
          : committed.current.flush());
        if (!saved) throw new Error("文档还没有保存成功（可能有冲突），先处理后再添加批注");
      },
    });
  }, [engine, listPaths]);

  // 批注数据变化（本机或其它入口创建 / 回复 / 解决 / 保存后重定位）→ 让 OK 的 store 重新拉取
  useEngineEvents((e) => {
    if (e.type === "entity.changed" && (e.payload as { kind?: string }).kind === "comment")
      notifyCommentsChanged(engine.vaultId);
  });
  return { commentRoutes: routes, listPaths };
}
