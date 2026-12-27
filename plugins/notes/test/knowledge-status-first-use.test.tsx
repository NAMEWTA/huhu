// @vitest-environment jsdom
import type { EngineClient } from "@huhu/workbench";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import {
  knowledgeStatusAssets,
  memoryViewAssets,
  rememberViewAssets,
  wikiViewAssets,
} from "../src/ui/knowledge-view-assets.js";
import { useNotesSecondaryViews } from "../src/ui/useNotesSecondaryViews.js";

const fixture = vi.hoisted(() => ({
  loaded: [] as string[],
  readOnly: false,
  unavailable: false,
  configure: true,
  report: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@huhu/workbench", async () => ({
  navigateToAutomationPlan: (await import("../../../packages/workbench/src/state/automation-navigation.js"))
    .navigateToAutomationPlan,
  takeAutomationSource: () => undefined,
  useEngine: () => ({ endpoint: { host: { kind: "desktop" } } }),
  useEngineEvents: () => {},
  useHasCapability: (name: string) => name === "knowledge.sources.configure" && fixture.configure,
  useCapability: (name: string) => ({
    error: name === "vault.info" && fixture.unavailable ? new Error("离线") : null,
    data: name === "vault.info" ? { readOnly: fixture.readOnly } : undefined,
  }),
}));
vi.mock("../src/ui/KnowledgeRestoreNotice.js", () => ({ KnowledgeRestoreNotice: () => null }));
vi.mock("../src/ui/KnowledgeJobs.js", () => {
  fixture.loaded.push("jobs");
  return {
    KnowledgeJobs: ({ writable, openAutomations }: { writable: boolean; openAutomations(planId: string): void }) => (
      <button disabled={!writable} onClick={() => openAutomations("status-plan")}>
        任务
      </button>
    ),
  };
});
vi.mock("../src/ui/VaultTextIndex.js", () => {
  fixture.loaded.push("index");
  return { VaultTextIndex: () => <span>索引</span> };
});
vi.mock("../src/ui/KnowledgeWiki.js", () => {
  fixture.loaded.push("wiki");
  return { KnowledgeWiki: () => null };
});
vi.mock("../src/ui/KnowledgeMemory.js", () => {
  fixture.loaded.push("memory");
  return { KnowledgeMemoryPanel: () => null };
});
vi.mock("../src/ui/RememberMemory.js", () => {
  fixture.loaded.push("dialog");
  return { RememberMemory: ({ close }: { close(): void }) => <button onClick={close}>收起记录</button> };
});

