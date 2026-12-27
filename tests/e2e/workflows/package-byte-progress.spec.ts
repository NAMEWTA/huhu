import { expect, test } from "@playwright/test";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openOwnedApp } from "../helpers/launch.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

// Use the package implementation's ZIP dependency but read its written manifest independently.
function declaredBytes(zip: string) {
  const fromVault = createRequire(path.resolve(import.meta.dirname, "../../../packages/vault/package.json"));
  const { unzipSync } = fromVault("fflate") as {
    unzipSync(data: Buffer, options: { filter(entry: { name: string }): boolean }): Record<string, Uint8Array>;
  };
  const key = "huhu-package.json";
  const files = unzipSync(readFileSync(zip), { filter: ({ name }) => name === key });
  const manifest = JSON.parse(Buffer.from(files[key]!).toString("utf8")) as { files: { size: number }[] };
  return manifest.files.reduce((sum, entry) => sum + entry.size, 0);
}

test("A22 真实数据包解包中的十二点进度与清单字节和引擎回执一致", async ({}, info) => {
  test.setTimeout(180_000);
  using destination = mkdtempDisposableSync(path.join(tmpdir(), "a22-transfer-"));
  const zip = path.join(destination.path, "transfer.zip");
  const target = path.join(destination.path, "还原副本");
  const count = 2048;
  const bytes = Buffer.alloc(16 * 1024, 71);
  const { page, app, close } = await openOwnedApp({}, (root) => {
    const folder = path.join(root, "分片");
    mkdirSync(folder);
    for (let i = 0; i < count; i++) {
      bytes.writeUInt32LE(i);
      writeFileSync(path.join(folder, String(i) + ".bin"), bytes);
    }
  });
  try {
    await engineReady(page);
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, zip);
    await page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-data").click();
    const storage = page.getByTestId("settings-storage");
    await storage.getByRole("tab", { name: "导出与迁移", exact: true }).click();
    await storage.getByTestId("storage-export").click();
    await expect(storage.getByTestId("export-path")).toHaveText(zip, { timeout: 70000 });
    const total = declaredBytes(zip);
    expect(total).toBeGreaterThanOrEqual(count * bytes.length);
    await storage.getByTestId("storage-import-zip").fill(zip);
    await storage.getByTestId("storage-import-target").fill(target);
    const receipts: Promise<number | null>[] = [];
    page.on("response", (response) => {
      if (
        !response.url().endsWith("/api/v1/call") ||
        response.request().method() !== "POST" ||
        response.request().postDataJSON()?.capability !== "vault.packageProgress"
      )
        return;
      receipts.push(
        response
          .json()
          .then(({ data }) => {
            const p = data?.progress;
            return data?.kind === "import" && p?.phase === "unpack" && p.totalBytes === total ? p.processedBytes : null;
          })
          .catch(() => null),
      );
    });
    const trace = await storage.evaluateHandle((node) => {
      const samples: { now: number; max: number; filled: number; count: number; inFlight: boolean }[] = [];
      const observe = new MutationObserver(() => {
        const bar = node.querySelector<HTMLElement>('[data-phase="unpack"] [data-testid="package-dot-progress"]');
        if (!bar || !bar.getClientRects().length) return;
        const now = Number(bar.getAttribute("aria-valuenow"));
        if (samples.at(-1)?.now === now) return;
        samples.push({
          now,
          max: Number(bar.getAttribute("aria-valuemax")),
          count: bar.children.length,
          filled: bar.querySelectorAll("[data-filled]").length,
          inFlight: !node.querySelector('[data-testid="storage-import-result"]'),
        });
      });
      observe.observe(node, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-valuenow"] });
      return () => {
        observe.disconnect();
        return samples;
      };
    });
    await storage.getByTestId("storage-import").click();
    await expect(storage.getByTestId("storage-import-result")).toContainText("已导入", { timeout: 70000 });
    const samples = await trace.evaluate((read) => read());
    await trace.dispose();
    const observed = await Promise.all(receipts);
    await info.attach("A22 解包进度", {
      contentType: "application/json",
      body: Buffer.from(JSON.stringify({ total, observed, samples })),
    });
    expect(samples.some((x) => x.now > 0 && x.now < total)).toBe(true);
    let last = -1;
    for (const sample of samples) {
      expect(sample.now).toBeGreaterThan(last);
      expect(sample.now).toBeLessThanOrEqual(total);
      expect(observed).toContain(sample.now);
      expect(sample).toMatchObject({
        max: total,
        count: 12,
        filled: Math.floor((sample.now * 12) / total),
        inFlight: true,
      });
      last = sample.now;
    }
    await expect(storage.getByTestId("package-dot-progress")).toHaveCount(0);
    expect(readFileSync(path.join(target, "分片", String(count - 1) + ".bin")).equals(bytes)).toBe(true);
  } finally {
    await close();
  }
});
