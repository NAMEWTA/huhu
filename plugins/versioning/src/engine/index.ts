import path from "node:path";
import { HuhuError, KINDS, TASK_SCHEMA_VERSION, errors, isWorkbenchCaller } from "@huhu/contracts";
import {
  machineId,
  normalizeRelPath,
  protectedKindOf,
  parseFrontmatter,
  parseTaskBody,
  patchFrontmatter,
  replaceBody,
  replaceTaskSection,
  splitDocument,
} from "@huhu/vault";
import type { Context } from "@huhu/cordis";
import {
  bindCapability,
  ExposureStore,
  OperationReceipts,
  toolSelection,
  type CapabilityContext,
  type HuhuApi,
} from "@huhu/kernel";
import { AutoSync } from "./auto-sync.js";
import { versioningTools as caps } from "./descriptors.js";
import { FileHistory } from "./history.js";
import type { ResolveManagedHistory } from "./managed-history.js";
import { readSelectedNoteCheckpoint } from "./selected-note-checkpoint.js";
import { PendingHistory } from "./pending-history.js";
import { allowToolPath, assertToolPath, VaultGit, type RepositoryBaseline } from "./repo.js";
import { GitRemoteCredentials, httpTarget, type GitAuthSummary, type GitCredentialHost } from "./remote-auth.js";
import type { SafeGitSnapshots } from "./safe-git.js";
import { VaultSync, type KnowledgeSyncPolicy, type PushHeadResult, type SyncTreeValidation } from "./sync.js";
import { GitSyncPlans } from "./sync-plans.js";
import type { SyncScopeSources } from "./sync-scope-preview.js";
import { ScopeSendJournal } from "./sync-scope-journal.js";
import { ScopeRestorePointerJournal } from "./sync-scope-restore-journal.js";

export { versioningCapabilityDescriptors } from "./descriptors.js";
export { FileHistory } from "./history.js";
import { GitRunner, gitInstalled } from "./git.js";
import { discardWorkbenchFile, previewWorkbenchDiscard } from "./workbench-discard.js";
export { GitRunner } from "./git.js";
export { VaultGit } from "./repo.js";
const DEBOUNCE_MS = 2000;

export interface VersioningOptions {
  debounceMs?: number;
  managedHistory?: { resolve: ResolveManagedHistory; permits(path: string, content: Uint8Array): boolean };
  credentialHost?: GitCredentialHost;
  safeSnapshots?: SafeGitSnapshots;
  knowledgeSync?: () => KnowledgeSyncPolicy;
  candidateValidation?: SyncTreeValidation;
  scopeSources?: SyncScopeSources;
  notifyHistoryFailure?: (id: string, title: string) => void;
  /** 恢复任务文件后通知 automations：该输入不应被重复处理（缺省时从 `automations` 服务取）。 */
  holdRestoredInput?: (taskId: string, inputHash: string) => void;
}

/**
 * 恢复后对语义文件的保护：
 * - 任务运行记录只允许查看历史，退出结果和回执由任务运行服务维护；
 * - 任务文件只恢复 `<task>` 内容与普通字段；状态、来源、依赖以及整个 `<comments>` 区段保持不变；
 *   恢复到旧版任务文件会被拒绝（项目不再读取旧格式）。
 */
export function guardRestoredContent(relInput: string, restored: string, current = ""): string {
  const rel = normalizeRelPath(relInput); // 与 restore 内部一致：忽略 "./"、重复斜杠
  // 大小写不敏感的文件系统上同一目录可由不同写法指向。
  const dir = rel.slice(0, rel.lastIndexOf("/")).toLowerCase();
  if (dir === KINDS["task-run"].dir.toLowerCase()) {
    throw errors.invalidInput("运行记录可查看历史，但不能覆盖当前回执或执行结果");
  }
  if (dir === KINDS.task.dir.toLowerCase()) {
    const old = parseFrontmatter(restored).data;
    if ((old["huhu"] as { schema?: number } | undefined)?.schema !== TASK_SCHEMA_VERSION)
      throw errors.invalidInput(`任务历史版本需要 schema ${TASK_SCHEMA_VERSION} 才能恢复`);
    if (Object.hasOwn(old, "startAt")) throw errors.invalidInput("无法恢复含已移除时间字段的任务文件");
    if (Object.hasOwn(old, "project")) throw errors.invalidInput("无法恢复含旧分类字段的任务文件");
    if (!current)
      return Object.hasOwn(old, "prerequisiteIds") ? patchFrontmatter(restored, { prerequisiteIds: [] }) : restored;
    const cur = parseFrontmatter(current).data;
    const withMeta = patchFrontmatter(restored, {
      status: cur["status"],
      completedAt: cur["completedAt"] ?? null,
      origin: cur["origin"],
      prerequisiteIds: cur["prerequisiteIds"] ?? [],
    });
    const oldTask = parseTaskBody(splitDocument(restored).body).task;
    const curBody = splitDocument(current).body;
    return replaceBody(withMeta, oldTask === null ? curBody : replaceTaskSection(curBody, oldTask));
  }
  return restored;
}

