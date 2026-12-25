import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { check, hash } from "./common.mjs";

// Historical measurement, not a product compatibility reader.
// A projection's "shared" flag means shared by the two hosts, not by plugins.
export function rendererBuild(root, host, requireProjection = false) {
  check(host === "web" || host === "desktop", "renderer-build-host");
  const base = realpathSync(root);
  function validPath(name) {
    return typeof name === "string" && !/[\\?#%\p{Cc}]/u.test(name) &&
      name.split("/").every(part => !!part && part !== "." && part !== ".." && !part.includes(":"));
  }
  function validProjectedName(name) {
    if (name===host+".html" || name==="appearance-init.js") return true;
    if (!validPath(name) || name.endsWith(".map")) return false;
    const parts=name.split("/");
    return (parts.length>=2 && ["assets","cmaps","standard_fonts","wasm"].includes(parts[0])) ||
      /^api\/local-emoji\/(?:en|zh)\/(?:data|messages)\.json$/.test(name);
  }
  function read(name) {
    check(validPath(name),"renderer-build-path");
    const file = path.join(base, ...name.split("/"));
    if (!existsSync(file)) return null;
    const stat = lstatSync(file);
    check(stat.isFile() && !stat.isSymbolicLink() && path.relative(file,realpathSync(file)) === "", "renderer-build-file");
    return readFileSync(file);
  }
  const manifestBytes = read("renderer-assets.json");
  check(manifestBytes || !requireProjection,"renderer-projection-missing");
  let manifest = null;
  if (manifestBytes) {
    manifest = JSON.parse(manifestBytes.toString("utf8"));
    check(manifest?.format === 1 && manifest.host === host && manifest.entry === host+".html" &&
      manifest.files && typeof manifest.files === "object" && !Array.isArray(manifest.files),"renderer-projection-schema");
    for (const [name,file] of Object.entries(manifest.files)) {
      check(validProjectedName(name) &&
        file && Number.isSafeInteger(file.size) && file.size>=0 && /^[a-f0-9]{64}$/.test(file.sha256) &&
        typeof file.required==="boolean" && typeof file.shared==="boolean","renderer-projection-file");
    }
    const entry = manifest.files[manifest.entry];
    check(entry?.required === true && entry.shared === false && manifest.files["appearance-init.js"]?.required === true,
      "renderer-projection-entry");
  }
  const entry = manifest?.entry ?? "index.html";
  return {
    layout:manifest ? "renderer-projection-v1" : "legacy-vite-index",
    entry,
    manifestSha256:manifestBytes ? hash(manifestBytes) : null,
    asset(name) {
      if (manifest && !Object.hasOwn(manifest.files,name)) return null;
      const bytes = read(name);
      const declared = manifest?.files[name];
      check(!declared || (bytes && bytes.length === declared.size && hash(bytes) === declared.sha256),
        "renderer-projection-byte-mismatch");
      return bytes ? {bytes,projection:declared ? {required:declared.required,sharedAcrossHosts:declared.shared} : null} : null;
    },
  };
}
