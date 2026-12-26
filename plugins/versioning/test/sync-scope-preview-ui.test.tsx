// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SyncPage } from "../src/ui/sync/SyncPage.js";
import { deferred } from "./deferred.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };
const fixture = vi.hoisted(() => {
  const call =
    vi.fn<
      (
        _capability: string,
        _input: unknown,
        _options?: { signal?: AbortSignal; write?: boolean; idempotencyKey?: string },
      ) => Promise<unknown>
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
  fixture.call.mockImplementation(async (name) =>
    ["sync.scope.receipt", "sync.scope.restore.pointer"].includes(name) ? null : undefined,
  );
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
const mount = (writable = true) =>
  act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <SyncPage writable={writable} onResolve={() => {}} onOpenSettings={() => {}} />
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
  expect(fixture.call.mock.calls.filter(([name]) => name === "sync.scope.preview")).toEqual([
    [
      "sync.scope.preview",
      { ...selection, includeLedgerRecords: true, includeMcpPortable: true },
      { signal: expect.any(AbortSignal) },
    ],
  ]);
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
  expect(fixture.call.mock.calls.filter(([name]) => name === "sync.scope.preview")).toHaveLength(1);
  expect(fixture.call.mock.calls.filter(([name]) => name === "sync.scope.receipt")).toHaveLength(2);
  expect(
    fixture.call.mock.calls.every(
      ([name, , opts]) => ["sync.scope.preview", "sync.scope.receipt"].includes(name) && !opts?.write,
    ),
  ).toBe(true);
});

test("取消或改变范围会撤回在途只读请求；旧读取晚到不恢复旧选择或变成写调用", async () => {
  await mount();
  await click("sync-scope-open");
  await toggle(1);
  const first = deferred<unknown>();
  fixture.call.mockReturnValueOnce(first.promise);
  await click("sync-scope-inspect");
  const firstSignal = fixture.call.mock.calls.filter(([name]) => name === "sync.scope.preview")[0]?.[2]?.signal;
  expect(firstSignal?.aborted).toBe(false);
  await toggle(2);
  expect(firstSignal?.aborted).toBe(true);
  await act(async () => first.resolve(response({ ...selection, includeLedgerAttachments: true })));
  expect(get("sync-scope-result")).toBeNull();
  const second = deferred<unknown>();
  fixture.call.mockReturnValueOnce(second.promise);
  await click("sync-scope-inspect");
  const secondSignal = fixture.call.mock.calls.filter(([name]) => name === "sync.scope.preview")[1]?.[2]?.signal;
  await click("sync-scope-cancel");
  expect(secondSignal?.aborted).toBe(true);
  await act(async () =>
    second.resolve(response({ ...selection, includeLedgerAttachments: true, includeMcpPortable: true })),
  );
  expect(get("sync-scope-draft")).toBeNull();
  expect(get("sync-run").disabled).toBe(false);
  expect(
    fixture.call.mock.calls.every(
      ([name, , opts]) => ["sync.scope.preview", "sync.scope.receipt"].includes(name) && !opts?.write,
    ),
  ).toBe(true);
});

test("已有独立Web工作台同步默认入口保持，敏感本机范围预览不对其扩大暴露", async () => {
  fixture.engine.endpoint.host.kind = "browser";
  await mount();
  expect(get("sync-scope-open")).toBeNull();
  expect(get("sync-run").disabled).toBe(false);
  expect(fixture.call).not.toHaveBeenCalled();
});

const approvedId = "11111111-1111-4111-8111-111111111111";
const ref = "refs/huhu/explicit-scope-v1/" + "d".repeat(64);
const confirmation = (draft: ReturnType<typeof response>) => ({
  id: approvedId,
  revision: draft.revision,
  remote: configured,
  ordinaryBranch: "main",
  ref,
  previous: null,
  selection: draft.selection,
  sourceRevisions: draft.sourceRevisions,
  planned: draft.planned,
  manifestPath: ".huhu/explicit-scope/v1/manifest.json",
});
const receipt = (phase: "unknown" | "confirmed" | "not-sent", picked: typeof selection) => ({
  id: approvedId,
  remote: configured,
  ref,
  previous: null,
  candidate: "e".repeat(40),
  selection: picked,
  files: 1,
  phase,
});

