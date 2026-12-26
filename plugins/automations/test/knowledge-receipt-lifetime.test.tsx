// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode, useEffect } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { bindOpenRequestSource, discardPendingOpenRequests, ModuleReadsActive } from "@huhu/workbench";
import { KnowledgeReceipt } from "../src/ui/KnowledgeReceipt.js";
import { usePageKnowledgeReceipts } from "../src/ui/page-knowledge-receipts.js";

type Event = { vaultId: string; type: string; payload: Record<string, string> };
const row = { planId: "plan", occurrenceId: "run", state: "no-change" } as const;
const receipt = (reason: string) => ({ ...row, jobId: "run", stage: "consolidate", state: "no-op", reason });
const listeners = new Set<(event: Event) => void>();
const reads: { name: string; input: unknown; signal: AbortSignal; finish(reason: string): void }[] = [];
const engine = {
  vaultId: "vault",
  endpoint: { host: { kind: "desktop" } },
  call(name: string, input: unknown, { signal }: { signal: AbortSignal }) {
    return new Promise((resolve) =>
      reads.push({
        name,
        input,
        signal,
        finish(reason) {
          const job = receipt(reason);
          resolve(name === "knowledge.jobs.list" ? { jobs: [job] } : job);
        },
      }),
    );
  },
};
let visible = true;
let allowed = true;
let discovering = false;
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  useEngine: () => engine,
  useHasCapability: () => allowed,
  useDiscoveredCapabilities: () => ({ isFetching: discovering }),
  useModuleIcons: () => (visible ? { notes: true } : {}),
  useWorkbenchTimeZone: () => ({ zone: "UTC" }),
  useEngineEvents: (handler: (event: Event) => void) =>
    useEffect(() => {
      listeners.add(handler);
      return () => {
        listeners.delete(handler);
      };
    }, [handler]),
  useCapability: () => ({ data: receipt("no-material"), isPending: false }),
}));

function Receipts() {
  const label = usePageKnowledgeReceipts([row], true);
  return (
    <>
      <output>{label(row.planId, row.occurrenceId)}</output>
      <KnowledgeReceipt {...row} />
    </>
  );
}

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;
let release: () => void;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  visible = allowed = true;
  discovering = false;
  reads.length = 0;
  host = document.createElement("div");
  root = createRoot(host);
  release = bindOpenRequestSource(engine, () => visible);
});
afterEach(() => {
  act(() => root.unmount());
  release();
  vi.unstubAllGlobals();
});
const render = (active = true) =>
  act(async () =>
    root.render(
      <ModuleReadsActive.Provider value={active}>
        <Receipts />
      </ModuleReadsActive.Provider>,
    ),
  );
const emit = (type: string, payload: Record<string, string> = {}, vaultId = engine.vaultId) =>
  act(async () => {
    if (vaultId === engine.vaultId) {
      if (type === "knowledge.policyChanged" || type === "engine.closing") discardPendingOpenRequests(engine);
      if (type === "plugin.stateChanged" && payload.id === "notes") {
        visible = payload.state === "active";
        if (!visible) discardPendingOpenRequests(engine, "notes");
      }
    }
    for (const listener of listeners) listener({ vaultId, type, payload });
  });
const complete = (start: number, reason: string) =>
  act(async () => {
    for (const request of reads.slice(start, start + 2)) request.finish(reason);
  });
function expectBoth(label: string) {
  expect(host.querySelector("output")?.textContent).toContain(label);
  expect(host.querySelector('[data-testid="knowledge-receipt"]')?.textContent).toContain(label);
}

test("策略变化清退同页回执，旧批次晚到也不能覆盖同一计划的新详情", async () => {
  await render();
  await complete(0, "no-material");
  expectBoth("暂无材料");
  await emit("knowledge.policyChanged", {}, "another");
  await emit("plugin.stateChanged", { id: "mail", state: "disabled" });
  expect(reads).toHaveLength(2);
  await emit("knowledge.policyChanged");
  expect(host.textContent).not.toContain("暂无材料");
  await emit("knowledge.policyChanged");
  expect(reads).toHaveLength(6);
  expect(reads.slice(2, 4).every((r) => r.signal.aborted)).toBe(true);
  await complete(4, "daily-budget");
  await complete(2, "no-material");
  expectBoth("今日整理预算已用完");
  expect(reads.filter((r) => r.name === "knowledge.jobs.list").map((r) => r.input)).toEqual(
    Array(3).fill({ pairs: [{ planId: "plan", occurrenceId: "run" }] }),
  );
  expect(reads.filter((r) => r.name === "knowledge.jobs.read").map((r) => r.input)).toEqual(
    Array(3).fill({ planId: "plan", jobId: "run" }),
  );
});

test("知识库停用时同步丢弃旧内容，重新启用只实读一次，关闭后不回填", async () => {
  await render();
  await complete(0, "no-material");
  expectBoth("暂无材料");
  await emit("plugin.stateChanged", { id: "notes", state: "disabled" });
  expect(host.textContent).not.toContain("暂无材料");
  expect(host.textContent).toContain("不可访问");
  expect(reads).toHaveLength(2);
  await emit("plugin.stateChanged", { id: "notes", state: "active" });
  expect(host.textContent).not.toContain("暂无材料");
  await complete(2, "daily-budget");
  expectBoth("今日整理预算已用完");
  await emit("knowledge.policyChanged");
  await emit("engine.closing");
  await complete(4, "no-material");
  await render();
  expect(host.textContent).not.toContain("暂无材料");
  expect(host.textContent).not.toContain("今日整理预算已用完");
  expect(reads).toHaveLength(6);
});

test("权限重读时隐藏旧缓存，撤权和后台页不读，重新授权回到前台再读取", async () => {
  await render();
  await complete(0, "no-material");
  discovering = true;
  await emit("entity.changed", { kind: "tool-access" });
  expect(host.textContent).not.toContain("暂无材料");
  expect(reads).toHaveLength(2);
  discovering = allowed = false;
  await render();
  expect(host.textContent).toContain("不可访问");
  allowed = true;
  await render(false);
  expect(reads).toHaveLength(2);
  await render();
  await complete(2, "daily-budget");
  expectBoth("今日整理预算已用完");
  expect(reads).toHaveLength(4);
});