function Page({ vault, file }: { vault: string; file: string | null }) {
  const engine = {
    vaultId: vault,
    endpoint: { host: { kind: "desktop" } },
    connectionGeneration: 1,
  } as EngineClient;
  const owner = useNotesSecondaryViews(engine, true, true, file, fixture.report);
  return (
    <>
      <output>{owner.knowledgeView}</output>
      {(["files", "wiki", "memory"] as const).map((view) => (
        <button key={view} onClick={() => owner.setKnowledgeView(view)}>
          {view}
        </button>
      ))}
      <button
        onClick={() =>
          void owner.rememberFromEditor({
            editorPort: null,
            flushForComments: async () => true,
            activeTabRef: { current: null },
            vaultRef: { current: vault },
          })
        }
      >
        记住
      </button>
      {owner.renderStatus(fixture.navigate).header}
      {owner.renderRememberDialog(owner.availableViews(), async () => {})}
    </>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("正文和单独记忆表单不加载状态栏，换库丢弃迟到结果，两个页面等候状态并可重试", async () => {
  const page = render(<Page vault="a" file={null} />);
  const go = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const route = () => screen.getByRole("status").textContent;
  expect(fixture.loaded).toEqual([]);
  page.rerender(<Page vault="a" file="draft.md" />);
  expect(fixture.loaded).toEqual([]);
  go("记住");
  await screen.findByRole("button", { name: "收起记录" });
  expect(rememberViewAssets.ready()).toBe(true);
  expect(fixture.loaded).toEqual(["dialog"]);
  expect(screen.queryByText("索引")).toBeNull();
  go("收起记录");

  const retry = Promise.withResolvers<void>();
  const load = knowledgeStatusAssets.load;
  vi.spyOn(knowledgeStatusAssets, "load")
    .mockRejectedValueOnce(new Error("状态栏不可用"))
    .mockImplementationOnce(() => retry.promise.then(load));
  go("memory");
  await vi.waitFor(() => expect(fixture.report).toHaveBeenCalledWith("状态栏不可用"));
  expect(memoryViewAssets.ready()).toBe(false);
  expect(route()).toBe("files");
  go("memory");
  expect(route()).toBe("files");
  page.rerender(<Page vault="b" file="draft.md" />);
  await act(async () => {
    retry.resolve();
    await memoryViewAssets.load();
  });
  expect(route()).toBe("files");
  expect(screen.queryByText("索引")).toBeNull();
  expect(fixture.report).toHaveBeenCalledTimes(1);

  go("wiki");
  await act(async () => {
    await wikiViewAssets.load();
  });
  expect(route()).toBe("wiki");
  const index = screen.getByText("索引");
  const jobs = screen.getByRole("button", { name: "任务" });
  go("memory");
  expect(route()).toBe("memory");
  expect(screen.getByText("索引")).toBe(index);
  expect(screen.getByRole("button", { name: "任务" })).toBe(jobs);
  fireEvent.click(jobs);
  expect(fixture.navigate).toHaveBeenCalledWith(
    "automations",
    undefined,
    expect.objectContaining({ beforeEnter: expect.any(Function) }),
  );
  const entry = fixture.navigate.mock.calls[0]![2];
  const prior = window.location.href;
  try {
    expect(window.location.search).not.toContain("automation-plan");
    entry.beforeEnter();
    expect(new URL(window.location.href).searchParams.get("automation-vault")).toBe("b");
    expect(new URL(window.location.href).searchParams.get("automation-plan")).toBe("status-plan");
  } finally {
    window.history.replaceState(window.history.state, "", prior);
  }

  fixture.unavailable = true;
  page.rerender(<Page vault="b" file="draft.md" />);
  expect(jobs.hasAttribute("disabled")).toBe(true);
  fixture.unavailable = false;
  fixture.readOnly = true;
  page.rerender(<Page vault="b" file="draft.md" />);
  expect(jobs.hasAttribute("disabled")).toBe(true);
  fixture.configure = false;
  page.rerender(<Page vault="b" file="draft.md" />);
  expect(screen.queryByRole("button", { name: "任务" })).toBeNull();
  go("files");
  expect(screen.getByText("索引")).toBe(index);
  expect(index.closest("[hidden]")).not.toBeNull();
  page.rerender(<Page vault="c" file={null} />);
  expect(index.isConnected).toBe(false);
  expect(fixture.loaded.toSorted()).toEqual(["dialog", "index", "jobs", "memory", "wiki"]);
});

test.each(["换库", "只读", "撤权", "元数据失效"])("记忆表单在%s后立即关闭，恢复访问也不重放旧稿", async (change) => {
  fixture.readOnly = false;
  fixture.configure = true;
  fixture.unavailable = false;
  const page = render(<Page vault="a" file="draft.md" />);
  fireEvent.click(screen.getByRole("button", { name: "记住" }));
  await screen.findByRole("button", { name: "收起记录" });
  fixture.readOnly = change === "只读";
  fixture.configure = change !== "撤权";
  fixture.unavailable = change === "元数据失效";
  page.rerender(<Page vault={change === "换库" ? "b" : "a"} file="draft.md" />);
  expect(screen.queryByText("收起记录")).toBeNull();
  fixture.readOnly = false;
  fixture.configure = true;
  fixture.unavailable = false;
  page.rerender(<Page vault="a" file="draft.md" />);
  expect(screen.queryByText("收起记录")).toBeNull();
});
