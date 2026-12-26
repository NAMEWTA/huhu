import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  accessSync,
  constants,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import hostPath from "node:path";
import path from "node:path/posix";
import {
  archiveSegments,
  errors,
  isKnowledgeWikiPath,
  KINDS,
  managedKnowledgePropertyKeys,
  newId,
  type NoteIndexDelta,
  type SystemDeletionResult,
} from "@huhu/contracts";
import { z } from "zod";
import { dailyNotePath } from "../shared/daily.js";
import {
  directoryIdentity,
  folderNoteDir,
  isModuleDocument,
  normalizeRelPath,
  protectedKindOf,
  parseFrontmatter,
  readAsset,
  resolveReadableAsset,
  splitDocument,
  versionOf,
  type OperationLog,
  type OpStep,
  type SystemDeletion,
  type DeletionOptions,
  type VaultFiles,
  type VaultIndex,
} from "@huhu/vault";
import {
  ATTACH_DIR,
  hasProtectedSegment,
  isAllowedAttachment,
  MAX_ATTACH_BYTES,
  sanitizeAttachmentName,
  uniqueName,
} from "../shared/attachments.js";
import { NotesDisplayPreferences } from "./display-preferences.js";
import type { DisplayLiteralEntry } from "../shared/display-literals.js";
import { rewriteLinks } from "./links-rewrite.js";
import type { NoteTemplate } from "@huhu/contracts";
import { renderTemplate, validateName } from "../shared/templates.js";

import {
  HTML_LIMIT,
  legacyTextEncodings,
  NO_EXT_TEXT_PROBE_LIMIT,
  textViewerLimit,
  unsupportedEncoding,
  type LegacyTextEncoding,
} from "../shared/text-encoding.js";
import { assertUnlinkedPath } from "./vault-path.js";
import { decodeUtf8, requireUtf8, textEncodingOf } from "./text-encoding.js";

export interface NotesDeps {
  files: VaultFiles;
  stateDir: string;
  ops: OperationLog;
  index: VaultIndex;
  deletion: SystemDeletion;
  now(): Date;
  zone(): string;
  onMoved?(moved: Record<string, string>): Promise<void>;
  draftMoveSteps?(from: string, to: string): OpStep[];
}

const IDENTITIES = ".huhu/notes/identities.json";
const FOLDERS = ".huhu/notes/folders.json";
const FAVORITES = ".huhu/notes/favorites.json";
/** 名称里含点（如 `v1.2 方案`）不等于已带扩展名：只有与原扩展名一致时才不再追加。 */
function withExtension(name: string, ext: string): string {
  return ext && name.toLowerCase().endsWith(ext.toLowerCase()) ? name : `${name}${ext}`;
}
/** 受管路径可能含多个目录段。普通同名用户目录照常作为笔记处理。 */
const isNoteFile = (p: string) => /\.md$/i.test(p) && (!hasProtectedSegment(p) || isKnowledgeWikiPath(p));
const TEMPLATE_FOLDER = "模板";
const isTemplateSource = (rel: string) => isNoteFile(rel.replace(/\.mdx$/i, ".md")) && !hasProtectedSegment(rel);
const isLocalTemplate = (rel: string) => isTemplateSource(rel) && path.basename(path.dirname(rel)) === TEMPLATE_FOLDER;
/** 任务文件：改名 / 移动时只改写正文（`<task>`、`<comments>`）里的双链，frontmatter 不动（任务 spec §3.4）。 */
const isTaskFile = (p: string) => p.startsWith(KINDS.task.dir + "/") && /\.md$/i.test(p);

/** 改写文本里的双链；任务文件只改写正文部分，frontmatter 原样保留。 */
function rewriteFile(
  p: string,
  text: string,
  ctx: Parameters<typeof rewriteLinks>[1],
): ReturnType<typeof rewriteLinks> {
  if (!isTaskFile(p)) return rewriteLinks(text, ctx);
  const doc = splitDocument(text);
  const head = text.slice(0, text.length - doc.body.length);
  const r = rewriteLinks(doc.body, ctx);
  return { ...r, text: `${head}${r.text}` };
}

export interface MoveResult {
  moved: Record<string, string>;
  rewrittenFiles: string[];
  ambiguous: string[];
}

/** 笔记与文件夹管理（modules/knowledge.md §3）。所有多文件改动走操作日志，可恢复。 */
export class NotesService {
  saveKnowledgePage?: (
    path: string,
    text: string,
    expectedVersion: string,
    beforeCommit?: () => void,
  ) => Promise<{ version: string } | undefined>;
  private readonly pendingCreations = new Set<string>();
  private duplicateQueue: Promise<unknown> = Promise.resolve();

  private readonly displayRules: NotesDisplayPreferences;
  constructor(private readonly d: NotesDeps) {
    this.displayRules = new NotesDisplayPreferences(
      d.files,
      this.relativeStatePath(hostPath.join(d.stateDir, "notes", "ui-preferences.json")),
    );
  }

