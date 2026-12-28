import { defaultDashboardBoard } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { EngineClient } from "../src/engine-client/client.js";
import { dashboardSession, recoveryCapability } from "../src/home/dashboard-session.js";

function session() {
  return dashboardSession(
    new EngineClient({
      baseUrl: "http://localhost",
      vaultId: "dashboard-visit",
      host: { kind: "desktop", token: "fixture" },
    }),
  );
}

test("首页空闲返场不通知重复快照，未改动的编辑仍会退出", () => {
  const state = session();
  const notify = vi.fn();
  const unsubscribe = state.subscribe(notify);
  const empty = state.getSnapshot();
  expect(state.set(empty.generation, {})).toBe(true);
  expect(state.getSnapshot()).toBe(empty);
  expect(notify).not.toHaveBeenCalled();
  const board = defaultDashboardBoard();
  expect(state.set(empty.generation, { draft: { board, base: board, requestId: "visit" } })).toBe(true);
  expect(state.pending()).toBe(false);
  expect(state.set(empty.generation, {})).toBe(true);
  expect(state.getSnapshot()).toEqual(empty);
  expect(notify).toHaveBeenCalledTimes(2);
  unsubscribe();
});

test("失效代次和待核对写入不能被空操作确认", () => {
  const state = session();
  const { generation } = state.getSnapshot();
  state.boundary();
  expect(state.set(generation, {})).toBe(false);
  const next = state.getSnapshot();
  expect(
    state.set(next.generation, {
      write: { capability: recoveryCapability, idempotencyKey: "recover" },
      phase: "saving",
    }),
  ).toBe(true);
  state.boundary({ epoch: "session", seq: 3 });
  const sealed = state.getSnapshot();
  expect(sealed.checking).toBe(true);
  expect(state.set(sealed.generation, {})).toBe(false);
  expect(state.getSnapshot()).toBe(sealed);
  expect(state.pending()).toBe(true);
});
