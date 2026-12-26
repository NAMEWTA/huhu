import { randomUUID } from "node:crypto";
import { lstatSync, readdirSync } from "node:fs";
import path from "node:path";
import { HuhuError, KINDS, errors, isId, newId, type IdPrefix, type KindName } from "@huhu/contracts";
import { stringify } from "yaml";
import { OperationLog, type OpStep } from "../operations.js";
import type { VaultFiles } from "../write.js";
import { versionOf } from "../write.js";
import { semanticFilename } from "./filename.js";
import { joinDocument, parseFrontmatter, patchFrontmatter, replaceBody, splitDocument } from "./frontmatter.js";

export interface Entity<T = Record<string, unknown>> {
  kind: KindName;
  id: string;
  path: string;
  version: string;
  data: T;
  body: string;
  /** schema 比当前代码新：只读显示。 */
  readOnly: boolean;
}

export type Problem = { path: string; kind: KindName; message: string } & (
  | { code: "ID_CONFLICT"; entityId: string }
  | { code: "INVALID_SCHEMA"; entityId?: string }
  | { code: "BAD_YAML" | "MISSING_ID"; entityId?: never }
);

const ID_PREFIX: Record<KindName, IdPrefix> = {
  task: "task",
  "task-run": "run",
  comment: "cmt",
  memory: "mem",
  wiki: "wiki",
};

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

type ReadModel = {
  generation: symbol;
  revision: number | undefined;
  dir: string | null;
  documents: Map<string, { version: string; value: Entity | Problem }>;
  entities: Entity[];
  byId: Map<string, Entity>;
  problems: Problem[];
  dirty: boolean;
};

export class SemanticRepository {
  private readonly models = new Map<KindName, ReadModel>();
  /** 仓储自己写盘后通知（引擎用它刷新 Vault 索引：监听器会过滤自写回声，不通知就要等重启才看得到新文件）。 */
  onWritten?: (paths: string[]) => void;

  constructor(
    private readonly files: VaultFiles,
    readonly operations: OperationLog,
    private readonly resolveDirectory: (kind: KindName) => string | null = (kind) => KINDS[kind].dir,
    private watched = false,
  ) {}

  /** 监听降级后，轮询间隙内也须读取磁盘。 */
  onWatchDegraded() {
    this.watched = false;
  }

  /** 目录事件含祖先、改名的两端。按 kind 失效，下次只重新解析版本变化的文档。 */
  invalidatePaths(paths: readonly string[]) {
    for (const model of this.models.values()) {
      const dir = model.dir;
      if (dir && paths.some((p) => !p || p === "." || dir === p || p.startsWith(dir + "/") || dir.startsWith(p + "/")))
        model.dirty = true;
    }
  }

  private written(paths: string[]) {
    this.invalidatePaths(paths);
    this.onWritten?.(paths);
  }

  /** 所有 kind 当前的问题列表（供健康中心）。 */
  problemList(): Problem[] {
    return [...this.models.keys()].flatMap((kind) => this.scanKind(kind).problems.map((problem) => ({ ...problem })));
  }

  private parse(kind: KindName, rel: string, file: { bytes: Buffer; version: string }): Entity | Problem {
    const spec = KINDS[kind];
    const text = file.bytes.toString("utf8");
    const fm = parseFrontmatter(text);
    if (fm.errors.length) {
      return {
        path: rel,
        kind,
        code: "BAD_YAML",
        message: (fm.errors[0] ?? "YAML 无法解析").split("\n")[0] ?? "YAML 无法解析",
      };
    }
    const huhu = fm.data["huhu"] as { kind?: string; id?: string; schema?: number } | undefined;
    if (!huhu?.id || huhu.kind !== kind) {
      return { path: rel, kind, code: "MISSING_ID", message: "缺少 huhu.id 或 kind 不符" };
    }
    const future = typeof huhu.schema === "number" && huhu.schema > spec.currentSchema;
    const parsed = spec.schema.safeParse(fm.data);
    if (!parsed.success && !future) {
      return {
        path: rel,
        kind,
        code: "INVALID_SCHEMA",
        ...(typeof huhu.id === "string" && isId(huhu.id, ID_PREFIX[kind]) && { entityId: huhu.id }),
        message: parsed.error.issues[0]?.message ?? "字段不符合模式",
      };
    }
    return {
      kind,
      id: huhu.id,
      path: rel,
      version: file.version,
      data: (parsed.success ? parsed.data : fm.data) as Record<string, unknown>,
      body: fm.doc.body,
      readOnly: future,
    };
  }