test("正常显式范围入口先本地预览再只读核对远端；最终确认显示专用ref/文件/历史不可撤回，取消销毁未使用确认", async () => {
  await mount();
  await click("sync-scope-open");
  await toggle(0);
  const picked = { ...selection, includeLedgerRecords: true };
  const draft = response(picked);
  fixture.call.mockResolvedValueOnce(draft);
  await click("sync-scope-inspect");
  expect(get("sync-scope-confirm-send")).toBeNull();
  fixture.call.mockResolvedValueOnce(confirmation(draft));
  await click("sync-scope-prepare");
  expect(fixture.call.mock.calls.filter(([name]) => name === "sync.scope.prepare")).toEqual([
    ["sync.scope.prepare", draft, { write: true, signal: expect.any(AbortSignal) }],
  ]);
  const final = get("sync-scope-confirmation").textContent!;
  for (const text of [
    configured,
    ref,
    ".huhu/ledger/books.json",
    ".huhu/explicit-scope/v1/manifest.json",
    "普通分支",
    "不是远端访问控制",
    "不能撤回",
    "重新授权",
    "尚未接入",
  ])
    expect(final).toContain(text);
  expect(fixture.call.mock.calls.some(([name]) => name === "sync.scope.send")).toBe(false);
  await click("sync-scope-cancel");
  expect(fixture.call.mock.calls).toContainEqual(["sync.scope.cancel", { id: approvedId }]);
  expect(get("sync-run").disabled).toBe(false);
  await click("sync-scope-open");
  expect(checked().map((field) => field.checked)).toEqual([false, false, false]);
  expect(get("sync-scope-confirmation")).toBeNull();
  expect(fixture.call.mock.calls.some(([name]) => name === "sync.scope.send")).toBe(false);
});

test("一次实际用户点击发送后unknown，关闭重开回读原durable回执；仅可回查原候选不再发送", async () => {
  await mount();
  await click("sync-scope-open");
  await toggle(0);
  const picked = { ...selection, includeLedgerRecords: true };
  const draft = response(picked);
  fixture.call.mockResolvedValueOnce(draft);
  await click("sync-scope-inspect");
  fixture.call.mockResolvedValueOnce(confirmation(draft));
  await click("sync-scope-prepare");
  fixture.call.mockResolvedValueOnce(receipt("unknown", picked));
  await click("sync-scope-confirm-send");
  expect(fixture.call.mock.calls.filter(([name]) => name === "sync.scope.send")).toEqual([
    ["sync.scope.send", { id: approvedId }, { write: true, idempotencyKey: approvedId }],
  ]);
  expect(get("sync-scope-receipt").textContent).toContain("不会再次发送");
  expect(get("sync-scope-confirm-send")).toBeNull();
  await click("sync-scope-cancel");
  fixture.call.mockResolvedValueOnce(receipt("unknown", picked));
  await click("sync-scope-open");
  expect(get("sync-scope-receipt").textContent).toContain("e".repeat(40));
  expect(checked().map((field) => field.checked)).toEqual([false, false, false]);
  fixture.call.mockResolvedValueOnce(receipt("confirmed", picked));
  await click("sync-scope-readback");
  expect(get("sync-scope-receipt").textContent).toContain("远端已回读并确认");
  expect(fixture.call.mock.calls.filter(([name]) => name === "sync.scope.readback")).toEqual([
    ["sync.scope.readback", {}, { write: true, signal: expect.any(AbortSignal) }],
  ]);
  expect(fixture.call.mock.calls.filter(([name]) => name === "sync.scope.send")).toHaveLength(1);
});

