import { randomUUID } from "node:crypto";
import { lstatSync, readdirSync } from "node:fs";
import path from "node:path/posix";
import {
  HuhuError, KINDS, KnowledgeClaim, KnowledgeEvidence, KnowledgeId, KnowledgeRevision, KnowledgeRevisionId,
  KnowledgeSessionIdentity, KnowledgeSource, KnowledgeSourceLocator, KnowledgeVaultPath, errors, type KnowledgeScope,
} from "@huhu/contracts";
import { SemanticRepository, normalizeRelPath, parseFrontmatter, protectedKindOf, type OpStep, type OperationLog, type VaultFiles } from "@huhu/vault";
import { z } from "zod";
import type { NotesService } from "../service.js";
import { detectSourceFormat, hashKnowledgeBytes, normalizeVaultSource, type NormalizedSource, type SourceParser } from "./normalize-source.js";

export const KNOWLEDGE_DIR = ".huhu/knowledge";
export const DEFAULT_MANAGED_ROOTS = { memory: "Memories", evidence: "Evidence", wiki: "Wiki", core: "Memory/Core", skill: "SkillDrafts" } as const;
const managedKind = z.enum(["memory", "evidence", "wiki", "core", "skill"]);
type ManagedKind = z.infer<typeof managedKind>;
const Roots = z.partialRecord(managedKind, KnowledgeVaultPath);
const ROOTS_PATH = `${KNOWLEDGE_DIR}/governance/managed-roots.json`;

const fullHash = (value: string | Buffer) => hashKnowledgeBytes(value);
const sourcePath = (id: string) => `${KNOWLEDGE_DIR}/records/sources/${KnowledgeId.parse(id)}.json`;
const revisionPath = (id: string, revision: string) => `${KNOWLEDGE_DIR}/revisions/${KnowledgeId.parse(id)}/${KnowledgeRevisionId.parse(revision)}`;
const unavailable = () => new HuhuError("NOT_FOUND", "找不到指定的来源修订", { details: { reason: "REVISION_UNAVAILABLE" } });
type WriteStep = Extract<OpStep, { action: "write" }>;

export function knowledgeRecordStep(path: string, data: unknown, expectedVersion: string | null): WriteStep {
  return { action: "write", path, expectedVersion, bytes: Buffer.from(JSON.stringify(data) + "\n") };
}

export function readKnowledgeRecord<T>(files: VaultFiles, path: string, schema: z.ZodType<T>): { data: T; version: string } | null {
  const file = files.read(path);
  return file && { data: schema.parse(JSON.parse(file.bytes.toString("utf8"))), version: file.version };
}

export class KnowledgeCatalog {
  readonly semantic: SemanticRepository;

  constructor(
    private readonly files: VaultFiles,
    private readonly ops: OperationLog,
    private readonly notes: Pick<NotesService, "ensureId" | "identities">,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.semantic = new SemanticRepository(files, ops, (kind) =>
      kind === "memory" || kind === "wiki" ? this.managedRoots()[kind] ?? null : KINDS[kind].dir,
    );
  }

  managedRoots() {
    return readKnowledgeRecord(this.files, ROOTS_PATH, Roots)?.data ?? {};
  }

  previewRoot(kind: ManagedKind, suggested: string = DEFAULT_MANAGED_ROOTS[kind]) {
    const requested = normalizeRelPath(suggested);
    if (protectedKindOf(requested)) throw errors.permissionDenied("受保护目录");
    let root = "";
    for (const segment of requested.split("/")) {
      const parent = root ? this.files.abs(root) : this.files.root;
      const entries = lstatSync(parent, { throwIfNoEntry: false })?.isDirectory() ? readdirSync(parent) : [];
      const matching = entries.filter((name) => name.normalize("NFC").toLowerCase() === segment.normalize("NFC").toLowerCase());
      if (matching.length > 1) throw errors.nameConflict(requested);
      root = root ? `${root}/${matching[0] ?? segment}` : matching[0] ?? segment;
      const stat = lstatSync(this.files.abs(root), { throwIfNoEntry: false });
      if (stat && !stat.isDirectory()) throw errors.nameConflict(root);
    }
    const existing = lstatSync(this.files.abs(root), { throwIfNoEntry: false });
    const existingEntries = existing ? readdirSync(this.files.abs(root)).sort() : [];
    return { kind, root, exists: Boolean(existing), entries: existingEntries, token: fullHash(JSON.stringify([kind, root, !!existing, existingEntries])) };
  }

