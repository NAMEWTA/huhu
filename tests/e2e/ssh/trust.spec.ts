import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { deviceVaultInstance } from "../../../apps/engine/src/device-vault-instance.js";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ConnectionStatus, HostKeyPrompt, KnownHostKey } from "../../../plugins/ssh/src/shared/trust.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { startWorkbenchTopology } from "../../../plugins/ssh/test/workbench-topology.js";
import { relayToLoopback } from "../../../plugins/ssh/test/shell-relay-fixture.js";
import {
  makeEncryptedOpenSshKey,
  makePuttyKey,
  startFixtureAgent,
  supportsFixtureAgent,
} from "../../../plugins/ssh/test/key-auth-fixture.js";
import { openApp, openRestartableOwnedApp, withPluginChoices } from "../helpers/launch.js";
import {
  browserBinary,
  controlledMenu,
  desktopCall,
  fileGoto,
  localWebLink,
  sshSetting,
  sshSidebar,
} from "./workbench.js";

async function deviceTrust(app: Awaited<ReturnType<typeof openApp>>["app"], vault: string) {
  const profile = await app.evaluate(({ app }) => app.getPath("userData"));
  const { id } = JSON.parse(readFileSync(path.join(vault, ".huhu", "vault.json"), "utf8"));
  const instance = deviceVaultInstance(vault, id);
  if (!instance) throw new Error("无法确定测试资料库的设备实例");
  return path.join(profile, "module-credentials", "ssh", instance, "known_hosts");
}

const moduleView = (page: Page) => page.getByTestId("ssh-module");
const dialog = (page: Page) => page.getByTestId("hostkey-dialog");
const connect = (page: Page) =>
  moduleView(page)
    .getByRole("button", { name: /^(连接|重新连接)$/ })
    .click();
const selectHost = async (page: Page, name: string) =>
  (await sshSidebar(page))
    .getByRole("button", { name: new RegExp(`^${name} `) })
    .first()
    .click();
const disconnect = async (page: Page) => {
  await moduleView(page).getByRole("button", { name: "断开连接", exact: true }).click();
  const reconnect = moduleView(page).getByRole("button", { name: "重新连接", exact: true });
  const confirm = page.getByTestId("ssh-end-session").getByRole("button", { name: "断开并结束终端", exact: true });
  await expect(reconnect.or(confirm).first()).toBeVisible();
  if (await confirm.isVisible()) await confirm.click();
  await expect(reconnect).toBeVisible();
};

async function openSsh(page: Page) {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
  await expect(moduleView(page)).toBeVisible();
}

async function fixtureHost(
  page: Page,
  name: string,
  port: number,
  password: string,
  jumpHostIds: string[] = [],
): Promise<string> {
  const saved = await desktopCall<{ hostId: string }>(page, "ssh.hosts.configure", {
    expectedRevision: null,
    name,
    host: "127.0.0.1",
    port,
    user: "fixture",
    jumpHostIds,
    authKind: "password",
    connectTimeoutSec: 5,
    vaultPassphrase: "ssh-fixture-wrap",
    credentials: [{ purpose: "password", action: "replace", value: password }],
  });
  return saved.hostId;
}

