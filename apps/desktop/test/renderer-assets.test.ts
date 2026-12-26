import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { desktopAssetStore } from "../src/main/renderer-assets.js";
import { RENDERER_MANIFEST } from "@huhu/contracts/renderer-assets";

test("desktop store resolves declared shared bytes from its chosen packaged root and preserves ordinary missing/media distinction", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-desktop-assets-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const desktop = path.join(root, "desktop");
  const web = path.join(root, "web");
  for (const dir of [desktop, web]) mkdirSync(path.join(dir, "assets"), { recursive: true });
  const entry =
    '<!doctype html><script src="/appearance-init.js"></script><script type="module" src="/assets/desktop.js"></script>';
  writeFileSync(path.join(desktop, "desktop.html"), entry);
  writeFileSync(path.join(desktop, "assets/desktop.js"), "export {};");
  writeFileSync(path.join(web, "appearance-init.js"), "/* first frame */");
  writeFileSync(path.join(web, "assets/shared.js"), "export const ready = true;");
  const files = Object.fromEntries(
    ["desktop.html", "assets/desktop.js", "appearance-init.js", "assets/shared.js"].map((name) => {
      const shared = name === "appearance-init.js" || name === "assets/shared.js";
      const bytes = readFileSync(path.join(shared ? web : desktop, name));
      return [
        name,
        { size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), shared, required: true },
      ];
    }),
  );
  writeFileSync(
    path.join(desktop, RENDERER_MANIFEST),
    JSON.stringify({ format: 1, host: "desktop", entry: "desktop.html", files }),
  );
  const store = desktopAssetStore(desktop, web);
  expect(await (await store("/", "GET"))?.text()).toBe(entry);
  expect(await (await store("/assets/shared.js", "GET"))?.text()).toBe("export const ready = true;");
  expect(await (await store("/assets/shared.js", "HEAD"))?.text()).toBe("");
  expect(await store("/notes/attachment.png", "GET")).toBeNull();
  rmSync(path.join(web, "assets/shared.js"));
  expect((await store("/assets/shared.js", "GET"))?.status).toBe(404);
  expect((await store("/web.html", "GET"))?.status).toBe(404);
});
