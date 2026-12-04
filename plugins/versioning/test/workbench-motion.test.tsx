// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { VersioningModule } from "../src/ui/VersioningModule.js";
import { GitAuthPanel } from "../src/ui/sync/GitAuthPanel.js";
import { ConflictView } from "../src/ui/conflicts/ConflictView.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const data = vi.hoisted(() => new Map<string, unknown>());
const call = vi.hoisted(() => vi.fn(async (_capability: string, _input: unknown): Promise<unknown> => ({ ok: true })));
const connection = vi.hoisted(() => ({ engine: { vaultId: "fixture", connectionGeneration: 1, call } }));
const invalidateQueries = vi.hoisted(() => vi.fn<() => Promise<void>>());
const CapabilityError = vi.hoisted(
  () =>
    class extends Error {
      constructor(
        readonly code: string,
        message: string,
      ) {
        super(message);
      }
    },
);
vi.mock("@huhu/workbench", () => ({
  CapabilityError,
  useEngine: () => connection.engine,
  useQueryClient: () => ({ invalidateQueries }),
  useCapability: (name: string, input?: { path?: string }) => ({ data: data.get(`${name}:${input?.path}`) ?? data.get(name), refetch: async () => undefined }),
}));

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  data.clear();
  connection.engine = { vaultId: "fixture", connectionGeneration: 1, call };
  call.mockReset();
  call.mockResolvedValue({ ok: true });
  invalidateQueries.mockReset();
  invalidateQueries.mockResolvedValue(undefined);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const click = (id: string) =>
  act(() => {
    container.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!.click();
  });
const mount = () =>
  act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <VersioningModule section="" onSection={() => {}} />
      </MotionProvider>,
    ),
  );
const unit = { path: "draft.md", kind: "blocks", blocks: 1 };
const button = (label: string, within: ParentNode = container) => [...within.querySelectorAll("button")].find((item) => item.textContent?.trim() === label || item.getAttribute("aria-label") === label)!;
const clickButton = (element: HTMLButtonElement) => act(async () => element.click());
const dialog = () => container.querySelector<HTMLDialogElement>("dialog[open]")!;
const render = (node: ReactNode) => act(async () => root.render(<MotionProvider preference="reduced">{node}</MotionProvider>));

test("版本历史与 Git、同步切换即时落位，历史草稿和冲突手工编辑保持同一节点", async () => {
  data.set("sync.get", { remote: "fixture" });
  data.set("sync.status", { name: "conflict", detail: "draft.md" });
  data.set("conflicts.list", { conflict: { id: "conflict", files: [unit] } });
  data.set("conflicts.read", { path: "draft.md", kind: "blocks", segments: [{ kind: "conflict", index: 0, base: "基线", ours: "本地", theirs: "远端" }] });
  await mount();
  const historyDraft = container.querySelector<HTMLInputElement>('[aria-label="版本名称"]')!;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(historyDraft, "待保存检查点");
    historyDraft.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("versioning-nav-sync");
  await click("sync-resolve");
  await click("block-pick-custom");
  const conflictDraft = container.querySelector<HTMLTextAreaElement>('[data-testid="block-custom-text"]')!;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(conflictDraft, "手工合并");
    conflictDraft.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("versioning-nav-git");
  expect(container.querySelector('[data-pane="git"][data-layer="active"]')).not.toBeNull();
  expect(conflictDraft.closest("[data-pane]")?.hasAttribute("hidden")).toBe(true);
  expect(container.querySelector("[data-transition]")).toBeNull();
  await click("versioning-nav-history");
  expect(container.querySelector('[aria-label="版本名称"]')).toBe(historyDraft);
  expect(historyDraft.value).toBe("待保存检查点");
  await click("versioning-nav-sync");
  await click("sync-resolve");
  expect(container.querySelector('[data-testid="block-custom-text"]')).toBe(conflictDraft);
  expect(conflictDraft.value).toBe("手工合并");
  expect(container.querySelector('[data-testid="conflict-progress"]')?.textContent).toBe("已选 1 / 1");
  expect(call).not.toHaveBeenCalled();
});

test("同步对比按方向显示领先数和待同步文件，为受保护文件展示状态", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const protectedPath = ".agents/skills/local/SKILL.md";
  data.set("sync.get", { remote: "fixture", branch: "main" });
  data.set(`sync.preview.file:${protectedPath}`, { kind: "file", before: { kind: "restricted" }, after: { kind: "restricted" } });
  call.mockResolvedValueOnce({
    comparison: { revision: "fixture", branch: "main", local: null, remote: null, base: null },
    push: [protectedPath],
    pull: ["incoming.md"],
    skipped: [],
    ahead: 2,
    behind: 1,
  });
  await mount();
  await click("versioning-nav-sync");
  await click("sync-preview");

  const preview = container.querySelector('[data-testid="sync-preview-result"]')!;
  expect(preview.textContent).toContain("本地领先 2 · 远端领先 1");
  expect(button("待推送 · 1", preview).getAttribute("aria-selected")).toBe("true");
  expect(button("待拉取 · 1", preview).getAttribute("aria-selected")).toBe("false");
  const comparison = preview.querySelector(`[aria-label="差异 ${protectedPath}"]`)!;
  expect([...comparison.querySelectorAll('[role="status"]')].map((status) => status.textContent)).toEqual(["本地 HEAD · 受保护文件，无法预览内容", "待同步文件 · 受保护文件，无法预览内容"]);
  expect(preview.querySelector('[role="alert"]')).toBeNull();
});