  // ---- 身份、星标、文件夹登记 ----
  private readJson<T>(rel: string, fallback: T): T {
    const f = this.d.files.read(rel);
    if (!f) return fallback;
    try {
      return JSON.parse(f.bytes.toString("utf8")) as T;
    } catch {
      return fallback;
    }
  }
  identities(): Record<string, string> {
    return this.readJson<Record<string, string>>(IDENTITIES, {});
  }
  private jsonStep(rel: string, value: unknown): Extract<OpStep, { action: "write" }> {
    return { action: "write", path: rel, bytes: Buffer.from(JSON.stringify(value, null, 2)) };
  }
  noteId(rel: string): string | null {
    return this.identities()[rel] ?? null;
  }
  /** 确保普通笔记有稳定 id（首次需要时分配）。 */
  async ensureId(rel: string): Promise<string> {
    const existing = this.noteId(rel);
    if (existing !== null) return existing;
    return this.d.files.withCommit([IDENTITIES, rel], async (write) => {
      const ids = this.identities();
      if (ids[rel]) return ids[rel];
      if (!this.d.files.exists(rel)) throw errors.notFound(rel);
      const id = newId("note");
      ids[rel] = id;
      const step = this.versionedStateStep(IDENTITIES, ids);
      await write(step.path, step.bytes, { expectedVersion: step.expectedVersion });
      return id;
    });
  }
  favorites(): string[] {
    return this.readJson<string[]>(FAVORITES, []);
  }
  async setFavorite(rel: string, on: boolean): Promise<string[]> {
    const id = await this.ensureId(rel);
    const set = new Set(this.favorites());
    if (on) set.add(id);
    else set.delete(id);
    const cur = this.d.files.currentVersion(FAVORITES);
    await this.d.files.write(FAVORITES, Buffer.from(JSON.stringify([...set], null, 2)), { expectedVersion: cur });
    return [...set];
  }
  private relativeStatePath(file: string): string {
    return hostPath.relative(this.d.files.root, file).split(hostPath.sep).join("/");
  }
  displayPreferences() {
    return this.displayRules.get();
  }
  setDisplayRules(text: string, expectedVersion: string, beforeCommit: () => void = () => {}) {
    return this.displayRules.replace(text, expectedVersion, beforeCommit);
  }
  changeDisplayLiterals(
    add: readonly DisplayLiteralEntry[],
    remove: readonly DisplayLiteralEntry[],
    expectedVersion: string,
    beforeCommit: () => void,
  ) {
    return this.displayRules.change(add, remove, expectedVersion, beforeCommit);
  }
  tags(): { tag: string; count: number }[] {
    return this.d.index.allTags();
  }
  folders(): string[] {
    return this.readJson<string[]>(FOLDERS, []);
  }
  async createFolder(rel: string): Promise<void> {
    this.d.files.assertWritable();
    const norm = normalizeRelPath(rel);
    this.assertValidSegments(norm);
    this.assertUnprotectedDestination(norm);
    if (this.findCaseInsensitive(norm)) throw errors.nameConflict(norm);
    mkdirSync(this.d.files.abs(norm), { recursive: true });
    const list = new Set(this.folders());
    list.add(norm);
    await this.d.files.write(FOLDERS, Buffer.from(JSON.stringify([...list].sort(), null, 2)), {
      expectedVersion: this.d.files.currentVersion(FOLDERS),
    });
  }

  // ---- 辅助 ----
  private assertValidSegments(rel: string): void {
    for (const seg of rel.split("/")) {
      const err = validateName(seg);
      if (err) throw errors.invalidInput(err);
    }
  }
  private assertUnprotectedDestination(rel: string): void {
    if (hasProtectedSegment(rel)) throw errors.permissionDenied(rel);
    if (archiveSegments(rel)?.length) return assertUnlinkedPath(this.d.files, rel);
    let probe = rel;
    while (probe !== ".") {
      const absolute = this.d.files.abs(probe);
      if (existsSync(absolute)) {
        resolveReadableAsset(this.d.files.root, probe);
        return;
      }
      probe = path.dirname(probe);
    }
  }

  /** 磁盘目录的真实后代，按相对路径列出，不跟随子目录链接。 */
  private filesUnder(
    rel: string,
    options: { includeDirectories?: boolean; validate?: (child: string, symlink: boolean) => void } = {},
  ): string[] {
    const abs = this.d.files.abs(rel);
    if (!existsSync(abs) || !statSync(abs).isDirectory()) return [];
    const out: string[] = [];
    const walk = (dirRel: string): void => {
      for (const e of readdirSync(this.d.files.abs(dirRel), { withFileTypes: true })) {
        const child = `${dirRel}/${e.name}`;
        options.validate?.(child, e.isSymbolicLink());
        if (e.isDirectory()) {
          if (options.includeDirectories !== false) out.push(child);
          walk(child);
        } else out.push(child);
      }
    };
    walk(rel);
    return out;
  }
  private allFiles(): string[] {
    return this.d.index
      .entries()
      .filter((e) => e.type === "file")
      .map((e) => e.path);
  }
  /** 大小写不敏感地查找已存在条目（文件或目录）。 */
  private findCaseInsensitive(rel: string): string | null {
    const lower = rel.toLowerCase();
    const parent = path.dirname(rel) === "." ? "" : path.dirname(rel);
    const dir = parent ? this.d.files.abs(parent) : this.d.files.root;
    if (!existsSync(dir)) return null;
    const hit = readdirSync(dir).find((n) => (parent ? `${parent}/${n}` : n).toLowerCase() === lower);
    return hit ? (parent ? `${parent}/${hit}` : hit) : null;
  }

