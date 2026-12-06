import { expect, type Page } from "@playwright/test";
import { webKeyLink, type AccessKeyCreateResult, type HostAccessStatus, type PublicHostStatus } from "../../../packages/contracts/src/public-host.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

export async function startLocalHost(desktop: Page) {
  const listener = await call<PublicHostStatus>(desktop, "host.configure", { enabled: true, bind: "127.0.0.1", port: 0 });
  if (listener.state !== "running") throw new Error(`测试公开 Host 未运行：${listener.state}`);
  return listener;
}

export async function createWebAccess(desktop: Page, listener: PublicHostStatus, name: string) {
  const key = await call<AccessKeyCreateResult>(desktop, "access.keys.create", { name, purpose: "web" });
  const link = webKeyLink(listener, key.token);
  if (!link) throw new Error("测试公开 Host 未返回 Web 地址");
  return { id: key.id, link, origin: new URL(link).origin };
}

export async function connectWebWorkbench(page: Page, link: string) {
  await page.goto(link);
  await engineReady(page);
  expect(new URL(page.url()).hash).toBe("");
  const session = await page.request.get(new URL("/api/v1/bootstrap", page.url()).href);
  try {
    expect(session.ok()).toBe(true);
  } finally {
    await session.dispose();
  }
}

export async function stopLocalHost(desktop: Page) {
  const { listener } = await call<HostAccessStatus>(desktop, "host.status", {});
  if (listener.requested) await call(desktop, "host.configure", { ...listener.requested, enabled: false });
}
