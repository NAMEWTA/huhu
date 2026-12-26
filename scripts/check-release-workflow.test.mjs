import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const workflow = fs.readFileSync(new URL("../.github/workflows/release.yml", import.meta.url), "utf8");
const expr = (value) => "$" + "{{ " + value + " }}";
function section(source, name) {
  const start = source.indexOf("\n  " + name + ":\n");
  assert.ok(start >= 0);
  const part = source.slice(start + 1);
  const end = part.search(/\n  [^ ]/);
  return end < 0 ? part : part.slice(0, end);
}
const once = (source, value) => assert.equal(source.split(value).length, 2, value);
function order(source, items) {
  let i = -1;
  for (const item of items) {
    const next = source.indexOf(item, i + 1);
    assert.ok(next > i, item);
    i = next;
  }
}
const attempt = "-a" + expr("github.run_attempt");
function verifyWorkflow(source) {
  once(source, 'on:\n  push:\n    tags: ["v*"]\n  workflow_dispatch:\npermissions:\n  contents: read');
  const pack = section(source, "package");
  const server = section(source, "linux-server");
  const publish = section(source, "release");
  once(pack, "{ os: windows-2022, target: win32-x64 }");
  once(pack, "{ os: macos-26, target: darwin-arm64 }");
  once(pack, "{ os: ubuntu-22.04, target: linux-x64 }");
  once(pack, "HUHU_RELEASE_TARGET: " + expr("matrix.target"));
  order(pack, [
    "node scripts/check-release-run.mjs package",
    "pnpm install --frozen-lockfile",
    "pnpm lint",
    "pnpm typecheck",
    "pnpm test",
    "pnpm build",
    "electron-builder --publish never",
    "node scripts/checksums.mjs",
    "node scripts/verify-release-packaging.mjs",
    "python3 scripts/run-release-linux-owned.py appimage\n",
    "python3 scripts/run-release-linux-owned.py cli\n",
    "python3 scripts/run-release-linux-owned.py unpacked-stock",
    "python3 scripts/run-release-linux-owned.py appimage-credentials",
    "HUHU_RELEASE_OWNED_SELECTION: stock",
    "HUHU_RELEASE_OWNED_SELECTION: credentials",
    "owned-unpacked-stock-journey.json package-stock",
    "owned-appimage-credentials-journey.json credentials",
    "owned-unpacked-credentials-journey.json credentials",
    "name: HUHU-" + expr("matrix.target") + attempt,
  ]);
  once(
    pack,
    "if: runner.os != 'Linux'\n        run: node scripts/run-release-credentials.mjs\n        env:\n          HUHU_RELEASE_OWNED_SELECTION: stock",
  );
  once(
    pack,
    "if: runner.os != 'Linux'\n        run: node scripts/run-release-credentials.mjs\n        env:\n          HUHU_RELEASE_OWNED_SELECTION: credentials",
  );
  order(server, [
    "node scripts/check-release-run.mjs linux-server server-linux-amd64",
    "pnpm --filter @huhu/server run package:linux",
    "node scripts/verify-release-packaging.mjs server-linux-amd64",
    "sha256sum -c -",
    "python3 scripts/run-release-linux-owned.py server",
    "name: HUHU-server-linux-amd64" + attempt,
  ]);
  once(publish, "needs: [package, linux-server]\n    if: startsWith(github.ref, 'refs/tags/v')");
  once(publish, "permissions:\n      contents: write");
  order(publish, [
    "node scripts/check-release-run.mjs release release-assets",
    "pattern: HUHU-*" + attempt,
    "merge-multiple: false",
    "node scripts/finalize-release-assets.mjs download dist",
    "sha256sum -c SHA256SUMS.txt",
    "gh release create",
    "--verify-tag --draft",
  ]);
  assert.doesNotMatch(
    source,
    /continue-on-error|gh release edit|--draft=false|accept-linux-candidate\.sh|\bpkill\b|\bkillall\b|HUHU_QA_/u,
  );
}
test("the actual workflow retains three native package jobs, independent server, and draft-only exact assets", () => {
  verifyWorkflow(workflow);
});
for (const [name, before, after] of [
  ["missing ASAR check", "node scripts/verify-release-packaging.mjs " + expr("matrix.target"), "true"],
  ["missing credentials", "python3 scripts/run-release-linux-owned.py appimage-credentials", "true"],
  ["legacy native mode", "HUHU_RELEASE_OWNED_SELECTION: credentials", "HUHU_RELEASE_OWNED_SELECTION: legacy"],
  ["old artifact attempt", "name: HUHU-" + expr("matrix.target") + attempt, "name: HUHU-" + expr("matrix.target")],
  ["merged overwrite", "merge-multiple: false", "merge-multiple: true"],
  ["missing server verification", "node scripts/verify-release-packaging.mjs server-linux-amd64", "true"],
  ["direct publication", "--verify-tag --draft", "--verify-tag"],
  ["skipped package dependency", "needs: [package, linux-server]", "needs: [package]"],
]) {
  test("release workflow rejects " + name, () => {
    assert.ok(workflow.includes(before));
    assert.throws(() => verifyWorkflow(workflow.replace(before, after)));
  });
}