  // ---- 新建、复制 ----
  private creationPathTaken(rel: string): boolean {
    return this.pendingCreations.has(rel.toLowerCase()) || this.findCaseInsensitive(rel) !== null;
  }

  private async writeNewNote(
    rel: string,
    bytes: Uint8Array,
    beforeCommit?: () => void,
    expectedParentIdentity?: string,
  ): Promise<void> {
    if (this.creationPathTaken(rel)) throw errors.nameConflict("这个文件夹中已有同名文件");
    const key = rel.toLowerCase();
    this.pendingCreations.add(key);
    try {
      await this.d.files.write(rel, bytes, {
        expectedVersion: null,
        ...(beforeCommit && { beforeCommit }),
        ...(expectedParentIdentity !== undefined && { expectedParentIdentity }),
      });
      this.d.index.refreshPaths([rel]);
    } finally {
      this.pendingCreations.delete(key);
    }
  }

  /** Dedicated task-reference creation only. Neither the index nor a
   * projected file list proves absence. Never infer a different extension,
   * implicitly create a missing parent, or assign an existing entry. */
  private referenceLocation(relative: string) {
    try {
      this.d.files.assertWritable();
      const rel = normalizeRelPath(relative);
      if (
        rel !== relative ||
        !rel.endsWith(".md") ||
        protectedKindOf(rel) ||
        isModuleDocument(rel) ||
        rel.split("/").some((segment) => segment.startsWith(".") || segment.trim() !== segment || validateName(segment))
      )
        return;
      const name = path.basename(rel, ".md");
      if (name.trim() !== name || validateName(name)) return;
      const folder = path.dirname(rel) === "." ? "" : path.dirname(rel);
      assertUnlinkedPath(this.d.files, rel);
      const parent = folder ? this.d.files.abs(folder) : this.d.files.root;
      if (!lstatSync(parent, { throwIfNoEntry: false })?.isDirectory()) return;
      accessSync(parent, constants.W_OK);
      return { path: rel, folder, name, parentIdentity: directoryIdentity(parent) };
    } catch {
      // Missing, unsupported or unprovable parent permissions/identity must
      // never be presented as permission to create.
      return;
    }
  }

  inspectReferenceCreation(relative: string) {
    const location = this.referenceLocation(relative);
    if (!location) return;
    try {
      if (
        this.creationPathTaken(location.path) ||
        lstatSync(this.d.files.abs(location.path), { throwIfNoEntry: false })
      )
        return;
      return location;
    } catch {
      return;
    }
  }

  async createReferenceNote(relative: string, parentIdentity: string, authorize: () => void) {
    authorize();
    const location = this.inspectReferenceCreation(relative);
    if (!location || location.parentIdentity !== parentIdentity) return;
    const beforeCommit = () => {
      authorize();
      const actual = this.referenceLocation(relative);
      if (!actual || actual.parentIdentity !== parentIdentity) throw errors.permissionDenied("引用笔记父目录已变化");
      // The new-note queue now owns its own pending marker. Reconfirm the
      // *physical* absent name; do not mistake our marker for a competing file.
      if (
        this.findCaseInsensitive(relative) !== null ||
        lstatSync(this.d.files.abs(relative), { throwIfNoEntry: false })
      )
        throw errors.nameConflict("引用目标已有同名条目");
    };
    beforeCommit();
    // The ordinary note creation service still owns content, index, IDs and
    // the actual expectedVersion:null publication. Only this route supplies a
    // synchronous final authorization/parent identity check.
    return this.create(
      { name: location.name, ...(location.folder ? { folder: location.folder } : {}) },
      beforeCommit,
      parentIdentity,
    );
  }

  private readTemplateSource(rel: string): Buffer {
    if (!isTemplateSource(rel)) throw errors.invalidInput("请选择 Vault 内的 Markdown 文件");
    const absolute = resolveReadableAsset(this.d.files.root, rel);
    if (!statSync(absolute).isFile()) throw errors.invalidInput("请选择 Vault 内的 Markdown 文件");
    return readFileSync(absolute);
  }

  templatePaths(): string[] {
    return this.allFiles().filter(isLocalTemplate).sort();
  }

