import type { CompactReferenceResolution, CompactReferenceStatus } from "../host/compact-reference";
// `@huhu/editor/rich` 的公开类型面（手写）：消费者（plugins/*）用严格的工作区 tsconfig 检查，
// 不应穿过去检查 vendor 源码（vendor 走 tsconfig.vendor.json，OP-D15）。实现见 ./index.ts，改动需同步。
import type { EditorPort, KnowledgePassage } from "@huhu/contracts";
import type { CSSProperties, ReactElement, ReactNode } from "react";

/** Load the source representation without opening or changing a document. */
export function preloadSourceMode(): Promise<void>;

export type EditorViewMode = "rich" | "source" | "read";
export type EditorVariant = "document" | "compact";

export interface OutlineHeading {
  level: number;
  title: string;
  line: number;
}

export interface RichEditorPort extends EditorPort {
  comparisonFocusTarget?(): HTMLElement | null;
  openFind?(): void;
  pickAttachment?(): void;
  getSourceSelection(): { quote: string; prefix: string; suffix: string; start?: number; end?: number } | null;
  prepareModeChange?(next: EditorViewMode): void;
  gotoLine(line: number): void;
  getOutline(source: string): OutlineHeading[];
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  /** 组合开始至最终文本交付期间为 true。 */
  isComposing(): boolean;
  onCompositionStarted(listener: () => void): () => void;
  onCompositionSettled(listener: () => void): () => void;
}

/** The exact mounted editor that opened an asset, not a later DOM lookup. */
export interface EditorAssetOpenOrigin {
  readonly target: HTMLElement;
  isCurrent(): boolean;
  /** Synchronize focus and the editor's current model selection in the caller's close transaction. */
  restoreFocus(): boolean;
}

export interface EditorAssetActions {
  resolve(path: string, kind: "asset" | "wiki-link" | "image"): string | null;
  open(path: string, origin?: EditorAssetOpenOrigin): void;
  reveal(path: string): void;
  copy(path: string): void;
}

export interface RichMarkdownEditorProps {
  docName: string;
  value: string;
  onChange(text: string): void;
  retainSession?: () => () => void;
  mode?: EditorViewMode;
  onRevealSource?(): void;
  assetActions?: EditorAssetActions;
  variant?: EditorVariant;
  readOnly?: boolean;
  placeholder?: string;
  properties?: boolean;
  persistedPropertySource?: string;
  rememberedPassages?: readonly KnowledgePassage[] | undefined;
  readOnlyPropertyKeys?: readonly string[];
  ariaLabel?: string;
  fontSize?: number;
  contentWidth?: number | null;
  referenceSearch?: (query: string) => readonly { path: string; kind: "file" | "folder" }[];
  referencePages?: readonly { path: string }[];
  onPort?(port: RichEditorPort | null): void;
  onError?(error: Error): void;
  className?: string;
}
export function RichMarkdownEditor(props: RichMarkdownEditorProps): ReactElement;
export function markdownSemanticallyUnchanged(baseline: string, current: string): boolean;
export function ReadonlyPropertyPanel(props: {
  text: string;
  heading?: ReactNode;
  managedKeys?: readonly string[];
  managedHint?: string;
}): ReactElement;
export function ReadonlyMarkdown(props: Omit<RichMarkdownEditorProps, "mode" | "readOnly" | "onChange">): ReactElement;
export function SourceMarkdownEditor(props: Omit<RichMarkdownEditorProps, "mode">): ReactElement;

export interface HostPageSummary {
  docName: string;
  title: string;
  size: number;
  modified: string;
  docExt: string;
  icon?: string;
}
export interface HostDocumentEntry {
  kind: "document" | "asset" | "folder" | "file";
  path?: string;
  docName?: string;
}
export interface CoreRouteDeps {
  listPages(): Promise<HostPageSummary[]> | HostPageSummary[];
  listDocuments(): Promise<HostDocumentEntry[]> | HostDocumentEntry[];
  suggestions?: {
    readDocument(docName: string): Promise<string | null>;
    listBacklinks(docName: string): Promise<{ source: string; title: string }[]>;
  };
}
export type HostRoutes = Record<
  string,
  (req: { url: URL; method: string; body: unknown; signal: AbortSignal | undefined }) => Promise<unknown> | unknown
>;
export function coreRoutes(deps: CoreRouteDeps): HostRoutes;
export interface UploadRequest {
  file: File;
  dir: string;
  name: string;
  notePath?: string;
}
export type UploadProvider = (input: UploadRequest) => Promise<{ path: string; deduped?: boolean }>;
export function uploadRoutes(upload: UploadProvider): HostRoutes;

