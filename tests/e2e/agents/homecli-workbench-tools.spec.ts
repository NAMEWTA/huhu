import { expect, test } from "@playwright/test";
import { openApp } from "../helpers/launch.js";

test("#19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪");
    await page.getByRole("button", { name: "Agent CLI", exact: true }).first().click();
    await page.getByTestId("agent-workspace-tabstrip").getByRole("button", { name: "新终端", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    const pane = page.getByTestId("workspace-pane");
    const view = pane.getByTestId("terminal-view");
    await expect(view).toHaveAttribute("data-state", "open");
    await page.setViewportSize({ width: 800, height: 600 });
    await page.evaluate(() => {
      document.documentElement.style.zoom = "1.25";
    });
    const terminal = view.getByRole("application");
    await terminal.click();
    const screen = terminal.locator(".xterm-screen");
    for (const [kind, name, type] of [
      ["drop", "demo.txt", "text/plain"],
      ["paste", "image.png", "image/png"],
    ] as const) {
      const marker = `REACHED-${kind}`;
      await terminal.locator(".xterm-helper-textarea").pressSequentially(`printf '${marker}:%s\\n' `);
      await terminal.evaluate(
        (node, { kind, name, type }) => {
          const payload = new DataTransfer();
          payload.items.add(new File([new Uint8Array([32, 64, 255])], name, { type }));
          if (kind === "drop") node.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: payload }));
          else node.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: payload }));
        },
        { kind, name, type },
      );
      await expect(pane.getByRole("status")).toContainText("已插入 1 个目标路径");
      await expect(screen).not.toContainText(new RegExp(`${marker}:/`));
      await terminal.locator(".xterm-helper-textarea").press("Enter");
      await expect(screen).toContainText(new RegExp(`${marker}:/`));
    }
  } finally {
    await close();
  }
});
