// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, createRef, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Button, ContentButton } from "@huhu/ui/controls";
import { copyDeferredText, readClipboardText } from "../src/components/clipboard.js";
import { ChoiceSegmented } from "../src/components/controls.js";
import { ThemeSwitch } from "../src/components/ThemeSwitch.js";
import { MotionProvider } from "../src/components/motion.js";
import { CrossfadeSwitch } from "../src/components/CrossfadeSwitch.js";
import { appearanceController } from "../src/theme.js";
import { CopyFeedbackButton, showWorkbenchFeedback, WorkbenchToaster } from "../src/components/feedback.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  HTMLDialogElement.prototype.showModal ??= function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.removeAttribute("open");
  };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("主题按钮以单个图标显示当前模式，粒子中途反向并保留焦点，减少动效直接落定", async () => {
  const change = vi.fn();
  const render = (dark: boolean, reduced = false) =>
    act(() =>
      root.render(
        <MotionProvider preference={reduced ? "reduced" : "full"}>
          <ThemeSwitch dark={dark} onChange={change} />
        </MotionProvider>,
      ),
    );
  await render(false);
  const button = host.querySelector("button")!;
  const icon = button.querySelector("svg")!;
  const shape = () => icon.querySelector("path")!.getAttribute("d");
  const sun = shape();
  expect(sun).toBeTruthy();
  expect(button.querySelectorAll("svg")).toHaveLength(1);
  expect(button.title).toBe("切换到深色");
  button.focus();
  button.click();
  expect(change).toHaveBeenLastCalledWith(true);
  await render(true);
  expect(button.getAttribute("aria-pressed")).toBe("true");
  expect(button.title).toBe("切换到浅色");
  vi.advanceTimersByTime(190);
  const middle = shape();
  expect(middle).not.toBe(sun);
  button.click();
  expect(change).toHaveBeenLastCalledWith(false);
  await render(false);
  expect(shape()).toBe(middle);
  vi.advanceTimersByTime(450);
  expect(shape()).toBe(sun);
  expect(document.activeElement).toBe(button);
  expect(button.querySelector("svg")).toBe(icon);

  button.click();
  await render(true);
  vi.advanceTimersByTime(100);
  await render(true, true);
  const moon = shape();
  expect(moon).not.toBe(sun);
  expect(moon).not.toBe(middle);
  vi.advanceTimersByTime(500);
  expect(shape()).toBe(moon);
  expect(change).toHaveBeenCalledTimes(3);
  expect(button.getAttribute("aria-pressed")).toBe("true");
});

test("完成圆点和圆形提交图标的网格轨道在整个命中区内居中", () => {
  const css = readFileSync(new FileURL("../src/styles/components/content-controls.css", import.meta.url), "utf8");
  const rule = css.match(/:is\(\.hu-control-completion, \.hu-control-round-submit\)\s*\{([^}]*)\}/)?.[1];
  expect(rule).toContain("place-content: center");
  expect(rule).toContain("place-items: center");
});

test("列表选项可用指针选中，输入保持焦点和活动后代", async () => {
  const choose = vi.fn();
  await act(() =>
    root.render(
      <>
        <input role="combobox" aria-controls="results" aria-expanded="true" aria-activedescendant="result" />
        <div id="results" role="listbox">
          <ContentButton variant="option" id="result" aria-selected onClick={choose}>
            搜索结果
          </ContentButton>
        </div>
      </>,
    ),
  );
  const input = host.querySelector("input")!;
  const option = host.querySelector<HTMLButtonElement>('[role="option"]')!;
  input.focus();
  const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  act(() => void option.dispatchEvent(down));
  expect(down.defaultPrevented).toBe(true);
  expect(option.tabIndex).toBe(-1);
  expect(option.id).toBe(input.getAttribute("aria-activedescendant"));
  expect(option.getAttribute("aria-selected")).toBe("true");
  act(() => option.click());
  expect(choose).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(input);
});

function pendingWrite() {
  let finish!: () => void;
  const result = new Promise<void>((resolve) => {
    finish = resolve;
  });
  return { result, finish };
}

