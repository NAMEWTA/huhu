import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const workflow = fs.readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
const job = (source, name) => {
  const start = source.indexOf("\n  " + name + ":\n");
  assert.ok(start >= 0, "required job: " + name);
  const remainder = source.slice(start + 1);
  const end = remainder.search(/\n  [^ ]/);
  return end < 0 ? remainder : remainder.slice(0, end);
};
const expr = (value) => "$" + "{{ " + value + " }}";
const once = (source, value) => assert.equal(source.split(value).length, 2, value);
const has = (source, value) => assert.ok(source.includes(value), value);
const sequence = (source, values) => {
  let pos = -1;
  for (const value of values) {
    const next = source.indexOf(value, pos + 1);
    assert.ok(next > pos, "missing ordered entry: " + value);
    pos = next;
  }
};
function verifyContract(source) {
  once(source, "on:\n  push:\n  pull_request:\npermissions:\n  contents: read\n");
  const verify = job(source, "verify");
  once(verify, "uses: actions/checkout@v4\n        with:\n          fetch-depth: 0");
  once(verify, "run: node --test scripts/check-source-size.test.mjs");
  once(verify, "run: pnpm check:source-size");
  const standalone = "      - run: pnpm --filter @huhu/web run build\n";
  once(verify, "pnpm --filter @huhu/web run build");
  sequence(verify, ["      - run: pnpm build\n", standalone, "run: node scripts/e2e-shards.mjs prepare"]);
  const sessions = verify.split("\n").filter((line) => line.includes("dbus-run-session --"));
  assert.equal(sessions.length, 3);
  for (const line of sessions)
    once(line, `bash -c 'export HUHU_ACCEPTANCE_DBUS_ADDRESS="$DBUS_SESSION_BUS_ADDRESS" && exec xvfb-run -a pnpm e2e`);
  assert.doesNotMatch(verify, /gnome-keyring|HUHU_MCP_KEYRING_ACCEPTANCE/);
  const aggregate = job(source, "e2e-coverage");
  const vendor = job(source, "test-vendor");
  once(verify, "os: [windows-2022, macos-26, ubuntu-22.04]\n        shard: [1, 2, 3, 4]");
  once(verify, "runs-on: " + expr("matrix.os"));
  once(verify, "HUHU_E2E_PLATFORM: " + expr("matrix.os"));
  once(verify, "HUHU_E2E_SHARD: " + expr("matrix.shard"));
  once(
    verify,
    "name: e2e-proof-" +
      expr("github.sha") +
      "-" +
      expr("matrix.os") +
      "-" +
      expr("matrix.shard") +
      "-a" +
      expr("github.run_attempt") +
      "\n",
  );
  once(
    verify,
    "name: journeys-" +
      expr("github.sha") +
      "-" +
      expr("matrix.os") +
      "-shard-" +
      expr("matrix.shard") +
      "-a" +
      expr("github.run_attempt") +
      "\n",
  );
  once(aggregate, "needs: verify\n    if: always() && !cancelled()");
  once(aggregate, "pattern: e2e-proof-" + expr("github.sha") + "-*-a" + expr("github.run_attempt") + "\n");
  once(aggregate, "merge-multiple: false");
  once(aggregate, "HUHU_ORDINARY_VERIFY_RESULT: " + expr("needs.verify.result"));
  once(verify, "runner.os == 'Linux' && steps.e2e-plan.outputs.server_archive == 'true'");
  once(verify, "run: pnpm --filter @huhu/server run package:linux");
  for (const [group, list, reporter] of [
    ["Linux", "$RUNNER_TEMP/huhu-e2e-plan/files.txt", "list,json,github"],
    ["native", expr("runner.temp") + "/huhu-e2e-plan/files.txt", "list,json"],
  ]) {
    sequence(verify, [
      "Discover the original unsharded " + group + " journey identities",
      "pnpm e2e --list --workers=1 --forbid-only --reporter=json",
      'full "' + expr("runner.temp") + '/huhu-e2e-full-raw.json"',
      "Confirm the assigned " + group + " spec and test identities",
      'pnpm e2e --list --workers=1 --forbid-only --test-list "' + list + '" --reporter=json',
      'discovery "' + expr("runner.temp") + '/huhu-e2e-discovery-raw.json"',
      'pnpm e2e --workers=1 --forbid-only --test-list "' + list + '" --reporter=' + reporter,
    ]);
  }
  assert.equal((verify.match(/pnpm e2e --/g) || []).length, 6);
  once(verify, "execution test-results/journeys.json");
  sequence(verify, [
    "run: pnpm install --frozen-lockfile",
    "run: node --test --test-concurrency=1 scripts/e2e-shards.test.mjs scripts/check-ordinary-e2e-workflow.test.mjs",
    "run: pnpm lint",
    "run: pnpm typecheck",
    "run: pnpm test --maxWorkers=1 --minWorkers=1",
    "run: pnpm test\n",
    "run: pnpm build",
    "run: node scripts/e2e-shards.mjs prepare",
  ]);
  once(verify, "if: matrix.shard == 1\n        run: pnpm lint");
  once(verify, "if: matrix.shard == 1\n        run: pnpm typecheck");
  has(verify, "if: runner.os == 'Windows' && matrix.shard == 1");
  has(verify, "if: runner.os != 'Windows' && matrix.shard == 1");
  sequence(vendor, [
    "run: pnpm install --frozen-lockfile",
    "run: node scripts/ok-patches.mjs --check-vendor-directories",
    "run: pnpm test:vendor",
  ]);
  assert.doesNotMatch(source, /continue-on-error|--workers=[2-9]|HUHU_(?:QA|A24|RESOURCE_PROFILE)/);
}
test("the actual ordinary workflow wires all four native shards to one current-attempt result", () => {
  verifyContract(workflow);
});
const attempt = "-a" + expr("github.run_attempt");
for (const [name, before, after] of [
  ["unidentified matrix host", "HUHU_E2E_PLATFORM: " + expr("matrix.os"), "HUHU_E2E_PLATFORM: unknown"],
  ["unidentified matrix shard", "HUHU_E2E_SHARD: " + expr("matrix.shard"), "HUHU_E2E_SHARD: 1"],
  ["stale proof attempt", attempt, ""],
  [
    "cross-attempt download",
    "pattern: e2e-proof-" + expr("github.sha") + "-*" + attempt,
    "pattern: e2e-proof-" + expr("github.sha") + "-*",
  ],
  [
    "hidden failed verify",
    "HUHU_ORDINARY_VERIFY_RESULT: " + expr("needs.verify.result"),
    "HUHU_ORDINARY_VERIFY_RESULT: success",
  ],
  [
    "missing whole inventory",
    "Discover the original unsharded native journey identities",
    "Discover an arbitrary journey subset",
  ],
  ["missing standalone renderer", "      - run: pnpm --filter @huhu/web run build", ""],
  [
    "standalone renderer only on the first shard",
    "      - run: pnpm --filter @huhu/web run build",
    "      - if: matrix.shard == 1\n        run: pnpm --filter @huhu/web run build",
  ],
  ["parallel worker", "pnpm e2e --workers=1", "pnpm e2e --workers=2"],
  ["system credential gate", "HUHU_P6_CODEX_BIN", "HUHU_MCP_KEYRING_ACCEPTANCE"],
  [
    "lost server archive",
    "runner.os == 'Linux' && steps.e2e-plan.outputs.server_archive == 'true'",
    "runner.os == 'Linux' && matrix.shard == 1",
  ],
  ["omitted native host", "os: [windows-2022, macos-26, ubuntu-22.04]", "os: [windows-2022, ubuntu-22.04]"],
]) {
  test("ordinary workflow rejects " + name, () => {
    assert.ok(workflow.includes(before));
    assert.throws(() => verifyContract(workflow.replace(before, after)));
  });
}
