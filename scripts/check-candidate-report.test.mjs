import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { verifyCandidateReport } from "./check-candidate-report.mjs";

const root = path.resolve(import.meta.dirname, "..");
const testDir = path.join(root, "tests/e2e/packaged");
const file = "packaged.spec.ts";
const source = readFileSync(path.join(testDir, file), "utf8");
// The fixture's inventory follows the original source, independently of the verifier's manifest.
const titles = [...source.matchAll(/^test\(("(?:[^"\\]|\\.)*"), async [^\n]+$/gm)].map((m) => JSON.parse(m[1]));
const ssh = "打包后：SSH 连接回环主机、读回测试文件并在退出后回收";
const credentials = "打包后：CLI 与 HTTP MCP 逐项授权，Safe 锁定期间读取邮件并恢复新格式备份";
function report(selected = titles) {
  return {
    config: {
      configFile: path.join(root, "playwright.packaged.config.ts"),
      rootDir: testDir,
      projects: [{ id: "", name: "", testDir, retries: 0, repeatEach: 1 }],
    },
    stats: { expected: selected.length, skipped: 0, flaky: 0, unexpected: 0 },
    errors: [],
    suites: [
      {
        title: file,
        file,
        specs: selected.map((title, i) => ({
          title,
          file,
          id: "original-" + (i + 1),
          ok: true,
          tests: [
            {
              projectName: "",
              projectId: "",
              expectedStatus: "passed",
              status: "expected",
              results: [{ retry: 0, status: "passed", errors: [] }],
            },
          ],
        })),
      },
    ],
  };
}
const check = (r, mode = "package") => verifyCandidateReport(r, mode, root);
test("accepts the real nine declared case names independent of order", () => {
  assert.equal(titles.length, 9);
  assert.equal(new Set(titles).size, 9);
  assert.ok(titles.includes(credentials) && titles.includes(ssh));
  check(report(titles.toReversed()));
});
for (const [mode, title] of [
  ["credentials", credentials],
  ["ssh", ssh],
]) {
  test(mode + ": requires its own original test, not any one passing test", () => {
    check(report([title]), mode);
    assert.throws(() => check(report([titles[0]]), mode));
  });
}
const first = (r) => r.suites[0].specs[0];
for (const [desc, edit] of [
  ["report stats claim nine but one original is absent", (r) => r.suites[0].specs.pop()],
  ["an extra case is present", (r) => r.suites[0].specs.push(structuredClone(first(r)))],
  [
    "duplicate replaces the missing case",
    (r) => {
      r.suites[0].specs[6].title = first(r).title;
    },
  ],
  [
    "unrelated passing title replaces the missing case",
    (r) => {
      first(r).title = "not a packaged journey";
    },
  ],
  [
    "same basename from another directory",
    (r) => {
      first(r).file = "../other/packaged.spec.ts";
    },
  ],
  [
    "same relative filename with a different report root",
    (r) => {
      r.config.rootDir = path.join(root, "tests/e2e/other");
    },
  ],
  [
    "different Playwright config selected",
    (r) => {
      r.config.configFile = path.join(root, "playwright.config.ts");
    },
  ],
  [
    "cases attributed to another project",
    (r) => {
      first(r).tests[0].projectId = "different-project";
    },
  ],
  [
    "a second project contributes results",
    (r) => {
      r.config.projects.push(structuredClone(r.config.projects[0]));
    },
  ],
  [
    "report contains a duplicate Playwright case ID",
    (r) => {
      r.suites[0].specs[6].id = first(r).id;
    },
  ],
  [
    "two project results replace a single case",
    (r) => {
      first(r).tests.push(structuredClone(first(r).tests[0]));
    },
  ],
  [
    "expected-to-fail is not a passing case",
    (r) => {
      first(r).tests[0].expectedStatus = "failed";
    },
  ],
  [
    "a skipped result hidden by summary",
    (r) => {
      first(r).tests[0].results[0].status = "skipped";
    },
  ],
  [
    "a missing result",
    (r) => {
      first(r).tests[0].results = [];
    },
  ],
  [
    "retry index without an initial successful attempt",
    (r) => {
      first(r).tests[0].results[0].retry = 1;
    },
  ],
  [
    "failed then passed cannot become a green case",
    (r) => {
      const sample = first(r).tests[0];
      sample.results.unshift({ retry: 0, status: "failed", errors: [{ message: "synthetic" }] });
      sample.results[1].retry = 1;
    },
  ],
  [
    "a per-result error hidden by summary",
    (r) => {
      first(r).tests[0].results[0].errors.push({ message: "synthetic" });
    },
  ],
  [
    "a top-level reporter error",
    (r) => {
      r.errors.push({ message: "synthetic" });
    },
  ],
  [
    "a flaky total",
    (r) => {
      r.stats.flaky = 1;
    },
  ],
  [
    "the historical six passed plus one skipped shape",
    (r) => {
      r.suites[0].specs.length = 7;
      r.stats.expected = 6;
      r.stats.skipped = 1;
      r.suites[0].specs[6].tests[0].expectedStatus = "skipped";
      r.suites[0].specs[6].tests[0].results[0].status = "skipped";
    },
  ],
]) {
  test("rejects " + desc, () => {
    const r = report();
    edit(r);
    assert.throws(() => check(r));
  });
}
test("cannot accept an intentionally truncated six-case package selector", () => {
  assert.throws(() => check(report(titles.slice(0, 6)), "package"));
});
test("retains count, skip, flaky, unexpected and top-level error checks for non-packaged modes", () => {
  const r = { stats: { expected: 4, skipped: 0, unexpected: 0, flaky: 0 }, errors: [] };
  check(r, "web");
  assert.throws(() => check(r, "web-terminal"));
  for (const field of ["skipped", "unexpected", "flaky"]) {
    const t = structuredClone(r);
    t.stats[field] = 1;
    assert.throws(() => check(t, "web"));
  }
  r.errors = [{ message: "synthetic" }];
  assert.throws(() => check(r, "web"));
});
test("actual command-line entry accepts only the exact package report and rejects misspelled modes", () => {
  const own = mkdtempSync(path.join(tmpdir(), "huhu-candidate-report-"));
  try {
    const file = path.join(own, "report.json"),
      cli = path.join(root, "scripts/check-candidate-report.mjs");
    const run = (r, mode) => {
      writeFileSync(file, JSON.stringify(r));
      const v = spawnSync(process.execPath, [cli, file, mode], { cwd: root, encoding: "utf8" });
      assert.ifError(v.error);
      return v.status;
    };
    assert.equal(run(report(), "package"), 0);
    assert.notEqual(run(report(titles.slice(0, 6)), "package"), 0);
    assert.notEqual(run(report([credentials]), "credential"), 0);
    assert.equal(run(report([credentials]), "credentials"), 0);
  } finally {
    rmSync(own, { recursive: true, force: true });
  }
});

test("release stock requires every non-credential case and rejects credential substitutions", () => {
  const stock = titles.filter((title) => title !== credentials);
  check(report(stock.toReversed()), "package-stock");
  for (const required of [
    "打包后：原生监听发现外部笔记，工作台改名后按新路径回读",
    "打包后：看板两张卡片移除取消与整板保存回读",
  ]) {
    assert.ok(stock.includes(required));
    const partial = stock.filter((title) => title !== required);
    assert.throws(() => check(report(partial), "package-stock"));
    assert.throws(() => check(report([...partial, credentials])));
  }
  assert.throws(() => check(report(stock.slice(1)), "package-stock"));
  assert.throws(() => check(report(titles), "package-stock"));
  assert.throws(() => check(report([credentials, ...stock.slice(1)]), "package-stock"));
  const duplicate = report(stock);
  duplicate.suites[0].specs[5].title = stock[0];
  assert.throws(() => check(duplicate, "package-stock"));
  const skipped = report(stock);
  skipped.suites[0].specs[0].tests[0].results[0].status = "skipped";
  assert.throws(() => check(skipped, "package-stock"));
  assert.throws(() => check(report([]), "package-stock"));
  assert.throws(() => check(report(stock), "package"));
  check(report([credentials]), "credentials");
});

test("Windows Playwright JSON uses mixed native and forward-slash paths without admitting another root or config", () => {
  const checkout = "D:\\a\\huhu\\huhu";
  const stock = titles.filter((title) => title !== credentials);
  const windows = report(stock);
  windows.config.configFile = checkout + "\\playwright.packaged.config.ts";
  windows.config.rootDir = "D:/a/huhu/huhu/tests/e2e/packaged";
  windows.config.projects[0].testDir = windows.config.rootDir;
  const verify = (value) => verifyCandidateReport(value, "package-stock", checkout, "win32");
  verify(windows);
  for (const change of [
    (r) => {
      r.config.rootDir = "E:/a/huhu/huhu/tests/e2e/packaged";
    },
    (r) => {
      r.config.configFile = "D:/a/huhu/huhu/playwright.config.ts";
    },
    (r) => {
      r.config.projects[0].testDir = "D:/a/HUHU/huhu/tests/e2e/packaged";
    },
    (r) => {
      r.config.rootDir = "D:/a/huhu/huhu/tests/e2e/../e2e/packaged";
    },
  ]) {
    const changed = structuredClone(windows);
    change(changed);
    assert.throws(() => verify(changed));
  }
});
