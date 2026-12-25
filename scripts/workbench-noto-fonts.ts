import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import postcss from "postcss";
import { normalizePath, type Plugin } from "vite";
import { fontRangeUnion, type FontUnicodeInterval } from "../packages/ui/src/fonts/unicode-ranges.js";

export const NOTO_VERSION = "5.3.2";
const packageName = "@fontsource-variable/noto-sans-sc";

export interface CompiledNotoFace {
  file: string;
  packed: string;
}

function pack(intervals: FontUnicodeInterval[]): string {
  const encoded: number[] = [];
  const put = (initial: number) => {
    let value = initial;
    while (value >= 128) {
      encoded.push((value & 127) | 128);
      value = Math.floor(value / 128);
    }
    encoded.push(value);
  };
  let previous = -1;
  for (const [start, end] of intervals) {
    put(start - previous - 1);
    put(end - start);
    previous = end;
  }
  return Buffer.from(encoded).toString("base64");
}

/** Build from the installed, locked Fontsource edition; a changed edition requires review. */
export function compileWorkbenchNoto(workspaceRoot: string) {
  const require = createRequire(path.resolve(workspaceRoot, "packages/ui/package.json"));
  const manifest = require.resolve(packageName + "/package.json");
  const source = require.resolve(packageName + "/wght.css");
  const version = (JSON.parse(readFileSync(manifest, "utf8")) as { version: string }).version;
  if (version !== NOTO_VERSION) throw new Error(`Noto edition changed: ${version}`);
  const tree = postcss.parse(readFileSync(source, "utf8"), { from: source });
  const faces: CompiledNotoFace[] = [];
  for (const node of tree.nodes) {
    if (node.type === "comment") continue;
    if (node.type !== "atrule" || node.name !== "font-face") throw new Error("Unexpected locked Noto rule");
    const props = new Map<string, string>();
    for (const declaration of node.nodes ?? []) {
      if (declaration.type !== "decl" || props.has(declaration.prop)) throw new Error("Unexpected Noto descriptor");
      props.set(declaration.prop, declaration.value);
    }
    if (
      props.size !== 6 ||
      !/^['"]Noto Sans SC Variable['"]$/.test(props.get("font-family") ?? "") ||
      props.get("font-weight") !== "100 900" ||
      props.get("font-style") !== "normal" ||
      props.get("font-display") !== "swap"
    ) {
      throw new Error("Locked Noto descriptors changed");
    }
    const src =
      /^url\(\.\/files\/(noto-sans-sc-[a-z0-9-]+-wght-normal\.woff2)\)\s+format\(['"]woff2-variations['"]\)$/.exec(
        props.get("src") ?? "",
      );
    if (!src || !props.has("unicode-range")) throw new Error("Unknown locked Noto asset");
    const file = path.join(path.dirname(source), "files", src[1]!);
    if (!statSync(file).isFile()) throw new Error("Noto asset missing: " + src[1]);
    faces.push({ file: normalizePath(file), packed: pack(fontRangeUnion(props.get("unicode-range")!)) });
  }
  if (faces.length !== 101 || new Set(faces.map(({ file }) => file)).size !== faces.length) {
    throw new Error("Locked Noto face count changed");
  }
  return { manifest, source, faces };
}

export function workbenchNotoModule(faces: readonly CompiledNotoFace[]): string {
  return [
    ...faces.map(({ file }, index) => `import font${index} from ${JSON.stringify(file + "?url&no-inline")};`),
    `export const notoFaces = [${faces.map(({ packed }, index) => `[font${index},${JSON.stringify(packed)}]`).join(",")}];`,
  ].join("\n");
}

/** Replace only the real checked-in source module, so renderer graph ownership stays verifiable. */
export function workbenchNotoFonts(workspaceRoot: string): Plugin {
  const entry = normalizePath(path.resolve(workspaceRoot, "packages/ui/src/fonts/noto-manifest.ts"));
  let transformed = false;
  return {
    name: "huhu-workbench-noto-fonts",
    enforce: "pre",
    transform(_code, id) {
      if (normalizePath(id.split("?")[0]!) !== entry) return;
      const { manifest, source, faces } = compileWorkbenchNoto(workspaceRoot);
      this.addWatchFile(manifest);
      this.addWatchFile(source);
      transformed = true;
      return { code: workbenchNotoModule(faces), map: null };
    },
    buildStart() {
      transformed = false;
    },
    buildEnd(error) {
      if (!error && this.environment.config.command === "build" && !transformed)
        this.error("Production renderer omitted the locked Noto font manifest");
    },
  };
}
