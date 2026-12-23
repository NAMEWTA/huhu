import { randomUUID } from "node:crypto";
import { lstatSync, readdirSync } from "node:fs";
import {
  HuhuError,
  KINDS,
  KNOWLEDGE_ROOTS,
  KnowledgeEvidence,
  KnowledgeId,
  KnowledgeRevision,
  KnowledgeRevisionId,
  KnowledgeSessionIdentity,
  KnowledgeSource,
  KnowledgeSourceLocator,
  KnowledgeVaultPath,
  errors,
  type KnowledgeScope,
} from "@huhu/contracts";
import {
  SemanticRepository,
  normalizeRelPath,
  parseFrontmatter,
  protectedKindOf,
  takeSnapshot,
  type OpStep,
  type OperationLog,
  type VaultFiles,
} from "@huhu/vault";
import { z } from "zod";
import type { NotesService } from "../service.js";
import { KnowledgeDocuments } from "./documents.js";
import { safeEvidenceText } from "./evidence-filter.js";
import {
  detectSourceFormat,
  hashKnowledgeBytes,
  normalizeVaultSource,
  type NormalizedSource,
  type SourceParser,
} from "./normalize-source.js";
import {
  evidencePrefix,
  KNOWLEDGE_DIR,
  KnowledgeSnapshot,
  KnowledgeWriter,
  type KnowledgeWorkIntent,
} from "./publication.js";
import { knowledgeIsolated, redactSource } from "./tombstones.js";
import {
  eligibleVaultPurposePath,
  regularVaultPurposeFile,
  vaultPurposeResolver,
  withinVaultPurposePath,
} from "./vault-purpose.js";
export const DEFAULT_MANAGED_ROOTS = KNOWLEDGE_ROOTS;
const managedKind = z.enum(["evidence", "wiki", "skill"]);
type ManagedKind = z.infer<typeof managedKind>;
const Roots = z.partialRecord(managedKind, KnowledgeVaultPath);
const ROOTS_PATH = `${KNOWLEDGE_DIR}/governance/managed-roots.json`;

const fullHash = (value: string | Buffer) => hashKnowledgeBytes(value);
const sourcePath = (id: string) => `${KNOWLEDGE_DIR}/records/sources/${KnowledgeId.parse(id)}.json`;
const revisionPath = (id: string, revision: string) =>
  `${KNOWLEDGE_DIR}/revisions/${KnowledgeId.parse(id)}/${KnowledgeRevisionId.parse(revision)}`;
const unavailable = () =>
  new HuhuError("NOT_FOUND", "找不到指定的来源修订", { details: { reason: "REVISION_UNAVAILABLE" } });
type WriteStep = Extract<OpStep, { action: "write" }>;

export function knowledgeRecordStep(path: string, data: unknown, expectedVersion: string | null): WriteStep {
  return { action: "write", path, expectedVersion, bytes: Buffer.from(JSON.stringify(data) + "\n") };
}

export function readKnowledgeRecord<T>(
  view: KnowledgeSnapshot,
  path: string,
  schema: z.ZodType<T>,
): { data: T; version: string } | null {
  const file = view.read(path);
  return file && { data: schema.parse(JSON.parse(file.bytes.toString("utf8"))), version: file.version };
}

export class KnowledgeCatalog {
  readonly documents: KnowledgeDocuments;
  readonly semantic: SemanticRepository;
  readonly writer: KnowledgeWriter;
  private reconciling: Promise<unknown> = Promise.resolve();
  private missingScanQueued = false;
  reconcileFailed = false;

  constructor(
    private readonly files: VaultFiles,
    ops: OperationLog,
    private readonly notes: Pick<NotesService, "ensureId" | "identities" | "saveKnowledgePage">,
    private readonly now: () => Date = () => new Date(),
    private readonly dirty?: () => void,
  ) {
    this.writer = new KnowledgeWriter(files, ops, now);
    this.documents = new KnowledgeDocuments(files, this.writer, (view) => this.managedRoots(view).wiki);
    this.notes.saveKnowledgePage = this.documents.save.bind(this.documents);
    this.semantic = new SemanticRepository(files, ops, (kind) =>
      kind === "memory" || kind === "wiki" ? (this.managedRoots().wiki ?? null) : KINDS[kind].dir,
    );
  }

