import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_THEME, THEMES } from "../../../packages/ui/src/themes/index.js";
import { WINDOW_CHROME_COLORS, WINDOW_CHROME_HEIGHT, WINDOW_CHROME_OVERLAY_COLOR } from "../src/window-chrome-ipc.js";

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => unknown>(),
  fromWebContents: vi.fn(),
}));

vi.mock("electron", () => ({
  BrowserWindow: { fromWebContents: mocks.fromWebContents },
  ipcMain: { handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => mocks.handlers.set(channel, handler) },
  nativeTheme: { shouldUseDarkColors: false, on: vi.fn() },
}));

const { installWindowChrome, nativeTitleOptions } = await import("../src/main/window-chrome.js");

const light = THEMES[DEFAULT_THEME].modes.light.core;
const dark = THEMES[DEFAULT_THEME].modes.dark.core;
const rendererAddress = "http://127.0.0.1:5173/index.html";
const colorsOf = ({ sidebar, text, bg }: typeof light) => ({ background: sidebar, foreground: text, canvas: bg });

function fakeWindow() {
  return {
    isDestroyed: () => false,
    setTitle: vi.fn(),
    setBackgroundColor: vi.fn(),
    setTitleBarOverlay: vi.fn(),
    on: vi.fn(),
    once: vi.fn(),
    webContents: { isDestroyed: () => false },
  };
}

function trustedEvent(win: ReturnType<typeof fakeWindow>, frameUrl = rendererAddress) {
  const mainFrame = { url: frameUrl };
  const sender = { isDestroyed: () => false, mainFrame };
  mocks.fromWebContents.mockReturnValue(win);
  return { sender, senderFrame: mainFrame };
}

beforeEach(() => {
  mocks.handlers.clear();
  mocks.fromWebContents.mockReset();
});

test.skipIf(process.platform !== "win32" && process.platform !== "linux")("建窗时 titleBarOverlay 底色透明，符号色取浅色主题前景", () => {
  expect(nativeTitleOptions().titleBarOverlay).toEqual({ color: WINDOW_CHROME_OVERLAY_COLOR, symbolColor: light.text, height: WINDOW_CHROME_HEIGHT });
  expect(WINDOW_CHROME_OVERLAY_COLOR).toBe("#00000000");
});

test.skipIf(process.platform !== "win32" && process.platform !== "linux")("换主题重绘时叠层仍透明，只更新符号色与画布色", async () => {
  const chrome = installWindowChrome(rendererAddress);
  const win = fakeWindow();
  chrome.attach(win as never);
  const setColors = mocks.handlers.get(WINDOW_CHROME_COLORS)!;
  await setColors(trustedEvent(win), colorsOf(dark));
  expect(win.setBackgroundColor).toHaveBeenLastCalledWith(dark.bg);
  expect(win.setTitleBarOverlay).toHaveBeenLastCalledWith({ color: "#00000000", symbolColor: dark.text, height: WINDOW_CHROME_HEIGHT });
  await setColors(trustedEvent(win), colorsOf(light));
  expect(win.setTitleBarOverlay).toHaveBeenLastCalledWith({ color: "#00000000", symbolColor: light.text, height: WINDOW_CHROME_HEIGHT });
  expect(win.setTitleBarOverlay).toHaveBeenCalledTimes(2);
});

test.skipIf(process.platform !== "win32" && process.platform !== "linux")("拒绝非主题调色板的颜色与非可信来源", async () => {
  const chrome = installWindowChrome(rendererAddress);
  const win = fakeWindow();
  chrome.attach(win as never);
  const setColors = mocks.handlers.get(WINDOW_CHROME_COLORS)!;
  expect(() => setColors(trustedEvent(win), { ...colorsOf(light), background: "transparent" })).toThrow("invalid window chrome colors");
  expect(() => setColors(trustedEvent(win), { foreground: light.text, canvas: light.bg })).toThrow("invalid window chrome colors");
  expect(() => setColors(trustedEvent(win, "https://example.invalid/index.html"), colorsOf(light))).toThrow("untrusted window chrome sender");
  expect(win.setTitleBarOverlay).not.toHaveBeenCalled();
});
