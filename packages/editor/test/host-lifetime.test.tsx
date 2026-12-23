// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { listenForDocumentHash, readOnlyLeases } from "../src/rich/host-lifetime";
import { MermaidBlock } from "../src/MermaidBlock";

const mermaid = vi.hoisted(() => ({
  initialize: vi.fn(),
  render: vi.fn(async (_id: string, _source: string, _container: HTMLElement) => ({ svg: "<svg></svg>" })),
}));
vi.mock("mermaid", () => ({ default: mermaid }));
afterEach(() => {
  cleanup();
  mermaid.render.mockClear();
  vi.restoreAllMocks();
});

test("hashchange 只由活动编辑器接收，最后一个根退出时移除监听", () => {
  const add = vi.spyOn(window, "addEventListener");
  const off = vi.spyOn(window, "removeEventListener");
  const a = document.body.appendChild(document.createElement("div"));
  const b = document.body.appendChild(document.createElement("div"));
  const first = vi.fn(),
    second = vi.fn();
  const releaseA = listenForDocumentHash(a, first);
  const releaseB = listenForDocumentHash(b, second);
  window.dispatchEvent(new Event("hashchange"));
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledOnce();
  b.setAttribute("inert", "");
  window.dispatchEvent(new Event("hashchange"));
  expect(first).toHaveBeenCalledOnce();
  releaseA();
  releaseB();
  releaseB();
  expect(add.mock.calls.filter(([name]) => name === "hashchange")).toHaveLength(1);
  expect(off.mock.calls.filter(([name]) => name === "hashchange")).toHaveLength(1);
  a.remove();
  b.remove();
});

test("编辑区和批注面板分别持有只读状态，重复释放不影响其他持有者", () => {
  const sync = vi.fn();
  const acquire = readOnlyLeases(sync);
  const a = acquire(),
    b = acquire();
  b();
  b();
  expect(sync.mock.calls).toEqual([[true]]);
  a();
  expect(sync.mock.calls).toEqual([[true], [false]]);
});

test("Mermaid 同主题只初始化一次，图表卸载不残留渲染容器", async () => {
  const { container, unmount } = render(
    <>
      <MermaidBlock source="graph TD;A-->B" />
      <MermaidBlock source="graph TD;C-->D" />
    </>,
  );
  await waitFor(() => expect(container.querySelectorAll("svg")).toHaveLength(2));
  expect(mermaid.initialize).toHaveBeenCalledExactlyOnceWith({
    securityLevel: "strict",
    startOnLoad: false,
    theme: "default",
  });
  expect(mermaid.render).toHaveBeenCalledTimes(2);
  for (const [, , temporary] of mermaid.render.mock.calls) expect(temporary.isConnected).toBe(false);
  unmount();
  expect(document.body.querySelector("svg")).toBeNull();
});

test("Mermaid 渲染拒绝时移除 render 收到的临时容器", async () => {
  mermaid.render.mockRejectedValueOnce(new Error("解析失败"));
  const { findByRole } = render(<MermaidBlock source="broken" />);
  expect((await findByRole("alert")).textContent).toContain("解析失败");
  const temporary = mermaid.render.mock.calls[0]![2];
  expect(temporary.isConnected).toBe(false);
});

test("Mermaid 卸载后渲染迟到，完成时仍移除临时容器", async () => {
  let finish!: (result: { svg: string }) => void;
  const pending = new Promise<{ svg: string }>((resolve) => {
    finish = resolve;
  });
  mermaid.render.mockReturnValueOnce(pending);
  const { unmount } = render(<MermaidBlock source="graph TD;E-->F" />);
  await waitFor(() => expect(mermaid.render).toHaveBeenCalledOnce());
  const temporary = mermaid.render.mock.calls[0]![2];
  expect(temporary.isConnected).toBe(true);
  unmount();
  finish({ svg: "<svg></svg>" });
  await waitFor(() => expect(temporary.isConnected).toBe(false));
});
