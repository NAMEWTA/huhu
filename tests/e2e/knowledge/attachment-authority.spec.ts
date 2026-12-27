import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });
const photo = "B10-受限.png";
const control = "B10-公开.md";
const base64 = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGOQqDjxn4GB4T8ADrsDVzIHTfAAAAAASUVORK5CYII=";

async function invite(page: Page) {
  await engineReady(page);
  const scope = { scopeId: "scope-btenphoto" };
  await call(
    page,
    "knowledge.sources.configure",
    {
      registration: { kind: "vault", path: photo },
      expectedRevision: "r0",
      scope,
      permissions: { recall: true, evidence: true },
    },
    "b10-image-origin",
  );
  const access = await createWebAccess(page, await startLocalHost(page), "图片查看");
  let { revision } = await call<{ revision: string }>(page, "knowledge.policy.read", {});
  const grant = async (enabled: boolean) => {
    const updated = await call<{ revision: string }>(page, "knowledge.policy.update", {
      expectedRevision: revision,
      grants: enabled ? [{ subject: access.id, scope, purposes: ["recall", "evidence"] }] : [],
    });
    revision = updated.revision;
  };
  await grant(true);
  const resources = { "knowledge.scopes": [scope.scopeId] };
  const preview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
    resources,
  });
  await call(page, "gateway.policy.update", {
    resources,
    expectedRevision: preview.revision,
    catalogRevision: preview.catalogRevision,
  });
  await grant(false);
  return { access, grant };
}

async function observeImages(web: Page) {
  // Count even a transient cache hit between two Playwright assertions.
  return web.evaluateHandle(() => {
    const selector = 'img[data-testid="file-image"]';
    let mounts = 0;
    const observer = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) mounts++;
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const revoked = new Set<string>();
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = (url) => {
      revoke.call(URL, url);
      revoked.add(url);
    };
    return { count: () => mounts, retired: (url: string) => revoked.has(url) };
  });
}

test("B10 受邀 Web 图片读取在途和显示后撤权，重新授权须等新的读取", async () => {
  test.setTimeout(100_000);
  const { page, vault, close } = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (root) => {
      writeFileSync(path.join(root, photo), Buffer.from(base64, "base64"), { flag: "wx" });
      writeFileSync(path.join(root, control), "公开对照", { flag: "wx" });
    }),
  );
  let browser: Browser | undefined;
  try {
    const { access, grant } = await invite(page);
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1280, height: 850 }, reducedMotion: "reduce" });
    await connectWebWorkbench(web, access.link);
    await web.getByRole("button", { name: "知识库", exact: true }).first().click();
    const row = treeItem(web, photo);
    const dialog = web.getByTestId("notes-image-viewer");
    const image = web.getByTestId("file-image");
    const monitor = await observeImages(web);
    const count = () => monitor.evaluate((state) => state.count());
    const denied = async () => {
      await expect(row).toHaveCount(0);
      await expect(treeItem(web, control)).toBeVisible();
      await expect(image).toHaveCount(0);
      await expect(dialog).toBeHidden();
      const response = await web.request.post(access.origin + "/api/v1/call", {
        headers: { origin: access.origin },
        data: {
          capability: "vault.readBinary",
          input: { path: photo },
          requestId: randomUUID(),
          idempotencyKey: randomUUID(),
        },
      });
      expect(response.ok()).toBe(true);
      expect(await response.json()).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    };
    await denied();
    let previous = "";
    for (const phase of ["读取在途", "已显示", "再次授权"]) {
      const mounts = await count();
      const release = Promise.withResolvers<void>();
      let captured = 0,
        delivered = 0;
      const pattern = "**/api/v1/call";
      await web.route(pattern, async (route) => {
        const data = route.request().postDataJSON() as { capability?: string; input?: { path?: string } } | null;
        if (captured || data?.capability !== "vault.readBinary" || data.input?.path !== photo) return route.continue();
        const response = await route.fetch();
        expect(await response.json()).toMatchObject({ ok: true, data: { base64 } });
        captured++;
        await release.promise;
        await route.fulfill({ response });
        delivered++;
      });
      try {
        await grant(true);
        await expect(row).toBeVisible();
        await row.focus();
        await row.press("Enter");
        await expect(dialog).toBeVisible();
        await expect.poll(() => captured).toBe(1);
        await expect(dialog.getByTestId("notes-image-surface").getByRole("status")).toContainText("正在读取");
        await expect(dialog.getByRole("button", { name: "查看原图", exact: true })).toBeDisabled();
        await expect(image).toHaveCount(0);
        expect(await count()).toBe(mounts);
        if (phase === "读取在途") {
          await grant(false);
          await denied();
        }
        release.resolve();
        await expect.poll(() => delivered).toBe(1);
      } finally {
        release.resolve();
        await web.unroute(pattern);
      }
      if (phase === "读取在途") {
        await denied();
        expect(await count()).toBe(0);
        continue;
      }
      await expect(image).toHaveAttribute("data-image-path", photo);
      await expect(image).toBeVisible();
      await expect
        .poll(() => image.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]))
        .toEqual([2, 1]);
      const src = await image.evaluate((el: HTMLImageElement) => el.src);
      expect(src.startsWith("blob:") && src !== previous).toBe(true);
      expect(await monitor.evaluate((state, url) => state.retired(url), src)).toBe(false);
      if (phase === "已显示") {
        previous = src;
        const visibleMounts = await count();
        expect(visibleMounts).toBeGreaterThan(mounts);
        await grant(false);
        await denied();
        expect(await count()).toBe(visibleMounts);
      } else {
        await web.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(row).toBeFocused();
      }
      await expect.poll(() => monitor.evaluate((state, url) => state.retired(url), src)).toBe(true);
    }
    expect(readFileSync(path.join(vault, photo), "base64")).toBe(base64);
    expect(readFileSync(path.join(vault, control), "utf8")).toBe("公开对照");
  } finally {
    await browser?.close();
    await close();
  }
});
