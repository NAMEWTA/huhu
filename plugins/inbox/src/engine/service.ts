import { createHash, randomUUID } from "node:crypto";
import {
  ARCHIVE_ROOT,
  archiveSegments,
  ArchiveDestinationSchema,
  ErrorCodeSchema,
  errors,
  HuhuError,
  isHuhuError,
  isWorkbenchCaller,
  newId,
  sameArchiveFields,
  type ArchiveTypeDto,
  type CaptureFrontmatter,
  type EventPayload,
  type EventType,
  type InboxArchiveCommit,
} from "@huhu/contracts";
import { canonicalJson, type CapabilityContext } from "@huhu/kernel";
import { sanitizeTitle, type DeletionOptions, type Entity, type SemanticRepository, type SystemDeletion } from "@huhu/vault";

interface ConvertOptions {
  expectedVersion?: string | undefined;
  resume?: boolean | undefined;
  signal?: AbortSignal | undefined;
  assertCurrent?(): void;
}

export type CaptureSource = CaptureFrontmatter["source"];
export type ConvertTarget = "task" | "note" | "archive";

export interface CaptureDto {
  id: string;
  path: string;
  version: string;
  title: string;
  body: string;
  source: string;
  status: "pending" | "processed" | "dismissed";
  createdAt: string;
  processedAt: string | null;
  result: { kind: ConvertTarget; id: string } | null;
  pendingConversion: ConvertTarget | null;
}

export interface InboxDeps {
  repo: SemanticRepository;
  deletion: SystemDeletion;
  publish<T extends EventType>(type: T, payload: EventPayload<T>): void;
  now(): Date;
  createTarget(kind: ConvertTarget, fields: Record<string, unknown>, conversionId: string, captureId: string, signal?: AbortSignal): Promise<void>;
  readTarget(kind: ConvertTarget, conversionId: string): string | null;
  isTargetEnabled(kind: ConvertTarget): boolean;
}

const digest = (value: unknown) => createHash("sha256").update(canonicalJson(value)).digest("hex");
const sourceHash = ({ title, body, source }: CaptureDto) => digest([title, body, source]);
const rejectedBeforeCreation = new Set(["INVALID_INPUT", "NOT_FOUND", "PERMISSION_DENIED", "NAME_CONFLICT", "PLUGIN_DISABLED"]);
const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
const VALID_DESKTOP_SOURCES = new Set(["quick", "note-excerpt", "homecli", "import"]);

/** 调用者身份决定来源，输入里的来源字段只对桌面调用有意义（ACC-IN-05）。 */
export function sourceFor(caller: string, requested?: string): CaptureSource {
  if (isWorkbenchCaller(caller)) return (requested && VALID_DESKTOP_SOURCES.has(requested) ? requested : "quick") as CaptureSource;
  if (caller === "cli" || caller === "mcp" || caller === "http") return caller;
  if (caller.startsWith("plugin:")) return caller as CaptureSource;
  return "quick";
}

function toDto(e: Entity): CaptureDto {
  const d = e.data as unknown as CaptureFrontmatter;
  return {
    id: e.id,
    path: e.path,
    version: e.version,
    title: d.title,
    body: e.body.replace(/^\r?\n/, ""),
    source: d.source,
    status: d.status,
    createdAt: d.createdAt,
    processedAt: d.processedAt ?? null,
    result: d.result ?? null,
    pendingConversion: d.status === "pending" ? (d.conversion?.target ?? null) : null,
  };
}

export class InboxService {
  private readonly archiveCommits = new Map<string, InboxArchiveCommit>();
  private readonly changes = new Map<string, Promise<unknown>>();

  private readonly unresolved = new Map<string, string>();

  constructor(private readonly d: InboxDeps) {
    // A prepared archive may have no binding on the capture yet. The journal survives restarts.
    for (const operation of d.repo.operations.list("inbox-convert-")) {
      if (operation.state !== "prepared" && operation.state !== "needs_attention") continue;
      for (const step of operation.steps) this.unresolved.set(step.path, operation.opId);
    }
  }

