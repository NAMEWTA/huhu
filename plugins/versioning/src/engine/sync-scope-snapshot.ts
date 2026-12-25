import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { HuhuError, errors } from "@huhu/contracts";
import { z } from "zod";
import {
  MCP_PORTABLE_SYNC_PATH,
  SyncScopePreviewSchema,
  SyncScopeSelection,
  type SyncScopePreview,
} from "../shared/sync-scope.js";
import { scrubEnvironment } from "./git-environment.js";
import { GitRunner } from "./git.js";
import { gitTree } from "./safe-git.js";
import { ledgerKind, portableDeclaration } from "./sync-scope-paths.js";
import type { SyncScopeSources } from "./sync-scope-preview.js";

/** A private Git projection; never stage or derive its parent from the ordinary Vault. */
export const SCOPE_MANIFEST_PATH = ".huhu/explicit-scope/v1/manifest.json";
const maxFiles = 20_000;
const maxBytes = 64 * 1024 * 1024;
const maxManifestBytes = 2 * 1024 * 1024;
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const ordered = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const invalid = () => errors.invalidInput("无法核验完整的显式资料快照，请重新预览");
const oid = z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u);
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const entrySchema = z.strictObject({
  path: z.string(),
  category: z.enum(["ledger-records", "ledger-attachments", "mcp-portable"]),
  sha256: digest,
  size: z.number().int().nonnegative().max(maxBytes),
});
export const ScopeSnapshotManifest = z.strictObject({
  format: z.literal(1),
  kind: z.literal("huhu-explicit-scope"),
  ref: z.string(),
  selection: SyncScopeSelection,
  sourceRevisions: z.strictObject({ ledger: digest.nullable(), mcp: digest.nullable() }),
  entries: z.array(entrySchema).min(1).max(maxFiles),
});
export type ScopeSnapshotManifest = z.infer<typeof ScopeSnapshotManifest>;
type ScopeEntry = z.infer<typeof entrySchema>;
export type ScopeSnapshotMaterial = { manifest: ScopeSnapshotManifest; bytes: ReadonlyMap<string, Uint8Array> };
export const scopeSnapshotRef = (ordinaryBranch: string) => "refs/huhu/explicit-scope-v1/" + hash(ordinaryBranch);

function category(file: string): ScopeEntry["category"] | null {
  return file === MCP_PORTABLE_SYNC_PATH ? "mcp-portable" : ledgerKind(file);
}

function assertManifest(manifest: ScopeSnapshotManifest, ref: string) {
  const approved = manifest.selection;
  if (
    !/^refs\/huhu\/explicit-scope-v1\/[a-f0-9]{64}$/u.test(ref) ||
    manifest.ref !== ref ||
    Boolean(manifest.sourceRevisions.ledger) !== (approved.includeLedgerRecords || approved.includeLedgerAttachments) ||
    Boolean(manifest.sourceRevisions.mcp) !== approved.includeMcpPortable
  )
    throw invalid();
  let bytes = 0;
  let prior: string | undefined;
  for (const row of manifest.entries) {
    const selected =
      row.category === "ledger-records"
        ? approved.includeLedgerRecords
        : row.category === "ledger-attachments"
          ? approved.includeLedgerAttachments
          : approved.includeMcpPortable;
    if (!selected || category(row.path) !== row.category || (prior !== undefined && ordered(prior, row.path) >= 0))
      throw invalid();
    bytes += row.size;
    if (bytes > maxBytes) throw invalid();
    prior = row.path;
  }
  if (approved.includeMcpPortable && !manifest.entries.some((p) => p.category === "mcp-portable")) throw invalid();
}

/** The same gate is checked during confirmation and again before owner bytes
 * are captured. Do not silently omit an attachment while sending its linked
 * state or persist a selection that has not admitted a complete portable file. */
