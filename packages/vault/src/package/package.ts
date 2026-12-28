import { createHash, randomBytes } from "node:crypto";
import {
  closeSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import path from "node:path";
import { ARCHIVE_ROOT, errors, newVaultId, type PackageByteProgress } from "@huhu/contracts";
import { Zip, ZipDeflate } from "fflate";
import {
  packageKey,
  packageEntries,
  extractEntry,
  checkDirectory,
  MAX_ENTRIES,
  MAX_MANIFEST_BYTES,
} from "./stream-zip.js";
import { z } from "zod";
import {
  CREATION_STAGE_PREFIX,
  isAutomationDatabasePath,
  isNotesDisplayPreferencesPath,
  isVaultLocalPath,
  normalizeRelPath,
} from "../paths.js";
import { renameNoReplace } from "../rename.js";
import { publishDirectory, stagedDirectory } from "./publish-directory.js";
import { HUHU_DIR, VaultJsonSchema } from "../vault-metadata.js";
import { VaultFiles } from "../write.js";

export const PACKAGE_MANIFEST = "huhu-package.json";
export const MAX_FILE_BYTES = 200 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 4 * 1024 * 1024 * 1024;

/** Observational only: optional progress consumers cannot interrupt or own
 * publishing, cancellation, validation or cleanup of the actual package. */
type ReportPackageProgress = (progress: PackageByteProgress) => void;
function reportProgress(report: ReportPackageProgress | undefined, value: PackageByteProgress): void {
  try {
    report?.(value);
  } catch {
    // Keep the original transfer contract if a transient display observer fails.
  }
}

const ManifestSchema = z.object({
  format: z.literal("huhu-package"),
  version: z.literal(1),
  vaultId: z.string(),
  vaultName: z.string(),
  createdAt: z.string(),
  files: z.array(z.object({ path: z.string(), sha256: z.string(), size: z.number().int().min(0) })),
});
export type PackageManifest = z.infer<typeof ManifestSchema>;
export type ValidatePackageStaging = (files: VaultFiles, restored: ReadonlyMap<string, string>) => void;

export const PackageKnowledgeRestore = z.strictObject({
  state: z.enum(["merged", "isolated"]),
  deletionEpoch: z.int().nonnegative(),
  warning: z.string().optional(),
});
export type PreparePackageStaging = (
  files: VaultFiles,
  vaultId: string,
) => z.infer<typeof PackageKnowledgeRestore> | undefined;
const EXCLUDED_HUHU = new Set(["runtime", "cache", "ui", "gateways.json", "agent-cli", "writer.pid", "writer.lock"]);
const HOMECLI_LOCAL_STATE = new Set([
  "sessions",
  "launch-requests",
  "dispatches",
  "dispatch-input-intents",
  "dispatch-stop-intents",
  "codex-dispatch",
  "claude-dispatch",
  "pi-dispatch",
  "agy-dispatch",
]);
const IGNORED_ROOT = new Set([".git", "node_modules", ".agents"]);

function localState(relative: string): boolean {
  if (isVaultLocalPath(relative) || isNotesDisplayPreferencesPath(relative)) return true;
  const [root, directory, detail] = relative.toLowerCase().split("/");
  if (root !== HUHU_DIR) return false;
  return (
    EXCLUDED_HUHU.has(directory ?? "") ||
    /^writer\.(?:pid|lock)\.[a-f0-9-]+\.tmp$/.test(directory ?? "") ||
    (directory === "history" && detail !== undefined && detail !== "managed-versions") ||
    (directory === "homecli" && HOMECLI_LOCAL_STATE.has(detail ?? "")) ||
    (directory === "ssh" && detail === "known_hosts") ||
    (directory === "automations" && isAutomationDatabasePath(relative))
  );
}

function collect(root: string, includeAttachments: boolean, includeFile: (relative: string) => boolean): string[] {
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const ent of readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isSymbolicLink() || ent.name.startsWith(CREATION_STAGE_PREFIX) || localState(childRel)) continue;
      if (ent.isDirectory()) {
        if (!rel && IGNORED_ROOT.has(ent.name)) continue;
        walk(childRel);
      } else if (ent.isFile()) {
        if (ent.name === ".DS_Store" || ent.name === "Thumbs.db" || childRel === `${HUHU_DIR}/writer.lock`) continue;
        if (lstatSync(path.join(root, childRel)).nlink > 1) continue;
        const isText =
          /\.(md|txt|json|ndjson|yaml|yml)$/i.test(ent.name) ||
          (childRel.startsWith(`${HUHU_DIR}/`) && !childRel.startsWith(`${ARCHIVE_ROOT}/`));
        if (!isText && !includeAttachments) continue;
        if (!includeFile(childRel)) continue;
        out.push(childRel);
      }
    }
  };
  walk("");
  return out.sort();
}

