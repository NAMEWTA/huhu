import { expect, test, vi } from "vitest";
import { SessionsService } from "../src/engine/sessions.js";
import type { NativeAnswer } from "../src/engine/native-answer.js";

test.each(["lost", "open", "off", "inspect"])("S1 最后一次会话核实后才准入原生回答 %s", async (phase) => {
  const input: NativeAnswer = {
    execution: {
      vaultId: "v",
      taskId: "task",
      runId: "run",
      attempt: 1,
      dispatchId: "dispatch",
      sessionBinding: {
        machineId: "machine",
        sessionId: "session",
        nativeSessionId: "thread",
        provider: "codex",
        processGeneration: "gen",
        coreId: "core",
        coreAddress: "t2",
      },
    },
    requestId: "question",
    requestVersion: 1,
    nativeRequestId: "original",
    replyId: "reply",
    answer: "a",
  };
  const claim = vi.fn(() => true);
  const exchange = vi.fn(async (action: string) => (action === "inspect" ? "not_sent" : "accepted"));
  let open = true,
    verified = 0;
  const admit = vi.fn((actual: NativeAnswer) => actual === input && open);
  const service: SessionsService = Object.assign(Object.create(SessionsService.prototype), {
    driver: () => ({
      answerIntents: { lookup: () => null, claim },
      reconcile: () => undefined,
      answer: async () => ({ exchange, close: () => {} }),
      answerAccepted: () => true,
    }),
    nativeOwner: () => ({}),
    list: () => [{ id: "session", state: "running" }],
    verifiedTerminal: async () => {
      if (++verified === 2 && phase === "lost") open = false;
      return { terminal: { state: "running" } };
    },
  });
  const result = await service.answerNative(
    input,
    phase !== "inspect",
    new AbortController().signal,
    () => true,
    phase === "off" ? undefined : admit,
  );
  expect.soft(result).toBe(phase === "inspect" ? "not_sent" : phase === "open" ? "accepted" : "stale");
  expect(claim).toHaveBeenCalledTimes(phase === "open" ? 1 : 0);
  expect(exchange.mock.calls.map(([action]) => action)).toEqual(phase === "open" ? ["inspect", "submit"] : ["inspect"]);
  expect(admit).toHaveBeenCalledTimes(phase === "lost" || phase === "open" ? 1 : 0);
});
