import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { closeSync, fsyncSync, openSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const treeBudgetMs = 6_000;
export const folder = "文件夹0";
export const children = Array.from({ length: 200 }, (_, i) => `${folder}/笔记${i * 50}.md`);
export const target = children[0]!;
export const query = "笔记9999";
export const hitPath = "文件夹49/笔记9999.md";
export const prefix = [
  "冷启动到工作台可交互",
  "打开 1 MiB Markdown",
  "编辑输入延迟",
  "任务列表 1,000 行滚动",
  "终端吞吐：10 MiB",
];

// A completed prefix can miss a timing budget. Keep measuring the subsequent
// launch, but flag that pair and fail the run. Any other failure stops sampling.
export function prefixFailures(
  results: { title: string; status: string; error?: { stack?: string }; errors: unknown[] }[],
) {
  assert.equal(results.length, prefix.length);
  const failures: string[] = [];
  for (const [index, result] of results.entries()) {
    assert(result.title.startsWith(prefix[index]!), `Unexpected prefix order: ${result.title}`);
    if (result.status === "passed" && !result.errors.length) continue;
    const timingOnly = result.errors.length === 1 && /at atMost \(.*perf\.spec\.ts:/.test(result.error?.stack ?? "");
    // Only document open and typing end at the budget assertion. The terminal still needs its exit check.
    assert(
      (index === 1 || index === 2) && result.status === "failed" && timingOnly,
      `Incomplete prefix: ${result.title}`,
    );
    failures.push(result.title);
  }
  return failures;
}

export function schedule(diagnostic: boolean) {
  return Array.from({ length: diagnostic ? 1 : 5 }, (_, i) =>
    ["alone", "after"].map((arm) => ({ id: `${i + 1}-${arm}`, arm })),
  ).flat();
}

export function summarize(samples: { arm: string; treeMs: number | null; failure: string | null }[]) {
  return ["alone", "after"].map((arm) => {
    const rows = samples.filter((s) => s.arm === arm);
    const times = rows.flatMap((s) => (s.treeMs === null ? [] : [s.treeMs]));
    return {
      arm,
      times,
      missing: rows.length - times.length,
      failures: rows.filter((s) => s.failure !== null).length,
      over: times.filter((ms) => ms > treeBudgetMs).length,
      maxMs: times.length ? Math.max(...times) : null,
    };
  });
}

export function sha256(bytes: string | Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

// Hash the relative paths as well as the bytes. Include empty directories and
// never follow a link in a supplied seed. The read pass also warms both arms.
export function inventory(root: string) {
  const entries: { path: string; sha256: string | null }[] = [];
  function visit(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const file = path.join(dir, entry.name);
      assert(entry.isDirectory() || entry.isFile(), `Unexpected seed entry: ${file}`);
      entries.push({ path: path.relative(root, file), sha256: entry.isFile() ? sha256(readFileSync(file)) : null });
      if (entry.isDirectory()) visit(file);
    }
  }
  visit(root);
  return { entries, digest: sha256(JSON.stringify(entries)) };
}

// Only flush the disposable copy. No system-wide sync or cache eviction.
export function flushCopy(root: string, entries: ReturnType<typeof inventory>["entries"]) {
  for (const entry of [...entries].reverse().concat({ path: "", sha256: null })) {
    const fd = openSync(path.join(root, entry.path), "r");
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  }
}

export function verifyListing(listed: string[], rendered: (string | null)[]) {
  assert.deepEqual([...listed].sort(), [...children].sort());
  assert(rendered.length > 0 && new Set(rendered).size === rendered.length, "Missing or duplicate rendered rows");
  for (const file of rendered) assert(file && children.includes(file), `Unexpected rendered path: ${file}`);
}

export interface SearchReply {
  indexing: boolean;
  hits: { path: string; title: string; kind: string }[];
}

export function verifySearch(reply: SearchReply) {
  assert.equal(reply.indexing, false);
  // 笔记9998 also links to 笔记9999. A link alone must never satisfy this check.
  const hits = reply.hits.filter((hit) => hit.path === hitPath);
  assert.equal(hits.length, 1, "Expected one hit at the exact path");
  assert.equal(hits[0]!.title, query);
  assert.equal(hits[0]!.kind, "note");
}

export function expectedEdit(original: string) {
  // The rich editor escapes a paragraph-initial # on serialization. This
  // fixture has exactly one such paragraph. All other bytes must survive.
  const prefix = "# 笔记0\n\n#发布\n\n";
  assert(original.startsWith(prefix + "发布发布相关的第 0 段内容"));
  return "# 笔记0x\n\n\\#发布\n\n" + original.slice(prefix.length);
}

export function verifySave(original: string, status: string | null, disk: Buffer, version: string) {
  assert.equal(status, "已保存");
  const expected = sha256(expectedEdit(original));
  assert.equal(sha256(disk), expected, "Saved bytes differ from the expected edit");
  assert.equal(version, expected.slice(0, 16), "Wrong notes.save receipt");
}

type ScaleStep = { ok: true } | { ok: false; error: unknown };

// Capture the measurement, its sample file and its publication separately.
// A later diagnostic failure must not erase the original failed command.
export function captureScaleStep(action: () => void): ScaleStep {
  try {
    action();
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}

export function requireScaleSteps(...steps: readonly ScaleStep[]) {
  const errors = steps.flatMap((step) => (step.ok ? [] : [step.error]));
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) {
    throw new AggregateError(errors, errors.map(String).join("; "), { cause: errors[0] });
  }
}