test.each([
  [undefined, "当前页面无法访问剪贴板"],
  [
    {
      writeText: async () => {
        throw new DOMException("denied", "NotAllowedError");
      },
    },
    "剪贴板访问被拒绝",
  ],
] as const)("页面无法写入剪贴板时提供可选中文本（%s）", async (clipboard, description) => {
  vi.stubGlobal("navigator", { clipboard });
  await act(async () => root.render(<CopyFeedbackButton label="复制路径" value="Notes/联验.md" />));
  await act(async () => host.querySelector("button")!.click());
  const dialog = document.querySelector('[data-testid="manual-copy"]');
  const text = dialog?.querySelector("textarea");
  expect(dialog?.textContent).toContain(description);
  expect(text?.readOnly).toBe(true);
  expect(text?.value).toBe("Notes/联验.md");
  expect(document.activeElement).toBe(text);
  expect(text?.selectionStart).toBe(0);
  expect(text?.selectionEnd).toBe(text?.value.length);
  expect(host.querySelector('.hu-copy-feedback[data-status="success"] .lucide-check')).toBeNull();
});

test("浏览器缺少剪贴板时不读取秘密，原生复制等待写入完成", async () => {
  vi.stubGlobal("navigator", {});
  const read = vi.fn(async () => "合成密码");
  await expect(copyDeferredText(read)).resolves.toBe("unavailable");
  expect(read).not.toHaveBeenCalled();
  await expect(readClipboardText()).resolves.toEqual({ status: "unavailable" });
  vi.stubGlobal("navigator", {
    clipboard: {
      readText: async () => {
        throw new DOMException("denied", "NotAllowedError");
      },
    },
  });
  await expect(readClipboardText()).resolves.toEqual({ status: "denied" });

  const write = pendingWrite();
  const native = vi.fn(() => write.result);
  const settled = vi.fn();
  const result = copyDeferredText(read, native).then(settled);
  await Promise.resolve();
  expect(native).toHaveBeenCalledWith("合成密码");
  expect(settled).not.toHaveBeenCalled();
  write.finish();
  await result;
  expect(settled).toHaveBeenCalledWith("copied");
});

test("等待真实结果，重复触发只执行一次，成功使用原槽并停留 1000ms", async () => {
  const write = pendingWrite();
  const onCopy = vi.fn(() => write.result);
  await act(async () => root.render(<CopyFeedbackButton label="复制路径" onCopy={onCopy} />));
  const button = host.querySelector("button")!;
  button.focus();
  await act(async () => {
    button.click();
    button.click();
  });
  expect(onCopy).toHaveBeenCalledTimes(1);
  expect(button.getAttribute("aria-busy")).toBe("true");
  expect(button.querySelector(".lucide-copy")).not.toBeNull();
  expect(host.querySelector('[role="status"]')?.textContent).toContain("正在复制");
  await act(async () => vi.advanceTimersByTime(1200));
  expect(button.closest(".hu-copy-feedback")?.getAttribute("data-status")).toBe("pending");

  await act(async () => write.finish());
  expect(host.querySelector("button")).toBe(button);
  expect(document.activeElement).toBe(button);
  expect(button.closest(".hu-copy-feedback")?.getAttribute("data-status")).toBe("success");
  expect(host.querySelector('[role="status"]')?.textContent).toContain("已复制");
  await act(async () => vi.advanceTimersByTime(999));
  expect(button.closest(".hu-copy-feedback")?.getAttribute("data-status")).toBe("success");
  await act(async () => vi.advanceTimersByTime(1));
  expect(button.querySelector(".lucide-copy")).not.toBeNull();
});

test("返回失败或拒绝时给出错误，重试成功后清除错误", async () => {
  const onCopy = vi
    .fn<() => Promise<boolean>>()
    .mockResolvedValueOnce(false)
    .mockRejectedValueOnce(new Error("denied"))
    .mockResolvedValueOnce(true);
  await act(async () => root.render(<CopyFeedbackButton label="复制路径" onCopy={onCopy} />));
  const button = host.querySelector("button")!;
  const status = host.querySelector('[role="status"]');
  await act(async () => button.click());
  expect(status?.textContent).toBe("复制失败，可重试");
  await act(async () => button.click());
  expect(status?.textContent).toBe("复制失败，可重试");
  await act(async () => button.click());
  expect(status?.textContent).toBe("已复制");
});