test("用户改变范围使迟到远端核对确认失效，销毁原确认且不发送", async () => {
  await mount();
  await click("sync-scope-open");
  await toggle(0);
  const draft = response({ ...selection, includeLedgerRecords: true });
  fixture.call.mockResolvedValueOnce(draft);
  await click("sync-scope-inspect");
  const delayed = deferred<unknown>();
  fixture.call.mockReturnValueOnce(delayed.promise);
  await click("sync-scope-prepare");
  const prepared = fixture.call.mock.calls.find(([name]) => name === "sync.scope.prepare");
  const active = prepared?.[2]?.signal;
  expect(active?.aborted).toBe(false);
  await toggle(1);
  expect(active?.aborted).toBe(true);
  await act(async () => delayed.resolve(confirmation(draft)));
  expect(get("sync-scope-confirmation")).toBeNull();
  expect(fixture.call.mock.calls).toContainEqual(["sync.scope.cancel", { id: approvedId }]);
  expect(fixture.call.mock.calls.some(([name]) => name === "sync.scope.send")).toBe(false);
});

const sourceBook = "22222222-2222-4222-8222-222222222222";
const receiveId = "33333333-3333-4333-8333-333333333333";
const ledgerPreviewId = "44444444-4444-4444-8444-444444444444";
const restoredBookId = "55555555-5555-4555-8555-555555555555";
const receivedTip = "c".repeat(40);
const nativeName = "原账本（远端快照）";
const pointer = { previewId: ledgerPreviewId, remote: configured, ref, commit: receivedTip, sourceBookId: sourceBook };
const receiving = {
  id: receiveId,
  remote: configured,
  ref,
  commit: receivedTip,
  selection: { ...selection, includeLedgerRecords: true, includeMcpPortable: true },
  files: [
    { path: ".huhu/ledger/books.json", category: "ledger-records", size: 12, sha256: "a".repeat(64) },
    {
      path: ".huhu/ledger/books/" + sourceBook + "/state.json",
      category: "ledger-records",
      size: 50,
      sha256: "b".repeat(64),
    },
    { path: ".huhu/mcp-portable/sources.json", category: "mcp-portable", size: 40, sha256: "c".repeat(64) },
  ],
  indexPresent: true,
  books: [{ id: sourceBook, hasBody: true, attachments: 0 }],
  portableSources: [{ namespace: "portable-demo", transport: "stdio" }],
};
const native = {
  previewId: ledgerPreviewId,
  source: "huhu",
  sourceBookId: sourceBook,
  suggestedName: "原账本",
  modules: ["accounts", "records", "budgets", "cycles", "mappings"],
  counts: { accounts: 2, records: 7, attachments: 0 },
  issues: [],
  warnings: [],
};
const nativeBook = { id: restoredBookId, name: nativeName };
async function openReceive() {
  await click("sync-scope-open");
  await click("sync-scope-receive-open");
}
async function prepareReceive() {
  fixture.call.mockResolvedValueOnce(receiving);
  await click("sync-scope-receive-preview");
  fixture.call.mockResolvedValueOnce({ fileName: "native.zip", base64: "dGVzdA==" }).mockResolvedValueOnce(native);
  await click("sync-scope-receive-book");
}

