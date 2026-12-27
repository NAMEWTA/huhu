import { once } from "node:events";
import net from "node:net";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { controlledMenu, sshSetting, sshTool } from "./workbench.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { FORWARD_BIND, forwardLabels, ForwardMode } from "../../../plugins/ssh/src/shared/forwarding.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { localPosixRelayShell } from "../../../plugins/ssh/test/shell-relay-fixture.js";

/** 每条规则只有一个启停开关；其余动作收进行末「操作 <名称>」菜单。 */
const toggle = (row: Locator) => row.getByRole("switch", { name: /启用转发$/ });
async function ruleAction(row: Locator, action: string) {
  const trigger = row.getByRole("button", { name: /^操作 / });
  await trigger.click();
  const menu = await controlledMenu(trigger);
  await menu.getByRole("menuitem", { name: action, exact: true }).click();
}

async function createHost(page: Page, port: number, password: string) {
  const result = await page.evaluate(
    async ({ name, port, password }) => {
      const {
        baseUrl,
        host: { token },
      } = await window.huhuHost.engine();
      const response = await fetch(`${baseUrl}/api/v1/call`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({
          capability: "ssh.hosts.configure",
          input: {
            name,
            host: "127.0.0.1",
            port,
            user: "forwarding-fixture",
            authKind: "password",
            expectedRevision: null,
            vaultPassphrase: "ssh-fixture-wrap",
            credentials: [{ purpose: "password", action: "replace", value: password }],
          },
          requestId: crypto.randomUUID(),
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      return await response.json();
    },
    { name: "回环转发夹具", port, password },
  );
  expect(result.ok, result.error?.message).toBe(true);
}

async function bind(server: net.Server) {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, FORWARD_BIND, resolve);
  });
  return (server.address() as net.AddressInfo).port;
}

const close = (server: net.Server) => new Promise<void>((resolve) => server.close(() => resolve()));
async function port() {
  const probe = net.createServer();
  const result = await bind(probe);
  await close(probe);
  return result;
}

async function dial(port: number) {
  const socket = net.createConnection({ host: FORWARD_BIND, port });
  socket.on("error", () => socket.destroy());
  await once(socket, "connect", { signal: AbortSignal.timeout(5000) });
  return socket;
}

async function readExactly(socket: net.Socket, length: number): Promise<Buffer> {
  const signal = AbortSignal.timeout(5000);
  for (;;) {
    const bytes = socket.read(length) as Buffer | null;
    if (bytes) return bytes;
    if (socket.destroyed || socket.readableEnded) throw new Error("loopback socket closed during read");
    await once(socket, "readable", { signal });
  }
}

test("H3.5 桌面代理分享复制配置并在测试失败和停止后清除成功状态", async () => {
  const password = randomUUID();
  let accepts = true;
  const proxy = net.createServer((socket) => {
    socket.on("error", () => socket.destroy());
    let request = "";
    socket.on("data", (chunk) => {
      request += chunk.toString("utf8");
      if (!request.includes("\r\n\r\n")) return;
      const accepted = accepts && request.startsWith("CONNECT example.com:443 HTTP/1.1\r\n");
      socket.end(
        accepted ? "HTTP/1.1 200 Connection established\r\n\r\n" : "HTTP/1.1 407 Proxy Authentication Required\r\n\r\n",
      );
    });
  });
  const localPort = await bind(proxy);
  const remotePort = await port();
  const ssh = await startFakeSsh({
    password,
    remoteForwarding: true,
    onExec: (command) =>
      command.startsWith("ss ") ? { stdout: `LISTEN 0 128 127.0.0.1:${remotePort} 0.0.0.0:*\n` } : undefined,
  });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  const { app, page } = fixture;
  const clipboardBefore = await app.evaluate(({ clipboard }) => clipboard.readText());
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await createHost(page, ssh.port, password);
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const module = page.getByTestId("ssh-module");
    await module
      .getByRole("complementary")
      .getByRole("button", { name: /^回环转发夹具 / })
      .click();
    await module.getByRole("button", { name: "连接", exact: true }).click();
    await page.getByRole("button", { name: "信任并连接" }).click();
    await expect(module.getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
    await sshSetting(page, "跳板路由");
    await page.getByRole("button", { name: "辅助代理分享", exact: true }).click();
    await page.getByLabel("已连接主机").selectOption({ label: "回环转发夹具" });
    await page.getByLabel("本机代理端口").fill(String(localPort));
    await page.getByLabel("远端回环端口").fill(String(remotePort));
    await page.getByRole("button", { name: "检测本机端口" }).click();
    await expect(page.getByText("本机代理端口已响应。")).toBeVisible();
    await page.getByRole("button", { name: "开始分享" }).click();
    await expect(page.getByText("分享中", { exact: true })).toBeVisible();
    const verify = page.getByRole("button", { name: "测试 CONNECT" });
    await verify.click();
    await expect(page.getByText(/代理已接受 CONNECT/)).toBeVisible();
    await page.getByRole("button", { name: "复制 Shell 配置", exact: true }).click();
    await expect(page.getByText("已复制配置文本。")).toBeVisible();
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(
      `export http_proxy=http://127.0.0.1:${remotePort} https_proxy=http://127.0.0.1:${remotePort}\n`,
    );

    accepts = false;
    await verify.click();
    await expect(page.getByText(/代理拒绝 CONNECT 或要求认证/)).toBeVisible();
    await expect(page.getByText(/代理已接受 CONNECT/)).toHaveCount(0);
    await page.getByRole("button", { name: "停止分享" }).click();
    await expect(page.getByText("已停止", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "配置预览" })).toHaveCount(0);
    await expect(dial(remotePort)).rejects.toMatchObject({ code: "ECONNREFUSED" });
    await page.getByRole("button", { name: "返回跳板路由" }).click();
    await module.getByRole("button", { name: "返回会话", exact: true }).click();
    await expect(module.getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
  } finally {
    try {
      await app.evaluate(({ clipboard }, previous) => clipboard.writeText(previous), clipboardBefore);
    } finally {
      await fixture.close();
      await Promise.all([close(proxy), ssh.close()]);
    }
  }
});