  managedRoots(view = this.writer.snapshot()) {
    return readKnowledgeRecord(view, ROOTS_PATH, Roots)?.data ?? {};
  }

  private publish(
    view: KnowledgeSnapshot,
    steps: WriteStep[],
    label: string,
    fence?: () => void,
    work?: KnowledgeWorkIntent[],
  ) {
    return this.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: `${label}-${randomUUID()}`,
      fingerprint: fullHash(JSON.stringify(steps.map((step) => [step.path, fullHash(Buffer.from(step.bytes))]))),
      writes: steps,
      ...(fence && { fence }),
      ...(work && { work }),
    });
  }

  previewRoot(kind: ManagedKind, suggested: string = DEFAULT_MANAGED_ROOTS[kind]) {
    const requested = normalizeRelPath(suggested);
    if (protectedKindOf(requested) && requested !== DEFAULT_MANAGED_ROOTS[kind])
      throw errors.permissionDenied("受保护目录");
    let root = "";
    for (const segment of requested.split("/")) {
      const parent = root ? this.files.abs(root) : this.files.root;
      const entries = lstatSync(parent, { throwIfNoEntry: false })?.isDirectory() ? readdirSync(parent) : [];
      const matching = entries.filter(
        (name) => name.normalize("NFC").toLowerCase() === segment.normalize("NFC").toLowerCase(),
      );
      if (
        matching.length > 1 ||
        (requested === DEFAULT_MANAGED_ROOTS[kind] && matching.length && matching[0] !== segment)
      )
        throw errors.nameConflict(requested);
      root = root ? `${root}/${matching[0] ?? segment}` : (matching[0] ?? segment);
      const stat = lstatSync(this.files.abs(root), { throwIfNoEntry: false });
      if (stat && !stat.isDirectory()) throw errors.nameConflict(root);
    }
    const existing = lstatSync(this.files.abs(root), { throwIfNoEntry: false });
    const existingEntries = existing ? readdirSync(this.files.abs(root)).sort() : [];
    return {
      kind,
      root,
      exists: Boolean(existing),
      entries: existingEntries,
      token: fullHash(JSON.stringify([kind, root, !!existing, existingEntries])),
    };
  }

  async acceptRoot(preview: ReturnType<KnowledgeCatalog["previewRoot"]>, allowExisting: boolean): Promise<void> {
    const current = this.previewRoot(preview.kind, preview.root);
    if (current.token !== preview.token) throw errors.versionConflict(current.token);
    if (current.exists && !allowExisting) throw errors.nameConflict(current.root);
    const view = this.writer.snapshot();
    const saved = readKnowledgeRecord(view, ROOTS_PATH, Roots);
    const roots = saved?.data ?? {};
    if (roots[current.kind]) throw errors.nameConflict(current.root);
    const lower = current.root.toLowerCase();
    if (
      Object.entries(roots).some(
        ([kind, root]) =>
          kind !== current.kind &&
          (lower === root.toLowerCase() ||
            lower.startsWith(root.toLowerCase() + "/") ||
            root.toLowerCase().startsWith(lower + "/")),
      )
    ) {
      throw errors.nameConflict(current.root);
    }
    const step = knowledgeRecordStep(
      ROOTS_PATH,
      Roots.parse({ ...roots, [current.kind]: current.root }),
      saved?.version ?? null,
    );
    await this.publish(view, [step], "knowledge-root", () => {
      const actual = this.previewRoot(preview.kind, preview.root);
      if (actual.token !== preview.token) throw errors.versionConflict(actual.token);
    });
  }

  source(id: string, view = this.writer.snapshot()): KnowledgeSource | null {
    const record = this.sourceRecord(id, view);
    return record && vaultPurposeResolver(view, this.files).resolve(record);
  }

  sourceRecord(id: string, view: KnowledgeSnapshot) {
    return readKnowledgeRecord(view, sourcePath(id), KnowledgeSource)?.data ?? null;
  }

  sources(view = this.writer.snapshot()): KnowledgeSource[] {
    const purposes = vaultPurposeResolver(view, this.files);
    return this.sourceRecords(view).map(purposes.resolve);
  }

  private sourceRecords(view: KnowledgeSnapshot): KnowledgeSource[] {
    return view
      .entries(`${KNOWLEDGE_DIR}/records/sources/`)
      .map((rel) => readKnowledgeRecord(view, rel, KnowledgeSource)!.data);
  }

  // Native watchers can coalesce a create/delete pair into no event at all.
  // Let the document reconciler distinguish a rename from a deletion on a fresh snapshot.
  observeMissingDocument(path: string) {
    if (this.files.readOnly || this.missingScanQueued || this.files.exists(path)) return;
    // A single scan covers the entire managed root, including sibling pages in this read.
    this.missingScanQueued = true;
    queueMicrotask(() => {
      this.missingScanQueued = false;
    });
    void this.reconcile([path], "documents").catch(() => undefined);
  }

  reconcile(paths?: readonly string[], scope: "all" | "documents" = "all"): Promise<void> {
    if (this.files.readOnly) return Promise.resolve();
    const work = this.reconciling.then(async () => {
      await this.documents.reconcile(paths);
      if (scope === "documents") return;
      const initial = this.writer.snapshot();
      const purposes = vaultPurposeResolver(initial, this.files);
      const identities = new Map(Object.entries(this.notes.identities()).map(([rel, id]) => [id, rel]));
      const tracked = new Set<string>();
      const canDiscover =
        !knowledgeIsolated(initial) && purposes.rules.some((rule) => Object.values(rule.permissions).includes(true));
      const managed = [...Object.values(this.managedRoots(initial)), ...Object.values(DEFAULT_MANAGED_ROOTS)];
      const eligible = (relative: string) =>
        canDiscover &&
        purposes.canObserve(relative) &&
        !managed.some((root) => withinVaultPurposePath(relative.toLowerCase(), root.toLowerCase())) &&
        regularVaultPurposeFile(this.files, relative);
      const observe = async (relative: string) => {
        for (let attempt = 0; ; attempt++) {
          try {
            await this.observeFile(relative);
            return;
          } catch (error) {
            if (
              (error as NodeJS.ErrnoException).code === "ENOENT" ||
              (error instanceof HuhuError && error.code === "NOT_FOUND")
            )
              return;
            if (!(error instanceof HuhuError) || error.code !== "VERSION_CONFLICT" || attempt === 3) throw error;
          }
        }
      };
      for (const source of this.sourceRecords(initial)) {
        if (source.locator.kind !== "vault") continue;
        const previousPath = source.locator.path;
        const rel = identities.get(source.sourceId) ?? previousPath;
        tracked.add(rel);
        if (
          paths &&
          !paths.some((prefix) => withinVaultPurposePath(rel, prefix) || withinVaultPurposePath(previousPath, prefix))
        )
          continue;
        if (source.admittedHash === null && eligible(rel)) {
          await observe(rel);
          continue;
        }
        let actual: string;
        try {
          actual = (await normalizeVaultSource(this.files.root, rel, source.format)).contentHash;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT" && !(error instanceof HuhuError)) throw error;
          actual = "unavailable";
        }
        if (actual === source.contentHash && rel === source.locator.path) continue;
        const key = JSON.stringify([source.sourceId, source.sourceRevision, rel, actual]);
        for (let attempt = 0; ; attempt++) {
          const view = this.writer.snapshot();
          if (this.source(source.sourceId, view)?.sourceRevision !== source.sourceRevision) break;
          try {
            await this.writer.commit({
              expectedCommitSeq: view.commitSeq,
              intentKey: `reconcile:${key}`,
              fingerprint: fullHash(key),
              writes: [],
              work: [{ key, kind: "reconcile", path: rel, status: "pending" }],
            });
            this.dirty?.();
            break;
          } catch (error) {
            if (!(error instanceof HuhuError) || error.code !== "VERSION_CONFLICT" || attempt === 3) throw error;
          }
        }
      }
      if (canDiscover) {
        const candidates =
          !paths ||
          paths.some((relative) => lstatSync(this.files.abs(relative), { throwIfNoEntry: false })?.isDirectory())
            ? [...takeSnapshot(this.files.root, false).keys()]
            : paths;
        for (const relative of candidates) {
          if (!tracked.has(relative) && eligible(relative)) await observe(relative);
        }
      }
    });
    this.reconciling = work.then(
      () => {
        if (scope === "all") this.reconcileFailed = false;
      },
      () => {
        this.reconcileFailed = true;
      },
    );
    return work;
  }

  waitForReconciliation() {
    return this.reconciling;
  }

  revision(id: string, revision: string, view = this.writer.snapshot()): KnowledgeRevision | null {
    return readKnowledgeRecord(view, revisionPath(id, revision) + ".json", KnowledgeRevision)?.data ?? null;
  }

  async observeFile(rel: string, scope: KnowledgeScope = {}, parser?: SourceParser): Promise<KnowledgeSource> {
    const normalized = normalizeRelPath(rel);
    if (protectedKindOf(normalized) && !eligibleVaultPurposePath(normalized))
      throw errors.permissionDenied("受管知识不能作为原始资料登记");
    const format = detectSourceFormat(normalized);
    for (let attempt = 0; attempt < 3; attempt++) {
      const view = this.writer.snapshot();
      const observed = await normalizeVaultSource(this.files.root, normalized, format, parser);
      // Keep the original discoverable by name without admitting unsafe bytes as evidence.
      const document: NormalizedSource =
        observed.text !== undefined && !safeEvidenceText(observed.text)
          ? {
              contentHash: observed.contentHash,
              normalizedTextHash: null,
              coverage: {
                ...observed.coverage,
                state: "raw-only",
                covered: [],
                missing: [{ reason: "unsafe-content" }],
              },
            }
          : observed;
      const sourceId = await this.notes.ensureId(normalized);
      try {
        return await this.observe(
          sourceId,
          {
            kind: format === "markdown" ? "note" : "attachment",
            format,
            scope,
            locator: { kind: "vault", path: normalized },
          },
          document,
          false,
          view,
        );
      } catch (error) {
        if (attempt < 2 && error instanceof HuhuError && error.code === "VERSION_CONFLICT") continue;
        throw error;
      }
    }
    throw errors.versionConflict("r0");
  }

  async observeRegisteredFile(source: KnowledgeSource) {
    if (source.locator.kind !== "vault") throw errors.invalidInput("请选择 Vault 文件来源");
    const rel = this.registeredFilePath(source.sourceId, source.locator.path);
    return this.observeFile(rel, source.scope);
  }

  registeredFilePath(id: string, fallback: string) {
    return Object.entries(this.notes.identities()).find(([, noteId]) => id === noteId)?.[0] ?? fallback;
  }

  async observeSession(
    session: z.input<typeof KnowledgeSessionIdentity>,
    fragment: { id: string; text: string },
    scope: KnowledgeScope,
  ): Promise<KnowledgeSource> {
    const locator = KnowledgeSourceLocator.parse({ kind: "session", session });
    const sourceId = `src-${fullHash(JSON.stringify([locator, fragment.id]))}`;
    const text = fragment.text;
    if (!safeEvidenceText(text)) throw errors.invalidInput("来源片段包含不安全内容");
    const hash = fullHash(text);
    return this.observe(
      sourceId,
      { kind: "session", format: "session", scope, locator },
      {
        contentHash: hash,
        normalizedTextHash: hash,
        text,
        coverage: {
          state: "extracted",
          indexedByName: false,
          parserVersion: "session-1",
          missing: [],
          covered: [{ kind: "message", messageId: fragment.id }],
        },
      },
      true,
    );
  }

  private async observe(
    id: string,
    input: Pick<KnowledgeSource, "kind" | "format" | "scope" | "locator">,
    observed: NormalizedSource,
    retain = false,
    snapshot?: KnowledgeSnapshot,
  ): Promise<KnowledgeSource> {
    const view = snapshot ?? this.writer.snapshot();
    const current = readKnowledgeRecord(view, sourcePath(id), KnowledgeSource);
    const previous = current?.data;
    const oldRevision = previous && this.revision(id, previous.sourceRevision, view);
    const unchanged =
      previous?.contentHash === observed.contentHash &&
      previous.parserVersion === observed.coverage.parserVersion &&
      oldRevision?.normalizedTextHash === observed.normalizedTextHash &&
      JSON.stringify(previous.coverage) === JSON.stringify(observed.coverage);
    if (unchanged && JSON.stringify(previous.locator) === JSON.stringify(input.locator)) return previous;
    const sourceRevision = unchanged ? previous.sourceRevision : `r-${randomUUID()}`;
    const observedAt = this.now().toISOString();
    const source = KnowledgeSource.parse({
      ...input,
      sourceId: id,
      sourceGeneration: (previous?.sourceGeneration ?? 0) + Number(!unchanged),
      locator: input.locator,
      scope: previous?.scope ?? input.scope,
      sourceRevision,
      contentHash: observed.contentHash,
      parserVersion: observed.coverage.parserVersion,
      coverage: observed.coverage,
      admittedHash: previous?.admittedHash ?? null,
      permissions: previous?.permissions ?? {},
      observedAt,
    });
    const steps: WriteStep[] = [knowledgeRecordStep(sourcePath(id), source, current?.version ?? null)];
    if (!unchanged) {
      const retained = retain && observed.text !== undefined;
      const revision = KnowledgeRevision.parse({
        sourceId: id,
        revision: sourceRevision,
        sourceGeneration: source.sourceGeneration,
        contentHash: observed.contentHash,
        normalizedTextHash: observed.normalizedTextHash,
        parserVersion: source.parserVersion,
        observedAt,
        retained,
      });
      const location = revisionPath(id, sourceRevision);
      steps.unshift(knowledgeRecordStep(location + ".json", revision, null));
      if (retained)
        steps.unshift({
          action: "write",
          path: location + ".txt",
          bytes: Buffer.from(observed.text!),
          expectedVersion: null,
        });
    }
    const work: KnowledgeWorkIntent[] | undefined =
      source.locator.kind === "vault"
        ? [
            {
              key: JSON.stringify([source.sourceId, source.sourceRevision, source.locator.path]),
              kind: "index",
              path: source.locator.path,
              status: "pending",
            },
          ]
        : undefined;
    await this.publish(view, steps, "knowledge-source", undefined, work);
    if (work) this.dirty?.();
    return source;
  }

  async readRevision(id: string, revision: string, view = this.writer.snapshot()): Promise<string> {
    const version = this.revision(id, revision, view);
    if (!version) throw unavailable();
    if (version.retained) {
      const retained = view.read(revisionPath(id, revision) + ".txt");
      if (!retained || fullHash(retained.bytes) !== version.normalizedTextHash) throw unavailable();
      const text = redactSource(view, id, retained.bytes.toString("utf8"));
      if (!safeEvidenceText(text)) throw unavailable();
      return text;
    }
    const current = this.source(id, view);
    if (current?.locator.kind !== "vault" || current.sourceRevision !== revision) throw unavailable();
    const rel = this.registeredFilePath(id, current.locator.path);
    const observed = await normalizeVaultSource(this.files.root, rel, current.format).catch((error: unknown) => {
      if (
        (error as NodeJS.ErrnoException).code === "ENOENT" ||
        (error instanceof HuhuError && error.code === "NOT_FOUND")
      )
        throw unavailable();
      throw error;
    });
    if (observed.contentHash !== version.contentHash || observed.text === undefined) throw unavailable();
    const text = redactSource(view, id, observed.text, rel);
    if (!safeEvidenceText(text)) throw unavailable();
    return text;
  }

  async recordEvidence(input: KnowledgeEvidence): Promise<void> {
    const view = this.writer.snapshot();
    const evidence = KnowledgeEvidence.parse(input);
    const text = await this.readRevision(evidence.sourceId, evidence.sourceRevision, view);
    if (evidence.anchor.kind === "bytes") {
      const bytes = Buffer.from(text);
      const { start, end } = evidence.anchor.range;
      if (end > bytes.length || fullHash(bytes.subarray(start, end)) !== evidence.quoteHash) throw unavailable();
    } else if (evidence.anchor.kind === "message") {
      if (fullHash(text) !== evidence.quoteHash) throw unavailable();
    } else {
      throw errors.invalidInput("此定位类型需要来源解析器");
    }
    const step = knowledgeRecordStep(`${evidencePrefix}${evidence.evidenceId}.json`, evidence, null);
    await this.publish(view, [step], "knowledge-evidence");
  }

  inspectManaged(kind: "wiki" | "memory", text: string, admittedHash: string | null) {
    const fm = parseFrontmatter(text);
    if (fm.errors.length || fm.doc.yaml === null) return "bad-yaml";
    const meta = fm.data.huhu as { schema?: unknown } | undefined;
    if (typeof meta?.schema === "number" && meta.schema > KINDS[kind].currentSchema) return "future-schema";
    const parsed = KINDS[kind].schema.safeParse(fm.data);
    if (!parsed.success || !safeEvidenceText(text)) return "invalid-schema";
    return hashKnowledgeBytes(text) === admittedHash ? "admitted" : "pending";
  }
}
