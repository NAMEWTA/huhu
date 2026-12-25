// 新编辑器公共出口（经动态 import 加载：`import("@huhu/editor/rich")`；不暴露 CM view / PM view）。
import "./token-map.css";
export { OkRoot, type OkRootProps } from "./OkRoot";
export {
  RichMarkdownEditor,
  type EditorVariant,
  type EditorViewMode,
  type RichEditorPort,
  type RichMarkdownEditorProps,
} from "./RichMarkdownEditor";
export { preloadSourceMode } from "./source-view";
export { DeferredReadonlyPropertyPanel as ReadonlyPropertyPanel } from "@/components/DeferredPropertyPanel";
export { ReadonlyMarkdown } from "./ReadonlyMarkdown";
export { SourceMarkdownEditor } from "../source/SourceMarkdownEditor";
export { coreRoutes, type CoreRouteDeps, type HostPageSummary, type HostDocumentEntry } from "../host/routes/core";
export { uploadRoutes, type UploadProvider, type UploadRequest } from "../host/routes/upload";
export type { EditorAssetActions, EditorAssetOpenOrigin } from "./EditorAssetMenu";
export type { HostRoutes } from "../host/host-fetch";
export { DEFAULT_FEATURES, type OkHost, type OkHostFeatures } from "../host/ok-host";
export { dropProvider } from "../host/provider-pool";
export { markdownSemanticallyUnchanged } from "./markdownSemanticallyUnchanged";
export { CompactMarkdownView, CompactMarkdownInput, type CompactPage } from "./compact";
export type { ReferenceCandidate } from "./at-reference";
// S4 评论宿主
export {
  CommentsPanelHost,
  commentRoutes,
  dismissOpenCommentThread,
  notifyCommentsChanged,
  onCommentPosted,
  onCommentThreadOpened,
  registerCommentSelectionSource,
  useCommentsReadOnlySync,
  startComment,
  toThreadMeta,
  type CommentRouteDeps,
  type CommentsPanelHostProps,
  type CommentsPort,
  type HuhuComment,
  type PassageInput,
} from "./comments";