test("P07 Workbench ViaShell confirms a TCP exit and cannot be selected for Remote", async () => {
  test.skip(process.platform !== "linux" || !existsSync("/usr/bin/python3"), "Linux system Python 3 is required");
  const password = randomUUID();
  let directAttempts = 0;
  const ssh = await startFakeSsh({
    password,
    denyDirectTcp: () => {
      directAttempts++;
      return true;
    },
    onInteractiveShell: localPosixRelayShell,
  });
  const upstream = net.createServer((socket) => socket.pipe(socket));
  const targetPort = await bind(upstream);
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  let socket: net.Socket | undefined;
  try {
    const { page } = fixture;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await createHost(page, ssh.port, password);
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    await sshTool(page, "隧道恢复");
    await page.getByRole("button", { name: "新建规则" }).click();
    const editor = page.getByRole("dialog", { name: "新建转发规则" });
    await editor.getByLabel("转发模式").selectOption("remote");
    await expect(editor.getByLabel("出口中继")).toHaveCount(0);
    await editor.getByLabel("转发模式").selectOption("local");
    await editor.getByLabel("出口中继").selectOption("shell");
    const listenPort = await port();
    await editor.getByLabel("规则名称").fill("ViaShell 回环");
    await editor.getByLabel("固定监听端口").fill(String(listenPort));
    await editor.getByLabel("目标端口").fill(String(targetPort));
    await editor.getByRole("button", { name: "保存规则" }).click();
    await expect(editor).toBeHidden();
    const rule = page.getByTestId("ssh-forward-rule").filter({ has: page.getByText("ViaShell 回环", { exact: true }) });
    await expect(rule).toContainText("Local · ViaShell");
    await toggle(rule).click();
    await expect(rule.getByRole("status")).toHaveText("等待核对主机指纹");
    await ruleAction(rule, "核对主机指纹…");
    await page.getByRole("button", { name: "信任并连接" }).click();
    await expect(rule.getByRole("status")).toHaveText("监听中");
    socket = await dial(listenPort);
    const binary = Buffer.from([0, 255, 66, 10]);
    socket.write(binary);
    expect(await readExactly(socket, binary.length)).toEqual(binary);
    expect(directAttempts).toBe(0);
    await expect(toggle(rule)).toBeChecked();
    await toggle(rule).click();
    await expect(rule.getByRole("status")).toHaveText("已停止");
    await expect(toggle(rule)).not.toBeChecked();
    await expect(dial(listenPort)).rejects.toMatchObject({ code: "ECONNREFUSED" });
  } finally {
    socket?.destroy();
    await fixture.close();
    await Promise.all([close(upstream), ssh.close()]);
  }
});

