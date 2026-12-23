// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "../../ui/test/fake-animate.js";

const fixture = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("../src/engine-client/react.js", () => ({ useEngine: () => ({ call: fixture.call }) }));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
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
  removeFakeAnimate();
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const buttons = () =>
  [...container.querySelectorAll<HTMLButtonElement>(".hu-modal-footer button")].map((button) => button.textContent);

test("移到回收站：取消在左，危险操作在右，没有永久删除警告", async () => {
  await act(() =>
    root.render(
      <SystemDeleteDialog
        capability="notes.delete"
        entries={[{ path: "a.md", input: { id: "a" } }]}
        onClose={() => undefined}
      />,
    ),
  );
  expect(buttons()).toEqual(["取消", "移到系统回收站"]);
  expect(container.querySelector(".hu-modal-footer .hu-btn-ghost")?.textContent).toBe("取消");
  expect(container.textContent).not.toContain("此操作无法撤销");
});

test("系统拒收后进入永久删除：仍是取消在左、永久删除在右，并显示红字警告", async () => {
  fixture.call.mockResolvedValueOnce({ status: "confirm-permanent", path: "a.md", token: "t", revision: "r" });
  await act(() =>
    root.render(
      <SystemDeleteDialog
        capability="notes.delete"
        entries={[{ path: "a.md", input: { id: "a" } }]}
        onClose={() => undefined}
      />,
    ),
  );
  await act(async () => container.querySelector<HTMLButtonElement>(".hu-btn-danger")!.click());
  expect(buttons()).toEqual(["取消", "永久删除"]);
  const warning = container.querySelector(".hu-field-error");
  expect(warning?.textContent).toBe("回收站不可用。此操作无法撤销。");
  expect(warning?.getAttribute("role")).toBe("alert");
  expect(document.activeElement?.textContent).toBe("取消");
});

const entries = [{ path: ".huhu/tasks/items/a.md", title: "想法甲", input: { id: "a", expectedVersion: "1" } }];
const dialogEl = () => container.querySelector<HTMLDialogElement>("dialog")!;
const danger = () => container.querySelector<HTMLButtonElement>(".hu-btn-danger")!;
const cancelButton = () => [...container.querySelectorAll<HTMLButtonElement>(".hu-modal-footer button")][0]!;
const targets = () => container.querySelector('[aria-label="删除对象"]')!;

test("初始焦点固定在取消，加粗显示原始标题", async () => {
  const description = "此前转换生成的笔记、任务或档案会保留。";
  await act(() =>
    root.render(
      <SystemDeleteDialog
        capability="tasks.delete"
        entries={entries}
        description={description}
        onClose={() => undefined}
      />,
    ),
  );
  expect(document.activeElement).toBe(cancelButton());
  expect(targets().querySelector("strong")?.textContent).toBe("想法甲");
  expect(targets().textContent).toBe("想法甲");
  expect(targets().querySelector("li")).toBeNull();
  expect(container.textContent).toContain(description);
});

test("文件没有单独标题时显示完整路径以区分同名文件", async () => {
  const paths = ["甲/同名.md", "乙/同名.md"];
  await act(() =>
    root.render(
      <SystemDeleteDialog
        capability="notes.delete"
        entries={paths.map((path) => ({ path, input: { path } }))}
        onClose={() => undefined}
      />,
    ),
  );
  expect([...targets().querySelectorAll("strong")].map((element) => element.textContent)).toEqual(paths);
  expect(targets().querySelector("li")).toBeNull();
});

test("遮罩不会关闭，Esc 与取消保留记录且不写入", async () => {
  const onClose = vi.fn();
  await act(() => root.render(<SystemDeleteDialog capability="tasks.delete" entries={entries} onClose={onClose} />));
  act(() => void dialogEl().dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: -5, clientY: -5 })));
  expect(onClose).not.toHaveBeenCalled();
  act(() => void dialogEl().dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(fixture.call).not.toHaveBeenCalled();
});

test("取消同样不写入，并在退出动画结束后才通知调用方", async () => {
  const animations: FakeAnimation[] = installFakeAnimate();
  const onClose = vi.fn();
  await act(() => root.render(<SystemDeleteDialog capability="tasks.delete" entries={entries} onClose={onClose} />));
  expect(animations[0]?.frames).toEqual([
    { opacity: 0.25, transform: "translateY(10px)" },
    { opacity: 1, transform: "none" },
  ]);
  expect(animations[0]?.options.duration).toBe(180);
  act(() => cancelButton().click());
  expect(dialogEl().hasAttribute("data-closing")).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => animations.forEach((animation) => animation.finish()));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(fixture.call).not.toHaveBeenCalled();
});

