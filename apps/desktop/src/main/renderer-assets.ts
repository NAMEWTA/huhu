import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  loadRendererManifest,
  rendererAssetFile,
  rendererDigest,
  rendererRequestName,
  RENDERER_MANIFEST,
  type RendererManifest,
} from "@huhu/contracts/renderer-assets";
import { mimeFor } from "@huhu/vault";

export function desktopAssetStore(
  root: string,
  packagedWebRoot?: string,
  readAsset: (file: string) => Promise<Uint8Array> = readFile,
) {
  let manifest: RendererManifest | undefined;
  return async (pathname: string, method: string): Promise<Response | null> => {
    if (method !== "GET" && method !== "HEAD") return new Response("not found", { status: 404 });
    const name = pathname === "/" ? "desktop.html" : rendererRequestName(pathname);
    if (!name) return null; // Existing guarded Vault media path may have other valid filename characters.
    if (name === "web.html" || name === RENDERER_MANIFEST) return new Response("not found", { status: 404 });
    try {
      manifest ??= loadRendererManifest(root, "desktop");
      const expected = manifest.files[name];
      if (!expected) return name === "desktop.html" ? new Response("not found", { status: 404 }) : null;
      const location = expected.shared && packagedWebRoot ? packagedWebRoot : root;
      const file = rendererAssetFile(location, name, expected);
      const bytes = await readAsset(file);
      if (bytes.length !== expected.size || rendererDigest(bytes) !== expected.sha256)
        throw new Error("Renderer asset changed");
      const type = path.extname(file) === ".wasm" ? "application/wasm" : mimeFor(file);
      return new Response(method === "HEAD" ? null : new Uint8Array(bytes), {
        headers: { "Content-Type": type, "Content-Length": String(bytes.length), "X-Content-Type-Options": "nosniff" },
      });
    } catch (error) {
      // A failed main-frame load must still reach the existing independent recovery page.
      if (name === "desktop.html") throw error;
      return new Response("not found", { status: 404 });
    }
  };
}
