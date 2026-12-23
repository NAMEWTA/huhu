import { stablePrincipal } from "@huhu/contracts";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  WebSessions,
  type AuthenticatedAccessKey,
  type WebSessionGeneration,
  type WebSessionPolicy,
} from "../src/server/web-sessions.js";

const origin = "http://127.0.0.1:4180";
const source = "192.0.2.1";
const otherSource = "192.0.2.2";
const vaultId = "vault-example";
const vaultInstance = '["vault-example","20:10","100"]';
const instances = new Set<WebSessions>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-05T09:00:00Z"));
});

afterEach(() => {
  for (const sessions of instances) sessions.close();
  instances.clear();
  vi.useRealTimers();
});

function setup(policy: Partial<WebSessionPolicy> = {}) {
  const keyA = new AbortController();
  const keyB = new AbortController();
  const tool = new AbortController();
  const keys = new Map<string, AuthenticatedAccessKey>([
    ["web-secret-a", { id: "key-a", purpose: "web", signal: keyA.signal }],
    ["web-secret-b", { id: "key-b", purpose: "web", signal: keyB.signal }],
    ["tool-secret", { id: "key-tool", purpose: "tool", signal: tool.signal }],
  ]);
  const authenticate = vi.fn((token: string) => {
    const key = keys.get(token);
    return key && !key.signal.aborted ? key : null;
  });
  const sessions = new WebSessions({
    vaultId,
    vaultInstance,
    authenticateKey: authenticate,
    policy: {
      ttlMs: 3_000,
      maxSessionsPerKey: 4,
      maxSessions: 8,
      failuresPerAddress: { attempts: 5, windowMs: 5_000 },
      failuresGlobal: { attempts: 15, windowMs: 2_000 },
      ...policy,
    },
  });
  instances.add(sessions);
  return {
    sessions,
    one: sessions.openGeneration("one"),
    revokeA: () => keyA.abort(),
    revokeB: () => keyB.abort(),
    authenticate,
  };
}

function login(listener: WebSessionGeneration, webKey = "web-secret-a", previousToken?: string) {
  const result = listener.login({ origin, webKey, previousToken, remoteAddress: source });
  if (!result.ok) throw new Error(`Expected a session, got ${result.reason}`);
  return result;
}

function inFlight(signal: AbortSignal) {
  return new Promise<string>((resolve) => signal.addEventListener("abort", () => resolve("cancelled"), { once: true }));
}

test("不同访问地址的登录分别持有各自的会话", () => {
  const { one } = setup();
  const first = login(one);
  const proxyOrigin = "https://workbench.example";
  const second = one.login({
    origin: proxyOrigin,
    webKey: "web-secret-a",
    previousToken: first.token,
    remoteAddress: source,
  });
  if (!second.ok) throw new Error("预期代理访问创建独立会话");
  expect(one.authenticate(first.token)?.origin).toBe(origin);
  expect(one.authenticate(second.token)?.origin).toBe(proxyOrigin);
  expect(first.principal.signal.aborted).toBe(false);
});