test("忙碌时 Esc、取消、关闭和重复点击都不会重入，回执后只关闭一次并逐条回报 removed", async () => {
  let finish!: (value: unknown) => void;
  fixture.call.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  const onClose = vi.fn();
  const onRemoved = vi.fn();
  await act(() =>
    root.render(
      <SystemDeleteDialog capability="tasks.delete" entries={entries} onClose={onClose} onRemoved={onRemoved} />,
    ),
  );
  await act(async () => danger().click());
  expect(danger().disabled).toBe(true);
  expect(cancelButton().disabled).toBe(true);
  act(() => void dialogEl().dispatchEvent(new Event("cancel", { cancelable: true })));
  act(() => container.querySelector<HTMLButtonElement>("button[aria-label=关闭]")!.click());
  danger().dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(onClose).not.toHaveBeenCalled();
  expect(fixture.call).toHaveBeenCalledTimes(1);
  await act(async () => finish({ status: "removed", path: ".huhu/tasks/items/a.md" }));
  expect(onRemoved).toHaveBeenCalledWith({ status: "removed", path: ".huhu/tasks/items/a.md" });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("失败保留对象、显示可读错误并可以重试，成功前不回报 removed", async () => {
  fixture.call.mockRejectedValueOnce(new Error("对象版本已变化，请刷新后重试"));
  const onRemoved = vi.fn();
  const onClose = vi.fn();
  await act(() =>
    root.render(
      <SystemDeleteDialog capability="tasks.delete" entries={entries} onClose={onClose} onRemoved={onRemoved} />,
    ),
  );
  await act(async () => danger().click());
  expect(container.querySelector(".hu-field-error")?.textContent).toBe("对象版本已变化，请刷新后重试");
  expect(targets().querySelector("strong")?.textContent).toBe("想法甲");
  expect(onRemoved).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(danger().disabled).toBe(false);
  fixture.call.mockResolvedValueOnce({ status: "removed", path: ".huhu/tasks/items/a.md" });
  await act(async () => danger().click());
  expect(fixture.call).toHaveBeenCalledTimes(2);
  expect(onRemoved).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("拒收后二次确认：先不再写入，焦点回到取消；用户确认永久删除才带令牌再次写入", async () => {
  fixture.call.mockResolvedValueOnce({
    status: "confirm-permanent",
    path: ".huhu/tasks/items/a.md",
    token: "t1",
    revision: "r1",
  });
  const onRemoved = vi.fn();
  const onClose = vi.fn();
  await act(() =>
    root.render(
      <SystemDeleteDialog capability="tasks.delete" entries={entries} onClose={onClose} onRemoved={onRemoved} />,
    ),
  );
  danger().focus();
  await act(async () => danger().click());
  expect(fixture.call).toHaveBeenCalledTimes(1);
  expect(onRemoved).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(cancelButton());
  expect(container.querySelector(".hu-field-error")?.textContent).toBe("回收站不可用。此操作无法撤销。");
  expect(danger().textContent).toBe("永久删除");
  expect(targets().querySelector("strong")?.textContent).toBe("想法甲");
  expect(targets().querySelector("small")?.textContent).toBe(".huhu/tasks/items/a.md");

  fixture.call.mockResolvedValueOnce({ status: "removed", path: ".huhu/tasks/items/a.md" });
  await act(async () => danger().click());
  expect(fixture.call).toHaveBeenLastCalledWith(
    "tasks.delete",
    { id: "a", expectedVersion: "1", confirmation: { token: "t1", revision: "r1" } },
    { write: true },
  );
  expect(onRemoved).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("拒收后选择取消：记录保留，不回报 removed", async () => {
  fixture.call.mockResolvedValueOnce({
    status: "confirm-permanent",
    path: ".huhu/tasks/items/a.md",
    token: "t1",
    revision: "r1",
  });
  const onRemoved = vi.fn();
  const onClose = vi.fn();
  await act(() =>
    root.render(
      <SystemDeleteDialog capability="tasks.delete" entries={entries} onClose={onClose} onRemoved={onRemoved} />,
    ),
  );
  await act(async () => danger().click());
  act(() => cancelButton().click());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onRemoved).not.toHaveBeenCalled();
  expect(fixture.call).toHaveBeenCalledTimes(1);
});

test("Esc 取消之后的退出动画里，Enter/点击危险按钮不再发起任何删除", async () => {
  const animations: FakeAnimation[] = installFakeAnimate();
  const onClose = vi.fn();
  await act(() => root.render(<SystemDeleteDialog capability="tasks.delete" entries={entries} onClose={onClose} />));
  const confirm = danger();
  act(() => void dialogEl().dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(dialogEl().hasAttribute("inert")).toBe(true);
  await act(async () => confirm.click());
  expect(fixture.call).not.toHaveBeenCalled();
  await act(async () => animations.forEach((animation) => animation.finish()));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(fixture.call).not.toHaveBeenCalled();
});

test("拒收后的二次确认同样：取消动画中点「永久删除」不带令牌写入", async () => {
  const animations: FakeAnimation[] = installFakeAnimate();
  fixture.call.mockResolvedValueOnce({
    status: "confirm-permanent",
    path: ".huhu/tasks/items/a.md",
    token: "t1",
    revision: "r1",
  });
  await act(() =>
    root.render(<SystemDeleteDialog capability="tasks.delete" entries={entries} onClose={() => undefined} />),
  );
  await act(async () => danger().click());
  expect(danger().textContent).toBe("永久删除");
  act(() => void dialogEl().dispatchEvent(new Event("cancel", { cancelable: true })));
  await act(async () => danger().click());
  expect(fixture.call).toHaveBeenCalledTimes(1);
  await act(async () => animations.forEach((animation) => animation.finish()));
});
