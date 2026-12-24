import {treeItem} from "../../../tests/e2e/helpers/tree.js";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { expectHomecliCoreConnected } from "../../../tests/e2e/helpers/homecli-tools.js";
import { openApp, withPluginChoices } from "../../../tests/e2e/helpers/launch.js";
import { engineReady } from "../../../tests/e2e/knowledge/session-slow-bridge.js";
import { desktopCall, sshSidebar } from "../../../tests/e2e/ssh/workbench.js";

const panels = ".shell-page-surface > [data-pane]";

async function openModule(page: Page, id: string) {
  await page.getByTestId("rail-module-" + id).click();
  await expect(page.locator(panels + '[data-layer="active"]')).toHaveAttribute("data-pane", id);
}

async function identity(node: Locator, attribute: string) {
  await expect(node).toHaveAttribute(attribute, /.+/);
  return (await node.getAttribute(attribute))!;
}

async function rememberTerminal(pane: Locator) {
  const view = pane.getByTestId("terminal-view");
  await expect(view).toHaveAttribute("data-state", "open", { timeout: 20_000 });
  const id = await identity(pane, "data-session-id");
  const xterm = view.locator(".xterm");
  const original = await xterm.elementHandle();
  return {
    id,
    rows: view.locator(".xterm-rows"),
    async type(text: string) {
      const input = view.locator(".xterm-helper-textarea");
      await expect(view).toBeVisible();
      await input.focus();
      await expect(input).toBeFocused();
      await view.page().keyboard.type(text);
    },
    async check() {
      await expect(pane).toHaveAttribute("data-session-id", id);
      await expect(view).toHaveAttribute("data-state", "open");
      expect(await xterm.evaluate((node, before) => node === before, original)).toBe(true);
    },
  };
}

async function connectLoopback(page: Page, server: Awaited<ReturnType<typeof startFakeSsh>>, password: string) {
  const { hostId } = await desktopCall<{ hostId: string }>(page, "ssh.hosts.configure", {
    name: "A13 回环",
    host: "127.0.0.1",
    port: server.port,
    user: "fixture",
    authKind: "password",
    credentials: [],
    expectedRevision: null,
  });
  await openModule(page, "ssh");
  const sidebar = await sshSidebar(page);
  await sidebar.getByRole("button", { name: /^A13 回环 127/ }).first().click();
  await page.getByTestId("ssh-module").getByRole("button", { name: "连接", exact: true }).click();
  const trust = page.getByTestId("hostkey-dialog");
  await expect(trust).toContainText(server.fingerprint);
  await trust.getByRole("button", { name: "仅本次信任", exact: true }).click();
  const prompt = page.getByRole("dialog", { name: "输入密码", exact: true });
  await prompt.getByLabel("本次连接密码").fill(password);
  await prompt.getByRole("button", { name: "提交回答", exact: true }).click();
  await expect(prompt).toBeHidden();
  return hostId;
}

