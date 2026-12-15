import { createHash, randomInt, randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readdirSync, rmdirSync, statSync } from "node:fs";
import path from "node:path/posix";
import {
  ARCHIVE_ROOT as ROOT,
  archiveSegments,
  errors,
  fieldNameProblem,
  fieldValueProblem,
  HuhuError,
  isHuhuError,
  normalizeFieldName,
  RESERVED_FIELD_NAMES,
  type InboxArchiveCommit,
  type ArchiveDetailDto,
  type ArchiveDto,
  type ArchiveFieldDef,
  type ArchiveTypeDto,
  type EventPayload,
  type EventType,
} from "@huhu/contracts";
import {
  frontmatterScalarSources,
  inspectSystemDeletion,
  normalizeRelPath,
  parseFrontmatter,
  parseWikiLinks,
  patchFrontmatter,
  publicationIdentity,
  renameFrontmatterKeys,
  replaceBody,
  resolveFolderLink,
  sanitizeTitle,
  versionOf,
  type DeletionOptions,
  type OperationLog,
  type OpStep,
  type VaultFiles,
  type VaultIndex,
} from "@huhu/vault";
import { validateName } from "../../shared/templates.js";
import type { NotesService } from "../service.js";
import { unsupportedEncoding } from "../../shared/text-encoding.js";
import { assertUnlinkedPath } from "../vault-path.js";
import { decodeUtf8 } from "../text-encoding.js";

export interface ArchivesDeps {
  files: VaultFiles;
  ops: OperationLog;
  index: VaultIndex;
  notes: NotesService;
  publish<T extends EventType>(type: T, payload: EventPayload<T>): void;
  now(): Date;
}

const INDEX = "index.md";
const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
const CODES = "abcdefghijklmnopqrstuvwxyz0123456789";
const randomCode = (): string => Array.from({ length: 4 }, () => CODES[randomInt(CODES.length)]).join("");
const isReservedKey = (k: string): boolean => (RESERVED_FIELD_NAMES as readonly string[]).includes(k.toLowerCase()) || k.toLowerCase().startsWith("huhu");

type FieldInput = Record<string, unknown>;

/**
 * 档案根下的 `<类型>/<名称>/` 下的文件夹笔记（判定只看路径）：
 * 类型文件夹的 `index.md` 是字段模板，档案文件夹的 `index.md` 存字段值与正文。
 * 枚举不依赖索引（空文件夹不进索引快照），直接读取档案根下两层目录。
 */
export class ArchivesService {
  constructor(private readonly d: ArchivesDeps) {}

