import { Button, Dialog } from "@huhu/ui";
import { registerExitParticipant, type ExitParticipant } from "./state/exit-participants.js";
import type { ModuleProps } from "./contributions.js";
import { useCallback, useEffect, useRef, useState } from "react";

interface DismissalState {
  dirty: boolean;
  enabled: boolean;
  locked: boolean;
  saving: boolean;
  mounted: boolean;
}

/**
 * `locked` 表示写入尚未定论（请求在途，或失败后等待用户核对），此时不允许离场。
 * `saving` 单独标出请求仍在途：离场检查此时等待请求结束，而不是立即拒绝，
 * 否则保存期间的退出会被静默取消。
 */
export function useDraftDismissal({
  dirty,
  locked,
  saving = false,
  close,
  registerLeaveGuard,
  enabled = true,
  captureCleanApproval,
}: {
  dirty: boolean;
  enabled?: boolean;
  locked: boolean;
  saving?: boolean;
  close(): void;
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
  /** Optional owner proof for a clean global-exit approval, captured without saving or prompting. */
  captureCleanApproval?: () => (() => boolean) | null;
}) {
  const [confirming, setConfirming] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const discardAfterExit = useRef(false);
  const decision = useRef<{ promise: Promise<boolean>; resolve(value: boolean): void } | null>(null);
  const latest = useRef<DismissalState>({ dirty, enabled, locked, saving, mounted: true });
  const settling = useRef(new Set<() => void>());

  const finish = useCallback((discard: boolean) => {
    discardAfterExit.current = discard;
    setConfirming(false);
    if (discard) return;
    const pending = decision.current;
    decision.current = null;
    pending?.resolve(false);
  }, []);

  const finishExit = () => {
    if (!discardAfterExit.current) return;
    discardAfterExit.current = false;
    const pending = decision.current;
    decision.current = null;
    pending?.resolve(true);
    close();
  };

  const confirm = useCallback((): Promise<boolean> => {
    if (decision.current) return decision.current.promise;
    let resolveDecision: (value: boolean) => void = () => {};
    const promise = new Promise<boolean>((resolve) => {
      resolveDecision = resolve;
    });
    decision.current = { promise, resolve: resolveDecision };
    setConfirming(true);
    return promise;
  }, []);

  const releaseSettling = useCallback(() => {
    for (const resolve of settling.current) resolve();
  }, []);

  // 先同步最新状态，再放行等待者，让它们按落定后的状态重新判断。
  useEffect(() => {
    latest.current = { ...latest.current, dirty, enabled, locked, saving };
    if (!saving || !enabled) releaseSettling();
  }, [dirty, enabled, locked, saving, releaseSettling]);

  useEffect(() => {
    if (!enabled) return;
    // 等到在途请求结束；请求被中止时立即返回，且不留下监听。
    const settled = (signal: AbortSignal) =>
      new Promise<void>((resolve) => {
        const done = () => {
          settling.current.delete(done);
          signal.removeEventListener("abort", done);
          resolve();
        };
        settling.current.add(done);
        signal.addEventListener("abort", done, { once: true });
      });
    const guard: ExitParticipant = async (request) => {
      for (;;) {
        if (request.signal.aborted) return false;
        const state = latest.current;
        if (!state.mounted || !state.enabled) return true;
        if (state.saving) {
          await request.waitForUser(settled(request.signal));
          continue;
        }
        if (state.locked) return false;
        if (!state.dirty) {
          if (request.requireCurrent && captureCleanApproval) {
            const current = captureCleanApproval();
            if (!current) return false;
            request.requireCurrent(current);
          }
          return true;
        }
        const abort = () => finish(false);
        request.signal.addEventListener("abort", abort, { once: true });
        return request.waitForUser(confirm()).finally(() => request.signal.removeEventListener("abort", abort));
      }
    };
    const unregisterLeave = registerLeaveGuard?.(guard);
    const unregisterExit = registerExitParticipant(guard);
    return () => {
      unregisterLeave?.();
      unregisterExit();
    };
  }, [captureCleanApproval, confirm, enabled, finish, registerLeaveGuard]);

  useEffect(() => {
    latest.current.mounted = true;
    return () => {
      latest.current.mounted = false;
      releaseSettling();
      decision.current?.resolve(false);
      decision.current = null;
      discardAfterExit.current = false;
    };
  }, [releaseSettling]);

  return {
    dismiss() {
      if (locked) return;
      if (dirty) void confirm();
      else close();
    },
    confirmation: (
      <Dialog
        open={confirming}
        onClosed={finishExit}
        title="放弃未保存的更改？"
        initialFocusRef={keep}
        onClose={() => finish(false)}
        actions={
          <>
            <Button ref={keep} onClick={() => finish(false)}>
              继续编辑
            </Button>
            <Button variant="danger" onClick={() => finish(true)}>
              放弃更改
            </Button>
          </>
        }
      >
        <p>放弃后将清除当前表单中的更改。</p>
      </Dialog>
    ),
  };
}