test("A13 四个受保护槽取消还焦再保存打开第五页，HomeCLI 与 SSH 原连接仍可交互", async () => {
  const password = randomUUID();
  let release=()=>{}, freeSetting=()=>{};
  const server = await startFakeSsh({ username: "fixture", password });
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    desktop = await openApp({}, withPluginChoices({ homecli: true, ssh: true, tasks: true, notes: true }, (root) => writeFileSync(join(root,"protected.md"),"A13 connected initial\n")));
    const { page } = desktop;
    await engineReady(page);
    // 即使重新接回同一会话，也不能把断线重连算作保活。
    const events: string[] = [];
    page.on("websocket", (socket) => {
      const path = new URL(socket.url()).pathname;
      if (!path.startsWith("/ws/terminal/")) return;
      const id = decodeURIComponent(path.slice("/ws/terminal/".length));
      events.push("open:" + id);
      socket.on("close", () => events.push("close:" + id));
    });

    await openModule(page, "homecli");
    await expectHomecliCoreConnected(page);
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    const launch = page.getByRole("dialog", { name: "新建会话", exact: true });
    await launch.getByRole("radio", { name: "Shell", exact: true }).check();
    await launch.getByTestId("launch-shell").click();
    await expect(launch).toBeHidden();
    const pane = page.getByTestId("workspace-pane");
    const local = await rememberTerminal(pane);
    const terminalId = await identity(pane, "data-terminal-address");
    const windows = process.platform === "win32";
    if (windows) await expect(local.rows).toContainText(/PS .*?>/u, { timeout: 20_000 });
    const printPid = async (marker: string) => {
      await local.type(`echo "${marker}-${windows ? "$PID" : "$$"}"`);
      await page.keyboard.press("Enter");
    };
    await printPid("BEFORE");
    await expect(local.rows).toContainText(/BEFORE-\d+/);
    const pid = (await local.rows.textContent())!.match(/BEFORE-(\d+)/)![1];

    const hostId = await connectLoopback(page, server, password);
    const workspace = page.getByTestId("ssh-module").locator(".ssh-connection-workspace");
    const remote = await rememberTerminal(workspace.locator(".ssh-terminal-pane"));
    const connectionId = await identity(workspace, "data-connection");
    await expect(remote.rows).toContainText("welcome");
    await remote.type("A");
    await expect(remote.rows).toContainText("ECHO:A");

    async function checkConnections() {
      await local.check();
      await remote.check();
      await expect(pane).toHaveAttribute("data-terminal-address", terminalId);
      await expect(workspace).toHaveAttribute("data-connection", connectionId);
      expect(await desktopCall(page, "homecli.sessions.list")).toMatchObject([
        { id: local.id, terminalId, state: "running" },
      ]);
      expect(await desktopCall(page, "ssh.shells.list", { hostId })).toMatchObject([
        { id: remote.id, hostId, state: "running" },
      ]);
      expect(await desktopCall(page, "ssh.connections.status")).toMatchObject([
        { hostId, connectionId, state: "connected" },
      ]);
      expect(server.conns.length).toBe(1);
      expect(server.closed()).toBe(0);
      expect(events).toEqual(["open:" + local.id, "open:" + remote.id]);
    }

    await checkConnections();
    const slots = page.locator(panels + ':not([data-pane="homecli"], [data-pane="ssh"])');
    const slotIds = () => slots.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-pane")).sort());
    const notesHeld=new Promise<void>(done=>release=done);
    const settingsHeld=new Promise<void>(done=>freeSetting=done);
    let notes=0,settings=0;
    await page.route("**/api/v1/call",async route=>{
      const body=route.request().method()==="POST"?route.request().postDataJSON():null;
      if(body?.capability==="notes.save" && body.input.path==="protected.md"){ notes++; await notesHeld; }
      if(body?.capability==="settings.update" && body.input.patch?.appearance?.fontSize!==undefined){ settings++; await settingsHeld; }
      return route.continue();
    });
    await openModule(page,"home");
    await page.getByTestId("home-customize").click();
    await page.getByRole("button",{name:"添加卡片",exact:true}).click();
    await page.getByRole("button",{name:"添加 习惯",exact:true}).click();
    await page.getByTestId("home-dashboard-save").click();
    await page.getByLabel("新习惯").fill("保活测试");
    await openModule(page,"tasks");
    await openModule(page,"settings");
    await page.getByTestId("settings-nav-appearance").click();
    await page.getByRole("slider",{name:"界面字号"}).fill("15");
    await expect.poll(()=>settings).toBe(1);
    await openModule(page,"notes");
    await treeItem(page,"protected.md").click();
    const editor=page.getByTestId("markdown-editor").locator(".ProseMirror");
    await expect(editor).toContainText("A13 connected initial");
    await editor.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" A13-protected-text");
    await expect(editor).toContainText("A13-protected-text");
    expect(await slotIds()).toEqual(["home","notes","settings","tasks"]);
    await checkConnections();
    const fifth=page.getByTestId("rail-module-plugins");
    const settle=page.getByRole("dialog",{name:"4 个页面都有未完成的工作"});
    for(const action of ["cancel","escape","save"]){
      await fifth.click();
      const cancel=settle.getByRole("button",{name:"取消"});
      await expect(cancel).toBeFocused();
      await expect(slots).toHaveCount(4);
      await checkConnections();
      if(action==="cancel") await cancel.click();
      if(action==="escape") await page.keyboard.press("Escape");
      if(action==="save") await settle.getByRole("button",{name:/^保存并释放/}).first().click();
      await expect(settle).toHaveCount(0);
      if(action!=="save"){
        await expect(fifth).toBeFocused();
        await expect(editor).toBeVisible();
        await expect(editor).toContainText("A13-protected-text");
      }
    }
    await expect(page.locator(panels+'[data-layer="active"]')).toHaveAttribute("data-pane","plugins");
    expect(await slotIds()).toEqual(["notes","plugins","settings","tasks"]);
    release(); freeSetting();
    await expect.poll(()=>readFileSync(join(desktop!.vault,"protected.md"),"utf-8")).toContain("A13-protected-text");
    await expect.poll(()=>readFileSync(join(desktop!.vault,".huhu/home/habits.json"),"utf-8")).toContain("保活测试");
    await expect.poll(async()=> (await desktopCall<any>(page,"settings.get",{})).appearance.fontSize).toBe(15);
    expect(notes).toBe(1);expect(settings).toBe(1);
    await checkConnections();
    await openModule(page, "homecli");
    await expect(pane).toHaveAttribute("data-active", "true");
    await printPid("AFTER");
    await expect(local.rows).toContainText(`AFTER-${pid}`);
    await openModule(page, "ssh");
    await expect(workspace.locator(".ssh-terminal-pane")).toHaveAttribute("data-focused", "true");
    await remote.type("Z");
    await expect(remote.rows).toContainText("ECHO:Z");
    expect(await slotIds()).toEqual(["notes", "plugins", "settings", "tasks"]);
    await checkConnections();
  } finally {
    try {
      release(); freeSetting(); await desktop?.close();
    } finally {
      await server.close();
    }
  }
});
