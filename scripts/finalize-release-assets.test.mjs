import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { finalizeReleaseAssets } from "./finalize-release-assets.mjs";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const version = "0.0.24";
const attempt = "2";
function fixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-release-assets-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const input = path.join(root, "download");
  const output = path.join(root, "dist");
  mkdirSync(input);
  for (const [target, suffixes] of [
    ["win32-x64", ["exe"]],
    ["darwin-arm64", ["dmg"]],
    ["linux-x64", ["AppImage", "deb"]],
    ["server-linux-amd64", ["tar.gz"]],
  ]) {
    const dir = path.join(input, "HUHU-" + target + "-a" + attempt);
    mkdirSync(dir);
    const lines = suffixes.map((suffix) => {
      const name = "HUHU-" + version + "-" + target + "." + suffix;
      const bytes = "synthetic asset " + name;
      writeFileSync(path.join(dir, name), bytes);
      return hash(bytes) + "  " + name;
    });
    writeFileSync(path.join(dir, "SHA256SUMS-" + target + ".txt"), lines.join("\n") + "\n");
  }
  return {
    input,
    output,
    windows: path.join(input, "HUHU-win32-x64-a2"),
    linux: path.join(input, "HUHU-linux-x64-a2"),
  };
}
test("five independently hashed assets and only the new aggregate checksum", async (t) => {
  const f = fixture(t);
  const rows = await finalizeReleaseAssets(f.input, f.output, version, attempt);
  assert.equal(rows.length, 5);
  for (const row of rows) assert.equal(hash(readFileSync(path.join(f.output, row.name))), row.sha256);
  assert.equal(readFileSync(path.join(f.output, "SHA256SUMS.txt"), "utf8").trim().split("\n").length, 5);
});
for (const [name, mutate] of [
  ["foreign attempt", (f) => renameSync(f.windows, f.windows.replace(/a2$/u, "a1"))],
  ["unexpected artifact", (f) => mkdirSync(path.join(f.input, "HUHU-other-a2"))],
  ["extra file", (f) => writeFileSync(path.join(f.windows, "extra.exe"), "extra")],
  ["missing Debian package", (f) => rmSync(path.join(f.linux, "HUHU-0.0.24-linux-x64.deb"))],
  ["changed executable", (f) => writeFileSync(path.join(f.windows, "HUHU-0.0.24-win32-x64.exe"), "changed")],
  [
    "duplicate checksum row",
    (f) => {
      const file = path.join(f.windows, "SHA256SUMS-win32-x64.txt");
      const data = readFileSync(file, "utf8");
      writeFileSync(file, data + data);
    },
  ],
  ["pre-existing output", (f) => mkdirSync(f.output)],
]) {
  test("release asset merge rejects " + name, async (t) => {
    const f = fixture(t);
    mutate(f);
    await assert.rejects(finalizeReleaseAssets(f.input, f.output, version, attempt));
  });
}
