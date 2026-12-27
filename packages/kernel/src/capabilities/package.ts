import {
  createReadStream,
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { createUploadRestores } from "./package-upload.js";
import path from "node:path";
import { errors, isKnowledgeWikiPath, isWorkbenchCaller, PackageProgressSnapshotSchema } from "@huhu/contracts";
import {
  exportPackage,
  importPackage,
  PackageKnowledgeRestore,
  protectedKindOf,
  type PreparePackageStaging,
  type ValidatePackageStaging,
  type Vault,
} from "@huhu/vault";
import { z } from "zod";
import type { CapabilityContext, CapabilityRegistry } from "./define.js";
import type { AuthorizedDownload, AuthorizedUpload } from "../server/transfer-handles.js";
import type { Dispatcher } from "../dispatcher.js";
import type { WebSessionPrincipal } from "../server/web-sessions.js";
import { durableExternal, registerKernelCapability } from "./system.js";
import { createPackageProgress, type PackageProgressHandle } from "./package-progress.js";
import {
  within,
  realish,
  lexists,
  sha256File,
  packageId,
  sha256,
  leaf,
  zipLeaf,
  maxUploadBytes,
  browserPackage,
  packageDirectory,
  savedArchive,
} from "./package-paths.js";

type ExportSelection = Pick<
  NonNullable<Parameters<typeof exportPackage>[2]>,
  "computedFiles" | "includeFile" | "verifyFiles"
> & { externalFiles?: ReadonlySet<string> };
type PackageOptions = {
  withSnapshot?: <T>(
    read: (signal: AbortSignal, selection?: ExportSelection) => Promise<T>,
    signal: AbortSignal,
    desktop: boolean,
    includeAttachments: boolean,
  ) => Promise<T>;
  validateStaging?: ValidatePackageStaging;
  prepareStaging?: PreparePackageStaging;
  browserTransfers?: {
    principal(caller: string, subject: string): WebSessionPrincipal | null;
    dispatch: Dispatcher["call"];
    issue(transfer: AuthorizedDownload | AuthorizedUpload): string;
  };
};

export function registerPackageCapabilities(
  registry: CapabilityRegistry,
  vault: Vault,
  { withSnapshot, validateStaging, prepareStaging, browserTransfers }: PackageOptions = {},
): () => void {
  const publicTool = { plugin: "kernel", exposable: true, defaultExposed: false, desktopOnly: true } as const;
  const exporting = new Set<string>();
  const { progress, progressOwner, beginProgress } = createPackageProgress(webSession);

  async function exportTo(
    c: CapabilityContext,
    dest: string,
    includeAttachments: boolean,
    backup: boolean,
    external: boolean,
  ) {
    if (backup && c.knowledge && !c.knowledge.canBackUp) throw errors.permissionDenied("请先核对知识发布与清理状态");
    c.signal.throwIfAborted();
    if (!existsSync(path.dirname(dest)) || !statSync(path.dirname(dest)).isDirectory())
      throw errors.invalidInput("导出目录不存在");
    if (lexists(dest) || exporting.has(dest)) throw errors.invalidInput("目标文件已存在或正在导出");
    if (within(realpathSync(vault.root), realish(dest)))
      throw errors.invalidInput("不能把数据包导出到 Vault 自己的目录里");
    let tracker: PackageProgressHandle | undefined;
    const build = (signal: AbortSignal, selection?: ExportSelection) =>
      exportPackage(vault.root, dest, {
        includeAttachments,
        signal,
        ...selection,
        ...(tracker && { onProgress: tracker.update }),
        verifyFiles: (files) => {
          selection?.verifyFiles?.(files);
          const current = c.currentKnowledge?.();
          if (
            current?.active &&
            (current.stamp !== c.knowledge?.stamp ||
              (backup && !current.canBackUp) ||
              (external && files.some(({ path }) => !current.allowPath(path, "export"))))
          ) {
            throw errors.permissionDenied("导出期间知识授权发生变化");
          }
        },
        ...(external && {
          includeFile: (relative: string) => {
            if (protectedKindOf(relative) && !selection?.externalFiles?.has(relative)) {
              const state = relative.toLowerCase();
              const shared =
                isKnowledgeWikiPath(relative) ||
                state === ".huhu/vault.json" ||
                state.startsWith(".huhu/home/") ||
                (!!selection && (state.startsWith(".huhu/safe/") || state.startsWith(".huhu/mail/")));
              if (!shared) return false;
            }
            if (c.knowledge && !c.knowledge.allowPath(relative, "export")) return false;
            // 快照会登记必须写入并核对哈希的文件，只把当前主体获准导出的路径交给它。
            return selection?.includeFile?.(relative) !== false;
          },
        }),
      });
    exporting.add(dest);
    try {
      tracker = beginProgress(c, "export", c.signal);
      const m = await (withSnapshot ? withSnapshot(build, c.signal, backup, includeAttachments) : build(c.signal));
      // The archive has already been published. Cancelling verification must not unlink it.
      return {
        path: dest,
        size: statSync(dest).size,
        sha256: await sha256File(
          dest,
          c.signal,
          tracker
            ? (processedBytes) => tracker?.update({ phase: "checksum", processedBytes, totalBytes: null })
            : undefined,
        ),
        files: m.files.length,
        vaultId: m.vaultId,
      };
    } finally {
      tracker?.close();
      exporting.delete(dest);
    }
  }

  async function restoreTo(zipPath: string, targetDir: string, signal: AbortSignal, tracker?: PackageProgressHandle) {
    signal.throwIfAborted();
    if (!path.isAbsolute(zipPath) || !path.isAbsolute(targetDir) || zipPath.includes("\0") || targetDir.includes("\0"))
      throw errors.invalidInput("路径必须是绝对路径");
    if (!existsSync(zipPath) || !statSync(zipPath).isFile()) throw errors.invalidInput("数据包文件不存在");
    const root = realpathSync(vault.root);
    const target = realish(targetDir);
    if (within(root, target) || within(target, root))
      throw errors.invalidInput("目标目录不能在当前 Vault 里面，也不能包含它");
    const r = await importPackage(zipPath, targetDir, {
      signal,
      regenerateId: true,
      ...(tracker && { onProgress: tracker.update }),
      ...(prepareStaging && { prepareStaging }),
      validateStaging: (...args) => {
        signal.throwIfAborted();
        return validateStaging?.(...args);
      },
    });
    return { ...r, targetDir };
  }

  async function trackedRestore(
    c: CapabilityContext,
    archive: string,
    target: string,
    signal: AbortSignal,
    session?: WebSessionPrincipal,
  ) {
    const tracker = beginProgress(c, "import", signal, session);
    try {
      return await restoreTo(archive, target, signal, tracker);
    } finally {
      tracker?.close();
    }
  }

  function webSession({ caller, subject }: CapabilityContext): WebSessionPrincipal {
    const principal = caller.startsWith("web:") && subject ? browserTransfers?.principal(caller, subject) : null;
    if (
      !principal ||
      principal.caller !== caller ||
      principal.subject !== subject ||
      principal.signal.aborted ||
      principal.expiresAt <= Date.now()
    )
      throw errors.permissionDenied("当前 Web 会话");
    return principal;
  }

  const activeDownloads = new Set<string>();

  const offs = [
    registerKernelCapability(registry, {
      name: "vault.packageProgress",
      plugin: "kernel",
      exposable: false,
      defaultExposed: false,
      scope: "admin",
      input: z.strictObject({ operationId: packageId }),
      output: PackageProgressSnapshotSchema.nullable(),
      handler(c, { operationId }) {
        if (!isWorkbenchCaller(c.caller) || c.delegatedBy) throw errors.permissionDenied("数据包进度");
        c.assertCapabilityCurrent?.();
        const owner = progressOwner(c);
        return owner ? progress.read(owner, operationId) : null;
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.exportPackage",
      ...publicTool,
      scope: "admin",
      risk: "high",
      ...durableExternal,
      timeoutMs: 30 * 60_000,
      input: z.strictObject({
        dest: z.string().min(1).optional(),
        packageId: packageId.optional(),
        includeAttachments: z.boolean().default(true),
        purpose: z.enum(["backup", "share"]).default("backup"),
      }),
      output: z.object({
        path: z.string(),
        size: z.number(),
        sha256: z.string(),
        files: z.number(),
        vaultId: z.string(),
      }),
      handler: async (c, i) => {
        if (isWorkbenchCaller(c.caller) && c.caller !== "desktop") throw errors.permissionDenied("数据包导出");
        const external = c.caller !== "desktop";
        const backup = !external && i.purpose === "backup";
        let dest: string;
        if (external && i.packageId && !i.dest)
          dest = path.join(packageDirectory(vault, c.caller, c.subject, true), `${i.packageId}.zip`);
        else if (!external && i.dest && !i.packageId) dest = i.dest;
        else throw errors.invalidInput("工作台应提供目标路径，外部入口应提供数据包 ID");
        if (!path.isAbsolute(dest) || dest.includes("\0")) throw errors.invalidInput("导出路径必须是绝对路径");
        if (!dest.toLowerCase().endsWith(".zip")) throw errors.invalidInput("导出文件需要以 .zip 结尾");
        return exportTo(c, dest, i.includeAttachments, backup, external);
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.importPackage",
      ...publicTool,
      scope: "admin",
      risk: "high",
      ...durableExternal,
      timeoutMs: 30 * 60_000,
      input: z.strictObject({
        zipPath: z.string().min(1).optional(),
        targetDir: z.string().min(1).optional(),
        packageId: packageId.optional(),
        restoreId: packageId.optional(),
        expectedSha256: sha256.optional(),
      }),
      output: z.object({
        vaultId: z.string(),
        files: z.number(),
        targetDir: z.string(),
        knowledge: PackageKnowledgeRestore.optional(),
      }),
      handler: async (c, i) => {
        if (isWorkbenchCaller(c.caller) && c.caller !== "desktop") throw errors.permissionDenied("数据包导入");
        const external = c.caller !== "desktop";
        let zipPath: string;
        let targetDir: string;
        if (!external && i.zipPath && i.targetDir && !i.packageId && !i.restoreId && !i.expectedSha256) {
          zipPath = i.zipPath;
          targetDir = i.targetDir;
        } else if (external && i.packageId && i.restoreId && i.expectedSha256 && !i.zipPath && !i.targetDir) {
          const directory = packageDirectory(vault, c.caller, c.subject, false);
          zipPath = path.join(directory, `${i.packageId}.zip`);
          targetDir = path.join(directory, `restored-${i.restoreId}`);
          const archive = lstatSync(zipPath, { throwIfNoEntry: false });
          if (!archive?.isFile() || archive.nlink !== 1) throw errors.notFound("数据包");
          if (lexists(targetDir)) throw errors.invalidInput("恢复目标已存在");
          if ((await sha256File(zipPath, c.signal)) !== i.expectedSha256) throw errors.invalidInput("数据包摘要不符");
        } else {
          throw errors.invalidInput("外部导入必须提供已保存的数据包 ID、摘要和恢复 ID");
        }
        if (external && lexists(targetDir)) throw errors.invalidInput("恢复目标已存在");
        return trackedRestore(c, zipPath, targetDir, c.signal);
      },
    }),
  ];
  if (browserTransfers) {
    const exportReport = z.object({ size: z.number(), sha256, files: z.number(), vaultId: z.string() });
    const restoreReport = z.object({
      vaultId: z.string(),
      files: z.number(),
      targetDir: z.string(),
      knowledge: PackageKnowledgeRestore.optional(),
    });
    const browserOptions = { ...browserPackage, timeoutMs: 30 * 60_000 } as const;
    const browserInput = z.strictObject({ filename: zipLeaf, includeAttachments: z.boolean().default(true) });
    const { issue, dispatch } = browserTransfers;
    const uploads = createUploadRestores(dispatch);
    offs.push(
      registerKernelCapability(registry, {
        ...browserOptions,
        name: "vault.browserPackage.list",
        scope: "read",
        input: z.strictObject({}),
        output: z.array(z.object({ filename: zipLeaf, size: z.number(), version: z.string() })),
        handler(c) {
          const { subject } = webSession(c);
          const directory = packageDirectory(vault, "web", subject, true);
          return readdirSync(directory, { withFileTypes: true })
            .filter((entry) => entry.isFile() && zipLeaf.safeParse(entry.name).success)
            .flatMap(({ name: filename }) => {
              try {
                return [{ filename, ...savedArchive(path.join(directory, filename)) }];
              } catch {
                return [];
              }
            });
        },
      }),
      registerKernelCapability(registry, {
        ...browserOptions,
        ...durableExternal,
        name: "vault.browserPackage.save",
        scope: "admin",
        input: browserInput,
        output: exportReport.extend({ path: z.string() }),
        handler(c, { filename, includeAttachments }) {
          const { subject } = webSession(c);
          return exportTo(
            c,
            path.join(packageDirectory(vault, "web", subject, true), filename),
            includeAttachments,
            false,
            true,
          );
        },
      }),
      registerKernelCapability(registry, {
        ...browserOptions,
        name: "vault.browserPackage.download",
        scope: "admin",
        input: browserInput,
        output: exportReport.extend({ handle: packageId }),
        async handler(c, { filename, includeAttachments }) {
          const session = webSession(c);
          if (activeDownloads.has(session.sessionId) || activeDownloads.size >= 8)
            throw errors.invalidInput("数据包下载准备过多");
          const initial = c.knowledge?.stamp ?? c.currentKnowledge?.()?.stamp;
          const assertKnowledge = () => {
            if (initial !== (c.currentKnowledge?.()?.stamp ?? c.knowledge?.stamp))
              throw errors.permissionDenied("导出期间知识授权发生变化");
          };
          const folder = mkdtempSync(
            path.join(path.dirname(packageDirectory(vault, "web", session.subject, true)), ".download-"),
          );
          const archive = path.join(folder, filename);
          activeDownloads.add(session.sessionId);
          let expiry: ReturnType<typeof setTimeout> | undefined;
          const cleanup = () => {
            clearTimeout(expiry);
            session.signal.removeEventListener("abort", stop);
            activeDownloads.delete(session.sessionId);
            rmSync(folder, { recursive: true, force: true });
          };
          const stop = () => {
            try {
              cleanup();
            } catch {
              // The filesystem may be unavailable while the host is shutting down.
            }
          };
          try {
            const { path: _path, ...report } = await exportTo(c, archive, includeAttachments, false, true);
            c.signal.throwIfAborted();
            session.signal.throwIfAborted();
            assertKnowledge();
            const handle = issue({
              direction: "download",
              session,
              filename,
              size: report.size,
              contentType: "application/zip",
              async *read(signal) {
                clearTimeout(expiry);
                session.signal.removeEventListener("abort", stop);
                try {
                  assertKnowledge();
                  for await (const bytes of createReadStream(archive, { signal })) {
                    assertKnowledge();
                    yield bytes as Buffer;
                  }
                } finally {
                  cleanup();
                }
              },
            });
            expiry = setTimeout(stop, 10 * 60_000).unref();
            session.signal.addEventListener("abort", stop, { once: true });
            return { ...report, handle };
          } catch (error) {
            cleanup();
            throw error;
          }
        },
      }),
      registerKernelCapability(registry, {
        ...browserOptions,
        ...durableExternal,
        name: "vault.browserPackage.restore",
        scope: "admin",
        input: z.union([
          z.strictObject({ filename: zipLeaf, version: z.string(), restoreName: leaf }),
          z.strictObject({ uploadId: packageId }),
        ]),
        output: restoreReport,
        handler(c, input) {
          const session = webSession(c);
          if ("uploadId" in input) {
            const pending = uploads.claim(input.uploadId, session);
            vault.files.assertWritable();
            if (lexists(pending.target)) throw errors.invalidInput("服务器恢复目标已存在");
            return trackedRestore(c, pending.file, pending.target, c.signal, session);
          }
          const { filename, version, restoreName } = input;
          const { subject } = session;
          const directory = packageDirectory(vault, "web", subject, false);
          const archive = path.join(directory, filename);
          const saved = savedArchive(archive);
          if (saved.version !== version) throw errors.versionConflict(saved.version);
          const target = path.join(directory, restoreName);
          if (lexists(target)) throw errors.invalidInput("服务器恢复目标已存在");
          return trackedRestore(c, archive, target, c.signal);
        },
      }),
      registerKernelCapability(registry, {
        ...browserOptions,
        name: "vault.browserPackage.upload",
        scope: "admin",
        input: z.strictObject({ filename: zipLeaf, bytes: z.int().min(1).max(maxUploadBytes), restoreName: leaf }),
        output: z.strictObject({ handle: packageId }),
        handler(c, { bytes, restoreName }) {
          const session = webSession(c);
          const directory = packageDirectory(vault, "web", session.subject, true);
          const target = path.join(directory, restoreName);
          if (lexists(target)) throw errors.invalidInput("服务器恢复目标已存在");
          const handle = issue({
            direction: "upload",
            session,
            maxBytes: maxUploadBytes,
            expectedSize: bytes,
            async incomplete() {
              await uploads.settle({ file: null, target, session }, handle, c.idempotencyKey, session.signal);
            },
            async complete(file, signal) {
              const result = await uploads.settle(
                { file: file.path, target, session },
                handle,
                c.idempotencyKey,
                signal,
              );
              return restoreReport.parse(result);
            },
          });
          return { handle };
        },
      }),
    );
  }
  return () => {
    progress.dispose();
    offs.forEach((o) => o());
  };
}
