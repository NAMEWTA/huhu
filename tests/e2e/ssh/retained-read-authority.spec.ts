import { once } from "node:events";
import net from "node:net";
import { randomUUID } from "node:crypto";
import { expect, test, type Request } from "@playwright/test";
import { openRestartableOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { assertOwnedSessionBus } from "../helpers/owned-packaged-plan.js";
import { desktopCall, sshTool } from "./workbench.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import type { ForwardRun } from "../../../plugins/ssh/src/shared/forwarding.js";

/** Time is the actual observation window, not a substitute for locating a UI. */
const observeFor = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
async function connect(port: number) {
  const socket = net.createConnection({ port, host: "127.0.0.1" });
  try {
    await once(socket, "connect");
    return socket;
  } catch (cause) {
    socket.destroy();
    throw cause;
  }
}
function readBytes(socket: net.Socket, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const cleanup = () => {
      socket.off("data", data);
      socket.off("error", error);
      socket.off("end", ended);
      socket.off("close", ended);
    };
    const error = (cause: Error) => {
      cleanup();
      reject(cause);
    };
    const ended = () => error(new Error("fixture listener ended first"));
    const data = (chunk: Buffer) => {
      chunks.push(chunk);
      size += chunk.length;
      if (size >= length) {
        cleanup();
        resolve(Buffer.concat(chunks));
      }
    };
    socket.on("data", data);
    socket.once("error", error);
    socket.once("end", ended);
    socket.once("close", ended);
  });
}