  private pendingArchive(path: string) {
    const id = this.unresolved.get(path);
    if (!id) return;
    const operation = this.d.repo.operations.load(id);
    if (operation?.state === "prepared" || operation?.state === "needs_attention") return operation;
    this.unresolved.delete(path);
  }

  private archiveFailure(opId: string, state: string) {
    return new HuhuError("WRITE_PARTIAL", "档案转换待核实，请查看恢复详情", {
      details: { outcome: "unknown", target: "archive", opId, state },
      recovery: [{ action: "open-health", label: "查看恢复详情" }],
    });
  }

  private projection(entity: Entity) {
    const current = toDto(entity);
    if (this.pendingArchive(entity.path)) current.pendingConversion = "archive";
    return current;
  }

  /** Serialize changes to the source, including the target creation inside a conversion. */
  async change<T>(id: string, apply: () => Promise<T> | T): Promise<T> {
    const pending = this.changes.get(id) ?? Promise.resolve();
    const writing = pending.catch(() => undefined).then(apply);
    this.changes.set(id, writing);
    try {
      return await writing;
    } finally {
      if (this.changes.get(id) === writing) this.changes.delete(id);
    }
  }

  list(q: { status?: CaptureDto["status"]; source?: string; query?: string } = {}): CaptureDto[] {
    const needle = q.query?.trim().toLowerCase();
    return this.d.repo
      .list("capture")
      .map((entity) => this.projection(entity))
      .filter((c) => !q.status || c.status === q.status)
      .filter((c) => !q.source || c.source === q.source || (q.source === "plugin" && c.source.startsWith("plugin:")))
      .filter((c) => !needle || `${c.title}\n${c.body}`.toLowerCase().includes(needle))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  read(id: string): CaptureDto {
    return this.projection(this.d.repo.read("capture", id));
  }

  async capture(input: { title?: string; body: string; source?: string }, context?: CapabilityContext): Promise<CaptureDto> {
    const body = input.body;
    if (!body.trim() && !input.title?.trim()) throw errors.invalidInput("内容不能为空");
    const title = input.title?.trim() || [...(body.trim().split(/\r?\n/)[0] ?? "")].slice(0, 40).join("").trim() || "未命名捕获";
    const source = context ? sourceFor(context.caller, input.source) : (input.source ?? "quick");
    const e = await this.d.repo.create("capture", { title, source, status: "pending", createdAt: iso(this.d.now()) }, `\n${body}`);
    this.d.publish("entity.changed", { kind: "capture", id: e.id, op: "created" });
    return toDto(e);
  }

  async update(id: string, expectedVersion: string, patch: { title?: string; body?: string }): Promise<CaptureDto> {
    if (patch.title !== undefined && !patch.title.trim()) throw errors.invalidInput("标题不能为空");
    const e = await this.d.repo.patch("capture", id, patch.title !== undefined ? { title: patch.title.trim() } : {}, expectedVersion, patch.body !== undefined ? `\n${patch.body}` : undefined);
    this.d.publish("entity.changed", { kind: "capture", id, op: "updated" });
    return toDto(e);
  }

  async convert(id: string, target: ConvertTarget, fields: Record<string, unknown>, options: ConvertOptions = {}): Promise<CaptureDto> {
    if (target === "archive") {
      options.signal?.throwIfAborted();
      options.assertCurrent?.();
    }
    const entity = this.d.repo.read("capture", id);
    const current = toDto(entity);
    const unresolved = this.pendingArchive(entity.path);
    if (unresolved) throw this.archiveFailure(unresolved.opId, unresolved.state);
    let binding = (entity.data as unknown as CaptureFrontmatter).conversion;
    if (options.expectedVersion !== undefined && options.expectedVersion !== current.version && options.expectedVersion !== binding?.sourceVersion) {
      throw errors.versionConflict(current.version);
    }
    if (current.status === "dismissed") throw errors.invalidInput("请先恢复这条收件项");
    if (!this.d.isTargetEnabled(target)) throw errors.invalidInput("请先在插件中心启用该模块");
    const input = target === "note" ? { ...fields, body: fields["body"] ?? current.body } : fields;
    const inputHash = digest(input);
    let prepared = entity;
    if (binding) {
      if (binding.target !== target || (!options.resume && binding.inputHash !== inputHash) || binding.sourceHash !== sourceHash(current)) {
        throw this.unknownConversion(id, binding.target, "捕获或转换参数已经变化，请核实原转换");
      }
      if (current.status === "processed" && current.result) return current;
      if (target === "archive") throw this.unknownConversion(id, target, "请核实原档案转换的操作日志");
    } else {
      if (options.resume || current.status === "processed") throw errors.invalidInput("没有可继续的转换");
      if (target === "note" && typeof input["body"] !== "string") throw errors.invalidInput("笔记正文必须是 Markdown 文本");
      binding = { id: target === "task" ? newId("task") : randomUUID(), target, sourceVersion: current.version, sourceHash: sourceHash(current), inputHash };
      if (target === "archive") return this.convertArchive(entity, binding, input, options);
      prepared = await this.d.repo.patch("capture", id, { conversion: binding }, current.version, undefined, () => options.signal?.throwIfAborted());
      this.d.publish("entity.changed", { kind: "capture", id, op: "updated" });
      try {
        await this.d.createTarget(target, input, binding.id, current.id, options.signal);
      } catch (error) {
        const code = ErrorCodeSchema.safeParse(error instanceof Error && "code" in error ? error.code : undefined);
        if (error instanceof Error && code.success && rejectedBeforeCreation.has(code.data) && !this.d.readTarget(target, binding.id)) {
          await this.d.repo.patch("capture", id, { conversion: undefined }, prepared.version);
          this.d.publish("entity.changed", { kind: "capture", id, op: "updated" });
          // Engine calls carry the downstream error code on a plain Error.
          throw isHuhuError(error) ? error : new HuhuError(code.data, error.message);
        }
      }
    }

    const targetId = this.d.readTarget(binding.target, binding.id);
    if (!targetId) throw this.unknownConversion(id, binding.target, "原转换的目标待核实");
    try {
      const saved = await this.d.repo.patch("capture", id, { status: "processed", processedAt: iso(this.d.now()), result: { kind: binding.target, id: targetId } }, prepared.version);
      this.d.publish("entity.changed", { kind: "capture", id, op: "updated" });
      return toDto(saved);
    } catch {
      throw this.unknownConversion(id, binding.target, "转换目标已写入，收件项回填待核实");
    }
  }

  archiveCommit(id: string): InboxArchiveCommit | undefined {
    return this.archiveCommits.get(id);
  }

  /** Keep the source untouched until archives.create can commit it with the exact destination and receipt. */
  private async convertArchive(entity: Entity, binding: NonNullable<CaptureFrontmatter["conversion"]>, input: Record<string, unknown>, options: ConvertOptions) {
    const { type, name, expected, body, fields } = input;
    if (typeof type !== "string" || typeof name !== "string" || !name || sanitizeTitle(name, "") !== name) throw errors.invalidInput("请核对档案类型和名称");
    const assertCurrent = () => {
      options.signal?.throwIfAborted();
      options.assertCurrent?.();
      if (!this.d.isTargetEnabled("archive")) throw errors.permissionDenied("档案模块已停用");
    };
    const raw = type.replace(/\/+$/, "");
    const typePath = (raw.includes("/") ? raw : ARCHIVE_ROOT + "/" + raw) + "/";
    if (archiveSegments(typePath)?.length !== 1) throw errors.invalidInput("请核对档案类型");
    const path = typePath + name + "/";
    const snapshot = ArchiveDestinationSchema.optional().safeParse(expected);
    if (!snapshot.success || (snapshot.data && snapshot.data.path !== path)) throw errors.invalidInput("档案目录或类型字段已变化，请重新确认。");
    // Direct callers may request the current template. Freeze it on entry to the authorized archives.create call.
    let template: Pick<ArchiveTypeDto, "fields" | "templateVersion"> | undefined = snapshot.data;
    try {
      const { step, entity: updated } = this.d.repo.preparePatch(entity, {
        conversion: binding,
        status: "processed",
        processedAt: iso(this.d.now()),
        result: { kind: "archive", id: path },
      });
      this.archiveCommits.set(binding.id, {
        path,
        source: step,
        assertCurrent: (live) => {
          assertCurrent();
          template ??= live;
          if (live.templateVersion !== template.templateVersion || !sameArchiveFields(live.fields, template.fields)) throw errors.invalidInput("档案类型或字段已变化，请重新确认。");
          if (!this.archiveCommits.has(binding.id)) throw errors.permissionDenied("收件转换已结束");
        },
      });
      let failure: unknown;
      try {
        const destination = { type: typePath, name, ...(body !== undefined && { body }), ...(fields !== undefined && { fields }) };
        await this.d.createTarget("archive", destination, binding.id, entity.id, options.signal);
      } catch (error) {
        failure = error;
      } finally {
        this.archiveCommits.delete(binding.id);
      }
      // A dropped response is recoverable only when both sides of this exact operation are present.
      const opId = "inbox-convert-" + binding.id;
      const operation = this.d.repo.operations.load(opId);
      if (operation?.state === "needs_attention" || operation?.state === "prepared") {
        this.unresolved.set(entity.path, opId);
        throw this.archiveFailure(opId, operation.state);
      }
      if (failure && operation?.state !== "committed") throw failure;
      const receipt = this.d.readTarget("archive", binding.id);
      if (operation?.state !== "committed" || receipt !== path || this.d.repo.read("capture", entity.id).version !== updated.version) {
        throw this.unknownConversion(entity.id, "archive", "请核实档案和收件项的转换记录");
      }
      this.d.publish("entity.changed", { kind: "capture", id: entity.id, op: "updated" });
      return toDto(updated);
    } catch (error) {
      if (isHuhuError(error)) throw error;
      const code = ErrorCodeSchema.safeParse(error instanceof Error && "code" in error ? error.code : undefined);
      if (error instanceof Error && code.success) throw new HuhuError(code.data, error.message);
      throw error;
    }
  }

  private unknownConversion(captureId: string, target: ConvertTarget, message: string): HuhuError {
    return new HuhuError("INTERNAL", message, { retryable: false, details: { outcome: "unknown", captureId, target } });
  }

  private async setStatus(current: CaptureDto, changes: Record<string, unknown>): Promise<CaptureDto> {
    const e = await this.d.repo.patch("capture", current.id, changes, current.version);
    this.d.publish("entity.changed", { kind: "capture", id: current.id, op: "updated" });
    return toDto(e);
  }

  dismiss(id: string): Promise<CaptureDto> {
    return this.setStatus(this.read(id), { status: "dismissed" });
  }

  restore(id: string): Promise<CaptureDto> {
    const current = this.read(id);
    return this.setStatus(current, { status: current.result ? "processed" : "pending" });
  }

  /** 显式撤销允许创建新意图；旧目标保留。 */
  async undo(id: string): Promise<CaptureDto> {
    const current = this.read(id);
    if (current.status !== "processed") throw errors.invalidInput("这条捕获没有被处理过");
    return this.setStatus(current, { status: "pending", processedAt: null, result: null, conversion: undefined });
  }

  /** 已转换的目标独立于原收件项。 */
  async delete(id: string, options: DeletionOptions) {
    const current = this.read(id);
    const result = await this.d.deletion.remove(current.path, { ...options, expectedVersion: options.expectedVersion ?? current.version });
    if (result.status === "removed") this.d.publish("entity.changed", { kind: "capture", id, op: "deleted" });
    return result;
  }
}