test("三份会话的主动到期、主动退出与 Key 撤销分别取消各自在途操作", async () => {
  const { one, revokeB, authenticate } = setup();
  const first = login(one);
  const firstCall = inFlight(first.principal.signal);
  vi.advanceTimersByTime(1_000);
  const second = login(one);
  const secondCall = inFlight(second.principal.signal);
  const third = login(one, "web-secret-b");
  const thirdCall = inFlight(third.principal.signal);
  const thirdCancelled = vi.fn();
  third.principal.signal.addEventListener("abort", thirdCancelled);
  expect(authenticate).toHaveBeenCalledTimes(3);
  expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(first.token).not.toBe(second.token);
  expect(one.authenticate(first.token)).toMatchObject({
    caller: `web:${first.principal.sessionId}`,
    subject: "key-a",
    vaultId,
    vaultInstance,
    generation: "one",
  });
  expect(one.authenticate(first.token)).not.toHaveProperty("token");
  expect(one.principal(first.principal.caller, first.principal.subject)).toBe(first.principal);
  expect(one.principal(first.principal.caller, third.principal.subject)).toBeNull();
  expect(one.principal("web:unknown", first.principal.subject)).toBeNull();

  vi.advanceTimersByTime(1_999);
  expect(one.authenticate(first.token)).toBe(first.principal);
  vi.advanceTimersByTime(1);
  // The pending operation is cancelled by the timer even without a subsequent request.
  expect(first.principal.signal.aborted).toBe(true);
  await expect(firstCall).resolves.toBe("cancelled");
  expect(one.authenticate(first.token)).toBeNull();
  expect(one.principal(first.principal.caller, first.principal.subject)).toBeNull();
  expect(second.principal.signal.aborted).toBe(false);
  expect(thirdCancelled).not.toHaveBeenCalled();

  expect(one.logout(second.token)).toBe(true);
  expect(one.logout(second.token)).toBe(false);
  await expect(secondCall).resolves.toBe("cancelled");
  expect(third.principal.signal.aborted).toBe(false);

  revokeB();
  await expect(thirdCall).resolves.toBe("cancelled");
  expect(one.authenticate(third.token)).toBeNull();
  expect(one.login({ origin, webKey: "web-secret-b", remoteAddress: source })).toMatchObject({
    ok: false,
    status: 401,
  });
  expect(vi.getTimerCount()).toBe(0);
});

test("同 Key 重登换 caller 保留持久主体，另一 Key 重登只替换旧 cookie 的会话", () => {
  const { one, revokeA } = setup();
  const previous = login(one);
  const sibling = login(one);
  const failed = one.login({ origin, webKey: "tool-secret", previousToken: previous.token, remoteAddress: source });
  expect(failed).toEqual({ ok: false, status: 401, reason: "invalid-key" });
  expect(one.authenticate(previous.token)).toBe(previous.principal);

  const restored = login(one, "web-secret-a", previous.token);
  expect(previous.principal.signal.aborted).toBe(true);
  expect(one.authenticate(previous.token)).toBeNull();
  expect(restored.principal.caller).not.toBe(previous.principal.caller);
  expect(stablePrincipal(restored.principal.caller, restored.principal.subject)).toEqual(
    stablePrincipal(previous.principal.caller, previous.principal.subject),
  );

  const switched = login(one, "web-secret-b", restored.token);
  expect(restored.principal.signal.aborted).toBe(true);
  expect(stablePrincipal(switched.principal.caller, switched.principal.subject)).toEqual(["web", "key-b"]);
  expect(one.authenticate(sibling.token)).toBe(sibling.principal);

  revokeA();
  expect(sibling.principal.signal.aborted).toBe(true);
  expect(switched.principal.signal.aborted).toBe(false);
  for (const stale of [previous.token, sibling.token, "invalid-cookie"]) {
    expect(login(one, "web-secret-b", stale).principal.subject).toBe("key-b");
  }
});

test("监听代次各管会话并跨代次收回同 Key 最早的一个会话", () => {
  const { sessions, one } = setup({ maxSessionsPerKey: 2 });
  const two = sessions.openGeneration("two");
  const first = login(one);
  const second = login(two, "web-secret-a", first.token);
  expect(one.authenticate(second.token)).toBeNull();
  expect(two.authenticate(first.token)).toBeNull();
  expect(two.principal(first.principal.caller, first.principal.subject)).toBeNull();
  expect(two.logout(first.token)).toBe(false);
  expect(first.principal.signal.aborted).toBe(false);

  const third = login(two);
  expect(first.principal.signal.aborted).toBe(true);
  expect(two.authenticate(second.token)).toBe(second.principal);
  const fourth = login(two, "web-secret-a", third.token);
  expect(third.principal.signal.aborted).toBe(true);
  expect(two.authenticate(second.token)).toBe(second.principal);
  expect(fourth.principal.signal.aborted).toBe(false);

  const independent = login(one, "web-secret-b");
  two.close();
  expect(two.principal(second.principal.caller, second.principal.subject)).toBeNull();
  expect(second.principal.signal.aborted).toBe(true);
  expect(fourth.principal.signal.aborted).toBe(true);
  expect(independent.principal.signal.aborted).toBe(false);
  expect(two.login({ origin, webKey: "web-secret-a", remoteAddress: source })).toEqual({
    ok: false,
    status: 503,
    reason: "generation-closed",
  });
  const rebound = sessions.openGeneration("rebound");
  const restored = login(rebound, "web-secret-a", fourth.token);
  expect(rebound.authenticate(fourth.token)).toBeNull();
  expect(rebound.authenticate(restored.token)).toBe(restored.principal);
  expect(restored.principal.generation).toBe("rebound");
  sessions.close();
  expect(independent.principal.signal.aborted).toBe(true);
  expect(restored.principal.signal.aborted).toBe(true);
  expect(() => sessions.openGeneration("after-close")).toThrow();
});

