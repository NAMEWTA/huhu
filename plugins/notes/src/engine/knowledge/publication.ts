import { lstatSync, readdirSync, rmSync } from "node:fs";
import { randomUUID } from "node:crypto";
import {
  HuhuError,
  KNOWLEDGE_BASE,
  KNOWLEDGE_ROOTS,
  isKnowledgeWikiPath,
  KnowledgeCollectionVersion,
  KnowledgeEpochs,
  KnowledgeHash,
  KnowledgePublication,
  KnowledgePublicationManifest,
  KnowledgeSequence,
  KnowledgeVaultPath,
  errors,
} from "@huhu/contracts";
import { versionOf, type OperationLog, type OpStep, type VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { assertUnlinkedPath } from "../vault-path.js";
import { hashKnowledgeBytes } from "./normalize-source.js";

// Only immutable publication state is replaced on restore. User-editable projections
// live in sibling trees and must retain their actual paths in the manifest.
export const KNOWLEDGE_DIR = `${KNOWLEDGE_BASE}/state`;
export const evidencePrefix = KNOWLEDGE_ROOTS.evidence + "/";
export const PUBLICATION_PATH = `${KNOWLEDGE_DIR}/publication.json`;
const COMMIT_KIND = "knowledge-publication";

const CommitProof = z.strictObject({
  opId: z.string().regex(/^knowledge-[0-9a-f-]+$/),
  commitSeq: KnowledgeSequence,
  publicationHash: KnowledgeHash,
});
const Receipt = z.strictObject({
  opId: CommitProof.shape.opId,
  commitSeq: KnowledgeSequence,
  fingerprint: KnowledgeHash,
});
type Receipt = z.infer<typeof Receipt>;
export const KnowledgeWorkIntent = z.strictObject({
  key: z.string().min(1),
  kind: z.enum(["reconcile", "index", "wiki", "extract"]),
  path: KnowledgeVaultPath,
  status: z.literal("pending"),
});
export type KnowledgeWorkIntent = z.infer<typeof KnowledgeWorkIntent>;

type WriteStep = Extract<OpStep, { action: "write" }>;
type FileEntry = KnowledgePublicationManifest["files"][number];
type Epochs = z.infer<typeof KnowledgeEpochs>;
type WriterHooks = Pick<
  NonNullable<Parameters<OperationLog["run"]>[3]>,
  "afterPrepare" | "afterPublish" | "afterStep"
> & {
  afterCommitted?: () => void;
};
export interface KnowledgeCommit {
  expectedCommitSeq: number;
  expectedEpochs?: Epochs;
  epochs?: Epochs;
  intentKey: string;
  fingerprint: string;
  writes: readonly WriteStep[];
  removes?: readonly string[];
  /** Bind an externally edited file or retire a missing path without writing either. */
  observed?: readonly { path: string; contentHash: string | null }[];
  work?: readonly KnowledgeWorkIntent[];
  collections?: readonly z.infer<typeof KnowledgeCollectionVersion>[];
  /** Check the caller against the committed snapshot, before reserving the paths for this write. */
  authorizeEdit?: () => void;
  fence?: (phase: "writing" | "finalizing") => void;
}

export const publicationPending = () =>
  new HuhuError("VERSION_CONFLICT", "知识发布待恢复", { details: { reason: "SOURCE_PENDING_RECONCILIATION" } });
const sourceChanged = () =>
  new HuhuError("VERSION_CONFLICT", "来源内容与发布的修订不符", { details: { reason: "SOURCE_CHANGED" } });
const proofPath = (seq: number) => `${KNOWLEDGE_DIR}/commits/${seq}.json`;
const intentPath = (key: string) => `${KNOWLEDGE_DIR}/intents/${hashKnowledgeBytes(key)}.json`;
const jsonBytes = (data: unknown) => Buffer.from(JSON.stringify(data) + "\n");
const parse = <T>(schema: z.ZodType<T>, bytes: Uint8Array): T =>
  schema.parse(JSON.parse(Buffer.from(bytes).toString("utf8")));

export class KnowledgeSnapshot {
  private readonly filesByLogicalPath = new Map<string, FileEntry>();

  constructor(
    private readonly files: VaultFiles,
    readonly publication: KnowledgePublication | null,
    readonly manifest: KnowledgePublicationManifest,
  ) {
    for (const file of manifest.files) this.filesByLogicalPath.set(file.logicalPath, file);
    if (this.filesByLogicalPath.size !== manifest.files.length) throw publicationPending();
  }

  get commitSeq(): number {
    return this.publication?.commitSeq ?? 0;
  }

  live(path: string) {
    const binding = this.files.readOnlyRoot;
    const revision = binding?.revision;
    binding?.assertCurrent(revision);
    let expected;
    try {
      expected = assertUnlinkedPath(this.files, path);
      if (!expected) {
        // Verify the nearest existing parent even when the walk found no leaf.
        if (lstatSync(this.files.abs(path, "read"), { throwIfNoEntry: false })) throw sourceChanged();
        return null;
      }
      if (!expected.isFile() || expected.nlink !== 1n || expected.size > 10n * 1024n * 1024n) throw sourceChanged();
    } finally {
      binding?.assertCurrent(revision);
    }
    return this.files.read(path, "sha256", { expected, changed: sourceChanged });
  }

  read(logicalPath: string): { bytes: Buffer; version: string } | null {
    const entry = this.filesByLogicalPath.get(logicalPath);
    if (!entry) return null;
    const value = logicalPath.startsWith(KNOWLEDGE_DIR + "/")
      ? this.files.read(entry.path, "sha256")
      : this.live(entry.path);
    if (!value || value.sha256 !== entry.contentHash) throw sourceChanged();
    return { bytes: value.bytes, version: value.version };
  }

  has(path: string) {
    return this.filesByLogicalPath.has(path);
  }

  entries(prefix: string): string[] {
    const paths: string[] = [];
    for (const file of this.manifest.files) {
      if (file.logicalPath.startsWith(prefix)) paths.push(file.logicalPath);
    }
    return paths;
  }

  pendingWork(): KnowledgeWorkIntent[] {
    return this.entries(`${KNOWLEDGE_DIR}/work/`).map((rel) => parse(KnowledgeWorkIntent, this.read(rel)!.bytes));
  }
}

// The engine's backup reader and the Notes plugin open separate writers over
// the same vault. A committed operation can still be writing its portable proof.
const pendingPublications = new WeakMap<VaultFiles, Promise<void>>();

export class KnowledgeWriter {
  settled(): Promise<void> {
    return pendingPublications.get(this.files) ?? Promise.resolve();
  }

  private enqueue<T>(run: () => T | Promise<T>): Promise<T> {
    const work = this.settled().then(run);
    pendingPublications.set(
      this.files,
      work.then(
        () => undefined,
        () => undefined,
      ),
    );
    return work;
  }

  constructor(
    private readonly files: VaultFiles,
    private readonly operations: OperationLog,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private readonly subscribers = new Set<
    (change: {
      commitSeq: number;
      paths: readonly string[];
      previous: KnowledgeSnapshot;
      current: KnowledgeSnapshot;
    }) => void
  >();

  subscribe(
    notify: (change: {
      commitSeq: number;
      paths: readonly string[];
      previous: KnowledgeSnapshot;
      current: KnowledgeSnapshot;
    }) => void,
  ) {
    this.subscribers.add(notify);
    return () => this.subscribers.delete(notify);
  }

  private readPublication() {
    const raw = this.files.read(PUBLICATION_PATH);
    if (!raw) return null;
    try {
      const publication = parse(KnowledgePublication, raw.bytes);
      if (!CommitProof.shape.opId.safeParse(publication.opId).success) throw publicationPending();
      if (publication.manifest.path !== `${KNOWLEDGE_DIR}/generations/${publication.opId}/manifest.json`)
        throw publicationPending();
      return { ...raw, publication, hash: hashKnowledgeBytes(raw.bytes) };
    } catch {
      throw publicationPending();
    }
  }

  pendingPaths(): string[] {
    return this.operations
      .list("knowledge-")
      .filter((op) => op.kind === COMMIT_KIND && (op.state === "prepared" || op.state === "needs_attention"))
      .flatMap((op) => op.steps.map(({ path }) => path).filter((path) => !path.startsWith(`${KNOWLEDGE_DIR}/`)));
  }

  private hasCommitted(raw: NonNullable<ReturnType<KnowledgeWriter["readPublication"]>>): boolean {
    const { commitSeq, opId } = raw.publication;
    const proof = this.files.read(proofPath(commitSeq));
    if (proof) {
      try {
        const parsed = parse(CommitProof, proof.bytes);
        return parsed.opId === opId && parsed.commitSeq === commitSeq && parsed.publicationHash === raw.hash;
      } catch {
        return false;
      }
    }
    const op = this.operations.load(opId);
    return op?.kind === COMMIT_KIND && op.state === "committed" && op.steps.at(-1)?.afterVersion === raw.version;
  }

  private emptySnapshot(): KnowledgeSnapshot {
    return new KnowledgeSnapshot(this.files, null, { commitSeq: 0, files: [], collections: [] });
  }

  snapshot(): KnowledgeSnapshot {
    return this.readPublishedSnapshot() ?? this.emptySnapshot();
  }

  /** Still inspect the current publication and all its real proof. Only absence
   *  of the publication permits constructing the empty view on demand. */
  authoritySnapshot() {
    const view = this.readPublishedSnapshot();
    return view
      ? { kind: "published" as const, view }
      : { kind: "unpublished" as const, emptyView: () => this.emptySnapshot() };
  }

  private readPublishedSnapshot(): KnowledgeSnapshot | undefined {
    const raw = this.readPublication();
    if (!raw) return undefined;
    if (!this.hasCommitted(raw)) throw publicationPending();
    const { publication } = raw;
    const manifest = this.files.read(publication.manifest.path);
    if (!manifest || hashKnowledgeBytes(manifest.bytes) !== publication.manifest.contentHash)
      throw publicationPending();
    const parsed = parse(KnowledgePublicationManifest, manifest.bytes);
    if (parsed.commitSeq !== publication.commitSeq) throw publicationPending();
    return new KnowledgeSnapshot(this.files, publication, parsed);
  }

  /** Boot/restore calls after OperationLog has reconciled prepared rows. */
  async recoverReceipt(): Promise<void> {
    if (this.files.readOnly) return;
    const raw = this.readPublication();
    if (raw && this.hasCommitted(raw)) await this.finishProof(raw.publication, raw.hash);
  }

  private async finishProof(publication: KnowledgePublication, publicationHash: string) {
    const path = proofPath(publication.commitSeq);
    if (!this.files.exists(path)) {
      const proof = CommitProof.parse({ opId: publication.opId, commitSeq: publication.commitSeq, publicationHash });
      await this.files.write(path, jsonBytes(proof), { expectedVersion: null });
    }
    this.operations.releaseCommitProof(publication.opId);
  }

  commit(request: KnowledgeCommit, hooks?: WriterHooks): Promise<Receipt> {
    return this.enqueue(() => this.commitQueued(request, hooks));
  }

  private async commitQueued(request: KnowledgeCommit, hooks?: WriterHooks): Promise<Receipt> {
    this.files.assertWritable();
    KnowledgeHash.parse(request.fingerprint);
    const snapshot = this.snapshot();
    const prior = snapshot.read(intentPath(request.intentKey));
    if (prior) {
      const receipt = parse(Receipt, prior.bytes);
      if (receipt.fingerprint !== request.fingerprint) throw errors.idempotencyMismatch();
      return receipt;
    }
    if (snapshot.commitSeq !== request.expectedCommitSeq) throw errors.versionConflict(String(snapshot.commitSeq));
    const policy = snapshot.publication?.policyEpoch ?? 0;
    const deletion = snapshot.publication?.deletionEpoch ?? 0;
    if (
      request.expectedEpochs &&
      (policy !== request.expectedEpochs.policyEpoch || deletion !== request.expectedEpochs.deletionEpoch)
    ) {
      throw errors.versionConflict(String(snapshot.commitSeq));
    }
    const epochs = request.epochs ?? { policyEpoch: policy, deletionEpoch: deletion };
    if (epochs.policyEpoch < policy || epochs.deletionEpoch < deletion)
      throw errors.invalidInput("发布不能降低治理代次");
    const existing = this.readPublication();
    if ((existing?.publication.commitSeq ?? 0) !== snapshot.commitSeq)
      throw errors.versionConflict(String(existing?.publication.commitSeq ?? 0));
    const opId = `knowledge-${randomUUID()}`;
    const commitSeq = snapshot.commitSeq + 1;
    const receipt = Receipt.parse({ opId, commitSeq, fingerprint: request.fingerprint });
    const generation = `${KNOWLEDGE_DIR}/generations/${opId}`;
    const manifest = new Map(snapshot.manifest.files.map((file) => [file.logicalPath, file]));
    const steps: OpStep[] = [];
    const seen = new Set<string>();
    const stage = (write: WriteStep) => {
      const rel = KnowledgeVaultPath.parse(write.path);
      if (seen.has(rel) || rel === PUBLICATION_PATH) throw errors.invalidInput("发布路径重复或保留");
      seen.add(rel);
      let entry: FileEntry;
      if (rel.startsWith(`${KNOWLEDGE_DIR}/`)) {
        const previous = snapshot.read(rel);
        if (write.expectedVersion === null && previous) throw errors.nameConflict(rel);
        if (typeof write.expectedVersion === "string" && previous?.version !== write.expectedVersion)
          throw errors.versionConflict(previous?.version ?? "");
        const stored = `${generation}/${rel.slice(KNOWLEDGE_DIR.length + 1)}`;
        entry = { path: stored, logicalPath: rel, contentHash: hashKnowledgeBytes(write.bytes) };
        steps.push({ ...write, path: stored, expectedVersion: null });
      } else {
        if (write.expectedVersion === null) assertUnlinkedPath(this.files, rel);
        else snapshot.live(rel);
        entry = { path: rel, logicalPath: rel, contentHash: hashKnowledgeBytes(write.bytes) };
        steps.push(write);
      }
      manifest.set(rel, entry);
    };
    for (const { path, contentHash } of request.observed ?? []) {
      const rel = KnowledgeVaultPath.parse(path);
      if (seen.has(rel) || (rel.startsWith(".huhu/") && !isKnowledgeWikiPath(rel)))
        throw errors.invalidInput("观察路径重复或保留");
      seen.add(rel);
      if (contentHash === null) manifest.delete(rel);
      else manifest.set(rel, { logicalPath: rel, path: rel, contentHash });
    }
    const verifyObserved = () => {
      for (const { path, contentHash } of request.observed ?? []) {
        if ((snapshot.live(path)?.sha256 ?? null) !== contentHash) throw sourceChanged();
      }
    };
    for (const path of request.removes ?? []) {
      const rel = KnowledgeVaultPath.parse(path);
      if (seen.has(rel) || rel === PUBLICATION_PATH) throw errors.invalidInput("发布路径重复或保留");
      seen.add(rel);
      const entry = manifest.get(rel);
      if (!entry) continue;
      manifest.delete(rel);
      if (!rel.startsWith(KNOWLEDGE_DIR + "/")) {
        const version = snapshot.read(rel)?.version;
        if (version) steps.push({ action: "delete", path: rel, expectedVersion: version });
      }
    }
    for (const write of request.writes) stage(write);
    for (const intent of request.work ?? []) {
      const entry = KnowledgeWorkIntent.parse(intent);
      const rel = `${KNOWLEDGE_DIR}/work/${commitSeq}-${hashKnowledgeBytes(entry.key)}.json`;
      stage({ action: "write", path: rel, bytes: jsonBytes(entry), expectedVersion: null });
    }
    stage({ action: "write", path: intentPath(request.intentKey), bytes: jsonBytes(receipt), expectedVersion: null });
    const manifestPath = `${generation}/manifest.json`;
    const collections = new Map(
      snapshot.manifest.collections.map((collection) => [collection.collectionId, collection]),
    );
    for (const collection of request.collections ?? []) {
      const previous = collections.get(collection.collectionId);
      if (
        previous &&
        (collection.corpusEpoch < previous.corpusEpoch ||
          collection.membershipRulesRevision < previous.membershipRulesRevision)
      ) {
        throw errors.invalidInput("发布不能降低知识集合代次");
      }
      collections.set(collection.collectionId, collection);
    }
    const manifestBytes = jsonBytes(
      KnowledgePublicationManifest.parse({
        commitSeq,
        files: [...manifest.values()],
        collections: [...collections.values()],
      }),
    );
    steps.push({ action: "write", path: manifestPath, bytes: manifestBytes, expectedVersion: null });
    const publication = KnowledgePublication.parse({
      formatVersion: 1,
      commitSeq,
      previousCommitSeq: snapshot.publication?.commitSeq ?? null,
      opId,
      ...epochs,
      manifest: { path: manifestPath, contentHash: hashKnowledgeBytes(manifestBytes) },
      publishedAt: this.now().toISOString(),
    });
    const bytes = jsonBytes(publication);
    steps.push({ action: "write", path: PUBLICATION_PATH, bytes, expectedVersion: existing?.version ?? null });
    await this.operations.run(opId, COMMIT_KIND, steps, {
      ...hooks,
      retainCommitProof: true,
      beforeCommit: () => {
        request.authorizeEdit?.();
        verifyObserved();
        const current = this.readPublication();
        if ((current?.version ?? null) !== (existing?.version ?? null))
          throw errors.versionConflict(String(current?.publication.commitSeq ?? 0));
        request.fence?.("writing");
      },
      beforePublish: (index) => {
        if (index === steps.length - 1) request.fence?.("writing");
      },
      beforeFinalize: () => {
        verifyObserved();
        for (const step of request.writes) {
          if (step.path.startsWith(KNOWLEDGE_DIR + "/")) continue;
          // OperationLog still owns the extra creation-stage hard link until it commits.
          assertUnlinkedPath(this.files, step.path);
          if (this.files.read(step.path, "sha256")?.sha256 !== manifest.get(step.path)?.contentHash)
            throw sourceChanged();
        }
        request.fence?.("finalizing");
        if (versionOf(bytes) !== this.files.currentVersion(PUBLICATION_PATH)) throw publicationPending();
      },
    });
    hooks?.afterCommitted?.();
    await this.finishProof(publication, hashKnowledgeBytes(bytes));
    const published = new KnowledgeSnapshot(this.files, publication, {
      commitSeq,
      files: [...manifest.values()],
      collections: [...collections.values()],
    });
    for (const notify of this.subscribers) {
      try {
        notify({ commitSeq, paths: [...seen], previous: snapshot, current: published });
      } catch {
        // A listener cannot roll back an already committed publication.
      }
    }
    return receipt;
  }

  /** Keep the current graph intact while removing old bytes for the affected logical paths. */
  purgeVersions(logicalPaths: ReadonlySet<string>, paths: ReadonlySet<string>): Promise<number> {
    return this.enqueue(() => {
      this.files.assertWritable();
      const view = this.snapshot();
      const current = new Set(view.manifest.files.map(({ path }) => path));
      const candidates = new Set(paths);
      const generations = `${KNOWLEDGE_DIR}/generations`;
      const directory = this.files.abs(generations);
      const objects: string[] = [];
      if (lstatSync(directory, { throwIfNoEntry: false })?.isDirectory()) {
        for (const entry of readdirSync(directory, { withFileTypes: true })) {
          if (!entry.isDirectory() || !CommitProof.shape.opId.safeParse(entry.name).success) continue;
          const prefix = `${generations}/${entry.name}/`;
          for (const logical of logicalPaths) {
            if (!logical.startsWith(KNOWLEDGE_DIR + "/")) continue;
            const relative = prefix + logical.slice(KNOWLEDGE_DIR.length + 1);
            if (current.has(relative)) continue;
            candidates.add(relative);
            const info = lstatSync(this.files.abs(relative), { throwIfNoEntry: false });
            if (info && (!info.isFile() || info.nlink !== 1)) throw errors.invalidInput("待清理的对象不再是独立文件");
            if (info) objects.push(relative);
          }
          if (
            objects.some((rel) => rel.startsWith(prefix)) &&
            view.publication?.manifest.path !== prefix + "manifest.json"
          ) {
            candidates.add(prefix + "manifest.json");
            if (this.files.exists(prefix + "manifest.json")) objects.push(prefix + "manifest.json");
          }
        }
      }
      const retained = this.operations.purgeRetained(candidates);
      this.files.guardSynchronousCommit(objects);
      for (const object of objects) rmSync(this.files.abs(object), { force: true });
      return retained + objects.length;
    });
  }

  /** Rebuild an expendable projection against one generation, retrying if a commit overtakes it. */
  async rebuildProjection<T>(
    build: (snapshot: KnowledgeSnapshot) => Promise<T>,
  ): Promise<{ indexedSeq: number; value: T }> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const snapshot = this.snapshot();
      const value = await build(snapshot);
      if (snapshot.commitSeq === this.snapshot().commitSeq) return { indexedSeq: snapshot.commitSeq, value };
    }
    throw new HuhuError("VERSION_CONFLICT", "知识索引追赶发布代次", { details: { reason: "INDEX_NOT_READY" } });
  }
}
