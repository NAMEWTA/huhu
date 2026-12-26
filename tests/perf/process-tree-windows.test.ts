import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { test as nodeTest } from "node:test";
import { join } from "node:path";
import { WindowsTree, type WindowsRow } from "./process-tree-windows-sample.ts";

const test: (name: string, body: () => void, timeout?: number) => void = process.env["VITEST"]
  ? (await import("vitest")).test
  : (name, body) => nodeTest(name, body);

const root = "51/133750000000000000";
function row(id: string, parent: string | null, n: number, kind: WindowsRow["kind"] = null): WindowsRow {
  return {
    id,
    parent,
    kind,
    user100ns: n * 10_000,
    kernel100ns: n * 20_000,
    workingSetBytes: n * 10,
    privateBytes: n,
    threads: 1,
    handles: 2,
    logicalReadBytes: n * 2,
    logicalWriteBytes: n,
    logicalOtherBytes: 0,
  };
}

test("同轮峰值与跨轮累计分离，已退出成员保留，PID 重用按创建时刻分账", () => {
  const tree = new WindowsTree("driver");
  const first = tree.sample({
    root,
    unresolved: 0,
    rows: [row("60/3", "55/2", 3), row(root, null, 100), row("55/2", root, 4, "desktop")],
  });
  assert.equal(first.totals!.product.privateBytes, 7);
  assert.equal(first.totals!.driver.privateBytes, 100);
  assert.equal(first.totals!.all.handles, 6);
  assert.equal(first.totals!.all.cpuSeconds, 0.321);
  const second = tree.sample({ root, unresolved: 0, rows: [row("60/3", null, 200), row("55/4", "60/3", 6)] });
  assert.deepEqual(second.disappeared, [root, "55/2"]);
  assert.equal(second.totals!.product.workingSetBytes, 2060);
  assert.equal(second.totals!.all.cpuSeconds, 0.93);
  tree.sample({ root, unresolved: 0, rows: [] });
  const result = tree.summary();
  assert.equal(result.totals.all.births, 4);
  assert.deepEqual(result.totals.all.peaks.workingSetBytes, { value: 2060, sweep: 2 });
  assert.deepEqual(result.totals.all.peaks.handles, { value: 6, sweep: 1 });
  assert.equal(result.totals.all.cpuSeconds, 0.93);
  assert.equal(result.totals.product.observed.logicalWriteBytes, 210);
  assert.equal(
    result.processes.every((life) => !life.presentAtEnd),
    true,
  );
  assert.doesNotMatch(JSON.stringify(result), /pss|physicalWrite|physicalRead/i);
});

test("缺值、倒退、漏扫、失去身份都不能生成虚假峰值或零读数", () => {
  const tree = new WindowsTree("product");
  const bad = { ...row(root, null, 20), privateBytes: null, handles: -1, logicalOtherBytes: null };
  const sample = tree.sample({ root, unresolved: 0, rows: [bad, row("61/2", root, 2)] });
  assert.equal(sample.totals!.all.privateBytes, null);
  assert.equal(sample.totals!.all.handles, null);
  assert.equal(sample.totals!.all.threads, 2);
  assert.equal(tree.summary().totals.all.observed.logicalOtherBytes, null);
  const low = tree.sample({ root, unresolved: 0, rows: [row(root, null, 5)] });
  assert.ok(low.rows![0]!.regressions.includes("logicalWriteBytes"));
  assert.equal(tree.summary().totals.all.observed.logicalWriteBytes, 22);
  assert.equal(tree.sample({ root, unresolved: 1, rows: [row(root, null, 300)] }).totals!.all.workingSetBytes, null);
  assert.equal(tree.sample(null).totals, null);
  assert.equal(tree.sample({ root: "51/123", unresolved: 0, rows: [row("51/123", null, 900)] }).failed, true);
  const result = tree.summary();
  assert.equal(result.failedSweeps, 2);
  assert.equal(result.unresolved, 1);
  assert.equal(result.processes[0]!.presentAtEnd, null);
  assert.equal(result.totals.all.peaks.workingSetBytes?.value, 220);
  assert.equal(result.totals.all.peaks.privateBytes?.value, 5);
});

