// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { ShortcutKbd } from "@huhu/ui";
import { renderUi } from "./render-ui.js";

test.each([
  ["darwin", ["⌘", "⌥", "⇧", "N"]],
  ["macOS", ["⌘", "⌥", "⇧", "N"]],
  ["win32", ["Ctrl", "Alt", "Shift", "N"]],
  ["linux", ["Ctrl", "Alt", "Shift", "N"]],
] as const)("%s 的每个按键都有独立键帽", async (platform, expected) => {
  const { host } = await renderUi(<ShortcutKbd keys="Mod+Alt+Shift+N" platform={platform} />);
  expect([...host.querySelectorAll("kbd")].map((cap) => cap.textContent)).toEqual(expected);
  expect(host.innerHTML).not.toContain("Mod+");
  expect(host.firstElementChild?.getAttribute("aria-label")).toBe(
    expected[0] === "⌘" ? "Command + Option + Shift + N" : "Ctrl + Alt + Shift + N",
  );
});

test("跟随浏览器平台，保留非修饰键及加号本身", async () => {
  vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
  const { host, render } = await renderUi(<ShortcutKbd keys="Mod++" />);
  expect(host.textContent).toBe("⌘+");
  await render(<ShortcutKbd keys="F6" />);
  expect(host.textContent).toBe("F6");
});