test("A20 两台回环主机的 SFTP 书签隔离，切换会话和重开资料库后仍定位原目录", async () => {
  test.setTimeout(120_000);
  const password = randomUUID();
  const servers: Awaited<ReturnType<typeof startFakeSsh>>[] = [];
  const home = "/home/test";
  const hosts = [
    { name: "A20 甲", dir: home + "/alpha", prefix: "alpha" },
    { name: "A20 乙", dir: home + "/beta", prefix: "beta" },
  ] as const;
  try {
    for (const host of hosts) {
      const server = await startFakeSsh({ password });
      servers.push(server);
      server.fs.dirs.add(host.dir);
      for (let i = 0; i < 5000; i++) {
        const name = host.prefix + "-" + String(i).padStart(4, "0") + ".txt";
        server.fs.files.set(host.dir + "/" + name, Buffer.alloc(1));
      }
    }
    const fixture = await openRestartableOwnedApp({}, withPluginChoices({ ssh: true }));
    try {
      const ready = async ({ app, page }: Pick<typeof fixture, "app" | "page">) => {
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1420, 900));
        await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
      };
      const { page } = fixture;
      await ready(fixture);
      const expected: { hostId: string; paths: string[] }[] = [];
      for (const [i, host] of hosts.entries()) {
        const hostId = await fixtureHost(page, host.name, servers[i]!.port, password);
        expected.push({ hostId, paths: [host.dir] });
      }
      const file = path.join(fixture.vault, ".huhu", "local", "ssh-bookmarks.json");
      const read = () => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);
      const files = (p: Page) => moduleView(p).locator(".ssh-connection-workspace:visible").getByTestId("files-panel");
      const enter = async (p: Page, i: 0 | 1) => {
        await selectHost(p, hosts[i].name);
        await connect(p);
        await expect(dialog(p)).toContainText(servers[i]!.fingerprint);
        await dialog(p).getByRole("button", { name: "仅本次信任", exact: true }).click();
        const workspace = moduleView(p).locator(".ssh-connection-workspace:visible");
        await expect(workspace.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
        await workspace.getByRole("tablist", { name: "会话视图" }).getByRole("tab", { name: "SFTP" }).click();
        await expect(files(p).getByTestId("files-path")).toHaveText(home);
      };
      const menu = async (p: Page) => {
        const trigger = files(p).getByRole("button", { name: "书签", exact: true });
        await trigger.click();
        return controlledMenu(trigger);
      };
      const directory = async (p: Page, i: 0 | 1) => {
        await expect(files(p).getByTestId("files-path")).toHaveText(hosts[i].dir);
        const table = files(p).locator("table[aria-rowcount='5001']");
        await expect(table.getByRole("button", { name: hosts[i].prefix + "-0000.txt", exact: true })).toBeVisible();
      };
      const follow = async (p: Page, i: 0 | 1) => {
        await expect(files(p).getByTestId("files-path")).toHaveText(home);
        const list = await menu(p);
        const target = list.getByRole("menuitem", { name: hosts[i].dir, exact: true });
        await expect(target).toBeEnabled();
        await expect(list.getByRole("menuitem")).toHaveCount(2);
        await expect(list.getByRole("menuitem", { name: hosts[i === 0 ? 1 : 0].dir, exact: true })).toHaveCount(0);
        await target.click();
        await directory(p, i);
      };
      await openSsh(page);
      for (const i of [0, 1] as const) {
        await enter(page, i);
        await fileGoto(files(page), hosts[i].dir);
        await directory(page, i);
        const list = await menu(page);
        const add = list.getByRole("menuitem", { name: "添加当前目录书签", exact: true });
        await expect(add).toBeEnabled();
        await expect(list.getByRole("menuitem")).toHaveCount(1);
        await add.click();
        await expect.poll(read).toEqual({ version: 1, hosts: expected.slice(0, i + 1) });
        await fileGoto(files(page), home);
        await expect(files(page).getByTestId("files-path")).toHaveText(home);
      }
      for (const i of [0, 1] as const) {
        await moduleView(page).getByRole("tab", { name: hosts[i].name, exact: true }).click();
        await follow(page, i);
      }
      await fixture.park();
      const reopened = await fixture.reopen();
      await ready(reopened);
      await openSsh(reopened.page);
      for (const i of [1, 0] as const) {
        await enter(reopened.page, i);
        await follow(reopened.page, i);
      }
      expect(read()).toEqual({ version: 1, hosts: expected });
    } finally {
      await fixture.close();
    }
  } finally {
    await Promise.all(servers.map((server) => server.close()));
  }
});