export function requireScopeDraftReady(proposed: SyncScopePreview, ref: string) {
  const draft = SyncScopePreviewSchema.parse(proposed);
  if (draft.destination.status !== "matched" || scopeSnapshotRef(draft.destination.branch) !== ref) throw invalid();
  if (
    draft.selection.includeLedgerRecords &&
    draft.selection.includeLedgerAttachments &&
    draft.skipped.some(
      ({ path, reason }) => ledgerKind(path) === "ledger-attachments" && reason.startsWith("命中现有排除规则"),
    )
  )
    throw errors.invalidInput("现有排除规则影响所选账本凭证，请改选脱附正文或仅附件，再重新确认");
  if (draft.selection.includeMcpPortable && !draft.planned.some(({ path }) => path === MCP_PORTABLE_SYNC_PATH))
    throw errors.invalidInput("MCP 便携声明未纳入本次范围，请核对排除规则或重新选择");
  if (!draft.planned.some(({ category }) => category !== "default")) throw invalid();
  return draft;
}

/** Only used after an explicit approval. Re-read the approved projections from
 * their owners, not raw working-tree paths. The draft itself never has bytes. */
export async function captureScopeMaterial(
  proposed: SyncScopePreview,
  ref: string,
  sources: SyncScopeSources,
  signal: AbortSignal,
): Promise<ScopeSnapshotMaterial> {
  signal.throwIfAborted();
  const draft = requireScopeDraftReady(proposed, ref);
  const { selection, sourceRevisions } = draft;
  const rows = draft.planned.filter((row) => row.category !== "default");
  const wanted = new Set(rows.map(({ path }) => path));
  if (!rows.length || rows.length > maxFiles || wanted.size !== rows.length) throw invalid();
  const bytes = new Map<string, Uint8Array>();
  const ledgerPaths = rows.filter(({ category }) => category.startsWith("ledger")).map(({ path }) => path);
  if (selection.includeLedgerRecords || selection.includeLedgerAttachments) {
    if (!sourceRevisions.ledger || !sources.captureLedger) throw invalid();
    const ledger = await sources.captureLedger(
      selection.includeLedgerAttachments,
      sourceRevisions.ledger,
      ledgerPaths,
      signal,
    );
    signal.throwIfAborted();
    if (!ledger || ledger.size !== ledgerPaths.length || ledgerPaths.some((file) => !ledger.has(file))) throw invalid();
    for (const [file, value] of ledger) bytes.set(file, Buffer.from(value));
  }
  if (selection.includeMcpPortable) {
    if (!sourceRevisions.mcp) throw invalid();
    const supplied = await sources.mcp(signal);
    signal.throwIfAborted();
    const document = portableDeclaration.safeParse(supplied?.document);
    if (
      !document.success ||
      !supplied ||
      !Number.isSafeInteger(supplied.rejectedCount) ||
      supplied.rejectedCount < 0 ||
      new Set(document.data.sources.map(({ namespace }) => namespace)).size !== document.data.sources.length
    )
      throw invalid();
    const encoded = Buffer.from(JSON.stringify(document.data), "utf8");
    if (hash(encoded) !== sourceRevisions.mcp) throw invalid();
    if (wanted.has(MCP_PORTABLE_SYNC_PATH)) bytes.set(MCP_PORTABLE_SYNC_PATH, encoded);
    else throw invalid();
  }
  if (bytes.size !== wanted.size || [...bytes.keys()].some((file) => !wanted.has(file))) throw invalid();
  const entries: ScopeEntry[] = rows
    .map(({ path: file, category: kind }) => {
      const declared = category(file);
      if (!declared || declared !== kind || !bytes.has(file)) throw invalid();
      const value = bytes.get(file)!;
      return { path: file, category: declared, sha256: hash(value), size: value.byteLength };
    })
    .sort((a, b) => ordered(a.path, b.path));
  const manifest = ScopeSnapshotManifest.parse({
    format: 1,
    kind: "huhu-explicit-scope",
    ref,
    selection,
    sourceRevisions,
    entries,
  });
  assertManifest(manifest, ref);
  signal.throwIfAborted();
  return { manifest, bytes };
}

async function readBoundedBlob(git: GitRunner, object: string, maximum: number, signal: AbortSignal) {
  const value = oid.parse(object);
  const size = Number((await git.run(["cat-file", "-s", value], { signal })).stdout.trim());
  if (!Number.isSafeInteger(size) || size < 0 || size > maximum) throw invalid();
  const bytes = await git.runBuffer(["cat-file", "blob", value], { signal });
  if (bytes.byteLength !== size) throw invalid();
  return bytes;
}

/** Read only the explicitly fetched snapshot tree. No import, writes to the
 * Vault, ordinary Git ref, or model credentials are authorized here. */