  async acceptRoot(preview: ReturnType<KnowledgeCatalog["previewRoot"]>, allowExisting: boolean): Promise<void> {
    const current = this.previewRoot(preview.kind, preview.root);
    if (current.token !== preview.token) throw errors.versionConflict(current.token);
    if (current.exists && !allowExisting) throw errors.nameConflict(current.root);
    const saved = readKnowledgeRecord(this.files, ROOTS_PATH, Roots);
    const roots = saved?.data ?? {};
    const lower = current.root.toLowerCase();
    if (Object.entries(roots).some(([kind, root]) => kind !== current.kind
      && (lower === root.toLowerCase() || lower.startsWith(root.toLowerCase() + "/") || root.toLowerCase().startsWith(lower + "/")))) {
      throw errors.nameConflict(current.root);
    }
    const step = knowledgeRecordStep(ROOTS_PATH, Roots.parse({ ...roots, [current.kind]: current.root }), saved?.version ?? null);
    await this.ops.run(`knowledge-root-${randomUUID()}`, "knowledge-root", [step], {
      beforeCommit: () => {
        const actual = this.previewRoot(preview.kind, preview.root);
        if (actual.token !== preview.token) throw errors.versionConflict(actual.token);
      },
    });
  }

  source(id: string): KnowledgeSource | null {
    return readKnowledgeRecord(this.files, sourcePath(id), KnowledgeSource)?.data ?? null;
  }

  revision(id: string, revision: string): KnowledgeRevision | null {
    return readKnowledgeRecord(this.files, revisionPath(id, revision) + ".json", KnowledgeRevision)?.data ?? null;
  }

  async observeFile(rel: string, scope: KnowledgeScope = {}, parser?: SourceParser): Promise<KnowledgeSource> {
    const normalized = normalizeRelPath(rel);
    const format = detectSourceFormat(normalized);
    const document = await normalizeVaultSource(this.files.root, normalized, format, parser);
    const sourceId = await this.notes.ensureId(normalized);
    return this.observe(sourceId, {
      kind: format === "markdown" ? "note" : "attachment", format, scope, locator: { kind: "vault", path: normalized },
    }, document);
  }

  async observeSession(session: z.input<typeof KnowledgeSessionIdentity>, fragment: { id: string; text: string }, scope: KnowledgeScope): Promise<KnowledgeSource> {
    const locator = KnowledgeSourceLocator.parse({ kind: "session", session });
    const sourceId = `src-${fullHash(JSON.stringify([locator, fragment.id]))}`;
    const text = fragment.text;
    const hash = fullHash(text);
    return this.observe(sourceId, { kind: "session", format: "session", scope, locator }, {
      contentHash: hash, normalizedTextHash: hash, text,
      coverage: { state: "extracted", indexedByName: false, parserVersion: "session-1", missing: [], covered: [{ kind: "message", messageId: fragment.id }] },
    }, true);
  }

