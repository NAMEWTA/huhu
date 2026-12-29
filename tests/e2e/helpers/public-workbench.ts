import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import type { RunningEngine } from "../../../apps/engine/src/boot.js";
import {
  webKeyLink,
  type AccessKeyCreateResult,
  type HostAccessStatus,
  type PublicHostStatus,
} from "../../../packages/contracts/src/public-host.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

export async function engineCall<T>(engine: RunningEngine, capability: string, input: object): Promise<T> {
  const id = randomUUID();
  const response = await fetch("http://127.0.0.1:" + engine.port + "/api/v1/call", {
    method: "POST",
    headers: { authorization: "Bearer " + engine.rendererToken, "content-type": "application/json" },
    body: JSON.stringify({ capability, input, requestId: id, idempotencyKey: id }),
  });
  const result = (await response.json()) as { ok: true; data: T } | { ok: false; error: { message: string } };
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}

export async function startLocalHost(desktop: Page) {
  const listener = await call<PublicHostStatus>(desktop, "host.configure", {
    enabled: true,
    bind: "127.0.0.1",
    port: 0,
  });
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
  try {
    await page.goto(link);
  } catch {
    // Navigation errors can include the entire invitation in the call log.
    throw new Error("浏览器未能打开工作台邀请");
  }
  await engineReady(page);
  expect(new URL(page.url()).hash === "", "加入后应移除邀请片段").toBe(true);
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
