// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { ExternalLink } from "lucide-react";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Button as RootButton, Dialog, EntryInput, IconButton, MotionProvider, Select } from "@huhu/ui";
import { ResizeHandle } from "@huhu/ui/resize-handle";
import {
  Button,
  CardActionButton,
  InitialAvatar,
  NewTabIconLink,
  useControlErrorMotion,
  useInitialTransition,
} from "@huhu/ui/controls";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  HTMLDialogElement.prototype.showModal ??= function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.removeAttribute("open");
  };
});

afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

test("保留原生新标签链接和真实 URL", async () => {
  const href = "https://example.invalid/workbench?view=files";
  await act(() =>
    root.render(<NewTabIconLink href={href} label="打开文件页" icon={ExternalLink} controlSize="compact" />),
  );
  const link = host.querySelector("a")!;
  expect(link.href).toBe(href);
  expect(link.target).toBe("_blank");
  expect(link.relList.contains("noopener")).toBe(true);
  expect(link.relList.contains("noreferrer")).toBe(true);
  expect(link.getAttribute("aria-label")).toBe("打开文件页");
  link.focus();
  expect(document.activeElement).toBe(link);
});

test("公开按钮保留浏览器拖动生命周期和 DataTransfer", async () => {
  const start = vi.fn();
  const end = vi.fn();
  await act(() =>
    root.render(
      <Button draggable onDragStart={start} onDragEnd={end}>
        拖动
      </Button>,
    ),
  );
  const button = host.querySelector("button")!;
  const dataTransfer = { effectAllowed: "move" };
  expect(button.draggable).toBe(true);
  act(() => {
    button.dispatchEvent(Object.assign(new Event("dragstart", { bubbles: true }), { dataTransfer }));
    button.dispatchEvent(Object.assign(new Event("dragend", { bubbles: true }), { dataTransfer }));
  });
  expect(start).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ dataTransfer }));
  expect(end).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ dataTransfer }));
});

test("整卡操作有名称，可聚焦，禁用时不会触发或提交表单", async () => {
  const open = vi.fn();
  const show = (disabled: boolean) =>
    act(() => root.render(<CardActionButton label="查看本月详情" aria-disabled={disabled} onClick={open} />));
  await show(true);
  const button = host.querySelector("button")!;
  expect(button.type).toBe("button");
  expect(button.getAttribute("aria-label")).toBe("查看本月详情");
  button.focus();
  expect(document.activeElement).toBe(button);
  button.click();
  expect(open).not.toHaveBeenCalled();
  await show(false);
  button.click();
  expect(open).toHaveBeenCalledOnce();
});

test("首字转场只移动一个字符，按实际尺寸定位，滚动立即撤下临时层", async () => {
  function Preview({ revision }: { revision: number }) {
    const initial = useInitialTransition({ value: "row", active: true, revision });
    return (
      <>
        <Button layout="choice" rowAppearance="inset" onClick={(event) => initial.capture(event.currentTarget)}>
          <InitialAvatar name="🌱示例" />
          示例
        </Button>
        <InitialAvatar name="🌱示例" detail ref={initial.destination} />
      </>
    );
  }
  const render = (revision: number) =>
    act(() =>
      root.render(
        <MotionProvider preference="full">
          <Preview revision={revision} />
        </MotionProvider>,
      ),
    );
  await render(0);
  const source = host.querySelector("button span")!;
  const detail = host.querySelector("[data-detail]")!;
  Object.assign(source, { getBoundingClientRect: () => ({ left: 15, top: 60, width: 29 }) });
  Object.assign(detail, { getBoundingClientRect: () => ({ left: 215, top: 40, width: 36 }) });
  const cancel = vi.fn();
  const animate = vi.fn(() => ({ finished: new Promise<void>(() => {}), cancel }));
  const previous = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Object.defineProperty(Element.prototype, "animate", { value: animate, configurable: true });
  try {
    host.querySelector("button")!.click();
    await render(1);
    expect(animate).toHaveBeenCalledWith(
      [expect.objectContaining({ transform: `translate(-200px, 20px) scale(${29 / 36})` }), expect.anything()],
      expect.objectContaining({ duration: 380 }),
    );
    const moving = document.querySelector(".hu-control-initial[data-moving]")!;
    expect(moving.textContent).toBe("🌱");
    expect(moving.childElementCount).toBe(0);
    source.dispatchEvent(new Event("scroll"));
    expect(moving.isConnected).toBe(false);
    expect(cancel).toHaveBeenCalledOnce();
  } finally {
    if (previous) Object.defineProperty(Element.prototype, "animate", previous);
    else Reflect.deleteProperty(Element.prototype, "animate");
  }
});