  private scanKind(kind: KindName, verify = false): ReadModel {
    const previous = this.models.get(kind);
    // 没有监听器的独立仓储必须逐文件核对。写入决策也不依赖监听事件的到达时机。
    const revision = this.checking ? undefined : this.operations.settledRevision;
    const strict = verify || revision === undefined;
    if (strict && previous) previous.dirty = true;
    const dir = this.resolveDirectory(kind);
    if (
      this.watched &&
      !verify &&
      revision !== undefined &&
      previous?.revision === revision &&
      !previous.dirty &&
      previous.dir === dir
    )
      return previous;
    const documents: ReadModel["documents"] = new Map();
    const spec = KINDS[kind];
    const problems: Problem[] = [];
    const found: Entity[] = [];
    for (const rel of dir ? this.documents(dir, spec.nested === true) : []) {
      if (kind === "memory" || kind === "wiki") {
        const parts = rel.slice(dir!.length + 1).split("/");
        const memory = parts[1] === "memories";
        if ((kind === "memory") !== memory || (parts.length === 2 && parts[1] === "MEMORY.md")) continue;
      }
      const file = this.files.read(rel);
      if (!file) {
        if (strict) throw errors.versionConflict("");
        continue;
      }
      const old = previous?.documents.get(rel);
      const entry = old?.version === file.version ? old : { version: file.version, value: this.parse(kind, rel, file) };
      documents.set(rel, entry);
      if ("code" in entry.value) problems.push(entry.value);
      else found.push(entry.value);
    }
    // id 冲突：两者都不参与查询
    const byId = new Map<string, Entity[]>();
    for (const e of found) byId.set(e.id, [...(byId.get(e.id) ?? []), e]);
    const ok: Entity[] = [];
    for (const group of byId.values()) {
      if (group.length === 1) ok.push(group[0] as Entity);
      else
        for (const e of group)
          problems.push({
            path: e.path,
            kind,
            code: "ID_CONFLICT",
            entityId: e.id,
            message: `id ${e.id} 被多个文件声明`,
          });
    }
    const entities = ok.sort((a, b) => a.path.localeCompare(b.path));
    const model = {
      generation: Symbol(kind),
      revision,
      dir,
      documents,
      entities,
      byId: new Map(entities.map((e) => [e.id, e])),
      problems,
      dirty: false,
    };
    this.models.set(kind, model);
    return model;
  }

