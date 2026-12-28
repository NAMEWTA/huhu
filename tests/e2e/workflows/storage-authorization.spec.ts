import { chromium, expect, test, type Browser, type Page, type Request } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

const restricted = "B14-按范围授权.md";
const control = "B14-公开对照.md";
const marker = "B14RestrictedStorageNote";
const query = "B14PublicStorageNote";
const originals = new Map([
  [restricted, "# 范围内原文\n\n" + marker + "\n"],
  [control, "# 公开文件\n\n" + query + "\n"],
]);
type Counts = { files: number; notes: number };

function openVault(prepare?: (root: string) => void) {
  return openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (root) => {
      for (const [file, text] of originals) writeFileSync(join(root, file), text, { flag: "wx" });
      prepare?.(root);
    }),
  );
}

async function ownerSearch(page: Page) {
  const { hits } = await call<{ hits: { path: string }[] }>(page, "vault.search", { query });
  return hits.map(({ path }) => path);
}

async function invite(desktop: Page) {
  const scope = { scopeId: "scope-bfourteen" };
  await call(
    desktop,
    "knowledge.sources.configure",
    {
      registration: { kind: "vault", path: restricted },
      expectedRevision: "r0",
      scope,
      permissions: { recall: true, evidence: true },
    },
    "b14-storage-origin",
  );
  const access = await createWebAccess(desktop, await startLocalHost(desktop), "B14 文件统计");
  let { revision } = await call<{ revision: string }>(desktop, "knowledge.policy.read", {});
  const grant = async (enabled: boolean) => {
    const next = await call<{ revision: string }>(desktop, "knowledge.policy.update", {
      expectedRevision: revision,
      grants: enabled ? [{ subject: access.id, scope, purposes: ["recall"] }] : [],
    });
    revision = next.revision;
  };
  await grant(true);
  const resources = { "knowledge.scopes": [scope.scopeId] };
  const preview = await call<{ revision: number; catalogRevision: string }>(desktop, "gateway.policy.preview", {
    resources,
  });
  await call(desktop, "gateway.policy.update", {
    resources,
    expectedRevision: preview.revision,
    catalogRevision: preview.catalogRevision,
  });
  await grant(false);
  return { ...access, grant };
}

// Collect relative timings only. Never persist the invitation, request bodies or response data.
async function openGuestIndex(page: Page, link: string) {
  const started = performance.now();
  const offsets = new Map<Request, { stage: string; start: number; end?: number }>();
  const elapsed = () => Math.round(performance.now() - started);
  const request = (req: Request) => {
    const kind = req.resourceType();
    const call = req.method() === "POST" && new URL(req.url()).pathname === "/api/v1/call";
    if (!call && !["script", "stylesheet"].includes(kind)) return;
    const stage = call ? String(req.postDataJSON().capability) : kind;
    offsets.set(req, { stage, start: elapsed() });
  };
  const finished = (req: Request) => {
    const row = offsets.get(req);
    if (row) row.end = elapsed();
  };
  page.on("request", request);
  page.on("requestfinished", finished);
  try {
    await connectWebWorkbench(page, link);
    const storage = await storagePage(page);
    await storage.getByRole("tab", { name: "索引与恢复" }).click();
    await expect(storage.getByTestId("storage-counts")).toContainText("篇笔记已建立索引");
    return storage;
  } finally {
    page.off("request", request);
    page.off("requestfinished", finished);
    await test.info().attach("b14-storage-load.json", {
      body: JSON.stringify({ elapsedMs: elapsed(), requests: [...offsets.values()] }),
      contentType: "application/json",
    });
  }
}

async function storagePage(page: Page) {
  await page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true }).click();
  await page.getByTestId("settings-nav-data").click();
  const storage = page.getByTestId("settings-storage");
  await expect(storage).toBeVisible();
  return storage;
}

