import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  constants,
  copyFileSync,
  createReadStream,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { requireReleaseRun } from "./release-run-context.ts";

const targetSuffixes = [
  ["win32-x64", ["exe"]],
  ["darwin-arm64", ["dmg"]],
  ["linux-x64", ["AppImage", "deb"]],
  ["server-linux-amd64", ["tar.gz"]],
];
const digest = async (file) => {
  const hash = createHash("sha256");
  const info = lstatSync(file);
  assert.ok(info.isFile() && info.nlink === 1 && info.size > 0, "missing or nonordinary asset");
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  return hash.digest("hex");
};
const ordered = (items) => [...items].sort();
export async function finalizeReleaseAssets(input, output, version, attempt) {
  assert.match(version, /^[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?$/u);
  assert.match(attempt, /^[1-9][0-9]*$/u);
  assert.deepEqual(
    ordered(readdirSync(input)),
    ordered(targetSuffixes.map(([target]) => "HUHU-" + target + "-a" + attempt)),
  );
  const records = [];
  for (const [target, suffixes] of targetSuffixes) {
    const dir = path.join(input, "HUHU-" + target + "-a" + attempt);
    assert.ok(lstatSync(dir).isDirectory());
    const names = suffixes.map((suffix) => "HUHU-" + version + "-" + target + "." + suffix);
    const check = "SHA256SUMS-" + target + ".txt";
    assert.deepEqual(ordered(readdirSync(dir)), ordered([...names, check]));
    const checkFile = path.join(dir, check);
    await digest(checkFile);
    const lines = readFileSync(checkFile, "utf8").trimEnd().split(/\r?\n/u);
    assert.equal(lines.length, names.length);
    for (const [i, name] of names.entries()) {
      const file = path.join(dir, name);
      const sha = await digest(file);
      assert.equal(lines[i], sha + "  " + name, "asset checksum or exact inventory differs");
      records.push({ file, name, sha });
    }
  }
  assert.equal(records.length, 5);
  mkdirSync(output); // Never overwrite a prior draft asset set.
  for (const item of records) {
    const dest = path.join(output, item.name);
    copyFileSync(item.file, dest, constants.COPYFILE_EXCL);
    assert.equal(await digest(dest), item.sha, "copied asset bytes differ");
  }
  writeFileSync(path.join(output, "SHA256SUMS.txt"), records.map((r) => r.sha + "  " + r.name).join("\n") + "\n", {
    flag: "wx",
  });
  return records.map(({ name, sha }) => ({ name, sha256: sha }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  assert.equal(process.argv.length, 4);
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const version = JSON.parse(readFileSync("package.json", "utf8")).version;
  const run = requireReleaseRun(process.env, process, commit, version, "release", "release-assets");
  const records = await finalizeReleaseAssets(process.argv[2], process.argv[3], version, run.attempt);
  console.log(JSON.stringify({ ...run, records }));
}
