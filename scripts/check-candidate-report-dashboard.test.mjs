import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { verifyCandidateReport } from "./check-candidate-report.mjs";

const checkout = path.resolve(import.meta.dirname, "..");
const dir = path.join(checkout, "tests/e2e");
const source = "workflows/dashboard-appearance-package.spec.ts";
const sourceText = readFileSync(path.join(dir, source), "utf8");
const originalTitles = [...sourceText.matchAll(/^test\(("(?:[^"\\]|\\.)*"), async [^\n]+$/gm)].map((m) =>
  JSON.parse(m[1]),
);
const expected = [
  "候选看板：四主题明暗、减少动效、放大与键盘移动保存",
  "候选看板：卡片目录翻卡与单列长按排序、取消、保存失败重试和重开读回",
  "B15 卡片设置分区与整板撤销：候选安装包",
];
function report(titles = expected) {
  return {
    config: {
      configFile: path.join(checkout, "playwright.config.ts"),
      rootDir: dir,
      projects: [{ id: "", name: "", testDir: dir, retries: 0, repeatEach: 1 }],
    },
    stats: { expected: titles.length, unexpected: 0, skipped: 0, flaky: 0 },
    errors: [],
    suites: [
      {
        title: source,
        file: source,
        specs: titles.map((title, index) => ({
          title,
          file: source,
          id: "dashboard-original-" + index,
          ok: true,
          tests: [
            {
              projectId: "",
              projectName: "",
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
const check = (value, mode = "dashboard") => verifyCandidateReport(value, mode, checkout);
const first = (value) => value.suites[0].specs[0];

test("current dashboard selector matches the three original packaged dashboard source titles", () => {
  assert.deepEqual(originalTitles, expected);
  check(report(expected.toReversed()));
});
test("historical two-case dashboard report cannot qualify the new selector", () => {
  assert.throws(() => check(report(expected.slice(0, 2))));
});
test("dashboard does not accept a package report or a legacy selector alias", () => {
  const r = report();
  r.config.configFile = path.join(checkout, "playwright.packaged.config.ts");
  assert.throws(() => check(r));
  assert.throws(() => check(report(), "dashboard-legacy"));
});
for (const [name, mutate] of [
  [
    "three aggregate passes without all three original results",
    (r) => {
      r.suites[0].specs.pop();
    },
  ],
  [
    "an extra case in the report",
    (r) => {
      r.suites[0].specs.push(structuredClone(first(r)));
    },
  ],
  [
    "duplicate title hiding the B15 case",
    (r) => {
      r.suites[0].specs[2].title = first(r).title;
    },
  ],
  [
    "unrelated green title",
    (r) => {
      r.suites[0].specs[2].title = "unrelated case";
    },
  ],
  [
    "duplicate case IDs",
    (r) => {
      r.suites[0].specs[2].id = first(r).id;
    },
  ],
  [
    "same basename outside the original relative path",
    (r) => {
      first(r).file = "dashboard-appearance-package.spec.ts";
    },
  ],
  [
    "wrong report root",
    (r) => {
      r.config.rootDir = path.join(checkout, "tests/other");
    },
  ],
  [
    "wrong original project test root",
    (r) => {
      r.config.projects[0].testDir = path.join(checkout, "tests/other");
    },
  ],
  [
    "unexpected second project",
    (r) => {
      r.config.projects.push({ ...r.config.projects[0] });
    },
  ],
  [
    "changed project identity",
    (r) => {
      first(r).tests[0].projectId = "different";
    },
  ],
  [
    "wrong project name",
    (r) => {
      first(r).tests[0].projectName = "different";
    },
  ],
  [
    "configured repeats",
    (r) => {
      r.config.projects[0].repeatEach = 2;
    },
  ],
  [
    "configured retry",
    (r) => {
      r.config.projects[0].retries = 1;
    },
  ],
  [
    "original case skipped despite green totals",
    (r) => {
      first(r).tests[0].results[0].status = "skipped";
    },
  ],
  [
    "retry after failure",
    (r) => {
      const row = first(r).tests[0];
      row.results.unshift({ retry: 0, status: "failed", errors: [] });
      row.results[1].retry = 1;
    },
  ],
  [
    "per-case missing result",
    (r) => {
      first(r).tests[0].results = [];
    },
  ],
  [
    "per-case error",
    (r) => {
      first(r).tests[0].results[0].errors = [{ message: "synthetic fixture" }];
    },
  ],
  [
    "expected failure not a passing case",
    (r) => {
      first(r).tests[0].expectedStatus = "failed";
    },
  ],
  [
    "missing per-case errors field",
    (r) => {
      delete first(r).tests[0].results[0].errors;
    },
  ],
  [
    "one skipped aggregate",
    (r) => {
      r.stats.skipped = 1;
    },
  ],
  [
    "one flaky aggregate",
    (r) => {
      r.stats.flaky = 1;
    },
  ],
  [
    "reporter error",
    (r) => {
      r.errors.push({ message: "synthetic fixture" });
    },
  ],
])
  test("dashboard rejects " + name, () => {
    const r = report();
    mutate(r);
    assert.throws(() => check(r));
  });

test("actual CLI accepts the current exact dashboard report and rejects the old two-case report", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "huhu-dashboard-report-"));
  try {
    const file = path.join(dir, "report.json");
    const launch = (value) => {
      writeFileSync(file, JSON.stringify(value));
      const result = spawnSync(
        process.execPath,
        [path.join(checkout, "scripts/check-candidate-report.mjs"), file, "dashboard"],
        { cwd: checkout, encoding: "utf8" },
      );
      assert.ifError(result.error);
      return result.status;
    };
    assert.equal(launch(report()), 0);
    assert.equal(launch(report(expected.slice(0, 2))), 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