  private *documents(dir: string, nested: boolean): Generator<string> {
    const absolute = this.files.abs(dir);
    if (!lstatSync(absolute, { throwIfNoEntry: false })?.isDirectory()) return;
    for (const entry of readdirSync(absolute, { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory() && nested) yield* this.documents(rel, nested);
      else if (entry.isFile() && entry.name.endsWith(".md")) yield rel;
    }
  }

  snapshotKind(kind: KindName, mode: "read" | "verify") {
    const { entities, problems } = this.scanKind(kind, mode === "verify");
    return { entities: structuredClone(entities), problems: problems.map((problem) => ({ ...problem })) };
  }

  /** A caller may reuse its own private read projection only for the exact same watched model.
   * If a caller requests one entity, verify that entity's current content before reusing the
   * watched generation. A changed or missing path requires the normal full-kind verification
   * (including duplicate IDs). Other entities retain the watched read-model contract.
   * The token is opaque, in-memory, and never shared with a verified write snapshot. */
  snapshotKindIfChanged(kind: KindName, previous?: symbol, requestedId?: string) {
    const before = this.models.get(kind);
    let model = this.scanKind(kind);
    if (requestedId !== undefined && model === before) {
      const entity = model.byId.get(requestedId);
      if (!entity || this.files.currentVersion(entity.path) !== entity.version) model = this.scanKind(kind, true);
    }
    const { generation, entities, problems } = model;
    const snapshot =
      previous === generation
        ? undefined
        : { entities: structuredClone(entities), problems: problems.map((problem) => ({ ...problem })) };
    return { generation, snapshot };
  }

  list(kind: KindName): Entity[] {
    return structuredClone(this.scanKind(kind).entities);
  }

  read(kind: KindName, id: string): Entity {
    return structuredClone(this.lookup(kind, id, false));
  }

  private lookup(kind: KindName, id: string, verify: boolean) {
    const e = this.scanKind(kind, verify).byId.get(id);
    if (!e) throw errors.notFound(`${kind} ${id} 不存在`);
    return e;
  }

  private checking = 0;

  // 单文件发布不经过 OperationLog。每次授权（包括系统重试）内的连续读取均需核盘。
  private async writeDirect(relative: string, bytes: Uint8Array, expectedVersion: string | null, check?: () => void) {
    try {
      const result = await this.files.write(relative, bytes, {
        expectedVersion,
        ...(check && {
          beforeCommit: () => {
            this.checking++;
            try {
              check();
            } finally {
              this.checking--;
            }
          },
        }),
      });
      this.written([relative]);
      return result;
    } catch (error) {
      this.invalidatePaths([relative]);
      throw error;
    }
  }

  /** 新建语义文件；由仓储写入 huhu 头。需要恢复的调用者可以提供预留的 ID。 */
  async create(
    kind: KindName,
    data: Record<string, unknown>,
    body = "",
    reservedId?: string,
    beforeCommit?: () => void,
  ): Promise<Entity> {
    const { entity, step } = this.prepareCreate(kind, data, body, reservedId);
    const { version } = await this.writeDirect(step.path, step.bytes, null, beforeCommit);
    return { ...entity, version };
  }

  /** Serialize and validate without writing so a domain operation can publish the bytes with its records. */
  prepareCreate(kind: KindName, data: Record<string, unknown>, body = "", reservedId?: string, relativeDir?: string) {
    const spec = KINDS[kind];
    const root = this.resolveDirectory(kind);
    if (!root) throw errors.invalidInput("该类型尚未启用");
    if (relativeDir && (!spec.nested || !/^[a-z][a-z0-9_-]*(\/[a-z][a-z0-9_-]*)*$/.test(relativeDir)))
      throw errors.invalidInput("语义文件目录无效");
    const prefix = ID_PREFIX[kind];
    if (reservedId !== undefined && !isId(reservedId, prefix))
      throw errors.invalidInput("预留的对象 ID 不符合文件类型");
    const id = reservedId ?? newId(prefix);
    const { huhu: _header, ...fields } = data;
    const full = { huhu: { kind, id, schema: spec.currentSchema }, ...fields };
    const parsed = spec.schema.safeParse(full);
    if (!parsed.success) throw errors.invalidInput("字段不符合要求", parsed.error.issues);
    const title = String((full as Record<string, unknown>)[spec.titleField] ?? kind);
    const rel = `${relativeDir ? `${root}/${relativeDir}` : root}/${semanticFilename(title, id)}`;
    const yamlText = stringify(full, { lineWidth: 0 });
    const text = joinDocument({
      bom: "",
      eol: "\n",
      yaml: yamlText,
      body: body.length && !body.startsWith("\n") ? `\n${body}` : body,
    });
    const bytes = Buffer.from(text);
    const step = { action: "write", path: rel, entityId: id, bytes, expectedVersion: null } as const;
    const entity: Entity = {
      kind,
      id,
      path: rel,
      version: versionOf(bytes),
      data: parsed.data as Record<string, unknown>,
      body: splitDocument(text).body,
      readOnly: false,
    };
    return { entity, step };
  }

  /**
   * 修改：只改变化的键，保留未知键、注释、顺序与换行符。
   * 标题字段变化时同步重命名文件（多文件操作，可恢复）。
   */
  async patch(
    kind: KindName,
    id: string,
    changes: Record<string, unknown>,
    expectedVersion: string,
    body?: string,
    beforeCommit?: () => void,
  ): Promise<Entity> {
    const spec = KINDS[kind];
    const cur = this.lookup(kind, id, true);
    if (cur.version !== expectedVersion) throw errors.versionConflict(cur.version);
    const { entity, step } = this.preparePatch(cur, changes, body);
    const title = entity.data[spec.titleField];
    const wantPath =
      title === cur.data[spec.titleField]
        ? cur.path
        : `${path.posix.dirname(cur.path)}/${semanticFilename(String(title ?? ""), id)}`;
    if (wantPath === cur.path) {
      const { version } = await this.writeDirect(cur.path, step.bytes, expectedVersion, beforeCommit);
      return { ...entity, version };
    }
    const caseOnly = cur.path.normalize("NFC").toLowerCase() === wantPath.normalize("NFC").toLowerCase();
    const steps: OpStep[] = caseOnly
      ? [
          { action: "rename", from: cur.path, path: wantPath, caseOnly: true, expectedVersion },
          { ...step, path: wantPath },
        ]
      : [
          { ...step, path: wantPath, expectedVersion: null },
          { action: "delete", path: cur.path, expectedVersion },
        ];
    try {
      await this.operations.run(
        `ren-${id}-${randomUUID()}`,
        `rename-${kind}`,
        steps,
        beforeCommit ? { beforeCommit } : undefined,
      );
    } catch (error) {
      if (
        error instanceof HuhuError &&
        error.code === "WRITE_PARTIAL" &&
        error.details?.["state"] === "rolled_back" &&
        "currentVersion" in error.details
      ) {
        throw new HuhuError("VERSION_CONFLICT", error.message, { details: error.details });
      }
      throw error;
    }
    this.written([cur.path, wantPath]);
    return { ...entity, path: wantPath };
  }

  /** Prepare an in-place patch for a domain transaction that preserves the file path. */
  preparePatch(cur: Entity, changes: Record<string, unknown>, body?: string) {
    const spec = KINDS[cur.kind];
    const expectedVersion = cur.version;
    if (cur.readOnly) throw errors.invalidInput("该文件由更新版本的 HUHU 创建，只读");
    const file = this.files.read(cur.path);
    if (!file) throw errors.notFound(`文件不存在：${cur.path}`);
    if (file.version !== expectedVersion) throw errors.versionConflict(file.version);
    let text: string;
    try {
      text = utf8.decode(file.bytes);
    } catch {
      throw errors.invalidInput("文件无法无损解码为 UTF-8。请先转换为 UTF-8 再编辑。");
    }
    let next = patchFrontmatter(text, changes);
    if (body !== undefined) next = replaceBody(next, body);
    const merged = { ...parseFrontmatter(next).data };
    const check = spec.schema.safeParse(merged);
    if (!check.success) throw errors.invalidInput("字段不符合要求", check.error.issues);
    const bytes = Buffer.from(next);
    return {
      entity: {
        ...cur,
        version: versionOf(bytes),
        data: check.data as Record<string, unknown>,
        body: splitDocument(next).body,
      },
      step: { action: "write", path: cur.path, entityId: cur.id, bytes, expectedVersion } as const,
    };
  }

  async delete(kind: KindName, id: string, expectedVersion: string, beforeCommit?: () => void): Promise<void> {
    const cur = this.lookup(kind, id, true);
    if (cur.version !== expectedVersion) throw errors.versionConflict(cur.version);
    if (cur.readOnly) throw errors.invalidInput("该文件由更新版本的 HUHU 创建，只读");
    await this.operations.run(
      `del-${id}-${randomUUID()}`,
      `delete-${kind}`,
      [{ action: "delete", path: cur.path, expectedVersion }],
      beforeCommit ? { beforeCommit } : undefined,
    );
    this.written([cur.path]);
  }

  /** 目录是否存在某 kind 的任意文件（路径展示用）。 */
  dirOf(kind: KindName): string {
    return this.resolveDirectory(kind) ?? KINDS[kind].dir;
  }
}