test("H3.1 缺失本机身份可重开提示并使用一次性密码，旧回复和凭据不留存", async () => {
  const password = randomUUID();
  let attempts = 0;
  const server = await startFakeSsh({ password, onAuth: () => attempts++ });
  try {
    const fixture = await openApp({}, withPluginChoices({ ssh: true }));
    const { page, vault } = fixture;
    try {
      await openSsh(page);
      const saved = await desktopCall<{ hostId: string; revision: string }>(page, "ssh.hosts.configure", {
        name: "缺失身份夹具",
        host: "127.0.0.1",
        port: server.port,
        user: "fixture",
        authKind: "identity-file",
        expectedRevision: null,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [
          { purpose: "identityFile", action: "replace", value: path.join(vault, "missing-fixture-identity") },
        ],
      });
      const state = () =>
        desktopCall<ConnectionStatus[]>(page, "ssh.connections.status").then((statuses) =>
          statuses.find(({ hostId }) => hostId === saved.hostId),
        );
      await selectHost(page, "缺失身份夹具");
      await connect(page);
      const recovery = page.getByRole("dialog", { name: "恢复本机 SSH 身份" });
      await expect(recovery).toContainText("本机身份文件不可用");
      const pending = await state();
      if (pending?.state !== "auth-waiting") throw new Error("Expected an identity recovery prompt");
      await recovery.getByRole("button", { name: "稍后回答", exact: true }).click();
      await expect(recovery).toHaveCount(0);
      await moduleView(page).getByRole("button", { name: "继续交互认证", exact: true }).click();
      await recovery.getByLabel("替代凭据").selectOption("keyboard-interactive");
      await expect(recovery.getByLabel("一次性密码", { exact: true })).toHaveCount(0);
      await recovery.getByLabel("替代凭据").selectOption("password");
      await recovery.getByLabel("一次性密码", { exact: true }).fill(password);
      await recovery.getByRole("button", { name: "提交回答", exact: true }).click();
      await expect(dialog(page)).toContainText(server.fingerprint);
      expect(attempts).toBe(0);
      await page.getByRole("button", { name: "信任并连接", exact: true }).click();
      await expect.poll(async () => (await state())?.state).toBe("connected");
      const { attemptId, hop, promptId } = pending.authPrompt;
      expect(
        await desktopCall(page, "ssh.authentication.answer", {
          attemptId,
          hop,
          promptId,
          answers: ["password", password],
        }),
      ).toEqual({ applied: false });
      expect(await desktopCall(page, "ssh.hosts.list")).toContainEqual(
        expect.objectContaining({
          id: saved.hostId,
          revision: saved.revision,
          auth: { kind: "identity-file", source: "ssh" },
        }),
      );
      const runtime = path.join(vault, ".huhu", "runtime");
      for (const machine of readdirSync(runtime)) {
        const receipts = path.join(runtime, machine, "idempotency.ndjson");
        if (existsSync(receipts)) expect(readFileSync(receipts, "utf8")).not.toContain("ssh.authentication.answer");
      }
      await disconnect(page);
      await connect(page);
      await expect(recovery).toBeVisible();
      await expect(recovery.getByLabel("一次性密码", { exact: true })).toHaveValue("");
      await recovery.getByRole("button", { name: "取消连接", exact: true }).click();
    } finally {
      await fixture.close();
    }
  } finally {
    await server.close();
  }
});

async function snapshot(page: Page, hostId: string) {
  return (await desktopCall<ConnectionStatus[]>(page, "ssh.connections.status")).find((item) => item.hostId === hostId);
}

test("A01 PuTTY v2, encrypted PuTTY v3 and OpenSSH keys connect after desktop trust", async () => {
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  const servers = [];
  try {
    const { page } = fixture;
    await openSsh(page);
    const passphrase = randomUUID();
    const keys = [
      { name: "PPK v2 fixture", key: makePuttyKey(2) },
      { name: "PPK v3 fixture", key: makePuttyKey(3, passphrase), passphrase },
      { name: "OpenSSH fixture", key: makeEncryptedOpenSshKey(passphrase), passphrase },
    ];
    for (const { name, key, passphrase } of keys) {
      const server = await startFakeSsh({ publicKey: key.publicKey });
      servers.push(server);
      await desktopCall(page, "ssh.hosts.configure", {
        name,
        host: "127.0.0.1",
        port: server.port,
        user: "fixture",
        authKind: "key",
        expectedRevision: null,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [
          { purpose: "privateKey", action: "replace", value: key.privateKey },
          ...(passphrase ? [{ purpose: "passphrase", action: "replace", value: passphrase }] : []),
        ],
      });
      await selectHost(page, name);
      await connect(page);
      await expect(dialog(page)).toContainText(server.fingerprint);
      await dialog(page).getByRole("button", { name: "信任并连接" }).click();
      await expect(moduleView(page).getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
      expect(server.conns).toHaveLength(1);
      await disconnect(page);
    }
  } finally {
    await fixture.close();
    await Promise.all(servers.map((server) => server.close()));
  }
});

test("A01 desktop SSH agent authenticates with its isolated system socket", async () => {
  test.skip(!supportsFixtureAgent(), "需要 Linux OpenSSH 的 ssh-agent、ssh-add 和 ssh-keygen");
  const agent = await startFixtureAgent();
  const server = await startFakeSsh({ publicKey: agent.publicKey });
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    fixture = await openApp({ SSH_AUTH_SOCK: agent.socket }, withPluginChoices({ ssh: true }));
    const { page } = fixture;
    await openSsh(page);
    await desktopCall(page, "ssh.hosts.configure", {
      name: "系统 Agent 回环",
      host: "127.0.0.1",
      port: server.port,
      user: "fixture",
      authKind: "agent",
      expectedRevision: null,
      credentials: [],
    });
    await selectHost(page, "系统 Agent 回环");
    await connect(page);
    await dialog(page).getByRole("button", { name: "信任并连接" }).click();
    await expect(moduleView(page).getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
    expect(server.conns).toHaveLength(1);
  } finally {
    try {
      await fixture?.close();
    } finally {
      await server.close();
      await agent.close();
    }
  }
});

test("A01 desktop answers a multi-question challenge and a second SSH authentication round", async () => {
  const first = randomUUID();
  const second = randomUUID();
  const server = await startFakeSsh({
    keyboardRounds: [
      [
        { text: "Fixture login", echo: true, answer: "fixture" },
        { text: "First response", echo: false, answer: first },
      ],
      [{ text: "Second response", echo: false, answer: second }],
    ],
  });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page } = fixture;
    await fixtureHost(page, "多轮认证回环", server.port, "keyboard fixture");
    await openSsh(page);
    await connect(page);
    await dialog(page).getByRole("button", { name: "信任并连接" }).click();
    const auth = page.getByRole("dialog", { name: "SSH 交互认证" });
    await auth.getByLabel("Fixture login").fill("fixture");
    await expect(auth.getByLabel("First response")).toHaveAttribute("type", "password");
    await auth.getByLabel("First response").fill(first);
    await auth.getByRole("button", { name: "提交回答" }).click();
    await expect(auth.getByLabel("Second response")).toHaveValue("");
    await auth.getByLabel("Second response").fill(second);
    await auth.getByRole("button", { name: "提交回答" }).click();
    await expect(moduleView(page).getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
  } finally {
    await fixture.close();
    await server.close();
  }
});

