import type { ConnectionStatus } from "../../../plugins/ssh/src/shared/trust.js";
import { createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { chromium, expect, type Locator, type Page } from "@playwright/test";
import type { CapabilityResult } from "@huhu/contracts";
import { existsSync } from "node:fs";
import path from "node:path";

const edge =
  process.platform === "win32"
    ? path.join(
        process.env["ProgramFiles(x86)"] ?? "C:/Program Files (x86)",
        "Microsoft",
        "Edge",
        "Application",
        "msedge.exe",
      )
    : "";
export const browserBinary = [chromium.executablePath(), edge].find((file) => file && existsSync(file));

export async function localWebLink(page: Page) {
  const { link } = await createWebAccess(page, await startLocalHost(page), "SSH 浏览器");
  return link;
}

export async function desktopCall<T>(page: Page, capability: string, input: unknown = {}): Promise<T> {
  const response = await page.evaluate(
    async ({ capability, input }) => {
      const {
        baseUrl,
        host: { token },
      } = await (
        window as unknown as {
          huhuHost: { engine(): Promise<{ baseUrl: string; host: { kind: "desktop"; token: string } }> };
        }
      ).huhuHost.engine();
      const res = await fetch(`${baseUrl}/api/v1/call`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({
          capability,
          input,
          requestId: crypto.randomUUID(),
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      return res.json() as Promise<CapabilityResult<T>>;
    },
    { capability, input },
  );
  if (!response.ok) {
    const issues = response.error.details?.issues;
    const validation = Array.isArray(issues) ? issues.map(({ path, code, keys }) => ({ path, code, keys })) : undefined;
    throw new Error(
      `${capability}: ${response.error.code}: ${response.error.message}${validation ? ` ${JSON.stringify(validation)}` : ""}`,
    );
  }
  return response.data;
}

export async function sshSidebar(page: Page) {
  const module = page.getByTestId("ssh-module");
  await expect(module).toBeVisible();
  const sidebar = module.getByRole("complementary", { name: "远程连接", exact: true });
  if (!(await sidebar.isVisible())) await module.getByRole("button", { name: "主机目录", exact: true }).click();
  return sidebar;
}

export async function sshSetting(page: Page, name: string) {
  const sidebar = await sshSidebar(page);
  await sidebar.getByRole("button", { name: "设置", exact: true }).click();
  await page
    .getByTestId("ssh-module")
    .getByRole("navigation", { name: "SSH 设置分类" })
    .getByRole("button", { name, exact: true })
    .click();
}

export async function sshTool(page: Page, name: "工作区模板" | "监控" | "隧道恢复") {
  await sshSetting(page, "监控与工作区模板");
  await page
    .getByTestId("ssh-module")
    .getByRole("navigation", { name: "监控与工作区模板" })
    .getByRole("button", { name, exact: true })
    .click();
}

export async function sshSessionPanel(page: Page, name: "文件" | "隧道" | "监控" | "传输") {
  const module = page.getByTestId("ssh-module");
  const workspace = module.locator(".ssh-connection-workspace:visible");
  await expect(workspace).toBeVisible();
  const tabs = workspace.getByRole("tablist", { name: /^(右侧面板|面板页签)$/u });
  if (!(await tabs.isVisible()))
    await workspace.getByRole("tablist", { name: "会话视图" }).getByRole("tab", { name: "并排" }).click();
  await tabs.getByRole("tab", { name, exact: true }).click();
  return workspace;
}

/** Resolve the open menu through its trigger, including when the menu is portalled. */
export async function controlledMenu(trigger: Locator) {
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const id = await trigger.getAttribute("aria-controls");
  if (!id) throw new Error("菜单触发器缺少 aria-controls");
  const menu = trigger
    .page()
    .getByRole("menu")
    .and(trigger.page().locator(`[id=${JSON.stringify(id)}]`));
  await expect(menu).toBeVisible();
  return menu;
}

/** 文件面板「⋮ 更多」菜单：打开后点选条目（勾选项用 menuitemcheckbox）。 */
export async function fileMore(files: Locator, name: string, kind: "menuitem" | "menuitemcheckbox" = "menuitem") {
  const trigger = files.getByRole("button", { name: "更多", exact: true });
  await trigger.click();
  const menu = await controlledMenu(trigger);
  await menu.getByRole(kind, { name, exact: true }).click();
}

/** 行末「操作 <文件名>」菜单：点选属性、编辑、下载、重命名、删除等条目。 */
export async function fileRowAction(files: Locator, file: string, action: string) {
  const name = `操作 ${file}`;
  const trigger = files.getByRole("button", { name, exact: true });
  await trigger.click();
  const menu = await controlledMenu(trigger);
  await menu.getByRole("menuitem", { name: action, exact: true }).click();
}

/** 文件面板地址栏：切换为单行完整路径并跳转（Enter）。 */
export async function fileGoto(files: Locator, target: string) {
  await files.getByTestId("files-edit-path").click();
  await files.getByRole("textbox", { name: "远端目录路径" }).fill(target);
  await files.getByRole("textbox", { name: "远端目录路径" }).press("Enter");
}

/** 命令可在菜单退场前完成。再次使用同一触发器前等待该菜单卸载。 */
export async function menuCommand(trigger: Locator, name: string, role: "menuitem" | "menuitemcheckbox" = "menuitem") {
  await trigger.click();
  const menu = await controlledMenu(trigger);
  const id = await menu.getAttribute("id");
  await menu.getByRole(role, { name, exact: true }).click();
  await expect(trigger.page().locator(`[id=${JSON.stringify(id)}]`)).toHaveCount(0);
}

/** 传输行末「操作 <文件名>」菜单。 */
export async function transferAction(row: Locator, name: string) {
  await menuCommand(row.getByRole("button", { name: /^操作 / }), name);
}

export async function shortcutPanel(run: Locator) {
  const trigger = run.getByRole("button", { name: "快捷文本与广播", exact: true });
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const panel = run.page().getByRole("group", { name: "快捷文本与广播", exact: true });
  await expect(panel).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-controls", (await panel.getAttribute("id"))!);
  return panel;
}

export async function openSsh(page: Page) {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
  await expect(page.getByTestId("ssh-module")).toBeVisible();
}

export async function approve(page: Page, hostId: string) {
  let prompt: Extract<ConnectionStatus, { prompt: unknown }>["prompt"] | undefined;
  await expect
    .poll(async () => {
      const statuses = await desktopCall<ConnectionStatus[]>(page, "ssh.connections.status");
      const status = statuses.find((entry) => entry.hostId === hostId);
      prompt = status?.state === "waiting" ? status.prompt : undefined;
      return Boolean(prompt);
    })
    .toBe(true);
  if (!prompt) throw new Error("回环夹具没有待答指纹");
  await desktopCall(page, "ssh.hostKey.decide", {
    attemptId: prompt.attemptId,
    promptId: prompt.promptId,
    hop: prompt.hop,
    accept: true,
    remember: true,
  });
}

export function saveHost(page: Page, name: string, port: number, password: string) {
  return desktopCall<{ hostId: string }>(page, "ssh.hosts.configure", {
    name,
    host: "127.0.0.1",
    port,
    user: "fixture",
    authKind: "password",
    expectedRevision: null,
    vaultPassphrase: "ssh-fixture-wrap",
    credentials: [{ action: "replace", purpose: "password", value: password }],
  });
}

/** Check the independent renderer, including the rule inside the file window's narrow media query. */
export async function expectSshWindowStyles(page: Page, view: "terminal" | "workspace" | "files" | "tools") {
  const seen = await page.evaluate(() => {
    const probes = new Map<number, readonly [string, string, string]>([
      [29, [".hu-entry-input[data-entry]", "inline-size", "4rem"]],
      [30, [".hu-search-box", "display", "flex"]],
      [37, [".hu-setting-row", "flex-wrap", "wrap"]],
      [63, ['.hu-tabstrip[data-orientation="vertical"]', "flex-direction", "column"]],
    ] as const);
    const found: number[] = [];
    for (const link of document.querySelectorAll<HTMLLinkElement>("link[data-huhu-style-slot]")) {
      const rank = Number(link.dataset.huhuStyleSlot);
      const marker = probes.get(rank);
      if (!marker) continue;
      if (!link.sheet || link.sheet.disabled) throw Error("独立窗口样式未生效 " + rank);
      const [selector, property, value] = marker;
      const pending = [...link.sheet.cssRules];
      let matched = false;
      while (pending.length) {
        const rule = pending.pop();
        if (rule instanceof CSSGroupingRule) pending.push(...rule.cssRules);
        if (
          rule instanceof CSSStyleRule &&
          rule.selectorText === selector &&
          rule.style.getPropertyValue(property) === value
        )
          matched = true;
      }
      if (!matched) throw Error("独立窗口缺少规则 " + selector);
      found.push(rank);
    }
    return found;
  });
  expect(seen, "首次打开 SSH " + view).toEqual(
    view === "files" ? [29, 30, 37] : view === "workspace" ? [29, 63] : [29],
  );
}