test("A20 retained SSH files and tunnel settings stop hidden reads without closing the real loopback listener", async () => {
  if (process.platform === "linux") assertOwnedSessionBus(process.env);
  test.setTimeout(60_000);
  const password = randomUUID();
  const accepted = new Set<net.Socket>();
  const upstream = net.createServer((client) => {
    accepted.add(client);
    client.once("close", () => accepted.delete(client));
    client.pipe(client);
  });
  let ssh: Awaited<ReturnType<typeof startFakeSsh>> | undefined;
  let native: Awaited<ReturnType<typeof openRestartableOwnedApp>> | undefined;
  let socket: net.Socket | undefined;
  try {
    upstream.listen(0, "127.0.0.1");
    await once(upstream, "listening");
    const address = upstream.address();
    if (!address || typeof address === "string") throw Error("missing fixture listener");
    ssh = await startFakeSsh({ password });
    native = await openRestartableOwnedApp({}, withPluginChoices({ ssh: true, homecli: false }));
    const { page, app } = native;
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1420, 830));
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await desktopCall(page, "ssh.hosts.configure", {
      name: "保留读取夹具",
      host: "127.0.0.1",
      port: ssh.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: password }],
    });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const module = page.getByTestId("ssh-module");
    await module.getByRole("button", { name: "连接", exact: true }).click();
    await page.getByTestId("hostkey-dialog").getByRole("button", { name: "信任并连接", exact: true }).click();
    const workspace = module.locator(".ssh-connection-workspace:visible");
    const view = workspace.getByRole("tablist", { name: "会话视图" });
    await expect(workspace.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    const origin = await page.evaluate(async () => new URL((await window.huhuHost.engine()).baseUrl).origin);
    const count = { directory: 0, rules: 0, runs: 0, hiddenWrites: 0, invalid: 0 };
    let hidden = false;
    const requested = (request: Request) => {
      const url = new URL(request.url());
      if (url.origin !== origin || url.pathname !== "/api/v1/call" || request.method() !== "POST") return;
      try {
        const capability: unknown = request.postDataJSON()?.capability;
        if (typeof capability !== "string") {
          count.invalid++;
          return;
        }
        if (capability === "ssh.fileSessions.directory") count.directory++;
        else if (capability === "ssh.forwarding.rules.list") count.rules++;
        else if (capability === "ssh.forwarding.runs.list") count.runs++;
        else if (
          hidden &&
          (capability === "ssh.fileSessions.commitDirectory" || capability.startsWith("ssh.forwarding."))
        )
          count.hiddenWrites++;
      } catch {
        count.invalid++;
      }
    };
    page.on("request", requested);
    try {
      const startDirectory = count.directory;
      await view.getByRole("tab", { name: "SFTP", exact: true }).click();
      const files = workspace.getByTestId("files-panel");
      await expect(files.getByTestId("files-path")).toHaveText("/home/test");
      await expect.poll(() => count.directory).toBeGreaterThan(startDirectory);
      const fileSession = await workspace.locator("[data-panel=files]").getAttribute("data-file-session-id");
      if (!fileSession) throw Error("missing current file session");
      await view.getByRole("tab", { name: "Shell", exact: true }).click();
      await expect(files).toBeHidden();
      const afterHide = count.directory;
      hidden = true;
      await observeFor(1500);
      expect(count.directory).toBe(afterHide);
      hidden = false;
      await view.getByRole("tab", { name: "SFTP", exact: true }).click();
      await expect(files.getByTestId("files-path")).toHaveText("/home/test");
      await expect.poll(() => count.directory).toBeGreaterThan(afterHide);
      await expect(workspace.locator("[data-panel=files]")).toHaveAttribute("data-file-session-id", fileSession);
      await view.getByRole("tab", { name: "Shell", exact: true }).click();
      await expect(files).toBeHidden();

      await sshTool(page, "隧道恢复");
      await page.getByRole("button", { name: "新建规则", exact: true }).click();
      const editor = page.getByRole("dialog", { name: "新建转发规则" });
      await editor.getByLabel("规则名称").fill("保留回环");
      await editor.getByLabel("转发模式").selectOption("local");
      await editor.getByLabel("自动分配监听端口").check();
      await editor.getByLabel("目标端口").fill(String(address.port));
      await editor.getByRole("button", { name: "保存规则" }).click();
      await expect(editor).toBeHidden();
      // Settings and the session drawer retain independent views of the same rule.
      const rules = page.getByTestId("ssh-forward-rule").filter({ has: page.getByText("保留回环", { exact: true }) });
      const settings = module.getByLabel("SSH 设置", { exact: true });
      await expect(settings).toBeVisible();
      const row = settings.locator(rules);
      const toggle = row.getByRole("switch", { name: "保留回环 启用转发" });
      await toggle.click();
      await expect(row.getByRole("status")).toHaveText("监听中");
      const runs = await desktopCall<ForwardRun[]>(page, "ssh.forwarding.runs.list");
      const own = runs.filter((run) => run.state === "running");
      expect(own).toHaveLength(1);
      const listener = own[0]!.listener;
      expect(listener?.device).toBe("local");
      if (!listener || listener.device !== "local") throw Error("expected actual private loopback listener");
      socket = await connect(listener.port);
      const visibleRuns = count.runs;
      await expect.poll(() => count.runs).toBeGreaterThan(visibleRuns);
      await page.getByRole("button", { name: "返回会话", exact: true }).click();
      await expect(settings).toHaveCount(1);
      await expect(settings).toBeHidden();
      await expect(row).toHaveCount(1);
      await expect(row).toBeHidden();
      await expect(rules.filter({ visible: true })).toHaveCount(0);
      await expect(workspace.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
      const beforeQuiet = { directory: count.directory, rules: count.rules, runs: count.runs };
      hidden = true;
      // Actual bytes traverse the existing private socket while the UI is parked.
      const payload = Buffer.alloc(2048, 0x6c);
      const echoed = readBytes(socket, payload.length);
      socket.write(payload);
      expect(await echoed).toEqual(payload);
      await observeFor(2500);
      const afterQuiet = { directory: count.directory, rules: count.rules, runs: count.runs };
      expect(afterQuiet).toEqual(beforeQuiet);
      expect(count.hiddenWrites).toBe(0);
      expect(count.invalid).toBe(0);
      hidden = false;
      await sshTool(page, "隧道恢复");
      await expect(settings).toBeVisible();
      await expect(row.getByRole("status")).toHaveText("监听中");
      await expect.poll(() => count.runs).toBeGreaterThan(beforeQuiet.runs);
      // These exact engine counters are not just formatted fixture props:
      // they come from the owned live listener that echoed the measured bytes.
      for (const direction of ["uploaded", "downloaded"] as const) {
        const bytes = row.getByTestId(`ssh-forward-${direction}`);
        await expect(bytes).toHaveAttribute("title", "2048 B");
        await expect(bytes.locator("[aria-hidden=true]")).toHaveText("2.0 KB");
        await expect(bytes.locator(".ssh-visually-hidden")).toHaveText("2048 B");
      }
      socket.destroy();
      socket = undefined;
      await toggle.click();
      await expect(row.getByRole("status")).toHaveText("已停止");
      await expect(
        connect(listener.port).then((unexpected) => {
          unexpected.destroy();
          return "unexpected connection";
        }),
      ).rejects.toMatchObject({ code: "ECONNREFUSED" });
      await test.info().attach("retained-read-counts", {
        body: JSON.stringify({
          visibleDirectoryReads: afterHide > startDirectory,
          visibleTunnelReads: beforeQuiet.runs > visibleRuns,
          hiddenDirectoryDelta: afterQuiet.directory - beforeQuiet.directory,
          hiddenRulesDelta: afterQuiet.rules - beforeQuiet.rules,
          hiddenRunsDelta: afterQuiet.runs - beforeQuiet.runs,
          hiddenWrites: count.hiddenWrites,
          listenerAlive: true,
          ownListenerStopped: true,
          actualEchoBytes: payload.length,
          exactReadback: true,
        }),
        contentType: "application/json",
      });
    } finally {
      page.off("request", requested);
    }
  } finally {
    socket?.destroy();
    try {
      await native?.close();
    } finally {
      try {
        await ssh?.close();
      } finally {
        for (const own of accepted) own.destroy();
        if (upstream.listening)
          await new Promise<void>((resolve, reject) => upstream.close((error) => (error ? reject(error) : resolve())));
      }
    }
  }
});
