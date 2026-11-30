import type { Page } from "@playwright/test";

export async function openAgentHistory(page: Page) {
  if (await page.getByTestId("homecli-history").isVisible()) return;
  await page.getByRole("button", { name: "会话历史与排序", exact: true }).click();
  await page.getByTestId("homecli-history-toggle").click();
}
