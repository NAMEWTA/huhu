// Linux source build. Run each sample in a new Node process for a fresh Electron profile.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { _electron as electron, expect } from "@playwright/test";
import { root as desktopRoot, testEnv } from "../../../../../tests/e2e/helpers/launch.ts";

const root = process.argv[2] ? path.resolve(process.argv[2]) : desktopRoot;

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
      const role = pid === rootPid ? "main" : pid === enginePid ? "engine" : /(?:^|\s)--type=([\w-]+)/.exec(args)?.[1] ?? readFileSync(`/proc/${pid}/comm`, "utf8").trim();
      processes.push({ pid, role, pssKiB: Number(/^Pss:\s+(\d+)/m.exec(rollup)[1]), rssKiB: Number(/^Rss:\s+(\d+)/m.exec(rollup)[1]) });
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ESRCH") throw error;
    }
  }
  return { pssKiB: processes.reduce((sum, p) => sum + p.pssKiB, 0), processes };
}

assert.equal(process.platform, "linux");
const scratch = mkdtempSync(path.join(tmpdir(), "huhu-efficiency-"));
const vault = path.join(scratch, "vault");
let app;
try {
  for (let n = 0; n < 2_000; n++) {
    const dir = path.join(vault, `文件夹${n % 40}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, `笔记${n}.md`), `# 笔记${n}\n\n${"发布、计划、复盘。".repeat(20)}\neffsample${n}\n`);
  }
  const env = { ...testEnv(), HUHU_VAULT: vault };
  const start = performance.now();
  app = await electron.launch({ args: [root, "--no-sandbox", `--user-data-dir=${path.join(scratch, "profile")}`], env });
  const page = await app.firstWindow();
  await expect(page.getByTestId("home-module")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
  const homeReadyMs = performance.now() - start;
  await expect.poll(() => page.evaluate(async () => {
    const endpoint = await window.huhuHost.engine();
    const response = await fetch(`${endpoint.baseUrl}/api/v1/call`, {
      method: "POST",
      headers: { authorization: `Bearer ${endpoint.token}`, "content-type": "application/json" },
      body: JSON.stringify({ requestId: crypto.randomUUID(), capability: "vault.search", input: { query: "effsample1999" } }),
    });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error.code);
    return !result.data.indexing && result.data.hits.some((hit) => hit.path === "文件夹39/笔记1999.md");
  }), { timeout: 60_000 }).toBe(true);
  const indexReadyMs = performance.now() - start;
  const runtime = path.join(vault, ".huhu/runtime");
  const [machine] = readdirSync(runtime, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  const enginePid = JSON.parse(readFileSync(path.join(runtime, machine.name, "engine.json"), "utf8")).pid;
  const samples = [];
  for (let n = 0; n < 3; n++) {
    await delay(1_000);
    const sample = residentTree(app.process().pid, enginePid);
    assert(sample.processes.some(({ role }) => role === "engine"));
    samples.push(sample);
  }
  console.log(JSON.stringify({ build: JSON.parse(readFileSync(path.join(root, "out/build-info.json"), "utf8")), hostNode: process.version, notes: 2000, homeReadyMs, indexReadyMs, samples }));
} finally {
  try {
    await app?.close();
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