test("带文字的按钮支持原生禁用和局部成功、拒绝文案", async () => {
  const denied = new DOMException("denied", "NotAllowedError");
  const onCopy = vi.fn<() => Promise<void>>().mockRejectedValueOnce(denied).mockResolvedValueOnce(undefined);
  const errorMessage = vi.fn(() => "剪贴板权限不足。");
  const render = (disabled: boolean) =>
    root.render(
      <CopyFeedbackButton
        label="复制地址"
        text="本机地址"
        disabled={disabled}
        onCopy={onCopy}
        successMessage="已复制地址。"
        errorMessage={errorMessage}
      />,
    );
  await act(async () => render(true));
  const button = host.querySelector("button")!;
  const status = host.querySelector('[role="status"]')!;
  expect(button.textContent).toBe("本机地址");
  expect(button.getAttribute("aria-label")).toBe("复制地址");
  expect(button.disabled).toBe(true);
  await act(async () => button.click());
  expect(onCopy).not.toHaveBeenCalled();

  await act(async () => render(false));
  button.focus();
  await act(async () => button.click());
  expect(errorMessage).toHaveBeenCalledWith(denied);
  expect(status.textContent).toBe("剪贴板权限不足。");
  expect(status.hasAttribute("data-visible")).toBe(true);
  await act(async () => button.click());
  expect(status.textContent).toBe("已复制地址。");
  expect(status.hasAttribute("data-visible")).toBe(true);
  expect(document.activeElement).toBe(button);
  expect(button.closest(".hu-copy-feedback")?.getAttribute("data-status")).toBe("success");
});

test("卸载清理复位计时，迟到的成功不为随后挂载的按钮显示对勾", async () => {
  const write = pendingWrite();
  await act(async () => root.render(<CopyFeedbackButton key="first" label="复制路径" onCopy={() => write.result} />));
  await act(async () => host.querySelector("button")!.click());
  await act(async () => root.render(<CopyFeedbackButton key="next" label="复制名称" onCopy={() => true} />));
  await act(async () => write.finish());
  expect(vi.getTimerCount()).toBe(0);
  expect(host.querySelector('.hu-copy-feedback[data-status="success"] .lucide-check')).toBeNull();

  await act(async () => host.querySelector("button")!.click());
  expect(vi.getTimerCount()).toBe(1);
  await act(async () => root.render(null));
  expect(vi.getTimerCount()).toBe(0);
});

test("作者按钮在业务网格中保留名称、焦点引用、表单提交与忙碌状态", async () => {
  const clicked = vi.fn();
  const submitted = vi.fn();
  const ref = createRef<HTMLButtonElement>();
  function render(disabled: boolean, loading: boolean) {
    return root.render(
      <form
        style={{ display: "grid", gap: "var(--space-2)" }}
        onSubmit={(event) => {
          event.preventDefault();
          submitted();
        }}
      >
        <Button variant="ghost" type="submit" ref={ref} onClick={clicked} disabled={disabled} loading={loading}>
          恢复默认外观
        </Button>
      </form>,
    );
  }

  await act(async () => render(false, false));
  const button = ref.current!;
  expect(button.textContent).toBe("恢复默认外观");
  button.focus();
  expect(document.activeElement).toBe(button);
  await act(async () => button.click());
  expect(clicked).toHaveBeenCalledTimes(1);
  expect(submitted).toHaveBeenCalledTimes(1);
  for (const loading of [true, false]) {
    await act(async () => render(!loading, loading));
    expect(ref.current).toBe(button);
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe(loading ? "true" : null);
    await act(async () => button.click());
  }
  expect(clicked).toHaveBeenCalledTimes(1);
  expect(submitted).toHaveBeenCalledTimes(1);
});

