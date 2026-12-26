// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { PluginStatus } from "@huhu/contracts";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { usePluginCenterActions } from "../src/plugins/usePluginCenterActions.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };
const feedback = vi.hoisted(() => vi.fn());
vi.mock("@huhu/ui", async (original) => ({
  ...(await original<typeof import("@huhu/ui")>()),
  useWorkbenchFeedback: () => feedback,
}));
vi.mock("../src/engine-client/react.js", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));

const plugin = {
  id: "tool",
  title: "工具",
  version: "1",
  origin: "external",
  contentDigest: "a",
  desiredEnabled: true,
  selectionSource: "user",
} as PluginStatus;
const disabled = { ...plugin, desiredEnabled: false };
let root: ReturnType<typeof createRoot>;
let actions: ReturnType<typeof usePluginCenterActions>;
const refetch = vi.fn();
const call = vi.fn();
const engine = { vaultId: "test", call };
function Host({ blocked = false }: { blocked?: boolean }) {
  actions = usePluginCenterActions({
    engine,
    list: { refetch },
    preferences: { refetch: async () => ({}) },
    plugins: [plugin],
    writeBlocked: blocked,
    onUninstalled: vi.fn(),
  } as unknown as Parameters<typeof usePluginCenterActions>[0]);
  return null;
}
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  feedback.mockClear();
  call.mockReset().mockResolvedValue(disabled);
  refetch.mockReset().mockResolvedValue({ data: [disabled] });
  root = createRoot(document.createElement("div"));
  await act(() => root.render(<Host />));
});
afterEach(async () => {
  await act(() => root.unmount());
  vi.unstubAllGlobals();
});
async function disable() {
  await act(async () => {
    actions.start(plugin, document.createElement("button"), false);
  });
  expect(call).toHaveBeenCalledOnce();
}
function delayed<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test.each(["离开", "换源", "换摘要", "失权再恢复", "未变"])(
  "停用撤销重新读取期间%s，核对实际插件和原授权",
  async (change) => {
    await disable();
    const action = feedback.mock.calls[0]?.[2]?.action;
    expect(action?.label).toBe("撤销");
    const pending = delayed<{ data: PluginStatus[] }>();
    refetch.mockReturnValueOnce(pending.promise);
    await act(() => {
      action.onClick();
    });
    if (change === "离开") await act(() => root.render(null));
    if (change === "失权再恢复") {
      await act(() => root.render(<Host blocked />));
      await act(() => root.render(<Host />));
    }
    const next =
      change === "换源"
        ? { ...disabled, origin: "builtin" as const }
        : change === "换摘要"
          ? { ...disabled, contentDigest: "b" }
          : disabled;
    await act(async () => pending.resolve({ data: [next] }));
    expect(call).toHaveBeenCalledTimes(change === "未变" ? 2 : 1);
    if (change === "未变")
      expect(call).toHaveBeenLastCalledWith(
        "plugins.setEnabled",
        { id: plugin.id, expectedVersion: plugin.version, enabled: true },
        { write: true },
      );
  },
);
test("停用响应迟于原面板退场时不再发布可写的撤销提示", async () => {
  const pending = delayed<PluginStatus>();
  call.mockReturnValueOnce(pending.promise);
  await disable();
  await act(() => root.render(null));
  await act(async () => pending.resolve(disabled));
  expect(feedback).not.toHaveBeenCalled();
});