test("新的错误播放一次，减少动效即时取消并且恢复后不重播旧错误", async () => {
  const input = document.createElement("input");
  const cancel = vi.fn();
  const animate = vi.fn(() => ({ cancel }));
  Object.assign(input, { animate });
  const ref = { current: input };

  function ErrorMotion({ error }: { error: string | null }) {
    useControlErrorMotion(ref, error);
    return null;
  }

  const show = (error: string | null, reduced = false) =>
    act(() =>
      root.render(
        <MotionProvider preference={reduced ? "reduced" : "full"}>
          <ErrorMotion error={error} />
        </MotionProvider>,
      ),
    );

  await show(null);
  await show("失败");
  await show("失败");
  expect(animate).toHaveBeenCalledOnce();
  await show("失败", true);
  expect(cancel).toHaveBeenCalledOnce();
  await show("失败");
  expect(animate).toHaveBeenCalledOnce();
  await show(null);
  await show("失败");
  expect(animate).toHaveBeenCalledTimes(2);
  await show("另一个错误", true);
  expect(animate).toHaveBeenCalledTimes(2);
});

test("Dialog 的窄屏内距只在显式选用后绑定到原生对话框", async () => {
  await act(() =>
    root.render(
      <Dialog open title="普通" onClose={() => undefined}>
        正文
      </Dialog>,
    ),
  );
  const dialog = host.querySelector("dialog")!;
  expect(dialog.hasAttribute("data-dialog-narrow-gutters")).toBe(false);
  expect(dialog.hasAttribute("data-form-width")).toBe(false);

  await act(() =>
    root.render(
      <Dialog open title="紧凑" compact formWidth="narrow" narrowGutters="compact" onClose={() => undefined}>
        正文
      </Dialog>,
    ),
  );
  expect(host.querySelector("dialog")).toBe(dialog);
  expect(dialog.getAttribute("data-dialog-narrow-gutters")).toBe("compact");
  expect(dialog.getAttribute("data-form-width")).toBe("narrow");
});

test("根入口和控件入口共享实现，运行时也不接受外部样式和类名", async () => {
  expect(RootButton).toBe(Button);
  const extra: Record<string, unknown> = { className: "private-row", style: { background: "red", outline: "none" } };
  const choose = vi.fn();
  await act(() =>
    root.render(
      <>
        <RootButton {...extra} layout="choice" aria-pressed onClick={choose}>
          选择
        </RootButton>
        <IconButton {...extra} disclosure="down" icon={ExternalLink} label="展开" />
        <Select {...extra} aria-label="目录">
          <option>全部</option>
        </Select>
        <EntryInput {...extra} variant="pill" aria-label="快速录入" />
      </>,
    ),
  );
  const controls = host.querySelectorAll("button, select, input");
  expect(controls).toHaveLength(4);
  for (const control of controls) {
    expect(control.classList.contains("private-row")).toBe(false);
    expect(control.hasAttribute("style")).toBe(false);
  }
  const button = host.querySelector("button")!;
  expect(button.dataset["buttonLayout"]).toBe("choice");
  expect(button.getAttribute("aria-pressed")).toBe("true");
  button.click();
  expect(choose).toHaveBeenCalledTimes(1);
  await act(() =>
    root.render(
      <RootButton layout="choice" loading onClick={choose}>
        选择
      </RootButton>,
    ),
  );
  const pending = host.querySelector("button")!;
  expect(pending.disabled).toBe(true);
  expect(pending.getAttribute("aria-busy")).toBe("true");
  pending.click();
  expect(choose).toHaveBeenCalledTimes(1);
});

test("工作区分隔条只读取布局坐标，保留方向、键盘事件和可访问数值", async () => {
  const onKeyDown = vi.fn();
  const bounds = { left: 24, top: 0, width: 12, height: 120, background: "red" };
  await act(() =>
    root.render(
      <ResizeHandle
        variant="overlay"
        bounds={bounds}
        aria-orientation="vertical"
        aria-label="宽度"
        aria-valuemin={10}
        aria-valuemax={90}
        aria-valuenow={40}
        onKeyDown={onKeyDown}
      />,
    ),
  );
  const handle = host.querySelector<HTMLElement>('[role="separator"]')!;
  expect(handle.tabIndex).toBe(0);
  expect(handle.style.left).toBe("24px");
  expect(handle.style.background).toBe("");
  expect(handle.getAttribute("aria-valuenow")).toBe("40");
  expect(handle.getAttribute("aria-orientation")).toBe("vertical");
  handle.focus();
  handle.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }));
  expect(onKeyDown).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ key: "ArrowRight" }));
});
