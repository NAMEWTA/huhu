import { expect, type Page } from "@playwright/test";

export async function openModuleFromDrawer(page: Page, name: string) {
  const drawer = page.getByTestId("workbench-drawer");
  await page.getByTestId("workbench-nav-button").click();
  await drawer.getByRole("button", { name, exact: true }).click();
  await expect(drawer).toBeHidden();
}
