import { expect, type Page } from "@playwright/test";

export async function openModuleFromDrawer(page: Page, name: string) {
  const rail = page.getByRole("navigation", { name: "功能图标栏" });
  if (await rail.isVisible()) {
    await rail.getByRole("button", { name, exact: true }).click();
    return;
  }
  const drawer = page.getByTestId("workbench-drawer");
  await page.getByTestId("workbench-nav-button").click();
  await drawer.getByRole("button", { name, exact: true }).click();
  await expect(drawer).toBeHidden();
}