test("分段指示条以首个选中项为起点，后续不同宽度只更新变换", async () => {
  const dimensions = { short: { left: 0, width: 36 }, long: { left: 36, width: 80 } };
  const left = vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    return dimensions[this.textContent?.trim() as keyof typeof dimensions]?.left ?? 0;
  });
  const width = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return dimensions[this.textContent?.trim() as keyof typeof dimensions]?.width ?? 0;
  });
  try {
    const items = Object.keys(dimensions).map((id) => ({ id, label: id }));
    const render = (value: string, activeKey = "controls") =>
      act(async () =>
        root.render(
          <CrossfadeSwitch
            activeKey={activeKey}
            mode="instant"
            panes={[
              { key: "controls", node: <ChoiceSegmented items={items} value={value} onChange={() => undefined} /> },
              { key: "other", node: <p>其他页面</p> },
            ]}
          />,
        ),
      );
    await render("long");
    const indicator = host.querySelector<HTMLElement>(".hu-segmented-indicator")!;
    const tablist = indicator.parentElement!;
    expect(tablist.hasAttribute("data-indicator-ready")).toBe(false);
    await act(async () => vi.advanceTimersByTime(40));
    expect(tablist.hasAttribute("data-indicator-ready")).toBe(true);
    expect(indicator.style.transform).toBe("translateX(36px) scaleX(1)");
    expect(indicator.style.width).toBe("80px");
    await render("short");
    expect(host.querySelector(".hu-segmented-indicator")).toBe(indicator);
    expect(indicator.style.transform).toBe("translateX(0px) scaleX(0.45)");
    expect(indicator.style.width).toBe("80px");

    await render("short", "other");
    expect(tablist.hasAttribute("data-indicator-ready")).toBe(false);
    await render("long");
    expect(tablist.hasAttribute("data-indicator-ready")).toBe(false);
    expect(indicator.style.transform).toBe("translateX(36px) scaleX(1)");
    await act(async () => vi.advanceTimersByTime(40));
    expect(tablist.hasAttribute("data-indicator-ready")).toBe(true);
  } finally {
    left.mockRestore();
    width.mockRestore();
  }
});

test("反馈宿主订阅已应用外观，主题改变时保留同一个宿主", async () => {
  const appearance = appearanceController();
  const original = appearance.get();
  try {
    await act(() => {
      appearance.set({ ...original, mode: "light" });
      root.render(<WorkbenchToaster />);
    });
    await act(() => showWorkbenchFeedback("主题切换"));
    await act(async () => vi.advanceTimersByTime(1));
    const toaster = host.querySelector("[data-sonner-toaster]");
    expect(toaster?.getAttribute("data-sonner-theme")).toBe("light");
    await act(() => appearance.set({ ...original, mode: "dark" }));
    expect(toaster?.getAttribute("data-sonner-theme")).toBe("dark");
    expect(host.querySelector("[data-sonner-toaster]")).toBe(toaster);
  } finally {
    await act(() => appearance.set(original));
  }
});

test("footer actions keep their busy indicator and read navigation preserves the real accessible action", async () => {
  const click = vi.fn();
  await act(() =>
    root.render(
      <>
        <Button variant="ghost" layout="footer-action" loading onClick={click}>
          清除已读
        </Button>
        <Button variant="ghost" layout="footer-link" onClick={click}>
          通知中心
        </Button>
        <ContentButton variant="navigation" readState="unread" aria-description="未读" onClick={click}>
          新通知
        </ContentButton>
        <ContentButton variant="navigation" readState="read" aria-description="已读" onClick={click}>
          已读通知
        </ContentButton>
        <ContentButton variant="navigation">普通导航</ContentButton>
      </>,
    ),
  );
  const [busy, link, unread, read, navigation] = [...host.querySelectorAll("button")];
  expect(busy!.dataset.buttonLayout).toBe("footer-action");
  expect(busy!.getAttribute("aria-busy")).toBe("true");
  expect(busy!.disabled).toBe(true);
  expect(busy!.querySelector(".hu-control-icon.hu-spin")).not.toBeNull();
  expect(busy!.textContent).toBe("清除已读");
  busy!.click();
  expect(click).not.toHaveBeenCalled();
  expect(link!.dataset.buttonLayout).toBe("footer-link");
  expect(unread!.dataset.contentRead).toBe("unread");
  expect(unread!.getAttribute("aria-description")).toBe("未读");
  expect(read!.dataset.contentRead).toBe("read");
  expect(read!.getAttribute("aria-description")).toBe("已读");
  expect(navigation!.hasAttribute("data-content-read")).toBe(false);
  unread!.focus();
  expect(document.activeElement).toBe(unread);
  unread!.click();
  expect(click).toHaveBeenCalledOnce();
});