test("A10 Workbench forwards bytes in all four modes and releases each loopback listener", async () => {
  test.setTimeout(60_000);
  const password = randomUUID();
  const ssh = await startFakeSsh({ password, remoteForwarding: true });
  const upstream = net.createServer((socket) => socket.pipe(socket));
  const targetPort = await bind(upstream);
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  const sockets = new Set<net.Socket>();
  try {
    const { page } = fixture;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await createHost(page, ssh.port, password);
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    await sshTool(page, "隧道恢复");
    const rules = page.getByTestId("ssh-forward-rule");
    const ports = new Map<ForwardMode, number>();
    for (const mode of ForwardMode.options) {
      const listenPort = mode === "remote" ? undefined : await port();
      if (listenPort !== undefined) ports.set(mode, listenPort);
      await page.getByRole("button", { name: "新建规则" }).click();
      const dialog = page.getByRole("dialog", { name: "新建转发规则" });
      await dialog.getByLabel("规则名称").fill(`测试 ${forwardLabels[mode]}`);
      await dialog.getByLabel("转发模式").selectOption(mode);
      if (mode === "local") await dialog.getByLabel("断线后提供恢复操作").check();
      if (listenPort === undefined) await dialog.getByLabel("自动分配监听端口").check();
      else await dialog.getByLabel("固定监听端口").fill(String(listenPort));
      if (mode === "local" || mode === "remote") {
        await expect(dialog.getByRole("group", { name: mode === "local" ? "远端目的地" : "本机目的地" })).toBeVisible();
        await dialog.getByLabel("目标端口").fill(String(targetPort));
      } else {
        await expect(dialog.getByLabel("目标主机")).toHaveCount(0);
        await expect(dialog.getByLabel("目标端口")).toHaveCount(0);
      }
      await dialog.getByRole("button", { name: "保存规则" }).click();
      await expect(dialog).toBeHidden();
      const row = rules.filter({ has: page.getByText(`测试 ${forwardLabels[mode]}`, { exact: true }) });
      await expect(row.getByRole("status")).toHaveText("已配置");
      if (listenPort !== undefined) await expect(dial(listenPort)).rejects.toMatchObject({ code: "ECONNREFUSED" });
      await ruleAction(row, "编辑…");
      const editor = page.getByRole("dialog", { name: "编辑转发规则" });
      await expect(editor.getByLabel("转发模式")).toHaveValue(mode);
      if (listenPort === undefined) {
        await expect(editor.getByLabel("自动分配监听端口")).toBeChecked();
        await expect(editor.getByLabel("固定监听端口")).toHaveCount(0);
      } else {
        await expect(editor.getByLabel("固定监听端口")).toHaveValue(String(listenPort));
      }
      await editor.getByRole("button", { name: "取消" }).click();
      await expect(editor).toBeHidden();
    }

    const local = rules.filter({ has: page.getByText("测试 Local", { exact: true }) });
    const localPort = ports.get("local")!;
    await toggle(local).click();
    await expect(local.getByRole("status")).toHaveText("等待核对主机指纹");
    await expect(dial(localPort)).rejects.toMatchObject({ code: "ECONNREFUSED" });
    await ruleAction(local, "核对主机指纹…");
    await page.getByRole("button", { name: "信任并连接" }).click();
    await expect(local.getByRole("status")).toHaveText("监听中");
    await expect(local).toContainText(`服务端实际监听 ${FORWARD_BIND}:${localPort}`);
    await expect(local).toContainText("专用隧道连接");
    await expect(local).toContainText("监听已建立，尚未确认目的地可达");
    const remote = rules.filter({ has: page.getByText("测试 Remote", { exact: true }) });
    await toggle(remote).click();
    await expect(remote.getByRole("status")).toHaveText("服务端已确认");
    await expect(remote).toContainText(`远端请求 ${FORWARD_BIND}:0`);
    const acknowledgement = await remote.getByText(/服务端确认端口/).innerText();
    const remotePort = Number(/服务端确认端口\s+(\d+)/.exec(acknowledgement)?.[1]);
    expect(remotePort).toBeGreaterThan(0);
    await expect(remote).toContainText(`服务端确认端口 ${remotePort}`);
    await expect(remote).toContainText("实际绑定地址由服务端策略");
    await expect(remote).not.toContainText("服务端实际监听");
    const bytes = Buffer.from("Workbench forward");
    async function connect(port: number) {
      const socket = await dial(port);
      sockets.add(socket);
      return socket;
    }
    async function exchange(socket: net.Socket) {
      socket.write(bytes);
      expect(await readExactly(socket, bytes.length)).toEqual(bytes);
    }
    await exchange(await connect(remotePort));
    await expect(remote).toContainText(`活动 1 · 累计 1 · 上传 ${bytes.length} B · 下载 ${bytes.length} B`);
    await toggle(remote).click();
    await expect(remote.getByRole("status")).toHaveText("已停止");
    await expect(dial(remotePort)).rejects.toMatchObject({ code: "ECONNREFUSED" });
    await exchange(await connect(localPort));
    await expect(local).toContainText(`活动 1 · 累计 1 · 上传 ${bytes.length} B · 下载 ${bytes.length} B`);

    const socks = rules.filter({ has: page.getByText("测试 SOCKS5", { exact: true }) });
    const socksPort = ports.get("socks5")!;
    await toggle(socks).click();
    await expect(socks.getByRole("status")).toHaveText("监听中");
    const socksSocket = await connect(socksPort);
    socksSocket.write(Buffer.from([5, 1, 0]));
    expect(await readExactly(socksSocket, 2)).toEqual(Buffer.from([5, 0]));
    socksSocket.write(Buffer.from([5, 1, 0, 1, 127, 0, 0, 1, targetPort >>> 8, targetPort & 255]));
    expect((await readExactly(socksSocket, 10))[1]).toBe(0);
    await exchange(socksSocket);
    await expect(socks).toContainText(`上传 ${bytes.length} B · 下载 ${bytes.length} B`);

    const http = rules.filter({ has: page.getByText("测试 HTTP CONNECT", { exact: true }) });
    const httpPort = ports.get("http-connect")!;
    await toggle(http).click();
    await expect(http.getByRole("status")).toHaveText("监听中");
    const httpSocket = await connect(httpPort);
    const authority = `${FORWARD_BIND}:${targetPort}`;
    httpSocket.write(`CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`);
    const confirmed = Buffer.from("HTTP/1.1 200 Connection Established\r\n\r\n");
    expect(await readExactly(httpSocket, confirmed.length)).toEqual(confirmed);
    await exchange(httpSocket);
    await expect(http).toContainText(`上传 ${bytes.length} B · 下载 ${bytes.length} B`);
    expect(ssh.conns).toHaveLength(1);

    await toggle(local).click();
    await expect(local.getByRole("status")).toHaveText("已停止");
    await expect(dial(localPort)).rejects.toMatchObject({ code: "ECONNREFUSED" });
    await exchange(socksSocket);
    await exchange(httpSocket);
    for (const [row, listenPort] of [
      [socks, socksPort],
      [http, httpPort],
    ] as const) {
      await toggle(row).click();
      await expect(row.getByRole("status")).toHaveText("已停止");
      await expect(dial(listenPort)).rejects.toMatchObject({ code: "ECONNREFUSED" });
    }
    await expect.poll(() => ssh.closed()).toBe(1);
    await toggle(local).click();
    await expect(local.getByRole("status")).toHaveText("监听中");
    (await dial(localPort)).destroy();
    await toggle(local).click();
    await expect(local.getByRole("status")).toHaveText("已停止");
    await expect(dial(localPort)).rejects.toMatchObject({ code: "ECONNREFUSED" });

    await ruleAction(local, "断线恢复计划…");
    const plan = page.getByTestId("rule-detail");
    await expect(plan.getByRole("heading", { name: "恢复 SSH 隧道", exact: true })).toBeVisible();
    await expect(
      plan
        .locator("dl.automations-facts > dt")
        .filter({ hasText: /^执行目标$/u })
        .locator("+ dd"),
    ).toHaveText("测试 Local");
    await expect(dial(localPort)).rejects.toMatchObject({ code: "ECONNREFUSED" });
    await plan.getByLabel("重连间隔").fill("90");
    await plan.getByRole("button", { name: "保存调整", exact: true }).click();
    await expect(plan).toContainText("90 秒");
    // Move away from the save notification so hovering it cannot pause its dismissal.
    await plan.getByRole("heading", { name: "恢复 SSH 隧道", exact: true }).hover();
    await plan.getByRole("button", { name: "暂停", exact: true }).click();
    await page
      .getByRole("dialog", { name: "暂停", exact: true })
      .getByRole("button", { name: "确认暂停", exact: true })
      .click();
    await expect(plan.getByRole("button", { name: "恢复", exact: true })).toBeVisible();
    await plan.getByRole("heading", { name: "恢复 SSH 隧道", exact: true }).hover();
    await plan.getByRole("button", { name: "删除计划", exact: true }).click();
    await page
      .getByRole("dialog", { name: "删除计划", exact: true })
      .getByRole("button", { name: "确认删除计划", exact: true })
      .click();
    await expect(plan).toContainText("已移除");
    await expect(plan.getByRole("button", { name: "恢复", exact: true })).toHaveCount(0);
    await expect(dial(localPort)).rejects.toMatchObject({ code: "ECONNREFUSED" });
  } finally {
    for (const socket of sockets) socket.destroy();
    await fixture.close();
    await Promise.all([ssh.close(), close(upstream)]);
  }
});
