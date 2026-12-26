import path from "node:path";
import { fixtureOutputs, withoutQuery } from "./vite-fixture-output.mjs";
/**
 * @param {typeof import("vite").build} build
 * @param {string} root
 */
export async function measureNotificationOwners(build, root) {
  const wb = path.join(root, "packages/workbench/src");
  /**
   * @param {string} f
   */
  const at = (f) => path.join(wb, f);
  const dirs = new Set([
    "NotificationBell",
    "NotificationPanel",
    "NotificationList",
    "notice-source",
    "HomeModule",
    "HealthModule",
  ]);
  /** @param {string} f */
  const norm = (f) => withoutQuery(f).replaceAll("\\", "/");
  /**
   * @param {string} name
   */
  const css = (name) => name.endsWith(".css");
  /** @typedef {{shell:boolean, trigger:boolean, badgeMotion:boolean, rows:boolean, island:boolean, footer:boolean, listModule:boolean, shellAndFeatureRawBytes:number}} Evidence */
  /** @type {Record<string, {initial:Evidence, afterRequest:Evidence}>} */
  const answer = {};
  for (const kind of ["coldHome", "directHealth", "publicStyles"]) {
    const rootCSS =
      kind === "publicStyles" ? at("shell/shell.css") : at("shell/style-parts/workbench-workspace-shell.css");
    /** @type {Array<[string,string]>} */
    const owners =
      kind === "coldHome"
        ? [
            ["home/HomeModule.tsx", "HomeModule"],
            ["notifications/NotificationBell.tsx", "NotificationBell"],
          ]
        : kind === "directHealth"
          ? [["health/HealthModule.tsx", "HealthModule"]]
          : [];
    const entry = "virtual:huhu-notice-owner";
    const result = await build({
      root,
      configFile: false,
      envDir: false,
      publicDir: false,
      logLevel: "silent",
      plugins: [
        {
          name: "compiled-notification-owner",
          resolveId(id) {
            return id === entry ? "\0" + entry : null;
          },
          load(id) {
            if (id !== "\0" + entry) return;
            return (
              "import " +
              JSON.stringify(rootCSS) +
              ";\n" +
              owners.map(([f, k]) => "export { " + k + " } from " + JSON.stringify(at(f)) + ";").join("\n")
            );
          },
        },
      ],
      build: {
        write: false,
        minify: false,
        cssMinify: true,
        cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4"],
        reportCompressedSize: false,
        modulePreload: false,
        rolldownOptions: {
          input: entry,
          preserveEntrySignatures: "strict",
          external(id, importer) {
            if (
              id === entry ||
              id.startsWith("\0") ||
              (path.isAbsolute(id) && dirs.has(path.basename(id).replace(/\.[jt]sx?$/u, "")))
            )
              return false;
            if (id === rootCSS || (id.startsWith(".") && dirs.has(path.basename(id).replace(/\.[jt]sx?$/u, ""))))
              return false;
            if (
              css(id) &&
              (!importer ||
                importer.startsWith("\0") ||
                css(importer) ||
                norm(importer).endsWith("/notifications/NotificationList.tsx"))
            )
              return false;
            return true; // Only the actual named owners are compiled, not unrelated third-party/other feature code.
          },
          output: { format: "esm", entryFileNames: "entry.js", chunkFileNames: "[name]-[hash].js" },
        },
      },
    });
    const output = fixtureOutputs(result);
    const chunks = output.filter((x) => x.type === "chunk"),
      entryChunk = chunks.find((x) => x.isEntry);
    if (!entryChunk) throw Error("Missing renderer entry " + kind);
    const entryFileName = entryChunk.fileName;
    const chunkMap = new Map(chunks.map((x) => [x.fileName, x])),
      sheets = new Map(
        output
          .filter((x) => x.type === "asset")
          .filter((x) => css(x.fileName))
          .map((x) => /** @type {[string,string]} */ ([x.fileName, String(x.source)])),
      );
    /** @param {boolean} dynamic */
    function closure(dynamic) {
      const queue = [entryFileName];
      /** @type {Set<string>} */
      const seen = new Set();
      /** @type {Set<string>} */
      const names = new Set();
      /** @type {Set<string>} */
      const mods = new Set();
      while (queue.length) {
        const file = queue.pop();
        if (file === undefined) throw Error("Missing queued notice asset");
        if (seen.has(file)) continue;
        seen.add(file);
        const chunk = chunkMap.get(file);
        if (!chunk) continue;
        const metadata = "viteMetadata" in chunk ? chunk.viteMetadata : undefined;
        if (metadata !== undefined && metadata !== null && typeof metadata === "object" && "importedCss" in metadata) {
          const imported = metadata.importedCss;
          if (imported != null) {
            if (!(imported instanceof Set)) throw Error("Invalid emitted Vite CSS metadata");
            for (const name of imported) {
              if (typeof name !== "string") throw Error("Invalid emitted CSS identity");
              names.add(name);
            }
          }
        }
        for (const source of Object.keys(chunk.modules)) mods.add(norm(source));
        queue.push(...chunk.imports, ...(dynamic ? chunk.dynamicImports : []));
      }
      const raw = [...names]
        .map((f) => {
          const sheet = sheets.get(f);
          if (sheet === undefined) throw Error("Missing emitted CSS");
          return sheet;
        })
        .join("\n");
      return {
        shell: raw.includes(".shell-main-body"),
        trigger: raw.includes("[data-notification-trigger]"),
        badgeMotion: raw.includes("@keyframes shell-state-settle"),
        rows: raw.includes(".shell-notice-row"),
        island: raw.includes(".shell-notice-icon"),
        footer: raw.includes(".shell-notice-actions"),
        listModule: [...mods].some((f) => f.endsWith("/notifications/NotificationList.tsx")),
        shellAndFeatureRawBytes: [...names].reduce((n, k) => {
          const sheet = sheets.get(k);
          if (sheet === undefined) throw Error("Missing emitted CSS");
          return n + Buffer.byteLength(sheet);
        }, 0),
      };
    }
    answer[kind] = { initial: closure(false), afterRequest: closure(true) };
  }
  return answer;
}
