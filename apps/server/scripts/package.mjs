import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";
import { verifyServerDirectory, verifyServerArchive } from "../../../scripts/check-asar-contents.mjs";

if (process.platform !== "linux" || process.arch !== "x64" || Number(process.versions.node.split(".")[0]) < 24)
  throw new Error("服务包需要 Linux amd64 和 Node 24+");
const server = path.resolve(import.meta.dirname, "..");
const root = path.resolve(server, "../..");
/** @type {typeof import("../package.json")} */
const { version, dependencies } = JSON.parse(readFileSync(path.join(server, "package.json"), "utf8"));
const packageName = `HUHU-${version}-server-linux-amd64`;
const output = path.join(server, "dist");
const scratch = mkdtempSync(path.join(tmpdir(), "huhu-server-build-"));
const target = path.join(scratch, packageName);
/**
 * @param {string} command
 * @param {readonly string[]} args
 * @param {string} [cwd]
 */
const run = (command, args, cwd = root) => execFileSync(command, args, { cwd, stdio: "inherit" });
/**
 * @param {string} source
 * @param {string} destination
 */
function copy(source, destination) {
  const file = path.join(target, destination);
  mkdirSync(path.dirname(file), { recursive: true });
  cpSync(source, file, { recursive: true, filter: (entry) => path.basename(entry) !== "node_modules" });
}

mkdirSync(output, { recursive: true });
const archiveDir = mkdtempSync(path.join(output, ".package-"));
try {
  run("pnpm", ["--filter", "@huhu/web", "run", "build"]);
  run("pnpm", ["--filter", "@huhu/cli", "exec", "node", "--import", "tsx", "scripts/bundle-skills.ts"]);
  // pnpm deploy produces a portable production dependency tree with no workspace links.
  run("pnpm", ["--filter", "@huhu/server", "deploy", "--prod", target]);
  await build({
    absWorkingDir: root,
    entryPoints: { cli: "apps/cli/src/bin.ts", engine: "apps/engine/src/main.ts" },
    platform: "node",
    format: "esm",
    target: "node24",
    bundle: true,
    splitting: true,
    outdir: path.join(target, "lib"),
    outExtension: { ".js": ".mjs" },
    chunkNames: "chunks/[name]-[hash]",
    external: [...Object.keys(dependencies), "@napi-rs/keyring", "bufferutil", "utf-8-validate", "cpu-features"],
    banner: {
      js: "import { createRequire as __huhuRequire } from 'node:module'; const require = __huhuRequire(import.meta.url);",
    },
    logLevel: "info",
  });
  copy(path.join(root, "apps/web/out/standalone"), "web");
  copy(path.join(root, "apps/cli/dist/skills"), "skills");
  copy(path.join(root, "examples/plugins"), "examples/plugins");
  copy(path.join(server, "deploy"), "deploy");
  copy(path.join(root, "docs/linux-server.md"), "README.md");
  copy(path.join(root, "plugins/homecli/src/engine/codex-dispatch-helper.cjs"), "lib/codex-dispatch-helper.cjs");
  copy(path.join(root, "plugins/homecli/src/engine/claude-dispatch-helper.cjs"), "lib/claude-dispatch-helper.cjs");
  copy(path.join(root, "plugins/homecli/src/engine/pi-dispatch-helper.cjs"), "lib/pi-dispatch-helper.cjs");
  copy(path.join(root, "plugins/homecli/src/engine/agy-dispatch-helper.cjs"), "lib/agy-dispatch-helper.cjs");
  copy(path.join(root, "LICENSE"), "LICENSE");
  copy(path.join(root, "THIRD_PARTY_NOTICES.md"), "THIRD_PARTY_NOTICES.md");
  const node = realpathSync(process.execPath);
  const license = path.resolve(path.dirname(node), "../LICENSE");
  if (!existsSync(license)) throw new Error("缺少 Node 发行许可。请使用含 LICENSE 的正式 Node 发行目录。");
  copy(license, "licenses/Node-LICENSE");
  copyFileSync(node, path.join(target, "bin/node"));
  chmodSync(path.join(target, "bin/node"), 0o755);
  chmodSync(path.join(target, "bin/huhu"), 0o755);
  verifyServerDirectory(target);
  const file = packageName + ".tar.gz";
  const epoch = execFileSync("git", ["show", "-s", "--format=%ct", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  run("tar", [
    "--sort=name",
    "--owner=0",
    "--group=0",
    "--numeric-owner",
    "--mtime=@" + epoch,
    "-czf",
    path.join(archiveDir, file),
    "-C",
    scratch,
    packageName,
  ]);
  await verifyServerArchive(path.join(archiveDir, file));
  renameSync(path.join(archiveDir, file), path.join(output, file));
  run(process.execPath, ["scripts/checksums.mjs", output, "server-linux-amd64"]);
} finally {
  rmSync(archiveDir, { recursive: true, force: true });
  rmSync(scratch, { recursive: true, force: true });
}