/**
 * 导出受管数据包（zip）：逐个文件读取、压缩并写出，内存里只有当前文件；文件之间让出事件循环，
 * 所以大 Vault 导出不会让 Engine 长时间无响应。`signal` 触发时不留下半成品。
 */
export async function exportPackage(
  root: string,
  dest: string,
  opts: {
    includeAttachments?: boolean;
    signal?: AbortSignal;
    includeFile?: (relative: string) => boolean;
    verifyFiles?: (files: readonly PackageManifest["files"][number][]) => void;
    computedFiles?: ReadonlyMap<string, Uint8Array>;
    onProgress?: ReportPackageProgress;
  } = {},
): Promise<PackageManifest> {
  const vault = VaultJsonSchema.parse(JSON.parse(readFileSync(path.join(root, HUHU_DIR, "vault.json"), "utf8")));
  const computed = opts.computedFiles ?? new Map<string, Uint8Array>();
  const reserved = new Set<string>();
  const names = new Set([PACKAGE_MANIFEST]);
  let directoryBytes = 46 + Buffer.byteLength(PACKAGE_MANIFEST);
  const admit = (name: string) => {
    const bytes = Buffer.byteLength(name);
    const key = packageKey(name);
    if (bytes > 65535 || names.has(key)) reject("名称过长或重复路径：" + name);
    directoryBytes += 46 + bytes;
    checkDirectory(names.size + 1, directoryBytes);
    names.add(key);
  };
  const includes = (relative: string) => opts.includeFile?.(relative) !== false;
  const selected = new Map<string, Uint8Array>();
  for (const [relative, bytes] of computed) {
    if (!includes(relative)) continue;
    const key = packageKey(relative);
    if (
      normalizeRelPath(relative) !== relative ||
      localState(relative) ||
      key === PACKAGE_MANIFEST ||
      key === `${HUHU_DIR}/vault.json` ||
      key === `${HUHU_DIR}/writer.lock` ||
      reserved.has(key) ||
      bytes.length > MAX_FILE_BYTES
    ) {
      throw errors.invalidInput("计算的数据包条目无效");
    }
    admit(relative);
    reserved.add(key);
    selected.set(relative, bytes);
  }
  const files = collect(root, opts.includeAttachments ?? true, (relative) => {
    if (reserved.has(relative.normalize("NFC").toLowerCase()) || !includes(relative)) return false;
    admit(relative);
    return true;
  });
  for (const relative of selected.keys()) files.push(relative);
  files.sort();
  const entries: PackageManifest["files"] = [];
  const cancelled = () => {
    if (opts.signal?.aborted) throw errors.invalidInput("导出已取消");
  };
  // 随机临时名 + 排他创建：不会跟随事先放好的符号链接，也不会覆盖已有文件
  const tmp = `${dest}.${randomBytes(6).toString("hex")}.partial`;
  const fd = openSync(tmp, "wx", 0o600);
  let closed = false;
  try {
    let written = 0;
    const zip = new Zip((err, chunk) => {
      if (err) throw err;
      written += chunk.length;
      for (let off = 0; off < chunk.length;) off += writeSync(fd, chunk, off); // writeSync 可能只写一部分
    });
    let processed = 0;
    const addFile = async (name: string, bytes: Uint8Array, countInput = false) => {
      const f = new ZipDeflate(name, { level: 6 });
      zip.add(f);
      const CHUNK = 1024 * 1024;
      for (let off = 0; off < bytes.length || off === 0; off += CHUNK) {
        const end = Math.min(bytes.length, off + CHUNK);
        f.push(bytes.subarray(off, end), end >= bytes.length);
        if (countInput && end > off) {
          processed += end - off;
          // These are the actual bytes handed to the compressor after the
          // chunk was consumed. Source sizes can change before reading, so
          // there is deliberately no estimated total or percentage.
          reportProgress(opts.onProgress, { phase: "compress", processedBytes: processed, totalBytes: null });
        }
        if (end >= bytes.length) break;
        await new Promise((r) => setImmediate(r)); // 大文件分块压缩，中间让出
        cancelled();
      }
    };
    let n = 0;
    let total = 0;
    for (const rel of files) {
      cancelled();
      const file = path.join(root, rel);
      if (!selected.has(rel) && lstatSync(file).size > MAX_FILE_BYTES) reject("文件过大：" + rel);
      const bytes = selected.get(rel) ?? readFileSync(file);
      if (bytes.length > MAX_FILE_BYTES) reject("文件过大：" + rel);
      total += bytes.length;
      if (total > MAX_TOTAL_BYTES) reject("解压后总大小超过 4 GiB");
      entries.push({ path: rel, sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length });
      await addFile(rel, bytes, true);
      if (++n % 20 === 0) await new Promise((r) => setImmediate(r));
    }
    reportProgress(opts.onProgress, { phase: "finalize" });
    opts.verifyFiles?.(entries);
    const manifest: PackageManifest = {
      format: "huhu-package",
      version: 1,
      vaultId: vault.id,
      vaultName: vault.name,
      createdAt: new Date().toISOString(),
      files: entries,
    };
    const metadata = Buffer.from(JSON.stringify(manifest, null, 2));
    if (metadata.length > MAX_MANIFEST_BYTES) reject("清单超过大小上限");
    await addFile(PACKAGE_MANIFEST, metadata);
    if (written > 0xffffffff) reject("压缩数据超出 ZIP 目录偏移范围");
    zip.end();
    cancelled();
    closed = true; // 无论 close 是否成功，finally 里都不再关第二次
    closeSync(fd);
    if (lstatSync(dest, { throwIfNoEntry: false })) throw errors.invalidInput("目标文件已存在，不会覆盖");
    renameSync(tmp, dest);
    return manifest;
  } finally {
    if (!closed) {
      closed = true;
      try {
        closeSync(fd);
      } catch {
        /* 保留原始错误 */
      }
    }
    rmSync(tmp, { force: true });
  }
}