  private async observe(
    id: string,
    input: Pick<KnowledgeSource, "kind" | "format" | "scope" | "locator">,
    observed: NormalizedSource,
    retain = false,
  ): Promise<KnowledgeSource> {
    const current = readKnowledgeRecord(this.files, sourcePath(id), KnowledgeSource);
    const previous = current?.data;
    const oldRevision = previous && this.revision(id, previous.sourceRevision);
    const unchanged = previous?.contentHash === observed.contentHash
      && previous.parserVersion === observed.coverage.parserVersion
      && oldRevision?.normalizedTextHash === observed.normalizedTextHash
      && JSON.stringify(previous.coverage) === JSON.stringify(observed.coverage);
    if (unchanged && JSON.stringify(previous.locator) === JSON.stringify(input.locator)) return previous;
    const sourceRevision = unchanged ? previous.sourceRevision : `r-${randomUUID()}`;
    const observedAt = this.now().toISOString();
    const source = KnowledgeSource.parse({
      ...input,
      sourceId: id, sourceGeneration: (previous?.sourceGeneration ?? 0) + Number(!unchanged),
      locator: input.locator, scope: previous?.scope ?? input.scope,
      sourceRevision, contentHash: observed.contentHash,
      parserVersion: observed.coverage.parserVersion, coverage: observed.coverage,
      admittedHash: previous?.admittedHash ?? null, permissions: previous?.permissions ?? {}, observedAt,
    });
    const steps: WriteStep[] = [knowledgeRecordStep(sourcePath(id), source, current?.version ?? null)];
    if (!unchanged) {
      const retained = retain && observed.text !== undefined;
      const revision = KnowledgeRevision.parse({
        sourceId: id, revision: sourceRevision, sourceGeneration: source.sourceGeneration,
        contentHash: observed.contentHash, normalizedTextHash: observed.normalizedTextHash, parserVersion: source.parserVersion, observedAt, retained,
      });
      const location = revisionPath(id, sourceRevision);
      steps.unshift(knowledgeRecordStep(location + ".json", revision, null));
      if (retained) steps.unshift({ action: "write", path: location + ".txt", bytes: Buffer.from(observed.text!), expectedVersion: null });
    }
    await this.ops.run(`knowledge-source-${randomUUID()}`, "knowledge-source", steps);
    return source;
  }

  async readRevision(id: string, revision: string): Promise<string> {
    const version = this.revision(id, revision);
    if (!version) throw unavailable();
    if (version.retained) {
      const retained = this.files.read(revisionPath(id, revision) + ".txt");
      if (!retained || fullHash(retained.bytes) !== version.normalizedTextHash) throw unavailable();
      return retained.bytes.toString("utf8");
    }
    const current = this.source(id);
    if (current?.locator.kind !== "vault" || current.sourceRevision !== revision) throw unavailable();
    const rel = Object.entries(this.notes.identities()).find(([, noteId]) => id === noteId)?.[0] ?? current.locator.path;
    const observed = await normalizeVaultSource(this.files.root, rel, current.format).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT" || (error instanceof HuhuError && error.code === "NOT_FOUND")) throw unavailable();
      throw error;
    });
    if (observed.contentHash !== version.contentHash || observed.text === undefined) throw unavailable();
    return observed.text;
  }

  async recordEvidence(input: KnowledgeEvidence): Promise<void> {
    const evidence = KnowledgeEvidence.parse(input);
    const text = await this.readRevision(evidence.sourceId, evidence.sourceRevision);
    if (evidence.anchor.kind === "bytes") {
      const bytes = Buffer.from(text);
      const { start, end } = evidence.anchor.range;
      if (end > bytes.length || fullHash(bytes.subarray(start, end)) !== evidence.quoteHash) throw unavailable();
    } else if (evidence.anchor.kind === "message") {
      if (fullHash(text) !== evidence.quoteHash) throw unavailable();
    } else {
      throw errors.invalidInput("此定位类型需要来源解析器");
    }
    const step = knowledgeRecordStep(`${KNOWLEDGE_DIR}/records/evidence/${evidence.evidenceId}.json`, evidence, null);
    await this.ops.run(`knowledge-evidence-${randomUUID()}`, "knowledge-evidence", [step]);
  }

  async recordClaim(input: KnowledgeClaim): Promise<void> {
    const claim = KnowledgeClaim.parse(input);
    const step = knowledgeRecordStep(`${KNOWLEDGE_DIR}/records/claims/${claim.claimId}/${claim.revision}.json`, claim, null);
    await this.ops.run(`knowledge-claim-${randomUUID()}`, "knowledge-claim", [step]);
  }

  inspectManaged(kind: "wiki" | "memory", text: string, admittedHash: string | null) {
    const fm = parseFrontmatter(text);
    if (fm.errors.length || fm.doc.yaml === null) return "bad-yaml";
    const meta = fm.data.huhu as { schema?: unknown } | undefined;
    if (typeof meta?.schema === "number" && meta.schema > KINDS[kind].currentSchema) return "future-schema";
    const parsed = KINDS[kind].schema.safeParse(fm.data);
    if (!parsed.success) return "invalid-schema";
    return hashKnowledgeBytes(text) === admittedHash ? "admitted" : "pending";
  }
}