function webCaller(web: Page, origin: string) {
  return async (capability: string, input: object = {}) => {
    const response = await web.request.post(origin + "/api/v1/call", {
      headers: { origin },
      data: { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
    });
    expect(response.ok()).toBe(true);
    return response.json();
  };
}

test("B14 受邀 Web 文件和索引统计随实际授权变化，撤权清空预览且不能管理整库索引", async () => {
  test.setTimeout(100_000);
  const { page, vault, close } = await openVault();
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    const access = await invite(page);
    await expect.poll(() => ownerSearch(page), { timeout: 30_000 }).toContain(control);
    const owner = await storagePage(page);
    await owner.getByTestId("storage-file").filter({ hasText: restricted }).click();
    await expect(owner.getByTestId("storage-preview")).toContainText(marker);
    await owner.getByRole("tab", { name: "索引与恢复" }).click();
    await expect(owner.getByTestId("storage-reindex")).toBeEnabled();
    await expect(owner.getByTestId("storage-index-clear")).toBeEnabled();

    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1360, height: 900 }, reducedMotion: "reduce" });
    await connectWebWorkbench(web, access.link);
    const storage = await storagePage(web);
    const file = (name: string) => storage.getByTestId("storage-file").filter({ hasText: name });
    const invoke = webCaller(web, access.origin);
    const projection = async (allowed: boolean) => {
      await expect(file(control)).toBeVisible();
      const { files, truncated } = await call<{ files: { path: string }[]; truncated: boolean }>(
        web,
        "vault.managedFiles",
        {},
      );
      expect(truncated).toBe(false);
      expect(files.some((entry) => entry.path === restricted)).toBe(allowed);
      await expect(storage.getByTestId("storage-metric-files")).toHaveText(String(files.length));
      if (allowed) {
        await file(restricted).click();
        await expect(storage.getByTestId("storage-preview")).toContainText(marker);
      } else {
        await expect(file(restricted)).toHaveCount(0);
        await expect(storage).not.toContainText(marker);
        await expect(storage).not.toContainText(restricted);
        expect(await invoke("vault.readFile", { path: restricted })).toMatchObject({
          ok: false,
          error: { code: "NOT_FOUND" },
        });
      }
    };
    const indexCounts = async () => {
      await storage.getByRole("tab", { name: "索引与恢复" }).click();
      const { counts } = await call<{ counts: Counts }>(web, "vault.info", {});
      await expect(storage.getByTestId("storage-counts")).toHaveText(
        `${counts.files} 个文件 · ${counts.notes} 篇笔记已建立索引`,
      );
      return counts;
    };
    await projection(false);
    const baseline = await indexCounts();
    await storage.getByRole("tab", { name: "文件结构" }).click();
    await access.grant(true);
    await expect(file(restricted)).toBeVisible();
    const expanded = await indexCounts();
    // Compare the delta on this principal: the owner's other internal files need not be visible here.
    expect.soft(expanded).toEqual({ files: baseline.files + 1, notes: baseline.notes + 1 });
    await storage.getByRole("tab", { name: "文件结构" }).click();
    await projection(true);
    await access.grant(false);
    // No reload or navigation: the live preview and the former row must retire on this session.
    await expect(file(restricted)).toHaveCount(0);
    await projection(false);
    expect(await indexCounts()).toEqual(baseline);

    const generation = async () =>
      (await call<{ indexGeneration: string }>(page, "vault.info", { includeVersions: true })).indexGeneration;
    const before = await generation();
    expect(before).toBeTruthy();
    for (const [id, capability] of [
      ["storage-reindex", "vault.reindex"],
      ["storage-reindex-cancel", "vault.reindexCancel"],
      ["storage-index-clear", "vault.clearIndex"],
    ] as const) {
      await expect.soft(storage.getByTestId(id).and(web.locator(":visible:enabled"))).toHaveCount(0);
      expect.soft(await invoke(capability), capability).toMatchObject({
        ok: false,
        error: { code: expect.stringMatching(/^(PERMISSION_DENIED|NOT_FOUND)$/) },
      });
      expect.soft(await generation(), capability).toBe(before);
    }
    expect.soft(await ownerSearch(page)).toContain(control);
    for (const [file, text] of originals) expect(readFileSync(join(vault, file), "utf8")).toBe(text);
  } finally {
    await browser?.close();
    await close();
  }
});

