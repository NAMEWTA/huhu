// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Awareness } from "y-protocols/awareness";
import { Doc } from "yjs";
import { getAwarenessHeartbeat } from "../src/vendor/open-knowledge/app/src/editor/awareness-heartbeat-runtime.js";

const docs: Doc[] = [];
const heartbeat = getAwarenessHeartbeat();

function local() {
  const doc = new Doc();
  docs.push(doc);
  const awareness = new Awareness(doc);
  awareness.setLocalState({ mode: "wysiwyg", cursor: { anchor: 4, head: 7 } });
  heartbeat.start();
  heartbeat.setAwareness(awareness);
  return awareness;
}

function clock(a: Awareness) {
  return a.meta.get(a.clientID)!.clock;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(100_000);
});

afterEach(() => {
  heartbeat.stop();
  for (const doc of docs.splice(0)) doc.destroy();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("本地光标沿用 Awareness 的续期，不另启在线协作 Worker", () => {
  const worker = vi.fn();
  class PresenceWorker {
    constructor() {
      worker();
    }
    postMessage() {}
    terminate() {}
  }
  vi.stubGlobal("Worker", PresenceWorker);
  const a = local();
  const initial = clock(a);
  const state = a.getLocalState();
  const changes = vi.fn();
  a.on("change", changes);
  vi.advanceTimersByTime(15_000);
  expect(clock(a)).toBe(initial + 1);
  expect(a.getLocalState()).toEqual(state);
  expect(changes).not.toHaveBeenCalled();
  expect(worker).not.toHaveBeenCalled();
});

test("冻结后只在可见时补一次续期，保留原状态并尊重空状态", () => {
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  const a = local();
  const initial = clock(a);
  const state = a.getLocalState();
  // Move wall time without firing periodic timers, as when a tab was frozen.
  vi.setSystemTime(120_000);
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("focus"));
  expect(clock(a)).toBe(initial);
  visibility.mockReturnValue("visible");
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pageshow"));
  window.dispatchEvent(new Event("focus"));
  expect(clock(a)).toBe(initial + 1);
  expect(a.getLocalState()).toEqual(state);
  a.setLocalState(null);
  const cleared = clock(a);
  vi.setSystemTime(140_000);
  window.dispatchEvent(new Event("pageshow"));
  expect(clock(a)).toBe(cleared);
  expect(a.getLocalState()).toBeNull();
});

test("旧文档解绑不影响新文档，当前解绑移除监听，再挂载能恢复", () => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  const old = local();
  const current = local();
  const first = clock(old);
  const second = clock(current);
  heartbeat.clearAwareness(old);
  vi.setSystemTime(120_000);
  window.dispatchEvent(new Event("pageshow"));
  expect(clock(old)).toBe(first);
  expect(clock(current)).toBe(second + 1);
  const renew = vi.spyOn(heartbeat, "renewIfStale");
  heartbeat.clearAwareness(current);
  vi.setSystemTime(140_000);
  for (const name of ["pageshow", "focus"]) window.dispatchEvent(new Event(name));
  document.dispatchEvent(new Event("visibilitychange"));
  expect(renew).not.toHaveBeenCalled();
  heartbeat.start();
  heartbeat.setAwareness(current);
  window.dispatchEvent(new Event("focus"));
  expect(renew).toHaveBeenCalledTimes(1);
  expect(clock(current)).toBe(second + 2);
});
