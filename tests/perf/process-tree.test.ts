import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { host, Tree } from "./process-tree-sample.ts";

const runner = process.env.VITEST ? (await import("vitest")).test : (await import("node:test")).test;
const test: (name: string, body: () => void) => void = runner;

function fixture(body: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), "huhu-tree-"));
  try {
    body(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function put(file: string, contents: string) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, contents);
}

function line(pid: number, ppid: number, session: number, start: number, ticks: number, threads = 1) {
  return (
    pid +
    " (fixed ) marker) " +
    ["S", ppid, pid, session, 0, 0, 0, 0, 0, 0, 0, ticks - 1, 1, 999, 999, 0, 0, threads, 0, start, 0, 0].join(" ")
  );
}

function thread(dir: string, tid: number, start: number, bytes: number) {
  const path = dir + "/task/" + tid;
  put(path + "/stat", line(tid, 1, 10, start, 1));
  put(path + "/io", "rchar: " + bytes + "\nwchar: 11\nread_bytes: 12\nwrite_bytes: 13\ncancelled_write_bytes: 2\n");
  put(path + "/sched", "nr_switches    : 9\nse.statistics.nr_wakeups  : 6\n");
}

function member(
  proc: string,
  pid: number,
  ppid: number,
  session: number,
  start: number,
  ticks: number,
  pss: number,
  exe = "node",
) {
  const dir = proc + "/" + pid;
  put(dir + "/stat", line(pid, ppid, session, start, ticks));
  put(dir + "/smaps_rollup", "Pss_Anon: 3000 kB\nPss:    " + pss + " kB\n");
  put(dir + "/fd/0", "");
  put(dir + "/fd/3", "");
  put(dir + "/io", "rchar: 99999\n");
  symlinkSync("/fixed/" + exe, dir + "/exe");
  thread(dir, pid, start, 10);
  return dir;
}