export async function validateScopeSnapshot(
  git: GitRunner,
  commit: string,
  ref: string,
  signal: AbortSignal,
  consume?: (entry: ScopeEntry, bytes: Uint8Array) => void,
) {
  const entries = await gitTree(git, oid.parse(commit));
  const meta = entries.get(SCOPE_MANIFEST_PATH);
  if (!meta || meta.mode !== "100644" || entries.size > maxFiles + 1) throw invalid();
  const manifest = ScopeSnapshotManifest.parse(
    JSON.parse((await readBoundedBlob(git, meta.oid, maxManifestBytes, signal)).toString("utf8")),
  );
  assertManifest(manifest, ref);
  if (manifest.entries.length + 1 !== entries.size) throw invalid();
  for (const row of manifest.entries) {
    signal.throwIfAborted();
    const entry = entries.get(row.path);
    if (!entry || entry.mode !== "100644") throw invalid();
    const bytes = await readBoundedBlob(git, entry.oid, row.size, signal);
    if (bytes.byteLength !== row.size || hash(bytes) !== row.sha256) throw invalid();
    if (row.category === "mcp-portable") {
      const parsed = portableDeclaration.safeParse(JSON.parse(bytes.toString("utf8")));
      if (
        !parsed.success ||
        new Set(parsed.data.sources.map(({ namespace }) => namespace)).size !== parsed.data.sources.length ||
        hash(JSON.stringify(parsed.data)) !== manifest.sourceRevisions.mcp
      )
        throw invalid();
    }
    consume?.(row, bytes);
  }
  return manifest;
}