async function promptFor(page: Page, hostId: string): Promise<HostKeyPrompt> {
  const item = await snapshot(page, hostId);
  if (item?.state !== "waiting" && item?.state !== "key-changed") throw new Error("预期连接存在指纹提示");
  return item.prompt;
}

const known = (page: Page) => desktopCall<KnownHostKey[]>(page, "ssh.knownHosts.list");
const approveOld = (page: Page, prompt: HostKeyPrompt) =>
  desktopCall(page, "ssh.hostKey.decide", {
    attemptId: prompt.attemptId,
    hop: prompt.hop,
    promptId: prompt.promptId,
    accept: true,
  });

test("A03 desktop approves the first-hop ProxyCommand and revokes its live connection", async () => {
  test.skip(process.platform !== "linux", "ProxyCommand executor requires Linux");
  const password = randomUUID();
  const jump = await startFakeSsh({ password });
  const target = await startFakeSsh({ password });
  const { page, vault, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const jumpId = await fixtureHost(page, "代理首跳", jump.port, password);
    const targetId = await fixtureHost(page, "代理目标", target.port, password, [jumpId]);
    const script = path.join(vault, "loopback-proxy.cjs");
    writeFileSync(
      script,
      `
      const [host, port, user] = process.argv.slice(2);
      if (host !== "127.0.0.1" || port !== "${jump.port}" || user !== "fixture") process.exit(1);
      const socket = require("node:net").connect(Number(port), host);
      socket.on("error", () => process.exit(1));
      process.stdin.pipe(socket).pipe(process.stdout);
      socket.once("close", () => process.exit(0));
    `,
    );
    await openSsh(page);
    const editProxy = async () => {
      await sshSetting(page, "跳板路由");
      await page
        .getByRole("article")
        .filter({ has: page.getByRole("checkbox", { name: "代理目标", exact: true }) })
        .getByRole("button", { name: "本机 ProxyCommand", exact: true })
        .click();
      return page.getByRole("dialog", { name: "本机 ProxyCommand" });
    };
    const proxy = await editProxy();
    await expect(proxy).toContainText(`代理首跳 · fixture@127.0.0.1:${jump.port}`);
    await proxy.getByLabel("程序绝对路径").fill(process.execPath);
    await proxy.getByLabel("参数（每行一个）").fill([script, "%h", "%p", "%r"].join("\n"));
    await proxy.getByRole("button", { name: "批准并保存", exact: true }).click();
    await expect(proxy.getByRole("status")).toHaveText("本机已批准");
    expect(jump.conns).toHaveLength(0);
    await proxy.getByRole("button", { name: "返回路由", exact: true }).click();
    await page.getByRole("button", { name: "返回主机", exact: true }).click();
    await selectHost(page, "代理目标");
    await expect(moduleView(page).getByText("本机批准的 ProxyCommand", { exact: true })).toBeVisible();
    await connect(page);
    for (const port of [jump.port, target.port]) {
      await expect(dialog(page)).toContainText(`127.0.0.1:${port}`);
      await dialog(page).getByRole("button", { name: "信任并连接", exact: true }).click();
    }
    await expect
      .poll(() => snapshot(page, targetId))
      .toMatchObject({
        state: "connected",
        route: [{ id: jumpId, outboundProxy: { source: "command" } }, { id: targetId }],
      });
    const revocation = await editProxy();
    await revocation.getByRole("button", { name: "撤销本机批准", exact: true }).click();
    await expect(revocation.getByRole("status")).toHaveText("本机尚未批准");
    await expect.poll(() => snapshot(page, targetId)).toMatchObject({ state: "disconnected" });
    await expect.poll(() => [jump.closed(), target.closed()]).toEqual([1, 1]);
  } finally {
    await close();
    await Promise.all([jump.close(), target.close()]);
  }
});

