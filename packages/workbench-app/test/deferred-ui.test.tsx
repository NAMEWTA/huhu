// @vitest-environment jsdom
import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test, vi } from "vitest";
import { deferredUi } from "../src/deferred-ui.js";

function rootFixture() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  onTestFinished(async () => {
    await act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });
  return { root, host };
}

test("loaded renderer code is shared, but a revoked/unmounted pane cannot mount its late result", async () => {
  const { root, host } = rootFixture();
  const mounted = vi.fn();
  function Pane({ label }: { label: string }) {
    useLayoutEffect(() => {
      mounted(label);
    }, [label]);
    return <div>{label}</div>;
  }
  let resolve!: (value: typeof Pane) => void;
  const load = vi.fn(
    () =>
      new Promise<typeof Pane>((done) => {
        resolve = done;
      }),
  );
  const source = deferredUi("测试视图", load);
  const View = source.component;
  expect(load).not.toHaveBeenCalled();
  await act(() => root.render(<View label="旧来源" />));
  expect(host.textContent).toContain("正在加载测试视图");
  expect(source.preload()).toBe(source.preload());
  expect(load).toHaveBeenCalledTimes(1);
  await act(() => root.render(null));
  await act(() => resolve(Pane));
  expect(mounted).not.toHaveBeenCalled();
  expect(host.textContent).toBe("");
  await act(() => root.render(<View label="新来源" />));
  expect(mounted).toHaveBeenCalledExactlyOnceWith("新来源");
  expect(host.textContent).toBe("新来源");
  expect(load).toHaveBeenCalledTimes(1);
});

test("实际加载失败后重试共享导入，不泄漏内部错误或丢失视图参数", async () => {
  const { root, host } = rootFixture();
  function Pane({ label }: { label: string }) {
    return <div>{label}</div>;
  }
  const load = vi
    .fn<() => Promise<typeof Pane>>()
    .mockRejectedValueOnce(new Error("fixture internal path"))
    .mockResolvedValueOnce(Pane);
  const View = deferredUi("测试视图", load).component;
  await act(() => root.render(<View label="仍是原选择" />));
  expect(host.textContent).toContain("测试视图加载失败");
  expect(host.textContent).not.toContain("fixture internal path");
  const retry = [...host.querySelectorAll("button")].find((b) => b.textContent === "重试")!;
  await act(() => retry.click());
  expect(host.textContent).toBe("仍是原选择");
  expect(load).toHaveBeenCalledTimes(2);
});