test("B14 受邀 Web 不能中断正在进行的索引重建，桌面所有者可取消并继续检索", async () => {
  test.setTimeout(180_000);
  const { page, vault, close } = await openVault((root) => {
    // Exercise the cooperative rebuild over real Markdown, independently of the two-file statistics fixture.
    for (let i = 0; i < 1200; i++) {
      writeFileSync(join(root, `sample-${i}.md`), `# 合成笔记 ${i}\n\n` + "重建期间保留原索引。\n".repeat(192));
    }
  });
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    const access = await invite(page);
    await expect.poll(() => ownerSearch(page), { timeout: 30_000 }).toContain(control);
    const owner = await storagePage(page);
    await owner.getByRole("tab", { name: "索引与恢复" }).click();
    const rebuild = owner.getByTestId("storage-reindex");
    const cancel = owner.getByTestId("storage-reindex-cancel");
    await expect(rebuild).toBeEnabled();
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1360, height: 900 }, reducedMotion: "reduce" });
    const guest = await openGuestIndex(web, access.link);
    const index = () =>
      call<{ indexing: boolean; indexGeneration: string }>(page, "vault.info", { includeVersions: true });
    await expect(guest.getByText("当前无法管理整库索引。", { exact: false })).toBeVisible();
    await expect(guest.getByTestId("storage-reindex")).toBeDisabled();
    await expect(guest.getByTestId("storage-index-clear")).toBeDisabled();
    const before = await index();
    expect(before.indexing).toBe(false);
    await rebuild.click();
    // The owner's button also appears during a pending POST. Require the real engine to be running first.
    await expect
      .poll(async () => (await call<{ indexing: boolean }>(page, "vault.info", { view: "metadata" })).indexing)
      .toBe(true);
    // Verify the same running job through the guest session too. A control may
    // be absent until that view receives new data; absence alone proves no denial.
    expect(await call(web, "vault.info", { view: "metadata" })).toMatchObject({ indexing: true });
    await expect(guest.getByTestId("storage-reindex-cancel").and(web.locator(":enabled"))).toHaveCount(0);
    const active = await index();
    expect(active.indexing).toBe(true);
    expect(active.indexGeneration).toBeTruthy();
    expect(active.indexGeneration).not.toBe(before.indexGeneration);
    // Use the guest page's live connection for both the observation and
    // the single cancel request. A transport error must not count as a denial.
    await expect(call(web, "vault.reindexCancel", {})).rejects.toThrow(/"code":"(PERMISSION_DENIED|NOT_FOUND)"/);
    expect(await index()).toMatchObject({ indexing: true, indexGeneration: active.indexGeneration });
    const [receipt] = await Promise.all([
      page.waitForResponse((response) => {
        const request = response.request();
        return (
          request.method() === "POST" &&
          request.url().endsWith("/api/v1/call") &&
          request.postDataJSON()?.capability === "vault.reindexCancel"
        );
      }),
      cancel.click(),
    ]);
    expect(await receipt.json()).toMatchObject({ ok: true, data: { cancelled: true } });
    await expect(owner.getByTestId("storage-reindex-msg")).toHaveText("已取消重建，原来的索引继续使用");
    await expect(rebuild).toBeEnabled();
    const after = await index();
    expect(after.indexing).toBe(false);
    expect(after.indexGeneration).not.toBe(active.indexGeneration);
    expect(await ownerSearch(page)).toContain(control);
    for (const [file, text] of originals) expect(readFileSync(join(vault, file), "utf8")).toBe(text);
  } finally {
    try {
      await browser?.close();
    } finally {
      await close();
    }
  }
});
