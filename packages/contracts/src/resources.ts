import { z } from "zod";

/**
 * S1 冻结契约（knowledge-ok-parity）：资源目录 `vault.list` / `vault.readRange`、B07 版本化文件显示规则（`displayIgnore` 与外部具体字面项）、
 * `DocTab`、`EditorPort`、`DocumentSession` 相关类型。改动必须回到 change 计划修订（见 evidence/contracts-freeze.md）。
 */

/** 受保护目录：可列出元信息，不可当作普通资源操作；外部入口不能经 vault.list 读取其内容。 */
export const PROTECTED_KINDS = ["internal", "git", "dependency", "agents"] as const;
export type ProtectedKind = (typeof PROTECTED_KINDS)[number];

export const VAULT_LIST_DEFAULT_LIMIT = 500;
export const VAULT_LIST_MAX_LIMIT = 2000;
/** 单次 readRange 上限（4 MiB）。 */
export const VAULT_READ_RANGE_MAX = 4 * 1024 * 1024;

export const VaultListInput = z.object({
  /** Vault 相对目录；空串 = 根。 */
  dir: z.string().default(""),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(VAULT_LIST_MAX_LIMIT).default(VAULT_LIST_DEFAULT_LIMIT),
  /** 是否包含受保护目录（`.huhu` `.git` `.agents` `node_modules`）；默认不含。 */
  includeProtected: z.boolean().default(false),
  /** The authenticated first-party Files tree, not a general protected override. */
  purpose: z.literal("workbench-files").optional(),
});
export type VaultListInput = z.infer<typeof VaultListInput>;

export const VaultListEntry = z.object({
  name: z.string(),
  path: z.string(),
  kind: z.enum(["file", "dir", "symlink"]),
  size: z.number().optional(),
  mtimeMs: z.number().optional(),
  protected: z.enum(PROTECTED_KINDS).optional(),
  /** Narrow root .agents projection; protection is retained. */
  agentsAccess: z.enum(["directory", "text", "metadata"]).optional(),
  /** 链接条目：目标是否仍在 Vault 内。越界 / 失效 / 循环时 kind 保持 'symlink'、inside=false，且不跟随。 */
  linkTarget: z.object({ inside: z.boolean(), cycle: z.literal(true).optional() }).optional(),
});
export type VaultListEntry = z.infer<typeof VaultListEntry>;

export const VaultListOutput = z.object({
  entries: z.array(VaultListEntry),
  nextCursor: z.string().optional(),
  /** 仅当本目录已全部列出（没有 nextCursor）时出现。 */
  total: z.number().optional(),
  /** 同上；文件与目录分开计数。 */
  counts: z.object({ files: z.number(), dirs: z.number() }).optional(),
});
export type VaultListOutput = z.infer<typeof VaultListOutput>;

export const WorkbenchAgentsText = z.strictObject({
  path: z.string(),
  text: z.string(),
  version: z.string(),
  origin: z.enum(["bundled", "unmanaged", "unknown", "created-local"]),
  readOnly: z.boolean(),
});
export type WorkbenchAgentsText = z.infer<typeof WorkbenchAgentsText>;

/** Dedicated root .agents preview; only fixed raster types carry bytes. */
const AgentsPreviewIdentity = z.object({
  path: z.string(),
  name: z.string(),
  origin: z.enum(["bundled", "unmanaged", "unknown"]),
});
export const WorkbenchAgentsPreview = z.discriminatedUnion("kind", [
  AgentsPreviewIdentity.extend({ kind: z.literal("text") }).strict(),
  AgentsPreviewIdentity.extend({
    kind: z.literal("metadata"),
    size: z.number().nonnegative(),
    mtimeMs: z.number(),
    reason: z.enum(["unsupported", "invalid-raster"]),
  }).strict(),
  AgentsPreviewIdentity.extend({
    kind: z.literal("image"),
    mime: z.enum(["image/png", "image/jpeg"]),
    base64: z.base64(),
    width: z.number().int().positive().max(8192),
    height: z.number().int().positive().max(8192),
    size: z
      .number()
      .int()
      .nonnegative()
      .max(4 * 1024 * 1024),
    version: z.string(),
  }).strict(),
]);
export type WorkbenchAgentsPreview = z.infer<typeof WorkbenchAgentsPreview>;

export const VaultReadRangeInput = z.object({
  path: z.string(),
  offset: z.number().int().min(0),
  length: z.number().int().min(1).max(VAULT_READ_RANGE_MAX),
});
export type VaultReadRangeInput = z.infer<typeof VaultReadRangeInput>;
export const VaultReadRangeOutput = z.object({
  path: z.string(),
  offset: z.number(),
  length: z.number(),
  size: z.number(),
  base64: z.string(),
  eof: z.boolean(),
});
export type VaultReadRangeOutput = z.infer<typeof VaultReadRangeOutput>;

/** Workbench display rules (per Vault, presentation only). */
export const DisplayRulePreferences = z.object({
  kind: z.literal("displayRules"),
  displayIgnore: z.string(),
  version: z.string().min(1),
});
export type DisplayRulePreferences = z.infer<typeof DisplayRulePreferences>;
export const DisplayRuleWrite = DisplayRulePreferences.omit({ version: true }).extend({
  expectedVersion: z.string().min(1),
});
export type DisplayRuleWrite = z.infer<typeof DisplayRuleWrite>;

/** External tools see only literal, already authorized paths, never other rule text. */
export const LiteralDisplayPath = z.object({
  path: z.string(),
  kind: z.enum(["file", "dir", "symlink"]),
});
export type LiteralDisplayPath = z.infer<typeof LiteralDisplayPath>;
export const LiteralDisplayPreferences = z.object({
  kind: z.literal("literalPaths"),
  paths: z.array(LiteralDisplayPath),
  version: z.string().min(1),
});
export type LiteralDisplayPreferences = z.infer<typeof LiteralDisplayPreferences>;
export const LiteralDisplayWrite = z.object({
  kind: z.literal("literalPaths"),
  add: z.array(LiteralDisplayPath),
  remove: z.array(LiteralDisplayPath),
  expectedVersion: z.string().min(1),
});
export type LiteralDisplayWrite = z.infer<typeof LiteralDisplayWrite>;

/** 标签：文件 + 三类档案视图（design §7）。 */
export type DocView = "rich" | "source" | "read" | "viewer" | "agents";
export type DocTab =
  | { kind: "file"; vaultId: string; path: string; view: DocView }
  | { kind: "archives-home"; vaultId: string }
  | { kind: "archive-type"; vaultId: string; type: string }
  | { kind: "archive-record"; vaultId: string; type: string; name: string };
export type SidebarContext = "files" | "archives";

/** 编辑器对外唯一接口（实现见 S2；坐标不得持久化）。 */
export interface EditorPort {
  focus(): void;
  getSelection(): { text: string; from?: number; to?: number } | null;
  execute(command: string, args?: unknown): boolean;
  canExecute(command: string): boolean;
  reveal(target: { line?: number; heading?: string; commentId?: string; propertyKey?: string }): void;
  getDraft(): string;
  flush(): Promise<void>;
  readonly readOnly: boolean;
}

export type SaveState = "saved" | "dirty" | "saving" | "conflict" | "error";
export type DocumentKind = "markdown" | "text" | "json";
export type SetTextOrigin = "editor" | "source" | "plain" | "property" | "external";
