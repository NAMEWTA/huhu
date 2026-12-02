// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { VersioningModule } from "../src/ui/VersioningModule.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const data = vi.hoisted(() => new Map<string, unknown>());
const call = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
vi.mock("@huhu/workbench", () => ({
  CapabilityError: class CapabilityError extends Error {},
  useEngine: () => ({ vaultId: "fixture", call }),
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
  useCapability: (name: string) => ({ data: data.get(name), refetch: async () => undefined }),
}));

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  data.clear();
  call.mockClear();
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