test("A03 route editor selects ViaShell and authenticates the target over the dedicated channel", async () => {
  const password = randomUUID();
  const target = await startFakeSsh({ password });
  let directAttempts = 0;
  const jump = await startFakeSsh({
    password,
    onInteractiveShell: relayToLoopback(target.port),
    denyDirectTcp: () => {
      directAttempts++;
      return true;
    },
  });
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const jumpId = await fixtureHost(page, "中继跳板", jump.port, password);
    const targetId = await fixtureHost(page, "中继目标", target.port, password, [jumpId]);
    await openSsh(page);
    await sshSetting(page, "跳板路由");
    const route = page
      .getByRole("article")
      .filter({ has: page.getByRole("checkbox", { name: "中继目标", exact: true }) });
    await route.getByLabel("中继方式").selectOption("shell");
    await route.getByRole("button", { name: "保存路由", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "已保存「中继目标」的路由" })).toBeVisible();
    await page.getByRole("button", { name: "返回主机", exact: true }).click();
    await selectHost(page, "中继目标");
    await connect(page);
    for (const port of [jump.port, target.port]) {
      await expect(dialog(page)).toContainText(`127.0.0.1:${port}`);
      await dialog(page).getByRole("button", { name: "信任并连接", exact: true }).click();
    }
    await expect
      .poll(() => snapshot(page, targetId))
      .toMatchObject({
        state: "connected",
        route: [{ id: jumpId }, { id: targetId, viaShell: true }],
      });
    expect(directAttempts).toBe(0);
    await disconnect(page);
    await expect.poll(() => [jump.closed(), target.closed()]).toEqual([1, 1]);
  } finally {
    await close();
    await Promise.all([jump.close(), target.close()]);
  }
});

test("A03 快连空密码在核对指纹后询问，结束时回收临时终端及连接", async () => {
  const password = randomUUID();
  const server = await startFakeSsh({ password });
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    await openSsh(page);
    await (await sshSidebar(page)).getByRole("button", { name: "快速连接", exact: true }).click();
    const address = `fixture@127.0.0.1:${server.port}`;
    const quick = page.getByRole("dialog", { name: "快速连接", exact: true });
    await quick.getByLabel("SSH 目标").fill(address);
    await expect(quick.getByLabel("认证方式")).toHaveValue("password");
    await quick.getByLabel("认证方式").selectOption("agent");
    await expect(quick.getByLabel("密码（可选）")).toHaveCount(0);
    await quick.getByLabel("认证方式").selectOption("password");
    await expect(quick.getByLabel("密码（可选）")).toHaveValue("");
    let firstStatus = true;
    await page.route("**/api/v1/call", async (route) => {
      if (!firstStatus || route.request().postDataJSON()?.capability !== "ssh.quickConnections.status")
        return route.continue();
      firstStatus = false;
      let current: { status: { state: string; hostId: string; attemptId: string } } | undefined;
      await expect
        .poll(async () => {
          const result = await route.fetch();
          current = (await result.json()).data;
          return current?.status.state;
        })
        .toBe("waiting");
      const { hostId, attemptId } = current!.status;
      // Complete the first status request with the older snapshot after the prompt exists.
      await route.fulfill({ json: { ok: true, data: { status: { state: "connecting", hostId, attemptId } } } });
    });
    await quick.getByRole("button", { name: "连接", exact: true }).click();
    await expect(dialog(page)).toContainText(server.fingerprint);
    expect(firstStatus).toBe(false);
    await dialog(page).getByRole("button", { name: "仅本次信任", exact: true }).click();
    const pending = page.getByRole("dialog", { name: "输入密码", exact: true });
    await pending.getByLabel("本次连接密码").fill(password);
    await pending.getByRole("button", { name: "提交回答", exact: true }).click();
    await expect(moduleView(page).getByRole("application", { name: "临时 SSH 终端" })).toBeVisible();
    expect(await desktopCall(page, "ssh.hosts.list", {})).toEqual([]);
    expect(await desktopCall(page, "ssh.shells.list", {})).toEqual([]);
    await moduleView(page).getByRole("button", { name: "结束临时连接", exact: true }).click();
    await expect(moduleView(page).getByRole("tablist", { name: "已打开的连接" })).toHaveCount(0);
    await expect.poll(() => server.closed()).toBe(1);
    expect(await known(page)).toEqual([]);
  } finally {
    await close();
    await server.close();
  }
});