if (process.platform !== "win32") {
  const name = "Windows PowerShell 进程树筛选和原生命令启动需要 Windows";
  if (process.env["VITEST"]) (await import("vitest")).test.skip(name, () => {});
  else nodeTest.skip(name, () => {});
} else {
  test("PowerShell 实际筛选函数拒绝同号外树、旧子进程、无时间成员和根退出后的首次绑定", () => {
    const probe = readFileSync(join(import.meta.dirname, "process-tree-windows.ps1"), "utf8");
    const fixture = String.raw`
function Item([long]$Number, [long]$Parent, $Start) {
  return @{ number = $Number; parent = $Parent; start = $Start; id = "$Number/$Start" }
}
function Inspect-Family($State, $Running, $Items) {
  $table = @{}
  foreach ($item in $Items) { $table[$item.number] = $item }
  $result = Select-SampleFamily $table $State 10L 9L $Running
  [Console]::WriteLine((ConvertTo-Json -Compress -InputObject @{
    ids = @($result.selected.Values | ForEach-Object { $_.id } | Sort-Object)
    unresolved = $result.unresolved
  }))
}
$state = @{ root = $null; seen = @{} }
Inspect-Family $state $true @((Item 10 1 100), (Item 20 10 110))
Inspect-Family $state $true @((Item 10 9 100), (Item 20 10 110), (Item 30 20 111), (Item 40 20 109), (Item 50 20 $null))
Inspect-Family $state $false @((Item 10 9 200), (Item 20 10 210), (Item 30 20 111), (Item 40 30 211), (Item 50 20 212))
Inspect-Family @{ root = $null; seen = @{} } $false @((Item 10 9 300), (Item 20 10 301))
`;
    const exe = join(process.env["SystemRoot"]!, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const result = spawnSync(
      exe,
      [
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        Buffer.from(probe + "\n" + fixture, "utf16le").toString("base64"),
      ],
      {
        encoding: "utf8",
        windowsHide: true,
      },
    );
    assert.equal(result.status, 0);
    assert.deepEqual(
      result.stdout
        .trim()
        .split(/\r?\n/)
        .map((line) => JSON.parse(line)),
      [
        { ids: [], unresolved: 1 },
        { ids: ["10/100", "20/110", "30/111"], unresolved: 1 },
        { ids: ["30/111", "40/211"], unresolved: 0 },
        { ids: [], unresolved: 0 },
      ],
    );
  }, 30_000);

  test("真实 Windows 命令透传参数和退出码，跟踪子进程，不覆盖原件或写入参数、环境和路径", () => {
    const dir = mkdtempSync(join(tmpdir(), "win-tree-marker-"));
    try {
      const cli = join(import.meta.dirname, "process-tree-windows.ts");
      const run = (name: string, ...cmd: string[]) =>
        spawnSync(process.execPath, [cli, "--out", join(dir, name), "--interval-ms", "250", "--", ...cmd], {
          windowsHide: true,
          encoding: "utf8",
          env: { ...process.env, SAMPLE_TEST: "fixed-env-marker" },
        });
      const code = `
        const { spawn } = require("node:child_process");
        const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 2200)"], { windowsHide: true, stdio: "ignore" });
        child.unref();
        setTimeout(() => {
          process.exitCode = process.argv[1] === 'fixed arg & marker' && process.env.SAMPLE_TEST === 'fixed-env-marker' ? 7 : 8;
        }, 1600);
      `;
      const result = run("exit", process.execPath, "-e", code, "fixed arg & marker");
      assert.equal(result.status, 7);
      assert.equal(run("exit", process.execPath, "-e", "process.exitCode = 0").status, 125);
      assert.equal(run("absent", join(dir, "fixed-absent-marker.exe")).status, 127);
      for (const name of ["exit", "absent"]) {
        for (const file of readdirSync(join(dir, name))) {
          assert.doesNotMatch(
            readFileSync(join(dir, name, file), "utf8"),
            /marker|process\.exitCode|SAMPLE_TEST|\.exe|CommandLine/i,
          );
        }
      }
      const summary = JSON.parse(readFileSync(join(dir, "exit", "summary.json"), "utf8"));
      assert.equal(summary.status.code, 7);
      assert.match(summary.root, new RegExp("^" + summary.rootPid + "/[0-9]+$"));
      assert.ok(summary.totals.all.births >= 2);
      assert.ok(summary.totals.all.peaks.workingSetBytes.value > 0);
      assert.ok(summary.totals.all.peaks.privateBytes.value > 0);
      assert.ok(summary.totals.all.peaks.handles.value > 0);
      assert.ok(summary.totals.all.cpuSeconds > 0);
      assert.ok(Number.isSafeInteger(summary.totals.all.observed.logicalWriteBytes));
      assert.ok(summary.host.minAvailableBytes > 0);
      assert.deepEqual(summary.survivors, []);
      const absent = JSON.parse(readFileSync(join(dir, "absent", "summary.json"), "utf8"));
      assert.equal(absent.status.launchFailed, true);
      assert.equal(absent.root, null);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
}
