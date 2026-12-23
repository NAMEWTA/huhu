import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const deliveryFiles = [
  "apps/desktop/electron-builder.yml",
  "apps/desktop/scripts/before-pack.cjs",
  "apps/desktop/scripts/after-pack.cjs",
  "apps/desktop/src/main/engine-supervisor.ts",
  "apps/desktop/resources/bin/huhu",
  "apps/desktop/resources/bin/huhu.cmd",
  "apps/server/scripts/package.mjs",
  "apps/server/bin/huhu",
  "knip.json",
];
const allocator = /^(?:@[^/]+\/)?(?:node-pty|pty\.js|ptyw\.js|conpty|node-conpty|rust-pty)(?:-|$)/;
const marker =
  /HUHU_AGENT_PTY_HOST|HUHU_PROTECTED_LAUNCH_HELPER|huhu-agent-pty|native\/agent-pty|agent-pty\/|protected-launch-helper|protected-launch\/helper|NativePtyBroker|CreatePseudoConsole|creack\/pty|pty\.Open\(/;
const generated = new Set(["node_modules", "dist", "out", "coverage", ".git"]);

function* files(root, directory) {
  const folder = path.join(root, directory);
  if (!existsSync(folder)) return;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (generated.has(entry.name)) continue;
    const relative = path.posix.join(directory, entry.name);
    if (entry.isDirectory()) yield* files(root, relative);
    else if (entry.isFile() || entry.isSymbolicLink()) yield relative;
  }
}

export function checkHomecliTerminalBoundary(root = process.cwd()) {
  const failures = [];
  const inputs = new Set(deliveryFiles);
  if (existsSync(path.join(root, "native/agent-pty"))) failures.push("native/agent-pty");
  for (const directory of ["native", "plugins/homecli"]) {
    for (const file of files(root, directory)) {
      if (
        /^(?:huhu-agent-pty(?:\.exe)?|protected-launch-helper\.cjs|native-pty\..+|protected-launch\..+)$/.test(
          path.posix.basename(file),
        )
      )
        failures.push(file);
      if (file.startsWith("plugins/homecli/src/") && /\.[cm]?[jt]sx?$/.test(file)) inputs.add(file);
    }
  }
  for (const file of files(root, ".github/workflows")) if (/\.ya?ml$/.test(file)) inputs.add(file);
  for (const file of inputs) {
    const target = path.join(root, file);
    if (!existsSync(target)) continue;
    readFileSync(target, "utf8")
      .split(/\r?\n/)
      .forEach((line, index) => {
        const match = line.match(marker);
        if (match) failures.push(`${file}:${index + 1} ${match[0]}`);
      });
  }
  for (const dir of [
    "",
    "plugins/homecli",
    "packages/herdr-client",
    "apps/engine",
    "apps/desktop",
    "apps/server",
    "apps/cli",
  ]) {
    const file = path.posix.join(dir, "package.json");
    if (!existsSync(path.join(root, file))) continue;
    const manifest = JSON.parse(readFileSync(path.join(root, file), "utf8"));
    for (const group of ["dependencies", "optionalDependencies", "devDependencies"]) {
      for (const name of Object.keys(manifest[group] ?? {}))
        if (allocator.test(name)) failures.push(`${file}: ${name}`);
    }
  }
  return failures.sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const failures = checkHomecliTerminalBoundary();
  for (const failure of failures) console.error(failure);
  process.exitCode = failures.length ? 1 : 0;
}
