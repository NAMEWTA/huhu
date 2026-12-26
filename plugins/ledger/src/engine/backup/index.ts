import { randomUUID } from "node:crypto";
import { errors } from "@huhu/contracts";
import { canonicalJson, type CapabilityContext } from "@huhu/kernel";
import { readBoundedZip, writeBoundedZip } from "@huhu/vault";
import { z } from "zod";
import {
  backupModules,
  maxLedgerArchiveBytes,
  type BackupModule,
  moduleSelection,
  type BackupIssue,
  type BackupPreview,
  type ConfirmBackup,
  type ExportBackup,
  type ExportedBackup,
  type InspectBackup,
} from "../../shared/backups.js";
import { BookName } from "../../shared/books.js";
import {
  attachmentPath,
  bookPath,
  indexPath,
  indexSchema,
  stateSchema,
  withLedgerSnapshot,
  type StoredBookState,
  type LedgerStore,
} from "../store.js";
import { archiveJson } from "./archive-json.js";
import { inspectHomibook } from "./homibook.js";
import {
  digest,
  json,
  remapBook,
  requireAttachment,
  requireModules,
  selectModules,
  validateBookRelations,
} from "./snapshot.js";

const manifestName = "manifest.json";
const stateName = "book.json";
const limits = {
  archiveBytes: maxLedgerArchiveBytes,
  entryBytes: 16 * 1024 * 1024,
  totalBytes: 32 * 1024 * 1024,
  entries: 1024,
};
const fileEntry = z.strictObject({
  name: z.string(),
  size: z.int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
});
const manifestSchema = z.strictObject({
  format: z.literal("huhu-ledger"),
  version: z.literal(1),
  modules: moduleSelection,
  files: z.array(fileEntry).max(limits.entries),
});
type FileSet = ReadonlyMap<string, Uint8Array>;
type Decisions = z.infer<typeof ConfirmBackup>["decisions"];
export type PreparedBackup = {
  state: StoredBookState;
  attachments: FileSet;
  issues: BackupIssue[];
  warnings?: string[];
  sourceTimeZone?: string;
  resolve?(decisions: Decisions): StoredBookState;
  sourceBooks: BackupPreview["sourceBooks"];
  modules: BackupPreview["modules"];
};
const caller = (context: CapabilityContext) =>
  digest(
    canonicalJson([context.caller, context.subject ?? null, ...(context.delegatedBy ? [context.delegatedBy] : [])]),
  );

function nativeBackup(files: FileSet, rawManifest: unknown): PreparedBackup {
  const parsed = manifestSchema.safeParse(rawManifest);
  if (!parsed.success) throw errors.invalidInput("账本包版本或清单无效");
  const { modules, files: manifest } = parsed.data;
  requireModules(modules);
  const seen = new Set<string>([manifestName]);
  for (const { name, size, sha256 } of manifest) {
    const contents = files.get(name);
    if (seen.has(name) || !contents || contents.byteLength !== size || digest(contents) !== sha256)
      throw errors.invalidInput("清单与压缩包内容不一致");
    seen.add(name);
  }
  if (seen.size !== files.size || !seen.has(stateName)) throw errors.invalidInput("存在清单之外的文件或缺少账本内容");
  const result = stateSchema.safeParse(archiveJson(files, stateName));
  if (!result.success) throw errors.invalidInput("账本包中的事实格式无效");
  const state = selectModules(result.data, modules);
  validateBookRelations(state);
  const attachments = new Map(
    state.attachments.map((item) => [item.id, requireAttachment(files.get("attachments/" + item.id), item)]),
  );
  if (files.size !== attachments.size + 2) throw errors.invalidInput("附件清单和账本引用不一致");
  const warnings = state.resourceReferences.length
    ? ["账本包保留财务笔记与档案关联。若要备份笔记正文，请使用全 Vault 备份。"]
    : [];
  return {
    state,
    issues: [],
    attachments,
    sourceBooks: [{ id: state.book.id, name: state.book.name }],
    modules,
    warnings,
  };
}

