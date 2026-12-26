import "./token-map.css";
import { CommentExternalLinkContext } from "@/comments/CommentMarkdown";
import { CommentsPanel } from "@/comments/CommentsPanel";
import { useCommentsReadOnlySync } from "./comments";
import type { CommentsPanelHostProps } from "./comments-panel";
import { OkRoot } from "./OkRoot";

export type { CommentsPanelHostProps } from "./comments-panel";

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
