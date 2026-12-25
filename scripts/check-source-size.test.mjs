import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { audit, compareSizes, fileLimit, selectBase, snapshot } from "./check-source-size.mjs";

const cp = (root, ...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
function leaf(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), "huhu-source-lf-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cp(root, "init", "-q", "-b", "main");
  cp(root, "config", "user.name", "HUHU fixture");
  cp(root, "config", "user.email", "fixture@invalid.local");
  return root;
}
function write(root, file, n, tail = "tail") {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), "x\r\n".repeat(n) + tail);
}
function commit(root, message, all = true) {
  if (all) cp(root, "add", "-A");
  cp(root, "-c", "commit.gpgSign=false", "commit", "-qm", message);
  return cp(root, "rev-parse", "HEAD");
}
test("S counts workspace-owned src and excludes only agreed vendor paths and generated leaf names", () => {
  for (const [p, limit] of [
    ["apps/e/src/a.ts", 500],
    ["packages/x/src/f/a.tsx", 450],
    ["plugins/z/src/ui/中文.css", 400],
    ["apps/e/src/own-vendor/x.ts", 500],
    ["plugins/m/src/f/themes.generated.test.ts", 500],
  ])
    assert.equal(fileLimit(p), limit);
  for (const p of [
    "apps/e/test/a.ts",
    "apps/e/else/src/x.ts",
    "packages/vendor/src/k.ts",
    "packages/x/src/vendor/k.ts",
    "plugins/x/src/ok-globals.css",
    "apps/x/src/b/themes.generated.css",
    "plugins/x/src/a.mts",
    "vendor/a/src/a.ts",
    "apps/x/src/",
  ])
    assert.equal(fileLimit(p), null);
});
test("950 applies to every current path, including initial debt; a new path never acquires old debt", () => {
  const baseline = new Map([
    ["apps/a/src/a.ts", 1500],
    ["plugins/p/src/b.css", 615],
  ]);
  const previous = new Map([
    ["apps/a/src/a.ts", 955],
    ["plugins/p/src/b.css", 512],
    ["apps/a/src/new.ts", 670],
  ]);
  const now = new Map([
    ["apps/a/src/a.ts", 951],
    ["plugins/p/src/b.css", 513],
    ["apps/a/src/new.ts", 501],
    ["packages/x/src/ok.tsx", 450],
  ]);
  assert.deepEqual(
    compareSizes(now, baseline, [previous]).map((x) => [x.path, x.lines, x.max]),
    [
      ["apps/a/src/a.ts", 951, 950],
      ["apps/a/src/new.ts", 501, 500],
      ["plugins/p/src/b.css", 513, 512],
    ],
  );
  assert.equal(
    compareSizes(
      new Map([
        ["apps/a/src/a.ts", 950],
        ["plugins/p/src/b.css", 511],
      ]),
      baseline,
      [previous],
    ).length,
    0,
  );
});
test("a retired owner cannot re-enter debt or transfer its allowance to another name", () => {
  const f = "plugins/m/src/m.tsx",
    other = "plugins/m/src/n.tsx";
  assert.deepEqual(
    compareSizes(
      new Map([
        [f, 451],
        [other, 452],
      ]),
      new Map([[f, 580]]),
      [new Map([[f, 430]]), new Map([[f, 445]])],
    ).map((x) => x.max),
    [450, 450],
  );
  assert.equal(compareSizes(new Map([[f, 450]]), new Map([[f, 580]]), [new Map()]).length, 0);
});
test("snapshot reads committed bytes by oid, tracks indexed work and counts LF rather than a bare final line", async (t) => {
  const root = leaf(t),
    p = "plugins/t/src/ui/名字 with space.tsx",
    other = "apps/a/src/a.css";
  write(root, p, 452);
  write(root, other, 400);
  write(root, "apps/a/src/vendor/add.ts", 3000);
  const first = commit(root, "baseline");
  write(root, p, 451);
  const second = commit(root, "shrink");
  write(root, p, 452);
  write(root, "plugins/t/src/not-yet-tracked.ts", 1200);
  const git = await snapshot(root, first);
  const work = await snapshot(root, null);
  assert.equal(git.get(p), 452);
  assert.equal(work.get(p), 452);
  assert.equal(work.get(other), 400);
  assert.equal(work.size, 2);
  const res = await audit(root, { baseline: first, prior: [second], tree: null });
  assert.deepEqual(
    res.failures.map((x) => [x.path, x.lines, x.max]),
    [[p, 452, 451]],
  );
  cp(root, "add", "--", "plugins/t/src/not-yet-tracked.ts");
  assert.equal((await snapshot(root, null)).get("plugins/t/src/not-yet-tracked.ts"), 1200);
  assert.equal((await snapshot(root, second)).get(p), 451);
});
test("event bases are explicit commits; a new branch compares with main and missing history never turns into a pass", async (t) => {
  const root = leaf(t);
  write(root, "apps/e/src/a.ts", 530);
  const first = commit(root, "base");
  cp(root, "update-ref", "refs/remotes/origin/main", first);
  write(root, "apps/e/src/a.ts", 515);
  const second = commit(root, "head");
  assert.deepEqual(selectBase(root, "push", { before: first }, second), [first]);
  assert.deepEqual(selectBase(root, "pull_request", { pull_request: { base: { sha: first } } }, second), [first]);
  assert.deepEqual(selectBase(root, "push", { before: "0".repeat(40) }, second), [first]);
  assert.throws(() => selectBase(root, "push", { before: "f".repeat(40) }, second));
  assert.throws(() => selectBase(root, "pull_request", {}, second));
  assert.throws(() => selectBase(root, "push", {}, second));
});