test("B01 B03 B04 四跳连接分别核对指纹及 C 的两轮回答，断开清理所有跳点", async () => {
  const topology = await startWorkbenchTopology({
    C: {
      keyboardRounds: [
        [
          { text: "Account", echo: true, answer: "fixture-c" },
          { text: "Recovery PIN", echo: false, answer: "543210" },
        ],
        [{ text: "OTP", echo: false, answer: "246810" }],
      ],
    },
  });
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    await openSsh(page);
    let jumpHostId: string | undefined;
    for (const { name, host, port, user, password } of topology.nodes) {
      const saved: { hostId: string } = await desktopCall(page, "ssh.hosts.configure", {
        name,
        host,
        port,
        user,
        authKind: "password",
        expectedRevision: null,
        jumpHostIds: jumpHostId ? [jumpHostId] : [],
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ purpose: "password", action: "replace", value: password }],
      });
      jumpHostId = saved.hostId;
    }
    await selectHost(page, "D");
    await connect(page);
    for (const [hop, { name, server }] of topology.nodes.entries()) {
      await expect(dialog(page)).toContainText(server.fingerprint);
      await expect(dialog(page)).toContainText(`第 ${hop + 1} 跳`);
      await dialog(page).getByRole("button", { name: "信任并连接", exact: true }).click();
      if (name !== "C") continue;
      const pending = page.getByRole("dialog", { name: "SSH 交互认证", exact: true });
      await expect(pending).toContainText("第 3 跳");
      await pending.getByLabel("Account").fill("fixture-c");
      await expect(pending.getByLabel("Recovery PIN")).toHaveAttribute("type", "password");
      await pending.getByLabel("Recovery PIN").fill("543210");
      await pending.getByRole("button", { name: "提交回答", exact: true }).click();
      await pending.getByLabel("OTP").fill("246810");
      await pending.getByRole("button", { name: "提交回答", exact: true }).click();
    }
    await expect
      .poll(
        async () =>
          (await desktopCall<ConnectionStatus[]>(page, "ssh.connections.status")).find(
            ({ hostId }) => hostId === jumpHostId,
          )?.state,
      )
      .toBe("connected");
    expect(topology.nodes.map(({ server }) => server.port > 0)).toEqual([true, false, false, false]);
    expect(topology.forwards).toEqual(
      topology.nodes
        .slice(1)
        .map(({ host }, index) => ({ from: topology.nodes[index]!.name, host, port: 22, allowed: true })),
    );
    await disconnect(page);
    await expect.poll(() => topology.nodes.map(({ server }) => server.closed())).toEqual([1, 1, 1, 1]);
  } finally {
    await close();
    await topology.close();
  }
});

