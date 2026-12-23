import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { VaultListOutput } from "../../packages/contracts/src/resources.js";
import { createScaleVault } from "../perf/scale-vault.js";
import {
  expectedEdit,
  flushCopy,
  folder,
  hitPath,
  inventory,
  query,
  sha256,
  target,
  verifyListing,
  verifySave,
  verifySearch,
  type SearchReply,
} from "../perf/scale-baseline.js";
import { withFixtureCleanup } from "./helpers/candidate-desktop.js";
import { electronEnvironment, rmTree, root, stopVaultCore, testEnv } from "./helpers/launch.js";
import { observeScale } from "./helpers/scale-baseline-diagnostics.js";
import { treeFileRows, treeFolder, treeItem } from "./helpers/tree.js";
import { call } from "./knowledge/session-slow-bridge.js";

// Run via tests/perf/scale-baseline-run.mjs. The unmodified strict spec runs first, separately.
const mode = process.env.HUHU_SCALE_BASELINE;
const diagnostic = mode === "diagnostic";
const seed = process.env.HUHU_SCALE_SEED_DIR!;
const output = process.env.HUHU_SCALE_DIR!;
const profile = process.env.HUHU_SCALE_PROFILE!;
const layer = process.env.HUHU_SCALE_LAYER;
const timeout = 60_000;

async function generate() {
  const vault = path.join(seed, "vault");
  mkdirSync(vault);
  const start = performance.now();
  const made = await createScaleVault(vault);
  const generationMs = performance.now() - start;
  const check = performance.now();
  const manifest = inventory(vault);
  const files = new Set(manifest.entries.filter((entry) => entry.sha256).map((entry) => entry.path));
  for (let i = 0; i < 10_000; i++) if (!files.has(`文件夹${i % 50}/笔记${i}.md`)) throw new Error(`Missing note ${i}`);
  for (let i = 0; i < 1_000; i++)
    if (!files.has(`.huhu/notes/archives/项目/档案 ${i}/index.md`)) throw new Error(`Missing archive ${i}`);
  expect(files.has(".huhu/notes/archives/项目/index.md")).toBe(true);
  expect([...files].filter((file) => file.startsWith(".huhu/tasks/items/") && file.endsWith(".md"))).toHaveLength(
    1_000,
  );
  writeFileSync(
    path.join(seed, "inventory.json"),
    JSON.stringify({ ...manifest, made, generationMs, inventoryMs: performance.now() - check }),
    { flag: "wx" },
  );
}

function engineRss(vault: string) {
  const runtime = path.join(vault, ".huhu", "runtime");
  const descriptors = readdirSync(runtime)
    .map((machine) => path.join(runtime, machine, "engine.json"))
    .filter((file) => existsSync(file));
  expect(descriptors).toHaveLength(1);
  const { pid } = JSON.parse(readFileSync(descriptors[0]!, "utf8")) as { pid: number };
  expect(pid).toBeGreaterThan(0);
  return Number(execFileSync("ps", ["-o", "rss=", "-p", String(pid)], { encoding: "utf8" }).trim()) / 1024;
}

