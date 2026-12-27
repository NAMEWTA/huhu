import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_THEME, THEMES } from "../../../packages/ui/src/themes/index.js";
import { WINDOW_CHROME_COLORS, WINDOW_CHROME_HEIGHT, WINDOW_CHROME_OVERLAY_COLOR } from "../src/window-chrome-ipc.js";

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => unknown>(),
  fromWebContents: vi.fn(),
}));

vi.mock("electron", () => ({
  BrowserWindow: { fromWebContents: mocks.fromWebContents },
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) =>
      mocks.handlers.set(channel, handler),
  },
  nativeTheme: { shouldUseDarkColors: false, on: vi.fn() },
}));

const { installWindowChrome, nativeTitleOptions } = await import("../src/main/window-chrome.js");

const light = THEMES[DEFAULT_THEME].modes.light.core;
const dark = THEMES[DEFAULT_THEME].modes.dark.core;
const rendererAddress = "http://127.0.0.1:5173/desktop.html";
const colorsOf = ({ sidebar, text, bg }: typeof light) => ({ background: sidebar, foreground: text, canvas: bg });

function fakeWindow() {
  return {
    isDestroyed: () => false,
    isFocused: vi.fn(() => true),
    setTitle: vi.fn(),
    setBackgroundColor: vi.fn(),
    setTitleBarOverlay: vi.fn(),
    on: vi.fn(),
    once: vi.fn(),
    isMaximized: () => false,
    isFullScreen: () => false,
    webContents: {
      isDestroyed: () => false,
      isCrashed: () => false,
      mainFrame: { url: rendererAddress },
      send: vi.fn(),
    },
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

test.skipIf(process.platform !== "win32" && process.platform !== "linux")(
  "建窗时 titleBarOverlay 底色透明，符号色取浅色主题前景",
  () => {
    expect(nativeTitleOptions().titleBarOverlay).toEqual({
      color: WINDOW_CHROME_OVERLAY_COLOR,
      symbolColor: light.text,
      height: WINDOW_CHROME_HEIGHT,
    });
    expect(WINDOW_CHROME_OVERLAY_COLOR).toBe("#00000000");
  },
);

test.skipIf(process.platform !== "win32" && process.platform !== "linux")(
  "换主题重绘时叠层仍透明，只更新符号色与画布色",
  async () => {
    const chrome = installWindowChrome(rendererAddress);
    const win = fakeWindow();
    chrome.attach(win as never);
    const setColors = mocks.handlers.get(WINDOW_CHROME_COLORS)!;
    await setColors(trustedEvent(win), colorsOf(dark));
    expect(win.setBackgroundColor).toHaveBeenLastCalledWith(dark.bg);
    expect(win.setTitleBarOverlay).toHaveBeenLastCalledWith({
      color: "#00000000",
      symbolColor: dark.text,
      height: WINDOW_CHROME_HEIGHT,
    });
    await setColors(trustedEvent(win), colorsOf(light));
    expect(win.setTitleBarOverlay).toHaveBeenLastCalledWith({
      color: "#00000000",
      symbolColor: light.text,
      height: WINDOW_CHROME_HEIGHT,
    });
    expect(win.setTitleBarOverlay).toHaveBeenCalledTimes(2);
  },
);

test("构建压缩的三位十六进制色仍精确匹配同一主题，其他色、不透明度和跨主题混搭均拒绝", () => {
  const chrome = installWindowChrome(rendererAddress);
  const win = fakeWindow();
  chrome.attach(win as never);
  const setColors = mocks.handlers.get(WINDOW_CHROME_COLORS)!;
  const palette = THEMES.notion.modes.light.core;
  const sender = trustedEvent(win);
  const compressed = { ...colorsOf(palette), canvas: "#fff" };
  setColors(sender, compressed);
  expect(win.setBackgroundColor).toHaveBeenLastCalledWith(palette.bg);
  const paints = win.setBackgroundColor.mock.calls.length;
  setColors(sender, colorsOf(palette));
  expect(win.setBackgroundColor).toHaveBeenCalledTimes(paints);
  for (const change of [{ canvas: "#ffe" }, { canvas: "#fff0" }, { canvas: "white" }, { foreground: dark.text }]) {
    expect(() => setColors(sender, { ...compressed, ...change })).toThrow("invalid window chrome colors");
  }
  expect(win.setBackgroundColor).toHaveBeenCalledTimes(paints);
});

test.skipIf(process.platform !== "win32" && process.platform !== "linux")(
  "拒绝非主题调色板的颜色与非可信来源",
  async () => {
    const chrome = installWindowChrome(rendererAddress);
    const win = fakeWindow();
    chrome.attach(win as never);
    const setColors = mocks.handlers.get(WINDOW_CHROME_COLORS)!;
    expect(() => setColors(trustedEvent(win), { ...colorsOf(light), background: "transparent" })).toThrow(
      "invalid window chrome colors",
    );
    expect(() => setColors(trustedEvent(win), { foreground: light.text, canvas: light.bg })).toThrow(
      "invalid window chrome colors",
    );
    expect(() => setColors(trustedEvent(win, "https://example.invalid/index.html"), colorsOf(light))).toThrow(
      "untrusted window chrome sender",
    );
    expect(win.setTitleBarOverlay).not.toHaveBeenCalled();
  },
);

function listener(win: ReturnType<typeof fakeWindow>, name: string): () => void {
  const entry = win.on.mock.calls.find(([event]) => event === name);
  if (!entry) throw new Error(`no ${name} listener`);
  return entry[1] as () => void;
}

test.skipIf(process.platform !== "win32" && process.platform !== "linux")(
  "焦点变化重绘符号色：聚焦用主题前景，失焦用同主题的次要色，叠层仍透明",
  async () => {
    const chrome = installWindowChrome(rendererAddress);
    const win = fakeWindow();
    chrome.attach(win as never);
    const setColors = mocks.handlers.get(WINDOW_CHROME_COLORS)!;
    await setColors(trustedEvent(win), colorsOf(dark));
    win.setTitleBarOverlay.mockClear();
    listener(win, "blur")();
    expect(win.setTitleBarOverlay).toHaveBeenLastCalledWith({
      color: "#00000000",
      symbolColor: dark.muted,
      height: WINDOW_CHROME_HEIGHT,
    });
    listener(win, "focus")();
    expect(win.setTitleBarOverlay).toHaveBeenLastCalledWith({
      color: "#00000000",
      symbolColor: dark.text,
      height: WINDOW_CHROME_HEIGHT,
    });
    expect(win.setTitleBarOverlay).toHaveBeenCalledTimes(2);
  },
);

test.skipIf(process.platform !== "win32" && process.platform !== "linux")(
  "失焦窗口换主题仍按失焦符号色重绘，页面重复推送同一调色板不影响焦点重绘",
  async () => {
    const chrome = installWindowChrome(rendererAddress);
    const win = fakeWindow();
    chrome.attach(win as never);
    const setColors = mocks.handlers.get(WINDOW_CHROME_COLORS)!;
    await setColors(trustedEvent(win), colorsOf(light));
    win.isFocused.mockReturnValue(false);
    listener(win, "blur")();
    await setColors(trustedEvent(win), colorsOf(dark));
    expect(win.setTitleBarOverlay).toHaveBeenLastCalledWith({
      color: "#00000000",
      symbolColor: dark.muted,
      height: WINDOW_CHROME_HEIGHT,
    });
    win.setTitleBarOverlay.mockClear();
    await setColors(trustedEvent(win), colorsOf(dark));
    expect(win.setTitleBarOverlay).not.toHaveBeenCalled();
    win.isFocused.mockReturnValue(true);
    listener(win, "focus")();
    expect(win.setTitleBarOverlay).toHaveBeenLastCalledWith({
      color: "#00000000",
      symbolColor: dark.text,
      height: WINDOW_CHROME_HEIGHT,
    });
  },
);
