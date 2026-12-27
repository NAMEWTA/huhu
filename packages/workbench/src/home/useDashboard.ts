import {
  DashboardBoardSchema,
  DashboardViewSchema,
  type DashboardBoard,
  type DashboardRecoveryIntent,
  type DashboardRecoveryPreview,
  type DashboardRecoveryResult,
  type DashboardView,
} from "@huhu/contracts";
import { useSyncExternalStore, useCallback, useEffect, useRef, useState, useLayoutEffect } from "react";
import type { ModuleProps } from "../contributions.js";
import type { StoreApi } from "zustand/vanilla";
import { browserSessionLifetime, CapabilityError, createRequestId } from "../engine-client/client.js";
import { queryKey } from "../engine-client/query.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { host } from "../settings/host.js";
import { registerExitParticipant, type ExitRequest } from "../state/exit-participants.js";
import { registerModuleLeaveGuard, type UiState } from "../state/ui-store.js";

import {
  capability,
  updateCapability,
  recoveryCapability,
  editable,
  matchLayout,
  dashboardSession,
  dashboardAccess,
  retainDraft,
  saveMode,
  type ModeProvider,
  uncertain,
  withOperation,
  readReceipt,
  type WriteCheck,
} from "./dashboard-session.js";
interface LeaveChoice {
  request: ExitRequest;
  finish(allowed: boolean): void;
}

interface Notice {
  text: string;
  action?: "compare" | "verify";
  error?: boolean;
}

interface Recovery {
  intent: DashboardRecoveryIntent;
  preview: DashboardRecoveryPreview;
}

