import { expect, test, type Page } from "@playwright/test";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { desktopCall } from "./workbench.js";

async function connect(page: Page, port: number) {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  await desktopCall(page, "ssh.hosts.configure", {
    name: "A20 回环",
    host: "127.0.0.1",
    port,
    user: "fixture",
    authKind: "password",
    expectedRevision: null,
    vaultPassphrase: "ssh-fixture-wrap",
    credentials: [{ purpose: "password", action: "replace", value: "pw" }],
  });
  await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
  const module = page.getByTestId("ssh-module");
  await module.getByRole("button", { name: "连接", exact: true }).click();
  await page.getByTestId("hostkey-dialog").getByRole("button", { name: "信任并连接", exact: true }).click();
  await expect(module.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
  return module;
}

test("A20 SSH 文件抽屉停靠后仍可访问，同一文件保留焦点和文件会话", async () => {
  const server = await startFakeSsh({ password: "pw" });
  server.fs.files.set("/home/test/dock.txt", Buffer.from("dock"));
  try {
    const { app, page, close } = await openApp({}, withPluginChoices({ ssh: true }));
    try {
      const resize = (width: number) =>
        app.evaluate(({ BrowserWindow }, size) => {
          const win = BrowserWindow.getAllWindows()[0]!;
          win.setMinimumSize(320, 568);
          win.setContentSize(size, 800);
        }, width);
      await resize(1280);
      const module = await connect(page, server.port);
      const panel = module.getByRole("complementary", { name: "SSH 面板", exact: true });
      const file = panel.getByRole("button", { name: "dock.txt", exact: true });
      await expect(file).toBeVisible();
      const original = await file.elementHandle();
      const session = await panel.locator("[data-file-session-id]").getAttribute("data-file-session-id");
      expect(session).toBeTruthy();
      const toggle = module.getByRole("button", { name: "切换文件面板", exact: true });
      const drawer = page.getByRole("dialog", { name: "SSH 面板", exact: true });
      const input = module.locator(".xterm-helper-textarea");
      await input.focus();
      await resize(580);
      await expect
        .poll(() => module.locator(".ssh-connection-workspace:visible").evaluate((node) => node.clientWidth))
        .toBeLessThan(600);
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(input).toBeFocused();
      await toggle.click();
      await expect(drawer).toBeVisible();
      await file.focus();
      await expect(file).toBeFocused();
      await resize(1280);
      await expect(drawer).toHaveCount(0);
      await expect(panel).toBeVisible();
      await expect(panel.getByRole("separator", { name: "调整面板宽度" })).toBeVisible();
      await expect(file).toBeFocused();
      expect(await file.evaluate((now, previous) => now === previous, original)).toBe(true);
      expect(await file.evaluate((node) => node.closest("dialog, [inert], [hidden]") === null)).toBe(true);
      await expect(panel.locator("[data-file-session-id]")).toHaveAttribute("data-file-session-id", session!);
      await resize(580);
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(file).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(toggle).toBeFocused();
      await expect(drawer).toHaveCount(0);
    } finally {
      await close();
    }
  } finally {
    await server.close();
  }
});

test("A20 SSH 观察端重连仍不可写，弹出窗归位后恢复原终端控制权", async () => {
  test.setTimeout(75_000);
  let received = "";
  const server = await startFakeSsh({
    password: "pw",
    onShellInput: (text) => {
      received += text;
    },
  });
  try {
    const { app, page, close } = await openApp({}, withPluginChoices({ ssh: true }));
    try {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 800));
      // Capture just the source renderer's first terminal transport. Keep its real
      // handshake, traffic, and server control arbitration; no fake mode frames.
      const interrupt = await page.evaluateHandle(() => {
        const Original = window.WebSocket;
        let closeSource: (() => void) | undefined;
        window.WebSocket = class extends Original {
          constructor(...args: ConstructorParameters<typeof WebSocket>) {
            super(...args);
            if (new URL(this.url).pathname.startsWith("/ws/terminal/")) {
              closeSource = () => {
                if (this.readyState !== Original.OPEN) throw new Error("Expected a live shell transport");
                this.close();
              };
              window.WebSocket = Original;
            }
          }
        };
        return () => {
          if (!closeSource) throw new Error("No terminal transport was created");
          closeSource();
        };
      });
      const module = await connect(page, server.port);
      const terminal = module.getByTestId("terminal-view");
      const observer = terminal.getByTestId("terminal-observer");
      const pane = module.locator(".ssh-terminal-pane[data-session-id]");
      const shell = await pane.getAttribute("data-session-id");
      expect(shell).toBeTruthy();
      const [popup] = await Promise.all([
        app.waitForEvent("window"),
        module.getByRole("button", { name: "将终端移至新窗口", exact: true }).click(),
      ]);
      const destination = popup.getByTestId("ssh-terminal-window");
      await expect(destination).toHaveAttribute("data-shell-id", shell!);
      await expect(observer).toBeVisible();
      await interrupt.evaluate((disconnect) => disconnect());
      const retry = terminal.getByRole("button", { name: "重新连接", exact: true });
      await expect(retry).toBeVisible();
      await retry.click();
      await expect(terminal).toHaveAttribute("data-state", "open");
      await expect(observer).toBeVisible();
      await expect(pane).toHaveAttribute("data-session-id", shell!);
      const output = await terminal.getByRole("application").boundingBox();
      const badge = await observer.boundingBox();
      expect(badge!.y + badge!.height).toBeLessThan(output!.y + output!.height / 2);
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("not-sent");
      await destination.locator(".xterm-helper-textarea").focus();
      await popup.keyboard.insertText("controller");
      await expect.poll(() => received).toBe("controller");
      await popup.close();
      await expect(observer).toHaveCount(0);
      await expect(terminal).toHaveAttribute("data-state", "open");
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("returned");
      await expect.poll(() => received).toBe("controllerreturned");
      await expect(pane).toHaveAttribute("data-session-id", shell!);
      expect(server.conns).toHaveLength(1);
    } finally {
      await close();
    }
  } finally {
    await server.close();
  }
});