  async importTemplate(
    sourcePath: string,
    expectedVersion?: string,
    assertDestination?: (path: string) => void,
  ): Promise<{ path: string }> {
    const source = normalizeRelPath(sourcePath);
    const parent = path.dirname(source);
    if (path.basename(parent) === TEMPLATE_FOLDER) throw errors.invalidInput("这已经是模板文件");
    const bytes = this.readTemplateSource(source);
    if (expectedVersion !== undefined) {
      const version = versionOf(bytes);
      if (version !== expectedVersion) throw errors.versionConflict(version);
    }
    const folder = path.join(parent, TEMPLATE_FOLDER);
    assertDestination?.(folder);
    if (parent !== ".") resolveReadableAsset(this.d.files.root, parent);
    if (this.d.files.exists(folder)) {
      const absolute = resolveReadableAsset(this.d.files.root, folder);
      if (!statSync(absolute).isDirectory()) throw errors.nameConflict("目标模板目录已被同名文件占用");
    }
    const title = path.basename(source).replace(/\.mdx?$/i, "");
    const error = validateName(title);
    if (error) throw errors.invalidInput(error);
    let rel = path.join(folder, `${title}.md`);
    for (let suffix = 2; this.creationPathTaken(rel); suffix++) rel = path.join(folder, `${title}-${suffix}.md`);
    await this.writeNewNote(rel, bytes);
    return { path: rel };
  }

  async create(
    input: {
      name: string;
      folder?: string;
      template?: NoteTemplate;
      templatePath?: string;
      body?: string;
    },
    beforeCommit?: () => void,
    expectedParentIdentity?: string,
  ): Promise<{ path: string; id: string }> {
    const nameErr = validateName(input.name.replace(/\.md$/i, ""));
    if (nameErr) throw errors.invalidInput(nameErr);
    const base = input.name.replace(/\.md$/i, "").trim();
    const folder = input.folder ? normalizeRelPath(input.folder) : "";
    if (folder) this.assertValidSegments(folder);
    const rel = `${folder ? `${folder}/` : ""}${base}.md`;
    this.assertUnprotectedDestination(rel);
    const templatePath = input.templatePath === undefined ? undefined : normalizeRelPath(input.templatePath);
    if (templatePath !== undefined && (input.template !== undefined || !isLocalTemplate(templatePath))) {
      throw errors.invalidInput("请选择一个内置模板或 Vault 本地模板");
    }
    const template = input.template ?? "blank";
    let bytes =
      templatePath === undefined ? Buffer.from(renderTemplate(template, base)) : this.readTemplateSource(templatePath);
    if (input.body !== undefined && templatePath === undefined && template === "blank") bytes = Buffer.from(input.body);
    else if (input.body) bytes = Buffer.concat([bytes, Buffer.from(`\n\n${input.body}`)]);
    await this.writeNewNote(rel, bytes, beforeCommit, expectedParentIdentity);
    return { path: rel, id: await this.ensureId(rel) };
  }

  /**
   * 写入附件：`notePath` 给定时落在该笔记旁的 `attachments/`（编辑器粘贴 / 拖入），`dir` 给定时直接落在该目录（文件树拖入）。
   * 同名同内容 → 复用并标记 deduped；同名不同内容 → `名-1.ext`。写入走 OperationLog（不覆盖第三方改动、可恢复）。
   */
  async attach(input: {
    notePath?: string;
    dir?: string;
    name: string;
    bytes: Uint8Array;
  }): Promise<{ path: string; size: number; deduped: boolean }> {
    if (input.bytes.byteLength === 0) throw errors.invalidInput("附件是空文件");
    if (input.bytes.byteLength > MAX_ATTACH_BYTES)
      throw errors.invalidInput(`附件超过 ${MAX_ATTACH_BYTES / 1024 / 1024} MiB 上限`);
    const name = sanitizeAttachmentName(input.name);
    if (!isAllowedAttachment(name)) throw errors.invalidInput(`不支持的附件类型：${name}`);
    let dir: string;
    if (input.dir !== undefined && input.dir !== "") dir = normalizeRelPath(input.dir);
    else if (input.notePath) {
      const noteDir = path.dirname(normalizeRelPath(input.notePath));
      dir = `${noteDir === "." ? "" : `${noteDir}/`}${ATTACH_DIR}`;
    } else dir = ATTACH_DIR;
    if (dir) this.assertValidSegments(dir);
    if (hasProtectedSegment(dir)) throw errors.invalidInput("不能把附件写进受保护目录");
    const at = (n: string) => (dir ? `${dir}/${n}` : n);
    const wanted = at(name);
    this.assertUnprotectedDestination(wanted);
    const existing = this.findCaseInsensitive(wanted);
    if (existing && this.d.files.currentVersion(existing) === versionOf(input.bytes))
      return { path: existing, size: input.bytes.byteLength, deduped: true };
    const final = uniqueName(name, (n) => this.findCaseInsensitive(at(n)) !== null);
    const rel = at(final);
    await this.d.ops.run(`attach-${randomUUID()}`, "attach", [
      { action: "write", path: rel, bytes: input.bytes, expectedVersion: null },
    ]);
    this.d.index.refreshPaths([rel]);
    return { path: rel, size: input.bytes.byteLength, deduped: false };
  }

