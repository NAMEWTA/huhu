// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, defaultScheduler, notifyManager } from "@tanstack/react-query";
import { describe, expect, test, vi } from "vitest";
import { DispatchCapacity } from "../src/health/HealthModule.js";
import { buildCandidates, searchCandidates } from "../src/resources/index.js";

const capacity = vi.hoisted(() => ({
  enabled: false,
  vaultId: "first",
  read: vi.fn<(name: string, vaultId: string, signal: AbortSignal) => Promise<unknown>>(),
}));
vi.mock("../src/settings/WorkbenchTimeZone.js", () => ({
  useWorkbenchTimeZone: () => ({ lastKnownZone: "Asia/Taipei" }),
}));
vi.mock("../src/engine-client/react.js", () => ({
  useHasCapability: (name: string) => capacity.enabled && name === "tasks.dispatch.resources",
  useEngineEvents: () => {},
  useEngine: () => ({
    vaultId: capacity.vaultId,
    call: (name: string, _input: unknown, { signal }: { signal: AbortSignal }) =>
      capacity.read(name, capacity.vaultId, signal),
  }),
}));

test("健康中心按库读取十项派遣容量，刷新失败保留旧值和时间，停用时中止查询", async () => {
  const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
    "react-dom/client",
  ) as {
    createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
  };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  notifyManager.setScheduler(queueMicrotask);
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const render = () =>
    act(async () =>
      root.render(createElement(QueryClientProvider, { client: queries }, createElement(DispatchCapacity))),
    );
  const value = (label: string) =>
    [...container.querySelectorAll("dt")].find((item) => item.textContent === label)?.nextElementSibling?.textContent;
  capacity.read
    .mockResolvedValueOnce({
      device: { active: { occupied: 0, limit: 2 }, retained: { occupied: null, limit: null } },
      vault: {
        active: 0,
        retained: null,
        pending: 0,
        oldestPendingAt: null,
        unknown: 0,
        oldestUnknownAt: null,
        waitingNative: 1,
        oldestNativeWaitAt: "2026-11-26T17:00:00Z",
      },
    })
    .mockRejectedValueOnce(new Error("offline"))
    .mockImplementation(() => new Promise(() => {}));
  try {
    await render();
    expect(capacity.read).not.toHaveBeenCalled();
    capacity.enabled = true;
    await render();
    expect(container.querySelectorAll("dt")).toHaveLength(10);
    expect(value("本机活动名额")).toBe("0 / 2");
    expect(value("本机保留名额")).toBe("未配置上限");
    expect(value("当前库保留进程")).toBe("不可用");
    expect(value("排队积压")).toBe("0");
    expect(value("最早排队")).toBe("无记录");
    expect(value("最早等待原生回答")).toContain("01:00:00");
    const stamp = container.querySelector<HTMLTimeElement>("p time")?.dateTime;
    expect(stamp).toBeTruthy();
    await act(async () => container.querySelector("button")!.click());
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("刷新失败");
    expect(value("等待原生回答")).toBe("1");
    expect(container.querySelector<HTMLTimeElement>("p time")?.dateTime).toBe(stamp);
    capacity.vaultId = "second";
    await render();
    expect(container.querySelector("dl")).toBeNull();
    expect(capacity.read.mock.calls.at(-1)?.[1]).toBe("second");
    capacity.enabled = false;
    await render();
    expect(container.textContent).toBe("");
    expect(capacity.read.mock.calls.at(-1)?.[2].aborted).toBe(true);
    expect(capacity.read).toHaveBeenCalledTimes(3);
  } finally {
    await act(() => root.unmount());
    queries.clear();
    container.remove();
    notifyManager.setScheduler(defaultScheduler);
    vi.unstubAllGlobals();
  }
});

describe("A04 `@` 候选来自索引查询，不依赖树的展开状态", () => {
  const tree = [
    { path: "Big", type: "dir" as const },
    ...Array.from({ length: 20_000 }, (_, i) => ({ path: `Big/f${i}.md`, type: "file" as const, mtimeMs: i })),
    { path: "Big/deep/needle.pdf", type: "file" as const, mtimeMs: 1 },
    { path: ".huhu/state.json", type: "file" as const },
  ];
  test("未展开的大目录里的文件仍然可被找到；内部目录不出现，档案附件可引用", () => {
    const c = buildCandidates([
      ...tree,
      { path: ".huhu/notes/archives/通讯录/张三/可引用.html", type: "file" as const },
    ]);
    expect(c.some((x) => x.path === ".huhu/state.json")).toBe(false);
    expect(searchCandidates(c, "可引用")[0]?.path).toBe(".huhu/notes/archives/通讯录/张三/可引用.html");
    expect(searchCandidates(c, "needle")[0]?.path).toBe("Big/deep/needle.pdf");
    expect(searchCandidates(c, "f19999")[0]?.path).toBe("Big/f19999.md");
  });
  test("档案例外只含记录目录、正文和附件，类型模板不进搜索或最近项", () => {
    const root = ".huhu/notes/archives";
    const type = `${root}/校样往来`;
    const record = `${type}/初校`;
    const files = (...paths: string[]) => paths.map((path) => ({ path, type: "file" as const }));
    const dirs = (...paths: string[]) => paths.map((path) => ({ path, type: "dir" as const }));
    const templates = [...dirs(".huhu", root, type), ...files(`${type}/index.md`)];
    expect(buildCandidates(templates)).toEqual([]);
    const allowed = [
      ...dirs("Archives", "Archives/校样往来", record, `${record}/扫描件`),
      ...files("Archives/校样往来/index.md", `${record}/index.md`, `${record}/扫描件/附件.pdf`),
    ];
    const candidates = buildCandidates([
      ...templates,
      ...allowed,
      ...files(`${type}/类型说明.md`, `${record}/.private/id`, `${record}/node_modules/a`, ".huhu/state.json"),
    ]);
    expect(
      searchCandidates(candidates, "")
        .map((item) => item.path)
        .sort(),
    ).toEqual(allowed.map((item) => item.path).sort());
    expect(
      searchCandidates(candidates, "校样往来 index.md")
        .map((item) => item.path)
        .sort(),
    ).toEqual(["Archives/校样往来/index.md", `${record}/index.md`].sort());
    expect(searchCandidates(candidates, "初校")).toContainEqual({ path: record, kind: "folder", label: "初校" });
  });
  test("隐藏规则不参与候选（hiddenPaths 只在树视图叠加）", () => {
    const c = buildCandidates([{ path: "Secret/a.md", type: "file" }]);
    expect(searchCandidates(c, "a.md").map((x) => x.path)).toEqual(["Secret/a.md"]);
  });
});
