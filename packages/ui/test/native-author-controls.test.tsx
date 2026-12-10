// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { ExternalLink } from "lucide-react";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Dialog, MotionProvider } from "@huhu/ui";
import { Button, NewTabIconLink, useControlErrorMotion } from "@huhu/ui/controls";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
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
  await act(() => root.render(<NewTabIconLink href={href} label="打开文件页" icon={ExternalLink} controlSize="compact" />));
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

  await act(() =>
    root.render(
      <Dialog open title="紧凑" compact narrowGutters="compact" onClose={() => undefined}>
        正文
      </Dialog>,
    ),
  );
  expect(host.querySelector("dialog")).toBe(dialog);
  expect(dialog.getAttribute("data-dialog-narrow-gutters")).toBe("compact");
});