async function measure() {
  const vault = mkdtempSync(path.join(tmpdir(), "scale-"));
  const env = electronEnvironment({ ...testEnv(), HUHU_VAULT: vault });
  const marks: Record<string, number | null> = {
    start: null,
    launch: null,
    window: null,
    engineReady: null,
    knowledgeStart: null,
    knowledgeClick: null,
    folderVisible: null,
    folderActionable: null,
    folderClick: null,
    firstFileVisible: null,
    targetVisible: null,
    targetClick: null,
    editable: null,
    searchStart: null,
    indexingDone: null,
    correctHit: null,
    tasksChecked: null,
    listingChecked: null,
    editStart: null,
    editVisible: null,
    saveReceipt: null,
    saveConfirmed: null,
    diskReadback: null,
  };
  const sample = {
    id: path.basename(output),
    mode,
    layer,
    vault,
    profile,
    profileExisted: existsSync(profile),
    process: process.pid,
    started: new Date().toISOString(),
    seedSha256: null as string | null,
    copyMs: null as number | null,
    verifyWarmMs: null as number | null,
    fsyncMs: null as number | null,
    settleMs: null as number | null,
    cache: "fresh vault, all files read before launch, OS cache not cleared",
    treeMs: null as number | null,
    engineRssMiB: null as number | null,
    clock: "Node performance.now() ms from electron.launch, null = unobserved",
    marks,
    electronPid: null as number | null,
    search: [] as { startMs: number; endMs: number; indexing: boolean; paths: string[] }[],
    rendered: [] as (string | null)[],
    savedSha256: null as string | null,
    receiptVersion: null as string | null,
    failure: null as string | null,
    diagnostics: null as Awaited<ReturnType<ReturnType<typeof observeScale>["stop"]>> | null,
    unobserved: [
      "engine snapshot boundaries",
      "index batches",
      "dirty paths",
      "service queue",
      "editor preload callback",
      "physical presentation",
      ...(diagnostic ? [] : ["root and child RPCs", "trusted click dispatch", "renderer frames", "system pressure"]),
    ],
  };
  let app: ElectronApplication | undefined;
  let probe: ReturnType<typeof observeScale> | undefined;
  let t0 = 0;
  const elapsed = () => performance.now() - t0;
  const mark = (name: string) => (marks[name] = elapsed());

  async function checkJourney(page: Page) {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout });
    mark("engineReady");
    if (diagnostic) {
      probe = observeScale(page, elapsed);
      await probe.ready;
    }
    mark("knowledgeStart");
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    mark("knowledgeClick");
    const row = treeFolder(page, folder).first();
    if (diagnostic) {
      await expect(row).toBeVisible({ timeout });
      mark("folderVisible");
      await row.click({ trial: true, timeout });
      mark("folderActionable");
    }
    await row.click({ timeout });
    mark("folderClick");
    const rows = treeFileRows(page);
    await expect(rows.first()).toBeVisible({ timeout });
    sample.treeMs = mark("firstFileVisible");

    // The tree is virtualized. Check all mounted paths against the independent
    // set, then verify the complete directory separately, outside the tree clock.
    sample.rendered = await rows.evaluateAll((els) => els.map((el) => el.getAttribute("data-item-path")));
    const item = treeItem(page, target);
    await expect(item).toBeVisible({ timeout });
    mark("targetVisible");
    await item.click({ timeout });
    mark("targetClick");
    const editor = page
      .getByTestId("markdown-editor")
      .locator('.ProseMirror[contenteditable="true"], .cm-content[contenteditable="true"]');
    const heading = editor.getByText(/^(# )?笔记0$/);
    await expect(heading).toBeVisible({ timeout });
    await expect(editor).toContainText("发布发布相关的第 0 段内容", { timeout });
    await expect(editor).toBeEditable({ timeout });
    mark("editable");

    mark("searchStart");
    let completed: SearchReply | undefined;
    await expect
      .poll(
        async () => {
          const startMs = elapsed();
          const result = await call<SearchReply>(page, "vault.search", { query });
          sample.search.push({
            startMs,
            endMs: elapsed(),
            indexing: result.indexing,
            paths: result.hits.map((hit) => hit.path),
          });
          if (result.indexing === false) completed = result;
          return result.indexing;
        },
        { timeout: 120_000 },
      )
      .toBe(false);
    if (!completed) throw new Error("Missing completed search");
    marks.indexingDone = sample.search.at(-1)!.endMs;
    verifySearch(completed);
    marks.correctHit = marks.indexingDone;
    if (probe) {
      sample.diagnostics = await probe.stop();
      probe = undefined;
    }
    const tasks = await call<{ path: string }[]>(page, "tasks.list", { category: "all" });
    expect(tasks).toHaveLength(1_000);
    expect(tasks.map((task) => task.path).sort()).toEqual(taskPaths);
    mark("tasksChecked");
    sample.engineRssMiB = engineRss(vault);
    expect(sample.engineRssMiB).toBeGreaterThan(0);
    expect(sample.engineRssMiB).toBeLessThanOrEqual(600);
    const listing = await call<VaultListOutput>(page, "vault.list", {
      dir: folder,
      includeProtected: true,
      limit: 2000,
    });
    expect(listing.nextCursor).toBeUndefined();
    expect(listing.entries.every((entry) => entry.kind === "file")).toBe(true);
    verifyListing(
      listing.entries.map((e) => e.path),
      sample.rendered,
    );
    mark("listingChecked");

    // Same heading edit as perf-note-journey, with an independent disk oracle.
    await heading.click();
    await page.keyboard.press("End");
    const [response] = await Promise.all([
      page
        .waitForResponse(
          (r) => {
            if (!r.url().endsWith("/api/v1/call") || r.request().method() !== "POST") return false;
            const body = r.request().postDataJSON() as { capability: string; input?: { path?: string } };
            return body.capability === "notes.save" && body.input?.path === target;
          },
          { timeout: 30_000 },
        )
        .then(async (r) => {
          const receipt = (await r.json()) as { ok: boolean; data?: { version: string } };
          mark("saveReceipt");
          return receipt;
        }),
      (async () => {
        mark("editStart");
        await page.keyboard.press("x");
        await expect(editor).toContainText("笔记0x");
        mark("editVisible");
      })(),
    ]);
    if (!response.ok || !response.data) throw new Error("notes.save did not acknowledge the edit");
    sample.receiptVersion = response.data.version;
    const status = page.getByTestId("save-state");
    await expect(status).toHaveText("已保存", { timeout: 30_000 });
    mark("saveConfirmed");
    const disk = readFileSync(path.join(vault, target));
    sample.savedSha256 = sha256(disk);
    verifySave(original, await status.textContent(), disk, response.data.version);
    mark("diskReadback");
  }

  let taskPaths: string[];
  let original: string;
  await withFixtureCleanup(async () => {
    const manifest = JSON.parse(readFileSync(path.join(seed, "inventory.json"), "utf8")) as ReturnType<
      typeof inventory
    >;
    expect(manifest.digest).toBe(process.env.HUHU_SCALE_DIGEST);
    expect(sha256(JSON.stringify(manifest.entries))).toBe(manifest.digest);
    taskPaths = manifest.entries
      .map((entry) => entry.path)
      .filter((file) => file.startsWith(".huhu/tasks/items/") && file.endsWith(".md"))
      .sort();
    expect(manifest.entries.some((entry) => entry.path === hitPath)).toBe(true);
    mkdirSync(profile, { recursive: true });
    const copying = performance.now();
    cpSync(path.join(seed, "vault"), vault, { recursive: true, preserveTimestamps: true });
    sample.copyMs = performance.now() - copying;
    const checking = performance.now();
    const copy = inventory(vault);
    sample.verifyWarmMs = performance.now() - checking;
    sample.seedSha256 = copy.digest;
    expect(copy.digest).toBe(manifest.digest);
    original = readFileSync(path.join(vault, target), "utf8");
    expectedEdit(original);
    if (layer === "settled") {
      const flushing = performance.now();
      flushCopy(vault, copy.entries);
      sample.fsyncMs = performance.now() - flushing;
      const settling = performance.now();
      await delay(2_000);
      sample.settleMs = performance.now() - settling;
    }
    t0 = performance.now();
    marks.start = 0;
    app = await electron.launch({ args: [root, "--no-sandbox", `--user-data-dir=${profile}`], env });
    mark("launch");
    sample.electronPid = app.process().pid ?? null;
    const page = await app.firstWindow();
    mark("window");
    await checkJourney(page);
  }, [
    [
      "收取诊断",
      async () => {
        if (probe) sample.diagnostics = await probe.stop();
      },
    ],
    ["关闭桌面", () => app?.close()],
    [
      "回收测试库",
      async () => {
        await stopVaultCore(vault, env);
        rmTree(vault);
      },
    ],
  ])
    .catch((error) => {
      sample.failure = String(error);
      throw error;
    })
    .finally(() => {
      const span = (start: string, end: string) => {
        const a = marks[start];
        const b = marks[end];
        return a == null || b == null ? null : b - a;
      };
      const spansMs = {
        launch: span("start", "launch"),
        window: span("launch", "window"),
        engineReady: span("window", "engineReady"),
        knowledgeClick: span("knowledgeStart", "knowledgeClick"),
        folderWaitAndClick: span("knowledgeClick", "folderClick"),
        firstFile: span("folderClick", "firstFileVisible"),
        openToEditable: span("targetVisible", "editable"),
        search: span("searchStart", "correctHit"),
        save: span("editStart", "saveConfirmed"),
        persisted: span("editStart", "diskReadback"),
      };
      writeFileSync(path.join(output, "sample.json"), JSON.stringify({ ...sample, spansMs }, null, 2));
    });
}

test("P01 万篇同版交错基线", async () => {
  test.skip(!mode || process.platform === "win32", "Only via scale-baseline-run.mjs on POSIX");
  test.setTimeout(600_000);
  if (mode === "seed") return generate();
  expect(["aa", "diagnostic"]).toContain(mode);
  await measure();
});