test("真实SyncPage收到资料仅用户显式读取，严格展示便携声明；选书调用实际原生预览，再确认由Ledger owner恢复新账本", async () => {
  await mount();
  await openReceive();
  expect(fixture.call.mock.calls.some(([name]) => name === "sync.scope.receive.preview")).toBe(false);
  await prepareReceive();
  const preview = get("sync-scope-receive-result").textContent!;
  for (const text of [configured, ref, receivedTip, sourceBook, "portable-demo", "stdio", "重新配置与授权"])
    expect(preview).toContain(text);
  expect(get("sync-scope-native-preview").textContent).toContain("7 条流水");
  expect(fixture.call.mock.calls).toContainEqual([
    "ledger.backups.preview",
    { base64: "dGVzdA==" },
    { signal: expect.any(AbortSignal) },
  ]);
  expect(fixture.call.mock.calls.some(([name]) => name === "ledger.backups.confirm")).toBe(false);
  fixture.call
    .mockResolvedValueOnce(pointer)
    .mockResolvedValueOnce(nativeBook)
    .mockResolvedValueOnce({ cleared: true, outcome: "confirmed" });
  await click("sync-scope-restore-confirm");
  expect(fixture.call.mock.calls).toContainEqual([
    "sync.scope.restore.track",
    { id: receiveId, bookId: sourceBook, previewId: ledgerPreviewId },
    { write: true, idempotencyKey: ledgerPreviewId },
  ]);
  expect(fixture.call.mock.calls.filter(([name]) => name === "ledger.backups.confirm")).toEqual([
    [
      "ledger.backups.confirm",
      { previewId: ledgerPreviewId, name: nativeName, modules: native.modules, decisions: {} },
      { write: true, idempotencyKey: ledgerPreviewId },
    ],
  ]);
  expect(fixture.call.mock.calls).toContainEqual([
    "sync.scope.restore.clear",
    { previewId: ledgerPreviewId, decision: "confirmed" },
    { write: true, idempotencyKey: ledgerPreviewId },
  ]);
  expect(get("sync-scope-restore-done").textContent).toContain(nativeName);
  expect(get("sync-scope-restore-done").textContent).toContain("已有账本保留");
  expect(fixture.call.mock.calls.some(([name]) => name.startsWith("mcp.") || name === "sync.scope.send")).toBe(false);
});

test("账本原恢复回执丢失后关闭重开，只回查 Ledger 原previewId，确认后清指针，绝不再建第二个账本", async () => {
  await mount();
  await openReceive();
  await prepareReceive();
  fixture.call
    .mockResolvedValueOnce(pointer)
    .mockRejectedValueOnce(new Error("response lost"))
    .mockResolvedValueOnce(pointer);
  await click("sync-scope-restore-confirm");
  expect(get("sync-scope-restore-original").textContent).toContain(ledgerPreviewId);
  expect(get("sync-scope-restore-confirm")).toBeNull();
  await click("sync-scope-receive-close");
  fixture.call.mockImplementation(async (name) =>
    name === "sync.scope.receipt" ? null : name === "sync.scope.restore.pointer" ? pointer : undefined,
  );
  await openReceive();
  expect(get("sync-scope-restore-original").textContent).toContain(ledgerPreviewId);
  expect(get("sync-scope-native-preview")).toBeNull();
  fixture.call.mockResolvedValueOnce(nativeBook).mockResolvedValueOnce({ cleared: true, outcome: "confirmed" });
  await click("sync-scope-restore-status");
  expect(fixture.call.mock.calls).toContainEqual([
    "ledger.backups.status",
    { previewId: ledgerPreviewId },
    { signal: expect.any(AbortSignal) },
  ]);
  expect(fixture.call.mock.calls.filter(([name]) => name === "ledger.backups.confirm")).toHaveLength(1);
  expect(get("sync-scope-restore-done").textContent).toContain(nativeName);
});

test("仅收到孤立凭证不能自动恢复账本；正常取消原生预览不会调用账本确认", async () => {
  await mount();
  await openReceive();
  fixture.call.mockResolvedValueOnce({
    ...receiving,
    indexPresent: false,
    selection: { ...selection, includeLedgerAttachments: true },
    books: [{ id: sourceBook, hasBody: false, attachments: 1 }],
    portableSources: [],
    files: [
      {
        path: ".huhu/ledger/books/" + sourceBook + "/attachments/66666666-6666-4666-8666-666666666666",
        category: "ledger-attachments",
        size: 14,
        sha256: "d".repeat(64),
      },
    ],
  });
  await click("sync-scope-receive-preview");
  expect(get("sync-scope-receive-book").disabled).toBe(true);
  expect(get("sync-scope-receive-result").textContent).toContain("孤立凭证不能自动关联或恢复");
  expect(fixture.call.mock.calls.some(([name]) => name === "sync.scope.receive.book")).toBe(false);
  // Re-reading cancels the old received preview first, then explicitly reads the new one.
  fixture.call.mockResolvedValueOnce({ cancelled: true }).mockResolvedValueOnce(receiving);
  await click("sync-scope-receive-preview");
  fixture.call.mockResolvedValueOnce({ fileName: "native.zip", base64: "dGVzdA==" }).mockResolvedValueOnce(native);
  await click("sync-scope-receive-book");
  await click("sync-scope-restore-cancel");
  expect(fixture.call.mock.calls).toContainEqual(["ledger.backups.cancel", { previewId: ledgerPreviewId }]);
  expect(
    fixture.call.mock.calls.some(([name]) => name === "sync.scope.restore.track" || name === "ledger.backups.confirm"),
  ).toBe(false);
});