test("全局会话满时保留已有会话，分配名额释放后可重登", () => {
  const { sessions, one } = setup({ maxSessionsPerKey: 1, maxSessions: 2 });
  const two = sessions.openGeneration("two");
  const first = login(one);
  const second = login(two, "web-secret-b");
  expect(one.login({ origin, webKey: "web-secret-a", previousToken: first.token, remoteAddress: source })).toEqual({
    ok: false,
    status: 429,
    reason: "session-capacity",
  });
  expect(one.authenticate(first.token)).toBe(first.principal);
  expect(two.authenticate(second.token)).toBe(second.principal);
  two.close();
  const replacement = login(one, "web-secret-a", first.token);
  expect(first.principal.signal.aborted).toBe(true);
  expect(one.authenticate(replacement.token)).toBe(replacement.principal);
});

test("Key 真源的撤销信号跨代次取消该 Key 的所有会话", async () => {
  const { sessions, one, revokeA } = setup();
  const two = sessions.openGeneration("two");
  const first = login(one);
  const second = login(two);
  const independent = login(two, "web-secret-b");
  const calls = [first, second].map(({ principal }) => inFlight(principal.signal));

  revokeA();
  expect(first.principal.signal.aborted).toBe(true);
  expect(second.principal.signal.aborted).toBe(true);
  await expect(Promise.all(calls)).resolves.toEqual(["cancelled", "cancelled"]);
  expect(one.authenticate(first.token)).toBeNull();
  expect(two.authenticate(second.token)).toBeNull();
  expect(two.authenticate(independent.token)).toBe(independent.principal);
  expect(vi.getTimerCount()).toBe(1);
});

test("登录失败按来源和全 Vault 滚动限流，返回最后解除约束的 Retry-After", () => {
  const { sessions, one, authenticate } = setup({
    failuresPerAddress: { attempts: 2, windowMs: 5_000 },
    failuresGlobal: { attempts: 3, windowMs: 1_500 },
  });
  const two = sessions.openGeneration("two");
  const fail = { origin, webKey: "invalid-web-key", remoteAddress: source };
  expect(one.login(fail)).toMatchObject({ status: 401 });
  expect(two.login(fail)).toMatchObject({ status: 401 });
  expect(one.login({ ...fail, webKey: "web-secret-a" })).toEqual({
    ok: false,
    status: 429,
    reason: "rate-limited",
    retryAfter: 5,
  });
  expect(authenticate).toHaveBeenCalledTimes(2);

  expect(two.login({ ...fail, remoteAddress: otherSource })).toMatchObject({ status: 401 });
  expect(one.login({ origin, webKey: "web-secret-b", remoteAddress: "192.0.2.3" })).toEqual({
    ok: false,
    status: 429,
    reason: "rate-limited",
    retryAfter: 2,
  });
  expect(two.login(fail)).toEqual({ ok: false, status: 429, reason: "rate-limited", retryAfter: 5 });
  expect(authenticate).toHaveBeenCalledTimes(3);

  vi.advanceTimersByTime(1_500);
  expect(two.login({ origin, webKey: "web-secret-b", remoteAddress: otherSource })).toMatchObject({ ok: true });
  const rebound = sessions.openGeneration("rebound");
  expect(rebound.login({ ...fail, webKey: "web-secret-a" })).toEqual({
    ok: false,
    status: 429,
    reason: "rate-limited",
    retryAfter: 4,
  });
  vi.advanceTimersByTime(3_500);
  expect(login(rebound).principal.subject).toBe("key-a");
});