test("SSH 首次指纹可重新打开，拒绝与仅本次信任均不写记录", async () => {
  const password = randomUUID();
  const authentications: string[] = [];
  const server = await startFakeSsh({ password, onAuth: (_user, method) => authentications.push(method) });
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(960, 600));
    const hostId = await fixtureHost(page, "直连测试主机", server.port, password);
    const knownFile = await deviceTrust(app, vault);
    await openSsh(page);
    await connect(page);
    const modal = dialog(page);
    await expect(modal).toHaveAccessibleName("首次连接：确认主机身份");
    await expect(modal).toContainText(`直连测试主机 · 127.0.0.1:${server.port}`);
    await expect(modal).toContainText("第 1 跳");
    await expect(modal).toContainText(server.fingerprint);
    await expect(modal).toContainText("ssh-ed25519");
    const first = await promptFor(page, hostId);
    expect(first).toMatchObject({
      target: { id: hostId },
      server: { id: hostId, port: server.port },
      hop: 0,
      fingerprint: server.fingerprint,
    });
    expect(
      await desktopCall(page, "ssh.hostKey.decide", { attemptId: first.attemptId, hop: first.hop, accept: true }),
    ).toEqual({ applied: false });
    expect(authentications).toEqual([]);
    await modal.screenshot({ path: test.info().outputPath("first-fingerprint.png") });
    await modal.getByRole("button", { name: "稍后核对", exact: true }).click();
    await expect(modal).toBeHidden();
    await expect(moduleView(page).getByRole("button", { name: "核对主机指纹", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    await expect(moduleView(page)).toBeHidden();
    await openSsh(page);
    await expect(modal).toBeHidden();
    await moduleView(page).getByRole("button", { name: "核对主机指纹", exact: true }).click();
    await expect(modal).toBeVisible();
    expect(await promptFor(page, hostId)).toEqual(first);
    await page.reload();
    await openSsh(page);
    await expect(modal).toBeVisible();
    expect(await promptFor(page, hostId)).toEqual(first);
    expect(authentications).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await expect.poll(async () => (await snapshot(page, hostId))?.state).not.toBe("waiting");
    expect(await approveOld(page, first)).toEqual({ applied: false });
    await connect(page);
    await expect(modal).toBeVisible();
    await modal.getByRole("button", { name: "拒绝并取消", exact: true }).click();
    await expect(modal).toBeHidden();
    await expect(moduleView(page).getByRole("alert")).toContainText("第 1 跳 · 直连测试主机 · 已拒绝主机指纹");
    expect(await approveOld(page, first)).toEqual({ applied: false });
    expect(authentications).toEqual([]);
    expect(existsSync(knownFile)).toBe(false);

    await connect(page);
    await expect(modal).toBeVisible();
    const once = await promptFor(page, hostId);
    expect(once.attemptId).not.toBe(first.attemptId);
    expect(await approveOld(page, first)).toEqual({ applied: false });
    await modal.getByRole("button", { name: "仅本次信任", exact: true }).click();
    await expect(moduleView(page).getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
    expect(authentications).toContain("password");
    expect(existsSync(knownFile)).toBe(false);
    await disconnect(page);

    await connect(page);
    await expect(modal).toBeVisible();
    await modal.getByRole("button", { name: "信任并连接", exact: true }).click();
    await expect(moduleView(page).getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
    expect(await known(page)).toMatchObject([{ port: server.port, fingerprint: server.fingerprint }]);
    await disconnect(page);
    await connect(page);
    await expect(moduleView(page).getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
    await expect(modal).toBeHidden();
  } finally {
    try {
      await close();
    } finally {
      await server.close();
    }
  }
});

test("SSH 指纹变化阻断准确跳点，经已知主机核对和移除后重新确认", async () => {
  const password = randomUUID();
  const jump = await startFakeSsh({ password });
  let target = await startFakeSsh({ password });
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const jumpId = await fixtureHost(page, "回环跳板", jump.port, password);
    const targetId = await fixtureHost(page, "回环目标", target.port, password, [jumpId]);
    await openSsh(page);
    await selectHost(page, "回环目标");
    await connect(page);
    const modal = dialog(page);
    await expect(modal).toContainText("第 1 跳");
    const first = await promptFor(page, targetId);
    expect(first).toMatchObject({ target: { id: targetId }, server: { id: jumpId }, fingerprint: jump.fingerprint });
    await expect(modal).toContainText(`回环跳板 · 127.0.0.1:${jump.port}`);
    await modal.getByRole("button", { name: "信任并连接", exact: true }).click();
    await expect(modal).toContainText("第 2 跳");
    const second = await promptFor(page, targetId);
    expect(second).toMatchObject({
      attemptId: first.attemptId,
      target: { id: targetId },
      server: { id: targetId },
      fingerprint: target.fingerprint,
    });
    expect(second.promptId).not.toBe(first.promptId);
    expect(await approveOld(page, first)).toEqual({ applied: false });
    await modal.getByRole("button", { name: "信任并连接", exact: true }).click();
    await expect(moduleView(page).getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
    expect(existsSync(path.join(vault, ".huhu/ssh/known_hosts"))).toBe(false);
    const knownFile = await deviceTrust(app, vault);
    const comment = "# test known-hosts annotation\r\n";
    const previous = comment + readFileSync(knownFile, "utf8");
    writeFileSync(knownFile, previous);
    const previousKey = target.fingerprint;
    const targetPort = target.port;
    await disconnect(page);
    await target.close();
    const targetAuth: string[] = [];
    target = await startFakeSsh({ port: targetPort, password, onAuth: (_user, method) => targetAuth.push(method) });
    expect(target.fingerprint).not.toBe(previousKey);

    const jumpClosed = jump.closed();
    await connect(page);
    await expect(modal).toHaveAccessibleName("主机密钥发生变化");
    await expect(modal).toContainText("第 2 跳");
    await expect(modal).toContainText(`回环目标 · 127.0.0.1:${targetPort}`);
    await expect(modal).toContainText(previousKey);
    await expect(modal).toContainText(target.fingerprint);
    await expect(modal.getByRole("button", { name: /信任并连接|仅本次信任/ })).toHaveCount(0);
    expect(targetAuth).toEqual([]);
    expect(readFileSync(knownFile, "utf8")).toBe(previous);
    expect(await approveOld(page, second)).toEqual({ applied: false });
    expect(await approveOld(page, await promptFor(page, targetId))).toEqual({ applied: false });
    await expect.poll(() => jump.closed()).toBeGreaterThan(jumpClosed);
    await modal.screenshot({ path: test.info().outputPath("changed-fingerprint.png") });

    await modal.getByRole("button", { name: "到已知主机复核" }).click();
    const panel = page.getByTestId("ssh-known-hosts");
    await expect(panel).toBeVisible();
    const oldRow = panel.getByRole("row").filter({ hasText: previousKey });
    await expect(oldRow).toContainText(`127.0.0.1:${targetPort}`);
    await expect(panel.getByRole("row").filter({ hasText: jump.fingerprint })).toBeVisible();
    await oldRow.getByRole("button", { name: "移除指纹", exact: true }).click();
    const remove = page.getByRole("dialog", { name: "移除保存的指纹" });
    await remove.getByRole("button", { name: "取消", exact: true }).click();
    await expect(remove).toBeHidden();
    expect(readFileSync(knownFile, "utf8")).toBe(previous);
    await oldRow.getByRole("button", { name: "移除指纹", exact: true }).click();
    await remove.getByRole("button", { name: "移除指纹", exact: true }).click();
    await expect(oldRow).toHaveCount(0);
    expect(await known(page)).toMatchObject([{ port: jump.port, fingerprint: jump.fingerprint }]);
    expect(readFileSync(knownFile, "utf8")).toMatch(/^# test known-hosts annotation\r\n/);
    expect((await snapshot(page, targetId))?.state).toBe("key-changed");
    expect(targetAuth).toEqual([]);
    await panel.screenshot({ path: test.info().outputPath("known-hosts-reviewed.png") });

    await selectHost(page, "回环目标");
    await connect(page);
    await expect(modal).toHaveAccessibleName("首次连接：确认主机身份");
    await expect(modal).toContainText("第 2 跳");
    await expect(modal).toContainText(target.fingerprint);
    expect(await approveOld(page, second)).toEqual({ applied: false });
    await modal.getByRole("button", { name: "信任并连接", exact: true }).click();
    await expect(moduleView(page).getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
    expect(targetAuth).toContain("password");
    expect(await known(page)).toMatchObject([{ fingerprint: jump.fingerprint }, { fingerprint: target.fingerprint }]);
  } finally {
    try {
      await close();
    } finally {
      await Promise.all([target.close(), jump.close()]);
    }
  }
});

test("SSH 回环 Web 工作台可核对指纹，已知主机管理写入限桌面", async () => {
  test.skip(!browserBinary, "当前环境未安装 Playwright Chromium 或 Microsoft Edge");
  const password = randomUUID();
  const received: string[] = [];
  const server = await startFakeSsh({ password, onAuth: (_user, method) => received.push(method) });
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  let browser: Browser | undefined;
  try {
    await openSsh(page);
    const hostId = await fixtureHost(page, "浏览器测试主机", server.port, password);
    const link = await localWebLink(page);
    if (!browserBinary) throw new Error("未找到原 Chromium 测试夹具可执行文件");
    browser = await chromium.launch({ executablePath: browserBinary, headless: true });
    const web = await browser.newPage();
    await web.goto(link);
    await web.getByRole("button", { name: "远程连接", exact: true }).first().click();
    await connect(web);
    await expect(dialog(web)).toContainText(server.fingerprint);
    expect((await promptFor(page, hostId)).target.id).toBe(hostId);
    expect(received).toEqual([]);
    await dialog(web).getByRole("button", { name: "信任并连接", exact: true }).click();
    await expect(moduleView(web).getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
    expect(received).toContain("password");
    await sshSetting(web, "已知主机");
    const panel = web.getByTestId("ssh-known-hosts");
    await expect(panel).toContainText(server.fingerprint);
    await expect(panel.getByRole("button", { name: "移除指纹" })).toHaveCount(0);
    const [key] = await known(page);
    expect(
      await web.evaluate(async (input) => {
        const response = await fetch("/api/v1/call", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            capability: "ssh.knownHosts.forget",
            input,
            requestId: "ssh-web-forget",
            idempotencyKey: "ssh-web-forget",
          }),
        });
        const data = await response.json();
        return data?.error?.code;
      }, key),
    ).toBe("PERMISSION_DENIED");
    expect(await known(page)).toEqual([key]);
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        await close();
      } finally {
        await server.close();
      }
    }
  }
});