  // ---- 路径与磁盘 ----
  private abs(rel: string): string {
    if (!archiveSegments(rel)) throw errors.permissionDenied(rel);
    assertUnlinkedPath(this.d.files, rel);
    return this.d.files.abs(rel);
  }
  private isDir(rel: string): boolean {
    const a = this.abs(rel);
    return existsSync(a) && statSync(a).isDirectory();
  }
  private dirNames(rel: string): string[] {
    if (!this.isDir(rel)) return [];
    return readdirSync(this.abs(rel), { withFileTypes: true })
      .filter((e) => e.isDirectory() && archiveSegments(`${rel}/${e.name}`))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b));
  }
  private readText(rel: string) {
    this.abs(rel);
    const f = this.d.files.read(rel);
    if (!f) return null;
    const text = f.bytes.includes(0) ? null : decodeUtf8(f.bytes);
    return { text, version: f.version };
  }

  private text(rel: string) {
    const f = this.readText(rel);
    if (f?.text === null) throw errors.invalidInput(`${rel}：${unsupportedEncoding}`);
    return f && { text: f.text, version: f.version };
  }

  private encodingIssue(rel: string) {
    return { path: rel, message: `${rel}：${unsupportedEncoding}` };
  }
  private nameTaken(parent: string, name: string, except?: string): boolean {
    const abs = this.abs(parent);
    if (!existsSync(abs)) return false;
    const lower = name.toLowerCase();
    return readdirSync(abs).some((n) => n.toLowerCase() === lower && n.toLowerCase() !== (except ?? "").toLowerCase());
  }
  /** 清理名称；同级已有同名（不区分大小写）则追加 `-xxxx` 随机码，随机码此后就是名称的一部分。`except` 是正在改名的文件夹自身。 */
  private uniqueName(parent: string, raw: string, except?: string): string {
    const base = sanitizeTitle(raw, "");
    if (!base) throw errors.invalidInput("名称必填");
    const err = validateName(base);
    if (err) throw errors.invalidInput(err);
    if (!this.nameTaken(parent, base, except)) return base;
    const stem = [...base].slice(0, 75).join("");
    for (;;) {
      const candidate = `${stem}-${randomCode()}`;
      if (!this.nameTaken(parent, candidate, except)) return candidate;
    }
  }
  private typeDir(input: string): string {
    const norm = normalizeRelPath(input.replace(/\/+$/, ""));
    const rel = norm.includes("/") ? norm : `${ROOT}/${norm}`;
    if (archiveSegments(rel)?.length !== 1 || !this.isDir(rel)) throw errors.notFound(`档案类型不存在：${input}`);
    return rel;
  }
  private archiveDir(input: string): { dir: string; type: string } {
    const rel = normalizeRelPath(input.replace(/\/+$/, "").replace(/\/index\.md$/i, ""));
    if (archiveSegments(rel)?.length !== 2 || !this.isDir(rel)) throw errors.notFound(`档案不存在：${input}`);
    return { dir: rel, type: path.dirname(rel) };
  }
  private touch(paths: string[]): void {
    this.d.index.refreshPaths(paths);
  }
  private emit(dir: string, op: "created" | "updated" | "deleted"): void {
    const p = `${dir}/`;
    this.d.publish("entity.changed", { kind: "archive", id: p, path: p, noteId: this.d.notes.noteId(`${dir}/${INDEX}`), op });
  }

  // ---- 类型 ----
  private template(typeDir: string, allowEncodingIssue = false, strict = false): Pick<ArchiveTypeDto, "icon" | "fields" | "templateVersion" | "encodingIssue"> {
    const rel = `${typeDir}/${INDEX}`;
    const f = allowEncodingIssue ? this.readText(rel) : this.text(rel);
    if (!f) return { icon: "folder", fields: [], templateVersion: null };
    if (f.text === null) return { icon: "folder", fields: [], templateVersion: f.version, encodingIssue: this.encodingIssue(rel) };
    const fm = parseFrontmatter(f.text);
    const icon = typeof fm.data["icon"] === "string" && fm.data["icon"] ? (fm.data["icon"] as string) : "folder";
    const raw = Array.isArray(fm.data["fields"]) ? (fm.data["fields"] as unknown[]) : [];
    const fields = raw.flatMap((x): ArchiveFieldDef[] => {
      const o = x as { name?: unknown; type?: unknown };
      return typeof o?.name === "string" && (o.type === "text" || o.type === "date" || o.type === "url" || o.type === "number") ? [{ name: o.name, type: o.type }] : [];
    });
    if (strict) {
      if (fm.errors.length || (fm.data["fields"] !== undefined && !Array.isArray(fm.data["fields"])) || fields.length !== raw.length) {
        throw errors.invalidInput("档案类型模板无法解析，请检查类型字段。");
      }
      this.checkFields(fields);
    }
    return { icon, fields, templateVersion: f.version };
  }

  private toType(typeDir: string): ArchiveTypeDto {
    const t = this.template(typeDir, true);
    return { path: `${typeDir}/`, name: path.basename(typeDir), ...t, count: this.dirNames(typeDir).length, noteId: this.d.notes.noteId(`${typeDir}/${INDEX}`) };
  }

  types(): ArchiveTypeDto[] {
    return this.dirNames(ROOT).map((n) => this.toType(`${ROOT}/${n}`));
  }

  /** Snapshot for confirmation before editing or removing a type. */
  typeImpact(input: string): { version: string; affectedArchives: string[]; referencedBy: string[] } {
    const root = this.typeDir(input);
    const hash = createHash("sha256");
    const notes: string[] = [];
    const assets: string[] = [];
    const visit = (rel: string) => {
      const absolute = this.abs(rel);
      const info = lstatSync(absolute, { bigint: true });
      hash.update(JSON.stringify([rel, String(info.ino), String(info.size), String(info.mtimeNs), String(info.ctimeNs)]));
      if (info.isDirectory()) {
        for (const name of readdirSync(absolute).sort()) visit(`${rel}/${name}`);
      } else if (info.isFile()) {
        (/\.md$/i.test(rel) ? notes : assets).push(rel);
      }
    };
    visit(root);
    const affectedArchives = this.dirNames(root).map((name) => `${root}/${name}/`);
    const referencedBy = this.d.index
      .backlinksTo(notes, assets)
      .map(({ path }) => path)
      .filter((rel) => !rel.startsWith(`${root}/`))
      .sort();
    hash.update(JSON.stringify(referencedBy));
    return { version: hash.digest("hex"), affectedArchives, referencedBy };
  }

  archiveVersion(input: string): string | null {
    const { dir } = this.archiveDir(input);
    return this.readText(`${dir}/${INDEX}`)?.version ?? null;
  }

  private checkFields(fields: readonly ArchiveFieldDef[]): ArchiveFieldDef[] {
    const seen = new Set<string>();
    return fields.map((f) => {
      const name = normalizeFieldName(f.name);
      const problem = fieldNameProblem(name);
      if (problem) throw errors.invalidInput(problem);
      if (seen.has(name)) throw errors.invalidInput(`字段名「${name}」重复`);
      seen.add(name);
      return { name, type: f.type };
    });
  }

  /**
   * 新建（不传 path）或更新类型模板。字段改名由 `renames` 显式声明：同一次调用把该类型下所有档案的 from 键改为 to 键，
   * 与模板写入在一个 OperationLog 操作里完成，失败整体回滚；任一档案已有目标键或 frontmatter 无法解析时整体拒绝并列出相关文件。
   */
  async saveType(input: { path?: string; name: string; icon?: string; fields: ArchiveFieldDef[]; renames?: { from: string; to: string }[] }): Promise<ArchiveTypeDto> {
    const fields = this.checkFields(input.fields);
    if (!input.path) {
      const dirName = this.uniqueName(ROOT, input.name);
      const dir = `${ROOT}/${dirName}`;
      mkdirSync(this.abs(dir), { recursive: true });
      const text = patchFrontmatter("", { icon: input.icon ?? "folder", fields });
      await this.d.files.write(`${dir}/${INDEX}`, Buffer.from(text), { expectedVersion: null });
      await this.d.notes.ensureId(`${dir}/${INDEX}`);
      this.touch([`${dir}/${INDEX}`]);
      this.emit(dir, "created");
      return this.toType(dir);
    }
    let dir = this.typeDir(input.path);
    const cur = this.template(dir);
    const names = new Set(fields.map((f) => f.name));
    const renames = (input.renames ?? []).map((r) => ({ from: normalizeFieldName(r.from), to: normalizeFieldName(r.to) })).filter((r) => r.from !== r.to);
    for (const r of renames) if (!names.has(r.to)) throw errors.invalidInput(`改名后的字段「${r.to}」不在字段列表里`);
    const steps: OpStep[] = [];
    const written: string[] = [];
    if (renames.length > 0) {
      const problems: string[] = [];
      for (const a of this.dirNames(dir)) {
        const rel = `${dir}/${a}/${INDEX}`;
        try {
          const f = this.text(rel);
          if (!f) continue;
          const out = renameFrontmatterKeys(f.text, renames);
          if (out !== f.text) {
            steps.push({ action: "write", path: rel, bytes: Buffer.from(out), expectedVersion: f.version });
            written.push(rel);
          }
        } catch (e) {
          problems.push(`${rel}：${e instanceof Error ? e.message : String(e)}`);
        }
      }
      if (problems.length > 0) throw errors.invalidInput(`字段改名被拒绝，以下档案需要先处理：\n${problems.join("\n")}`);
    }
    const idx = `${dir}/${INDEX}`;
    const template = this.text(idx);
    const before = template?.text ?? "";
    const next = patchFrontmatter(before, { icon: input.icon ?? cur.icon, fields });
    if (next !== before || !template) {
      steps.push({ action: "write", path: idx, bytes: Buffer.from(next), expectedVersion: template?.version ?? null });
      written.push(idx);
    }
    if (steps.length > 0) await this.d.ops.run(`atype-${randomUUID()}`, "archive-template-save", steps);
    this.touch(written);
    if (written.includes(idx)) await this.d.notes.ensureId(idx);
    // 类型改名：经 notes 的移动逻辑（双链随之改写）。模板已经保存，改名失败时说明原因
    const wanted = sanitizeTitle(input.name, "");
    if (wanted && wanted.toLowerCase() !== path.basename(dir).toLowerCase()) {
      const target = this.uniqueName(ROOT, input.name, path.basename(dir));
      try {
        await this.d.notes.rename(dir, target);
        dir = `${ROOT}/${target}`;
      } catch (e) {
        throw errors.invalidInput(`字段已保存，但类型改名失败：${e instanceof Error ? e.message : String(e)}`);
      }
    } else if (wanted && wanted !== path.basename(dir)) {
      await this.d.notes.rename(dir, wanted); // 仅大小写变化
      dir = `${ROOT}/${wanted}`;
    }
    this.emit(dir, "updated");
    return this.toType(dir);
  }

  private async deleteDir(dir: string, options: DeletionOptions) {
    const result = await this.d.notes.delete(dir, options);
    if (result.status === "removed") this.emit(dir, "deleted");
    return result;
  }

  deleteType(input: string, options: DeletionOptions) {
    return this.deleteDir(this.typeDir(input), options);
  }

  // ---- 档案 ----
  private defsOf(typeDir: string): ArchiveFieldDef[] {
    return this.template(typeDir).fields;
  }

  private deletionRevision(dir: string): string | null {
    try {
      return inspectSystemDeletion(this.d.files.root, dir).revision;
    } catch (error) {
      // A protected descendant or special file blocks trashing the directory, but it can still be read.
      if (isHuhuError(error) && (error.code === "PERMISSION_DENIED" || error.code === "INVALID_INPUT")) return null;
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "EACCES" || code === "EPERM") return null;
      throw error;
    }
  }

  private toArchive(dir: string, typeDir: string, defs: ArchiveFieldDef[]): ArchiveDto & { body: string; version: string | null } {
    const deletionRevision = this.deletionRevision(dir);
    const idx = `${dir}/${INDEX}`;
    const f = this.readText(idx);
    const fields: Record<string, unknown> = {};
    const invalid: { name: string; reason: string }[] = [];
    let undef: string[] = [];
    let body = "";
    if (f && f.text !== null) {
      const fm = parseFrontmatter(f.text);
      body = fm.doc.body.replace(/^\r?\n/, "");
      if (fm.errors.length) invalid.push({ name: "frontmatter", reason: `frontmatter 无法解析：${fm.errors[0]}` });
      else {
        const src = frontmatterScalarSources(f.text);
        for (const def of defs) {
          const raw = fm.data[def.name];
          if (raw === undefined || raw === null) continue;
          const value = def.type === "text" ? (src[def.name] ?? (typeof raw === "object" ? JSON.stringify(raw) : String(raw))) : raw instanceof Date ? raw.toISOString().slice(0, 10) : raw;
          fields[def.name] = value;
          const reason = fieldValueProblem(def, value);
          if (reason) invalid.push({ name: def.name, reason });
        }
        const known = new Set(defs.map((x) => x.name));
        undef = Object.keys(fm.data).filter((k) => !known.has(k) && !isReservedKey(k));
      }
    }
    const stat = statSync(this.abs(f ? idx : dir));
    return {
      path: `${dir}/`,
      name: path.basename(dir),
      type: `${typeDir}/`,
      fields,
      undefinedFields: undef,
      invalidFields: invalid,
      noteId: this.d.notes.noteId(idx),
      updatedAt: iso(stat.mtime),
      deletionRevision,
      body,
      version: f?.version ?? null,
      ...(f?.text === null ? { encodingIssue: this.encodingIssue(idx) } : {}),
    };
  }

  list(q: { type?: string; query?: string } = {}): ArchiveDto[] {
    const typeDirs = q.type ? [this.typeDir(q.type)] : this.dirNames(ROOT).map((n) => `${ROOT}/${n}`);
    const needle = q.query?.trim().toLowerCase();
    const out: ArchiveDto[] = [];
    for (const typeDir of typeDirs) {
      const defs = this.template(typeDir, true).fields;
      for (const name of this.dirNames(typeDir)) {
        const { body, version: _v, ...dto } = this.toArchive(`${typeDir}/${name}`, typeDir, defs);
        if (needle && !`${dto.name}\n${body}\n${Object.values(dto.fields).join("\n")}`.toLowerCase().includes(needle)) continue;
        out.push(dto);
      }
    }
    return out;
  }

  read(input: string): ArchiveDetailDto {
    const { dir, type } = this.archiveDir(input);
    const a = this.toArchive(dir, type, this.template(type, true).fields);
    const files = readdirSync(this.abs(dir), { withFileTypes: true })
      .filter((e) => !e.isSymbolicLink() && archiveSegments(`${dir}/${e.name}`) && e.name !== INDEX)
      .map((e) => ({ path: `${dir}/${e.name}`, name: e.name, kind: e.isDirectory() ? ("folder" as const) : /\.md$/i.test(e.name) ? ("note" as const) : ("file" as const) }))
      .sort((x, y) => x.name.localeCompare(y.name));
    const all = new Set(
      this.d.index
        .entries()
        .filter((e) => e.type === "file")
        .map((e) => e.path),
    );
    const exists = (t: string): boolean => {
      if (t.endsWith("/")) {
        const folder = t.replace(/\/+$/, "");
        return archiveSegments(folder) ? this.isDir(folder) : this.d.index.entry(folder)?.type === "dir";
      }
      return all.has(t) || all.has(`${t}.md`) || resolveFolderLink(`${t}/`, (p) => all.has(p)) !== null || [...all].some((p) => path.basename(p, path.extname(p)) === t);
    };
    const outgoing = parseWikiLinks(a.body).map((l) => ({ target: l.target, exists: exists(l.target) }));
    const descendants = new Set([`${dir}/${INDEX}`, ...files.filter((f) => f.kind !== "folder").map((f) => f.path), ...[...all].filter((p) => p.startsWith(`${dir}/`))]);
    const notes = [...descendants].filter((p) => /\.md$/i.test(p));
    const assets = [...descendants].filter((p) => !/\.md$/i.test(p));
    const backlinks = this.d.index.backlinksTo(notes, assets).filter((b) => !b.path.startsWith(`${dir}/`));
    return { ...a, files, outgoing, backlinks };
  }

  private fieldChanges(defs: ArchiveFieldDef[], fields: FieldInput): Record<string, unknown> {
    const known = new Map(defs.map((x) => [x.name, x]));
    const changes: Record<string, unknown> = {};
    // 按模板中的字段顺序写入，文件里的键序稳定
    const order = (k: string) => defs.findIndex((x) => x.name === normalizeFieldName(k));
    for (const [rawKey, value] of Object.entries(fields).sort((a, b) => order(a[0]) - order(b[0]))) {
      const key = normalizeFieldName(rawKey);
      const def = known.get(key);
      if (!def) throw errors.invalidInput(`「${key}」不是该类型的字段`);
      const problem = fieldValueProblem(def, value);
      if (problem) throw errors.invalidInput(problem);
      changes[key] = value === undefined || value === null || value === "" ? undefined : def.type === "number" ? Number(value) : String(value);
    }
    return changes;
  }

  async create(input: { type: string; name: string; fields?: FieldInput | undefined; body?: string | undefined }, conversion?: InboxArchiveCommit & { id: string }): Promise<ArchiveDto> {
    const typeDir = this.typeDir(input.type);
    const template = this.template(typeDir, false, !!conversion);
    const defs = template.fields;
    conversion?.assertCurrent(template);
    const changes = this.fieldChanges(defs, input.fields ?? {});
    const name = conversion ? input.name : this.uniqueName(typeDir, input.name);
    if (conversion && (sanitizeTitle(name, "") !== name || validateName(name) || conversion.path !== typeDir + "/" + name + "/")) {
      throw errors.invalidInput("档案目录与收件转换预期不符");
    }
    const dir = `${typeDir}/${name}`;
    const idx = `${dir}/${INDEX}`;
    const head = patchFrontmatter("", changes, { quoted: defs.filter((x) => x.type === "text").map((x) => x.name) });
    const bytes = Buffer.from(head + (input.body ?? ""));
    if (conversion) {
      await this.createFromInbox(typeDir, name, bytes, template.templateVersion, conversion);
    } else {
      mkdirSync(this.abs(dir), { recursive: true });
      await this.d.files.write(idx, bytes, { expectedVersion: null });
      await this.d.notes.ensureId(idx);
    }
    this.touch([idx]);
    this.emit(dir, "created");
    return this.read(dir);
  }

  /** Reserve the directory exclusively, then recheck both callers and the template at each publication. */
  private async createFromInbox(type: string, name: string, bytes: Buffer, templateVersion: string | null, commit: InboxArchiveCommit & { id: string }) {
    const dir = type + "/" + name;
    const idx = dir + "/" + INDEX;
    const identity = (rel: string) => {
      const info = lstatSync(this.abs(rel), { bigint: true, throwIfNoEntry: false });
      return info?.isDirectory() ? publicationIdentity(info) : null;
    };
    const parent = identity(type);
    const key = name.normalize().toLowerCase();
    const targetVersion = versionOf(bytes);
    const updatedVersion = versionOf(commit.source.bytes);
    let owned: string | null = null;
    const check = (phase: "reserved" | "document" | "source") => {
      const live = this.template(type, false, true);
      commit.assertCurrent(live);
      assertUnlinkedPath(this.d.files, commit.source.path);
      if (!parent || identity(type) !== parent || live.templateVersion !== templateVersion || !this.dirNames(ROOT).includes(path.basename(type))) {
        throw errors.invalidInput("档案类型或字段已变化，请重新读取类型并确认字段。");
      }
      const matches = readdirSync(this.abs(type)).filter((entry) => entry.normalize().toLowerCase() === key);
      if (owned === null ? matches.length > 0 : matches.length !== 1 || identity(dir) !== owned) throw errors.nameConflict(dir);
      this.abs(idx);
      if (phase !== "reserved" && this.d.files.currentVersion(idx) !== targetVersion) throw errors.nameConflict(dir);
      const current = this.d.files.currentVersion(commit.source.path);
      if (current !== (phase === "source" ? updatedVersion : commit.source.expectedVersion)) throw errors.versionConflict(current ?? "");
    };
    check("reserved");
    try {
      await this.d.notes.createConversionDocument(idx, bytes, commit.id, {
        commit,
        hooks: {
          beforeCommit: () => check("reserved"),
          afterPrepare: () => {
            try {
              mkdirSync(this.abs(dir));
            } catch (error) {
              if ((error as NodeJS.ErrnoException).code === "EEXIST") throw errors.nameConflict(dir);
              throw error;
            }
            owned = identity(dir);
            if (!owned) throw errors.invalidInput("无法确认新建档案目录的身份");
          },
          beforePublish: (index) => check(index === 0 ? "reserved" : "document"),
          beforeFinalize: () => check("source"),
        },
      });
    } catch (error) {
      // OperationLog rolls back files. Only release our own still-empty directory, never another writer's content.
      const operation = this.d.ops.load("inbox-convert-" + commit.id);
      if (owned && operation?.state === "rolled_back") {
        try {
          if (identity(dir) === owned) rmdirSync(this.abs(dir));
        } catch {
          // Keep the original operation ID and recovery instructions if the directory changed.
        }
      }
      throw error;
    }
  }

  /**
   * 条件写 index.md（字段与已有值合并，removeKeys 删除未定义字段），然后按需移动文件夹改名。
   * 改名失败时字段的修改保留，错误里说明改名没有成功。
   */
  async update(input: { path: string; expectedVersion?: string | undefined; fields?: FieldInput | undefined; body?: string | undefined; name?: string | undefined; removeKeys?: string[] | undefined }): Promise<ArchiveDto> {
    const { dir, type } = this.archiveDir(input.path);
    const defs = this.defsOf(type);
    const idx = `${dir}/${INDEX}`;
    const cur = this.text(idx);
    if (cur === null && input.expectedVersion !== undefined) throw errors.notFound(`文件不存在：${idx}`);
    const changes = this.fieldChanges(defs, input.fields ?? {});
    for (const k of input.removeKeys ?? []) {
      if (isReservedKey(k)) throw errors.invalidInput(`「${k}」不能删除`);
      changes[k] = undefined;
    }
    const touched = Object.keys(changes).length > 0 || input.body !== undefined;
    if (touched) {
      let text = cur?.text ?? "";
      try {
        text = patchFrontmatter(text, changes, { quoted: defs.filter((x) => x.type === "text").map((x) => x.name) });
      } catch (e) {
        throw errors.invalidInput(e instanceof Error ? e.message : String(e));
      }
      if (input.body !== undefined) text = replaceBody(text, input.body);
      if (text !== (cur?.text ?? "")) {
        await this.d.files.write(idx, Buffer.from(text), { expectedVersion: input.expectedVersion ?? cur?.version ?? null });
        await this.d.notes.ensureId(idx);
        this.touch([idx]);
      }
    }
    let finalDir = dir;
    if (input.name !== undefined) {
      const wanted = sanitizeTitle(input.name, "");
      if (!wanted) throw errors.invalidInput("名称必填");
      if (wanted !== path.basename(dir)) {
        const target = wanted.toLowerCase() === path.basename(dir).toLowerCase() ? wanted : this.uniqueName(type, input.name, path.basename(dir));
        try {
          await this.d.notes.rename(dir, target);
          finalDir = `${type}/${target}`;
        } catch (e) {
          this.emit(dir, "updated");
          throw errors.invalidInput(`字段已保存，但改名没有成功：${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }
    this.emit(finalDir, "updated");
    const { body: _b, version: _v, ...dto } = this.toArchive(finalDir, type, defs);
    return dto;
  }

  /** 移到另一个类型：移动文件夹（重名先算好随机码），值不变，不做字段映射。 */
  async move(input: { path: string; type: string }): Promise<ArchiveDto> {
    const { dir, type } = this.archiveDir(input.path);
    const target = this.typeDir(input.type);
    if (target === type) {
      const { body: _b, version: _v, ...same } = this.toArchive(dir, type, this.template(type, true).fields);
      return same;
    }
    const name = path.basename(dir);
    const finalName = this.nameTaken(target, name) ? this.uniqueName(target, name) : name;
    await this.d.notes.moveEntry(dir, `${target}/${finalName}`);
    const next = `${target}/${finalName}`;
    this.emit(next, "updated");
    const { body: _b, version: _v, ...dto } = this.toArchive(next, target, this.template(target, true).fields);
    return dto;
  }

  /** 给档案添加附件（桌面界面用）：不覆盖已有文件，重名加随机码。 */
  async addFile(input: { path: string; name: string; dataBase64: string }): Promise<{ path: string }> {
    const { dir } = this.archiveDir(input.path);
    const ext = path.extname(input.name);
    const stem = this.uniqueName(dir, path.basename(input.name, ext));
    const rel = `${dir}/${stem}${ext}`;
    this.abs(rel);
    const bytes = Buffer.from(input.dataBase64, "base64");
    if (bytes.length > 50 * 1024 * 1024) throw errors.invalidInput("附件不能超过 50 MB");
    await this.d.files.write(rel, bytes, { expectedVersion: null });
    this.touch([rel]);
    this.emit(dir, "updated");
    return { path: rel };
  }

  async delete(input: string, options: DeletionOptions & { expectedVersion: string }) {
    try {
      return await this.deleteDir(this.archiveDir(input).dir, options);
    } catch (error) {
      if (isHuhuError(error) && (error.code === "VERSION_CONFLICT" || error.code === "NOT_FOUND")) {
        throw new HuhuError(error.code, "档案已变化，请关闭对话框并重新确认删除", error.details ? { details: error.details } : {});
      }
      throw error;
    }
  }
}
