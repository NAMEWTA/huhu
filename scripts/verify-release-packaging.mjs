import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  createReadStream,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { verifyDesktopAsar, verifyServerArchive } from "./check-asar-contents.mjs";

const ROOT = process.cwd();
const desktop = path.join(ROOT, "apps/desktop");
const release = path.join(desktop, "release");
const version = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
assert.match(commit, /^[a-f0-9]{40}$/u);
assert.equal(process.env.GITHUB_SHA, commit, "verification must identify the exact release checkout");

const target = process.argv[2];
const targets = {
  "win32-x64": ["win32", "x64", "win-unpacked/HUHU.exe", "win-unpacked/resources", ["exe"]],
  "darwin-arm64": [
    "darwin",
    "arm64",
    "mac-arm64/HUHU.app/Contents/MacOS/HUHU",
    "mac-arm64/HUHU.app/Contents/Resources",
    ["dmg"],
  ],
  "linux-x64": ["linux", "x64", "linux-unpacked/huhu", "linux-unpacked/resources", ["AppImage", "deb"]],
};

function regular(file, allowEmpty = false) {
  const stat = lstatSync(file);
  assert.ok(stat.isFile() && (allowEmpty || stat.size > 0), "missing or empty packaged file: " + file);
  return file;
}

async function sha256(file) {
  const hash = createHash("sha256");
  for await (const bytes of createReadStream(regular(file))) hash.update(bytes);
  return hash.digest("hex");
}

function equalFile(source, destination) {
  const digest = (file) =>
    createHash("sha256")
      .update(readFileSync(regular(file, true)))
      .digest("hex");
  assert.equal(digest(destination), digest(source), "extraResource differs: " + destination);
}

function matchTree(source, destination, filter = () => true, relative = "") {
  assert.ok(lstatSync(destination).isDirectory(), "missing extraResource directory: " + destination);
  let count = 0;
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const name = path.join(relative, entry.name);
    if (!filter(name)) continue;
    const input = path.join(source, entry.name);
    const output = path.join(destination, entry.name);
    if (entry.isDirectory()) count += matchTree(input, output, filter, name);
    else {
      assert.ok(entry.isFile(), "unexpected extraResource source: " + name);
      equalFile(input, output);
      count++;
    }
  }
  return count;
}

async function assetChecks(directory, suffixes) {
  const names = suffixes.map((suffix) => `HUHU-${version}-${target}.${suffix}`);
  const publicFile = target === "server-linux-amd64" ? /\.tar\.gz$/u : /\.(?:exe|dmg|AppImage|deb)$/u;
  assert.deepEqual(
    readdirSync(directory)
      .filter((name) => publicFile.test(name))
      .toSorted(),
    names.toSorted(),
    "public package inventory differs",
  );
  const sums = readFileSync(path.join(directory, `SHA256SUMS-${target}.txt`), "utf8")
    .trim()
    .split(/\r?\n/u);
  assert.deepEqual(
    sums.map((line) => line.split("  ")[1]),
    names,
    "release checksum inventory differs",
  );
  const entries = [];
  for (const [index, name] of names.entries()) {
    const sha = await sha256(path.join(directory, name));
    assert.equal(sums[index], `${sha}  ${name}`);
    entries.push({ name, sha256: sha });
  }
  return entries;
}

let receipt;
if (target === "server-linux-amd64") {
  assert.equal(process.platform, "linux");
  assert.equal(process.arch, "x64");
  const directory = path.join(ROOT, "apps/server/dist");
  const assets = await assetChecks(directory, ["tar.gz"]);
  const server = await verifyServerArchive(path.join(directory, assets[0].name));
  receipt = { target, commit, version, assets, server };
} else {
  assert.ok(Object.hasOwn(targets, target), "unknown release target");
  const [platform, arch, exe, resourcePath, suffixes] = targets[target];
  assert.equal(process.platform, platform);
  assert.equal(process.arch, arch);
  const executable = realpathSync(regular(path.join(release, exe)));
  const resources = realpathSync(path.join(release, resourcePath));
  const asar = path.join(resources, "app.asar");
  const verified = verifyDesktopAsar(asar, {
    desktop: path.join(desktop, "out/renderer"),
    web: path.join(ROOT, "apps/web/dist"),
  });
  assert.equal(verified.commit, commit);
  assert.equal(verified.version, version);
  // Existing afterPack checks both renderer projections and bundled skills. Preserve
  // that verifier; additionally bind every declared extraResource root to real bytes.
  for (const provider of ["codex", "claude", "pi", "agy"]) {
    equalFile(
      path.join(ROOT, "plugins/homecli/src/engine", provider + "-dispatch-helper.cjs"),
      path.join(resources, provider + "-dispatch/helper.cjs"),
    );
  }
  for (const name of ["LICENSE", "THIRD_PARTY_NOTICES.md"])
    equalFile(path.join(ROOT, name), path.join(resources, name));
  equalFile(path.join(ROOT, "apps/cli/dist/cli.mjs"), path.join(resources, "cli/cli.mjs"));
  for (const name of ["huhu", "huhu.cmd"])
    equalFile(path.join(desktop, "resources/bin", name), path.join(resources, "bin", name));
  const plugins = matchTree(path.join(ROOT, "examples/plugins"), path.join(resources, "plugins"));
  const demo = matchTree(path.join(desktop, "resources/demo-vault"), path.join(resources, "demo-vault"));
  const skills = matchTree(path.join(desktop, "dist/skills"), path.join(resources, "skills"));
  assert.ok(plugins && demo && skills, "one or more extraResource trees are empty");
  for (const retired of ["agent-pty", "protected-launch", "herdr"])
    assert.equal(lstatSync(path.join(resources, retired), { throwIfNoEntry: false }), undefined);
  receipt = {
    target,
    commit,
    version,
    verified,
    extraResourceFiles: { plugins, demo, skills },
    executable: { path: path.relative(ROOT, executable), sha256: await sha256(executable) },
    asar: { path: path.relative(ROOT, asar), sha256: await sha256(asar) },
    assets: await assetChecks(release, suffixes),
  };
}
mkdirSync("test-results", { recursive: true });
writeFileSync(`test-results/release-packaging-${target}.json`, JSON.stringify(receipt, null, 2) + "\n");
console.log(JSON.stringify(receipt));
