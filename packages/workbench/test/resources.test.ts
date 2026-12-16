// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, defaultScheduler, notifyManager } from "@tanstack/react-query";
import { describe, expect, test, vi } from "vitest";
import { DispatchCapacity } from "../src/health/HealthModule.js";
import { buildCandidates, formatCounts, searchCandidates, summarizeCounts, type ListedDir } from "../src/resources/index.js";

const capacity = vi.hoisted(() => ({ enabled: false, vaultId: "first", read: vi.fn<(name: string, vaultId: string, signal: AbortSignal) => Promise<unknown>>() }));
vi.mock("../src/settings/WorkbenchTimeZone.js", () => ({ useWorkbenchTimeZone: () => ({ lastKnownZone: "Asia/Taipei" }) }));
vi.mock("../src/engine-client/react.js", () => ({
  useHasCapability: (name: string) => capacity.enabled && name === "tasks.dispatch.resources",
  useEngineEvents: () => {},
  useEngine: () => ({
    vaultId: capacity.vaultId,
    call: (name: string, _input: unknown, { signal }: { signal: AbortSignal }) => capacity.read(name, capacity.vaultId, signal),
  }),
}));

test("健康中心按库读取十项派遣容量，刷新失败保留旧值和时间，停用时中止查询", async () => {
  const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
    createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
  };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  notifyManager.setScheduler(queueMicrotask);
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const render = () => act(async () => root.render(createElement(QueryClientProvider, { client: queries }, createElement(DispatchCapacity))));
  const value = (label: string) => [...container.querySelectorAll("dt")].find((item) => item.textContent === label)?.nextElementSibling?.textContent;
  capacity.read
    .mockResolvedValueOnce({
      device: { active: { occupied: 0, limit: 2 }, retained: { occupied: null, limit: null } },
      vault: { active: 0, retained: null, pending: 0, oldestPendingAt: null, unknown: 0, oldestUnknownAt: null, waitingNative: 1, oldestNativeWaitAt: "2026-11-26T17:00:00Z" },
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

const L = (entries: [string, "file" | "dir"][], truncated = false): ListedDir => ({ entries: entries.map(([path, kind]) => ({ path, kind })), truncated });

describe("A04 `@` 候选来自索引查询，不依赖树的展开状态", () => {
  const tree = [
    { path: "Big", type: "dir" as const },
    ...Array.from({ length: 20_000 }, (_, i) => ({ path: `Big/f${i}.md`, type: "file" as const, mtimeMs: i })),
    { path: "Big/deep/needle.pdf", type: "file" as const, mtimeMs: 1 },
    { path: ".huhu/state.json", type: "file" as const },
  ];
  test("未展开的大目录里的文件仍然可被找到；内部目录不出现", () => {
    const c = buildCandidates(tree);
    expect(c.some((x) => x.path.startsWith(".huhu"))).toBe(false);
    expect(searchCandidates(c, "needle")[0]?.path).toBe("Big/deep/needle.pdf");
    expect(searchCandidates(c, "f19999")[0]?.path).toBe("Big/f19999.md");
  });
  test("隐藏规则不参与候选（hiddenPaths 只在树视图叠加）", () => {
    const c = buildCandidates([{ path: "Secret/a.md", type: "file" }]);
    expect(searchCandidates(c, "a.md").map((x) => x.path)).toEqual(["Secret/a.md"]);
  });
});

describe("A09 计数", () => {
  test("文件与目录分开；有隐藏时“可见 / 总数”", () => {
    const loaded = new Map([
      [
        "",
        L([
          ["A", "dir"],
          ["B", "dir"],
          ["x.md", "file"],
          ["y.json", "file"],
        ]),
      ],
      ["A", L([["A/1.md", "file"]])],
      ["B", L([])],
    ]);
    const s = summarizeCounts(loaded, ["A"]);
    expect(s).toMatchObject({ visibleFiles: 2, totalFiles: 3, visibleDirs: 1, totalDirs: 2, hidden: 2, complete: true });
    expect(formatCounts(s)).toEqual({ files: "2 / 3", dirs: "1 / 2", note: null });
  });
  test("无隐藏时只显示数量；分页未完成或有目录未展开 → 标“已加载”，不冒充总数", () => {
    const partial = summarizeCounts(
      new Map([
        [
          "",
          L(
            [
              ["A", "dir"],
              ["x.md", "file"],
            ],
            true,
          ),
        ],
      ]),
      [],
    );
    expect(partial.complete).toBe(false);
    expect(formatCounts(partial)).toEqual({ files: "1", dirs: "1", note: "已加载，未完整统计" });
    const unexpanded = summarizeCounts(new Map([["", L([["A", "dir"]])]]), []);
    expect(unexpanded.complete).toBe(false);
  });
  test("档案是真实目录，只计一次（投影不重复计数）", () => {
    const s = summarizeCounts(
      new Map([
        ["", L([["Archives", "dir"]])],
        ["Archives", L([[".huhu/notes/archives/X", "dir"]])],
        [".huhu/notes/archives/X", L([[".huhu/notes/archives/X/index.md", "file"]])],
      ]),
      [],
    );
    expect(s).toMatchObject({ totalDirs: 2, totalFiles: 1, complete: true });
  });
});