test("离开版本管理后恢复同步子页、原预览与非首个文件，另一 Vault 不使用该预览", async () => {
  data.set("sync.get", { remote: "fixture", branch: "main", revision: "config" });
  const path = "selected.md";
  data.set(`sync.preview.file:${path}`, { kind: "file", before: { kind: "absent" }, after: { kind: "text", text: "远端选中版本" } });
  call.mockResolvedValueOnce({
    comparison: { revision: "config", branch: "main", local: null, remote: null, base: null },
    push: ["draft.md"],
    pull: ["first.md", path],
    skipped: [],
    ahead: 1,
    behind: 2,
  });
  await mount();
  await click("versioning-nav-sync");
  await click("sync-preview");
  const preview = () => container.querySelector('[data-testid="sync-preview-result"]')!;
  await clickButton(button("待拉取 · 2", preview()));
  await clickButton(button("切换为路径列表", preview()));
  await clickButton(preview().querySelector<HTMLButtonElement>(`button[title="${path}"]`)!);
  expect(preview().querySelector(`[aria-label="差异 ${path}"]`)?.textContent).toContain("远端选中版本");

  await render(null);
  await mount();
  expect(container.querySelector('[data-testid="versioning-nav-sync"]')?.getAttribute("aria-pressed")).toBe("true");
  expect(button("待拉取 · 2", preview()).getAttribute("aria-selected")).toBe("true");
  expect(preview().querySelector(`[aria-label="差异 ${path}"]`)?.textContent).toContain("远端选中版本");
  expect(call).toHaveBeenCalledTimes(1);

  connection.engine = { ...connection.engine, vaultId: "another-vault", connectionGeneration: 2 };
  await mount();
  expect(container.querySelector('[data-testid="versioning-nav-history"]')?.getAttribute("aria-pressed")).toBe("true");
  await click("versioning-nav-sync");
  expect(preview()).toBeNull();
});

test("重开仍在预览中的同步页时共用原请求，旧配置的响应无法替换新配置的预览", async () => {
  const configure = (revision: string) => data.set("sync.get", { remote: "fixture", branch: "main", revision });
  const response = (revision: string, draft: string) => ({
    comparison: { revision, branch: "main", local: null, remote: null, base: null },
    push: [draft],
    pull: [],
    skipped: [],
    ahead: 1,
    behind: 0,
  });
  let finishOld!: (result: unknown) => void;
  call.mockReturnValueOnce(new Promise<unknown>((resolve) => (finishOld = resolve)));
  const preview = () => container.querySelector('[data-testid="sync-preview-result"]');
  const previewButton = () => container.querySelector<HTMLButtonElement>('[data-testid="sync-preview"]')!;
  configure("before");
  await mount();
  await click("versioning-nav-sync");
  await click("sync-preview");
  await render(null);
  await mount();
  expect(previewButton().disabled).toBe(true);
  await click("sync-preview");
  expect(call).toHaveBeenCalledTimes(1);

  configure("after");
  await mount();
  expect(previewButton().disabled).toBe(false);
  expect(preview()).toBeNull();
  call.mockResolvedValueOnce(response("after", "new.md"));
  await click("sync-preview");
  expect(preview()?.querySelector('[role="status"]')).not.toBeNull();
  await clickButton(button("切换为路径列表", preview()!));
  expect(preview()?.querySelector('button[title="new.md"][aria-pressed="true"]')).not.toBeNull();
  await act(async () => finishOld(response("before", "old.md")));
  expect(preview()?.querySelector('button[title="new.md"][aria-pressed="true"]')).not.toBeNull();
  expect(preview()?.querySelector('button[title="old.md"]')).toBeNull();
  expect(call).toHaveBeenCalledTimes(2);
});

test("冲突选择删除文件时应用前先确认，取消保留选择且不提交", async () => {
  data.set("sync.get", { remote: "fixture" });
  data.set("sync.status", { name: "conflict", detail: "draft.md" });
  data.set("conflicts.list", { conflict: { id: "conflict", files: [{ ...unit, kind: "whole", blocks: 0 }] } });
  data.set("conflicts.read", { path: "draft.md", kind: "whole", ours: { exists: true, preview: "本地" }, theirs: { exists: false } });
  await mount();
  await click("versioning-nav-sync");
  await click("sync-resolve");
  await click("whole-pick-theirs");
  await click("conflict-apply");
  const dialog = container.querySelector<HTMLDialogElement>("dialog[open]")!;
  expect(dialog.textContent).toContain("draft.md");
  await act(() => {
    dialog.dispatchEvent(new Event("cancel", { bubbles: true, cancelable: true }));
  });
  expect(container.querySelector("dialog[open]")).toBeNull();
  expect(container.querySelector('[data-testid="whole-pick-theirs"]')?.getAttribute("aria-checked")).toBe("true");
  expect(call).not.toHaveBeenCalled();
});

