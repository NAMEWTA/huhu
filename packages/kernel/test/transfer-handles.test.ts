import { test, expect, vi, afterEach } from "vitest";
import { TransferHandles } from "../src/server/transfer-handles.js";
afterEach(() => {
  vi.useRealTimers();
});
test("满额只回收过期未领取或终态句柄，实际传输持续占用直到结束", () => {
  vi.useFakeTimers();
  const handles = new TransferHandles("v", 1000, 2);
  const controller = new AbortController();
  const session = {
    caller: "web:test",
    subject: "A",
    sessionId: "test",
    vaultId: "vault",
    vaultInstance: "v",
    generation: "1",
    origin: "https://test",
    createdAt: 0,
    expiresAt: Date.now() + 100000,
    signal: controller.signal,
  } as const;
  const issue = () => handles.issue({ direction: "upload", session, maxBytes: 100, complete: async () => ({}) });
  const a = issue(),
    b = issue();
  const busy = () =>
    expect(issue).toThrow(
      expect.objectContaining({
        code: "INTERNAL",
        retryable: true,
        details: expect.objectContaining({ reason: "transfer-capacity", outcome: "rejected" }),
      }),
    );
  busy();
  const claim = handles.claim(a, "upload", session)!;
  expect(claim).toBeDefined();
  expect(handles.claim(a, "upload", session)).toBeUndefined();
  busy();
  vi.setSystemTime(Date.now() + 1001);
  const c = issue();
  expect(handles.claim(b, "upload", session)).toBeUndefined();
  busy();
  expect(claim.signal.aborted).toBe(false);
  claim.retire();
  claim.retire();
  expect(issue()).toBeTypeOf("string");
  expect(handles.claim(c, "upload", session)).toBeDefined();
  controller.abort();
  expect(vi.getTimerCount()).toBe(0);
});
