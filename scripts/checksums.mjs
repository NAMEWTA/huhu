import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const [dir, target] = process.argv.slice(2);
if (!dir || !target) throw new Error("用法: checksums.mjs <目录> <目标>");
const extensions = {
  "win32-x64": ["exe"],
  "darwin-arm64": ["dmg"],
  "linux-x64": ["AppImage", "deb"],
  "server-linux-amd64": ["tar.gz"],
};
if (!Object.hasOwn(extensions, target)) throw new Error("未知发行平台 " + target);
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const lines = extensions[target]
  .map((ext) => `HUHU-${version}-${target}.${ext}`)
  .map(
    (f) =>
      `${createHash("sha256")
        .update(readFileSync(path.join(dir, f)))
        .digest("hex")}  ${f}`,
  );
writeFileSync(path.join(dir, `SHA256SUMS-${target}.txt`), lines.join("\n") + "\n");
console.log(lines.join("\n"));