test.each(["查询刷新", "远端切换", "写入冲突"])("Git 清除认证因%s失效，只有重新确认才可提交最新修订", async (change) => {
  let remote = "https://git.example/first";
  data.set("sync.auth.get", { state: "configured", revision: "rev-1" });
  const rerender = () => render(<GitAuthPanel remote={remote} readOnly={false} />);
  await rerender();
  await clickButton(button("清除认证"));
  const confirm = () => button("清除认证", dialog());
  if (change === "写入冲突") {
    call.mockRejectedValueOnce(new CapabilityError("VERSION_CONFLICT", "凭据已更新"));
    await clickButton(confirm());
    expect(call).toHaveBeenCalledExactlyOnceWith("sync.auth.configure", { remote, expectedRevision: "rev-1", credential: { action: "clear" } }, { write: true });
  }
  if (change === "远端切换") remote = "https://git.example/second";
  else data.set("sync.auth.get", { state: "configured", revision: "rev-2" });
  await rerender();
  expect(dialog().textContent).toContain("重新确认");
  expect(confirm().disabled).toBe(true);
  await clickButton(confirm());
  expect(call).toHaveBeenCalledTimes(change === "写入冲突" ? 1 : 0);
  await clickButton(button("取消", dialog()));
  await clickButton(button("清除认证"));
  await clickButton(confirm());
  expect(call).toHaveBeenLastCalledWith("sync.auth.configure", { remote, expectedRevision: change === "远端切换" ? "rev-1" : "rev-2", credential: { action: "clear" } }, { write: true });
});

test.each(["VERSION_CONFLICT", "INTERNAL"])("会话 A 的晚到 %s 不影响会话 B 的删除确认", async (code) => {
  const useSession = (id: string) => data.set("conflicts.list", { conflict: { id, files: [{ ...unit, kind: "whole", blocks: 0 }] } });
  useSession("A");
  data.set("conflicts.read", { path: "draft.md", kind: "whole", ours: { exists: true, preview: "本地" }, theirs: { exists: false } });
  let reject!: (reason: unknown) => void;
  call.mockReturnValueOnce(new Promise<unknown>((_resolve, fail) => (reject = fail)));
  const rerender = () => render(<ConflictView onBack={() => {}} />);
  await rerender();
  await click("whole-pick-theirs");
  await click("conflict-apply");
  await clickButton(button("删除并同步", dialog()));
  useSession("B");
  await rerender();
  await act(async () => reject(new CapabilityError(code, "A 的旧错误")));
  expect(container.querySelector('[data-testid="conflict-message"]')).toBeNull();
  await click("whole-pick-theirs");
  await click("conflict-apply");
  expect(button("删除并同步", dialog()).disabled).toBe(false);
  await clickButton(button("删除并同步", dialog()));
  expect(call.mock.calls.map(([, input]) => input)).toEqual([
    { sessionId: "A", resolutions: [{ path: "draft.md", whole: "delete" }] },
    { sessionId: "B", resolutions: [{ path: "draft.md", whole: "delete" }] },
  ]);
});

test.each(["resolve", "cancel"] as const)("会话 A 的 %s 写入成功后，迟到的刷新回执保留 B 的文件与决策", async (action) => {
  const files = [{ path: "whole.txt", kind: "whole", blocks: 0 }, unit];
  data.set("conflicts.list", { conflict: { id: "A", files: [unit] } });
  data.set("conflicts.read:draft.md", { kind: "blocks", segments: [{ kind: "conflict", index: 0, base: "基线", ours: "本地", theirs: "远端" }] });
  data.set("conflicts.read:whole.txt", { kind: "whole", ours: { exists: true, preview: "本地" }, theirs: { exists: true, preview: "远端" } });
  let finishRefresh!: () => void;
  invalidateQueries.mockReturnValueOnce(new Promise<void>((resolve) => (finishRefresh = resolve)));
  const rerender = () => render(<ConflictView onBack={() => {}} />);
  await rerender();
  if (action === "resolve") await click("block-pick-ours");
  await click(action === "resolve" ? "conflict-apply" : "conflict-cancel");
  expect(call.mock.calls[0]?.[0]).toBe(`conflicts.${action}`);
  expect(invalidateQueries).toHaveBeenCalledOnce();

  data.set("conflicts.list", { conflict: { id: "B", files } });
  await rerender();
  await click("whole-pick-theirs");
  await clickButton(button("draft.md"));
  await click("block-pick-both");
  expect(button("draft.md").getAttribute("aria-current")).toBe("true");
  await act(() => finishRefresh());
  expect(button("draft.md").getAttribute("aria-current")).toBe("true");
  expect(container.querySelector('[data-testid="block-pick-both"]')?.getAttribute("aria-checked")).toBe("true");
  expect(container.querySelector('[data-testid="conflict-progress"]')?.textContent).toBe("已选 2 / 2");
  await clickButton(button("whole.txt"));
  expect(container.querySelector('[data-testid="whole-pick-theirs"]')?.getAttribute("aria-checked")).toBe("true");
});
