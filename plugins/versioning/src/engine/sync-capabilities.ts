import path from "node:path";
import { HuhuError, errors } from "@huhu/contracts";
import { machineId } from "@huhu/vault";
import { bindCapability, OperationReceipts, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import type { AutoSync } from "./auto-sync.js";
import { versioningTools as caps } from "./descriptors.js";
import { httpTarget, type GitAuthSummary } from "./remote-auth.js";
import type { VaultSync, PushHeadResult } from "./sync.js";
import type { GitSyncPlans } from "./sync-plans.js";

export function registerSyncCapabilities(
  api: HuhuApi,
  {
    files,
    sync,
    auto,
    plans,
    publishStatus,
    external,
    check,
    required,
  }: {
    files: HuhuApi["vault"]["files"];
    sync: VaultSync;
    auto: AutoSync;
    plans: GitSyncPlans;
    publishStatus(): void;
    external(context: CapabilityContext): boolean;
    check(context: CapabilityContext, id: string): void;
    required<T>(context: CapabilityContext, value: T | undefined, field: string): T | undefined;
  },
) {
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
        if (external(c) && i.mode) throw errors.invalidInput("外部预览请提供 expected");
        return await sync.preview(
          c.signal,
          required(c, i.expected, "expected"),
          () => checkPushHead(c, caps.syncPreview.name),
          i.mode ? { owner: pushHeadOwner(c), mode: i.mode } : undefined,
        );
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
      const owner = pushHeadOwner(c);
      const capability = caps.syncPushHead.name;
      const assertCurrent = () => {
        files.assertWritable();
        checkPushHead(c, capability);
      };
      assertCurrent();
      // A newly fetched preview for exactly the same approved snapshots still refers to the same intent.
      // It must never turn an accepted-but-unknown operation into a new send.
      const { id: previewId, ...coordinates } = approval;
      const intentKey = JSON.stringify(coordinates);
      const claim = pushHeadReceipts.claim(owner, capability, intentKey, coordinates);
      if (claim.mismatch) throw errors.idempotencyMismatch();
      // Resume the same durable intent only after a proven pre-send failure and a new, live approval.
      // The queued send independently checks and consumes that approval under VaultSync's exclusive lock.
      const resumed =
        claim.entry.phase === "paused" &&
        !claim.entry.result.ok &&
        claim.entry.result.error.details?.outcome === "not-sent" &&
        typeof claim.entry.result.error.details.previewId === "string" &&
        claim.entry.result.error.details.previewId !== previewId &&
        sync.isPushHeadApproved(approval, owner)
          ? pushHeadReceipts.resume(claim.entry)
          : undefined;
      if (!claim.fresh && !resumed) {
        if (claim.entry.phase === "completed" && claim.entry.result.ok)
          return caps.syncPushHead.output.parse(claim.entry.result.data);
        if (claim.entry.phase === "paused" && !claim.entry.result.ok) {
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
      const accepted = resumed ?? claim.entry;
      if (accepted.phase !== "accepted") throw new Error("Invalid push-head operation");
      const running = sync.pushHead(approval, c.signal, assertCurrent, owner).then(
        (result) => {
          pushHeadReceipts.complete(accepted, "completed", { ok: true, data: result });
          return result;
        },
        (error: unknown) => {
          if (error instanceof HuhuError && error.details?.outcome !== "unknown") {
            auto.noteManualFailure(error);
            const data = error.toJSON();
            const failure = { ...data, details: { ...data.details, outcome: "not-sent", previewId } };
            pushHeadReceipts.complete(accepted, "paused", { ok: false, error: failure });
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
        if (!external(c) && !i.confirmationId) throw errors.invalidInput("请先预览并确认同步范围");
        if (external(c) && i.confirmationId) throw errors.invalidInput("外部调用请提供 expected");
        const r = await sync.run(
          i.mode,
          c.signal,
          required(c, i.expected, "expected"),
          () => checkPushHead(c, caps.syncRun.name),
          i.confirmationId ? { owner: pushHeadOwner(c), id: i.confirmationId } : undefined,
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
          () => checkPushHead(c, caps.conflictsResolve.name),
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
}
