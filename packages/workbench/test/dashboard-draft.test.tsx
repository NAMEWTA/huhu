// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { defaultDashboardBoard, type DashboardBoard, type DashboardView } from "@huhu/contracts";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createUiStore } from "../src/index.js";

const fixture = vi.hoisted(() => ({
  call: vi.fn(),
  view: undefined as DashboardView | undefined,
  setQueryData: vi.fn(),
}));
vi.mock("../src/engine-client/react.js", () => ({
  useEngine: () => ({ call: fixture.call, vaultId: "vault-1", endpoint: { token: "token" } }),
  useQueryClient: () => ({ cancelQueries: async () => undefined, setQueryData: fixture.setQueryData }),
  useCapability: () => ({ data: fixture.view, isError: false, refetch: vi.fn() }),
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const { CapabilityError } = await import("../src/engine-client/client.js");
const { reorderPlacements } = await import("../src/home/dashboard-layout.js");
const { useDashboard } = await import("../src/home/useDashboard.js");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let api!: ReturnType<typeof useDashboard>;
const ui = createUiStore({ activeModule: "home", openTabs: ["home"] });

function Probe() {
  api = useDashboard(ui);
  return null;
}

const view = (board: DashboardBoard): DashboardView => ({ vaultId: "vault-1", board, writable: true, source: "stored" });
const ids = (board: DashboardBoard) => board.layout.map((item) => item.instanceId);
const original = defaultDashboardBoard();
const reorder = (board: DashboardBoard, next: string[]): DashboardBoard => ({ ...board, layout: reorderPlacements(board.layout, next)! });
// A single-column drag or key press proposes this order and the dashboard packs it into the draft.
const moved = ["default-metrics", "default-notes", "default-tasks", "default-focus"];
const movedAgain = ["default-focus", "default-metrics", "default-notes", "default-tasks"];

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fixture.call.mockReset();
  fixture.setQueryData.mockReset();
  fixture.view = view(original);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<Probe />));
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test("取消编辑恢复初始顺序，再次进入编辑从已保存布局开始", async () => {
  await act(async () => api.start());
  await act(async () => api.update(reorder(api.draft!.board, moved)));
  expect(api.dirty).toBe(true);
  expect(ids(api.draft!.board)).toEqual(moved);

  await act(async () => api.cancel());
  expect(api.draft).toBeUndefined();
  expect(fixture.call).not.toHaveBeenCalled();

  await act(async () => api.start());
  expect(ids(api.draft!.board)).toEqual(ids(original));
  expect(api.dirty).toBe(false);
});

test("保存失败保留当前草稿并提示可重试；重试只提交当前草稿，同一份草稿沿用同一次写入标识", async () => {
  await act(async () => api.start());
  await act(async () => api.update(reorder(api.draft!.board, moved)));
  fixture.call.mockRejectedValueOnce(new CapabilityError("VALIDATION", "磁盘暂时不可写"));
  await act(async () => void (await api.save()));
  expect(api.draft).toBeDefined();
  expect(ids(api.draft!.board)).toEqual(moved);
  expect(api.notice).toMatchObject({ error: true });
  expect(api.notice?.text).toContain("草稿仍在");
  expect(fixture.setQueryData).not.toHaveBeenCalled();

  // Retry the unchanged draft: same layout, same idempotency key, nothing else is submitted.
  fixture.call.mockRejectedValueOnce(new CapabilityError("VALIDATION", "磁盘暂时不可写"));
  await act(async () => void (await api.save()));
  const [first, second] = fixture.call.mock.calls;
  expect(second?.[1]).toEqual(first?.[1]);
  expect(second?.[2]).toEqual(first?.[2]);

  // Edit again after the failure, then retry: only the current draft goes out, under a fresh key.
  await act(async () => api.update(reorder(api.draft!.board, movedAgain)));
  const saved = { ...reorder(original, movedAgain), revision: "1" };
  fixture.call.mockResolvedValueOnce(view(saved));
  await act(async () => void (await api.save()));
  const third = fixture.call.mock.calls[2]!;
  expect(third[0]).toBe("home.dashboard.update");
  expect(ids({ ...original, layout: third[1].layout })).toEqual(movedAgain);
  expect(third[1].baseRevision).toBe(original.revision);
  expect(third[2].idempotencyKey).not.toBe(first?.[2].idempotencyKey);
  expect(fixture.call).toHaveBeenCalledTimes(3);
  expect(api.draft).toBeUndefined();
  expect(api.notice?.text).toBe("布局已保存。");
  expect(fixture.setQueryData).toHaveBeenCalledWith(expect.anything(), view(saved));
});

test("保存成功后重开编辑，按实例 ID 读回相同顺序与位置", async () => {
  await act(async () => api.start());
  await act(async () => api.update(reorder(api.draft!.board, moved)));
  const saved = { ...reorder(original, moved), revision: "1" };
  fixture.call.mockResolvedValueOnce(view(saved));
  await act(async () => void (await api.save()));
  expect(api.draft).toBeUndefined();

  // The query cache now holds the committed view, which is what the next edit session starts from.
  fixture.view = view(saved);
  await act(async () => root.render(<Probe />));
  await act(async () => api.start());
  expect(ids(api.draft!.board)).toEqual(moved);
  expect(api.draft!.board.layout).toEqual(saved.layout);
  expect(api.draft!.board.instances.map((item) => item.instanceId).sort()).toEqual(original.instances.map((item) => item.instanceId).sort());
  expect(api.dirty).toBe(false);
});

test("无法确认保存结果时不会再次提交，必须先核对已提交布局", async () => {
  await act(async () => api.start());
  await act(async () => api.update(reorder(api.draft!.board, moved)));
  fixture.call.mockRejectedValueOnce(new Error("连接中断"));
  await act(async () => void (await api.save()));
  expect(api.notice?.action).toBe("verify");
  await act(async () => void (await api.save()));
  expect(fixture.call).toHaveBeenCalledTimes(1);
  expect(ids(api.draft!.board)).toEqual(moved);
});
