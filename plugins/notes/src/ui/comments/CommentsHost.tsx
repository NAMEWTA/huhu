import { NoteSurfaceGate } from "../NoteSurfaceGate.js";
import { withNotesStyles } from "../archives/archive-styles.js";
import { n } from "../i18n.js";
import { notesFeature } from "../notes-feature-intent.js";
import type { CommentsPanelSurfaceProps } from "./CommentsPanelSurface.js";

const commentsPanel = withNotesStyles(
  notesFeature(() => import("./CommentsPanelSurface.js")),
  "批注面板样式加载失败，请重试。",
);

/** 详情栏批注页入口：编辑器的批注卡片、编辑及重新选择位置经懒加载接入。 */
export function CommentsHost(props: Omit<CommentsPanelSurfaceProps, "readOnlyReason">) {
  return (
    <NoteSurfaceGate
      feature={commentsPanel}
      label="批注面板"
      fallback={<p className="small muted">{n.loadingComments}</p>}
    >
      {(CommentsPanelSurface) => <CommentsPanelSurface {...props} readOnlyReason={n.commentsReadOnly} />}
    </NoteSurfaceGate>
  );
}
