import { expect, test, vi } from "vitest";
import {
  checkExitParticipants,
  registerExitParticipant,
  type ExitApproval,
  type ExitRequest,
} from "../src/state/exit-participants.js";
import { registerFlusher, runFlushers } from "../src/state/flushers.js";

test("退出结算失败时保留已写入的文档和草稿计数", async () => {
  const failure = new Error("fixture save failed");
  const release = [
    registerFlusher(async () => "file"),
    registerFlusher(async () => "draft"),
    registerFlusher(async () => {
      throw failure;
    }),
  ];
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await expect(runFlushers()).resolves.toEqual({ files: 1, drafts: 1, failed: true });
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ errors: [failure] }));
  } finally {
    for (const unregister of release) unregister();
    log.mockRestore();
  }
});

function request(signal = new AbortController().signal): ExitRequest {
  return { signal, waitForUser: (decision) => decision };
}

function pendingChoice() {
  let decide!: (leave: boolean) => void;
  const promise = new Promise<boolean>((resolve) => {
    decide = resolve;
  });
  return { promise, decide };
}

test("离场按登记顺序等待当前决定，继续编辑会停止其余检查", async () => {
  const choice = pendingChoice();
  const delayed = vi.fn((exit: ExitRequest) => exit.waitForUser(choice.promise));
  const next = vi.fn(() => true);
  const unregisterFirst = registerExitParticipant(delayed);
  const unregisterNext = registerExitParticipant(next);
  try {
    const pending = checkExitParticipants(request());
    expect(delayed).toHaveBeenCalledOnce();
    expect(next).not.toHaveBeenCalled();
    choice.decide(false);
    await expect(pending).resolves.toBe(false);
    expect(next).not.toHaveBeenCalled();

    unregisterFirst();
    await expect(checkExitParticipants(request())).resolves.toBe(true);
    expect(next).toHaveBeenCalledOnce();
  } finally {
    unregisterFirst();
    unregisterNext();
  }
});

test("取消后的迟到许可无法放行，业务失败也会传回宿主", async () => {
  const choice = pendingChoice();
  const unregister = registerExitParticipant(() => choice.promise);
  try {
    const controller = new AbortController();
    const pending = checkExitParticipants(request(controller.signal));
    controller.abort();
    choice.decide(true);
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  } finally {
    unregister();
  }
  const failure = new Error("保存布局失败");
  const unregisterFailure = registerExitParticipant(() => {
    throw failure;
  });
  try {
    await expect(checkExitParticipants(request())).rejects.toBe(failure);
  } finally {
    unregisterFailure();
  }
});

test("等待中登记的新参与者也可要求留在当前窗口", async () => {
  const choice = pendingChoice();
  const unregister = registerExitParticipant(() => choice.promise);
  const pending = checkExitParticipants(request());
  const added = vi.fn(() => false);
  const unregisterAdded = registerExitParticipant(added);
  try {
    choice.decide(true);
    await expect(pending).resolves.toBe(false);
    expect(added).toHaveBeenCalledOnce();
  } finally {
    unregister();
    unregisterAdded();
  }
});

test("全局离场在后续真实参与者等待后复核先前批准，不重复执行保存", async () => {
  const choice = pendingChoice();
  const reached = pendingChoice();
  let revision = 1;
  const first = vi.fn((exit: ExitRequest) => {
    const saved = revision;
    exit.requireCurrent?.(() => revision === saved);
    return true;
  });
  const next = vi.fn((exit: ExitRequest) => {
    reached.decide(true);
    return exit.waitForUser(choice.promise);
  });
  const unregisterFirst = registerExitParticipant(first);
  const unregisterNext = registerExitParticipant(next);
  const approval = vi.fn();
  try {
    const pending = checkExitParticipants(request(), approval);
    await reached.promise;
    revision++;
    choice.decide(true);
    await expect(pending).resolves.toBe(false);
    expect(first).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledOnce();
    expect(approval).not.toHaveBeenCalled();
  } finally {
    unregisterFirst();
    unregisterNext();
  }
});

test("原全局许可只读且在真实flusher等待期间变更后不能交给宿主", async () => {
  const choice = pendingChoice();
  const reached = pendingChoice();
  let ready = true;
  const saved = vi.fn((exit: ExitRequest) => {
    exit.requireCurrent?.(() => ready);
    return true;
  });
  const unregister = registerExitParticipant(saved);
  const removeFlusher = registerFlusher(async () => {
    reached.decide(true);
    await choice.promise;
    return "file";
  });
  let permit: ExitApproval | undefined;
  try {
    await expect(
      checkExitParticipants(request(), (approved) => {
        permit = approved;
      }),
    ).resolves.toBe(true);
    expect(permit?.current()).toBe(true);
    const flushing = runFlushers();
    await reached.promise;
    ready = false;
    choice.decide(true);
    expect(await flushing).toEqual({ files: 1, drafts: 0 });
    expect(permit?.current()).toBe(false);
    ready = true;
    // Even without a new registration, a previously observed invalid approval
    // never becomes a fresh authorization by itself.
    expect(permit?.current()).toBe(false);
    expect(saved).toHaveBeenCalledOnce();
  } finally {
    removeFlusher();
    unregister();
  }
});

test("离场中重新登记同回调不会重放，批准后新参与者或取消均使许可失效", async () => {
  const wait = pendingChoice();
  const reached = pendingChoice();
  const first = vi.fn(() => true);
  const old = registerExitParticipant(first);
  const other = registerExitParticipant(async (exit) => {
    reached.decide(true);
    return exit.waitForUser(wait.promise);
  });
  let replaced: (() => void) | undefined;
  try {
    const pending = checkExitParticipants(request());
    await reached.promise;
    old();
    replaced = registerExitParticipant(first);
    wait.decide(true);
    await expect(pending).resolves.toBe(false);
    expect(first).toHaveBeenCalledOnce();
  } finally {
    replaced?.();
    old();
    other();
  }
  const controller = new AbortController();
  let permit: ExitApproval | undefined;
  const initial = vi.fn(() => true);
  const release = registerExitParticipant(initial);
  try {
    await expect(
      checkExitParticipants(request(controller.signal), (approved) => {
        permit = approved;
      }),
    ).resolves.toBe(true);
    expect(permit?.current()).toBe(true);
    const added = vi.fn(() => false);
    const remove = registerExitParticipant(added);
    try {
      expect(permit?.current()).toBe(false);
      expect(added).not.toHaveBeenCalled();
    } finally {
      remove();
    }
    // Once rejected, this attempt is never revived just because a new
    // participant disappears; the user can request a fresh check.
    expect(permit?.current()).toBe(false);
    controller.abort();
    expect(permit?.current()).toBe(false);
    expect(initial).toHaveBeenCalledOnce();
  } finally {
    release();
  }
});