export interface OkHostFeatures {
  lint: false;
  share: false;
  presence: false;
  history: false;
  openWithAi: false;
  linkPreview: boolean;
}
export interface OkHost {
  features: OkHostFeatures;
  openExternal(url: string): void | Promise<void>;
}
export const DEFAULT_FEATURES: OkHostFeatures;

export interface OkRootProps {
  children: ReactNode;
  locale?: string | null;
  host?: Partial<OkHost>;
  routes?: HostRoutes;
  config?: {
    wordWrap?: boolean;
    showHiddenFiles?: boolean;
    showOnlyMarkdownFiles?: boolean;
    linkPreviewsEnabled?: boolean;
    requestLinkPreview?(url: string): Promise<unknown>;
  };
  poolKey?: string;
  commentScope?: string;
  acceptSidebarDrop?: boolean;
  localReferences?: {
    subscribe(docName: string, refresh: () => void): () => void;
    readPdf(path: string, signal: AbortSignal): Promise<Blob>;
  };
  documentHost?: {
    readAsset?(path: string): Promise<Blob>;
    inlineImages?: {
      documentPath: string;
      read(path: string, signal: AbortSignal): Promise<Blob>;
    };
    openDocument?(docName: string): void;
    openTarget?(target: { kind: string; docName?: string; folderPath?: string; assetPath?: string }): void;
  };
  className?: string;
  style?: CSSProperties;
}
export function OkRoot(props: OkRootProps): ReactElement | null;
export function dropProvider(docName: string): void;

export interface ReferenceCandidate {
  path: string;
  kind: "file" | "folder";
}
export interface CompactPage {
  path: string;
  title?: string;
}
interface CompactBase {
  id: string;
  pages?: readonly CompactPage[];
  onOpenPath?(path: string, stillCurrent?: () => boolean): void;
  referenceResolve?(target: string): CompactReferenceResolution;
  referenceStatus?: CompactReferenceStatus;
  className?: string;
}
export function CompactMarkdownView(props: CompactBase & { value: string }): ReactElement;
export function CompactMarkdownInput(
  props: CompactBase & {
    value: string;
    onChange(text: string): void;
    onPort?(port: RichEditorPort | null): void;
    placeholder?: string;
    ariaLabel?: string;
    referenceSearch?: (query: string) => readonly ReferenceCandidate[];
  },
): ReactElement;

// S4 评论宿主
export interface HuhuComment {
  id: string;
  documentPath: string;
  target: "body" | "property";
  property: string | null;
  anchor: { exact: string; prefix: string; suffix: string; start: number; end: number } | null;
  state: "anchored" | "orphaned";
  version: string;
  createdAt: string;
  updatedAt: string;
  author: string;
  text: string;
}
export interface PassageInput {
  quote?: string;
  prefix?: string;
  suffix?: string;
  start?: number;
  end?: number;
  expectedSourceVersion?: string;
}
export interface CommentsPort {
  list(path?: string): Promise<HuhuComment[]>;
  create(
    input: PassageInput & { path: string; target: "body" | "property"; property?: string; text: string },
  ): Promise<HuhuComment>;
  update(id: string, text: string, expectedVersion: string): Promise<HuhuComment>;
  relocate(id: string, range: PassageInput): Promise<HuhuComment>;
  delete(id: string): Promise<void>;
}
interface CommentSelectionRevision {
  vaultId: string;
  path: string;
  epoch: number;
  revision: number;
}
export interface CommentRouteDeps {
  port: CommentsPort;
  pathOf(docName: string): string;
  docNameOf(path: string): string;
  flush(docName: string, selectionPath?: string): Promise<void>;
  selectionRevision?(path: string): (CommentSelectionRevision & { sourceVersion: string }) | undefined;
}
export function commentRoutes(deps: CommentRouteDeps): HostRoutes;
export function notifyCommentsChanged(scope?: string): void;
export function startComment(): void;
export function registerCommentSelectionSource(
  docName: string,
  read: () => CommentSelectionRevision | undefined,
  scope?: string,
): () => void;
export function useCommentsReadOnlySync(readOnly: boolean): void;
export function onCommentPosted(handler: () => void): () => void;
export function onCommentThreadOpened(handler: () => void): () => void;
export function dismissOpenCommentThread(): void;
export interface CommentsPanelHostProps {
  docName: string;
  commentScope?: string;
  routes: HostRoutes;
  openExternal?(url: string): Promise<void>;
  locale?: string | null;
  readOnly?: boolean;
  readOnlyReason?: string;
}
export function CommentsPanelHost(props: CommentsPanelHostProps): ReactElement;
