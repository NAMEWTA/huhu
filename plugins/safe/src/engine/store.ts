import { createHash, randomUUID } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, renameSync, rmdirSync, rmSync } from "node:fs";
import path from "node:path";
import { HuhuError, errors } from "@huhu/contracts";
import type { HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { KDF_PARAMS, hasSealedEnvelope, isSealedSize, open, seal } from "./crypto.js";
import { hasExportReader, withExportLease } from "./export-lease.js";
import { StoredEntry, TagDirectory, type Tag, type TagFields } from "./personal.js";

export const SAFE_FORMAT = 1;
const KEYRING = "keyring.json";
const MANIFEST = "manifest.json";
const SAFE_DIR = ".huhu/safe";
const STAGED_ENTRY = "entry.bin";
export const AUTO_LOCK_MINUTES = [1, 5, 15, 30] as const;

function base64(value: string): Buffer | null {
  const bytes = Buffer.from(value, "base64");
  return bytes.toString("base64") === value ? bytes : null;
}

function sealedSize(value: string, size: number): boolean {
  const bytes = base64(value);
  return bytes !== null && isSealedSize(bytes, size);
}

const Kdf = z
  .strictObject({
    name: z.literal("scrypt"),
    N: z
      .number()
      .int()
      .min(2)
      .max(KDF_PARAMS.N)
      .refine((n) => (n & (n - 1)) === 0),
    r: z.number().int().min(1).max(32),
    p: z.number().int().min(1).max(4),
    salt: z.string().refine((s) => base64(s)?.length === 16),
  })
  .refine(({ N, r }) => N * r <= KDF_PARAMS.N * KDF_PARAMS.r);
const CurrentRing = z.strictObject({
  kdf: Kdf,
  wrappedKey: z.string().refine((s) => sealedSize(s, 32)),
  keyCheck: z.string().refine((s) => base64(s)?.length === 32),
  createdAt: z.iso.datetime(),
  autoLockMinutes: z.number().refine((n) => AUTO_LOCK_MINUTES.some((minutes) => minutes === n)),
  lockOnLeave: z.boolean(),
  format: z.literal(SAFE_FORMAT),
  vaultKeyId: z.uuid(),
});
const Digest = z.string().regex(/^[0-9a-f]{64}$/);
const StoredRing = CurrentRing.extend({ checksum: Digest });
const Manifest = z.strictObject({
  format: z.literal(SAFE_FORMAT),
  vaultKeyId: z.uuid(),
  revision: z.int().nonnegative(),
  entries: z.record(z.uuid(), z.int().positive()),
  tags: z.int().positive().nullable(),
});
const StoredManifest = Manifest.extend({
  authentication: z.string().refine((s) => sealedSize(s, 0)),
  checksum: Digest,
});

export type SafeFiles = Pick<
  HuhuApi["vault"]["files"],
  "root" | "readOnly" | "abs" | "read" | "write" | "assertWritable"
>;
export type Keyring = z.infer<typeof CurrentRing>;
export type CurrentSafe = {
  ring: Keyring;
  file: string;
  version: string;
  manifest: z.infer<typeof StoredManifest>;
  manifestFingerprint: string;
};
export type EntryPrecondition = { kind: "create" | "update"; expectedRevision: number };
type SafeState =
  | { kind: "empty" }
  | { kind: "corrupt"; file: typeof KEYRING | typeof MANIFEST }
  | ({ kind: "ready" } & CurrentSafe);
type EntryDraft = Omit<StoredEntry, "revision">;
type PendingFile = { name: string; destination: string; bytes: Buffer };

export function corruptStore(file: string): HuhuError {
  if (file === KEYRING)
    return new HuhuError("INTERNAL", "keyring.json 缺失、损坏或存在旧格式密钥环，无法打开保险箱。请检查原始文件。", {
      retryable: false,
    });
  return new HuhuError("INTERNAL", `${file} 文件缺失或损坏，保险箱不可用`, { retryable: false });
}

export function wrappingContext(ring: Pick<Keyring, "format" | "vaultKeyId">): string {
  return `huhu-safe/v${ring.format}/${ring.vaultKeyId}/dk`;
}

function manifestContext(manifest: z.infer<typeof Manifest>): string {
  return `huhu-safe/v${manifest.format}/${manifest.vaultKeyId}/manifest:${JSON.stringify(manifest)}`;
}

// A locked snapshot has no data key. Never re-admit bytes that this process already rejected.
const damagedManifests = new Set<string>();
function manifestFingerprint(root: string, sha256: string): string {
  const key = realpathSync.native(root) + "\0" + sha256;
  if (damagedManifests.has(key)) throw corruptStore(MANIFEST);
  return key;
}

export function authenticateManifest(store: CurrentSafe, dk: Buffer): void {
  const { authentication, checksum: _, ...manifest } = store.manifest;
  try {
    open(dk, Buffer.from(authentication, "base64"), manifestContext(manifest));
  } catch {
    damagedManifests.add(store.manifestFingerprint);
    throw corruptStore(MANIFEST);
  }
}

function checksum(payload: object): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function encode(payload: object): Buffer {
  return Buffer.from(JSON.stringify(payload, null, 2) + "\n");
}

function encodeRing(ring: Keyring): Buffer {
  return encode({ ...ring, checksum: checksum(CurrentRing.parse(ring)) });
}

function encodeManifest(manifest: z.infer<typeof Manifest>, dk: Buffer): Buffer {
  const payload = {
    ...manifest,
    authentication: seal(dk, Buffer.alloc(0), manifestContext(manifest)).toString("base64"),
  };
  return encode({ ...payload, checksum: checksum(payload) });
}

function entryContext(manifest: CurrentSafe["manifest"], id: string, revision: number): string {
  return `huhu-safe/v${manifest.format}/${manifest.vaultKeyId}/entry:${id}:${revision}`;
}

function tagsContext(manifest: CurrentSafe["manifest"], revision: number): string {
  return `huhu-safe/v${manifest.format}/${manifest.vaultKeyId}/tags:${revision}`;
}

function sealJson(dk: Buffer, payload: object, context: string): Buffer {
  const cleartext = Buffer.from(JSON.stringify(payload));
  try {
    return seal(dk, cleartext, context);
  } finally {
    cleartext.fill(0);
  }
}

function entryAt(file: string) {
  return lstatSync(file, { throwIfNoEntry: false });
}

function parseCurrentRing(value: unknown) {
  const { checksum: digest, ...ring } = StoredRing.parse(value);
  if (digest !== checksum(ring)) throw corruptStore(KEYRING);
  return ring;
}

function parseManifest(value: unknown, ring: z.infer<typeof CurrentRing>) {
  const manifest = StoredManifest.parse(value);
  const { checksum: digest, ...payload } = manifest;
  if (manifest.vaultKeyId !== ring.vaultKeyId || digest !== checksum(payload)) throw corruptStore(MANIFEST);
  return manifest;
}

function entryPath(dir: string, id: string, revision: number): string {
  return `${dir}/current/entries/${id}-${revision}.bin`;
}

function tagsPath(dir: string, revision: number): string {
  return `${dir}/current/tags/${revision}.bin`;
}

function currentPaths(dir: string, manifest: CurrentSafe["manifest"]): string[] {
  return [
    `${dir}/current/${KEYRING}`,
    `${dir}/current/${MANIFEST}`,
    ...Object.entries(manifest.entries).map(([id, revision]) => entryPath(dir, id, revision)),
    ...(manifest.tags === null ? [] : [tagsPath(dir, manifest.tags)]),
  ];
}

const pendingSafeIo = new WeakMap<SafeFiles, Promise<void>>();

function withSafeSnapshot<T>(files: SafeFiles, operation: () => Promise<T>): Promise<T> {
  const committed = (pendingSafeIo.get(files) ?? Promise.resolve()).then(operation);
  const tail = committed.then(
    () => undefined,
    () => undefined,
  );
  pendingSafeIo.set(files, tail);
  void tail.then(() => {
    if (pendingSafeIo.get(files) === tail) pendingSafeIo.delete(files);
  });
  return committed;
}

export function withSafePackageSnapshot<T>(
  files: SafeFiles,
  read: (required: ReadonlyMap<string, string>) => Promise<T>,
): Promise<T> {
  return withSafeSnapshot(files, () =>
    withExportLease(files.root, () => read(new SafeStore(files, path.join(files.root, SAFE_DIR)).packageFiles())),
  );
}

export function validateSafePackage(files: SafeFiles): void {
  try {
    new SafeStore(files, path.join(files.root, SAFE_DIR)).packageFiles();
  } catch {
    throw errors.invalidInput("数据包中的保险箱文件不完整或格式无效");
  }
}

export function safeGitSnapshots(files: SafeFiles) {
  const store = new SafeStore(files, path.join(files.root, SAFE_DIR));
  return {
    withLock: <T>(operation: () => Promise<T>) => withSafeSnapshot(files, operation),
    capture() {
      const snapshot = store.currentFileBytes();
      const parents = new Set([...snapshot.keys()].map((file) => path.posix.dirname(file)));
      if (parents.size) parents.add(".huhu");
      for (const dir of parents)
        if (!entryAt(files.abs(dir))?.isDirectory()) throw corruptStore("Git 同步所需的保险箱目录");
      return snapshot;
    },
    async requiredPaths(read: (file: string) => Promise<Buffer>): Promise<readonly string[]> {
      const ring = parseCurrentRing(
        JSON.parse((await read(`${SAFE_DIR}/current/${KEYRING}`)).toString("utf8")) as unknown,
      );
      const manifest = parseManifest(
        JSON.parse((await read(`${SAFE_DIR}/current/${MANIFEST}`)).toString("utf8")) as unknown,
        ring,
      );
      const paths = currentPaths(SAFE_DIR, manifest);
      for (const file of paths.slice(2)) if (!hasSealedEnvelope(await read(file))) throw corruptStore("保险箱密文");
      return paths;
    },
  };
}

export class SafeStore {
  private readonly relativeDir: string;

  constructor(
    private readonly files: SafeFiles,
    dir: string,
  ) {
    this.relativeDir = path.relative(files.root, dir).split(path.sep).join("/");
  }

  load(): SafeState {
    let checkedFile: typeof KEYRING | typeof MANIFEST = KEYRING;
    try {
      const dir = this.files.abs(this.relativeDir);
      const stat = entryAt(dir);
      if (!stat) return { kind: "empty" };
      if (!stat.isDirectory()) return { kind: "corrupt", file: KEYRING };
      const current = entryAt(path.join(dir, "current"));
      if (entryAt(path.join(dir, KEYRING))) return { kind: "corrupt", file: KEYRING };
      if (entryAt(path.join(dir, MANIFEST))) return { kind: "corrupt", file: MANIFEST };
      if (!current && readdirSync(dir).length === 0) return { kind: "empty" };
      if (!current?.isDirectory()) return { kind: "corrupt", file: KEYRING };
      const base = `${this.relativeDir}/current`;
      const file = `${base}/${KEYRING}`;
      const storedRing = this.readJson(file);
      const ring = parseCurrentRing(storedRing.value);
      checkedFile = MANIFEST;
      const storedManifest = this.readJson(`${base}/${MANIFEST}`);
      const manifest = parseManifest(storedManifest.value, ring);
      return {
        kind: "ready",
        ring,
        manifest,
        manifestFingerprint: manifestFingerprint(this.files.root, storedManifest.sha256),
        version: storedRing.version,
        file,
      };
    } catch {
      return { kind: "corrupt", file: checkedFile };
    }
  }

  private readJson(file: string): { value: unknown; version: string; sha256: string } {
    if (!entryAt(this.files.abs(file))?.isFile()) throw new Error("Missing Safe file");
    const stored = this.files.read(file, "sha256");
    if (!stored) throw new Error("Missing Safe file");
    return {
      value: JSON.parse(stored.bytes.toString("utf8")) as unknown,
      version: stored.version,
      sha256: stored.sha256,
    };
  }

  async initialize(ring: z.infer<typeof CurrentRing>, dk: Buffer, guard: () => void): Promise<void> {
    const manifest = {
      format: SAFE_FORMAT,
      vaultKeyId: ring.vaultKeyId,
      revision: 0,
      entries: {},
      tags: null,
    } as const;
    const manifestBytes = encodeManifest(manifest, dk);
    await this.enqueue(() =>
      this.stage(async (dir) => {
        guard();
        await this.files.write(`${dir}/${KEYRING}`, encodeRing(ring), { expectedVersion: null });
        guard();
        await this.files.write(`${dir}/${MANIFEST}`, manifestBytes, { expectedVersion: null });
        guard();
        const state = this.load();
        if (state.kind === "corrupt") throw corruptStore(state.file);
        if (state.kind === "ready") throw errors.invalidInput("保险箱已经设置过");
        const destination = this.files.abs(`${this.relativeDir}/current`);
        mkdirSync(path.dirname(destination), { recursive: true });
        // One rename publishes both files. There is no await between checking the session and publishing.
        renameSync(this.files.abs(dir), destination);
      }),
    );
  }

  async replaceRing(previous: CurrentSafe, ring: Keyring, guard: () => void): Promise<void> {
    await this.enqueue(() =>
      this.stage(async (dir) => {
        guard();
        await this.files.write(`${dir}/${KEYRING}`, encodeRing(ring), { expectedVersion: null });
        guard();
        this.assertVersion(previous);
        renameSync(this.files.abs(`${dir}/${KEYRING}`), this.files.abs(previous.file));
      }),
    );
  }

  readEntry(store: CurrentSafe, dk: Buffer, entryId: string): StoredEntry {
    const revision = store.manifest.entries[entryId];
    if (revision === undefined) throw errors.notFound("条目不存在");
    try {
      const file = this.entryFile(entryId, revision);
      const entry = entryAt(this.files.abs(file))?.isFile() ? this.files.read(file) : null;
      if (!entry) throw corruptStore("条目密文");
      const cleartext = open(dk, entry.bytes, entryContext(store.manifest, entryId, revision));
      try {
        const data = StoredEntry.parse(JSON.parse(cleartext.toString("utf8")) as unknown);
        if (
          data.entryId !== entryId ||
          data.revision !== revision ||
          new Set(data.accounts.map((account) => account.accountId)).size !== data.accounts.length
        )
          throw corruptStore("条目密文");
        return data;
      } finally {
        cleartext.fill(0);
      }
    } catch {
      throw corruptStore("条目密文");
    }
  }

  readTags(store: CurrentSafe, dk: Buffer): Tag[] {
    const revision = store.manifest.tags;
    if (revision === null) return [];
    try {
      const file = this.tagsFile(revision);
      const stored = entryAt(this.files.abs(file))?.isFile() ? this.files.read(file) : null;
      if (!stored) throw new Error("Missing tag directory");
      const cleartext = open(dk, stored.bytes, tagsContext(store.manifest, revision));
      try {
        const directory = TagDirectory.parse(JSON.parse(cleartext.toString("utf8")) as unknown);
        const { tags } = directory;
        if (
          directory.revision !== revision ||
          new Set(tags.map((tag) => tag.tagId)).size !== tags.length ||
          new Set(tags.map((tag) => tag.name)).size !== tags.length
        )
          throw new Error("Invalid tag directory");
        return tags;
      } finally {
        cleartext.fill(0);
      }
    } catch {
      throw corruptStore("标签密文");
    }
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    return withSafeSnapshot(this.files, operation);
  }

  packageFiles(): ReadonlyMap<string, string> {
    return this.collectCurrentFiles(({ sha256 }) => sha256, "备份");
  }

  currentFileBytes(): ReadonlyMap<string, Buffer> {
    return this.collectCurrentFiles(({ bytes }) => bytes, "Git 同步");
  }

  private collectCurrentFiles<T>(
    capture: (snapshot: { bytes: Buffer; sha256: string }) => T,
    forOperation: "备份" | "Git 同步",
  ): ReadonlyMap<string, T> {
    const state = this.load();
    if (state.kind === "corrupt") throw corruptStore(state.file);
    if (state.kind === "empty") return new Map();
    const required = new Map<string, T>();
    for (const file of currentPaths(this.relativeDir, state.manifest)) {
      if (!entryAt(this.files.abs(file))?.isFile()) throw corruptStore(`${forOperation}所需的保险箱文件`);
      const snapshot = this.files.read(file, "sha256");
      if (!snapshot || (file.endsWith(".bin") && !hasSealedEnvelope(snapshot.bytes)))
        throw corruptStore(`${forOperation}所需的保险箱文件`);
      if (
        file === `${this.relativeDir}/current/${MANIFEST}` &&
        manifestFingerprint(this.files.root, snapshot.sha256) !== state.manifestFingerprint
      )
        throw errors.versionConflict(snapshot.version);
      required.set(file, capture(snapshot));
    }
    this.assertVersion(state);
    return required;
  }

  private current(): CurrentSafe {
    const store = this.load();
    if (store.kind === "corrupt") throw corruptStore(store.file);
    if (store.kind !== "ready") throw corruptStore(MANIFEST);
    return store;
  }

  commitEntry(
    dk: Buffer,
    draft: EntryDraft,
    precondition: EntryPrecondition,
    guard: () => void,
    newTags: TagFields[] = [],
  ): Promise<number> {
    return this.enqueue(async () => {
      guard();
      const store = this.current();
      const currentRevision = store.manifest.entries[draft.entryId];
      if (precondition.kind === "create") {
        if (store.manifest.revision !== precondition.expectedRevision)
          throw errors.versionConflict(String(store.manifest.revision));
        if (currentRevision !== undefined) throw errors.nameConflict(draft.entryId);
      } else {
        if (currentRevision === undefined) throw errors.notFound("条目不存在");
        if (currentRevision !== precondition.expectedRevision) throw errors.versionConflict(String(currentRevision));
      }
      const tagIds = new Set(draft.tagIds);
      let changedTags: Tag[] | undefined;
      if (draft.tagIds.length || newTags.length) {
        const tags = this.readTags(store, dk);
        const available = new Set(tags.map((tag) => tag.tagId));
        if (draft.tagIds.some((id) => !available.has(id))) throw errors.notFound("所选标签已被删除");
        const byName = new Map(tags.map((tag) => [tag.name, tag]));
        for (const input of newTags) {
          const existing = byName.get(input.name);
          if (existing) {
            tagIds.add(existing.tagId);
          } else {
            const tag = { ...input, tagId: randomUUID() };
            tags.push(tag);
            byName.set(tag.name, tag);
            tagIds.add(tag.tagId);
            changedTags = tags;
          }
        }
      }
      const published = await this.publish(store, dk, [{ ...draft, tagIds: [...tagIds] }], changedTags, guard);
      return published.entries[draft.entryId]!;
    });
  }

  commitTags(dk: Buffer, store: CurrentSafe, tags: Tag[], entries: EntryDraft[], guard: () => void): Promise<number> {
    return this.enqueue(async () => {
      guard();
      this.assertVersion(store);
      return (await this.publish(store, dk, entries, tags, guard)).revision;
    });
  }

  deleteEntry(dk: Buffer, entryId: string, expectedRevision: number, guard: () => void): Promise<void> {
    return this.enqueue(async () => {
      guard();
      const store = this.current();
      const revision = store.manifest.entries[entryId];
      if (revision === undefined) throw errors.notFound("条目不存在");
      if (revision !== expectedRevision) throw errors.versionConflict(String(revision));
      await this.publish(store, dk, [], undefined, guard, entryId);
    });
  }

  private async publish(
    store: CurrentSafe,
    dk: Buffer,
    drafts: EntryDraft[],
    tags: Tag[] | undefined,
    guard: () => void,
    removeEntryId?: string,
  ) {
    authenticateManifest(store, dk);
    const { authentication: _auth, checksum: _sum, ...previous } = store.manifest;
    const next = { ...previous, revision: previous.revision + 1, entries: { ...previous.entries } };
    if (removeEntryId) delete next.entries[removeEntryId];
    if (!Number.isSafeInteger(next.revision)) throw errors.invalidInput("保险箱版本已达上限");
    const pending: PendingFile[] = drafts.map((draft, index) => {
      const { entryId } = draft;
      const file = (revision: number) => this.entryFile(entryId, revision);
      const revision = this.nextRevision(previous.entries[entryId] ?? 0, file);
      next.entries[entryId] = revision;
      return {
        name: index ? `${index}-${STAGED_ENTRY}` : STAGED_ENTRY,
        destination: file(revision),
        bytes: sealJson(dk, { ...draft, revision }, entryContext(store.manifest, entryId, revision)),
      };
    });
    if (tags) {
      const revision = this.nextRevision(previous.tags ?? 0, (version) => this.tagsFile(version));
      next.tags = revision;
      pending.push({
        name: "tags.bin",
        destination: this.tagsFile(revision),
        bytes: sealJson(dk, { revision, tags }, tagsContext(store.manifest, revision)),
      });
    }
    const manifest: PendingFile = {
      name: MANIFEST,
      destination: `${this.relativeDir}/current/${MANIFEST}`,
      bytes: encodeManifest(next, dk),
    };
    const files = [...pending, manifest];
    await this.stage(async (dir) => {
      for (const file of files) {
        await this.files.write(`${dir}/${file.name}`, file.bytes, { expectedVersion: null });
        guard();
      }
      this.assertVersion(store);
      for (const file of files) {
        if (!this.files.read(`${dir}/${file.name}`)?.bytes.equals(file.bytes)) throw corruptStore("暂存文件");
      }
      const installed: string[] = [];
      try {
        for (const file of pending) {
          const destination = this.files.abs(file.destination);
          if (entryAt(destination)) throw errors.versionConflict(String(previous.revision));
          mkdirSync(path.dirname(destination), { recursive: true });
          renameSync(this.files.abs(`${dir}/${file.name}`), destination);
          installed.push(destination);
        }
        // The manifest publishes the tag directory and every entry revision together.
        renameSync(this.files.abs(`${dir}/${manifest.name}`), this.files.abs(manifest.destination));
      } catch (error) {
        for (const file of installed) {
          try {
            rmSync(file, { force: true });
          } catch {
            // Failed cleanup leaves immutable ciphertext outside the active manifest.
          }
        }
        throw error;
      }
      // Still under the publication/snapshot lock. Cleanup must never roll back an installed manifest.
      this.collectReplaced(store, manifest, dk);
    });
    return next;
  }

  // Only authenticated replacements may be retried after a reader leaves. Never sweep the directory.
  private readonly deferredCollection = new Map<string, string>();

  private collectReplaced(previous: CurrentSafe, published: PendingFile, dk: Buffer): void {
    try {
      // Git may promise to retain a previous generation locally, even after removing it from its index.
      // The Safe plugin has no per-object release receipt from sync.
      if (
        entryAt(path.join(this.files.root, ".git")) ||
        entryAt(path.join(this.files.root, ".huhu", "sync", "config.json"))
      )
        return;
      const current = this.current();
      if (
        current.version !== previous.version ||
        !this.files.read(published.destination)?.bytes.equals(published.bytes)
      )
        return;
      authenticateManifest(current, dk);
      const before = previous.manifest;
      const retained = new Set(currentPaths(this.relativeDir, current.manifest).map((file) => file.toLowerCase()));
      for (const [id, revision] of Object.entries(before.entries)) {
        if (current.manifest.entries[id] !== revision)
          this.deferredCollection.set(this.entryFile(id, revision), entryContext(before, id, revision));
      }
      if (before.tags !== null && before.tags !== current.manifest.tags)
        this.deferredCollection.set(this.tagsFile(before.tags), tagsContext(before, before.tags));
      // Any export starting after this check can only select the already published manifest.
      if (!this.deferredCollection.size || hasExportReader(this.files.root)) return;
      const collect = (file: string, context: string) => {
        if (retained.has(file.toLowerCase())) return;
        const target = this.files.abs(file);
        for (let dir = path.posix.dirname(file); dir !== "."; dir = path.posix.dirname(dir)) {
          if (!entryAt(this.files.abs(dir))?.isDirectory()) return;
        }
        const stat = lstatSync(target, { bigint: true });
        if (!stat.isFile() || stat.nlink !== 1n || !stat.ino) return;
        const snapshot = this.files.read(file);
        if (!snapshot) return;
        // Authentication binds the object to this vault, kind, identifier and revision.
        open(dk, snapshot.bytes, context).fill(0);
        const checked = lstatSync(target, { bigint: true });
        if (
          checked.dev !== stat.dev ||
          checked.ino !== stat.ino ||
          checked.ctimeNs !== stat.ctimeNs ||
          checked.nlink !== 1n
        )
          return;
        rmSync(target);
      };
      for (const [file, context] of this.deferredCollection) {
        this.deferredCollection.delete(file);
        collect(file, context);
      }
    } catch {
      // An unreadable, replaced or busy object stays on disk. The new generation is already committed.
    }
  }

  private nextRevision(previous: number, file: (revision: number) => string): number {
    // Unpublished ciphertext can remain after an interrupted publish.
    let revision = previous + 1;
    while (Number.isSafeInteger(revision) && entryAt(this.files.abs(file(revision)))) revision++;
    if (!Number.isSafeInteger(revision)) throw errors.invalidInput("保险箱版本已达上限");
    return revision;
  }

  private entryFile(id: string, revision: number): string {
    return entryPath(this.relativeDir, id, revision);
  }

  private tagsFile(revision: number): string {
    return tagsPath(this.relativeDir, revision);
  }

  assertVersion(previous: CurrentSafe): void {
    const state = this.load();
    if (state.kind === "corrupt") throw corruptStore(state.file);
    if (state.kind !== "ready") throw corruptStore(KEYRING);
    if (state.file !== previous.file || state.version !== previous.version) throw errors.versionConflict(state.version);
    if (state.manifest.checksum !== previous.manifest.checksum)
      throw errors.versionConflict(String(state.manifest.revision));
  }

  private async stage(operation: (dir: string) => Promise<void>): Promise<void> {
    this.files.assertWritable();
    // Vault ZIP and Git omit cache. An interrupted prepare leaves only unpublished files there.
    const prefix = this.files.abs(".huhu/cache/safe-write-");
    mkdirSync(path.dirname(prefix), { recursive: true });
    const local = mkdtempSync(prefix);
    const relative = path.relative(this.files.root, local).split(path.sep).join("/");
    try {
      await operation(relative);
    } finally {
      try {
        if (entryAt(local)) {
          for (const file of readdirSync(local)) rmSync(path.join(local, file), { force: true });
          rmdirSync(local);
        }
      } catch {
        // Cleanup cannot change the result of an already published operation.
      }
    }
  }
}
