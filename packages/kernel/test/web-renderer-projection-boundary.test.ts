import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { webAssetRoutes } from "../src/server/web-assets.js";

test("the native Web asset route returns its declared entry and never serves undeclared desktop files", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-web-projection-boundary-"));
  try {
    mkdirSync(path.join(root, "assets"));
    const web =
      '<!doctype html><script src="/appearance-init.js"></script><script type="module" src="/assets/web.js"></script>';
    const files = {
      "web.html": web,
      "appearance-init.js": "document.documentElement.dataset.theme = 'light';",
      "assets/web.js": "export const web = true;",
    };
    for (const [name, value] of Object.entries(files)) writeFileSync(path.join(root, name), value);
    const manifest = {
      format: 1,
      host: "web",
      entry: "web.html",
      files: Object.fromEntries(
        Object.entries(files).map(([name, value]) => [
          name,
          {
            size: Buffer.byteLength(value),
            sha256: createHash("sha256").update(value).digest("hex"),
            required: true,
            shared: false,
          },
        ]),
      ),
    };
    writeFileSync(path.join(root, "renderer-assets.json"), JSON.stringify(manifest));
    writeFileSync(path.join(root, "index.html"), "legacy entry not in this graph");
    writeFileSync(path.join(root, "assets/desktop-only.js"), "export const desktop = true;");
    const app = webAssetRoutes(root);
    const [entry, undeclared, legacy, script] = await Promise.all([
      app.request("/"),
      app.request("/assets/desktop-only.js"),
      app.request("/index.html"),
      app.request("/assets/web.js"),
    ]);
    expect({
      status: entry.status,
      entry: await entry.text(),
      undeclared: undeclared.status,
      legacy: legacy.status,
      script: script.status,
      scriptBody: await script.text(),
    }).toEqual({
      status: 200,
      entry: web,
      undeclared: 404,
      legacy: 404,
      script: 200,
      scriptBody: files["assets/web.js"],
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
