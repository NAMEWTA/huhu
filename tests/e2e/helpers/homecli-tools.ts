import { expect, type Page } from "@playwright/test";
import { call } from "../knowledge/session-slow-bridge.js";

export async function expectHomecliCoreConnected(page: Page) {
  await expect
    .poll(async () => (await call<{ state: string }>(page, "homecli.runtime.coreStatus", {})).state, {
      timeout: 20_000,
    })
    .toBe("connected");
}

export async function openWorkspaceTool(page: Page, name: "文件" | "历史" | "变更") {
  const toggle = page.getByRole("button", { name: "工作区工具", exact: true });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  const tab = page.getByRole("tablist", { name: "工作区工具", exact: true }).getByRole("tab", { name, exact: true });
  await expect(tab).toBeEnabled();
  if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  return tab;
}
export async function openAgentHistory(page: Page) {
  await openWorkspaceTool(page, "历史");
}

export async function createLocalSpace(page: Page, name: string, directory: string) {
  await page.getByTestId("space-new").click();
  const dialog = page.getByRole("dialog", { name: "新建 Space", exact: true });
  await dialog.getByLabel("工作空间名称", { exact: true }).fill(name);
  await dialog.getByLabel("工作目录", { exact: true }).fill(directory);
  await dialog.getByTestId("space-save").click();
  await expect(dialog).toBeHidden();
  const space = page.getByTestId("homecli-space-item").filter({ hasText: name });
  await expect(space).toBeVisible();
  await expect(space).toHaveAttribute("aria-pressed", "true");
  return space;
}
