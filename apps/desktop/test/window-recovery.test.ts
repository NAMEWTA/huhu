import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { windowErrorPage } from "../src/main/window-error-page.js";

const bridge = vi.hoisted(() => ({
  expose: vi.fn(),
  invoke: vi.fn(),
  send: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  removeListener: vi.fn(),
}));
vi.mock("electron", () => ({
  contextBridge: { exposeInMainWorld: bridge.expose },
  ipcRenderer: bridge,
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

const colors = { background: "#171a1f", foreground: "#f3f4f6", canvas: "#202328" };

test("独立恢复文档保留完整真实目标并明确未确认保存，不借脚本或宿主桥接导航", () => {
  const target = "huhu-app://workbench/desktop.html?automation-plan=fixture-plan&automation-vault=fixture-vault";
  const url = windowErrorPage("工作台无法加载", "/fixture/logs", target, colors);
  expect(url.startsWith("data:text/html;charset=utf-8,")).toBe(true);
  const html = decodeURIComponent(url.slice(url.indexOf(",") + 1));
  expect(html).toContain("default-src 'none'");
  expect(html).toContain("base-uri 'none'");
  expect(html).not.toContain("<script");
  expect(html).toContain(
    'href="huhu-app://workbench/desktop.html?automation-plan=fixture-plan&#38;automation-vault=fixture-vault"',
  );
  expect(html).toContain("重新加载工作台");
  expect(html).toContain("无法确认未保存内容");
  expect(html).toContain("min-block-size: 44px");
  expect(html).toContain("a:focus-visible");
  expect(html.match(/data-testid="window-titlebar"/g)).toHaveLength(1);
});

test("data 独立恢复文档不再暴露任何可调用 huhuHost，而非只隐藏 windowChrome", async () => {
  vi.stubGlobal("location", { protocol: "data:" });
  await import("../src/preload/index.js");
  expect(bridge.expose).not.toHaveBeenCalled();
  expect(bridge.send).not.toHaveBeenCalled();
  expect(bridge.invoke).not.toHaveBeenCalled();
});

test.each(["huhu-app:", "http:"])("正常桌面 %s 仍保留真实原 host 合同", async (protocol) => {
  vi.stubGlobal("location", { protocol });
  await import("../src/preload/index.js");
  expect(bridge.expose).toHaveBeenCalledTimes(1);
  expect(bridge.expose).toHaveBeenCalledWith(
    "huhuHost",
    expect.objectContaining({
      engine: expect.any(Function),
      onExit: expect.any(Function),
      vault: expect.objectContaining({ open: expect.any(Function), state: expect.any(Function) }),
      restartEngine: expect.any(Function),
    }),
  );
  expect(bridge.send).not.toHaveBeenCalled();
  expect(bridge.invoke).not.toHaveBeenCalled();
});