if (process.platform !== "linux") {
  const skip: typeof test = runner.skip;
  skip("需要 Linux procfs", () => {});
} else {
  test("同轮全树峰值，独立会话后代、重新托管与 PID 复用，累计保留已退出成员", () =>
    fixture((proc) => {
      const root = member(proc, 10, 1, 10, 100, 12, 100);
      const desktop = member(proc, 20, 10, 20, 110, 35, 15, "electron");
      const plugin = member(proc, 21, 20, 21, 111, 5, 5);
      member(proc, 22, 10, 10, 112, 10, 10, "chrome-headless-shell");
      member(proc, 30, 1, 30, 90, 500, 500);
      const tree = new Tree(proc, 10, 100, "driver");
      const first = tree.sample(true);
      assert.deepEqual(first.totals.all, { members: 4, pssKiB: 130, threads: 4, fds: 8 });
      assert.equal(first.totals.product!.pssKiB, 30);
      assert.equal(first.totals.driver!.pssKiB, 100);
      assert.doesNotMatch(JSON.stringify(first), /marker|fixed|electron|99999/);
      put(root + "/smaps_rollup", "Pss: 10 kB");
      put(desktop + "/smaps_rollup", "Pss: 120 kB");
      put(plugin + "/stat", line(21, 1, 21, 111, 8));
      const second = tree.sample(true);
      assert.equal(second.totals.product!.pssKiB, 135);
      rmSync(desktop, { recursive: true });
      member(proc, 20, 1, 20, 200, 3000, 1000);
      assert.deepEqual(tree.sample(true).disappeared, ["20/110"]);
      rmSync(root, { recursive: true });
      member(proc, 10, 1, 10, 300, 3000, 9000);
      const last = tree.sample(false);
      assert.deepEqual(last.rows.map((r) => r.pid).sort(), [21, 22]);
      const result = tree.summary();
      assert.deepEqual(result.totals.all!.peaks.pssKiB, { value: 145, sweep: 2 });
      assert.equal(result.totals.all!.cpuSeconds, 0.65);
      assert.equal(result.totals.product!.cpuSeconds, 0.53);
      assert.equal(result.processes.find((p) => p.pid === 21)?.parentChanges, 1);
      assert.equal(result.processes.find((p) => p.id === "20/110")?.presentAtEnd, false);
    }));

  test("会话首进程退出后补入同会话孤儿，树内同号新进程独立计数，缺项整轮不取峰", () =>
    fixture((proc) => {
      member(proc, 10, 1, 10, 1, 5, 10);
      const child = member(proc, 20, 10, 20, 2, 6, 20, "electron");
      const tree = new Tree(proc, 10, 100, "driver");
      tree.sample(true);
      rmSync(child, { recursive: true });
      const orphan = member(proc, 30, 1, 20, 3, 7, 40);
      rmSync(orphan + "/smaps_rollup");
      assert.equal(tree.sample(true).totals.all!.pssKiB, null);
      rmSync(orphan, { recursive: true });
      member(proc, 20, 10, 10, 4, 8, 5);
      tree.sample(true);
      const result = tree.summary();
      assert.equal(result.totals.all!.births, 4);
      assert.equal(result.totals.all!.cpuSeconds, 0.26);
      assert.equal(result.totals.all!.peaks.pssKiB?.value, 30);
      assert.equal(result.totals.driver!.cpuSeconds, 0.13);
      assert.equal(result.totals.product!.cpuSeconds, 0.06);
      assert.equal(result.totals.unknown!.cpuSeconds, 0.07);
    }));

  test("逐线程独立计量，切换与唤醒分开，缺失和倒退可见，复用 TID 后不抹掉旧值", () =>
    fixture((proc) => {
      const root = member(proc, 10, 1, 10, 100, 10, 123);
      put(root + "/stat", line(10, 1, 10, 100, 10, 2));
      thread(root, 11, 101, 20);
      const tree = new Tree(proc, 10, 100, "product");
      const first = tree.sample(true);
      assert.equal(first.rows[0]!.taskStats!.observed.wakeups, null);
      assert.equal(first.rows[0]!.taskStats!.observed.switches, 18);
      put(proc + "/sys/kernel/sched_schedstats", "1\n");
      thread(root, 10, 100, 15);
      thread(root, 11, 120, 2);
      const second = tree.sample(true);
      assert.deepEqual(second.rows[0]!.taskStats!.observed, {
        logicalReadBytes: 37,
        logicalWriteBytes: 33,
        readBytes: 36,
        writeBytes: 39,
        cancelledWriteBytes: 6,
        switches: 27,
        wakeups: 12,
      });
      thread(root, 10, 100, 1);
      rmSync(root + "/task/11/io");
      rmSync(root + "/smaps_rollup");
      rmSync(root + "/fd", { recursive: true });
      const third = tree.sample(true);
      assert.equal(third.totals.all!.pssKiB, null);
      assert.equal(third.totals.all!.fds, null);
      assert.equal(third.rows[0]!.taskStats!.regressions, 1);
      assert.ok(third.rows[0]!.taskStats!.missing.includes("readBytes"));
      assert.equal(tree.summary().totals.product!.observed.logicalReadBytes, 37);
    }));

  test("同会话孤儿与不可读项单列，主机网络按回环和其他接口分列", () =>
    fixture((proc) => {
      const root = member(proc, 10, 1, 10, 100, 10, 123);
      const tree = new Tree(proc, 10, 100, "driver");
      rmSync(root, { recursive: true });
      member(proc, 50, 1, 10, 140, 5, 12);
      mkdirSync(proc + "/51");
      const batch = tree.sample(false);
      assert.equal(batch.totals.unknown!.members, 1);
      assert.equal(batch.unreadableStats, 1);
      assert.equal(host(proc).network, null);
      put(proc + "/meminfo", "MemTotal: 100 kB\nMemAvailable: 45 kB\n");
      put(proc + "/net/dev", "lo: 4 0 0 0 0 0 0 0 5\neth0: 20 0 0 0 0 0 0 0 21\n");
      assert.deepEqual(host(proc), {
        availableKiB: 45,
        unavailableKiB: 55,
        network: { loopRx: 4, loopTx: 5, otherRx: 20, otherTx: 21 },
      });
    }));

  test("直接包装命令保留退出码、信号和启动失败，输出不收录命令行或环境", () =>
    fixture((dir) => {
      const cli = join(import.meta.dirname, "process-tree.ts");
      const run = (name: string, ...cmd: string[]) =>
        spawnSync(process.execPath, [cli, "--out", join(dir, name), "--", ...cmd], {
          encoding: "utf8",
          env: { PATH: process.env.PATH, FIXTURE: "fixed-env-marker" },
        });
      const failed = run("exit", process.execPath, "-e", "process.exitCode = 7", "fixed-argv-marker");
      assert.equal(failed.status, 7);
      assert.equal(run("signal", process.execPath, "-e", "process.kill(process.pid, 'SIGTERM')").signal, "SIGTERM");
      assert.equal(run("absent", join(dir, "fixed-absent-marker")).status, 127);
      assert.equal(run("exit", process.execPath, "-e", "process.exitCode = 0").status, 125);
      for (const name of ["exit", "signal", "absent"]) {
        const path = join(dir, name);
        for (const file of readdirSync(path)) {
          assert.doesNotMatch(readFileSync(join(path, file), "utf8"), /fixed-|process\.exitCode|process\.kill/);
        }
        const summary = JSON.parse(readFileSync(join(path, "summary.json"), "utf8"));
        assert.equal(summary.sampler.failures, 0);
        if (name === "exit") assert.equal(summary.status.code, 7);
      }
    }));
}
