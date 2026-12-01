// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const fixture = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("../src/engine-client/react.js", () => ({ useEngine: () => ({ call: fixture.call }) }));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const { SystemDeleteDialog } = await import("../src/resources/SystemDeleteDialog.js");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  fixture.call.mockReset();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const buttons = () => [...container.querySelectorAll<HTMLButtonElement>(".hu-modal-footer button")].map((button) => button.textContent);

test("移到回收站：取消在左，危险操作在右，没有永久删除警告", async () => {
  await act(() => root.render(<SystemDeleteDialog capability="notes.delete" entries={[{ path: "a.md", input: { id: "a" } }]} onClose={() => undefined} />));
  expect(buttons()).toEqual(["取消", "移到系统回收站"]);
  expect(container.textContent).not.toContain("此操作无法撤销");
});

test("系统拒收后进入永久删除：仍是取消在左、永久删除在右，并显示红字警告", async () => {
  fixture.call.mockResolvedValueOnce({ status: "confirm-permanent", path: "a.md", token: "t", revision: "r" });
  await act(() => root.render(<SystemDeleteDialog capability="notes.delete" entries={[{ path: "a.md", input: { id: "a" } }]} onClose={() => undefined} />));
  await act(async () => container.querySelector<HTMLButtonElement>(".hu-btn-danger")!.click());
  expect(buttons()).toEqual(["取消", "永久删除"]);
  const warning = container.querySelector(".hu-field-error");
  expect(warning?.textContent).toBe("此操作无法撤销");
  expect(warning?.getAttribute("role")).toBe("alert");
  expect(document.activeElement?.textContent).toBe("取消");
});
