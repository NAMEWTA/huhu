import { errors } from "@huhu/contracts";
import { knowledgeAccessState, KnowledgeWriter } from "@huhu/plugin-notes/engine";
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
  type FileChange,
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
  opts: { signal?: AbortSignal; moveToSystemTrash?: SystemTrashPort; initialIndexReader?: URL },
  defer: (fn: () => void | Promise<void>) => void,
  onStop: (fn: () => void) => void,
) {
  const index = new VaultIndex(vault.root, vault.files);
  defer(() => index.close());
  onStop(() => index.cancel());
  registerVaultCapabilities(registry, vault, index);
  const events = new EventBus(() => vault.id);
  const operations = new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
  // 使用知识库已有的墓碑与还原判定。只读取发布快照，不授予查询权限。
  const publication = new KnowledgeWriter(vault.files, operations);
  const refreshVisibility = () => {
    try {
      const state = knowledgeAccessState(vault.files, publication, true);
      const withdrawn = state.paths.filter((rule) => rule.state === "withdrawn").map((rule) => rule.path);
      index.invalidateVisibility(state.available ? new Set(withdrawn) : null);
    } catch {
      index.invalidateVisibility(null);
    }
  };
  defer(
    events.subscribe((event) => {
      if (event.type === "knowledge.policyChanged") refreshVisibility();
      else if (event.type === "plugin.stateChanged") index.invalidateVisibility();
      if (
        event.type === "plugin.stateChanged" ||
        (event.type === "entity.changed" &&
          "kind" in event.payload &&
          ["task", "task-run"].includes(event.payload.kind ?? ""))
      )
        taskMcp.recheck();
    }),
  );
  const repo = new SemanticRepository(vault.files, operations, undefined, true);
  defer(vault.files.receipts.onRemoval((relative) => repo.invalidatePaths([relative])));
  repo.onWritten = (paths) => {
    repo.invalidatePaths(paths);
    index.refreshPaths(paths);
  };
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
  refreshVisibility();
  const retryReads = new Map<string, number>();
  let retryTimer: NodeJS.Timeout | undefined;
  let stopping = false;
  const scheduleRead = () => {
    if (stopping || retryTimer || !retryReads.size) return;
    const [rel, attempt] = retryReads.entries().next().value!;
    retryTimer = setTimeout(
      () => {
        retryTimer = undefined;
        retryReads.delete(rel);
        let complete = false;
        try {
          complete = index.retryObservedRead(rel);
        } catch {
          // A failed stat/read or private preparation is not a successful repair.
        }
        if (!complete && attempt === 0 && !stopping) retryReads.set(rel, 1);
        scheduleRead();
      },
      attempt === 0 ? 250 : 1500,
    );
    retryTimer.unref();
  };
  onStop(() => {
    stopping = true;
    retryReads.clear();
    if (retryTimer) clearTimeout(retryTimer);
  });
  const invalidate = (changes: FileChange[]) =>
    repo.invalidatePaths(changes.flatMap((change) => (change.from ? [change.from, change.path] : [change.path])));
  const rememberReadFailure = (relative: string) => {
    if (!stopping && retryReads.size < 32 && !retryReads.has(relative) && index.hasFailedWatchRead(relative))
      retryReads.set(relative, 0);
  };
  const publish = (changes: FileChange[]) => {
    for (const c of changes) {
      rememberReadFailure(c.path);
      events.publish("vault.fileChanged", { path: c.path, change: c.change, ...(c.from ? { from: c.from } : {}) });
    }
    scheduleRead();
  };
  const publishPrepared = async (changes: FileChange[]) => {
    // Private staged preparation owns only ordinary creations. Preserve the
    // legacy synchronous path if this invariant ever changes.
    if (changes.some((c) => c.change !== "created" || c.from !== undefined)) return publish(changes);
    await events.publishPreparedFiles(
      changes.map((c) => c.path),
      rememberReadFailure,
    );
    scheduleRead();
  };
  const watcher = new VaultWatcher({
    root: vault.root,
    readOnlyRoot: vault.files.readOnlyRoot,
    receipts: vault.files.receipts,
    onChanges: (changes) => {
      invalidate(changes);
      index.applyChanges(changes);
      publish(changes);
    },
    prepareChanges: (changes, current, renew, waitForBatch) =>
      index
        .prepareWatchChanges(changes, current, () => invalidate(changes), renew, waitForBatch)
        ?.then(() => publishPrepared(changes)),
    onDirChanges: (paths) => {
      repo.invalidatePaths(paths);
      for (const p of paths) events.publish("vault.dirChanged", { path: p });
    },
    onDegraded: () => repo.onWatchDegraded(),
  });
  onStop(() => watcher.stopPreparing());
  defer(() => watcher.close({ flush: true }));
  await watcher.start(
    (snapshot) => index.build(opts.signal, snapshot, snapshot.size >= 8192 ? opts.initialIndexReader : undefined),
    opts.signal,
  );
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
