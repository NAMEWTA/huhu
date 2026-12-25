// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SyncPage } from "../src/ui/sync/SyncPage.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };
const fixture = vi.hoisted(() => {
  const call =
    vi.fn<
      (_capability: string, _input: unknown, _options?: { signal?: AbortSignal; write?: boolean }) => Promise<unknown>
    >();
  return {
    call,
    engine: { vaultId: "fixture", connectionGeneration: 1, call, endpoint: { host: { kind: "desktop" } } },
  };
});
const configured = "/fixture/remote.git";
vi.mock("@huhu/workbench", () => ({
  CapabilityError: class extends Error {},
  host: () => ({}),
  useEngine: () => fixture.engine,
  queryKey: (_vault: string, name: string) => [name],
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
  useCapability: (name: string) => {
    const data =
      name === "sync.get"
        ? { remote: configured, branch: "main", revision: "r1" }
        : name === "sync.status"
          ? { name: "idle", detail: "", pausedReason: null }
          : name === "vault.location"
            ? { root: "/fixture/vault" }
            : undefined;
    return { data, isSuccess: data !== undefined, isError: false, refetch: async () => undefined };
  },
}));
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  fixture.call.mockReset();
  fixture.engine.endpoint.host.kind = "desktop";
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
const mount = () =>
  act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <SyncPage writable onResolve={() => {}} onOpenSettings={() => {}} />
      </MotionProvider>,
    ),
  );
const get = (id: string) => container.querySelector<HTMLButtonElement>('[data-testid="' + id + '"]')!;
const click = (id: string) => act(async () => get(id).click());
const checked = () => [
  ...container.querySelectorAll<HTMLInputElement>('[data-testid="sync-scope-draft"] input[type="checkbox"]'),
];
const toggle = (n: number) => act(async () => checked()[n]!.click());
const selection = { includeLedgerRecords: false, includeLedgerAttachments: false, includeMcpPortable: false };
const response = (value: typeof selection) => ({
  selection: value,
  revision: "r1",
  head: null,
  sourceRevisions: {
    ledger: value.includeLedgerRecords || value.includeLedgerAttachments ? "a".repeat(64) : null,
    mcp: value.includeMcpPortable ? "b".repeat(64) : null,
  },
  destination: { remote: configured, branch: "main", status: "matched" },
  draftOnly: true,
  planned: [
    { path: ".huhu/ledger/books.json", category: "ledger-records", source: "owner-snapshot", detail: "已核验" },
  ],
  skipped: [{ path: ".huhu/mcp/", reason: "本机授权不纳入" }],
  notices: [],
});

test("三项初始未勾选，范围预览真实只读，取消恢复原默认操作和未勾选状态", async () => {
  await mount();
  expect(get("sync-run").disabled).toBe(false);
  await click("sync-scope-open");
  expect(checked().map((item) => item.checked)).toEqual([false, false, false]);
  await toggle(0);
  await toggle(2);
  expect(checked().map((item) => item.checked)).toEqual([true, false, true]);
  expect(get("sync-run").disabled).toBe(true);
  expect(get("sync-push").disabled).toBe(true);
  expect(get("sync-push-head").disabled).toBe(true);
  fixture.call.mockResolvedValueOnce(response({ ...selection, includeLedgerRecords: true, includeMcpPortable: true }));
  await click("sync-scope-inspect");
  expect(fixture.call).toHaveBeenCalledExactlyOnceWith(
    "sync.scope.preview",
    { ...selection, includeLedgerRecords: true, includeMcpPortable: true },
    { signal: expect.any(AbortSignal) },
  );
  expect(get("sync-scope-result").textContent).toContain(configured);
  expect(get("sync-scope-planned").textContent).toContain(".huhu/ledger/books.json");
  expect(get("sync-scope-skipped").textContent).toContain("本机授权不纳入");
  expect(get("sync-scope-result").textContent).toContain("当前不可发送");
  await click("sync-scope-cancel");
  expect(get("sync-scope-draft")).toBeNull();
  expect(get("sync-run").disabled).toBe(false);
  expect(get("sync-push").disabled).toBe(false);
  await click("sync-scope-open");
  expect(checked().map((item) => item.checked)).toEqual([false, false, false]);
  expect(fixture.call).toHaveBeenCalledTimes(1);
});

test("取消或改变范围会撤回在途只读请求；旧读取晚到不恢复旧选择或变成写调用", async () => {
  await mount();
  await click("sync-scope-open");
  await toggle(1);
  const first = Promise.withResolvers<unknown>();
  fixture.call.mockReturnValueOnce(first.promise);
  await click("sync-scope-inspect");
  const firstSignal = fixture.call.mock.calls[0]?.[2]?.signal;
  expect(firstSignal?.aborted).toBe(false);
  await toggle(2);
  expect(firstSignal?.aborted).toBe(true);
  await act(async () => first.resolve(response({ ...selection, includeLedgerAttachments: true })));
  expect(get("sync-scope-result")).toBeNull();
  const second = Promise.withResolvers<unknown>();
  fixture.call.mockReturnValueOnce(second.promise);
  await click("sync-scope-inspect");
  const secondSignal = fixture.call.mock.calls[1]?.[2]?.signal;
  await click("sync-scope-cancel");
  expect(secondSignal?.aborted).toBe(true);
  await act(async () =>
    second.resolve(response({ ...selection, includeLedgerAttachments: true, includeMcpPortable: true })),
  );
  expect(get("sync-scope-draft")).toBeNull();
  expect(get("sync-run").disabled).toBe(false);
  expect(fixture.call.mock.calls.every(([name, , opts]) => name === "sync.scope.preview" && !opts?.write)).toBe(true);
});

test("已有独立Web工作台同步默认入口保持，敏感本机范围预览不对其扩大暴露", async () => {
  fixture.engine.endpoint.host.kind = "browser";
  await mount();
  expect(get("sync-scope-open")).toBeNull();
  expect(get("sync-run").disabled).toBe(false);
  expect(fixture.call).not.toHaveBeenCalled();
});
