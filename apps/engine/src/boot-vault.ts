import { errors } from "@huhu/contracts";
import {
  createHuhuContext,
  EventBus,
  registerVaultCapabilities,
  type CapabilityRegistry,
  type Dispatcher,
  type TaskMcpCredentials,
} from "@huhu/kernel";
import {
  inspectSystemDeletion,
  OperationLog,
  SemanticRepository,
  SystemDeletion,
  VaultIndex,
  VaultWatcher,
  type SystemTrashPort,
  type Vault,
} from "@huhu/vault";
import { existsSync } from "node:fs";
import path from "node:path";
import trashItem from "trash";
import { syncBundledSkills } from "./bundled-skills.js";

export async function startVaultRuntime(
  vault: Vault,
  registry: CapabilityRegistry,
  taskMcp: TaskMcpCredentials,
  opts: { signal?: AbortSignal; moveToSystemTrash?: SystemTrashPort },
  defer: (fn: () => void | Promise<void>) => void,
  onStop: (fn: () => void) => void,
) {
  const index = new VaultIndex(vault.root);
  defer(() => index.close());
  onStop(() => index.cancel());
  registerVaultCapabilities(registry, vault, index);
  const events = new EventBus(() => vault.id);
  defer(
    events.subscribe((event) => {
      if (
        event.type === "plugin.stateChanged" ||
        (event.type === "entity.changed" &&
          "kind" in event.payload &&
          ["task", "task-run"].includes(event.payload.kind ?? ""))
      )
        taskMcp.recheck();
    }),
  );
  const operations = new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
  const repo = new SemanticRepository(vault.files, operations);
  repo.onWritten = (paths) => index.refreshPaths(paths);
  const deletion = new SystemDeletion(
    vault.files,
    opts.moveToSystemTrash ??
      (async (request) => {
        const item = inspectSystemDeletion(vault.root, request.path);
        if (item.revision !== request.revision) throw errors.versionConflict(item.revision);
        try {
          await trashItem(item.absolute, { glob: false });
          return !existsSync(item.absolute);
        } catch {
          return false;
        }
      }),
  );
  let skillProblems: string[] = [];
  let synchronizing: Promise<void> | undefined;
  const syncSkills = (signal?: AbortSignal) =>
    (synchronizing ??= syncBundledSkills(vault.files, operations, signal)
      .then((problems) => {
        skillProblems = problems;
      })
      .finally(() => {
        synchronizing = undefined;
      }));
  // 仅持有写锁的 Engine 能回滚未完成事务和同步技能。
  if (!vault.readOnly) {
    operations.recover();
    await syncSkills(opts.signal);
  }
  const watcher = new VaultWatcher({
    root: vault.root,
    receipts: vault.files.receipts,
    onChanges: (changes) => {
      index.applyChanges(changes);
      for (const c of changes)
        events.publish("vault.fileChanged", { path: c.path, change: c.change, ...(c.from ? { from: c.from } : {}) });
    },
    onDirChanges: (paths) => {
      for (const p of paths) events.publish("vault.dirChanged", { path: p });
    },
    onDegraded: () => undefined,
  });
  defer(() => watcher.close({ flush: true }));
  await watcher.start((snapshot) => index.build(opts.signal, snapshot), opts.signal);
  opts.signal?.throwIfAborted();
  const dispatcherRef: { current?: Dispatcher } = {};
  const {
    root: cordisRoot,
    facade,
    getService,
  } = createHuhuContext({
    registry,
    events,
    vault: { repo, files: vault.files, index, deletion, vaultId: vault.id, stateDir: vault.stateDir },
    call: async (caller, capability, input, idempotencyKey, signal) => {
      const r = await dispatcherRef.current!.call(
        caller,
        { capability, input, requestId: `${caller}-${Date.now()}`, ...(idempotencyKey ? { idempotencyKey } : {}) },
        signal,
      );
      if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
      return r.data;
    },
  });
  return {
    index,
    events,
    operations,
    repo,
    watcher,
    cordisRoot,
    facade,
    getService,
    dispatcherRef,
    syncSkills,
    skillProblems: () => skillProblems,
    async settleSkills() {
      await synchronizing;
    },
  };
}
