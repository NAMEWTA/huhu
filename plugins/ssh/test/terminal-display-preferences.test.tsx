// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { APPEARANCE_CHANGED } from "@huhu/ui";
import type { TerminalViewProps } from "@huhu/ui/terminal";
import { SshTerminal } from "../src/ui/SshTerminal.js";
import { saveDevicePreferences } from "../src/ui/device-preferences.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(el: Element): { render(node: ReactNode): void; unmount(): void };
};
vi.mock("@huhu/workbench", () => ({ host: () => undefined }));
vi.mock("../src/ui/ShortcutPanel.js", () => ({ ShortcutPicker: () => null }));
vi.mock("@huhu/ui/terminal", () => ({
  MobileTerminalControls: () => null,
  TerminalView: (props: TerminalViewProps) => (
    <output
      data-size={props.displayOptions?.fontSize ?? "unset"}
      data-face={props.displayOptions?.fontFamily ?? "theme"}
    />
  ),
}));

test("SSH device font preferences update the mounted terminal cell options without broadcasting a theme change", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  const globalChange = vi.fn();
  const key = "huhu.ssh.device-preferences.v1";
  const before = window.localStorage.getItem(key);
  try {
    saveDevicePreferences({ font: "theme", fontSize: 13 });
    window.addEventListener(APPEARANCE_CHANGED, globalChange);
    await act(() =>
      root.render(
        <SshTerminal baseUrl="http://127.0.0.1" token={undefined} sessionId="fixture" ariaLabel="Terminal" />,
      ),
    );
    const mounted = el.querySelector("output")!;
    expect(mounted.dataset.size).toBe("13");
    expect(mounted.dataset.face).toBe("theme");
    await act(() => {
      saveDevicePreferences({ font: "system", fontSize: 21 });
    });
    expect(el.querySelector("output")).toBe(mounted);
    expect(mounted.dataset.size).toBe("21");
    expect(mounted.dataset.face).toContain("Consolas");
    await act(() => {
      saveDevicePreferences({ font: "theme", fontSize: 13 });
    });
    expect(mounted.dataset.face).toBe("theme");
    expect(mounted.dataset.size).toBe("13");
    expect(globalChange).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener(APPEARANCE_CHANGED, globalChange);
    await act(() => root.unmount());
    el.remove();
    if (before === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, before);
    vi.unstubAllGlobals();
  }
});