export function apply(ctx: Context, api: HuhuApi, opts: VersioningOptions = {}): { history: FileHistory } {
  const files = api.vault.files;
  const history = new FileHistory(files, undefined, opts.managedHistory?.resolve, opts.managedHistory?.permits);
  const exposure = new ExposureStore(files);
  const external = (context: CapabilityContext) => !isWorkbenchCaller(context.caller);
  const check = (context: CapabilityContext, id: string) => {
    context.signal.throwIfAborted();
    if (["cli", "mcp", "http"].includes(context.caller) && toolSelection(exposure.snapshot(), id) !== true)
      throw errors.capabilityNotExposed(id);
  };
  const required = <T>(context: CapabilityContext, value: T | undefined, field: string): T | undefined => {
    if (external(context) && value === undefined) throw errors.invalidInput(`需要提供 ${field}`);
    return value;
  };
  const historyPath = (context: CapabilityContext, value: string) => {
    const rel = normalizeRelPath(value);
    return external(context) || protectedKindOf(rel) === "agents" ? assertToolPath(files.root, rel) : rel;
  };
  const pending = new PendingHistory(
    files,
    api.vault.stateDir,
    history,
    opts.debounceMs ?? DEBOUNCE_MS,
    (id, title) => {
      // oxlint-disable-next-line huhu-scheduling/no-direct-notification-fallback -- 将历史收尾错误交给宿主报告。
      opts.notifyHistoryFailure?.(id, title);
    },
  );
  api.provide("versioningHistory", {
    saved: (rel: string, bytes: Uint8Array) => pending.observe(rel, "edit", bytes),
    async purge(selection: Parameters<FileHistory["purge"]>[0]) {
      const { paths, sources } = await history.purge(selection);
      await pending.prune(paths, sources, selection.sensitive);
    },
  });
  api.events.subscribe((e) => {
    if (e.type === "vault.fileChanged") {
      const p = e.payload as { path: string; change: string; version?: string };
      // A notes.save notification follows the already captured bytes.
      if (p.change !== "deleted" && p.version === undefined) pending.observe(p.path, "external");
    }
  });

  api.defineCapability(
    bindCapability(caps.historyTimeline, async (c, i) => {
      const entries = await history.timeline(historyPath(c, i.path));
      return entries.filter((entry) => {
        if (protectedKindOf(entry.path) === "agents") return false;
        return !external(c) || allowToolPath(entry.path);
      });
    }),
  );
  api.defineCapability(
    bindCapability(caps.historyTimelinePage, async (c, i) => {
      if (!isWorkbenchCaller(c.caller) || c.delegatedBy)
        throw errors.capabilityNotExposed(caps.historyTimelinePage.name);
      const rel = historyPath(c, i.path);
      const guard = c.currentKnowledge?.() ?? c.knowledge;
      const owner = JSON.stringify([c.caller, c.subject ?? c.caller, guard?.stamp ?? null]);
      const assertCurrent = () => {
        c.signal.throwIfAborted();
        c.assertCapabilityCurrent?.();
        check(c, caps.historyTimeline.name);
        if ((c.currentKnowledge?.() ?? c.knowledge)?.stamp !== guard?.stamp)
          throw errors.versionConflict("文件历史可见范围已变化，请重新读取时间线。");
      };
      assertCurrent();
      return history.timelinePage(rel, {
        owner,
        ...(i.cursor !== undefined && { cursor: i.cursor }),
        ...(i.anchor !== undefined && { anchor: i.anchor }),
        signal: c.signal,
        check: assertCurrent,
        visible: (entry) => protectedKindOf(entry.path) !== "agents" && (!guard?.active || guard.allowPath(entry.path)),
      });
    }),
  );
  api.defineCapability(
    bindCapability(caps.historyRead, async (c, i) => {
      if (i.currentDocument) return readSelectedNoteCheckpoint(c, files.root, history, i.path, i.entryId);
      const rel = historyPath(c, i.path);
      if (!external(c)) return { text: await history.read({ id: i.entryId, path: rel }) };
      const entry = (await history.timeline(rel)).find(({ id }) => id === i.entryId);
      if (!entry) throw errors.notFound("该文件没有此历史版本");
      historyPath(c, entry.path);
      const text = await history.read(entry);
      check(c, caps.historyRead.name);
      return { text };
    }),
  );
  api.defineCapability(
    bindCapability(caps.historyCheckpoint, async (c, i) => {
      if (
        external(c) &&
        [...i.title].some((character) => character < " " || character === "\u007f" || character === "|")
      )
        throw errors.invalidInput("检查点标题必须是单行文本");
      const rel = historyPath(c, i.path);
      const expectedVersion = required(c, i.expectedVersion, "expectedVersion");
      check(c, caps.historyCheckpoint.name);
      await pending.drainPath(rel);
      return history.record(rel, "checkpoint", i.title, expectedVersion, () => check(c, caps.historyCheckpoint.name));
    }),
  );
  api.defineCapability(
    bindCapability(caps.historyRestore, async (c, i) => {
      const rel = historyPath(c, i.path);
      check(c, caps.historyRestore.name);
      await pending.drainPath(rel);
      const r = await history.restore(rel, i.entryId, i.expectedCurrentVersion, {
        beforeWrite: () => check(c, caps.historyRestore.name),
        transform: (restored, current, entry) => {
          historyPath(c, entry.path);
          check(c, caps.historyRestore.name);
          return guardRestoredContent(rel, restored, current);
        },
        afterWrite: async () => {
          // 任务文件：恢复后的输入不应触发自动化重复处理（restore 之后读取新的 inputHash）
          const id =
            normalizeRelPath(rel).split("/")[0]?.toLowerCase() === "tasks"
              ? /--(task-[0-9a-z]+)\.md$/.exec(path.basename(rel))?.[1]
              : undefined;
          if (!id) return;
          const hold =
            opts.holdRestoredInput ??
            api.service<{ holdRestoredInput(taskId: string, inputHash: string): void }>("automations")
              ?.holdRestoredInput;
          const q = api.service<{ snapshot(taskId: string): { inputHash: string } }>("taskQuery");
          if (hold && q) hold(id, q.snapshot(id).inputHash);
        },
      });
      return { restored: r.restored !== null || r.checkpoint !== null };
    }),
  );

  const git = new VaultGit(files.root);
  api.defineCapability(
    bindCapability(caps.gitStatus, async (c) => {
      // 这台电脑没有 git：界面给出安装说明，而不是一个看不懂的错误
      if (!(await gitInstalled())) return { isRepo: false, installed: false, branch: null, files: [] };
      if (!git.isRepo()) return { isRepo: false, installed: true, branch: null, files: [] };
      if (!external(c))
        return sync.exclusive(async () => {
          const assertCurrent = () => {
            check(c, caps.gitStatus.name);
            c.assertCapabilityCurrent?.();
          };
          assertCurrent();
          const status = await git.workbenchStatus(c.signal);
          assertCurrent();
          return { isRepo: true, installed: true, ...status };
        });
      return sync.exclusive(async () => {
        const repository = await git.baseline();
        const status = await git.status(true);
        return {
          isRepo: true,
          installed: true,
          ...status,
          repository,
          files: status.files.filter(({ path, from }) => allowToolPath(path) && (!from || allowToolPath(from))),
        };
      });
    }),
  );
  api.defineCapability(
    bindCapability(caps.gitInit, (c) =>
      sync.exclusive(() => {
        files.assertWritable();
        check(c, caps.gitInit.name);
        return git.init(external(c));
      }),
    ),
  );
  api.defineCapability(
    bindCapability(caps.gitLog, async (c, i) => {
      if (external(c)) await git.toolIdentity();
      return git.log(i.limit, "HEAD", external(c));
    }),
  );
  api.defineCapability(
    bindCapability(caps.gitHistory, (context, { request }) => {
      if (request.kind === "document-commits" || request.kind === "document-file") {
        if (!isWorkbenchCaller(context.caller) || context.delegatedBy)
          throw errors.capabilityNotExposed(caps.gitHistory.name);
        return git.documentVersion(request, context, history);
      }
      return git.history(request, context);
    }),
  );
  api.defineCapability(
    bindCapability(caps.gitDiff, async (c, i) => {
      let rel = i.path;
      if (external(c)) {
        await git.toolIdentity();
        if (!rel) throw errors.invalidInput("Git 工具差异读取需要指定单个文件");
        rel = assertToolPath(files.root, rel);
      }
      const diff = await git.diff({
        ...(rel ? { path: rel } : {}),
        ...(i.staged ? { staged: true } : {}),
        ...(i.commit ? { commit: i.commit } : {}),
        tool: external(c),
      });
      check(c, caps.gitDiff.name);
      return { diff };
    }),
  );
  api.defineCapability(
    bindCapability(caps.gitStagedPreview, (c, { path, expected }) => {
      if (external(c)) throw errors.capabilityNotExposed(caps.gitStagedPreview.name);
      return sync.exclusive(async () => {
        const assertCurrent = () => {
          check(c, caps.gitStagedPreview.name);
          c.assertCapabilityCurrent?.();
        };
        assertCurrent();
        const result = await git.stagedPreview(path, expected, c.signal);
        assertCurrent();
        return result;
      });
    }),
  );
  // Workbench-only single path discard. The read does not confer write
  // authority; the approved mutation repeats the live permission and byte pin.
  const discardGit = new GitRunner({ workTree: files.root });
  api.defineCapability(
    bindCapability(caps.gitDiscardPreview, (c, { path, expected }) => {
      if (external(c)) throw errors.capabilityNotExposed(caps.gitDiscardPreview.name);
      return sync.exclusive(async () => {
        const assertCurrent = () => {
          check(c, caps.gitDiscardPreview.name);
          c.assertCapabilityCurrent?.();
        };
        assertCurrent();
        return previewWorkbenchDiscard(files, discardGit, path, expected, assertCurrent, c.signal);
      });
    }),
  );
  api.defineCapability(
    bindCapability(caps.gitDiscardApproved, (c, approval) => {
      if (external(c)) throw errors.capabilityNotExposed(caps.gitDiscardApproved.name);
      if (!c.intentKey || !c.parentOperationId) throw errors.invalidInput("放弃未暂存更改需要原明确确认和操作回执。");
      const operationId = "git-discard-" + c.parentOperationId;
      return sync.exclusive(async () => {
        const assertCurrent = () => {
          files.assertWritable();
          check(c, caps.gitDiscardApproved.name);
          c.assertCapabilityCurrent?.();
        };
        assertCurrent();
        return discardWorkbenchFile(
          files,
          api.vault.repo.operations,
          discardGit,
          approval,
          operationId,
          assertCurrent,
          c.signal,
        );
      });
    }),
  );
  const editIndex = (
    c: CapabilityContext,
    id: string,
    paths: string[],
    expected: RepositoryBaseline | undefined,
    edit: (paths: string[]) => Promise<void>,
  ) =>
    sync.exclusive(async () => {
      files.assertWritable();
      if (external(c)) {
        await git.assertBaseline(required(c, expected, "expected")!);
        paths = paths.map((rel) => assertToolPath(files.root, rel));
        if (new Set(paths).size !== paths.length) throw errors.invalidInput("Git 文件路径不能重复");
      }
      check(c, id);
      await edit(paths);
      return { ok: true as const };
    });
  api.defineCapability(
    bindCapability(caps.gitStage, (c, i) =>
      editIndex(c, caps.gitStage.name, i.paths, i.expected, (paths) => git.stage(paths)),
    ),
  );
  api.defineCapability(
    bindCapability(caps.gitUnstage, (c, i) => {
      if (!external(c)) throw errors.invalidInput("请通过已核对的暂存区取消暂存。");
      return editIndex(c, caps.gitUnstage.name, i.paths, i.expected, (paths) => git.unstage(paths));
    }),
  );
  api.defineCapability(
    bindCapability(caps.gitUnstageApproved, (c, { paths, expected }) => {
      if (external(c)) throw errors.capabilityNotExposed(caps.gitUnstageApproved.name);
      if (!c.intentKey) throw errors.invalidInput("取消暂存需要原操作意图。");
      return sync.exclusive(async () => {
        const assertCurrent = () => {
          files.assertWritable();
          check(c, caps.gitUnstageApproved.name);
          c.assertCapabilityCurrent?.();
        };
        assertCurrent();
        return git.unstageApproved(paths, expected, assertCurrent, c.signal);
      });
    }),
  );
  api.defineCapability(
    bindCapability(caps.gitCommitApproved, (c, { message, paths, expected }) => {
      if (external(c)) throw errors.capabilityNotExposed(caps.gitCommitApproved.name);
      if (!c.intentKey) throw errors.invalidInput("提交需要原操作意图。");
      return sync.exclusive(async () => {
        const assertCurrent = () => {
          files.assertWritable();
          check(c, caps.gitCommitApproved.name);
          c.assertCapabilityCurrent?.();
        };
        assertCurrent();
        return git.commitApproved(message, paths, expected, assertCurrent, c.signal);
      });
    }),
  );
  api.defineCapability(
    bindCapability(caps.gitCommit, (c, i) =>
      sync.exclusive(async () => {
        files.assertWritable();
        const checkCommit = () => check(c, caps.gitCommit.name);
        if (external(c)) {
          return git.commitExpected(i.message, required(c, i.expected, "expected")!, checkCommit);
        }
        checkCommit();
        return git.commit(i.message);
      }),
    ),
  );
  const plans = new GitSyncPlans(api);
  const sync = new VaultSync(
    files.root,
    undefined,
    {
      // 覆盖前给每个冲突文件留一个可恢复的检查点（规格总则 8）
      // 失败则中止解决，此时还没有覆盖任何文件
      beforeOverwrite: async (paths) => {
        for (const p of paths) {
          await pending.drainPath(p);
          await history.record(p, "checkpoint", "解决冲突前");
        }
      },
      // 带 frontmatter 的文件，解决后必须仍能解析（语义文件的 kind 校验由各插件在读取时再次把关）
      validateResolved: (_p, text) => {
        if (text.startsWith("---") && parseFrontmatter(text).errors.length)
          throw errors.invalidInput("文件元数据无法解析");
      },
    },
    opts.credentialHost && new GitRemoteCredentials(opts.credentialHost),
    files.readOnly,
    opts.safeSnapshots,
    () => plans.config(),
    opts.knowledgeSync,
    opts.candidateValidation,
    opts.scopeSources,
    new ScopeSendJournal(
      path.join(api.vault.stateDir, "runtime", machineId(), "versioning-explicit-scope-receipts.ndjson"),
    ),
    new ScopeRestorePointerJournal(
      path.join(api.vault.stateDir, "runtime", machineId(), "versioning-explicit-restore-pointer.ndjson"),
    ),
  );
  let publishStatus = () => {};
  const auto = new AutoSync({
    config: () => sync.config(),
    run: (mode, isCurrent, signal, repair, manual) => sync.runAutomatic(mode, isCurrent, repair, signal, manual),
    authTarget: () => sync.authTarget(),
    hasConflict: () => sync.status().name === "conflict",
    wake: (mode) => plans.wake(mode),
    onChange: () => publishStatus(),
  });
  plans.register(
    auto,
    () => !!sync.remote(),
    async () => (await git.baseline()).head,
  );
  publishStatus = () => {
    const st = sync.status();
    const paused = auto.state().pausedReason;
    api.events.publish("sync.statusChanged", {
      status: st.name,
      ahead: 0,
      behind: 0,
      conflicts: st.name === "conflict" ? st.detail.split("、").filter(Boolean).length : 0,
      ...(paused ? { pausedReason: paused } : {}),
    });
  };
  ctx.effect(() => async () => {
    sync.dispose();
    await sync.idle();
    await pending.close();
  });
  api.events.subscribe((e) => {
    if (e.type === "engine.closing") sync.dispose();
  });
  api.defineCapability(
    bindCapability(caps.syncGet, async (c) => {
      return external(c)
        ? sync.toolConfig()
        : {
            ...sync.config(),
            revision: sync.toolConfig().revision,
            ...(plans.available() && { periodics: plans.plans() }),
          };
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncAuthGet, async (c, { remote }) => {
      const summary = await sync.authStatus(remote);
      check(c, caps.syncAuthGet.name);
      return summary;
    }),
  );
  const authReceipts = new OperationReceipts(
    path.join(api.vault.stateDir, "runtime", machineId(), "versioning-auth-intents.ndjson"),
  );
  const configuringAuth = new Map<string, Promise<GitAuthSummary>>();
  api.defineCapability(
    bindCapability(caps.syncAuthConfigure, async (c, { operationId, ...input }) => {
      const configure = () =>
        sync.configureAuth(
          input,
          c.signal,
          (target, result) => {
            auto.credentialsChanged(
              input.expectedRevision,
              { source: "versioning", target, revision: result.revision },
              input.credential.action === "replace" && result.state === "configured",
            );
          },
          () => check(c, caps.syncAuthConfigure.name),
        );
      if (!external(c)) return configure();
      files.assertWritable();
      const key = required(c, operationId, "operationId")!;
      const target = httpTarget(input.remote);
      if (!target) throw errors.invalidInput("认证仅适用于当前 HTTPS 远端");
      const owner = JSON.stringify([c.caller, c.subject ?? c.caller]);
      const claim = authReceipts.claim(owner, caps.syncAuthConfigure.name, key, { ...input, remote: target });
      if (claim.mismatch) throw errors.idempotencyMismatch();
      if (!claim.fresh) {
        if (claim.entry.phase === "completed" && claim.entry.result.ok)
          return caps.syncAuthConfigure.output.parse(claim.entry.result.data);
        const running = configuringAuth.get(claim.entry.operationId);
        if (running) return running;
        throw new HuhuError("INTERNAL", "认证配置结果未知，请读取当前目标的认证状态", {
          retryable: false,
          details: { outcome: "unknown", operationId: key },
        });
      }
      if (claim.entry.phase !== "accepted") throw new Error("Invalid Git authentication operation");
      const accepted = claim.entry;
      const running = configure().then((summary) => {
        authReceipts.complete(accepted, "completed", { ok: true, data: summary });
        return summary;
      });
      configuringAuth.set(accepted.operationId, running);
      try {
        return await running;
      } finally {
        configuringAuth.delete(accepted.operationId);
      }
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncUpdate, async (c, { expectedRevision, expectedPlans, ...patch }) => {
      const previous = sync.config();
      const touched = {
        mode: patch.mode !== undefined && patch.mode !== previous.mode,
        pull: patch.pullIntervalSec !== undefined,
        sync: patch.pushIntervalSec !== undefined,
      };
      const revisions = plans.revisions();
      if (expectedPlans && (expectedPlans.pull !== revisions.pull || expectedPlans.sync !== revisions.sync))
        throw errors.versionConflict(sync.toolConfig().revision);
      const configure = touched.mode || touched.pull || touched.sync;
      if (configure && !plans.available()) throw errors.pluginDisabled("automations");
      const next = await sync.updateConfig(
        patch,
        c.signal,
        required(c, expectedRevision, "expectedRevision"),
        () => check(c, caps.syncUpdate.name),
        configure ? (config) => plans.configure(config, touched, revisions, c) : undefined,
        external(c),
      );
      auto.configChanged();
      return next;
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncPreview, async (c, i) => {
      try {
        return await sync.preview(c.signal, required(c, i.expected, "expected"), () => check(c, caps.syncPreview.name));
      } catch (e) {
        auto.noteManualFailure(e);
        throw e;
      }
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopePreview, async (c, selection) => {
      if (c.caller !== "desktop") throw errors.capabilityNotExposed(caps.syncScopePreview.name);
      check(c, caps.syncScopePreview.name);
      c.assertCapabilityCurrent?.();
      const result = await sync.previewScope(selection, c.signal);
      check(c, caps.syncScopePreview.name);
      c.assertCapabilityCurrent?.();
      return result;
    }),
  );
  const scopeOwner = (c: CapabilityContext) => JSON.stringify([c.caller, c.subject ?? c.caller]);
  const checkScope = (c: CapabilityContext, id: string) => {
    if (c.caller !== "desktop") throw errors.capabilityNotExposed(id);
    check(c, id);
    c.assertCapabilityCurrent?.();
  };
  api.defineCapability(
    bindCapability(caps.syncScopePrepare, (c, draft) => {
      const assertCurrent = () => {
        files.assertWritable();
        checkScope(c, caps.syncScopePrepare.name);
      };
      assertCurrent();
      return sync.prepareScopeSend(draft, c.signal, assertCurrent, scopeOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopeCancel, (c, { id }) => {
      checkScope(c, caps.syncScopeCancel.name);
      return sync.cancelScopeSend(id, scopeOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopeSend, (c, { id }) => {
      const assertCurrent = () => {
        files.assertWritable();
        checkScope(c, caps.syncScopeSend.name);
      };
      assertCurrent();
      return sync.sendApprovedScope(id, c.signal, assertCurrent, scopeOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopeReceipt, (c) => {
      checkScope(c, caps.syncScopeReceipt.name);
      return sync.readScopeReceipt(scopeOwner(c), () => checkScope(c, caps.syncScopeReceipt.name));
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopeReadback, (c) => {
      const assertCurrent = () => checkScope(c, caps.syncScopeReadback.name);
      assertCurrent();
      return sync.readBackScopeSend(c.signal, assertCurrent, scopeOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopeReceivePreview, (c) => {
      const assertCurrent = () => checkScope(c, caps.syncScopeReceivePreview.name);
      assertCurrent();
      return sync.previewScopeReceive(c.signal, assertCurrent, scopeOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopeReceiveBook, (c, { id, bookId }) => {
      const assertCurrent = () => checkScope(c, caps.syncScopeReceiveBook.name);
      assertCurrent();
      return sync.prepareScopeReceiveBook(id, bookId, c.signal, assertCurrent, scopeOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopeReceiveCancel, (c, { id }) => {
      checkScope(c, caps.syncScopeReceiveCancel.name);
      return sync.cancelScopeReceive(id, scopeOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopeRestoreTrack, (c, { id, bookId, previewId }) => {
      const assertCurrent = () => {
        files.assertWritable();
        checkScope(c, caps.syncScopeRestoreTrack.name);
      };
      assertCurrent();
      return sync.trackScopeRestore(id, bookId, previewId, c.signal, assertCurrent, scopeOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopeRestorePointer, (c) => {
      checkScope(c, caps.syncScopeRestorePointer.name);
      return sync.readScopeRestorePointer(scopeOwner(c), () => checkScope(c, caps.syncScopeRestorePointer.name));
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncScopeRestoreClear, (c, { previewId, decision }) => {
      const assertCurrent = () => checkScope(c, caps.syncScopeRestoreClear.name);
      assertCurrent();
      return sync.clearScopeRestorePointer(scopeOwner(c), previewId, decision, c, assertCurrent);
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncPreviewFile, ({ signal }, input) =>
      sync.previewFile(input.comparison, input.direction, input.path, signal),
    ),
  );
  const pushHeadReceipts = new OperationReceipts(
    path.join(api.vault.stateDir, "runtime", machineId(), "versioning-push-head-intents.ndjson"),
  );
  const runningPushHeads = new Map<string, Promise<PushHeadResult>>();
  const pushHeadOwner = (c: CapabilityContext) => JSON.stringify([c.caller, c.subject ?? c.caller]);
  const checkPushHead = (c: CapabilityContext, id: string) => {
    check(c, id);
    c.assertCapabilityCurrent?.();
  };
  api.defineCapability(
    bindCapability(caps.syncPushHeadPreview, async (c) => {
      if (external(c)) throw errors.capabilityNotExposed(caps.syncPushHeadPreview.name);
      const assertCurrent = () => checkPushHead(c, caps.syncPushHeadPreview.name);
      assertCurrent();
      try {
        const result = await sync.previewPushHead(c.signal, assertCurrent, pushHeadOwner(c));
        assertCurrent();
        return result;
      } catch (e) {
        auto.noteManualFailure(e);
        throw e;
      }
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncPushHead, async (c, { approval }) => {
      if (external(c)) throw errors.capabilityNotExposed(caps.syncPushHead.name);
      files.assertWritable();
      const owner = pushHeadOwner(c);
      const capability = caps.syncPushHead.name;
      const assertCurrent = () => checkPushHead(c, capability);
      assertCurrent();
      // A newly fetched preview for exactly the same approved snapshots still refers to the same intent.
      // It must never turn an accepted-but-unknown operation into a new send.
      const { id: _previewId, ...coordinates } = approval;
      const intentKey = JSON.stringify(coordinates);
      const claim = pushHeadReceipts.claim(owner, capability, intentKey, coordinates);
      if (claim.mismatch) throw errors.idempotencyMismatch();
      if (!claim.fresh) {
        if (claim.entry.phase === "completed" && claim.entry.result.ok)
          return caps.syncPushHead.output.parse(claim.entry.result.data);
        if (claim.entry.phase === "failed" && !claim.entry.result.ok) {
          const { code, message, retryable, details, recovery } = claim.entry.result.error;
          throw new HuhuError(code, message, {
            retryable,
            ...(details !== undefined && { details }),
            ...(recovery !== undefined && { recovery }),
          });
        }
        const running = runningPushHeads.get(claim.entry.operationId);
        if (running) {
          const result = await running;
          assertCurrent();
          return result;
        }
        if (claim.entry.phase !== "accepted") throw errors.invalidInput("当前推送意图不能再次执行");
        const accepted = claim.entry;
        const checking = sync.inspectPushHead(approval, c.signal, assertCurrent).then((result) => {
          pushHeadReceipts.complete(accepted, "completed", { ok: true, data: result });
          return result;
        });
        runningPushHeads.set(accepted.operationId, checking);
        try {
          const result = await checking;
          assertCurrent();
          return result;
        } finally {
          runningPushHeads.delete(accepted.operationId);
          publishStatus();
        }
      }
      if (claim.entry.phase !== "accepted") throw new Error("Invalid push-head operation");
      const accepted = claim.entry;
      const running = sync.pushHead(approval, c.signal, assertCurrent, owner).then(
        (result) => {
          pushHeadReceipts.complete(accepted, "completed", { ok: true, data: result });
          return result;
        },
        (error: unknown) => {
          if (error instanceof HuhuError && error.details?.outcome !== "unknown") {
            auto.noteManualFailure(error);
            const data = error.toJSON();
            const failure = { ...data, details: { ...data.details, outcome: "not-sent" } };
            pushHeadReceipts.complete(accepted, "failed", { ok: false, error: failure });
            throw new HuhuError(failure.code, failure.message, {
              retryable: failure.retryable,
              details: failure.details,
              ...(failure.recovery !== undefined && { recovery: failure.recovery }),
            });
          }
          throw error;
        },
      );
      runningPushHeads.set(accepted.operationId, running);
      try {
        const result = await running;
        assertCurrent();
        return result;
      } finally {
        runningPushHeads.delete(accepted.operationId);
        publishStatus();
      }
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncRun, async (c, i) => {
      try {
        const r = await sync.run(i.mode, c.signal, required(c, i.expected, "expected"), () =>
          check(c, caps.syncRun.name),
        );
        auto.restart(); // 手动同步成功：清除暂停与退避
        return r;
      } catch (e) {
        auto.noteManualFailure(e);
        throw e;
      } finally {
        publishStatus(); // 成功、冲突、离线、认证失败都发布真实状态
      }
    }),
  );
  api.defineCapability(
    bindCapability(caps.conflictsList, async (c) => ({
      conflict: external(c) ? sync.conflictSummary() : await sync.conflicts(),
    })),
  );
  api.defineCapability(
    bindCapability(caps.conflictsRead, async (c, i) => {
      const conflict = await sync.conflictFile(i.path, required(c, i.expected, "expected"));
      check(c, caps.conflictsRead.name);
      return conflict;
    }),
  );
  api.defineCapability(
    bindCapability(caps.conflictsResolve, async (c, i) => {
      try {
        const r = await sync.resolveConflicts(
          i.sessionId,
          i.resolutions,
          (e) => auto.noteManualFailure(e),
          required(c, i.expected, "expected"),
          () => check(c, caps.conflictsResolve.name),
        );
        auto.configChanged();
        return r;
      } finally {
        publishStatus();
      }
    }),
  );
  api.defineCapability(
    bindCapability(caps.conflictsCancel, async (c, i) => {
      const r = await sync.cancelConflicts(required(c, i.expected, "expected"), () =>
        check(c, caps.conflictsCancel.name),
      );
      auto.configChanged();
      publishStatus();
      return r;
    }),
  );
  api.defineCapability(
    bindCapability(caps.syncStatus, async (c) => {
      const pausedReason = auto.state().pausedReason;
      if (!external(c)) return { ...(await sync.visibleStatus()), pausedReason, authPause: auto.authPause() };
      const { name } = sync.status();
      const detail = {
        idle: "",
        conflict: "存在待解决的同步冲突",
        offline: "无法连接 Git 远端",
        "auth-failed": "Git 远端认证失败",
        "not-configured": "尚未配置 Git 远端",
        "read-only": "Vault 以只读方式打开",
        unknown: "上一次同步未完成",
      }[name];
      return { name, detail, pausedReason, authPause: auto.authPause() };
    }),
  );
  return { history };
}
