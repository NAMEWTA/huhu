import { createHash } from "node:crypto";
import { HuhuError } from "@huhu/contracts";
import type { HerdrCore } from "@huhu/herdr-client";
import {
  credentialSnapshot,
  isCredentialFile,
  registerPackageCapabilities,
  type CapabilityRegistry,
  type Dispatcher,
  type PluginManager,
} from "@huhu/kernel";
import type { KnowledgeWriter } from "@huhu/plugin-notes/engine";
import type { Vault } from "@huhu/vault";
import { builtinEngineRegistry as builtins, type BuiltinEngineContext } from "./builtin-engine-registry.js";

// Snapshot locks must nest ledger → safe → mail, even when a plugin is disabled.
// Select portable definitions under those locks before filtering knowledge files.
export function registerPackageHooks(
  registry: CapabilityRegistry,
  vault: Vault,
  knowledgeWriter: KnowledgeWriter,
  getService: BuiltinEngineContext["getService"],
  getPlugins: () => PluginManager,
  getPublicAccess: () => BuiltinEngineContext["publicAccess"],
  dispatch: Dispatcher["call"],
) {
  const homecli = builtins.homecli.backupParticipant.snapshot;
  const ledger = builtins.ledger.backupParticipant.snapshot;
  const safe = builtins.safe.backupParticipant.snapshot;
  const mail = builtins.mail.backupParticipant.snapshot;
  const ssh = builtins.ssh.backupParticipant.snapshot;
  const notes = builtins.notes.backupParticipant.snapshot;
  registerPackageCapabilities(registry, vault, {
    browserTransfers: {
      dispatch,
      principal: (caller, subject) => getPublicAccess().principal(caller, subject),
      issue: (transfer) => getPublicAccess().handles.issue(transfer),
    },
    withSnapshot: async (read, signal, desktop, includeAttachments) => {
      const activeAgent =
        desktop && getPlugins().isEnabled("homecli") ? getService<{ core: HerdrCore }>("homecli") : undefined;
      const workspace = desktop ? await homecli.workspacePackageSnapshot(vault, signal, activeAgent?.core) : undefined;
      const spaceCatalog = desktop ? homecli.workspacePackageCatalog(vault.files) : new Map<string, Buffer>();
      return ledger.withLedgerSnapshot(vault.files, () =>
        safe.withSafePackageSnapshot(vault.files, (safeFiles) =>
          mail.withMailSnapshot(vault.files, async () => {
            await knowledgeWriter.settled();
            signal.throwIfAborted();
            const mailSelection = mail.mailPackageSelection(vault.files);
            const credentials = desktop ? credentialSnapshot(vault.files) : undefined;
            const definitions = [
              mail.mailAccountPackageFile(vault.files),
              ...ssh.sshPortablePackageFiles(vault.files, desktop),
            ];
            const portableDefinitions = new Set(definitions.map(({ path }) => path));
            const knowledgeSelection = notes.knowledgePackageSelection(
              vault.files,
              knowledgeWriter,
              desktop,
              portableDefinitions,
            );
            const ledgerSelection = desktop
              ? ledger.ledgerPackageSelection(vault.files, includeAttachments)
              : undefined;
            const computedFiles = new Map(ledgerSelection?.computedFiles);
            if (workspace) computedFiles.set(homecli.workspacePackagePath, workspace.bytes);
            for (const [file, bytes] of spaceCatalog) computedFiles.set(file, bytes);
            return read(signal, {
              computedFiles,
              externalFiles: portableDefinitions,
              includeFile(relative) {
                const normalized = relative.toLowerCase();
                if (isCredentialFile(relative)) return credentials?.has(relative) ?? portableDefinitions.has(relative);
                if (normalized === homecli.workspacePackagePath)
                  return relative === normalized && workspace !== undefined;
                if (normalized.startsWith(`${homecli.workspaceSpaceDirectory}/`)) return spaceCatalog.has(relative);
                if (normalized.startsWith(".huhu/ssh/hosts/") || normalized.startsWith(".huhu/ssh/credentials/"))
                  return portableDefinitions.has(relative);
                if (normalized.startsWith(".huhu/safe/")) return safeFiles.has(relative);
                if (ledgerSelection?.includeFile(relative) === false || !knowledgeSelection.includeFile(relative))
                  return false;
                return mailSelection.includeFile(relative);
              },
              verifyFiles(files) {
                const written = new Map(files.map(({ path, sha256 }) => [path, sha256]));
                if (credentials) {
                  const current = credentialSnapshot(vault.files);
                  if (
                    current.size !== credentials.size ||
                    [...credentials].some(
                      ([path, bytes]) =>
                        !current.get(path)?.equals(bytes) ||
                        written.get(path) !== createHash("sha256").update(bytes).digest("hex"),
                    )
                  )
                    throw new HuhuError("VERSION_CONFLICT", "备份期间模块凭据已变化，请重新导出", { retryable: true });
                }
                for (const [path, expected] of workspace?.spaceFiles ?? []) {
                  if (written.get(path) !== expected)
                    throw new HuhuError("VERSION_CONFLICT", "备份期间工作区已变化，请重新导出", { retryable: true });
                }
                for (const { path, sha256 } of definitions) {
                  if ((written.get(path) ?? null) !== sha256)
                    throw new HuhuError("VERSION_CONFLICT", "备份期间 Mail 或 SSH 定义已变化，请重新导出");
                }
                for (const [path, expected] of safeFiles) {
                  if (written.get(path) !== expected)
                    throw new HuhuError("VERSION_CONFLICT", "备份所需的保险箱文件已变化或未完整收录，请重新核对后导出");
                }
                knowledgeSelection.verifyFiles(written);
                mailSelection.verifyFiles(written);
                ledgerSelection?.verifyFiles(written);
              },
            });
          }),
        ),
      );
    },
    prepareStaging(files, originalId) {
      return builtins.notes.backupParticipant.prepareStaging(files, knowledgeWriter, originalId === vault.id);
    },
    validateStaging(files, restored) {
      builtins.safe.backupParticipant.validateStaging(files);
      builtins.ssh.backupParticipant.validateStaging(files);
      builtins.mail.backupParticipant.validateStaging(files, restored);
      builtins.ledger.backupParticipant.validateStaging(files, restored);
      builtins.homecli.backupParticipant.validateStaging(files, restored);
    },
  });
}
