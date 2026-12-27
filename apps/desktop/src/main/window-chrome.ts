import {
  BrowserWindow,
  ipcMain,
  nativeTheme,
  type BrowserWindowConstructorOptions,
  type IpcMainInvokeEvent,
} from "electron";
import type { WindowChromeColors, WindowChromeState } from "@huhu/workbench";
import { DEFAULT_THEME, THEMES, type ThemeDefinition } from "../../../../packages/ui/src/themes/index.js";
import {
  WINDOW_CHROME_CHANGED,
  WINDOW_CHROME_COLORS,
  WINDOW_CHROME_HEIGHT,
  WINDOW_CHROME_OVERLAY_COLOR,
  WINDOW_CHROME_STATE,
} from "../window-chrome-ipc.js";

// Platform and overlay structure adapted from Open Knowledge (GPL-3.0),
// b2af296a73049ddd47f6d679b36774ecbdd3d19b, packages/desktop/src/main/window-chrome.ts.
const canSetOverlay = process.platform === "win32" || process.platform === "linux";
type Palette = ThemeDefinition["modes"]["light"]["core"];
const paletteColors = (core: Palette): WindowChromeColors => ({
  background: core.sidebar,
  foreground: core.text,
  canvas: core.bg,
});
const systemPalette = (): Palette =>
  THEMES[DEFAULT_THEME].modes[nativeTheme.shouldUseDarkColors ? "dark" : "light"].core;
const fields = ["background", "foreground", "canvas"] as const;
const allowed = Object.values(THEMES).flatMap(({ modes }) => [modes.light.core, modes.dark.core]);

/**
 * 叠层本身透明：底色由页面顶栏（--sidebar）和模态 ::backdrop 在 WebContents 内合成，Main 只更新符号色：聚焦用前景，失焦用次要色。
 * 规格 R1 §2.3：这是一号方案。仅当 Windows 实机证实透明叠层在模态遮罩下出现符号对比度异常时，才启用二号方案
 * （渲染进程把模态开合经可信 IPC 交给 Main，Main 按模态暗化重算符号色）；实测前不增设模态开关或对应 IPC。
 */
function overlay(palette: Palette, focused: boolean) {
  return {
    color: WINDOW_CHROME_OVERLAY_COLOR,
    symbolColor: focused ? palette.text : palette.muted,
    height: WINDOW_CHROME_HEIGHT,
  };
}

export function nativeTitleOptions(): BrowserWindowConstructorOptions {
  const palette = systemPalette();
  return {
    titleBarStyle: "hidden",
    backgroundColor: palette.bg,
    ...(process.platform === "darwin" ? { trafficLightPosition: { x: 14, y: 12 } } : {}),
    ...(canSetOverlay ? { titleBarOverlay: overlay(palette, true) } : {}),
  };
}

// CSS 构建可将 #ffffff 压成 #fff。只展开无透明度的三位色，再逐字段核对同一内置调色板。
function paletteToken(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/, "#$1$1$2$2$3$3");
}

function matchPalette(value: unknown): Palette | undefined {
  if (typeof value !== "object" || value === null || Object.keys(value).length !== 3) return undefined;
  const colors = value as Record<string, unknown>;
  return allowed.find((entry) =>
    fields.every((key) => Object.hasOwn(colors, key) && paletteToken(colors[key]) === paletteColors(entry)[key]),
  );
}

function snapshot(win: BrowserWindow): WindowChromeState {
  return { focused: win.isFocused(), maximized: win.isMaximized(), fullScreen: win.isFullScreen() };
}

export function installWindowChrome(rendererAddress: string) {
  const renderer = URL.parse(rendererAddress);
  const attached = new Map<BrowserWindow, { colors: WindowChromeColors; palette: Palette } | undefined>();
  let title = "HUHU";

  function trustedDocument(address: string | undefined) {
    const url = address && URL.parse(address);
    return (
      !!url &&
      !!renderer &&
      url.protocol === renderer.protocol &&
      url.host === renderer.host &&
      url.pathname === renderer.pathname &&
      !url.username &&
      !url.password
    );
  }

  function senderWindow(event: IpcMainInvokeEvent) {
    if (
      event.sender.isDestroyed() ||
      event.senderFrame !== event.sender.mainFrame ||
      !trustedDocument(event.senderFrame?.url)
    )
      throw new Error("untrusted window chrome sender");
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed() || !attached.has(win)) throw new Error("window chrome unavailable");
    return win;
  }

  const paletteOf = (win: BrowserWindow) => attached.get(win)?.palette ?? systemPalette();

  /** 焦点变化只重绘符号色，与页面主题是否变化无关，因此不经过颜色去重。 */
  function paintOverlay(win: BrowserWindow, focused: boolean) {
    if (canSetOverlay && !win.isDestroyed()) win.setTitleBarOverlay(overlay(paletteOf(win), focused));
  }

  function paint(win: BrowserWindow, palette: Palette) {
    win.setBackgroundColor(palette.bg);
    if (canSetOverlay) win.setTitleBarOverlay(overlay(palette, win.isFocused()));
  }

  ipcMain.handle(WINDOW_CHROME_STATE, (event) => snapshot(senderWindow(event)));
  ipcMain.handle(WINDOW_CHROME_COLORS, (event, colors: unknown) => {
    const win = senderWindow(event);
    const palette = matchPalette(colors);
    if (!palette) throw new Error("invalid window chrome colors");
    const previous = attached.get(win)?.colors;
    const next = paletteColors(palette);
    if (
      previous?.background === next.background &&
      previous.foreground === next.foreground &&
      previous.canvas === next.canvas
    )
      return;
    attached.set(win, { colors: next, palette });
    paint(win, palette);
  });

  nativeTheme.on("updated", () => {
    for (const [win, chosen] of attached) if (!chosen && !win.isDestroyed()) paint(win, systemPalette());
  });

  return {
    attach(win: BrowserWindow) {
      attached.set(win, undefined);
      win.setTitle(title);
      win.on("page-title-updated", (event) => event.preventDefault());
      const publish = () => {
        if (
          !win.isDestroyed() &&
          !win.webContents.isDestroyed() &&
          !win.webContents.isCrashed() &&
          trustedDocument(win.webContents.mainFrame?.url)
        ) {
          win.webContents.send(WINDOW_CHROME_CHANGED, snapshot(win));
        }
      };
      win.on("focus", () => {
        paintOverlay(win, true);
        publish();
      });
      win.on("blur", () => {
        paintOverlay(win, false);
        publish();
      });
      win.on("maximize", publish);
      win.on("unmaximize", publish);
      win.on("minimize", publish);
      win.on("restore", publish);
      win.on("enter-full-screen", publish);
      win.on("leave-full-screen", publish);
      win.once("closed", () => attached.delete(win));
    },
    setVaultTitle(name?: string) {
      // Main supplies a display name derived from the selected vault's final path component.
      const safeName =
        name && !/[/\\:\p{Cc}\p{Bidi_Control}]/u.test(name) ? Array.from(name.trim()).slice(0, 120).join("") : "";
      title = safeName ? `${safeName} — HUHU` : "HUHU";
      for (const win of attached.keys()) if (!win.isDestroyed()) win.setTitle(title);
    },
    colors(win: BrowserWindow) {
      return attached.get(win)?.colors ?? paletteColors(systemPalette());
    },
    trustedDocument,
  };
}
