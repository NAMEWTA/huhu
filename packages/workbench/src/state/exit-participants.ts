import { currentVaultExitScope } from "./flushers.js";

export interface ExitRequest {
  signal: AbortSignal;
  reason?: "window" | "navigation" | "vault";
  /**
   * Present only for a module departure. Recheck the guard's approval before admission
   * and commit; notify once only after that departure actually succeeds.
   */
  onNavigationCommitted?(current: () => boolean, notify: () => void): void;
  /** Register a pure, synchronous check of this global-exit approval. Never save or prompt here. */
  requireCurrent?(current: () => boolean): void;
  /** 在等待用户处理已显示的提示时，通知宿主延长检查。 */
  waitForUser<T>(decision: Promise<T>): Promise<T>;
}

export type ExitParticipant = (request: ExitRequest) => boolean | Promise<boolean>;

export interface ExitApproval {
  /** The exact completed check is still eligible; no participant is invoked again. */
  current(): boolean;
}

const participants = new Map<ExitParticipant, symbol>();

export function localExitRequest(reason: "navigation" | "vault"): ExitRequest {
  return { reason, signal: new AbortController().signal, waitForUser: (decision) => decision };
}

/** 看板等持有页面草稿的模块登记在此，文档保存仍由 flusher 负责。 */
export function registerExitParticipant(participant: ExitParticipant): () => void {
  const registration = Symbol();
  participants.set(participant, registration);
  return () => {
    if (participants.get(participant) === registration) participants.delete(participant);
  };
}

/** 按登记顺序取得许可，同一窗口一次仅显示一项离场提示。 */
export async function checkExitParticipants(
  request: ExitRequest,
  onApproval?: (approval: ExitApproval) => void,
): Promise<boolean> {
  const scopeCurrent = currentVaultExitScope();
  const approved = new Map<ExitParticipant, { registration: symbol; checks: Array<() => boolean> }>();
  // Live iteration still includes participants registered during an earlier wait.
  // A re-registration of the same callback is a new owner, not permission to replay an old save.
  for (const [participant, registration] of participants) {
    request.signal.throwIfAborted();
    if (!scopeCurrent()) return false;
    const previous = approved.get(participant);
    if (previous) {
      if (previous.registration !== registration) return false;
      continue;
    }
    const checks: Array<() => boolean> = [];
    let collecting = true;
    try {
      const scoped: ExitRequest = {
        ...request,
        requireCurrent(check) {
          if (collecting) checks.push(check);
        },
      };
      if (!(await participant(scoped))) return false;
    } finally {
      collecting = false;
    }
    approved.set(participant, { registration, checks });
  }
  request.signal.throwIfAborted();
  if (!scopeCurrent()) return false;

  let invalidated = false;
  const approval: ExitApproval = {
    current() {
      if (invalidated) return false;
      try {
        const valid =
          !request.signal.aborted &&
          scopeCurrent() &&
          [...participants].every(
            ([participant, registration]) => approved.get(participant)?.registration === registration,
          ) &&
          [...approved.values()].every(({ checks }) => checks.every((check) => check()));
        if (!valid) invalidated = true;
        return valid;
      } catch {
        // A lost scope/owner cannot be a positive exit permission.
        invalidated = true;
        return false;
      }
    },
  };
  if (!approval.current()) return false;
  onApproval?.(approval);
  return true;
}
