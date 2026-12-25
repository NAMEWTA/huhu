// 评论宿主入口（S4）：把 vendor 的 OK 评论 UI（面板、线程卡；选区入口 / 高亮 / 边距轨已在 TiptapEditor 内）接到 Huhu 的 `comments.*`。
// 能力经 CommentsPort 注入（packages/editor 不依赖业务模块）；路由见 host/routes/comments.ts。
import { useLayoutEffect } from "react";
import { CommentExternalLinkContext } from "@/comments/CommentMarkdown";
import { CommentsPanel } from "@/comments/CommentsPanel";
import {
  emitOpenThread,
  emitStartComment,
  getOpenThread,
  invalidateCommentNavigation,
  invalidateCommentScope,
  registerCommentSelectionSource,
  setCommentsReadOnly,
  subscribeCommentPosted,
  subscribeOpenThread,
} from "@/comments/store";
import { emitDocumentsChanged } from "@/lib/documents-events";
import { readOnlyLeases } from "./host-lifetime";
import { OkRoot } from "./OkRoot";
import type { HostRoutes } from "../host/host-fetch";

export {
  commentRoutes,
  toThreadMeta,
  type CommentRouteDeps,
  type CommentsPort,
  type HuhuComment,
  type PassageInput,
} from "../host/routes/comments";

/** 工具栏“添加批注”：触发 OK 的选区入口（选区合法性、取消、上下文冻结都在 CommentSelectionAffordance 里）。 */
export function startComment(): void {
  emitStartComment();
}

/** 在编辑器里发表批注之后（宿主据此打开详情栏的批注页）。返回取消订阅。 */
export function onCommentPosted(handler: () => void): () => void {
  return subscribeCommentPosted(handler);
}

/** 正文高亮或边缘按钮请求打开线程时，让宿主显示文档批注页。 */
export function onCommentThreadOpened(handler: () => void): () => void {
  return subscribeOpenThread((threadId) => {
    if (threadId !== null) handler();
  });
}

export function dismissOpenCommentThread(): void {
  invalidateCommentNavigation();
  if (getOpenThread() !== null) emitOpenThread(null);
}

/** 批注数据在宿主侧变化（engine 事件 / 保存后重定位）：让 OK 的 store 重新拉取。 */
export function notifyCommentsChanged(scope?: string): void {
  if (scope === undefined) emitDocumentsChanged(["comments"]);
  else invalidateCommentScope(scope);
}

export { registerCommentSelectionSource };

const acquireReadOnly = readOnlyLeases(setCommentsReadOnly);

/** 文档只读时，批注可看可定位。编辑面与面板可独立挂载。 */
export function useCommentsReadOnlySync(readOnly: boolean): void {
  useLayoutEffect(() => {
    if (!readOnly) return;
    return acquireReadOnly();
  }, [readOnly]);
}

export interface CommentsPanelHostProps {
  docName: string;
  commentScope?: string;
  routes: HostRoutes;
  openExternal?(url: string): Promise<void>;
  locale?: string | null;
  readOnly?: boolean;
  /** 只读时显示在面板底部的原因 */
  readOnlyReason?: string;
}

export function CommentsPanelHost({
  docName,
  commentScope,
  routes,
  openExternal,
  locale,
  readOnly = false,
  readOnlyReason,
}: CommentsPanelHostProps) {
  return (
    <OkRoot
      routes={routes}
      {...(commentScope !== undefined ? { commentScope } : {})}
      {...(locale === undefined ? {} : { locale })}
      style={{ height: "100%" }}
    >
      <CommentsReadOnly readOnly={readOnly} />
      <div className="editor-comments-panel" data-testid="comments-panel">
        <div className="editor-comments-list">
          <CommentExternalLinkContext.Provider value={openExternal}>
            <CommentsPanel docName={docName} />
          </CommentExternalLinkContext.Provider>
        </div>
        {readOnly && (
          <p className="editor-comments-readonly" data-testid="comments-readonly-reason">
            {readOnlyReason}
          </p>
        )}
      </div>
    </OkRoot>
  );
}

function CommentsReadOnly({ readOnly }: { readOnly: boolean }): null {
  useCommentsReadOnlySync(readOnly);
  return null;
}