export function useDashboard(
  ui: StoreApi<UiState>,
  registerProtection?: ModuleProps["registerProtection"],
  modeProvider?: ModeProvider,
  canCommit?: (board: DashboardBoard) => boolean,
) {
  const engine = useEngine();
  const qc = useQueryClient();
  const session = dashboardSession(engine);
  const edit = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const { draft, generation, phase, checking, write } = edit;
  const snapshot = useCapability<DashboardView>(capability, {}, { enabled: !checking });
  const [message, setNotice] = useState<Notice>();
  const [latest, setLatest] = useState<DashboardView>();
  const [recovery, setRecovery] = useState<Recovery>();
  const [leaving, setLeaving] = useState<LeaveChoice>();
  const [busy, setBusy] = useState(false);
  const pending = useRef<LeaveChoice | undefined>(undefined);
  const inFlight = useRef<Promise<boolean> | undefined>(undefined);
  const mounted = useRef(false);
  const writable = !snapshot.isError && snapshot.data?.writable === true && snapshot.data.vaultId === engine.vaultId;
  const controls = useRef({ save, cancel, writable, modeProvider });
  useLayoutEffect(() => {
    controls.current = { save, cancel, writable, modeProvider };
  });
  const isCurrent = () => mounted.current && session.getSnapshot().generation === generation;
  const live = session.getSnapshot;
  const set = (edit: Parameters<typeof session.set>[1]) => isCurrent() && session.set(generation, edit);
  const access = dashboardAccess(edit, busy, writable, modeProvider);
  const saveBlock = access.unauthorized
    ? "暂时无法确认布局写入权限或原提交方式。草稿仍在，请恢复权限后重试。"
    : phase === "conflict"
      ? "其他会话已保存新版本。你的草稿仍在。请先对照最新版本。"
      : undefined;
  const notice: Notice | undefined = checking
    ? { text: "当前会话、权限和布局原件仍需核实。若暂时无法读取，请稍后重试。", action: "verify" }
    : phase === "verify"
      ? {
          text: message?.action === "verify" ? message.text : "无法确认写入结果。请先核对已提交布局。",
          action: "verify",
          error: true,
        }
      : saveBlock
        ? { text: saveBlock, ...(phase === "conflict" && writable && { action: "compare" as const }), error: true }
        : message;

  useLayoutEffect(() => {
    mounted.current = true;
    setBusy(false);
    setRecovery(undefined);
    setLatest(undefined);
    setNotice(undefined);
    setLeaving(undefined);
    return () => {
      mounted.current = false;
      pending.current?.finish(false);
      inFlight.current = undefined;
    };
  }, [qc, generation]);

  const leave = useCallback(
    (request: ExitRequest): boolean | Promise<boolean> => {
      const { draft: current, checking, write, phase, generation: owner } = live();
      const approve = (allowed: boolean) => {
        if (!allowed) return false;
        // An approved clean/saved layout can become dirty while another exit
        // participant waits. Only recheck this exact live session, never re-run
        // its save, cancel, confirmation or receipt lookup.
        if (!request.requireCurrent) return true;
        const lifetime = browserSessionLifetime(engine.endpoint)?.signal;
        const eligible = () =>
          !request.signal.aborted &&
          mounted.current &&
          live().generation === owner &&
          !lifetime?.aborted &&
          !pending.current &&
          !inFlight.current &&
          !session.pending();
        if (!eligible()) return false;
        request.requireCurrent(eligible);
        return true;
      };
      if (pending.current || checking || request.signal.aborted) return false;
      if (inFlight.current) return request.waitForUser(inFlight.current).then(approve);
      if (write && phase !== "retry") return false;
      if (!current || matchLayout(current.base, current.board)) return approve(true);
      const decision = new Promise<boolean>((resolve) => {
        const abort = () => choice.finish(false);
        const choice: LeaveChoice = {
          request,
          finish(allowed) {
            request.signal.removeEventListener("abort", abort);
            if (pending.current === choice) {
              pending.current = undefined;
              if (mounted.current) setLeaving(undefined);
            }
            resolve(allowed);
          },
        };
        pending.current = choice;
        setLeaving(choice);
        request.signal.addEventListener("abort", abort, { once: true });
      });
      return request.waitForUser(decision).then(approve);
    },
    [engine, live, session],
  );

  useEffect(() => {
    const offExit = registerExitParticipant(leave);
    const offNavigation = registerModuleLeaveGuard(ui, "home", leave);
    return () => {
      offExit();
      offNavigation();
    };
  }, [leave, ui]);
  useLayoutEffect(
    () =>
      registerProtection?.({
        isProtected: () => !!inFlight.current || session.pending() || !!live().draft,
        version: () => live().write?.idempotencyKey ?? live().draft?.requestId,
        save: () => controls.current.save(),
        discard: () => controls.current.cancel(),
      }),
    [registerProtection, session, generation, qc],
  );

  function start() {
    if (!controls.current.writable || !snapshot.data || live().draft || live().write || live().checking || busy) return;
    const board = snapshot.data.board;
    if (set({ draft: { base: board, board, requestId: createRequestId() } })) setNotice(undefined);
  }
  function update(board: DashboardBoard) {
    const { draft: current, write, phase } = live();
    if (!current || !controls.current.writable || inFlight.current || write) return;
    const draft = { ...current, board, requestId: createRequestId() };
    if (set(retainDraft(draft, phase === "conflict"))) setNotice(undefined);
  }
  function cancel() {
    const { write, phase } = live();
    if (inFlight.current || (write && phase !== "retry") || !set({})) return false;
    setNotice(undefined);
    setLatest(undefined);
    return true;
  }
  const visit = useRef(0);
  function captureVisit() {
    const entered = visit.current;
    return () => isCurrent() && entered === visit.current && ui.getState().activeModule === "home";
  }
  function resetVisit() {
    if (session.pending() || pending.current || !cancel()) return false;
    visit.current++;
    setBusy(false);
    setRecovery(undefined);
    return true;
  }
  async function wrote(view: DashboardView, keyId: string, text = "布局已保存。") {
    const current = () => isCurrent() && live().write?.idempotencyKey === keyId;
    if (!current()) return false;
    if (view.vaultId !== engine.vaultId) throw new Error("布局回执不属于当前 Vault");
    const key = queryKey(engine.vaultId, capability);
    await qc.cancelQueries({ queryKey: key, exact: true });
    if (!current()) return false;
    qc.setQueryData(key, view);
    if (!current() || !set({})) return false;
    setLatest(undefined);
    setNotice({ text });
    return true;
  }

  function blockedByHabit(board: DashboardBoard) {
    if (!canCommit || canCommit(board)) return false;
    setNotice({ text: "请先处理习惯卡中的未完成操作。可取消编辑后返回习惯卡。", error: true });
    return true;
  }

  function save(): Promise<boolean> {
    if (inFlight.current) return inFlight.current;
    const { draft: current, write, phase, checking } = live();
    if (!isCurrent() || checking || phase === "conflict" || (write && phase !== "retry")) return Promise.resolve(false);
    if (!current) return Promise.resolve(true);
    if (matchLayout(current.base, current.board)) return Promise.resolve(cancel());
    const supported = saveMode(controls.current.modeProvider, write);
    if (!controls.current.writable || !supported) return Promise.resolve(false);
    if (blockedByHabit(current.board)) return Promise.resolve(false);
    const key = current.requestId;
    const submission: WriteCheck = write ?? {
      capability: updateCapability,
      idempotencyKey: key,
      ...(supported === "durable" ? { intentKey: key } : {}),
      input: { ...editable(current.board), baseRevision: current.base.revision },
    };
    if (submission.capability !== updateCapability || !set({ draft: current, write: submission, phase: "saving" }))
      return Promise.resolve(false);
    setBusy(true);
    setNotice({ text: "正在保存布局…" });
    const operation = engine
      .call<DashboardView>(updateCapability, submission.input, {
        write: true,
        idempotencyKey: key,
        ...(submission.intentKey ? { intentKey: submission.intentKey } : {}),
      })
      .then((view) => wrote(view, key))
      .catch((error: unknown) => {
        if (!isCurrent() || live().write !== submission) return false;
        if (uncertain(error)) {
          set({ draft: current, write: withOperation(submission, error), phase: "verify" });
          setNotice({ text: "无法确认保存结果。请先核对已提交布局。", action: "verify", error: true });
        } else if (error instanceof CapabilityError) {
          set({ draft: current, ...(error.code === "VERSION_CONFLICT" ? { phase: "conflict" as const } : {}) });
          setNotice({ text: `布局保存失败。草稿仍在。 ${error.message}`, error: true });
        }
        return false;
      })
      .finally(() => {
        if (isCurrent() && inFlight.current === operation) {
          inFlight.current = undefined;
          setBusy(false);
        }
      });
    inFlight.current = operation;
    return operation;
  }

  async function checkLatest() {
    if (busy || !isCurrent() || live().write !== write || live().draft !== draft) return;
    if (checking) return session.resume(engine, qc);
    if (!draft && !write) return;
    setBusy(true);
    try {
      const outstanding =
        write &&
        (await readReceipt(engine, write, (operationId) => {
          if (isCurrent() && live().write === write)
            set({ ...(draft && { draft }), write: { ...write, operationId }, phase: "verify" });
        }));
      if (!isCurrent()) return;
      const view = DashboardViewSchema.parse(await engine.call(capability));
      if (!isCurrent()) return;
      if (view.vaultId !== engine.vaultId || !view.writable || !["stored", "default"].includes(view.source))
        throw new Error("布局原件不可读");
      const retained = retainDraft(draft, view.board.revision !== draft?.base.revision);
      if (write && outstanding) {
        await wrote(
          view,
          write.idempotencyKey,
          view.board.revision === outstanding.board.revision
            ? "已核对原操作，布局已保存。"
            : "原操作已完成。当前显示之后更新的布局。",
        );
      } else if (write && outstanding === null) {
        set(retained);
        setNotice({ text: "原操作已失败，请核对当前布局。", error: true });
      } else if (write?.capability === recoveryCapability) {
        qc.setQueryData(queryKey(engine.vaultId, capability), view);
        set(retained);
        setNotice({ text: "已读取当前布局，无法确认是否由这次恢复写入。" });
      } else if (write && draft && view.board.revision === draft.base.revision) {
        if (write.intentKey) {
          const names = await engine.capabilities(new AbortController().signal);
          if (!isCurrent()) return;
          if (!names.some((def) => def.name === updateCapability) || engine.dashboardIntentSupported() !== true)
            throw new Error("无法确认原提交方式");
        }
        set({ draft, write, phase: "retry" });
        setNotice({ text: "当前尚未观察到提交。再次保存将沿用原提交标识。", error: true });
      } else if (write && draft && !write.intentKey && matchLayout(view.board, draft.board)) {
        await wrote(view, write.idempotencyKey, "已读取当前布局，内容与草稿一致。");
      } else {
        setLatest(view);
      }
    } catch {
      if (isCurrent())
        setNotice({
          text: "未能核实原操作或读取已提交布局，请稍后重试。",
          action: write ? "verify" : "compare",
          error: true,
        });
    } finally {
      if (isCurrent()) setBusy(false);
    }
  }

  function resolveCompare(useLatest: boolean) {
    if (!latest || !draft || !controls.current.writable || (!useLatest && live().write) || !isCurrent()) return;
    qc.setQueryData(queryKey(engine.vaultId, capability), latest);
    set(useLatest ? {} : { draft: { ...draft, base: latest.board, requestId: createRequestId() } });
    setLatest(undefined);
    setNotice(undefined);
  }

  async function previewRecovery(intent: DashboardRecoveryIntent) {
    const sameVisit = captureVisit();
    if (access.locked || (live().draft && intent.action !== "restore") || inFlight.current) return;
    setBusy(true);
    setNotice(undefined);
    try {
      const preview = await engine.call<DashboardRecoveryPreview>("home.dashboard.recovery.preview", intent);
      if (sameVisit() && preview.confirmation.vaultId === engine.vaultId) setRecovery({ intent, preview });
    } catch (error) {
      if (sameVisit())
        setNotice({ text: error instanceof CapabilityError ? error.message : "无法读取布局恢复预览。", error: true });
    } finally {
      if (sameVisit()) setBusy(false);
    }
  }

  async function previewBackup(file: File) {
    const sameVisit = captureVisit();
    if (file.size > 8 * 1024 * 1024) {
      setNotice({ text: "布局备份超过 8 MiB。", error: true });
      return;
    }
    let backup: DashboardBoard;
    try {
      backup = DashboardBoardSchema.parse(JSON.parse(await file.text()));
    } catch {
      if (sameVisit()) setNotice({ text: "所选文件不是可读取的当前格式布局备份。", error: true });
      return;
    }
    if (sameVisit()) await previewRecovery({ action: "restore", backup });
  }

  async function saveBackup() {
    const sameVisit = captureVisit();
    if (access.locked || inFlight.current) return;
    setBusy(true);
    try {
      const committed = await engine.call<DashboardView>(capability);
      if (!sameVisit() || committed.vaultId !== engine.vaultId) return;
      if (committed.source !== "stored") {
        setNotice({ text: "当前没有可备份的已保存布局。", error: true });
        return;
      }
      const name = "HUHU-布局.json";
      const body = JSON.stringify(committed.board) + "\n";
      const desktop = host();
      if (desktop?.saveTextFile) {
        if (!(await desktop.saveTextFile(name, body))) return;
      } else {
        const link = document.createElement("a");
        link.download = name;
        const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
      }
      if (sameVisit()) setNotice({ text: "已导出保存的布局。" });
    } catch {
      if (sameVisit()) setNotice({ text: "无法导出布局备份。", error: true });
    } finally {
      if (sameVisit()) setBusy(false);
    }
  }

  function closeRecovery() {
    if (!inFlight.current) setRecovery(undefined);
  }

  function confirmRecovery() {
    if (
      access.locked ||
      !recovery?.preview.writable ||
      (live().draft && !controls.current.writable) ||
      inFlight.current ||
      (live().draft && recovery.intent.action !== "restore")
    )
      return;
    const { intent, preview } = recovery;
    if (blockedByHabit(preview.board)) {
      setRecovery(undefined);
      return;
    }
    const key = createRequestId();
    const check: WriteCheck = { capability: recoveryCapability, idempotencyKey: key };
    const kept = retainDraft(draft, phase === "conflict");
    if (!set({ ...kept, write: check, phase: "saving" })) return;
    setBusy(true);
    const operation = engine
      .call<DashboardRecoveryResult>(
        "home.dashboard.recovery.commit",
        { intent, confirmation: preview.confirmation },
        { write: true, idempotencyKey: key },
      )
      .then(({ view, preservedPath }) =>
        wrote(view, key, preservedPath ? `布局已恢复。原件保存在 ${preservedPath}。` : "布局已恢复。"),
      )
      .catch(async (error: unknown) => {
        if (!isCurrent() || live().write !== check) return false;
        if (uncertain(error)) {
          set({ ...kept, write: withOperation(check, error), phase: "verify" });
          setNotice({ text: "无法确认恢复结果。请先核对已提交布局。", action: "verify", error: true });
        } else if (error instanceof CapabilityError) {
          set(kept);
          setNotice({
            text: error.code === "VERSION_CONFLICT" ? "布局已变化。请重新预览后再恢复。" : error.message,
            error: true,
          });
          await snapshot.refetch();
        }
        return false;
      })
      .finally(() => {
        if (isCurrent() && inFlight.current === operation) {
          inFlight.current = undefined;
          setRecovery(undefined);
          setBusy(false);
        }
      });
    inFlight.current = operation;
  }

  async function chooseLeave(choice: "stay" | "discard" | "save") {
    const decision = pending.current;
    if (!decision || busy) return;
    const allowed = (choice === "discard" && cancel()) || (choice === "save" && (await save()));
    decision.finish(allowed && !decision.request.signal.aborted);
  }

  return {
    snapshot,
    ...access,
    writable,
    saveBlock,
    resetVisit,
    draft,
    notice,
    latest,
    recovery,
    leaving,
    busy,
    start,
    update,
    cancel,
    save,
    checkLatest,
    resolveCompare,
    closeCompare: () => setLatest(undefined),
    previewRecovery,
    previewBackup,
    saveBackup,
    closeRecovery,
    confirmRecovery,
    chooseLeave,
  };
}
