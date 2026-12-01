import { chromium, expect, type Page } from "@playwright/test";
import type { CapabilityResult } from "@huhu/contracts";
import { existsSync } from "node:fs";
import path from "node:path";

const edge = process.platform === "win32" ? path.join(process.env["ProgramFiles(x86)"] ?? "C:/Program Files (x86)", "Microsoft", "Edge", "Application", "msedge.exe") : "";
export const browserBinary = [chromium.executablePath(), edge].find((file) => file && existsSync(file));

export async function localWebLink(page: Page) {
  await page.getByRole("button", { name: "能力网关", exact: true }).first().click();
  await page.getByRole("tab", { name: "服务端" }).click();
  const share = page.getByTestId("web-share-panel");
  await share.getByRole("combobox", { name: "分享范围" }).selectOption("local");
  await share.getByRole("button", { name: "启动分享" }).click();
  await expect(share.getByText("运行中", { exact: true })).toBeVisible();
  await share.getByRole("button", { name: "创建邀请" }).click();
  const invite = page.getByRole("dialog", { name: "Web 邀请链接" });
  const link = await invite.getByRole("textbox", { name: /^邀请链接 127.0.0.1:/ }).inputValue();
  if (new URL(link).hostname !== "127.0.0.1") throw new Error("Web 测试需要回环地址");
  await invite.getByRole("button", { name: "完成" }).click();
  return link;
}

export async function desktopCall<T>(page: Page, capability: string, input: unknown = {}): Promise<T> {
  const response = await page.evaluate(
    async ({ capability, input }) => {
      const { baseUrl, token } = await (window as unknown as { huhuHost: { engine(): Promise<{ baseUrl: string; token: string }> } }).huhuHost.engine();
      const res = await fetch(`${baseUrl}/api/v1/call`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ capability, input, requestId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() }),
      });
      return res.json() as Promise<CapabilityResult<T>>;
    },
    { capability, input },
  );
  if (!response.ok) {
    const issues = response.error.details?.issues;
    const validation = Array.isArray(issues) ? issues.map(({ path, code, keys }) => ({ path, code, keys })) : undefined;
    throw new Error(`${capability}: ${response.error.code}: ${response.error.message}${validation ? ` ${JSON.stringify(validation)}` : ""}`);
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
  await page.getByTestId("ssh-module").getByRole("navigation", { name: "SSH 设置分类" }).getByRole("button", { name, exact: true }).click();
}

export async function sshTool(page: Page, name: "工作区模板" | "监控" | "隧道恢复") {
  await sshSetting(page, "监控与工作区模板");
  await page.getByTestId("ssh-module").getByRole("navigation", { name: "监控与工作区模板" }).getByRole("button", { name, exact: true }).click();
}

export async function sshSessionPanel(page: Page, name: "文件" | "隧道") {
  const module = page.getByTestId("ssh-module");
  const workspace = module.locator(".ssh-connection-workspace:visible");
  await expect(workspace).toBeVisible();
  const button = workspace.getByRole("button", { name: "面板", exact: true });
  if ((await button.getAttribute("aria-expanded")) === "false") await button.click();
  await workspace.getByRole("tab", { name, exact: true }).click();
  return workspace;
}