test("原UI观察取消后无账本也不能独立决定清理：若真实Ledger owner在最终队列已确认，显示原新账本而不是已取消", async () => {
  await mount();
  await click("sync-scope-open");
  fixture.call.mockImplementation(async (name) =>
    name === "sync.scope.receipt" ? null : name === "sync.scope.restore.pointer" ? pointer : undefined,
  );
  await click("sync-scope-receive-open");
  fixture.call.mockResolvedValueOnce(null);
  await click("sync-scope-restore-status");
  expect(get("sync-scope-restore-abandon")).not.toBeNull();
  fixture.call
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ cancelled: true })
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ cleared: true, outcome: "confirmed" })
    .mockResolvedValueOnce(nativeBook);
  await click("sync-scope-restore-abandon");
  expect(fixture.call.mock.calls).toContainEqual([
    "sync.scope.restore.clear",
    { previewId: ledgerPreviewId, decision: "abandon" },
    { write: true, idempotencyKey: ledgerPreviewId },
  ]);
  expect(get("sync-scope-restore-done").textContent).toContain(nativeName);
  expect(get("sync-scope-receive").textContent).not.toContain("已取消原预览并核实尚无已提交新账本");
  expect(fixture.call.mock.calls.some(([name]) => name === "ledger.backups.confirm")).toBe(false);
});

test("A22 撤销写权限后销毁旧的专用远端批准，再授权不恢复原勾选", async () => {
  await mount();
  await click("sync-scope-open");
  await toggle(0);
  const draft = response({ ...selection, includeLedgerRecords: true });
  fixture.call.mockResolvedValueOnce(draft);
  await click("sync-scope-inspect");
  fixture.call.mockResolvedValueOnce(confirmation(draft));
  await click("sync-scope-prepare");
  expect(get("sync-scope-confirm-send").disabled).toBe(false);
  await mount(false);
  expect(fixture.call.mock.calls).toContainEqual(["sync.scope.cancel", { id: approvedId }]);
  await mount();
  expect(get("sync-scope-confirm-send")).toBeNull();
  expect(checked().map((field) => field.checked)).toEqual([false, false, false]);
  expect(fixture.call.mock.calls.some(([name]) => name === "sync.scope.send")).toBe(false);
});

test("A22 恢复指针回执迟到且已失权，不再向账本发起写入，保留原指针回查", async () => {
  await mount();
  await openReceive();
  await prepareReceive();
  const delayed = deferred<unknown>();
  fixture.call.mockReturnValueOnce(delayed.promise);
  await click("sync-scope-restore-confirm");
  expect(fixture.call.mock.calls.some(([name]) => name === "sync.scope.restore.track")).toBe(true);
  await mount(false);
  await act(async () => delayed.resolve(pointer));
  expect(
    fixture.call.mock.calls.some(([name]) => name === "ledger.backups.confirm" || name === "sync.scope.restore.clear"),
  ).toBe(false);
  await mount();
  fixture.call.mockResolvedValueOnce(pointer);
  await click("sync-scope-receive-open");
  expect(get("sync-scope-restore-original").textContent).toContain(ledgerPreviewId);
});