function reject(msg: string): never {
  throw errors.invalidInput(`数据包无效：${msg}`);
}

type ImportOptions = {
  existingVaultIds?: string[];
  regenerateId?: boolean;
  validateStaging?: ValidatePackageStaging;
  prepareStaging?: PreparePackageStaging;
  onProgress?: ReportPackageProgress;
};
type Imported = { vaultId: string; files: number; knowledge?: z.infer<typeof PackageKnowledgeRestore> };

// All callers consume one streaming extractor. Signal-aware callers also yield
// between chunks so an abort can arrive while a large entry is being written.
export function importPackage(
  zipPath: string,
  targetRoot: string,
  opts: ImportOptions & { signal: AbortSignal },
): Promise<Imported>;
export function importPackage(zipPath: string, targetRoot: string, opts?: ImportOptions): Imported;
export function importPackage(
  zipPath: string,
  targetRoot: string,
  opts: ImportOptions & { signal?: AbortSignal } = {},
) {
  const steps = restore(zipPath, targetRoot, opts);
  if (opts.signal) return runImport(steps, opts.signal);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

async function runImport(steps: Generator<void | number, Imported>, signal: AbortSignal) {
  signal.throwIfAborted();
  for (let step = steps.next(); ; step = steps.next()) {
    if (step.done) return step.value;
    const delay = step.value;
    await new Promise<void>((resolve) => (delay ? setTimeout(resolve, delay) : setImmediate(resolve)));
    if (signal.aborted) steps.throw(signal.reason);
  }
}

function* restore(
  zipPath: string,
  targetRoot: string,
  opts: ImportOptions & { signal?: AbortSignal },
): Generator<void | number, Imported> {
  const target = lstatSync(targetRoot, { bigint: true, throwIfNoEntry: false });
  if (target && (!target.isDirectory() || readdirSync(targetRoot).length)) reject("目标目录必须为空");
  const fd = openSync(zipPath, "r");
  let stage: ReturnType<typeof stagedDirectory> | undefined;
  try {
    const entries = yield* packageEntries(fd, PACKAGE_MANIFEST, MAX_FILE_BYTES, MAX_TOTAL_BYTES);
    const metadata = entries.get(PACKAGE_MANIFEST);
    if (!metadata) reject("缺少 huhu-package.json");
    const manifest = yield* readManifest(fd, metadata);
    const seen = new Set<string>();
    let total = 0;
    for (const f of manifest.files) {
      const key = packageKey(f.path);
      if (seen.has(key)) reject("重复路径：" + f.path);
      seen.add(key);
      if (f.size > MAX_FILE_BYTES) reject("文件过大：" + f.path);
      total += f.size;
      if (total > MAX_TOTAL_BYTES) reject("解压后总大小超过 4 GiB");
      const entry = entries.get(f.path);
      if (!entry || f.path === PACKAGE_MANIFEST) reject("缺少文件：" + f.path);
      if (entry.size !== f.size) reject("哈希不符：" + f.path);
    }
    for (const name of entries.keys()) {
      if (name !== PACKAGE_MANIFEST && !seen.has(packageKey(name))) reject("清单之外的文件：" + name);
    }
    if (!entries.has(HUHU_DIR + "/vault.json")) reject("缺少 .huhu/vault.json");
    // Only a complete, validated ZIP manifest supplies the denominator.
    // Count decoded bytes actually processed (including ignored local-state
    // entries whose integrity still must be checked), not bytes published.
    let processed = 0;
    reportProgress(opts.onProgress, { phase: "unpack", processedBytes: processed, totalBytes: total });
    const parent = path.dirname(path.resolve(targetRoot));
    mkdirSync(parent, { recursive: true });
    const tmp = mkdtempSync(path.join(parent, ".huhu-import-"));
    stage = stagedDirectory(tmp);
    const restored = new Map<string, string>();
    for (const [i, f] of manifest.files.entries()) {
      if (i % 32 === 0) yield;
      stage.verify();
      const digest = createHash("sha256");
      let output: number | undefined;
      if (!localState(f.path)) {
        const dest = path.join(tmp, f.path);
        mkdirSync(path.dirname(dest), { recursive: true });
        output = openSync(dest, "wx", 0o600);
        restored.set(f.path, f.sha256);
      }
      try {
        yield* extractEntry(fd, entries.get(f.path)!, (chunk) => {
          digest.update(chunk);
          if (output !== undefined)
            for (let pos = 0; pos < chunk.length;) pos += writeSync(output, chunk, pos, chunk.length - pos);
          processed += chunk.length;
          reportProgress(opts.onProgress, { phase: "unpack", processedBytes: processed, totalBytes: total });
        });
      } finally {
        if (output !== undefined) closeSync(output);
      }
      if (digest.digest("hex") !== f.sha256) reject("哈希不符：" + f.path);
    }
    stage.verify();
    reportProgress(opts.onProgress, { phase: "finalize" });
    const vjPath = path.join(tmp, HUHU_DIR, "vault.json");
    const vj = VaultJsonSchema.parse(JSON.parse(readFileSync(vjPath, "utf8")));
    opts.signal?.throwIfAborted();
    opts.validateStaging?.(new VaultFiles(tmp, undefined, true), restored);
    opts.signal?.throwIfAborted();
    stage.verify();
    const knowledge = opts.prepareStaging?.(new VaultFiles(tmp), vj.id);
    stage.verify();
    if (opts.regenerateId || opts.existingVaultIds?.includes(vj.id)) {
      vj.id = newVaultId();
      writeFileSync(vjPath, JSON.stringify(vj, null, 2) + "\n");
    }
    opts.signal?.throwIfAborted();
    stage.verify();
    if (target) {
      const current = lstatSync(targetRoot, { bigint: true });
      if (current.dev !== target.dev || current.ino !== target.ino || current.birthtimeNs !== target.birthtimeNs)
        reject("目标目录已变化");
      rmdirSync(targetRoot);
    }
    // Do not introduce a cancellation window after removing an empty target.
    if (process.platform === "win32" && opts.signal && !target) {
      yield* publishDirectory(tmp, targetRoot, targetRoot, stage.verify);
    } else {
      stage.verify();
      renameNoReplace(tmp, targetRoot, targetRoot);
    }
    stage = undefined;
    return { vaultId: vj.id, files: restored.size, ...(knowledge && { knowledge }) };
  } finally {
    try {
      closeSync(fd);
    } finally {
      stage?.cleanup();
    }
  }
}

function* readManifest(fd: number, entry: Parameters<typeof extractEntry>[1]) {
  if (entry.size > MAX_MANIFEST_BYTES) reject("清单超过大小上限");
  const bytes = Buffer.allocUnsafe(entry.size);
  let offset = 0;
  yield* extractEntry(fd, entry, (chunk) => {
    bytes.set(chunk, offset);
    offset += chunk.length;
  });
  try {
    const raw = JSON.parse(bytes.toString("utf8")) as { files?: unknown } | null;
    if (!Array.isArray(raw?.files) || raw.files.length >= MAX_ENTRIES) reject("清单条目数量无效");
    return ManifestSchema.parse(raw);
  } catch {
    return reject("清单格式错误");
  }
}
