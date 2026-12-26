import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { RENDERER_MANIFEST } from "@huhu/contracts/renderer-assets";

export const fixtureEntry = (title = "Workbench") =>
  `<!doctype html><title>${title}</title><script src="/appearance-init.js"></script><script type="module" src="/assets/main.js"></script>`;

/** Write a real generated-resource-shaped fixture, no desktop files and no production data. */
export function writeWebManifest(root: string, files: readonly string[], required = files) {
  const entries = Object.fromEntries(
    files.map((file) => {
      const bytes = readFileSync(path.join(root, file));
      return [
        file,
        {
          size: bytes.length,
          sha256: createHash("sha256").update(bytes).digest("hex"),
          shared: false,
          required: required.includes(file),
        },
      ];
    }),
  );
  writeFileSync(
    path.join(root, RENDERER_MANIFEST),
    JSON.stringify({ format: 1, host: "web", entry: "web.html", files: entries }),
  );
}
export function writeWebFixture(root: string, html = fixtureEntry()) {
  mkdirSync(path.join(root, "assets"), { recursive: true });
  writeFileSync(path.join(root, "web.html"), html);
  writeFileSync(path.join(root, "appearance-init.js"), "/* first frame */");
  writeFileSync(path.join(root, "assets/main.js"), "export const loaded = true;");
  writeWebManifest(root, ["web.html", "appearance-init.js", "assets/main.js"]);
}