export async function withPrivateScopeRepository<T>(
  signal: AbortSignal,
  operation: (git: GitRunner) => Promise<T>,
): Promise<T> {
  signal.throwIfAborted();
  const root = mkdtempSync(path.join(os.tmpdir(), "huhu-explicit-scope-")); // 0700; never the Vault worktree
  try {
    const emptyConfig = path.join(root, "empty-config");
    writeFileSync(emptyConfig, "", { flag: "wx", mode: 0o600 });
    const git = new GitRunner({
      workTree: root,
      env: {
        ...scrubEnvironment(),
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_GLOBAL: emptyConfig,
        GIT_ALLOW_PROTOCOL: "",
        GIT_NO_REPLACE_OBJECTS: "1",
      },
    });
    await git.run(["init", "--quiet", "--bare", "--template="], { signal });
    return await operation(git);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/** A real single-parent Git commit with exactly the approved tree; its parent
 * is only a verified already-fetched remote snapshot. No caller can substitute
 * an ordinary Vault HEAD or index, because this runs in a private repository. */
async function buildScopeSnapshotCommit(
  git: GitRunner,
  material: ScopeSnapshotMaterial,
  parent: string | null,
  ref: string,
  signal: AbortSignal,
) {
  const manifest = ScopeSnapshotManifest.parse(material.manifest);
  assertManifest(manifest, ref);
  if (material.bytes.size !== manifest.entries.length) throw invalid();
  if (parent) await validateScopeSnapshot(git, parent, ref, signal);
  const metadata = Buffer.from(JSON.stringify(manifest), "utf8");
  if (metadata.byteLength > maxManifestBytes) throw invalid();
  await git.run(["read-tree", "--empty"], { signal });
  const stage = async (file: string, value: Uint8Array) => {
    signal.throwIfAborted();
    const blob = oid.parse(
      (await git.run(["hash-object", "-w", "--stdin"], { input: Buffer.from(value), signal })).stdout.trim(),
    );
    await git.run(["update-index", "--add", "--cacheinfo", "100644," + blob + "," + file], { signal });
  };
  for (const row of manifest.entries) {
    const bytes = material.bytes.get(row.path);
    if (!bytes || bytes.byteLength !== row.size || hash(bytes) !== row.sha256) throw invalid();
    await stage(row.path, bytes);
  }
  await stage(SCOPE_MANIFEST_PATH, metadata);
  const tree = oid.parse((await git.run(["write-tree"], { signal })).stdout.trim());
  const commit = oid.parse(
    (
      await git.run(
        [
          "-c",
          "commit.gpgSign=false",
          "commit-tree",
          tree,
          ...(parent ? ["-p", oid.parse(parent)] : []),
          "-m",
          "HUHU 显式资料快照 v1",
        ],
        {
          signal,
          env: {
            GIT_AUTHOR_NAME: "HUHU",
            GIT_AUTHOR_EMAIL: "huhu@localhost",
            GIT_COMMITTER_NAME: "HUHU",
            GIT_COMMITTER_EMAIL: "huhu@localhost",
          },
        },
      )
    ).stdout.trim(),
  );
  const recorded = await validateScopeSnapshot(git, commit, ref, signal);
  if (JSON.stringify(recorded) !== JSON.stringify(manifest)) throw invalid();
  signal.throwIfAborted();
  return commit;
}

export type ScopeInvocation = (
  git: GitRunner,
  args: readonly string[],
  signal: AbortSignal,
) => Promise<{ stdout: string }>;

export function scopeReadArgs(remote: string, ref: string) {
  return ["ls-remote", "--refs", remote, ref];
}
export function scopeFetchArgs(remote: string, ref: string) {
  return ["fetch", "--quiet", "--no-tags", "--no-recurse-submodules", "--no-write-fetch-head", remote, ref];
}
export function scopePushArgs(remote: string, ref: string, prior: string | null, commit: string) {
  // The exact prior is enforced remotely; the candidate is a verified child
  // of prior. This is not permission to replace non-fast-forward history.
  return [
    "push",
    "--quiet",
    "--no-follow-tags",
    "--recurse-submodules=no",
    "--force-with-lease=" + ref + ":" + (prior ? oid.parse(prior) : ""),
    remote,
    oid.parse(commit) + ":" + ref,
  ];
}
export async function readScopeTip(
  git: GitRunner,
  invoke: ScopeInvocation,
  remote: string,
  ref: string,
  signal: AbortSignal,
): Promise<string | null> {
  const { stdout } = await invoke(git, scopeReadArgs(remote, ref), signal);
  if (!stdout.trim()) return null;
  const lines = stdout.replace(/\r?\n$/u, "").split(/\r?\n/u);
  const [value, actual, ...rest] = lines[0]?.split("\t") ?? [];
  if (lines.length !== 1 || rest.length || actual !== ref) throw invalid();
  return oid.parse(value);
}

export interface ScopeSnapshotSendReceipt {
  ref: string;
  old: string | null;
  commit: string;
  confirmed: true;
}
/** The approved old tip is never rebased or silently refreshed. The holder of
 * the original approval/receipt supplies the bound transport and current-scope
 * callback. If send becomes uncertain, the caller must read back this exact
 * candidate and must not issue another send. */
export async function sendScopeSnapshot(
  material: ScopeSnapshotMaterial,
  remote: string,
  ref: string,
  expected: string | null,
  signal: AbortSignal,
  invoke: ScopeInvocation,
  checkCurrent: () => void | Promise<void>,
  persistCandidate: (commit: string) => void | Promise<void>,
): Promise<ScopeSnapshotSendReceipt> {
  return withPrivateScopeRepository(signal, async (git) => {
    await checkCurrent();
    if ((await readScopeTip(git, invoke, remote, ref, signal)) !== expected)
      throw errors.versionConflict("远端资料快照已变化");
    if (expected) {
      await invoke(git, scopeFetchArgs(remote, ref), signal);
      const fetched = await git.run(["cat-file", "-t", oid.parse(expected)], { signal });
      if (fetched.stdout.trim() !== "commit") throw invalid();
    }
    const commit = await buildScopeSnapshotCommit(git, material, expected, ref, signal);
    if ((await readScopeTip(git, invoke, remote, ref, signal)) !== expected)
      throw errors.versionConflict("远端资料快照已变化");
    await checkCurrent();
    signal.throwIfAborted();
    await persistCandidate(commit);
    await checkCurrent();
    signal.throwIfAborted();
    try {
      await invoke(git, scopePushArgs(remote, ref, expected, commit), signal);
      if ((await readScopeTip(git, invoke, remote, ref, signal)) !== commit)
        throw new Error("scope tip did not confirm candidate");
      await checkCurrent();
      return { ref, old: expected, commit, confirmed: true };
    } catch {
      throw new HuhuError("INTERNAL", "显式资料快照发送结果尚未确认，请回查原确认，不能再次发送", {
        retryable: false,
        details: { outcome: "unknown", ref, commit },
      });
    }
  });
}
