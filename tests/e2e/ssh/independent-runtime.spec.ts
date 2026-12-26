import { expect, test } from "@playwright/test";
import path from "node:path";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { desktopCall } from "./workbench.js";

test("SSH 工作台在 Agent 停用时运行有界 Exec 并显示未知终态", async () => {
  const commands: string[] = [];
  const server = await startFakeSsh({
    onInteractiveExec: (command, channel) => {
      if (command !== "fixture-large" && command !== "fixture-lost") return false;
      commands.push(command);
      if (command === "fixture-large") {
        const error = Buffer.from("错误🙂");
        channel.write("界".repeat(30_000));
        channel.stderr.write(error.subarray(0, 1));
        channel.stderr.write(error.subarray(1));
        channel.exit(7);
      } else {
        channel.write("已启动\n");
      }
      channel.end();
      return true;
    },
  });
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    const missing = path.join(test.info().outputDir, "missing");
    app = await openApp(
      { HUHU_HOMECLI_HC_BIN: path.join(missing, "hc") },
      withPluginChoices({ ssh: true, homecli: false }),
    );
    const { page } = app;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    expect(await desktopCall(page, "plugins.list")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "homecli",
          selectionSource: "user",
          runtimeState: "inactive",
          reasonCode: "plugin-disabled",
        }),
      ]),
    );
    await desktopCall(page, "ssh.hosts.configure", {
      name: "远程 Exec 夹具",
      host: "127.0.0.1",
      port: server.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: "pw" }],
    });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const module = page.getByTestId("ssh-module");
    await expect(module.getByRole("button", { name: "本地终端", exact: true })).toHaveCount(0);
    await module.getByRole("button", { name: "连接", exact: true }).click();
    await page.getByTestId("hostkey-dialog").getByRole("button", { name: "信任并连接", exact: true }).click();
    await expect(module.getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
    const terminal = module.getByTestId("terminal-view");
    await expect(terminal).toHaveCSS("position", "relative");
    await expect(terminal.locator(".xterm")).toHaveCSS("position", "relative");
    await expect(terminal.locator(".xterm-viewport")).toHaveCSS("overflow-y", "scroll");
    await module.getByRole("button", { name: "会话操作", exact: true }).click();
    await page.getByRole("menuitem", { name: "执行远程命令…", exact: true }).click();
    const run = async (command: string) => {
      await module.getByRole("textbox", { name: "命令", exact: true }).fill(command);
      await module.getByRole("button", { name: "运行", exact: true }).click();
    };
    await run("fixture-large");
    await expect(module.getByRole("status").filter({ hasText: "标准输出已截断" })).toContainText("跳过 24465 字节");
    await expect(module.getByTestId("exec-stderr")).toHaveText("错误🙂");
    expect(Buffer.byteLength((await module.getByTestId("exec-output").textContent()) ?? "")).toBe(65_535);
    await run("fixture-lost");
    await expect(module.getByRole("status").filter({ hasText: "远端退出状态未知" })).toBeVisible();
    await expect(module.getByTestId("exec-output")).toContainText("已启动");
    expect(commands).toEqual(["fixture-large", "fixture-lost"]);
  } finally {
    try {
      await app?.close();
    } finally {
      await server.close();
    }
  }
});
