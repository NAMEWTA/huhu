// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { listenForDocumentHash, readOnlyLeases } from "../src/rich/host-lifetime";
import { MermaidBlock } from "../src/MermaidBlock";

const mermaid = vi.hoisted(() => ({ initialize: vi.fn(), render: vi.fn(async () => ({ svg: "<svg></svg>" })) }));
vi.mock("mermaid", () => ({ default: mermaid }));
afterEach(() => {
  cleanup();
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
  expect(mermaid.initialize).toHaveBeenCalledExactlyOnceWith({ securityLevel: "strict", startOnLoad: false, theme: "default" });
  expect(mermaid.render).toHaveBeenCalledTimes(2);
  unmount();
  expect(document.body.querySelector("svg")).toBeNull();
});
