import { expect, type Page } from "@playwright/test";
import { call } from "../knowledge/session-slow-bridge.js";

export async function expectHomecliCoreConnected(page: Page) {
  await expect.poll(async () => (await call<{ state: string }>(page, "homecli.runtime.coreStatus", {})).state, { timeout: 20_000 }).toBe("connected");
}

export async function openAgentHistory(page: Page) {
  if (await page.getByTestId("homecli-history").isVisible()) return;
  await page.getByRole("button", { name: "会话历史与排序", exact: true }).click();
  await page.getByTestId("homecli-history-toggle").click();
}
