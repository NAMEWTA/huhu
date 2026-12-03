// 阶段二 A/B 桌面探针：用已打包的 linux-unpacked 可执行文件，在新进程、新 profile、相同夹具下计时并采进程树 PSS。
// 用法：xvfb-run -a node ab-desktop.mjs <label> <linux-unpacked/huhu> <empty|2k|10k>
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { _electron as electron, expect } from "@playwright/test";
import { testEnv } from "../../../../../tests/e2e/helpers/launch.ts";

const [label, executablePath, size] = process.argv.slice(2);
assert.equal(process.platform, "linux");
assert(label && executablePath && ["empty", "2k", "10k"].includes(size), "usage: ab-desktop.mjs <label> <exe> <empty|2k|10k>");
const notes = { empty: 0, "2k": 2_000, "10k": 10_000 }[size];

function residentTree(rootPid, enginePid) {
  const children = new Map();
  for (const name of readdirSync("/proc").filter((name) => /^\d+$/.test(name))) {
    try {
      const stat = readFileSync(`/proc/${name}/stat`, "utf8");
      const parent = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(Number(name));
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ESRCH") throw error;
    }
  }
  const pids = [rootPid];
  const processes = [];
  for (const pid of pids) {
    pids.push(...(children.get(pid) ?? []));
    try {
      const args = readFileSync(`/proc/${pid}/cmdline`, "utf8").replaceAll("\0", " ");
      const rollup = readFileSync(`/proc/${pid}/smaps_rollup`, "utf8");
      const role = pid === rootPid ? "main" : pid === enginePid ? "engine" : (/(?:^|\s)--type=([\w-]+)/.exec(args)?.[1] ?? readFileSync(`/proc/${pid}/comm`, "utf8").trim());
      processes.push({ pid, role, pssKiB: Number(/^Pss:\s+(\d+)/m.exec(rollup)[1]) });
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ESRCH") throw error;
    }
  }
  return { pssKiB: processes.reduce((sum, p) => sum + p.pssKiB, 0), processes };
}

const scratch = mkdtempSync(path.join(tmpdir(), "huhu-ab-"));
const vault = path.join(scratch, "vault");
mkdirSync(vault);
const fixture = createHash("sha256");
for (let n = 0; n < notes; n++) {
  const dir = path.join(vault, `文件夹${n % 40}`);
  mkdirSync(dir, { recursive: true });
  const body = `# 笔记${n}\n\n${"发布、计划、复盘。".repeat(20)}\neffsample${n}\n`;
  writeFileSync(path.join(dir, `笔记${n}.md`), body);
  fixture.update(body);
}
let app;
let peakKiB = 0;
let sampling = true;
try {
  const env = { ...testEnv(), HUHU_VAULT: vault };
  const start = performance.now();
  app = await electron.launch({ executablePath, args: ["--no-sandbox", `--user-data-dir=${path.join(scratch, "profile")}`], env });
  const rootPid = app.process().pid;
  const peak = (async () => {
    while (sampling) {
      try {
        peakKiB = Math.max(peakKiB, residentTree(rootPid, -1).pssKiB);
      } catch {}
      await delay(250);
    }
  })();
  const page = await app.firstWindow();
  await expect(page.getByTestId("home-module")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 60_000 });
  const homeReadyMs = performance.now() - start;
  let indexReadyMs = null;
  if (notes) {
    const last = notes - 1;
    await expect
      .poll(
        () =>
          page.evaluate(async (last) => {
            const endpoint = await window.huhuHost.engine();
            const response = await fetch(`${endpoint.baseUrl}/api/v1/call`, {
              method: "POST",
              headers: { authorization: `Bearer ${endpoint.token}`, "content-type": "application/json" },
              body: JSON.stringify({ requestId: crypto.randomUUID(), capability: "vault.search", input: { query: `effsample${last}` } }),
            });
            const result = await response.json();
            if (!result.ok) throw new Error(result.error.code);
            return !result.data.indexing && result.data.hits.some((hit) => hit.path === `文件夹${last % 40}/笔记${last}.md`);
          }, last),
        { timeout: 180_000, intervals: [100] },
      )
      .toBe(true);
    indexReadyMs = performance.now() - start;
  }
  const runtime = path.join(vault, ".huhu/runtime");
  const [machine] = readdirSync(runtime, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  const enginePid = JSON.parse(readFileSync(path.join(runtime, machine.name, "engine.json"), "utf8")).pid;
  const samples = [];
  for (let n = 0; n < 3; n++) {
    await delay(1_000);
    const sample = residentTree(rootPid, enginePid);
    assert(sample.processes.some(({ role }) => role === "engine"));
    const roles = {};
    for (const { role, pssKiB } of sample.processes) roles[role] = (roles[role] ?? 0) + pssKiB;
    samples.push({ pssKiB: sample.pssKiB, engineKiB: roles.engine, roles });
  }
  sampling = false;
  await peak;
  console.log(JSON.stringify({ label, size, notes, fixtureSha256: fixture.digest("hex"), executablePath, hostNode: process.version, homeReadyMs, indexReadyMs, peakKiB, samples }));
} finally {
  sampling = false;
  try {
    await app?.close();
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
