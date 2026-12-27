import type { DocumentKind, SaveState } from "@huhu/contracts";
import type { EventCursor, RecordDraft } from "@huhu/workbench";
import { diff3Merge } from "node-diff3";

export const AUTOSAVE_MS = 800;
export const MAX_PENDING_SAVE_NOTICES = 1000;

type SnapshotCheck = (cursor?: EventCursor) => void;
export interface SessionEngine {
  onSnapshot?(check: SnapshotCheck): () => void;
  call<T>(
    capability: string,
    input: unknown,
    opts?: { write?: boolean; signal?: AbortSignal; observeCursor?: SnapshotCheck },
  ): Promise<T>;
}

export interface SessionDraft {
  text: string;
  /** The original Wiki publication for resolving changes after a reopen or reconnect. */
  wikiBaseText?: string;
  baseVersion: string;
  savedAt: string;
  outcome?: "unknown";
  /** A Web checkpoint matching the submitted bytes can be reconciled by reading them back. */
  matchesSubmitted?: true;
}

export interface BrowserNoteDraft {
  read(record?: RecordDraft): (SessionDraft & { version: string }) | null;
  write(content: SessionDraft): string;
  discard(version: string): void;
}

export interface DraftRecord {
  content: SessionDraft;
  version: string | undefined;
}

export interface TextFormat {
  bom: boolean;
  eol: "lf" | "crlf" | "cr" | "mixed" | "none";
  finalNewline: boolean;
}

/** 读取时记录文本格式（BOM / 换行 / 末尾换行）；会话本身永远保存原样字符串，保存时逐字节还原（F02）。 */
export function detectTextFormat(text: string): TextFormat {
  const crlf = (text.match(/\r\n/g) ?? []).length;
  const lf = (text.match(/(?<!\r)\n/g) ?? []).length;
  const cr = (text.match(/\r(?!\n)/g) ?? []).length;
  const kinds = [crlf > 0, lf > 0, cr > 0].filter(Boolean).length;
  const eol: TextFormat["eol"] = kinds === 0 ? "none" : kinds > 1 ? "mixed" : crlf > 0 ? "crlf" : lf > 0 ? "lf" : "cr";
  return { bom: text.charCodeAt(0) === 0xfeff, eol, finalNewline: /[\r\n]$/.test(text) };
}

export function documentKindOf(path: string): DocumentKind {
  const lower = path.toLowerCase();
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "markdown";
  return "text";
}

export interface SessionSnapshot {
  readonly loaded: boolean;
  readonly browserAccess?: "pending" | "failed";
  readonly text: string;
  readonly state: SaveState;
  readonly baseVersion: string;
  readonly dirtyRevision: number;
  readonly flushError: string | null;
  readonly draft: SessionDraft | null;
  readonly format: TextFormat;
  /** 正文与最近确认的磁盘内容不同，或写入结果未核实，需要保留缓冲。 */
  readonly hasUnsaved: boolean;
  readonly writeUnconfirmed: boolean;
  /** 仅输入法候选尚未提交；正文缓冲、dirty revision 与草稿仍实时更新，不是无修改。 */
  readonly preeditOnly: boolean;
}

export interface SessionOptions {
  id: { vaultId: string; path: string; epoch: number };
  engine: SessionEngine;
  canSaveBody?: () => boolean;
  /** 读取当前“自动保存”设置；默认开启。 */
  autosave?: () => boolean;
  autosaveMs?: number;
  /** 保存成功后（例如使反向链接查询失效）。 */
  onSaved?: () => void;
  /** 磁盘兜底轮询间隔（仅 dirty 时）。0 = 关闭。 */
  pollMs?: number;
  browserDraft?: BrowserNoteDraft;
}

export interface SessionConnection {
  engine: SessionEngine;
  canSaveBody?: () => boolean;
  autosave?: () => boolean | undefined;
  onSaved?: () => void;
}

export interface NoteFile {
  path: string;
  text: string;
  version: string;
}

export type Listener = () => void;
export type MarkdownEquivalence = (baseline: string, current: string) => boolean;

export interface EditorComposition {
  isComposing(): boolean;
  onCompositionStarted?(listener: Listener): () => void;
  onCompositionSettled(listener: Listener): () => void;
}

export interface CompositionBaseline {
  editor: EditorComposition;
  generation: number;
  diskRevision: number;
  clean: boolean;
}

export interface SaveSnapshot {
  readonly baselineGeneration: number;
  text: string;
  revision: number;
  equivalentMarkdown: MarkdownEquivalence | undefined;
  rebaseFailed?: boolean;
}

export interface LateWriteConflict {
  ancestor: string | null;
  unknown: boolean;
  unconfirmed?: boolean;
  submittedText?: string;
}

export interface ActiveFileWrite {
  writeId?: string;
  submittedText?: string;
  submitted?: boolean;
  received?: boolean;
  unconfirmed?: boolean;
  ownNoticeReceived?: boolean;
  reconciliation?: Promise<void>;
  externalChange?: { generation: number; loadSeq: number };
}

export type SubmitFieldUpdate = (update: (signal: AbortSignal) => Promise<unknown>) => Promise<void>;

export function isUnconfirmedWriteError(error: unknown): boolean {
  const result = error as { name?: string; details?: { outcome?: string } } | null;
  return (
    error instanceof TypeError ||
    result?.name === "AbortError" ||
    result?.name === "TimeoutError" ||
    result?.details?.outcome === "unknown"
  );
}

export function mergeText(base: string, mine: string, theirs: string): { text: string; conflicts: number } {
  const parts = diff3Merge(mine.split("\n"), base.split("\n"), theirs.split("\n"), { excludeFalseConflicts: true });
  const lines: string[] = [];
  let conflicts = 0;
  for (const part of parts) {
    if ("ok" in part && part.ok) lines.push(...part.ok);
    else if (part.conflict) {
      conflicts++;
      lines.push("<<<<<<< 我的修改", ...part.conflict.a, "=======", ...part.conflict.b, ">>>>>>> 磁盘上的新内容");
    }
  }
  return { text: lines.join("\n"), conflicts };
}
