import path from "node:path";
export async function measureNotificationOwners(build, root) {
  const wb = path.join(root, "packages/workbench/src");
  const at = (f) => path.join(wb, f);
  const dirs = new Set([
    "NotificationBell",
    "NotificationPanel",
    "NotificationList",
    "notice-source",
    "HomeModule",
    "HealthModule",
  ]);
  const norm = (f) => f.split("?")[0].replaceAll("\\", "/");
  const css = (name) => name.endsWith(".css");
  const answer = {};
  for (const kind of ["coldHome", "directHealth", "publicStyles"]) {
    const rootCSS =
      kind === "publicStyles" ? at("shell/shell.css") : at("shell/style-parts/workbench-workspace-shell.css");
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
    const output = (Array.isArray(result) ? result : [result]).flatMap((x) => x.output);
    const chunks = output.filter((x) => x.type === "chunk"),
      entryChunk = chunks.find((x) => x.isEntry);
    if (!entryChunk) throw Error("Missing renderer entry " + kind);
    const chunkMap = new Map(chunks.map((x) => [x.fileName, x])),
      sheets = new Map(
        output.filter((x) => x.type === "asset" && css(x.fileName)).map((x) => [x.fileName, String(x.source)]),
      );
    function closure(dynamic) {
      const queue = [entryChunk.fileName],
        seen = new Set(),
        names = new Set(),
        mods = new Set();
      while (queue.length) {
        const file = queue.pop();
        if (seen.has(file)) continue;
        seen.add(file);
        const chunk = chunkMap.get(file);
        if (!chunk) continue;
        for (const name of chunk.viteMetadata?.importedCss ?? []) names.add(name);
        for (const source of Object.keys(chunk.modules)) mods.add(norm(source));
        queue.push(...chunk.imports, ...(dynamic ? chunk.dynamicImports : []));
      }
      const raw = [...names]
        .map((f) => {
          if (!sheets.has(f)) throw Error("Missing emitted CSS");
          return sheets.get(f);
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
        shellAndFeatureRawBytes: [...names].reduce((n, k) => n + Buffer.byteLength(sheets.get(k)), 0),
      };
    }
    answer[kind] = { initial: closure(false), afterRequest: closure(true) };
  }
  return answer;
}
