import path from "node:path";
import { parseWebLocation } from "@huhu/contracts";
import {
  loadRendererManifest,
  rendererAssetFile,
  rendererRequestName,
  verifyRendererEntry,
  type RendererManifest,
} from "@huhu/contracts/renderer-assets";
import { serveStatic } from "@hono/node-server/serve-static";
import { getRequestListener } from "@hono/node-server";
import { Hono } from "hono";

const emojiPaths = ["en", "zh"].flatMap((language) =>
  ["data", "messages"].map((name) => `/api/local-emoji/${language}/${name}.json`),
);

export function isWebEmojiAssetPath(pathname: string): boolean {
  return emojiPaths.includes(pathname);
}

/** A successful start binds exactly this Web projection; missing assets never select another host. */
export function loadWebEntryManifest(root: string | undefined): RendererManifest | undefined {
  if (!root) return undefined;
  try {
    const manifest = loadRendererManifest(root, "web");
    verifyRendererEntry(root, manifest);
    return manifest;
  } catch {
    return undefined;
  }
}

export function webEntryAssetsAvailable(root: string | undefined): boolean {
  return loadWebEntryManifest(root) !== undefined;
}

/** root is the Web-only projection, never the private production graph or the desktop root. */
export function webAssetRoutes(root: string, activeManifest?: () => RendererManifest | undefined) {
  if (!path.isAbsolute(root)) throw new Error("Web 资源目录必须是绝对路径");
  let standalone: RendererManifest | undefined;
  const current = activeManifest ?? (() => (standalone ??= loadWebEntryManifest(root)));
  const app = new Hono();
  app.use("*", async (c, next) => {
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "DENY");
    c.header("Referrer-Policy", "no-referrer");
    await next();
    if (c.res.status === 200 && /^\/assets\/[^/]+-[\w-]{8}\.(?:js|css)$/.test(c.req.path)) {
      c.header("Cache-Control", "private, max-age=31536000, immutable");
    }
  });
  app.on(
    ["GET", "HEAD"],
    "*",
    async (c, next) => {
      const pathname = new URL(c.req.url).pathname;
      const isEntry = pathname === "/web.html" || parseWebLocation(pathname) !== null;
      if (isEntry) c.header("Cache-Control", "no-store");
      const name = isEntry ? "web.html" : rendererRequestName(pathname);
      const manifest = current();
      const expected = name && manifest?.files[name];
      const missing = () => (isEntry ? c.text("Web 工作台构建资源不可用", 503) : c.text("Web 资源不存在", 404));
      if (!name || !expected) return missing();
      let actual: string;
      try {
        actual = rendererAssetFile(root, name, expected);
      } catch {
        return missing();
      }
      // Only the verified, content-hashed editor frame may be embedded by the Web workbench.
      // The editor supplies the document's resource policy inside this sandbox.
      if (/^assets\/preview-frame-[\w-]{8}\.html$/.test(name)) {
        c.header("X-Frame-Options", "SAMEORIGIN");
        c.header("Content-Security-Policy", "frame-ancestors 'self'; sandbox allow-scripts");
      }
      // Keep the existing MIME, HEAD and Range behavior for the fixed, declared file.
      return serveStatic({ root: path.dirname(actual), path: path.basename(actual) })(c, next);
    },
    (c) => c.text("Web 资源不存在", 404),
  );
  return app;
}

export function webAssets(root: string, activeManifest?: () => RendererManifest | undefined) {
  return getRequestListener(webAssetRoutes(root, activeManifest).fetch);
}
