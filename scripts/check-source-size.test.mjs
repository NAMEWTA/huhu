import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { a11Baseline, audit, compareSizes, fileLimit, selectBase, snapshot } from "./check-source-size.mjs";

const env = { ...process.env };
for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY"]) {
  delete env[name];
}
const cp = (root, ...args) => execFileSync("git", ["-C", root, ...args], { env, encoding: "utf8" }).trim();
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

test("source-size CLI checks the committed candidate against A11 and the exact push base", (t) => {
  const root = leaf(t);
  // Reuse the frozen A11 object read-only. Only the disposable repository gets refs, index and commits.
  const objects = cp(import.meta.dirname, "rev-parse", "--path-format=absolute", "--git-path", "objects");
  writeFileSync(path.join(root, ".git/objects/info/alternates"), objects.replaceAll("\\", "/") + "\n");
  cp(root, "update-ref", "HEAD", a11Baseline);
  const large = "packages/workbench/src/shell/shell.css";
  const smaller = "plugins/automations/src/engine/plan-service.ts";
  const payload = path.join(root, ".git/event.json");
  const run = (before) => {
    writeFileSync(payload, JSON.stringify({ before }));
    const result = spawnSync(process.execPath, [path.join(import.meta.dirname, "check-source-size.mjs")], {
      cwd: root,
      env: { ...env, GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "push", GITHUB_EVENT_PATH: payload },
      encoding: "utf8",
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.ok(result.stdout.includes("baseline " + a11Baseline + ", previous " + before), result.stderr);
    return result;
  };
  write(root, large, 950);
  write(root, smaller, 650);
  const before = commit(root, "within both limits");
  const valid = run(a11Baseline);
  assert.equal(valid.status, 0, valid.stderr);
  assert.match(valid.stdout, /Source-size S: 2 files, 1600 LF/);
  write(root, large, 951);
  commit(root, "exceed the absolute cap");
  write(root, large, 950); // An uncommitted fix must not hide the committed violation.
  const capped = run(before);
  assert.equal(capped.status, 1, capped.stderr);
  assert.ok(capped.stderr.includes('hard-cap: "' + large + '" 951 > 950 LF'), capped.stderr);
  write(root, smaller, 651);
  commit(root, "grow a reduced owner below the absolute cap");
  const regressed = run(before);
  assert.equal(regressed.status, 1, regressed.stderr);
  assert.ok(regressed.stderr.includes('ratchet: "' + smaller + '" 651 > 650 LF'), regressed.stderr);
});

test("development evidence CLI enforces report pairing and rejects tracked raw captures", (t) => {
  const root = leaf(t);
  const cli = "scripts/check-development-evidence.mjs";
  for (const file of [cli, "scripts/repository-files.mjs", ".agents/skills/dev-verify/scripts/check-evidence.mjs"]) {
    const dest = path.join(root, file);
    mkdirSync(path.dirname(dest), { recursive: true });
    copyFileSync(path.resolve(import.meta.dirname, "..", file), dest);
  }
  const change = ".agents/skills-hub/dev/changes/fixture";
  const add = (file) => {
    const relative = change + "/" + file;
    write(root, relative, 1);
    cp(root, "add", "--force", "--", relative);
  };
  const run = () => {
    const result = spawnSync(process.execPath, [cli], { cwd: root, env, encoding: "utf8" });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return result;
  };
  add("tasks/ok.md");
  add("evidences/ok.md");
  const valid = run();
  assert.equal(valid.status, 0, valid.stderr);
  assert.match(valid.stdout, /1 项变更、1 对票据和报告/);
  add("evidences/unpaired.md");
  const unpaired = run();
  assert.equal(unpaired.status, 1, unpaired.stderr);
  assert.match(unpaired.stderr, /无完全同名的任务：evidences\/unpaired\.md/);
  add("tasks/unpaired.md");
  add("capture.log");
  const capture = run();
  assert.equal(capture.status, 1, capture.stderr);
  assert.ok(capture.stderr.includes("运行原件应放进忽略的 temp/skills-hub/dev/ 目录：" + change + "/capture.log"));
});
