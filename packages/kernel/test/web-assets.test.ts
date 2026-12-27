import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { fixtureEntry, writeWebFixture, writeWebManifest } from "./fixtures/web-assets.js";
import { webAssets, webEntryAssetsAvailable } from "../src/server/web-assets.js";
import { WebListener } from "../src/server/web-listener.js";

test("构建资源使用正确 MIME，业务深链返回入口，缺失资源保留失败状态", async () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "huhu-web-assets-"));
  const root = path.join(fixture, "renderer");
  mkdirSync(path.join(root, "assets"), { recursive: true });
  const index = fixtureEntry();
  writeWebFixture(root, index);
  writeFileSync(path.join(root, "assets/main.css"), "body { margin: 0; }");
  const preview = "assets/preview-frame-BkDyy7do.html";
  const other = "assets/preview-frame-extra-BkDyy7do.html";
  for (const name of [preview, other]) writeFileSync(path.join(root, name), "<title>HTML preview</title>");
  for (const language of ["en", "zh"]) {
    const directory = path.join(root, "api", "local-emoji", language);
    mkdirSync(directory, { recursive: true });
    for (const dataset of ["data", "messages"])
      writeFileSync(path.join(directory, `${dataset}.json`), JSON.stringify({ language, dataset }));
  }
  for (const file of ["rich-CU6Ce9FY.js", "index-BG3rBmJF.css"])
    writeFileSync(path.join(root, "assets", file), "/* hashed build asset */");
  const listed = [
    preview,
    other,
    "web.html",
    "appearance-init.js",
    "assets/main.js",
    "assets/main.css",
    "assets/rich-CU6Ce9FY.js",
    "assets/index-BG3rBmJF.css",
    ...["en", "zh"].flatMap((lang) => ["data", "messages"].map((name) => `api/local-emoji/${lang}/${name}.json`)),
  ];
  writeWebManifest(root, listed);
  writeFileSync(path.join(root, "assets/unlisted.js"), "export {};");
  expect(webEntryAssetsAvailable(root)).toBe(true);
  const web = new WebListener(webAssets(root));

  try {
    const active = await web.start({ mode: "local", port: 0 });
    if (active.state !== "running") throw new Error("Web listener did not start");
    const base = `http://127.0.0.1:${active.port}`;
    for (const route of ["/", "/web.html", "/notes/中文.md", "/tasks/task-abc"]) {
      const response = await fetch(base + route);
      expect(response.status).toBe(200);
      expect(response.headers.get("x-frame-options")).toBe("DENY");
      expect(response.headers.get("content-type")).toMatch(/^text\/html\b/);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.text()).toBe(index);
    }

    for (const method of ["GET", "HEAD"]) {
      const frame = await fetch(base + "/" + preview, { method });
      expect(frame.status).toBe(200);
      expect(frame.headers.get("content-type")).toMatch(/^text\/html\b/);
      expect(frame.headers.get("x-frame-options")).toBe("SAMEORIGIN");
      const csp = frame.headers.get("content-security-policy");
      expect(csp).toContain("frame-ancestors 'self'");
      expect(csp).toContain("sandbox allow-scripts");
      expect(csp).not.toContain("allow-same-origin");
      expect(await frame.text()).toBe(method === "GET" ? "<title>HTML preview</title>" : "");
    }
    for (const [name, status] of [
      [other, 200],
      ["assets/preview-frame-missing0.html", 404],
    ] as const) {
      const response = await fetch(base + "/" + name);
      expect(response.status).toBe(status);
      expect(response.headers.get("x-frame-options")).toBe("DENY");
      await response.text();
    }

    const script = await fetch(`${base}/assets/main.js`);
    expect(script.headers.get("content-type")).toMatch(/javascript/);
    expect(script.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await script.text()).toBe("export const loaded = true;");
    expect(script.headers.get("cache-control") ?? "").not.toContain("immutable");
    for (const file of ["rich-CU6Ce9FY.js", "index-BG3rBmJF.css"]) {
      for (const method of ["GET", "HEAD"]) {
        const hashed = await fetch(base + "/assets/" + file, { method });
        expect(hashed.status).toBe(200);
        expect(hashed.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
        expect(await hashed.text()).toBe(method === "GET" ? "/* hashed build asset */" : "");
      }
    }
    const absent = await fetch(base + "/assets/missing-12345678.js");
    expect(absent.status).toBe(404);
    expect(absent.headers.get("cache-control") ?? "").not.toContain("immutable");
    const css = await fetch(`${base}/assets/main.css`, { method: "HEAD" });
    expect(css.status).toBe(200);
    expect(css.headers.get("content-type")).toMatch(/^text\/css\b/);
    expect(await css.text()).toBe("");

    for (const language of ["en", "zh"]) {
      for (const dataset of ["data", "messages"]) {
        const response = await fetch(`${base}/api/local-emoji/${language}/${dataset}.json`);
        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toMatch(/application\/json/);
        expect(await response.json()).toEqual({ language, dataset });
      }
    }
    for (const route of [
      "/assets/missing.js",
      "/assets/unlisted.js",
      "/index.html",
      "/desktop.html",
      "/renderer-assets.json",
      "/assets/missing.css",
      "/api/local-emoji/zh/missing.json",
      "/api/v1/bootstrap",
      "/mcp",
      "/ws/events",
      "/mail/oauth/callback",
      "/notes/unfinished%2",
    ]) {
      expect((await fetch(base + route)).status).toBe(404);
    }
    for (const method of ["GET", "HEAD"])
      expect((await fetch(base + "/assets/unlisted.js", { method })).status).toBe(404);
    rmSync(path.join(root, "assets/rich-CU6Ce9FY.js"));
    expect((await fetch(base + "/assets/rich-CU6Ce9FY.js")).status).toBe(404);
    rmSync(path.join(root, "web.html"));
    expect((await fetch(`${base}/notes/中文.md`)).status).toBe(503);
  } finally {
    await web.stop();
    rmSync(fixture, { recursive: true, force: true });
  }
});
