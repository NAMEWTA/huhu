import { errors, PluginManifestSchema } from "@huhu/contracts";
import { builtinPluginMeta as meta } from "@huhu/contracts/builtin-plugin-meta";
import { exportPortableMcpSources, MCP_SOURCES_SERVICE } from "@huhu/plugin-mcp/engine";
import * as ledger from "@huhu/plugin-ledger/engine";
import versioningManifest from "@huhu/plugin-versioning/manifest" with { type: "json" };
import * as notes from "@huhu/plugin-notes/engine";
import { gitHomeWidget } from "@huhu/plugin-versioning/shared";
import * as versioning from "@huhu/plugin-versioning/engine";
import * as safe from "@huhu/plugin-safe/engine";
import * as tasks from "@huhu/plugin-tasks/engine";
import type { BuiltinEnginePluginEntry } from "./builtin-engine-registry.js";

export const builtinVersioning = {
  meta: meta.versioning,
  capabilities: versioning.versioningCapabilityDescriptors,
  homeWidget: { order: 2, definition: gitHomeWidget },
  create: (d) => {
    const { knowledgeWriter, vault, plugins, notifications, moduleCredentialHost, getService } = d;
    return {
      manifest: PluginManifestSchema.parse(versioningManifest),
      apply: (ctx, api) =>
        void versioning.apply(ctx, api, {
          safeSnapshots: safe.safeGitSnapshots(api.vault.files),
          managedHistory: notes.managedKnowledgeHistory(knowledgeWriter, vault.files),
          knowledgeSync: notes.knowledgeSyncPolicy(vault.files, knowledgeWriter, () => plugins.isEnabled("notes")),
          candidateValidation: tasks.taskSyncValidation(vault.root),
          scopeSources: {
            async ledger(includeAttachments, signal) {
              if (!plugins.isEnabled("ledger")) return null;
              return ledger.withLedgerSnapshot(vault.files, () => {
                signal.throwIfAborted();
                const selection = ledger.ledgerScopeSelection(vault.files, includeAttachments);
                signal.throwIfAborted();
                if (!plugins.isEnabled("ledger")) return null;
                return {
                  revision: selection.revision,
                  paths: selection.paths,
                  attachmentPaths: selection.attachmentPaths,
                  projectedPaths: [...selection.computedFiles.keys()],
                };
              });
            },
            async captureLedger(includeAttachments, expectedRevision, paths, signal) {
              if (!plugins.isEnabled("ledger") || paths.length > 20_000 || new Set(paths).size !== paths.length)
                return null;
              return ledger.withLedgerSnapshot(vault.files, () => {
                signal.throwIfAborted();
                const selection = ledger.ledgerScopeSelection(vault.files, includeAttachments);
                if (selection.revision !== expectedRevision) return null;
                const bytes = new Map<string, Uint8Array>();
                let total = 0;
                for (const relative of paths) {
                  signal.throwIfAborted();
                  const content = selection.readSnapshotFile(relative);
                  total += content.byteLength;
                  if (total > 64 * 1024 * 1024) return null;
                  bytes.set(relative, content);
                }
                signal.throwIfAborted();
                return plugins.isEnabled("ledger") ? bytes : null;
              });
            },
            async ledgerBackup(files, bookId, includeAttachments, signal) {
              signal.throwIfAborted();
              if (!plugins.isEnabled("ledger")) return null;
              const archive = ledger.exportScopeLedgerBackup(files, bookId, includeAttachments);
              signal.throwIfAborted();
              return plugins.isEnabled("ledger") ? archive : null;
            },
            async settleLedgerRestore(context, previewId, decision) {
              const guard = d.ledgerScopeRestoreGuard;
              if (!guard) return null;
              // This is a private composition closure, not an unscoped plugin service.
              const ownerCurrent = () => {
                context.signal.throwIfAborted();
                context.assertCapabilityCurrent?.();
                const capabilities = d.dispatcherRef.current?.discover("desktop");
                if (
                  context.caller !== "desktop" ||
                  context.delegatedBy ||
                  !plugins.isEnabled("ledger") ||
                  d.ledgerScopeRestoreGuard !== guard ||
                  !capabilities?.some(({ name }) => name === "ledger.backups.status") ||
                  (decision === "abandon" && !capabilities.some(({ name }) => name === "ledger.backups.cancel"))
                )
                  throw errors.permissionDenied("账本原恢复回查");
              };
              ownerCurrent();
              const result = await guard(context, previewId, decision, ownerCurrent);
              ownerCurrent();
              return result;
            },
            async mcp(signal) {
              signal.throwIfAborted();
              if (!plugins.isEnabled("mcp")) return null;
              const service = getService<{
                store: {
                  read(): {
                    data: { sources: Parameters<typeof exportPortableMcpSources>[0] };
                    rejectedCount: number;
                  };
                };
              }>(MCP_SOURCES_SERVICE);
              if (!service) return null;
              const { data, rejectedCount } = service.store.read();
              const document = exportPortableMcpSources(data.sources);
              signal.throwIfAborted();
              if (!plugins.isEnabled("mcp") || getService(MCP_SOURCES_SERVICE) !== service) return null;
              // Only the existing A09 portable declaration leaves its owner;
              // no live MCP source config, command, URL or grants enter versioning.
              return { document, rejectedCount };
            },
          },
          notifyHistoryFailure: (id, title) => {
            notifications.create(
              {
                title,
                module: "versioning",
                body: "请检查本机 Git 和存储。保留的版本会自动重试，也可重新启用「版本与同步」后重试。",
              },
              id,
            );
          },
          ...(moduleCredentialHost && { credentialHost: { ...moduleCredentialHost, vault } }),
        }),
    };
  },
} satisfies BuiltinEnginePluginEntry;