  private duplicateDestination(rel: string, ext: string): string {
    const dir = path.dirname(rel);
    const base = path.basename(rel, ext);
    for (let suffix = 0; suffix < 100; suffix++) {
      const name = `${base} · 副本${suffix ? ` (${suffix})` : ""}${ext}`;
      const dest = path.join(dir, name);
      if (!this.creationPathTaken(dest)) return dest;
    }
    throw errors.nameConflict(rel);
  }

  /** 在状态目录备妥字节，再由 OperationLog 将整棵树移入目标路径。 */
  private async duplicateFolder(
    rel: string,
    validate?: (child: string) => void,
  ): Promise<{ path: string; id: string; paths: string[] }> {
    const dest = this.duplicateDestination(rel, "");
    const key = dest.toLowerCase();
    this.pendingCreations.add(key);
    try {
      return await this.copyFolderTo(rel, dest, validate);
    } finally {
      this.pendingCreations.delete(key);
    }
  }

  private async copyFolderTo(
    rel: string,
    dest: string,
    validate?: (child: string) => void,
  ): Promise<{ path: string; id: string; paths: string[] }> {
    const children = this.filesUnder(rel, validate && { validate });
    const copies = hostPath.join(this.d.stateDir, "notes", "copies");
    mkdirSync(copies, { recursive: true });
    const staging = mkdtempSync(hostPath.join(copies, "copy-"));
    const copied: string[] = [];
    const folders: string[] = [dest];
    try {
      for (const child of children) {
        const suffix = child.slice(rel.length + 1);
        const target = hostPath.join(staging, ...suffix.split("/"));
        if (lstatSync(this.d.files.abs(child)).isDirectory()) {
          mkdirSync(target);
          folders.push(`${dest}/${suffix}`);
          continue;
        }
        const source = this.d.files.read(child);
        if (!source) continue;
        writeFileSync(target, source.bytes, { flag: "wx" });
        copied.push(`${dest}/${suffix}`);
      }
      const list = new Set(this.folders());
      for (const dir of folders) if (!copied.some((file) => file.startsWith(`${dir}/`))) list.add(dir);
      await this.d.ops.run(`copy-${randomUUID()}`, "duplicate-folder", [
        this.jsonStep(FOLDERS, [...list].sort()),
        { action: "rename", from: this.relativeStatePath(staging), path: dest },
      ]);
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
    this.d.index.refreshPaths(copied);
    return { path: dest, id: "", paths: copied };
  }

  duplicate(rel: string, validate?: (child: string) => void): Promise<{ path: string; id: string; paths?: string[] }> {
    const copy = this.duplicateQueue.then(() => this.duplicateEntry(normalizeRelPath(rel), validate));
    this.duplicateQueue = copy.catch(() => undefined);
    return copy;
  }

  private async duplicateEntry(
    rel: string,
    validate?: (child: string) => void,
  ): Promise<{ path: string; id: string; paths?: string[] }> {
    this.d.files.assertWritable();
    const absolute = resolveReadableAsset(this.d.files.root, rel);
    if (statSync(absolute).isDirectory()) return this.duplicateFolder(rel, validate);
    const src = this.d.files.read(rel);
    if (!src) throw errors.notFound(`文件不存在：${rel}`);
    const dest = this.duplicateDestination(rel, path.extname(rel));
    const id = newId("note");
    const key = dest.toLowerCase();
    this.pendingCreations.add(key);
    try {
      await this.d.ops.run(`copy-${randomUUID()}`, "duplicate-file", [
        { action: "write", path: dest, bytes: src.bytes, expectedVersion: null },
        this.jsonStep(IDENTITIES, { ...this.identities(), [dest]: id }),
      ]);
      this.d.index.refreshPaths([dest]);
      return { path: dest, id };
    } finally {
      this.pendingCreations.delete(key);
    }
  }

  // ---- 重命名 / 移动 ----
  async rename(rel: string, newName: string): Promise<MoveResult> {
    const err = validateName(newName.replace(/\.md$/i, ""));
    if (err) throw errors.invalidInput(err);
    const dir = path.dirname(rel) === "." ? "" : `${path.dirname(rel)}/`;
    const isDir = existsSync(this.d.files.abs(rel)) && statSync(this.d.files.abs(rel)).isDirectory();
    const ext = isDir ? "" : path.extname(rel);
    const finalName = isDir ? newName : withExtension(newName, ext);
    return this.moveEntry(rel, `${dir}${finalName}`);
  }

  async move(rel: string, targetDir: string): Promise<MoveResult> {
    const dir = targetDir ? normalizeRelPath(targetDir) : "";
    if (dir && !statSync(this.d.files.abs(dir), { throwIfNoEntry: false })?.isDirectory()) {
      throw errors.notFound(`目标文件夹不存在：${dir}`);
    }
    return this.moveEntry(rel, `${dir ? `${dir}/` : ""}${path.basename(rel)}`);
  }

  /** 移动或改名到完整的目标路径（双链改写与笔记 id 迁移都在这里完成）；档案层先算好不重名的目标。 */
  async moveEntry(from: string, to: string): Promise<MoveResult> {
    this.d.files.assertWritable();
    from = normalizeRelPath(from);
    to = normalizeRelPath(to);
    if (from === to) return { moved: {}, rewrittenFiles: [], ambiguous: [] };
    const fromArchive = archiveSegments(from);
    if (fromArchive) assertUnlinkedPath(this.d.files, from);
    const source = fromArchive?.length ? this.d.files.abs(from) : resolveReadableAsset(this.d.files.root, from);
    this.assertUnprotectedDestination(to);
    const isDir = lstatSync(this.d.files.abs(from)).isDirectory();
    if (isDir && (to === from || to.startsWith(`${from}/`))) throw errors.invalidInput("不能把文件夹移入自身或其后代");
    const caseOnly = from.toLowerCase() === to.toLowerCase();
    const existing = this.findCaseInsensitive(to);
    if (existing && (!caseOnly || existing !== from)) throw errors.nameConflict(to);

    const under = (p: string) => p.startsWith(`${from}/`);
    const checkLink = (child: string) => {
      const entry = this.d.files.abs(child);
      const raw = readlinkSync(entry);
      const oldTarget = resolveReadableAsset(this.d.files.root, child);
      const newRoot = this.d.files.abs(to);
      const childAfter = newRoot + child.slice(from.length);
      const inside = (root: string, target: string) => target === root || target.startsWith(root + hostPath.sep);
      const expected = isDir && inside(source, oldTarget) ? newRoot + oldTarget.slice(source.length) : oldTarget;
      const oldLexical = hostPath.resolve(hostPath.dirname(entry), raw);
      const newLexical = hostPath.resolve(hostPath.dirname(childAfter), raw);
      const expectedLexical =
        isDir && inside(this.d.files.abs(from), oldLexical)
          ? newRoot + oldLexical.slice(this.d.files.abs(from).length)
          : oldLexical;
      // Alias chains and paths with traversal through links cannot be verified by lexical comparison.
      if (
        newLexical !== expectedLexical ||
        (oldLexical !== oldTarget && (newLexical !== oldLexical || expected !== oldTarget))
      ) {
        throw errors.invalidInput(`移动会改变相对或间接符号链接的指向：${child}`);
      }
    };
    if (lstatSync(this.d.files.abs(from)).isSymbolicLink()) checkLink(from);
    const actualFiles = isDir
      ? this.filesUnder(from, {
          includeDirectories: false,
          validate: (child, symlink) => {
            if (hasProtectedSegment(child)) throw errors.permissionDenied(child);
            if (symlink) checkLink(child);
          },
        })
      : [from];
    const all = [...new Set([...this.allFiles().filter((p) => !isDir || !under(p)), ...actualFiles])];
    const moves = new Map(actualFiles.map((p) => [p, to + p.slice(from.length)]));
    const folderMoves = isDir ? new Map([[from, to]]) : undefined;

    const steps: OpStep[] = [];
    const rewritten: string[] = [];
    const ambiguous = new Set<string>();
    const ids = this.identities();
    for (const p of all) {
      if (!(isNoteFile(p) || isTaskFile(p))) continue;
      const absolute = this.d.files.abs(p);
      if (!lstatSync(absolute, { throwIfNoEntry: false })?.isFile()) continue;
      const f = this.d.files.read(p);
      if (!f) continue;
      const text = decodeUtf8(f.bytes);
      if (text === null) continue;
      const newPath = moves.get(p) ?? p;
      const r = rewriteFile(p, text, {
        filePath: p,
        newFilePath: newPath,
        moves,
        allPaths: all,
        ...(folderMoves ? { folderMoves } : {}),
      });
      r.ambiguous.forEach((a) => ambiguous.add(a));
      if (r.changes > 0) {
        steps.push({ action: "write", path: p, bytes: Buffer.from(r.text), expectedVersion: f.version });
        rewritten.push(newPath);
      }
    }
    for (const [o, n] of moves) {
      steps.push(...(this.d.draftMoveSteps?.(o, n) ?? []));
      if (ids[o]) {
        ids[n] = ids[o] as string;
        delete ids[o];
      }
    }
    const folderList = this.folders().map((f) => (f === from || under(f) ? to + f.slice(from.length) : f));
    steps.push(this.jsonStep(IDENTITIES, ids), this.jsonStep(FOLDERS, folderList));
    const hiddenStep = this.displayRules.moveStep(from, to);
    if (hiddenStep) steps.push(hiddenStep);
    // 改写旧路径的双链并保留备份，再通过一次物理移动保留目录内的所有条目。
    steps.push({ action: "rename", from, path: to, ...(caseOnly ? { caseOnly: true as const } : {}) });
    await this.d.ops.run(
      `mv-${randomUUID()}`,
      caseOnly ? "rename-case" : isDir ? "move-folder" : "move-file",
      dedupeWrites(steps),
    );
    const moved = isDir
      ? this.filesUnder(to, { includeDirectories: false }).map((p) => [from + p.slice(to.length), p] as const)
      : ([[from, to]] as const);
    this.d.index.refreshPaths([...new Set([...moves.keys(), ...moved.flat(), ...rewritten])]);
    const remapped = Object.fromEntries(moved.length ? moved : [[from, to]]);
    await this.d.onMoved?.(remapped);
    return { moved: remapped, rewrittenFiles: rewritten, ambiguous: [...ambiguous] };
  }

  async delete(rel: string, options: DeletionOptions): Promise<SystemDeletionResult> {
    const norm = normalizeRelPath(rel);
    const under = this.d.index.entries(norm).map((entry) => entry.path);
    const result = await this.d.deletion.remove(norm, options);
    if (result.status === "removed") {
      this.d.index.refreshPaths([...new Set([norm, ...under])]);
      await this.d.files.withCommit([IDENTITIES, FOLDERS], async (write) => {
        const subtree = (p: string) => p === norm || p.startsWith(`${norm}/`);
        const ids = this.identities();
        const removed = Object.keys(ids).filter((p) => subtree(p) && !this.d.files.exists(p));
        for (const path of removed) delete ids[path];
        if (removed.length)
          await write(IDENTITIES, Buffer.from(JSON.stringify(ids, null, 2)), {
            expectedVersion: this.d.files.currentVersion(IDENTITIES),
          });
        const folders = this.folders();
        const kept = folders.filter((p) => !subtree(p) || this.d.files.exists(p));
        if (kept.length !== folders.length)
          await write(FOLDERS, Buffer.from(JSON.stringify(kept, null, 2)), {
            expectedVersion: this.d.files.currentVersion(FOLDERS),
          });
      });
    }
    return result;
  }

  private versionedStateStep(
    rel: string,
    value: unknown,
  ): Extract<OpStep, { action: "write" }> & { expectedVersion: string | null } {
    return { ...this.jsonStep(rel, value), expectedVersion: this.d.files.currentVersion(rel) };
  }

  // ---- 日记 ----
  openDaily(dateIso: string): Promise<{ path: string; created: boolean }> {
    return this.dailyAt(dateIso);
  }
  private async dailyAt(date: string): Promise<{ path: string; created: boolean }> {
    if (!z.iso.date().safeParse(date).success) throw errors.invalidInput("请输入有效的 YYYY-MM-DD 日期");
    const rel = dailyNotePath(date);
    if (this.d.files.exists(rel)) return { path: rel, created: false };
    mkdirSync(this.d.files.abs("日记"), { recursive: true }); // 日记目录被删除时重建
    try {
      await this.d.files.write(rel, Buffer.from(renderTemplate("daily", `${date} · 每日笔记`)), {
        expectedVersion: null,
      });
    } catch (error) {
      if ((error as { code?: string })?.code !== "NAME_CONFLICT" || !this.d.files.read(rel)) throw error;
      return { path: rel, created: false };
    }
    await this.ensureId(rel);
    this.d.index.refreshPaths([rel]);
    return { path: rel, created: true };
  }

  /** 编辑器保存：必须带 expectedVersion，冲突时返回 VERSION_CONFLICT。 */
  async save(
    rel: string,
    text: string,
    expectedVersion: string,
    beforeCommit?: () => void,
  ): Promise<{ version: string; previous: { text: string; version: string }; noteIndex?: NoteIndexDelta }> {
    const norm = normalizeRelPath(rel);
    const file = this.d.files.read(norm);
    if (!file) throw errors.notFound(`文件不存在：${rel}`);
    const previous = { text: requireUtf8(file.bytes), version: file.version };
    const properties = parseFrontmatter(previous.text).data;
    const locked = managedKnowledgePropertyKeys(properties);
    if (locked.length) {
      const next = parseFrontmatter(text);
      if (next.errors.length || locked.some((key) => !isDeepStrictEqual(properties[key], next.data[key]))) {
        throw errors.permissionDenied("由知识库记忆服务维护的属性为只读");
      }
    }
    if (file.bytes.includes(0)) throw errors.invalidInput("不能把二进制文件当作文本覆盖");
    if (textViewerLimit(norm) === HTML_LIMIT && Buffer.byteLength(text, "utf8") > HTML_LIMIT)
      throw errors.invalidInput("HTML 正文超过 8 MiB，请缩小内容后重试保存");
    const managed = locked.length
      ? await this.saveKnowledgePage?.(norm, text, expectedVersion, beforeCommit)
      : undefined;
    const r =
      managed ??
      (await this.d.files.write(norm, Buffer.from(text), { expectedVersion, ...(beforeCommit && { beforeCommit }) }));
    const index = this.d.index;
    const before = index.treeRevision;
    const previousEntry = index.entry(norm);
    const tags = index.tagsOf(norm);
    index.refreshPaths([norm]);
    const entry = index.entry(norm);
    const revision = index.treeRevision;
    const updatedTags = index.tagsOf(norm);
    const noteIndex =
      previousEntry?.type === "file" && entry?.type === "file" && revision <= before + 1
        ? {
            before,
            revision,
            entry,
            tagsChanged: tags.length !== updatedTags.length || tags.some((tag, i) => tag !== updatedTags[i]),
          }
        : undefined;
    return { ...r, previous, ...(noteIndex && { noteIndex }) };
  }

  list(
    filter: "all" | "favorites" | "daily" | { tag: string | null },
  ): { path: string; id: string | null; title: string; favorite?: boolean; tags?: string[] }[] {
    const ids = this.identities();
    const fav = new Set(this.favorites());
    return this.allFiles()
      .filter(isNoteFile)
      .filter((p) => {
        if (filter === "all") return true;
        if (filter === "favorites") return fav.has(ids[p] ?? "");
        if (filter === "daily") return p.startsWith("日记/");
        const tags = this.d.index.tagsOf(p);
        return filter.tag === null ? tags.length > 0 : tags.includes(filter.tag);
      })
      .map((p) => ({
        path: p,
        id: ids[p] ?? null,
        title: folderNoteDir(p) !== null ? path.basename(folderNoteDir(p) as string) : path.basename(p, ".md"),
        favorite: fav.has(ids[p] ?? ""),
        tags: this.d.index.tagsOf(p),
      }));
  }

  read(rel: string): { path: string; text: string; version: string } {
    const norm = normalizeRelPath(rel);
    const limit = textViewerLimit(norm);
    const f = limit === null ? this.d.files.read(norm) : readAsset(this.d.files.root, norm, 0, limit, undefined, limit);
    if (!f) throw errors.notFound(`文件不存在：${rel}`);
    const text = requireUtf8(f.bytes);
    if (text.includes("\0")) throw errors.invalidInput(unsupportedEncoding);
    return { path: rel, text, version: limit === null ? f.version : versionOf(f.bytes) };
  }

  private encodingFile(rel: string) {
    const limit = textViewerLimit(rel);
    if (limit === null) throw errors.invalidInput("只能探测受支持的文本文件");
    const { bytes } = readAsset(this.d.files.root, rel, 0, limit, undefined, limit);
    const state = textEncodingOf(bytes);
    const encodings =
      state === "encoding"
        ? legacyTextEncodings
        : state === "binary" && limit !== NO_EXT_TEXT_PROBE_LIMIT
          ? (["utf-16le", "utf-16be"] as const)
          : [];
    return { bytes, state, encodings, version: versionOf(bytes), limit };
  }

  inspectEncoding(rel: string) {
    const { state, encodings, version } = this.encodingFile(normalizeRelPath(rel));
    return { state, encodings: [...encodings], version };
  }

  private decodedEncoding(rel: string, encoding: LegacyTextEncoding, expectedVersion: string) {
    const file = this.encodingFile(rel);
    if (file.version !== expectedVersion) throw errors.versionConflict(file.version);
    if (!file.encodings.some((candidate) => candidate === encoding))
      throw errors.invalidInput("此文件无需转换编码或不支持所选编码");
    const [first, second] = file.bytes;
    if (
      (first === 0xff && second === 0xfe && encoding !== "utf-16le") ||
      (first === 0xfe && second === 0xff && encoding !== "utf-16be")
    ) {
      throw errors.invalidInput("所选编码与文件的 UTF-16 BOM 不符");
    }
    let text: string;
    try {
      text = new TextDecoder(encoding, { fatal: true }).decode(file.bytes);
    } catch {
      throw errors.invalidInput("无法按所选编码无损解码文件");
    }
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0c && code !== 0x0d) {
        throw errors.invalidInput("解码结果包含二进制内容，请检查所选编码");
      }
    }
    const converted = Buffer.from(text);
    if (converted.length > file.limit) throw errors.invalidInput("转换后的 UTF-8 文本超过此文件类型的容量上限");
    return { ...file, converted, text };
  }

  previewEncoding(rel: string, encoding: LegacyTextEncoding, version: string): { text: string; truncated: boolean } {
    const { text } = this.decodedEncoding(normalizeRelPath(rel), encoding, version);
    return { text: text.slice(0, 4000), truncated: text.length > 4000 };
  }

  async convertEncoding(
    rel: string,
    encoding: LegacyTextEncoding,
    expectedVersion: string,
  ): Promise<{ version: string }> {
    const norm = normalizeRelPath(rel);
    this.d.files.assertWritable();
    const { bytes, converted, limit } = this.decodedEncoding(norm, encoding, expectedVersion);
    const version = this.d.files.replaceRecoverably(norm, bytes, converted, limit, this.d.stateDir);
    this.d.index.refreshPaths([norm]);
    return { version };
  }

  backlinks(rel: string): { path: string; title: string }[] {
    return this.d.index.backlinks(rel);
  }
}

/** 同一路径的多个 write 步骤只保留最后一个（例如 identities.json）。 */
function dedupeWrites(steps: OpStep[]): OpStep[] {
  const lastWrite = new Map<string, number>();
  steps.forEach((s, i) => {
    if (s.action === "write") lastWrite.set(s.path, i);
  });
  return steps.filter((s, i) => s.action !== "write" || lastWrite.get(s.path) === i);
}