function nativeBackupArchive(
  files: Map<string, Uint8Array>,
  name: string,
  modules: readonly BackupModule[],
): ExportedBackup {
  const entries = [...files].map(([path, bytes]) => ({ name: path, size: bytes.length, sha256: digest(bytes) }));
  files.set(manifestName, json({ format: "huhu-ledger", version: 1, modules, files: entries }));
  // eslint-disable-next-line no-control-regex -- Replace control characters that cannot appear in the download filename.
  const invalidFileNameChars = /[<>:"/\\|?*\u0000-\u001f]/gu;
  return {
    fileName: (name.replace(invalidFileNameChars, "_") || "ledger") + ".zip",
    base64: Buffer.from(writeBoundedZip(files, limits)).toString("base64"),
  };
}

/** Converts a separately verified explicit Git owner projection into the
 * existing native, bounded Ledger archive. It never writes a live book. The
 * existing preview/restore capability must create a new book after user consent. */
export function exportScopeLedgerBackup(files: FileSet, bookId: string, includeAttachments: boolean): ExportedBackup {
  const indexBytes = files.get(indexPath);
  const bookBytes = files.get(bookPath(bookId));
  if (!indexBytes || !bookBytes) throw errors.invalidInput("快照未包含此账本索引和正文，不能自动恢复孤立凭证");
  const index = indexSchema.parse(JSON.parse(Buffer.from(indexBytes).toString("utf8")));
  const state = stateSchema.parse(JSON.parse(Buffer.from(bookBytes).toString("utf8")));
  if (
    !index.ids.includes(bookId) ||
    state.book.id !== bookId ||
    Object.keys(index.restores).length ||
    state.importReceipts.length
  )
    throw errors.invalidInput("收到的账本身份或便携投影不完整");
  validateBookRelations(state);
  if (!includeAttachments && (state.attachments.length || state.records.some((row) => row.attachmentIds.length)))
    throw errors.invalidInput("收到的账本正文尚未去除凭证关联");
  const modules = backupModules.filter((module) => includeAttachments || module !== "attachments");
  const selected = selectModules(state, modules);
  const payload = new Map<string, Uint8Array>([[stateName, json(selected)]]);
  let total = payload.get(stateName)!.byteLength;
  for (const attachment of selected.attachments) {
    if (payload.size + 2 > limits.entries || (total += attachment.size) > limits.totalBytes)
      throw errors.invalidInput("此账本超出单次原生恢复包上限");
    payload.set(
      "attachments/" + attachment.id,
      requireAttachment(files.get(attachmentPath(bookId, attachment.id)), attachment),
    );
  }
  return nativeBackupArchive(payload, selected.book.name, modules);
}

export class LedgerBackups {
  private readonly previews = new Map<string, { owner: string; until: number; backup: PreparedBackup }>();
  constructor(
    private readonly store: LedgerStore,
    private readonly recurringRules: (state: StoredBookState) => StoredBookState["recurring"] = (state) =>
      state.recurring,
  ) {}

  dispose() {
    this.previews.clear();
  }

  async export(context: CapabilityContext, { bookId, modules }: z.infer<typeof ExportBackup>) {
    const stateAndFiles = await withLedgerSnapshot(this.store.files, () => {
      context.signal.throwIfAborted();
      context.assertCapabilityCurrent?.();
      const { zone: _zone, ...facts } = this.store.snapshot(bookId);
      const state = selectModules(facts, modules);
      state.recurring = this.recurringRules(state);
      validateBookRelations(state);
      const files = new Map<string, Uint8Array>([[stateName, json(state)]]);
      let total = files.get(stateName)!.byteLength;
      for (const attachment of state.attachments) {
        if (files.size + 2 > limits.entries || (total += attachment.size) > limits.totalBytes)
          throw errors.invalidInput("账本包大小超出上传或下载上限");
        const bytes = requireAttachment(
          this.store.files.read(attachmentPath(bookId, attachment.id))?.bytes,
          attachment,
        );
        files.set("attachments/" + attachment.id, bytes);
      }
      return { files, name: state.book.name };
    });
    const { files, name } = stateAndFiles;
    return nativeBackupArchive(files, name, modules);
  }

  preview(context: CapabilityContext, input: z.infer<typeof InspectBackup>): BackupPreview {
    const owner = caller(context);
    context.signal.throwIfAborted();
    const files = readBoundedZip(Buffer.from(input.base64, "base64"), limits);
    const manifest = archiveJson(files, manifestName);
    const isNative =
      typeof manifest === "object" && manifest !== null && "format" in manifest && manifest.format === "huhu-ledger";
    let backup: PreparedBackup;
    try {
      backup = isNative ? nativeBackup(files, manifest) : inspectHomibook(files, manifest, input, this.store.zone());
    } catch (failure) {
      if (failure instanceof z.ZodError) throw errors.invalidInput("备份版本、清单或账本字段无效");
      throw failure;
    }
    if (backup.issues.length > 400) throw errors.invalidInput("有过多条目需要逐行处理，请分批迁入");
    const previewId = randomUUID();
    const now = Date.now();
    for (const [id, prior] of this.previews) if (prior.until <= now) this.previews.delete(id);
    if (this.previews.size >= 4) throw errors.invalidInput("当前有多份待确认的预览，请取消一份后重试");
    this.previews.set(previewId, { owner, until: now + 15 * 60_000, backup });
    const { state } = backup;
    return {
      previewId,
      source: isNative ? "huhu" : "homibook",
      sourceBookId: isNative
        ? state.book.id
        : (backup.sourceBooks.find((book) => book.id === input.sourceBookId)?.id ?? backup.sourceBooks[0]!.id),
      sourceBooks: backup.sourceBooks,
      suggestedName: BookName.parse(state.book.name.slice(0, 90) + " · 恢复"),
      ...(backup.sourceTimeZone && { sourceTimeZone: backup.sourceTimeZone }),
      currency: state.book.defaultCurrency,
      modules: backup.modules,
      counts: { accounts: state.accounts.length, records: state.records.length, attachments: state.attachments.length },
      issues: backup.issues,
      warnings: backup.warnings ?? [],
    };
  }

  cancel(context: CapabilityContext, previewId: string) {
    const owner = caller(context);
    if (this.previews.get(previewId)?.owner === owner) this.previews.delete(previewId);
    return { cancelled: true as const };
  }

  /** Resolve the exact original native preview under the existing Ledger
   * queue. Never infer a missing receipt from UI state or a stale read. */
  settleScopeRestore(
    context: CapabilityContext,
    previewId: string,
    decision: "confirmed" | "abandon",
    ownerCurrent: () => void,
  ): Promise<"confirmed" | "cancelled" | null> {
    if (context.caller !== "desktop" || context.delegatedBy) throw errors.permissionDenied("账本恢复回查");
    const owner = caller(context);
    return withLedgerSnapshot(this.store.files, () => {
      context.signal.throwIfAborted();
      context.assertCapabilityCurrent?.();
      ownerCurrent();
      if (this.store.scopeRestoreRecorded(previewId, owner)) return "confirmed";
      if (decision !== "abandon") return null;
      const prior = this.previews.get(previewId);
      if (prior && prior.owner !== owner) throw errors.notFound("找不到原账本恢复预览");
      // Restore uses the same queue. Any previously enqueued commit has
      // settled before this; any later original confirm has no preview to
      // consume. The live book store and its durable receipts are unchanged.
      this.previews.delete(previewId);
      context.signal.throwIfAborted();
      context.assertCapabilityCurrent?.();
      ownerCurrent();
      return "cancelled";
    });
  }

  async status(context: CapabilityContext, previewId: string) {
    const owner = caller(context);
    await this.store.idle();
    context.assertCapabilityCurrent?.();
    return this.store.restoredBook(previewId, owner);
  }

  async confirm(context: CapabilityContext, { previewId, name, modules, decisions }: z.infer<typeof ConfirmBackup>) {
    const owner = caller(context);
    const fingerprint = digest(canonicalJson([name, [...modules].sort(), decisions]));
    const result = await this.store.restore(context, { previewId, name, owner, fingerprint }, () => {
      const plan = this.previews.get(previewId);
      if (!plan || plan.owner !== owner || plan.until <= Date.now())
        throw errors.notFound("找不到可确认的预览，请重新检查备份");
      const { backup } = plan;
      requireModules(modules);
      if (modules.some((module) => !backup.modules.includes(module))) throw errors.invalidInput("备份不包含所选模块");
      const issues = backup.issues.filter(({ module }) => modules.includes(module));
      const byId = new Map(issues.map((issue) => [issue.id, issue]));
      if (
        issues.some(({ id, choices }) => !choices.includes(decisions[id]!)) ||
        Object.keys(decisions).some((id) => !byId.has(id))
      )
        throw errors.invalidInput("请处理所选模块中的每个待决条目");
      const state = selectModules(backup.resolve?.(decisions) ?? backup.state, modules);
      validateBookRelations(state);
      const attachments = new Map(state.attachments.map(({ id }) => [id, backup.attachments.get(id)!]));
      const restored = remapBook(state, attachments, name);
      validateBookRelations(restored.state);
      return restored;
    });
    this.previews.delete(previewId);
    return result;
  }
}
