import { accessSync, constants, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { formatWebLocation, parseWebLocation, WEB_MODULE_ROUTES } from "@huhu/contracts";
import { serveStatic } from "@hono/node-server/serve-static";
import { getRequestListener } from "@hono/node-server";
import { Hono } from "hono";

const bundleDirectory = "assets";
const assetDirectories = [bundleDirectory, "cmaps", "standard_fonts", "wasm"];
const emojiPaths = ["en", "zh"].flatMap((language) =>
  ["data", "messages"].map((name) => `/api/local-emoji/${language}/${name}.json`),
);
const modulePaths = WEB_MODULE_ROUTES.map(({ module }) => formatWebLocation({ module }));
const spaPaths = ["/", "/index.html", ...modulePaths.flatMap((base) => [base, `${base}/*`])];
const buildOrigin = "http://workbench.invalid";

export function isWebEmojiAssetPath(pathname: string): boolean {
  return emojiPaths.includes(pathname);
}

/** Check the entry scripts and styles linked by the generated Vite index. */
export function webEntryAssetsAvailable(root: string | undefined): boolean {
  if (!root) return false;
  try {
    const index = path.join(root, "index.html");
    if (!statSync(index, { throwIfNoEntry: false })?.isFile()) return false;
    const html = readFileSync(index, "utf8");
    const bundleRoot = path.resolve(root, bundleDirectory);
    for (const [, element, source] of html.matchAll(/<!--[\s\S]*?-->|<(script|link)\b([^<>]*)>/gi)) {
      if (!element || !source) continue;
      const attributes = new Map<string, string>();
      for (const [, name, doubleQuoted, singleQuoted, unquoted] of source.matchAll(
        /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g,
      )) {
        attributes.set(name!.toLowerCase(), doubleQuoted ?? singleQuoted ?? unquoted ?? "");
      }
      const script = element.toLowerCase() === "script";
      const stylesheet = attributes.get("rel")?.toLowerCase().split(/\s+/).includes("stylesheet");
      const ref = script ? attributes.get("src") : stylesheet ? attributes.get("href") : undefined;
      if (!ref) continue;
      const url = new URL(ref, buildOrigin);
      const extension = script ? /\.m?js$/i : /\.css$/i;
      if (
        url.origin !== buildOrigin ||
        !url.pathname.startsWith(`/${bundleDirectory}/`) ||
        !extension.test(url.pathname)
      )
        continue;

      const file = path.resolve(root, `.${decodeURIComponent(url.pathname)}`);
      if (!file.startsWith(`${bundleRoot}${path.sep}`) || !statSync(file, { throwIfNoEntry: false })?.isFile())
        return false;
      accessSync(file, constants.R_OK);
    }
    return true;
  } catch {
    return false;
  }
}

/** `root` 指向随包交付的 Renderer 构建目录。其中只有公开构建资源。 */
export function webAssetRoutes(root: string) {
  if (!path.isAbsolute(root)) throw new Error("Web 资源目录必须是绝对路径");

  const app = new Hono();
  app.use("*", async (c, next) => {
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "DENY");
    c.header("Referrer-Policy", "no-referrer");
    await next();
    // Vite names these public chunks by content. Keep the SPA entry and
    // unversioned resources on their own freshness policies.
    if (c.res.status === 200 && /^\/assets\/[^/]+-[\w-]{8}\.(?:js|css)$/.test(c.req.path)) {
      c.header("Cache-Control", "private, max-age=31536000, immutable");
    }
  });

  const asset = serveStatic({ root });
  const missingAsset = (c: Parameters<typeof asset>[0]) => c.text("Web 资源不存在", 404);
  app.on(
    ["GET", "HEAD"],
    [...emojiPaths, ...assetDirectories.map((directory) => `/${directory}/*`)],
    asset,
    missingAsset,
  );

  const index = serveStatic({ root, path: "index.html" });
  app.on(
    ["GET", "HEAD"],
    spaPaths,
    async (c, next) => {
      const pathname = new URL(c.req.url).pathname;
      if (pathname !== "/index.html" && !parseWebLocation(pathname)) return c.notFound();
      c.header("Cache-Control", "no-store");
      return index(c, next);
    },
    (c) => c.text("Web 工作台构建资源不可用", 503),
  );

  return app;
}

export function webAssets(root: string) {
  return getRequestListener(webAssetRoutes(root).fetch);
}
