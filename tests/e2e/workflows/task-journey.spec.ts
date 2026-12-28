import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { openAgentHistory } from "../helpers/homecli-tools.js";
import { calendarTrigger, chooseLaterOccurrence, expectDate, fillDate } from "../helpers/date-fields.js";
import {
  _electron as electron,
  chromium,
  expect,
  test,
  type Browser,
  type ElectronApplication,
  type Page,
  type Route,
} from "@playwright/test";
import { execFile, execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type {
  CapabilityResult,
  Occurrence,
  PlanDraft,
  TaskFolderWriteResult,
  TaskRunSummary,
  ExecutionReceipt,
  ExecutionReceiptAck,
  TaskDto,
  TaskHistorySelection,
  TaskMcpTool,
  McpCatalogView,
  McpSource,
  TasksReceiptConsumption,
  TaskDispatchSummary,
} from "../../../packages/contracts/src/index.js";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  PlanDetailSchema,
  PlanPreviewSchema,
  PlanListPageSchema,
  PlanMutationResultSchema,
  TASK_AUTOMATION_ACTIONS,
} from "../../../packages/contracts/src/index.js";
import { initializeMcp, mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { localUpstream } from "../../../plugins/mcp/test/fixtures/mcp-upstream.js";
import { patchFrontmatter } from "../../../packages/vault/src/semantic/frontmatter.js";
import { machineId } from "../../../packages/vault/src/vault-metadata.js";
import type { AgentSettingsFile } from "../../../plugins/homecli/src/shared/settings.js";
import { leaves, type WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";
import {
  huhuMcpStep,
  huhuMcpTools,
  startCodexResponsesFixture,
} from "../../../plugins/homecli/test/fixtures/codex-responses.js";
import type { TaskAutomationReceiptView } from "../../../plugins/tasks/src/engine/automation-runs.js";
import type { TaskDispatchView } from "../../../plugins/tasks/src/engine/dispatch-store.js";
import type { TaskQuestionView } from "../../../plugins/tasks/src/engine/receipt-inbox.js";
import {
  candidateHostHc,
  candidatePackage,
  candidateEnvironment,
  confirmCandidate,
  disposeCandidate,
} from "../helpers/candidate-package.js";
import {
  candidateCoreEndpoint,
  openCandidateDesktop,
  stopCandidateCore,
  withFixtureCleanup,
  withFixtureDeadline,
} from "../helpers/candidate-desktop.js";
import { createPersistentCodexSource, readCodexSource } from "../helpers/codex-persistent-source.js";
import { openApp, openOwnedApp, rmTree, withPluginChoices } from "../helpers/launch.js";
import { caller, pauseDefaultTaskScan, withTaskCodex, type Call } from "../helpers/task-codex.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";

test.afterAll(disposeCandidate);

function schedule(secondsFromNow: number) {
  const at = new Date(Math.ceil((Date.now() + secondsFromNow * 1_000) / 1_000) * 1_000);
  const cron = `${at.getUTCSeconds()} ${at.getUTCMinutes()} ${at.getUTCHours()} * * *`;
  return { at, trigger: { preset: "custom", cron } };
}

async function createTaskScan(call: Call, tags: string, trigger: PlanDraft["trigger"]) {
  const { plans } = PlanListPageSchema.parse(
    await call("automations.plans.list", {
      actionId: TASK_AUTOMATION_ACTIONS.scan,
      managementKind: "builtin",
      limit: 2,
    }),
  );
  expect(plans).toHaveLength(1);
  const draft: PlanDraft = {
    actionId: TASK_AUTOMATION_ACTIONS.scan,
    target: plans[0]!.target,
    params: { tags, maxConcurrent: 1 },
    trigger,
    intent: "enabled",
  };
  return { plan: await createUserPlan(call, draft), draft };
}

async function createUserPlan(call: Call, draft: PlanDraft) {
  const result = PlanMutationResultSchema.parse(
    await call("automations.plans.createUser", { ...draft, intentId: randomUUID() }),
  );
  if (result.outcome !== "completed") throw new Error("未能建立计划：" + JSON.stringify(result));
  return result.plan;
}

async function scanHistory(call: Call, planId: string) {
  return (await call<{ occurrences: Occurrence[] }>("automations.plans.history", { planId, limit: 20 })).occurrences;
}

async function listDispatches(call: Call, taskId: string) {
  return call<TaskDispatchView[]>("tasks.dispatch.list", { taskId });
}

async function openTask(page: Page, title: string) {
  const rail = page.getByRole("navigation", { name: "功能图标栏", exact: true });
  if (await rail.isVisible()) {
    await rail.getByRole("button", { name: "任务", exact: true }).click();
  } else {
    await openModuleFromDrawer(page, "任务");
  }
  await expect(page.getByTestId("tasks-module")).toBeVisible();
  const detail = page
    .getByTestId("task-detail")
    .and(page.getByRole("region", { name: `任务详情 ${title}`, exact: true }));
  // Clicking the selected task again closes its detail, and a restarted workbench restores the detail it had open.
  if (!(await detail.isVisible())) await page.getByRole("button", { name: `打开任务 ${title}`, exact: true }).click();
  await expect(detail).toBeVisible();
  return detail;
}

async function openRun(page: Page, title: string) {
  const detail = page
    .getByTestId("task-detail")
    .and(page.getByRole("region", { name: `任务详情 ${title}`, exact: true }));
  // Clicking the selected task again closes its detail.
  if (!(await detail.isVisible())) await openTask(page, title);
  await expect(detail).toBeVisible();
  const run = detail.getByTestId("managed-task-run");
  await expect(run).toHaveCount(1);
  const expand = run.getByRole("button", { name: "展开结果", exact: true });
  if (await expand.isVisible()) await expand.click();
  return run;
}

test("临时目录不注册为常用空间", async () => {
  const desktop = await openApp({}, withPluginChoices({ tasks: true, homecli: true }));
  try {
    const { page, app, vault } = desktop;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = caller(page);
    const list = () => call<{ id: string; root: string }[]>("homecli.workspaces.local.list");
    const before = await list();
    const known = before[0]!;
    const root = path.join(vault, "temporary-task-directory");
    await mkdir(root);
    await writeFile(path.join(root, "keep.txt"), "keep");
    await app.evaluate(
      ({ dialog }, paths) => {
        dialog.showOpenDialog = async () => {
          const next = paths.shift();
          return { canceled: !next, filePaths: next ? [next] : [] };
        };
      },
      ["", root, known.root],
    );
    const task = await call<TaskDto>("tasks.create", {
      type: "agent",
      title: "目录授权核对",
      body: "仅核对配置",
      execution: { spaceId: known.id, provider: "codex", target: { mode: "new" } },
    });
    const read = () => call<TaskDto>("tasks.read", { id: task.id });
    const detail = await openTask(page, task.title);
    const picker = detail.getByTestId("task-pick-dir");
    await picker.click();
    await expect(picker).toBeEnabled();
    expect((await read()).version).toBe(task.version);
    await picker.click();
    await expect.poll(async () => (await read()).execution?.spaceId).toMatch(/^space-task/);
    const spaceId = (await read()).execution!.spaceId!;
    expect(await list()).toEqual(before);
    await page.reload();
    await openTask(page, task.title);
    await expect(detail.getByText("临时目录仅本任务", { exact: false })).toBeVisible();
    await expect(detail.locator("option:checked").filter({ hasText: "临时目录" })).toContainText(
      "temporary-task-directory",
    );
    await picker.click();
    await expect.poll(async () => (await read()).execution?.spaceId).toBe(known.id);
    await expect(call("tasks.dispatch.directory", { taskId: task.id, spaceId })).rejects.toThrow();
    expect(await list()).toEqual(before);
    expect(await readFile(path.join(root, "keep.txt"), "utf8")).toBe("keep");
  } finally {
    await desktop.close();
  }
});

test("T7.2 AU13 Linux 定时与手动运行共享 Tasks 派遣，待处理可定位受阻子运行", async ({ browserName }, testInfo) => {
  void browserName; // Electron tests still require Playwright’s fixture parameter.
  await withTaskCodex(
    async () => ({ error: "受阻派遣不能提交模型请求" }),
    async ({ desktop: { page, vault }, call, responses }) => {
      const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
      const { settings } = await call<{ settings: AgentSettingsFile }>("homecli.runtime.settings.get");
      // The scanner can find the installed CLI. Custom arguments invalidate its controlled launch at dispatch time.
      await call("homecli.runtime.settings.update", {
        ...settings,
        expectedRevision: settings.revision,
        agents: { ...settings.agents, codex: { ...settings.agents["codex"], args: ["--help"] } },
      });
      expect(await call("tasks.dispatch.targets", { spaceId: space!.id })).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            mode: "new",
            provider: "codex",
            available: false,
            reason: "controlled_configuration_unavailable",
          }),
        ]),
      );
      await call("settings.update", { patch: { dateTime: { zone: "UTC" } } });
      const { at } = schedule(18);
      const availableAt = new Date(at.getTime() - 2_000).toISOString();
      const task = await call<TaskDto>("tasks.create", {
        title: "后台派遣的原任务",
        body: "受理后核验受控启动条件。",
        type: "agent",
        tags: ["journey"],
        availableAt,
        execution: { spaceId: space!.id, provider: "codex", target: { mode: "new" } },
      });
      const missing = await call<TaskDto>("tasks.create", {
        title: "原会话不存在的任务",
        body: "只允许通过指定的已有会话派遣。",
        type: "agent",
        tags: ["journey"],
        availableAt,
        execution: { spaceId: space!.id, target: { mode: "existing", sessionId: "fixture-closed-session" } },
      });
      const { plan, draft } = await createTaskScan(call, "journey", { kind: "once", at: at.toISOString() });
      const manualIntent = { planId: plan.planId, expectedRevision: plan.revision, intentId: randomUUID() };
      expect(Date.now()).toBeLessThan(Date.parse(availableAt));
      const early = PlanMutationResultSchema.parse(await call("automations.plans.runNow", manualIntent));
      if (early.outcome !== "admitted") throw new Error("提前手动运行未受理：" + JSON.stringify(early));
      const receipt = (operationRef: string) =>
        call<ReturnType<typeof TaskAutomationReceiptView.parse> | null>("tasks.automation.receipt", { operationRef });
      await expect.poll(() => receipt(early.occurrence.operationRef)).toMatchObject({ pending: false, executions: [] });
      expect(await listDispatches(call, task.id)).toEqual([]);
      expect(await listDispatches(call, missing.id)).toEqual([]);
      expect(await call("automations.plans.runNow", manualIntent)).toEqual(early);

      const scheduledOccurrence = async () =>
        (await scanHistory(call, plan.planId)).find(
          ({ timing }) => timing.trigger === "scheduled" && timing.scheduledFor === at.toISOString(),
        );
      await expect.poll(scheduledOccurrence, { timeout: 30_000 }).toMatchObject({ state: "failed" });
      const scheduled = (await scheduledOccurrence())!;
      const dispatches = await listDispatches(call, task.id);
      expect(dispatches).toHaveLength(1);
      const dispatch = dispatches[0]!;
      expect(await receipt(scheduled.operationRef)).toMatchObject({
        executions: [{ receipt: { taskId: task.id, dispatchId: dispatch.dispatchId, runId: dispatch.runId } }],
        skipped: [{ taskId: missing.id, reason: "session-unavailable" }],
      });
      expect(await call("automations.plans.preview", draft)).toMatchObject({
        details: {
          skipped: expect.arrayContaining([
            expect.objectContaining({
              title: missing.title,
              reason: "session-unavailable",
              detail: "session_unavailable",
            }),
          ]),
        },
      });
      expect(await listDispatches(call, missing.id)).toEqual([]);
      await expect
        .poll(() => listDispatches(call, task.id), { timeout: 12_000 })
        .toMatchObject([
          {
            runId: dispatch.runId,
            state: "blocked",
            reason: "target_unsupported",
            detail: "请检查受控运行配置、启动参数和环境。",
          },
        ]);
      const detail = await openTask(page, task.title);
      const managed = detail.getByTestId("managed-task-run");
      await expect(managed).toHaveAttribute("data-run-id", dispatch.runId);
      await expect(managed).toContainText("此 Agent 或会话目标不支持受控派遣");
      expect(await call("homecli.sessions.list", { spaceId: space!.id })).toEqual([]);
      expect(responses.requests).toHaveLength(0);
      expect(await readdir(vault)).not.toContain("Task Runs");
      await detail.getByTestId("task-status").click();
      await expect
        .poll(async () => (await call<TaskDto>("tasks.read", { id: task.id })).status, { timeout: 10_000 })
        .toBe("completed");
      await page.getByRole("button", { name: "自动化", exact: true }).first().click();
      await page
        .getByRole("navigation", { name: "自动化导航" })
        .getByRole("button", { name: "触发记录", exact: true })
        .click();
      const attention = page
        .getByRole("table", { name: "触发记录", exact: true })
        .locator(`tr[data-occurrence-id="${scheduled.occurrenceId}"]`);
      await expect(attention).toContainText("按排期触发");
      await expect(attention).toContainText("失败");
      await attention.hover();
      await attention.getByRole("button", { name: /^查看触发记录/ }).click();
      const occurrenceDetail = page.getByTestId("occurrence-detail");
      await expect(occurrenceDetail).toHaveAttribute("data-operation-ref", scheduled.operationRef);
      await occurrenceDetail.getByRole("button", { name: "查看任务 " + task.title }).click();
      await expect(managed).toHaveAttribute("data-run-id", dispatch.runId);
      await expect(managed).toContainText("此 Agent 或会话目标不支持受控派遣");
      await testInfo.attach("dispatch-identities", {
        body: JSON.stringify({
          occurrenceId: scheduled.occurrenceId,
          taskId: task.id,
          missingTaskId: missing.id,
          dispatch,
        }),
        contentType: "application/json",
      });
    },
    { requireProvider: true },
  );
});

test("完成与重开独立于 Agent 回执", async ({ browserName }) => {
  void browserName;
  test.setTimeout(120_000);
  const binary = process.env["HUHU_CODEX_DISPATCH_BIN"];
  test.skip(process.platform !== "linux" || !binary, "需要 Linux 上受控派遣白名单中的固定 Codex 二进制。");
  const provider = await realpath(binary!);
  const home = await realpath(await mkdtemp(path.join(tmpdir(), "huhu-task-terminal-")));
  const failure = "Huhu isolated provider failure";
  const finish = holdFixture();
  const responses = await startCodexResponsesFixture({
    step: async () => {
      await finish.promise;
      return { error: failure };
    },
  });
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    await writeFile(path.join(home, "config.toml"), responses.config, { mode: 0o600 });
    desktop = await openApp(
      { HUHU_CODEX_DISPATCH_HOME: home, HUHU_CODEX_DISPATCH_BIN: provider },
      withPluginChoices({ homecli: true }),
    );
    const { page } = desktop;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = caller(page);
    await pauseDefaultTaskScan(call);
    const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
    const { settings } = await call<{ settings: AgentSettingsFile }>("homecli.runtime.settings.get");
    await call("homecli.runtime.settings.update", {
      ...settings,
      expectedRevision: settings.revision,
      agents: {
        ...settings.agents,
        codex: { ...settings.agents["codex"], command: provider, env: { CODEX_HOME: home } },
      },
    });
    const task = await call<TaskDto>("tasks.create", {
      title: "保留失败轮次的任务",
      body: "Run one isolated turn.",
      type: "agent",
      execution: { spaceId: space!.id, provider: "codex" },
    });
    const detail = await openTask(page, task.title);
    await detail.getByRole("button", { name: "立即派遣", exact: true }).click();
    await expect.poll(() => listDispatches(call, task.id), { timeout: 20_000 }).toHaveLength(1);
    const [run] = await listDispatches(call, task.id);
    const read = () => call<TaskDto>("tasks.read", { id: task.id });
    const summarize = ({ inputRevision, inputHash }: TaskDto) =>
      call<TaskDispatchSummary[]>("tasks.dispatch.summaries", {
        inputs: [{ taskId: task.id, inputRevision, inputHash }],
      });
    await expect
      .poll(() => summarize(task), { timeout: 30_000 })
      .toMatchObject([{ state: "dispatched", occupied: true }]);
    const before = await read();
    expect(before).toMatchObject({ status: "open", completedAt: null });

    const completion = detail.getByTestId("task-status");
    await completion.click();
    await expect(completion).toHaveAttribute("data-status", "completed");
    await expect
      .poll(read, { timeout: 10_000 })
      .toMatchObject({ status: "completed", completedAt: expect.any(String) });
    await completion.click();
    await expect.poll(read).toMatchObject({ status: "open", completedAt: null, inputRevision: before.inputRevision });
    expect(await summarize(await read())).toMatchObject([{ state: "dispatched", occupied: true }]);
    expect(await listDispatches(call, task.id)).toMatchObject([{ runId: run!.runId }]);

    await completion.click();
    await expect
      .poll(read, { timeout: 10_000 })
      .toMatchObject({ status: "completed", completedAt: expect.any(String) });
    const completedAt = (await read()).completedAt;
    finish.resolve();
    await expect
      .poll(() => call("tasks.runs", { id: task.id }), { timeout: 45_000 })
      .toMatchObject([{ id: run!.runId, state: "failed", finishedAt: expect.any(String) }]);
    const managed = detail.getByTestId("managed-task-run");
    const expand = managed.getByRole("button", { name: "展开结果" });
    if (await expand.isVisible()) await expand.click();
    await expect(managed.getByTestId("managed-run-result")).toContainText(failure);
    expect(await read()).toMatchObject({ status: "completed", completedAt });
    await completion.click();
    await expect
      .poll(read)
      .toMatchObject({ status: "open", completedAt: null, inputRevision: before.inputRevision + 1 });
    expect(await summarize(await read())).toMatchObject([{ state: "unsubmitted", occupied: false }]);
    expect(await listDispatches(call, task.id)).toMatchObject([{ runId: run!.runId }]);
    expect(responses.requests).toHaveLength(1);
  } finally {
    finish.resolve();
    await withFixtureCleanup(async () => {}, [
      ["关闭桌面", () => desktop?.close()],
      ["停止本地模型夹具", () => responses.close()],
      ["清理受控资料目录", () => rmTree(home)],
    ]);
  }
});

test("C01 任务编辑器直接恢复所选的 Codex 持久历史并完成原生问答（TW3 Engine 重开与 Web） · 两个获邀页面共用设备名额与原生等待", async ({
  browserName,
}, testInfo) => {
  void browserName;
  test.setTimeout(180_000);
  const binary = process.env["HUHU_CODEX_DISPATCH_BIN"];
  test.skip(process.platform !== "linux" || !binary, "需要 Linux 上受控派遣白名单中的固定 Codex 二进制。");
  const provider = await realpath(binary!);
  const fingerprint = createHash("sha256");
  for await (const chunk of createReadStream(provider)) fingerprint.update(chunk);
  expect(fingerprint.digest("hex")).toBe("880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971");
  const privateHome = await realpath(await mkdtemp(path.join(tmpdir(), "huhu-task-history-")));
  const runtime = await realpath(await mkdtemp(path.join(tmpdir(), "huhu-c01-")));
  const coreBin = process.env["HUHU_HOMECLI_HC_BIN"] ?? "";
  const responses = await startCodexResponsesFixture({
    seedReplies: ["SOURCE-A-RESULT", "SOURCE-B-RESULT"],
    result: "RESUME-B-RESULT",
  });
  const titleA = "OLDER-HISTORY-A";
  const titleB = "SELECTED-HISTORY-B";
  const taskMarker = "RESUME-B-INPUT";
  const fileIdentity = async (file: string) => {
    const stat = await lstat(file, { bigint: true });
    expect(stat.isFile()).toBe(true);
    return { device: String(stat.dev), inode: String(stat.ino), birthTime: String(stat.birthtimeNs) };
  };
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  let browser: Browser | undefined;
  await withFixtureCleanup(async () => {
    await writeFile(path.join(privateHome, "config.toml"), responses.config, { mode: 0o600 });
    const configHome = path.join(runtime, "config");
    await mkdir(path.join(configHome, "huhu"), { recursive: true });
    await writeFile(path.join(configHome, "huhu", "dispatch-limits.json"), JSON.stringify({ active: 1, retained: 2 }));
    desktop = await openApp(
      {
        HUHU_CODEX_DISPATCH_HOME: privateHome,
        HUHU_CODEX_DISPATCH_BIN: provider,
        HUHU_HOMECLI_HC_BIN: coreBin,
        XDG_RUNTIME_DIR: runtime,
        XDG_CONFIG_HOME: configHome,
      },
      withPluginChoices({ homecli: true }),
      process.env["HUHU_C01_DESKTOP_APP"],
    );
    const { app, page } = desktop;
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(960, 600));
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = caller(page);
    await pauseDefaultTaskScan(call);
    const [space] = await call<{ id: string; root: string }[]>("homecli.workspaces.local.list");
    const { settings } = await call<{ settings: AgentSettingsFile }>("homecli.runtime.settings.get");
    await call("homecli.runtime.settings.update", {
      ...settings,
      expectedRevision: settings.revision,
      agents: {
        ...settings.agents,
        codex: { ...settings.agents["codex"], command: provider, env: { CODEX_HOME: privateHome } },
      },
    });
    const cwd = path.join(space!.root, "original-workdir");
    await mkdir(cwd);
    const profile = { binary: provider, home: privateHome, cwd };
    // These calls resolve only after each real provider process has exited.
    const a = await createPersistentCodexSource(profile, titleA);
    const b = await createPersistentCodexSource(profile, titleB);
    expect(a.id).not.toBe(b.id);
    expect(a.file).not.toBe(b.file);
    const oldA = await readFile(a.file, "utf8");
    const oldB = await readFile(b.file, "utf8");
    const identityB = await fileIdentity(b.file);
    expect(oldA).toContain("SOURCE-A-RESULT");
    expect(oldB).toContain("SOURCE-B-RESULT");
    const sourceRequests = responses.requests.slice();
    expect(sourceRequests).toHaveLength(2);
    expect(
      sourceRequests.map(({ input }) => [titleA, titleB].filter((marker) => JSON.stringify(input).includes(marker))),
    ).toEqual([[titleA], [titleB]]);

    const previousEndpoint = await page.evaluate(async () => (await window.huhuHost.engine()).baseUrl);
    await withFixtureDeadline(22_000, () => page.evaluate(() => window.huhuHost.vault.close()));
    expect(await page.evaluate(() => window.huhuHost.vault.state())).toMatchObject({ path: null });
    await expect
      .poll(() =>
        fetch(`${previousEndpoint}/healthz`, { signal: AbortSignal.timeout(1000) }).then(
          () => true,
          () => false,
        ),
      )
      .toBe(false);
    expect(
      await withFixtureDeadline(25_000, () =>
        page.evaluate((vault) => window.huhuHost.vault.open(vault), desktop!.vault),
      ),
    ).toMatchObject({ ok: true });
    await page.reload({ timeout: 20_000 });
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    expect(await call("homecli.sessions.list", { spaceId: space!.id })).toEqual([]);
    expect(responses.requests).toHaveLength(sourceRequests.length);

    const targets = () =>
      call<
        {
          mode: string;
          nativeSessionId?: string;
          history?: TaskHistorySelection;
          available: boolean;
          reason?: string;
        }[]
      >("tasks.dispatch.targets", { spaceId: space!.id });
    const sourceA = (await targets()).find((entry) => entry.mode === "resume" && entry.nativeSessionId === a.id);
    expect(sourceA).toMatchObject({ available: true, history: { historyRevision: expect.any(String) } });

    await page.getByRole("button", { name: "任务", exact: true }).first().click();
    await page.getByTestId("task-new").click();
    const editor = page.getByTestId("task-editor");
    const title = "从运行历史 B 派遣";
    await editor.getByLabel("任务名称").fill(title);
    await editor
      .getByTestId("task-body")
      .locator(".ProseMirror")
      .fill(`Ask the fixture question for ${taskMarker} and report the result.`);
    await editor.getByTestId("task-type").selectOption("agent");
    await editor.getByRole("combobox", { name: "工作目录（Space）" }).selectOption(space!.id);
    const select = editor.getByRole("combobox", { name: "会话目标" });
    const selected = select.locator("option").filter({ hasText: "SELECTED-HISTORY-B" });
    await expect(select.locator("option").filter({ hasText: "OLDER-HISTORY-A" })).toBeEnabled();
    await expect(selected).toBeEnabled();
    await select.selectOption((await selected.getAttribute("value")) ?? "");
    await editor.getByTestId("task-save").click();
    await expect(editor).toBeHidden();
    const tasks = await call<TaskDto[]>("tasks.list", { category: "all" });
    const task = tasks.find((row) => row.title === title)!;
    expect(task.execution).toMatchObject({
      provider: "codex",
      spaceId: space!.id,
      target: { mode: "resume", nativeSessionId: b.id, history: { spaceId: space!.id } },
    });
    const detail = page
      .getByRole("tabpanel", { name: "任务", exact: true })
      .getByRole("region", { name: `任务详情 ${title}`, exact: true });
    await expect(detail).toBeVisible();
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    const changedA = oldA + "\n";
    await writeFile(a.file, changedA);
    await expect(
      call("tasks.create", {
        title: "过期物理历史选择",
        body: "This must not start a turn.",
        type: "agent",
        execution: {
          spaceId: space!.id,
          provider: "codex",
          target: { mode: "resume", nativeSessionId: a.id, history: sourceA!.history },
        },
      }),
    ).rejects.toThrow("INVALID_INPUT");
    expect(await call("homecli.sessions.list", { spaceId: space!.id })).toEqual([]);
    expect(responses.requests).toHaveLength(sourceRequests.length);

    // Add newer rollouts outside the frozen target's Space after its selection.
    const other = path.join(privateHome, "other-workdir");
    const unrelated = path.join(privateHome, "sessions", "2099", "01", "01");
    await mkdir(other);
    await mkdir(unrelated, { recursive: true });
    for (let i = 0; i < 2001; i++) {
      const id = randomUUID();
      await writeFile(
        path.join(unrelated, `rollout-2099-01-01T00-00-00-${id}.jsonl`),
        JSON.stringify({ type: "session_meta", payload: { id, cwd: other } }) + "\n",
      );
    }
    const [submitted] = await Promise.all([
      page.waitForRequest(
        (request) =>
          request.method() === "POST" &&
          request.url().endsWith("/api/v1/call") &&
          request.postDataJSON()?.capability === "tasks.dispatch",
      ),
      detail.getByRole("button", { name: "立即派遣", exact: true }).click(),
    ]);
    const questions = () =>
      call<ReturnType<typeof TaskQuestionView.parse>[]>("tasks.questions.list", { taskId: task.id });
    await expect.poll(questions, { timeout: 45_000 }).toMatchObject([{ mode: "native_deferred", status: "awaiting" }]);
    const [run] = await listDispatches(call, task.id);
    const sessions = await call<{ id: string; nativeSessionId: string; cwd: string }[]>("homecli.sessions.list", {
      spaceId: space!.id,
    });
    expect(sessions).toHaveLength(1);
    const [session] = sessions;
    expect(session).toMatchObject({ id: run!.session!.id, nativeSessionId: b.id, cwd });
    await expect
      .poll(async () => (await targets()).find((entry) => entry.mode === "resume" && entry.nativeSessionId === b.id))
      .toMatchObject({ available: false, reason: "input_owned" });
    expect(await questions()).toMatchObject([{ runId: run!.runId, sessionId: session!.id, status: "awaiting" }]);
    await withFixtureDeadline(22_000, () => page.evaluate(() => window.huhuHost.vault.close()));
    expect(
      await withFixtureDeadline(25_000, () =>
        page.evaluate((vault) => window.huhuHost.vault.open(vault), desktop!.vault),
      ),
    ).toMatchObject({ ok: true });
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await expect
      .poll(questions, { timeout: 25_000 })
      .toMatchObject([{ runId: run!.runId, sessionId: session!.id, status: "awaiting" }]);
    await expect
      .poll(async () => (await targets()).find((entry) => entry.mode === "resume" && entry.nativeSessionId === b.id))
      .toMatchObject({ available: false, reason: "input_owned" });
    // The active provider has appended to the file. Replaying the accepted dispatch still returns the original run.
    expect(await call("tasks.dispatch", submitted.postDataJSON().input)).toMatchObject({
      dispatchId: run!.dispatchId,
      runId: run!.runId,
    });
    expect(await listDispatches(call, task.id)).toHaveLength(1);
    expect(responses.requests).toHaveLength(sourceRequests.length + 1);
    const [question] = await questions();
    await call("tasks.comments.add", { taskId: task.id, body: "Circle" });
    await expect(
      call("tasks.reply", {
        taskId: task.id,
        runId: run!.runId,
        sessionId: session!.id,
        requestId: question!.requestId,
        requestVersion: question!.requestVersion + 1,
        replyId: randomUUID(),
        answer: "Circle",
      }),
    ).rejects.toThrow("VERSION_CONFLICT");
    expect(responses.requests).toHaveLength(sourceRequests.length + 1);
    const listener = await startLocalHost(page);
    const access = await createWebAccess(page, listener, "任务工作区");
    const peerAccess = await createWebAccess(page, listener, "任务工作区同伴");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1280, height: 950 } });
    const peer = await browser.newPage({ viewport: { width: 800, height: 700 } });
    await connectWebWorkbench(web, access.link);
    await connectWebWorkbench(peer, peerAccess.link);
    const managed = await openRun(web, title);
    const peerRun = await openRun(peer, title);
    const queued = await call<TaskDto>("tasks.create", {
      title: "等待同一原会话的任务",
      body: "This input should stay queued.",
      type: "agent",
      execution: { spaceId: space!.id, target: { mode: "existing", sessionId: session!.id } },
    });
    const queuedDispatch = await call<TaskDispatchView>("tasks.dispatch", {
      taskId: queued.id,
      dispatchId: randomUUID(),
      expectedVersion: queued.version,
      inputRevision: queued.inputRevision,
      inputHash: queued.inputHash,
    });
    await expect.poll(() => listDispatches(call, queued.id)).toMatchObject([{ reason: "waiting_resource" }]);
    await openTask(page, title);
    for (const viewer of [page, web, peer]) {
      await expect(viewer.getByTestId("task-detail").getByRole("region", { name: "本机派遣资源" })).toHaveCount(0);
      await viewer.getByRole("button", { name: "在健康中心查看派遣容量" }).click();
      const resources = viewer.getByTestId("health-module").getByRole("region", { name: "本机派遣资源" });
      const value = (label: string) =>
        resources
          .locator("dl > div")
          .filter({ has: viewer.getByText(label, { exact: true }) })
          .locator("dd");
      await expect(value("本机活动名额")).toHaveText("0 / 1");
      await expect(value("本机保留名额")).toHaveText("1 / 2");
      await expect(value("排队积压")).toHaveText("1");
      await expect(value("最早排队").locator("time")).toHaveAttribute("datetime", queuedDispatch.acceptedAt);
      await expect(value("等待原生回答")).toHaveText("1");
      await expect(value("最早等待原生回答").locator("time")).toBeVisible();
    }
    const desktopResources = page.getByTestId("health-module").getByRole("region", { name: "本机派遣资源" });
    const refreshResources = desktopResources.getByRole("button", { name: "刷新资源" });
    await refreshResources.click();
    await expect(refreshResources).toBeFocused();
    await expect(refreshResources).toHaveAttribute("aria-disabled", "false");
    await Promise.all([
      page.waitForRequest(
        (request) =>
          request.url().endsWith("/api/v1/call") && request.postDataJSON()?.capability === "tasks.dispatch.resources",
      ),
      refreshResources.press("Enter"),
    ]);
    expect(await desktopResources.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    expect(responses.requests).toHaveLength(sourceRequests.length + 1);
    await call("tasks.dispatch.cancel", { taskId: queued.id, dispatchId: queuedDispatch.dispatchId });
    await expect.poll(() => listDispatches(call, queued.id)).toMatchObject([{ state: "cancelled" }]);
    for (const viewer of [page, web, peer]) await openRun(viewer, title);
    await managed.getByRole("radio", { name: "Circle" }).check();
    await managed.getByRole("button", { name: "发送回答" }).click();
    await expect
      .poll(
        async () =>
          (await call<TaskDto>("tasks.read", { id: task.id })).comments.filter(({ event }) => event === "result"),
        { timeout: 45_000 },
      )
      .toMatchObject([{ run: run!.runId, session: session!.id, body: responses.result }]);
    expect(
      (await call<TaskDto>("tasks.read", { id: task.id })).comments.filter(({ event }) => event === "answer"),
    ).toMatchObject([
      {
        source: "human",
        author: "Web",
        run: run!.runId,
        session: session!.id,
        ask: question!.requestId,
        body: "Circle",
      },
    ]);
    await expect(peerRun.getByText("已送达", { exact: true })).toBeVisible();
    await expect(managed.getByText("已送达", { exact: true })).toBeVisible();
    await peer.reload();
    const reopenedRun = await openRun(peer, title);
    await expect(reopenedRun.getByTestId("task-run-question").getByText("已送达", { exact: true })).toBeVisible();
    const taskRequests = responses.requests.slice(sourceRequests.length);
    expect(taskRequests).toHaveLength(2);
    expect(JSON.stringify(taskRequests[0]!.input)).toContain(taskMarker);
    expect(JSON.stringify(taskRequests[0]!.input)).toContain(titleB);
    expect(JSON.stringify(taskRequests.map(({ input }) => input))).not.toContain(titleA);
    const answers = taskRequests.flatMap(({ input }) =>
      input.filter(({ type, call_id }) => type === "function_call_output" && call_id === responses.callId),
    );
    expect(answers).toHaveLength(1);
    expect(JSON.stringify(answers[0]!.output)).toContain("Circle");
    expect(await readFile(a.file, "utf8")).toBe(changedA);
    expect(await fileIdentity(b.file)).toEqual(identityB);
    const appended = await readFile(b.file, "utf8");
    expect(appended.startsWith(oldB)).toBe(true);
    expect(appended.slice(oldB.length)).toContain(taskMarker);
    const after = await readCodexSource(profile, b.id);
    expect(after).toMatchObject({ id: b.id, cwd });
    expect(after.path).toBeTruthy();
    expect(await realpath(after.path!)).toBe(b.file);
    expect(after.turns).toHaveLength(2);
    expect(after.turns[0]).toMatchObject({ id: b.turnId, status: "completed" });
    expect(after.turns[1]).toMatchObject({ status: "completed" });
    expect(after.turns[1]!.id).not.toBe(b.turnId);
    expect(responses.requests).toHaveLength(4);
    await testInfo.attach("original-rollout-binding", {
      body: JSON.stringify({
        taskId: task.id,
        runId: run!.runId,
        sessionId: session!.id,
        cwd,
        sources: { a, b },
        identityB,
        resumedTurn: after.turns[1]!.id,
        sourceRequests: sourceRequests.length,
        taskRequests: taskRequests.length,
      }),
      contentType: "application/json",
    });
  }, [
    ["关闭独立浏览器", () => withFixtureDeadline(10_000, async () => browser?.close())],
    [
      "停止桌面引擎",
      () => withFixtureDeadline(22_000, async () => desktop?.page.evaluate(() => window.huhuHost.vault.close())),
    ],
    [
      "关闭桌面",
      async () => {
        if (!desktop) return;
        try {
          await withFixtureDeadline(12_000, desktop.close);
        } catch (error) {
          desktop.app.process().kill("SIGKILL");
          throw error;
        }
      },
    ],
    ["停止本地模型夹具", () => withFixtureDeadline(5_000, responses.close)],
    [
      "清理受控资料和运行目录",
      () => {
        rmTree(privateHome);
        rmTree(runtime);
      },
    ],
  ]);
});

test("TW6 历史消失后从所选摘要与产物显式开始新轮次", async () => {
  test.setTimeout(120_000);
  const binary = process.env["HUHU_CODEX_DISPATCH_BIN"];
  test.skip(process.platform !== "linux" || !binary, "需要 Linux 上受控派遣白名单中的固定 Codex 二进制。");
  const provider = await realpath(binary!);
  const home = await realpath(await mkdtemp(path.join(tmpdir(), "huhu-task-new-round-")));
  const responses = await startCodexResponsesFixture({ result: "NEW-ROUND-FINISHED" });
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  await withFixtureCleanup(async () => {
    await writeFile(path.join(home, "config.toml"), responses.config, { mode: 0o600 });
    desktop = await openApp(
      { HUHU_CODEX_DISPATCH_HOME: home, HUHU_CODEX_DISPATCH_BIN: provider },
      withPluginChoices({ homecli: true }),
    );
    const { app, page, vault } = desktop;
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(960, 600));
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = caller(page);
    await pauseDefaultTaskScan(call);
    const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
    const { settings } = await call<{ settings: AgentSettingsFile }>("homecli.runtime.settings.get");
    await call("homecli.runtime.settings.update", {
      ...settings,
      expectedRevision: settings.revision,
      agents: {
        ...settings.agents,
        codex: { ...settings.agents["codex"], command: provider, env: { CODEX_HOME: home } },
      },
    });
    const artifact = "Notes/新轮次产物.txt";
    const contents = "ARTIFACT-SELECTED";
    await mkdir(path.join(vault, "Notes"), { recursive: true });
    await writeFile(path.join(vault, artifact), contents);
    const task = await call<TaskDto>("tasks.create", {
      title: "原会话结束后明确续办",
      body: "Work on the fixture task.",
      type: "agent",
      execution: { spaceId: space!.id, provider: "codex" },
    });
    const detail = await openTask(page, task.title);
    const trigger = detail.getByRole("button", { name: "开始新一轮", exact: true });
    await detail.getByRole("button", { name: "立即派遣", exact: true }).click();
    const questions = () =>
      call<ReturnType<typeof TaskQuestionView.parse>[]>("tasks.questions.list", { taskId: task.id });
    await expect.poll(questions, { timeout: 45_000 }).toMatchObject([{ mode: "native_deferred", status: "awaiting" }]);
    const [old] = await listDispatches(call, task.id);
    await expect(trigger).toHaveCount(0);
    const originalRun = detail.getByTestId("managed-task-run");
    await originalRun.getByRole("button", { name: "展开结果" }).click();
    await originalRun.getByRole("button", { name: "停止本轮", exact: true }).click();
    await page.getByRole("button", { name: "确认停止本轮" }).click();
    const runs = () =>
      call<{ id: string; finishedAt: string | null; parentRunId?: string }[]>("tasks.runs", { id: task.id });
    await expect.poll(runs, { timeout: 30_000 }).toMatchObject([{ id: old!.runId, finishedAt: expect.any(String) }]);
    const closed = await questions();
    expect(closed).toMatchObject([{ runId: old!.runId, status: "closed" }]);
    expect(closed[0]).not.toHaveProperty("reply");
    await call("homecli.sessions.kill", { id: old!.session!.id });
    await expect
      .poll(async () =>
        (await call<{ id: string; state: string }[]>("homecli.sessions.list", { spaceId: space!.id })).some(
          ({ id, state }) => id === old!.session!.id && state !== "exited",
        ),
      )
      .toBe(false);
    const summary = "SUMMARY-SELECTED";
    const excluded = "SUMMARY-EXCLUDED";
    const { comment } = await call<{ comment: { id: string } }>("tasks.comments.add", {
      taskId: task.id,
      body: `${summary} [[${artifact}]]`,
    });
    await call("tasks.comments.add", { taskId: task.id, body: excluded });
    await originalRun.getByText("原请求已结束。").waitFor();
    await trigger.click();
    const round = page.getByRole("dialog", { name: "开始新一轮" });
    await expect(round.getByText("新轮次将使用新会话。原生问题保留原状态。")).toBeFocused();
    await round.press("Escape");
    await expect(round).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    const selected = round.getByRole("checkbox", { name: new RegExp(summary) });
    const product = round.getByRole("checkbox", { name: artifact, exact: true });
    await expect(product).toHaveCount(0);
    await selected.press("Space");
    await expect(selected).toBeChecked();
    await expect(selected).toBeFocused();
    await product.check();
    await expect(product).toBeChecked();
    await expect(round.getByRole("checkbox", { name: excluded })).not.toBeChecked();
    expect(await round.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    const [request] = await Promise.all([
      page.waitForRequest(
        (request) => request.url().endsWith("/api/v1/call") && request.postDataJSON()?.capability === "tasks.dispatch",
      ),
      round.getByRole("button", { name: "确认开始新一轮" }).press("Enter"),
    ]);
    expect(request.postDataJSON().input).toMatchObject({
      taskId: task.id,
      newRound: true,
      context: {
        messageIds: [comment.id],
        artifacts: [{ path: artifact, expectedVersion: expect.any(String) }],
      },
    });
    await expect(round).toBeHidden();
    await expect(detail.getByText("新轮次已受理。")).toBeVisible();
    await expect
      .poll(() => listDispatches(call, task.id), { timeout: 30_000 })
      .toContainEqual(
        expect.objectContaining({
          runId: expect.not.stringMatching(old!.runId),
          parentRunId: old!.runId,
          state: "running",
        }),
      );
    await expect.poll(() => responses.requests.length).toBe(2);
    const followUp = JSON.stringify(responses.requests[1]!.input);
    expect(followUp).toContain(summary);
    expect(followUp).toContain(contents);
    expect(followUp).not.toContain(excluded);
    expect(await questions()).toEqual(closed);
    const current = await call<TaskDto>("tasks.read", { id: task.id });
    expect(current).toMatchObject({ inputRevision: task.inputRevision, inputHash: task.inputHash });
    expect(current.comments.filter(({ event }) => event === "answer")).toEqual([]);
  }, [
    ["关闭桌面", () => desktop?.close()],
    ["停止模型回环夹具", () => responses.close()],
    ["清理独立模型资料", () => rmTree(home)],
  ]);
});

test("T4.1 与 T5.5 在工作台处理 DST 回拨与缺口、保留启用状态并预览三次新触发", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true, automations: true }));
  const dialog = page.getByRole("dialog", { name: "新建计划", exact: true });
  const pane = page.getByTestId("plan-pane");
  const discardDraft = async () => {
    const creating = await dialog.isVisible();
    const owner = creating ? dialog : pane;
    if (!(await owner.isVisible())) return;
    await owner.getByRole("button", { name: creating ? "关闭" : "关闭详情", exact: true }).click();
    const confirm = page.getByRole("dialog", { name: "放弃未保存的更改？", exact: true });
    await expect.poll(async () => (await confirm.isVisible()) || !(await owner.isVisible())).toBe(true);
    if (await confirm.isVisible()) {
      await confirm.getByRole("button", { name: "放弃更改", exact: true }).click();
      await expect(confirm).toBeHidden();
    }
    await expect(owner).toBeHidden();
  };
  await withFixtureCleanup(async () => {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = caller(page);
    await pauseDefaultTaskScan(call);
    await call("settings.update", { patch: { dateTime: { zone: "America/New_York" } } });
    // The backdoor caller bypasses the workbench cache invalidation, so reload to read the new zone.
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
    expect(await call("settings.get", {})).toMatchObject({ dateTime: { zone: "America/New_York" } });
    const task = await call<TaskDto>("tasks.create", {
      title: "回拨与截止",
      type: "agent",
      execution: { spaceId: space!.id, provider: "codex" },
      due: "2099-12-01",
    });
    const detail = await openTask(page, task.title);
    const editor = detail.getByTestId("task-detail-editor");
    const availableAt = editor.getByTestId("task-available-at");
    await fillDate(availableAt, "2026-03-08T02:30");
    await editor.getByTestId("detail-title").focus();
    await expect(editor.getByTestId("task-save-state")).toHaveText("待处理");
    await expect(editor.getByRole("alert")).toContainText("此时区没有这个时间");
    expect(await call("tasks.read", { id: task.id })).toMatchObject({ availableAt: null });
    await fillDate(availableAt, "2026-11-01T01:30");
    await expectDate(availableAt, "2026-11-01T01:30");
    expect(await call("tasks.read", { id: task.id })).toMatchObject({ availableAt: null });
    await calendarTrigger(availableAt).click();
    const calendar = page.getByRole("dialog", { name: "选择最早派遣时间" });
    await chooseLaterOccurrence(calendar);
    await expect(availableAt.getByText("该时刻出现两次 · 较晚", { exact: true })).toBeVisible();
    await expect(availableAt).not.toContainText(/America\/New_York|UTC[-+]/);
    const saveAvailableAt = async (expected: string | null) => {
      await expect
        .poll(() => call("tasks.read", { id: task.id }))
        .toMatchObject({ id: task.id, due: "2099-12-01", availableAt: expected });
      await expect(editor.getByTestId("task-save-state")).toHaveText("已保存");
    };
    const laterInstant = "2026-11-01T06:30:00.000Z";
    await saveAvailableAt(laterInstant);
    await availableAt.getByRole("button", { name: "清除最早派遣时间" }).click();
    await saveAvailableAt(null);

    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    await page.getByRole("button", { name: "新建计划", exact: true }).click();
    await dialog.getByRole("combobox", { name: "动作", exact: true }).selectOption(DOMAIN_AUTOMATION_ACTIONS.reminder);
    await dialog.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "高级 Cron" });
    await dialog.getByLabel("Cron 表达式").fill("0 9 * * *");
    const message = dialog.getByLabel("提醒文本", { exact: true });
    await message.fill("设置不可读时保留的草稿");
    await dialog.getByLabel("Cron 表达式").fill("0 0 1 1 *");
    await dialog.getByRole("combobox", { name: "保存后", exact: true }).selectOption("enabled");
    const save = dialog.getByRole("button", { name: "保存计划" });
    await dialog.getByRole("button", { name: "预览计划" }).click();
    await expect(save).toBeEnabled();
    const readSettings = async (route: Route) => {
      if (route.request().postDataJSON()?.capability === "settings.get") await route.abort();
      else await route.fallback();
    };
    const responseFor = (capability: string) =>
      page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/v1/call") &&
          response.request().method() === "POST" &&
          response.request().postDataJSON()?.capability === capability,
      );
    // The dialog presents vault-local times. Verify the zone on the response and each projected instant in the UI.
    const previewIn = async (zone: "Europe/London" | "Asia/Taipei", afterUpdate?: () => Promise<void>) => {
      const [response] = await Promise.all([
        responseFor("automations.plans.preview"),
        call("settings.update", { patch: { dateTime: { zone } } }).then(afterUpdate),
      ]);
      expect(response.request().postDataJSON().input.trigger).toEqual({ kind: "cron", expression: "0 0 1 1 *" });
      const preview = PlanPreviewSchema.parse((await response.json()).data);
      expect(preview.timeZone).toBe(zone);
      expect(preview.next).toHaveLength(3);
      await expect(message).toHaveValue("设置不可读时保留的草稿");
      await expect(dialog.getByRole("combobox", { name: "保存后", exact: true })).toHaveValue("enabled");
      const times = dialog.locator("ol time");
      await expect(times).toHaveCount(3);
      const london = zone === "Europe/London";
      const firstYear = Number(preview.next[0]!.slice(0, 4));
      for (const [index, instant] of preview.next.entries()) {
        const year = firstYear + index;
        expect(instant).toBe(london ? `${year}-01-01T00:00:00.000Z` : `${year}-12-31T16:00:00.000Z`);
        await expect(times.nth(index)).toBeVisible();
        await expect(times.nth(index)).toHaveAttribute("datetime", instant);
        await expect(times.nth(index)).toHaveText(`${london ? year : year + 1}年1月1日 00:00`);
      }
      await expect(save).toBeEnabled();
      return preview;
    };
    const endpoint = "**/api/v1/call";
    await page.route(endpoint, readSettings);
    await previewIn("Europe/London", async () => {
      await expect(dialog.getByRole("alert")).toContainText("无法读取工作台时区");
      await expect(save).toBeDisabled();
      await expect(message).toHaveValue("设置不可读时保留的草稿");
      await page.unroute(endpoint, readSettings);
      const [settings] = await Promise.all([
        responseFor("settings.get"),
        dialog.getByRole("button", { name: "重试", exact: true }).click(),
      ]);
      expect((await settings.json()).data.dateTime.zone).toBe("Europe/London");
      await expect(dialog.getByRole("alert")).toHaveCount(0);
    });
    const preview = await previewIn("Asia/Taipei");
    const reminderPlans = () =>
      call("automations.plans.list", {
        actionId: DOMAIN_AUTOMATION_ACTIONS.reminder,
        managementKind: "user",
        limit: 20,
      }).then((page) => PlanListPageSchema.parse(page).plans);
    expect(await reminderPlans()).toHaveLength(0);
    await save.click();
    await expect(dialog).toBeHidden();
    const [plan] = await reminderPlans();
    expect(plan).toMatchObject({ intent: "enabled", nextAt: preview.next[0] });
    const read = () =>
      call("automations.plans.read", { planId: plan!.planId }).then((result) => PlanDetailSchema.parse(result));
    const inspector = page.getByTestId("rule-detail");
    const text = inspector.getByLabel("提醒文本", { exact: true });
    await text.fill("启用后编辑");
    await inspector.getByRole("button", { name: "保存调整" }).click();
    await expect.poll(read).toMatchObject({
      intent: "enabled",
      nextAt: preview.next[0],
      policy: { fieldValues: { "params.text": { safeValue: "启用后编辑" } } },
    });
    const saved = await read();
    await text.fill("编辑器里的旧草稿");
    const concurrent = PlanMutationResultSchema.parse(
      await call("automations.plans.update", {
        planId: saved.planId,
        expectedRevision: saved.revision,
        intentId: randomUUID(),
        patch: { "params.text": "其他窗口已保存" },
      }),
    );
    if (concurrent.outcome !== "completed") throw new Error("另一窗口未能保存提醒");
    await expect(inspector.getByText("当前值：其他窗口已保存", { exact: true })).toBeVisible();
    await expect(inspector.getByText("本次修改：编辑器里的旧草稿", { exact: true })).toBeVisible();
    await expect(inspector.getByRole("button", { name: "保存调整" })).toBeDisabled();
    await inspector.getByRole("button", { name: "采用当前值" }).click();
    await expect(text).toHaveValue("其他窗口已保存");
    expect(await read()).toMatchObject({
      intent: "enabled",
      revision: concurrent.plan.revision,
      policy: { fieldValues: { "params.text": { safeValue: "其他窗口已保存" } } },
    });
    await pane.getByRole("button", { name: "关闭详情", exact: true }).click();
    await expect(pane).toBeHidden();
  }, [
    ["放弃本次计划草稿", discardDraft],
    ["关闭桌面", close],
  ]);
});

test("T7.2 候选安装包：后台到期、原生问题同会话继续、一次结果与人工完成", async ({ browserName }, testInfo) => {
  void browserName; // Electron tests still require Playwright’s fixture parameter.
  test.setTimeout(300_000);
  const packageArtifact = process.env["HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT"];
  const expectedSha = process.env["HUHU_TASK_JOURNEY_PACKAGE_SHA"];
  const provider = process.env["HUHU_CODEX_DISPATCH_BIN"];
  test.skip(
    process.env["HUHU_TASK_JOURNEY_ACCEPTANCE"] !== "1",
    "需 W8.3 候选包及 SHA、受控派遣白名单中的真实 Codex 构建，并显式设置 HUHU_TASK_JOURNEY_ACCEPTANCE=1。",
  );
  expect(packageArtifact).toBeTruthy();
  expect(expectedSha).toBeTruthy();
  expect(provider).toBeTruthy();
  const { executablePath, sha } = await candidatePackage();
  const coreExecutable = await candidateHostHc();
  if (!coreExecutable) throw new Error("候选验收需要官方 HC");
  const sandbox = await mkdtemp(path.join(tmpdir(), "huhu-task-journey-"));
  const vault = path.join(sandbox, "vault");
  const userData = path.join(sandbox, "desktop");
  const home = path.join(sandbox, "home");
  const providerHome = path.join(sandbox, "provider");
  const runtime = path.join(sandbox, "runtime");
  const gate = path.join(sandbox, "receipt-gate");
  const responses = await startCodexResponsesFixture({
    seedReply: "READY",
    result: "TASK-JOURNEY-RESULT You chose Circle.",
  });
  const env: Record<string, string> = {
    ...candidateEnvironment(),
    HUHU_HOMECLI_HC_BIN: coreExecutable,
    HUHU_VAULT: vault,
    HOME: home,
    USERPROFILE: home,
    XDG_RUNTIME_DIR: runtime,
    XDG_CONFIG_HOME: path.join(home, ".config"),
    XDG_STATE_HOME: path.join(home, ".state"),
    XDG_DATA_HOME: path.join(home, ".local", "share"),
    XDG_CACHE_HOME: path.join(home, ".cache"),
    CODEX_HOME: path.join(home, ".codex"),
    CLAUDE_CONFIG_DIR: path.join(home, ".claude"),
    PI_CODING_AGENT_DIR: path.join(home, ".pi"),
    PI_CODING_AGENT_SESSION_DIR: path.join(home, ".pi", "sessions"),
    HUHU_CODEX_DISPATCH_HOME: providerHome,
    HUHU_E2E_TASK_RECEIPT_ACK_GATE: gate,
  };
  try {
    for (const dir of [vault, userData, home, providerHome, runtime, gate]) await mkdir(dir, { mode: 0o700 });
    await writeFile(path.join(providerHome, "config.toml"), responses.config, { mode: 0o600 });
    seedPluginPreferences(vault, { homecli: true });
    const app = await electron.launch({ executablePath, args: ["--no-sandbox", `--user-data-dir=${userData}`], env });
    try {
      const page = await app.firstWindow();
      await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 25_000 });
      const candidateIdentity = await confirmCandidate(app, page);
      const call = caller(page);
      await pauseDefaultTaskScan(call);
      const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
      const seed = await call<TaskDto>("tasks.agent.create", {
        title: "原会话夹具",
        body: "Reply only with READY. Do not run tools.",
        execution: { spaceId: space!.id, provider: "codex" },
      });
      const seedDetail = await openTask(page, seed.title);
      await seedDetail.getByRole("button", { name: "立即派遣", exact: true }).click();
      await expect.poll(() => listDispatches(call, seed.id)).toHaveLength(1);
      const initial = (await listDispatches(call, seed.id))[0]!;
      await expect
        .poll(
          async () =>
            (await call<TaskDto>("tasks.read", { id: seed.id })).comments.some(
              ({ run, event }) => run === initial.runId && event === "result",
            ),
          { timeout: 40_000 },
        )
        .toBe(true);
      const [seedRun] = await listDispatches(call, seed.id);
      const session = seedRun!.session!;
      expect(session).toBeTruthy();

      const zone = "UTC";
      await call("settings.update", { patch: { dateTime: { zone } } });
      const { at } = schedule(33);
      const day = (instant: string) => new Date(instant).toISOString().slice(0, 10);
      const task = await call<TaskDto>("tasks.agent.create", {
        title: "原生问答任务旅程",
        body: "在回复之前必须使用原生 request_user_input 请求选择，只提供 Circle 和 Square 两个选项。用户选定后，以 TASK-JOURNEY-RESULT 开头给出唯一的最终结果。",
        tags: ["native-journey"],
        availableAt: at.toISOString(),
        execution: { spaceId: space!.id, target: { mode: "existing", sessionId: session.id } },
      });
      const scheduledDay = day(at.toISOString());
      const createdAt = new Date(at.getTime() - 86_400_000).toISOString();
      const taskFile = path.join(vault, task.path);
      await writeFile(taskFile, patchFrontmatter(await readFile(taskFile, "utf8"), { createdAt }));
      await expect.poll(async () => (await call<TaskDto>("tasks.read", { id: task.id })).createdAt).toBe(createdAt);
      const createdDay = day(createdAt);
      expect(createdDay).not.toBe(scheduledDay);
      const { plan: scan } = await createTaskScan(call, "native-journey", { kind: "once", at: at.toISOString() });
      expect(Date.now()).toBeLessThan(at.getTime());
      expect(await listDispatches(call, task.id)).toEqual([]);
      expect(responses.requests).toHaveLength(1);
      const detail = await openTask(page, task.title);
      const questions = () =>
        call<ReturnType<typeof TaskQuestionView.parse>[]>("tasks.questions.list", { taskId: task.id });
      await expect
        .poll(questions, { timeout: 120_000 })
        .toMatchObject([{ mode: "native_deferred", status: "awaiting", sessionId: session.id }]);
      const [question] = await questions();
      const [run] = await listDispatches(call, task.id);
      expect(run).toMatchObject({ runId: question!.runId, attempt: 1, session });
      const managed = detail.getByTestId("managed-task-run");
      await managed.getByRole("button", { name: "展开结果" }).click();
      await managed.getByRole("radio", { name: "Circle" }).check();
      await writeFile(path.join(gate, "dispatch-id"), run!.dispatchId);
      await writeFile(path.join(gate, "before-consume"), "");
      await writeFile(path.join(gate, "drop-once"), "");
      await managed.getByRole("button", { name: "发送回答" }).click();
      await expect
        .poll(() => readFile(path.join(gate, "pending.json"), "utf8").catch(() => ""), { timeout: 45_000 })
        .toMatch(/^\{.+\}$/);
      const pending = JSON.parse(await readFile(path.join(gate, "pending.json"), "utf8")) as ExecutionReceipt;
      expect(pending).toMatchObject({ kind: "result", execution: { dispatchId: run!.dispatchId, runId: run!.runId } });
      const agentRoot = path.join(userData, "homecli", "codex-dispatch");
      const [localVault] = await readdir(agentRoot);
      const agentReceipts = path.join(agentRoot, localVault!, "agent-receipts");
      const agentRows = await Promise.all(
        (await readdir(agentReceipts))
          .filter((file) => file.endsWith(".json"))
          .map(
            async (file) =>
              JSON.parse(await readFile(path.join(agentReceipts, file), "utf8")) as { receipt: ExecutionReceipt },
          ),
      );
      expect(agentRows).toContainEqual(expect.objectContaining({ receipt: pending }));
      const receiptDir = path.join(vault, ".huhu", "tasks", "receipts");
      const matchingInbox = async () => {
        const rows = await Promise.all(
          (await readdir(receiptDir))
            .filter((file) => file.endsWith(".json"))
            .map(
              async (file) =>
                JSON.parse(await readFile(path.join(receiptDir, file), "utf8")) as { receipt: ExecutionReceipt },
            ),
        );
        return rows.filter(({ receipt }) => receipt.receiptId === pending.receiptId);
      };
      expect(await matchingInbox()).toEqual([]);
      expect(await call("plugins.setEnabled", { id: "tasks", enabled: false })).toMatchObject({
        desiredEnabled: false,
        runtimeState: "inactive",
      });
      await writeFile(path.join(gate, "consume-release"), "");
      expect(await matchingInbox()).toEqual([]);
      expect(await call("plugins.setEnabled", { id: "tasks", enabled: true })).toMatchObject({
        desiredEnabled: true,
        runtimeState: "active",
      });
      await expect
        .poll(() => readFile(path.join(gate, "held.json"), "utf8").catch(() => ""), { timeout: 20_000 })
        .toMatch(/^\{.+\}$/);
      const held = JSON.parse(await readFile(path.join(gate, "held.json"), "utf8")) as ExecutionReceiptAck;
      expect(held.receipt.receiptId).toBe(pending.receiptId);
      await expect.poll(matchingInbox).toHaveLength(1);
      const timeline = async () => (await call<TaskDto>("tasks.read", { id: task.id })).comments;
      await expect
        .poll(async () => (await timeline()).filter(({ event }) => event === "result"), { timeout: 45_000 })
        .toMatchObject([
          { run: run!.runId, session: session.id, body: expect.stringContaining("TASK-JOURNEY-RESULT") },
        ]);
      const result = (await timeline()).find(({ event }) => event === "result")!;
      expect(result.body).toBe(responses.result);
      expect(responses.requests).toHaveLength(3);
      const answers = responses.requests[2]!.input.filter(
        ({ type, call_id }) => type === "function_call_output" && call_id === responses.callId,
      );
      expect(answers).toHaveLength(1);
      expect(answers[0]!.output).toContain("Circle");
      const occurrences = await scanHistory(call, scan.planId);
      expect(occurrences).toHaveLength(1);
      const occurrence = occurrences[0]!;
      expect(occurrence.timing).toMatchObject({ trigger: "scheduled", scheduledFor: at.toISOString() });
      expect(await call("tasks.automation.receipt", { operationRef: occurrence.operationRef })).toMatchObject({
        executions: [{ receipt: { taskId: task.id, runId: run!.runId } }],
      });
      expect(day((await call<TaskDto>("tasks.read", { id: task.id })).createdAt)).toBe(createdDay);
      expect(day(at.toISOString())).toBe(scheduledDay);
      const readResultReceipt = async () => {
        const receipts = await Promise.all(
          (await readdir(receiptDir))
            .filter((file) => /^[a-f0-9]{64}\.json$/.test(file))
            .map(
              async (file) =>
                JSON.parse(await readFile(path.join(receiptDir, file), "utf8")) as {
                  receipt: {
                    receiptId: string;
                    kind: string;
                    execution: { runId: string; dispatchId: string; attempt: number };
                  };
                  consumption: TasksReceiptConsumption;
                  status: string;
                },
            ),
        );
        const matches = receipts.filter(
          ({ receipt }) => receipt.execution.runId === run!.runId && receipt.kind === "result",
        );
        expect(matches).toHaveLength(1);
        expect(matches[0]!.receipt).toEqual(pending);
        return matches[0];
      };
      await expect.poll(readResultReceipt).toMatchObject({
        receipt: { execution: { runId: run!.runId, dispatchId: run!.dispatchId, attempt: 1 } },
        consumption: { delivery: { messageId: result.id } },
        status: "delivered",
      });
      const saved = (await readResultReceipt())!;
      await expect
        .poll(
          async () => {
            const acks = await Promise.all(
              (await readdir(agentReceipts))
                .filter((file) => file.endsWith(".tasks-ack"))
                .map(
                  async (file) =>
                    JSON.parse(await readFile(path.join(agentReceipts, file), "utf8")) as ExecutionReceiptAck,
                ),
            );
            return acks.filter(({ receipt }) => receipt.receiptId === saved.receipt.receiptId);
          },
          { timeout: 20_000 },
        )
        .toEqual([held]);
      expect(held).toEqual({ stage: "tasks_consumed", receipt: saved.consumption.delivery.receipt });
      expect((await call<TaskDto>("tasks.read", { id: task.id })).status).toBe("open");
      const restoredDetail = await openTask(page, task.title);
      const visibleResult = restoredDetail.getByTestId("task-timeline").locator(`[data-comment-id="${result.id}"]`);
      await expect(visibleResult).toHaveCount(1);
      await expect(visibleResult).toBeVisible();
      await expect(visibleResult).toContainText(responses.result);
      expect((await timeline()).filter(({ event }) => event === "result")).toHaveLength(1);
      await restoredDetail.getByTestId("task-status").click();
      await expect
        .poll(async () => (await call<TaskDto>("tasks.read", { id: task.id })).status, { timeout: 10_000 })
        .toBe("completed");
      await testInfo.attach("T7.2 原生任务回执身份", {
        contentType: "application/json",
        body: JSON.stringify({
          sha,
          candidateIdentity,
          receiptRecovery: {
            pending,
            firstDroppedAck: held,
            phases: [
              "agent-saved",
              "tasks-empty",
              "tasks-disabled",
              "tasks-enabled",
              "ack-dropped-once",
              "matching-ack-saved",
            ],
          },
          calendar: { zone, createdAt, createdDay, scheduledFor: at.toISOString(), scheduledDay },
          occurrenceId: occurrence.occurrenceId,
          taskId: task.id,
          runId: run!.runId,
          attempt: run!.attempt,
          sessionId: session.id,
          requestId: question!.requestId,
          receiptId: saved.receipt.receiptId,
          messageId: result.id,
        }),
      });
      const templateResponses = await startCodexResponsesFixture({ seedReply: "TEMPLATE-JOURNEY-RESULT" });
      try {
        await writeFile(path.join(providerHome, "config.toml"), templateResponses.config, { mode: 0o600 });
        const { settings } = await call<{ settings: AgentSettingsFile }>("homecli.runtime.settings.get");
        await call("homecli.runtime.settings.update", {
          expectedRevision: settings.revision,
          defaultAgent: settings.defaultAgent,
          agents: { ...settings.agents, codex: { ...settings.agents["codex"], command: provider!, enabled: true } },
        });
        const available = await call<{ id: string; installed: boolean; headless: boolean; path?: string }[]>(
          "homecli.runtime.catalog.refresh",
        );
        expect(available.find(({ id }) => id === "codex")).toMatchObject({
          installed: true,
          headless: true,
          path: provider,
        });
        const source = await call<TaskDto>("tasks.agent.create", {
          title: "候选包新模板",
          body: "只回复 TEMPLATE-JOURNEY-RESULT",
          execution: { provider: "codex", spaceId: space!.id, target: { mode: "new" } },
        });
        const template = await createUserPlan(call, {
          actionId: TASK_AUTOMATION_ACTIONS.template,
          target: scan.target,
          trigger: { kind: "cron", expression: "0 0 1 1 *" },
          params: { template: { kind: "task", id: source.id } },
          intent: "enabled",
        });
        const intent = { planId: template.planId, expectedRevision: template.revision, intentId: randomUUID() };
        const invocation = PlanMutationResultSchema.parse(await call("automations.plans.runNow", intent));
        if (invocation.outcome !== "admitted") throw new Error("模板未获受理：" + JSON.stringify(invocation));
        expect(await call("automations.plans.runNow", intent)).toEqual(invocation);
        const readReceipt = () =>
          call<ReturnType<typeof TaskAutomationReceiptView.parse> | null>("tasks.automation.receipt", {
            operationRef: invocation.occurrence.operationRef,
          });
        await expect
          .poll(readReceipt, { timeout: 30_000 })
          .toMatchObject({ template: { id: source.id }, executions: [{ receipt: { runId: expect.any(String) } }] });
        const linked = (await readReceipt())!;
        const created = linked.executions[0]!.receipt;
        expect(created.taskId).toBe(linked.createdTaskId);
        expect([task.id, source.id]).not.toContain(created.taskId);
        const templateTask = () => call<TaskDto>("tasks.read", { id: created.taskId });
        await expect
          .poll(async () => (await templateTask()).comments.filter(({ event }) => event === "result"), {
            timeout: 45_000,
          })
          .toMatchObject([{ run: created.runId, body: "TEMPLATE-JOURNEY-RESULT" }]);
        expect(await templateTask()).toMatchObject({
          title: "候选包新模板",
          body: "只回复 TEMPLATE-JOURNEY-RESULT",
          origin: { kind: "automation", ruleId: template.planId, activationId: invocation.occurrence.occurrenceId },
        });
        expect(templateResponses.requests).toHaveLength(1);
        await page
          .getByTestId("task-row")
          .filter({ visible: true })
          .and(page.locator(`[data-task-id="${created.taskId}"]`))
          .getByTestId("task-open")
          .click();
        const templateDetail = page.getByTestId("task-detail");
        await expect(templateDetail).toHaveAttribute("data-detail-task-id", created.taskId);
        await expect(templateDetail.getByTestId("task-timeline")).toContainText("TEMPLATE-JOURNEY-RESULT");
        await testInfo.attach("T7.2 人工立即派与新模板", {
          contentType: "application/json",
          body: JSON.stringify({
            candidateIdentity,
            manual: { taskId: seed.id, runId: initial.runId },
            template: { ruleId: template.planId, activationId: invocation.occurrence.occurrenceId, ...created },
            nativeTemplateInputs: templateResponses.requests.length,
          }),
        });
      } finally {
        await templateResponses.close();
      }
    } finally {
      await app.close();
    }
  } finally {
    try {
      await stopCandidateCore(env, coreExecutable);
      rmTree(sandbox);
    } finally {
      await responses.close();
    }
  }
});

test("W8.2/W8.3 候选安装包：跨 Space 分栏、原生会话重连、消费 ACK 重交与历史恢复", async ({
  browserName,
}, testInfo) => {
  void browserName; // Electron tests still require Playwright’s fixture parameter.
  test.setTimeout(240_000);
  const artifact = process.env["HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT"];
  const expectedSha = process.env["HUHU_TASK_JOURNEY_PACKAGE_SHA"];
  const provider = process.env["HUHU_CODEX_DISPATCH_BIN"];
  test.skip(
    process.env["HUHU_AGENT_WORKSPACE_ACCEPTANCE"] !== "1",
    "需 Linux x64、W8.3 候选包和 SHA、受控的 Codex ELF，并显式设置 HUHU_AGENT_WORKSPACE_ACCEPTANCE=1。Windows 实机走独立的原生 Pi 用例。",
  );
  expect(artifact).toBeTruthy();
  expect(expectedSha).toBeTruthy();
  expect(provider).toBeTruthy();
  const { executablePath, sha } = await candidatePackage();
  const coreExecutable = await candidateHostHc();
  if (!coreExecutable) throw new Error("候选验收需要官方 HC");

  const sandbox = await mkdtemp(path.join(tmpdir(), "huhu-w8-workspace-"));
  const vault = path.join(sandbox, "vault");
  const other = path.join(sandbox, "other-space");
  const userData = path.join(sandbox, "desktop");
  const fixtureHome = path.join(sandbox, "home");
  const providerHome = path.join(sandbox, "provider");
  const histories = path.join(sandbox, "pi-sessions");
  const gate = path.join(sandbox, "ack-gate");
  const runtime = path.join(sandbox, "runtime");
  const responses = await startCodexResponsesFixture();
  const env: Record<string, string> = {
    ...candidateEnvironment(),
    HUHU_HOMECLI_HC_BIN: coreExecutable,
    HUHU_VAULT: vault,
    HOME: fixtureHome,
    USERPROFILE: fixtureHome,
    XDG_CONFIG_HOME: path.join(fixtureHome, ".config"),
    XDG_DATA_HOME: path.join(fixtureHome, ".local/share"),
    XDG_STATE_HOME: path.join(fixtureHome, ".state"),
    XDG_CACHE_HOME: path.join(fixtureHome, ".cache"),
    XDG_RUNTIME_DIR: runtime,
    CODEX_HOME: path.join(fixtureHome, ".codex"),
    CLAUDE_CONFIG_DIR: path.join(fixtureHome, ".claude"),
    PI_CODING_AGENT_DIR: path.join(fixtureHome, ".pi"),
    PI_CODING_AGENT_SESSION_DIR: histories,
    HUHU_CODEX_DISPATCH_HOME: providerHome,
    HUHU_E2E_TASK_RECEIPT_ACK_GATE: gate,
  };
  type Space = { id: string; name: string };
  type Session = { id: string; terminalId: string; nativeSessionId?: string; state: string };
  let app: ElectronApplication | undefined;
  const launch = async () => {
    app = await electron.launch({ executablePath, args: ["--no-sandbox", `--user-data-dir=${userData}`], env });
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 25_000 });
    await confirmCandidate(app, page);
    await page.setViewportSize({ width: 1600, height: 1050 });
    return { page, call: caller(page) };
  };
  try {
    for (const dir of [vault, other, userData, fixtureHome, providerHome, histories, gate, runtime])
      await mkdir(dir, { mode: 0o700 });
    await writeFile(path.join(providerHome, "config.toml"), responses.config, { mode: 0o600 });
    const source = path.join(histories, "original.jsonl");
    const original =
      [
        { type: "session", version: 3, id: "fixture-w8-pi-history", cwd: vault },
        { type: "message", id: "prompt", parentId: null, message: { role: "user", content: "W8 原历史" } },
      ]
        .map((row) => JSON.stringify(row))
        .join("\n") + "\n";
    await writeFile(source, original);
    const pi = path.join(sandbox, "pi-fixture");
    const piLaunch = path.join(sandbox, "pi-launch.txt");
    await writeFile(
      pi,
      `#!/bin/sh
case "$1" in
  --version) printf 'Pi history fixture 1\\n';;
  --help) printf '  --session FILE\\n  --fork FILE\\n  --session-id ID\\n';;
  --session)
    printf '%s\\n' "$PWD" "$2" > "${piLaunch}"
    while IFS= read -r line; do :; done;;
  *) exit 2;;
esac
`,
      { mode: 0o700 },
    );
    execFileSync("git", ["-C", vault, "init", "-q"], { env });
    await writeFile(path.join(vault, "w8-review.md"), "合成工作区改动\n");

    seedPluginPreferences(vault, { homecli: true });
    let { page, call } = await launch();
    const catalog = await call<{ name: string; exposed: boolean; exposable: boolean }[]>("capabilities.list", {
      includeInactive: true,
    });
    expect(catalog.every(({ exposed }) => !exposed)).toBe(true);
    expect(catalog.find(({ name }) => name === "tasks.receipts.consume")).toMatchObject({ exposable: false });
    const catalogPolicy = (exposed: boolean) =>
      call("gateway.update", { capability: "homecli.runtime.catalog.detect", exposed });
    expect(await catalogPolicy(true)).toMatchObject({ exposed: true });
    const [homeSpace] = await call<Space[]>("homecli.workspaces.local.list");
    const settings = await call<{ settings: { revision: number } }>("homecli.runtime.settings.get");
    await call("homecli.runtime.settings.update", {
      expectedRevision: settings.settings.revision,
      defaultAgent: null,
      agents: { claude: { enabled: false }, pi: { command: pi, args: [] } },
    });
    const sessions = (spaceId: string) => call<Session[]>("homecli.sessions.list", { spaceId });
    const workspace = (spaceId: string) => call<WorkspaceView>("homecli.layout.local.get", { spaceId });
    const agent = () => page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const pane = (id: string) => page.getByTestId("workspace-pane").and(page.locator(`[data-session-id="${id}"]`));
    const newTerminal = () => page.getByRole("button", { name: "新建会话", exact: true });
    const startShell = async (trigger: ReturnType<Page["getByTestId"]>, count: number) => {
      await trigger.click();
      await page.getByTestId("launch-shell").click();
      await expect(page.getByTestId("terminal-view")).toHaveCount(count, { timeout: 15_000 });
    };
    await agent();
    await startShell(newTerminal(), 1);
    const [anchor] = await sessions(homeSpace!.id);
    for (const [index, direction] of ["right", "up", "down", "left"].entries()) {
      if (index === 0) {
        const strip = page.getByTestId("homecli-workspace-tabstrip");
        const right = strip.getByTestId("workspace-split-right");
        if (await strip.evaluate((node) => node.closest(".homecli-tabs")!.getBoundingClientRect().width <= 455)) {
          await expect(right).toBeHidden();
          await strip.getByRole("button", { name: "分栏更多操作", exact: true }).click();
          await startShell(page.getByRole("menuitem", { name: "向右分栏", exact: true }), 2);
        } else await startShell(right, 2);
        continue;
      }
      const fromMenu = direction === "up" || direction === "left";
      if (fromMenu) await pane(anchor!.id).getByRole("button", { name: "分栏更多操作", exact: true }).click();
      const controls = fromMenu ? page.getByRole("menu", { name: "分栏更多操作", exact: true }) : pane(anchor!.id);
      await startShell(controls.getByTestId(`workspace-split-${direction}`), index + 2);
    }
    const originalLayout = await workspace(homeSpace!.id);
    await page.getByTestId("space-new").click();
    const newSpace = page.getByRole("dialog", { name: "新建 Space", exact: true });
    await newSpace.getByLabel("工作空间名称").fill("W8 第二工作区");
    await newSpace.getByLabel("工作目录", { exact: true }).fill(other);
    await newSpace.getByTestId("space-save").click();
    await expect(page.getByTestId("homecli-space-item").filter({ hasText: "W8 第二工作区" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await startShell(newTerminal(), 1);
    const otherSpace = (await call<Space[]>("homecli.workspaces.local.list")).find(
      ({ name }) => name === "W8 第二工作区",
    )!;
    const otherLayout = await workspace(otherSpace.id);
    expect((await workspace(homeSpace!.id)).layout).toEqual(originalLayout.layout);

    const title = "W8 单次受控派遣";
    const task = await call<TaskDto>("tasks.agent.create", {
      title,
      body: "Use the fixture shape question.",
      execution: { spaceId: homeSpace!.id, provider: "codex" },
    });
    const taskDetail = await openTask(page, title);
    await taskDetail.getByRole("button", { name: "立即派遣", exact: true }).click();
    await expect.poll(() => listDispatches(call, task.id)).toMatchObject([{ runId: expect.any(String), attempt: 1 }]);
    const run = (await listDispatches(call, task.id))[0]!;
    const { dispatchId } = run;
    await writeFile(path.join(gate, "dispatch-id"), dispatchId);
    const questions = () =>
      call<ReturnType<typeof TaskQuestionView.parse>[]>("tasks.questions.list", { taskId: task.id });
    await expect
      .poll(questions, { timeout: 40_000 })
      .toMatchObject([
        { runId: run.runId, status: "awaiting", mode: "native_deferred", options: ["Circle", "Square"] },
      ]);
    const [question] = await questions();
    const session = (await sessions(homeSpace!.id)).find(({ id }) => id === question!.sessionId)!;
    expect((await listDispatches(call, task.id))[0]).toMatchObject({
      runId: run.runId,
      dispatchId,
      attempt: 1,
      session: { id: session.id, spaceId: homeSpace!.id },
    });
    const detail = await openRun(page, title);
    await detail.getByRole("button", { name: "定位原会话" }).click();
    const placed = (view: WorkspaceView) =>
      view.layout.tabs.filter((tab) => leaves(tab.pane).some((leaf) => leaf.sessionId === session.id));
    await expect.poll(async () => placed(await workspace(homeSpace!.id))).toHaveLength(1);
    const [firstTab] = placed(await workspace(homeSpace!.id));
    await expect(pane(session.id)).toHaveAttribute("data-active", "true");
    await page.getByTestId("homecli-module").getByRole("button", { name: "打开原任务", exact: true }).click();
    await detail.getByRole("button", { name: "定位原会话" }).click();
    await expect(pane(session.id).getByTestId("terminal-view")).toHaveAttribute("data-state", "open", {
      timeout: 15_000,
    });
    await expect(pane(session.id).getByTestId("terminal-observer")).toBeVisible();
    const claimed = await workspace(homeSpace!.id);
    expect(placed(claimed).map((tab) => tab.id)).toEqual([firstTab!.id]);
    const currentLeaves = claimed.layout.tabs.flatMap((tab) => leaves(tab.pane));
    expect(currentLeaves.filter((leaf) => leaf.sessionId === session.id)).toHaveLength(1);
    expect(currentLeaves).toEqual(
      expect.arrayContaining(originalLayout.layout.tabs.flatMap((tab) => leaves(tab.pane))),
    );
    await pane(session.id).getByRole("button", { name: "分栏更多操作", exact: true }).click();
    await page.getByRole("menu", { name: "分栏更多操作", exact: true }).getByTestId("homecli-review-toggle").click();
    // The shared tree mounts visible rows only; the root file follows the generated .agents and .huhu folders.
    const reviewTree = page.getByTestId("review-panel").getByRole("tree", { name: "变更的文件" });
    await expect(reviewTree.getByRole("treeitem").first()).toBeVisible();
    await page
      .getByTestId("review-panel")
      .locator("[data-file-tree-virtualized-scroll]")
      .evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });
    await expect(reviewTree.getByRole("treeitem", { name: /w8-review\.md/ })).toBeVisible();

    await app!.close();
    app = undefined;
    ({ page, call } = await launch());
    const reopened = await openRun(page, title);
    await expect
      .poll(() => sessions(homeSpace!.id))
      .toContainEqual(expect.objectContaining({ id: session.id, terminalId: session.terminalId, state: "running" }));
    expect(await questions()).toMatchObject([
      { requestId: question!.requestId, sessionId: session.id, runId: run.runId, status: "awaiting" },
    ]);
    expect(await catalogPolicy(false)).toMatchObject({ exposed: false });
    await reopened.getByRole("button", { name: "定位原会话" }).click();
    await expect(pane(session.id)).toHaveAttribute("data-active", "true");
    await expect(pane(session.id).getByTestId("terminal-view")).toHaveAttribute("data-state", "open", {
      timeout: 15_000,
    });
    expect((await workspace(otherSpace.id)).layout).toEqual(otherLayout.layout);
    const managed = await openRun(page, title);
    await managed.getByRole("radio", { name: "Circle" }).check();
    await managed.getByRole("button", { name: "发送回答" }).click();

    const heldFile = path.join(gate, "held.json");
    await expect.poll(() => readFile(heldFile, "utf8").catch(() => ""), { timeout: 35_000 }).toMatch(/^\{.+\}$/);
    const held = JSON.parse(await readFile(heldFile, "utf8")) as ExecutionReceiptAck;
    expect(held).toMatchObject({
      stage: "tasks_consumed",
      receipt: {
        execution: {
          dispatchId,
          runId: run.runId,
          attempt: 1,
          sessionBinding: { sessionId: session.id, coreAddress: session.terminalId },
        },
      },
    });
    const [localVault] = await readdir(path.join(userData, "homecli", "codex-dispatch"));
    const agentRoot = path.join(userData, "homecli", "codex-dispatch", localVault!);
    const books = path.join(agentRoot, "agent-receipts");
    const saved = await Promise.all(
      (await readdir(books))
        .filter((file) => /^[a-f0-9]{64}\.json$/.test(file))
        .map(async (file) => ({
          file,
          ...(JSON.parse(await readFile(path.join(books, file), "utf8")) as {
            receipt: ExecutionReceipt;
            identity: ExecutionReceiptAck["receipt"];
          }),
        })),
    );
    const result = saved.find(({ receipt }) => receipt.receiptId === held.receipt.receiptId)!;
    expect(result).toMatchObject({ receipt: { kind: "result" }, identity: held.receipt });
    const helperAckName = `agent-ack-${result.receipt.receiptId}.json`;
    const nativeDirs = (await readdir(agentRoot)).filter((file) => /^[a-f0-9]{64}$/.test(file));
    const helperAcks = await Promise.all(
      nativeDirs.map(async (dir) =>
        (await readdir(path.join(agentRoot, dir))).includes(helperAckName)
          ? path.join(agentRoot, dir, helperAckName)
          : null,
      ),
    );
    const helperAckFile = helperAcks.find((file) => file !== null)!;
    expect(JSON.parse(await readFile(helperAckFile, "utf8"))).toMatchObject({
      data: { stage: "agent_received", receipt: held.receipt },
      mac: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    const missingAck = `${result.file}.tasks-ack`;
    expect(await readdir(books)).not.toContain(missingAck);

    const inbox = path.join(vault, ".huhu", "tasks", "receipts");
    const deliveries = async () => {
      const rows = await Promise.all(
        (await readdir(inbox))
          .filter((file) => /^[a-f0-9]{64}\.json$/.test(file))
          .map(
            async (file) =>
              JSON.parse(await readFile(path.join(inbox, file), "utf8")) as {
                receipt: ExecutionReceipt;
                consumption: TasksReceiptConsumption;
                status: string;
              },
          ),
      );
      return rows.filter(({ receipt }) => receipt.receiptId === result.receipt.receiptId);
    };
    const [durable] = await deliveries();
    expect(durable).toMatchObject({ receipt: result.receipt, consumption: { delivery: { receipt: held.receipt } } });
    expect(await call("plugins.setEnabled", { id: "tasks", enabled: false })).toMatchObject({
      desiredEnabled: false,
      runtimeState: "inactive",
    });
    await writeFile(path.join(gate, "release"), "");
    expect(await readdir(books)).not.toContain(missingAck);
    expect(await call("plugins.setEnabled", { id: "tasks", enabled: true })).toMatchObject({
      desiredEnabled: true,
      runtimeState: "active",
    });
    await expect.poll(() => readdir(books), { timeout: 20_000 }).toContain(missingAck);
    expect(JSON.parse(await readFile(path.join(books, missingAck), "utf8"))).toEqual(held);
    await expect.poll(deliveries).toEqual([{ ...durable, status: "delivered" }]);
    const comments = async () =>
      (await call<TaskDto>("tasks.read", { id: task.id })).comments.filter(({ event }) => event === "result");
    await expect.poll(comments).toMatchObject([
      {
        id: durable!.consumption.delivery.messageId,
        run: run.runId,
        session: session.id,
        body: expect.stringContaining(responses.result),
      },
    ]);
    expect(responses.requests).toHaveLength(2);
    expect(responses.requests[1]?.input).toContainEqual(
      expect.objectContaining({
        type: "function_call_output",
        call_id: responses.callId,
        output: expect.stringContaining("Circle"),
      }),
    );

    const currentTask = await openRun(page, title);
    await currentTask.getByRole("button", { name: "定位原会话" }).click();
    await expect(pane(session.id)).toBeVisible();
    await page
      .getByTestId("homecli-workspace-tabstrip")
      .getByRole("button", { name: /^停止任务运行并关闭/ })
      .click();
    await expect(pane(session.id)).toHaveCount(0);
    await expect
      .poll(async () =>
        (await sessions(homeSpace!.id)).filter(({ id, state }) => id === session.id && state === "running"),
      )
      .toEqual([]);
    const finalTask = await openTask(page, title);
    await finalTask.getByTestId("task-status").click();
    await expect
      .poll(async () => (await call<TaskDto>("tasks.read", { id: task.id })).status, { timeout: 10_000 })
      .toBe("completed");
    expect((await listDispatches(call, task.id))[0]).toMatchObject({ runId: run.runId, dispatchId, attempt: 1 });

    await agent();
    await page.getByTestId("homecli-space-item").filter({ hasText: homeSpace!.name }).click();
    await openAgentHistory(page);
    // 恢复按钮在所选记录的预览区（history-transcript），不在列表行内。
    await page.getByTestId("history-item").filter({ hasText: "W8 原历史" }).getByTestId("history-view").click();
    await page.getByTestId("history-transcript").getByTestId("history-resume").click();
    await page.getByTestId("history-launch").getByRole("button", { name: "恢复会话" }).click();
    await expect
      .poll(() => sessions(homeSpace!.id))
      .toContainEqual(expect.objectContaining({ nativeSessionId: "fixture-w8-pi-history", state: "running" }));
    await expect.poll(() => readFile(piLaunch, "utf8").catch(() => "")).toBe(`${vault}\n${source}\n`);
    expect(await readFile(source, "utf8")).toBe(original);
    const next = await call<TaskDto>("tasks.agent.create", {
      title: "W8 已关闭目标",
      body: "只用原会话",
      execution: { spaceId: homeSpace!.id, target: { mode: "existing", sessionId: session.id } },
    });
    // 派发准入在受理前核对目标会话：已结束的原会话直接拒绝，不生成派遣记录。
    await expect(
      call("tasks.dispatch", {
        taskId: next.id,
        dispatchId: randomUUID(),
        expectedVersion: next.version,
        inputRevision: next.inputRevision,
        inputHash: next.inputHash,
      }),
    ).rejects.toThrow("所选会话已结束");
    expect(await listDispatches(call, next.id)).toEqual([]);
    await expect.poll(comments).toHaveLength(1);
    const core = await call<{ version: string }>("homecli.runtime.coreStatus");
    const codexVersion = execFileSync(provider!, ["--version"], { env, encoding: "utf8" }).trim();
    await testInfo.attach("W8 原生会话与两段 ACK", {
      contentType: "application/json",
      body: JSON.stringify({
        candidateIdentity: await confirmCandidate(app!, page),
        sha,
        platform: process.platform,
        arch: process.arch,
        coreVersion: core.version,
        codexVersion,
        dispatchId,
        runId: run.runId,
        session,
        receipt: held.receipt,
        messageId: durable!.consumption.delivery.messageId,
      }),
    });
  } finally {
    try {
      await app?.close();
    } finally {
      try {
        await stopCandidateCore(env, coreExecutable);
        rmTree(sandbox);
      } finally {
        await responses.close();
      }
    }
  }
});

test("W8.1 候选安装包：Vault 数据包恢复分栏与未绑定终端，保持零隐式启动", async ({ browserName }, testInfo) => {
  void browserName;
  test.skip(process.env["HUHU_AGENT_WORKSPACE_ACCEPTANCE"] !== "1", "通过隔离候选安装包环境运行");
  test.setTimeout(150_000);
  const sandbox = await mkdtemp(path.join(tmpdir(), "huhu-w8-package-"));
  const external = path.join(sandbox, "external");
  const zipPath = path.join(sandbox, "workspace.zip");
  const targetDir = path.join(sandbox, "restored");
  let source: Awaited<ReturnType<typeof openCandidateDesktop>> | undefined;
  let target: Awaited<ReturnType<typeof openCandidateDesktop>> | undefined;
  await withFixtureCleanup(async () => {
    await mkdir(external);
    source = await openCandidateDesktop({
      prepareVault: withPluginChoices({ homecli: true }),
      identityAttachment: "workspace-package-source",
      disableProviderDetection: true,
    });
    const page = source.page;
    const call = caller(page);
    const spaces = await call<{ id: string; root: string; name: string }[]>("homecli.workspaces.local.list");
    const space = spaces.find(({ root }) => root === source?.vault)!;
    expect(space).toBeDefined();
    const outside = await call<{ id: string }>("homecli.workspaces.local.save", { root: external, name: "原外部目录" });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page
      .getByTestId("homecli-space-item")
      .filter({ has: page.getByText(space.name, { exact: true }) })
      .click();
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByTestId("terminal-view")).toHaveCount(1, { timeout: 15_000 });
    await page.getByTestId("workspace-split-right").click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByTestId("terminal-view")).toHaveCount(2, { timeout: 15_000 });
    const original = await call<WorkspaceView>("homecli.layout.local.get", { spaceId: space.id });
    expect(original.layout.tabs[0]?.pane).toMatchObject({ kind: "split", axis: "columns" });
    const before = leaves(original.layout.tabs[0]!.pane);
    expect(before.every(({ sessionId }) => !!sessionId)).toBe(true);
    const exported = await call<{ sha256: string; files: number }>("vault.exportPackage", { dest: zipPath });
    await mkdir(targetDir);
    target = await openCandidateDesktop({
      identityAttachment: "workspace-package-target",
      vault: targetDir,
      importPackage: zipPath,
    });
    const sourceIdentity = await source.confirmEngine();
    expect((await target.confirmEngine()).vaultId).not.toBe(sourceIdentity.vaultId);
    expect(await call<WorkspaceView>("homecli.layout.local.get", { spaceId: space.id })).toEqual(original);
    const restoredPage = target.page;
    const read = caller(restoredPage);
    // 恢复数据包本身不启动 Core；打开 homecli 时按 #19 的首屏准备核对宿主 HC，不属于隐式启动会话。
    expect(await read("homecli.runtime.coreStatus")).toMatchObject({ state: "idle" });
    await expect(lstat(candidateCoreEndpoint(target.env))).rejects.toMatchObject({ code: "ENOENT" });
    await restoredPage.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await restoredPage
      .getByTestId("homecli-space-item")
      .filter({ has: restoredPage.getByText(space.name, { exact: true }) })
      .click();
    await expect(restoredPage.getByTestId("workspace-pane").filter({ hasText: "未绑定终端" })).toHaveCount(2);
    await expect(restoredPage.getByTestId("terminal-view")).toHaveCount(0);
    const restored = await read<WorkspaceView>("homecli.layout.local.get", { spaceId: space.id });
    expect(restored).toMatchObject({
      version: 0,
      layout: { tabs: [{ pane: { kind: "split", axis: "columns", ratio: 0.5 } }] },
    });
    expect(leaves(restored.layout.tabs[0]!.pane)).toMatchObject([
      { sessionId: null, unbound: true },
      { sessionId: null, unbound: true },
    ]);
    expect(await read("homecli.sessions.list", { spaceId: space.id })).toEqual([]);
    await restoredPage.getByTestId("homecli-space-item").filter({ hasText: "原外部目录" }).click();
    expect(await read("homecli.workspaces.local.list")).toContainEqual(
      expect.objectContaining({ id: outside.id, root: "", binding: { status: "needs-binding", reason: "external" } }),
    );
    await expect(restoredPage.getByText("请在此 Vault 中重新选择外部工作目录。", { exact: false })).toBeVisible();
    await expect(restoredPage.getByRole("button", { name: "新建会话", exact: true })).toBeDisabled();
    expect(await read("homecli.sessions.list", { spaceId: space.id })).toEqual([]);
    await expect(lstat(path.join(targetDir, ".huhu/runtime", machineId(), "herdr"))).rejects.toMatchObject({
      code: "ENOENT",
    });
    await testInfo.attach("workspace-package-restore", {
      contentType: "application/json",
      body: JSON.stringify({ exported, original: { version: original.version, panes: before.length }, restored }),
    });
  }, [
    ["关闭恢复目标", () => target?.close()],
    ["关闭源 Vault", () => source?.close()],
    ["删除独立数据包目录", () => rmTree(sandbox)],
  ]);
});

async function publishTaskEcho(call: Call, url: string, namespace: string) {
  const source = await call<McpSource>("mcp.sources.create", {
    displayName: namespace,
    namespace,
    configuration: { transport: "streamable-http", url, headers: {}, authentication: { kind: "none" } },
  });
  const ref = { sourceId: source.sourceId, expectedRevision: source.revision };
  expect(await call("mcp.sources.check", ref)).toMatchObject({ state: "ready" });
  const { catalogRevision, policyRevision } = await call<McpCatalogView>("mcp.catalog.list", {
    sourceId: source.sourceId,
  });
  await call("mcp.policy.update", {
    expectedCatalogRevision: catalogRevision,
    expectedPolicyRevision: policyRevision,
    choices: [{ sourceId: source.sourceId, upstreamIdentity: "echo", selected: true }],
  });
  return call<McpSource>("mcp.sources.setEnabled", { ...ref, enabled: true });
}

function holdFixture() {
  let resolve!: () => void;
  const promise = new Promise<void>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}

const resultMessages = (task: TaskDto) =>
  task.comments.filter(({ event }) => event === "result").map(({ body }) => body);
async function expectTaskResult(call: Call, task: TaskDto, text: string) {
  await expect
    .poll(async () => resultMessages(await call<TaskDto>("tasks.read", { id: task.id })), { timeout: 45_000 })
    .toEqual([text]);
}

async function taskFixtureBearer(root: string): Promise<string> {
  const launches = path.join(root, "desktop", "homecli", "codex-dispatch");
  for (const vaultDir of await readdir(launches)) {
    for (const attempt of await readdir(path.join(launches, vaultDir))) {
      const marker = await readFile(path.join(launches, vaultDir, attempt, "task-mcp-active.json"), "utf8").catch(
        () => "",
      );
      if (!marker) continue;
      const {
        data: { pid },
      } = JSON.parse(marker) as { data: { pid: number } };
      const children = await readFile(`/proc/${pid}/task/${pid}/children`, "utf8");
      for (const child of children.trim().split(/\s+/u)) {
        const vars = await readFile(`/proc/${child}/environ`, "utf8").catch(() => "");
        const value = vars.split("\0").find((entry) => entry.startsWith("HUHU_TASK_MCP_TOKEN="));
        if (value) return value.slice("HUHU_TASK_MCP_TOKEN=".length);
      }
    }
  }
  throw new Error("隔离 Codex 没有任务 MCP 凭据");
}

test("受控 Task 只调用授权工具，结束和撤销后旧会话失效", async () => {
  test.setTimeout(120_000);
  const allowed = await localUpstream("streamable-http");
  const other = await localUpstream("streamable-http");
  const advance = holdFixture();
  const firstEnd = holdFixture();
  try {
    await withTaskCodex(
      async (_request, index) => {
        if (index === 1) return huhuMcpStep("vault_info", {});
        if (index === 2) return huhuMcpStep("task_allowed__echo", { value: "first" });
        if (index === 3) {
          await firstEnd.promise;
          return { result: "允许的工具已完成" };
        }
        if (index === 4) {
          await advance.promise;
          return huhuMcpStep("task_allowed__echo", { value: "revoked" });
        }
        return { result: "已处理撤权" };
      },
      async ({ desktop: { page }, call, responses, root }) => {
        const allowedSource = await publishTaskEcho(call, allowed.url, "task_allowed");
        const otherSource = await publishTaskEcho(call, other.url, "task_other");
        await call("gateway.update", { capability: "vault.info", exposed: true });
        await call("gateway.mcp.update", { enabled: true });
        // Enabling a source invalidates its temporary check. Rediscover the enabled revision before opening the read-only catalog.
        for (const source of [allowedSource, otherSource]) {
          expect(
            await call("mcp.sources.refresh", { sourceId: source.sourceId, expectedRevision: source.revision }),
          ).toMatchObject({ state: "ready", toolCount: 1 });
        }
        const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
        async function createAuthorizedTask(title: string) {
          const task = await call<TaskDto>("tasks.create", {
            title,
            body: "调用经授权的工具。",
            type: "agent",
            execution: { spaceId: space!.id, provider: "codex" },
          });
          const detail = await openTask(page, task.title);
          await detail.getByRole("button", { name: "任务 MCP 授权" }).click();
          const dialog = page.getByRole("dialog", { name: "任务 MCP 授权" });
          await dialog.getByRole("checkbox", { name: "选择 vault.info（Huhu 内置）" }).check();
          await dialog.getByRole("checkbox", { name: "选择 task_allowed__echo（task_allowed）" }).check();
          await expect(dialog.getByRole("checkbox", { name: "选择 task_other__echo（task_other）" })).not.toBeChecked();
          await dialog.getByRole("button", { name: "保存工具授权" }).click();
          await expect(detail.getByText("已授权 2 项工具")).toBeVisible();
          await detail.getByRole("button", { name: "立即派遣", exact: true }).click();
          return { task, detail };
        }
        const { task: finished } = await createAuthorizedTask("受控工具完成");
        await expect.poll(() => responses.requests.length, { timeout: 40_000 }).toBe(3);
        const {
          mcp: { url },
        } = await call<{ mcp: { url: string } }>("gateway.get");
        const bearer = await taskFixtureBearer(root);
        const oldSession = await openMcpSession(url, bearer);
        const attemptUse = (token: string, session: string) =>
          mcpRequest(
            url,
            token,
            mcpRpc("tools/call", { name: "task_allowed__echo", arguments: { value: "cached" } }),
            session,
          );
        firstEnd.resolve();
        await expectTaskResult(call, finished, "允许的工具已完成");
        expect((await attemptUse(bearer, oldSession)).status).toBe(401);
        const firstToolNames = huhuMcpTools(responses.requests[0]);
        expect(firstToolNames).toContain("vault_info");
        expect(firstToolNames).toContain("task_allowed__echo");
        expect(firstToolNames).not.toContain("task_other__echo");
        expect(allowed.calls).toEqual([{ name: "echo", input: { value: "first" } }]);
        expect(other.calls).toHaveLength(0);

        const { task: revoked, detail } = await createAuthorizedTask("受控工具撤权");
        await expect.poll(() => responses.requests.length, { timeout: 30_000 }).toBe(4);
        const revokingBearer = await taskFixtureBearer(root);
        const revokingSession = await openMcpSession(url, revokingBearer);
        await detail.getByRole("button", { name: "任务 MCP 授权" }).click();
        await page.getByRole("button", { name: "撤销任务授权" }).click();
        await expect(detail.getByText("未授权工具")).toBeVisible();
        expect((await attemptUse(revokingBearer, revokingSession)).status).toBe(401);
        expect((await mcpRequest(url, revokingBearer, initializeMcp)).status).toBe(401);
        advance.resolve();
        await expectTaskResult(call, revoked, "已处理撤权");
        expect(responses.requests[4]?.input).toEqual(
          expect.arrayContaining([expect.objectContaining({ type: "function_call_output" })]),
        );
        expect(allowed.calls).toHaveLength(1);
        expect(other.calls).toHaveLength(0);
      },
      { plugins: { mcp: true } },
    );
  } finally {
    firstEnd.resolve();
    advance.resolve();
    await Promise.all([allowed.close(), other.close()]);
  }
});

test("同一受控任务写授权文件、调用内置与外部工具并按原身份撤权", async () => {
  test.setTimeout(120_000);
  const upstream = await localUpstream("streamable-http");
  const afterTools = holdFixture();
  let workspace: string;
  try {
    await withTaskCodex(
      async ({ tools }, index) => {
        if (index === 1) {
          const shell =
            tools.find(({ name }) => name === "exec_command" || name === "shell_command")?.name ?? "exec_command";
          const command = "printf 'task-workspace' > proof.txt";
          return {
            tool: shell,
            arguments:
              shell === "shell_command" ? { command, workdir: workspace } : { cmd: command, workdir: workspace },
          };
        }
        if (index === 2) return huhuMcpStep("vault_info", {});
        if (index === 3) return huhuMcpStep("task_workspace__echo", { value: "workspace" });
        if (index === 4) {
          await afterTools.promise;
          return huhuMcpStep("task_workspace__echo", { value: "after-revocation" });
        }
        return { result: "写入与工具执行已核对" };
      },
      async ({ desktop: { page }, call, responses, root }) => {
        workspace = path.join(root, "workspace");
        await mkdir(workspace);
        const space = await call<{ id: string; revision: number }>("homecli.workspaces.local.save", {
          name: "Task MCP 写入空间",
          root: workspace,
        });
        await call("homecli.workspaces.local.dispatchWriteApproval", {
          id: space.id,
          expectedRevision: space.revision,
          allowed: true,
        });
        const source = await publishTaskEcho(call, upstream.url, "task_workspace");
        await call("gateway.update", { capability: "vault.info", exposed: true });
        await call("gateway.mcp.update", { enabled: true });
        const task = await call<TaskDto>("tasks.create", {
          title: "组合工作区与 MCP",
          body: "写入授权工作区，调用选定工具。",
          type: "agent",
          execution: { spaceId: space.id, provider: "codex", profile: "workspace-write" },
        });
        expect(
          await call("tasks.dispatch.targets", { spaceId: space.id, taskId: task.id, profile: "workspace-write" }),
        ).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              mode: "new",
              provider: "codex",
              capabilities: expect.objectContaining({ mcp: { state: "unsupported", reason: "no_task_tool_scope" } }),
            }),
          ]),
        );
        const tools: TaskMcpTool[] = [
          { sourceId: "builtin", upstreamIdentity: "vault.info", sourceRevision: null },
          { sourceId: source.sourceId, upstreamIdentity: "echo", sourceRevision: source.revision },
        ];
        await call("tasks.mcp.authorize", { id: task.id, expectedVersion: task.version, tools });
        const detail = await openTask(page, task.title);
        await detail.getByRole("button", { name: "立即派遣", exact: true }).click();
        await expect.poll(() => responses.requests.length, { timeout: 45_000 }).toBe(4);
        // Codex reports a sandbox or shell failure back to the model; show it instead of a bare ENOENT.
        const shellOutput = JSON.stringify(
          responses.requests[1]?.input.filter(({ type }) => type === "function_call_output"),
        );
        expect(existsSync(path.join(workspace, "proof.txt")), shellOutput).toBe(true);
        expect(await readFile(path.join(workspace, "proof.txt"), "utf8")).toBe("task-workspace");
        expect(upstream.calls).toEqual([{ name: "echo", input: { value: "workspace" } }]);
        const [run] = await listDispatches(call, task.id);
        expect(run).toMatchObject({ attempt: 1 });
        const current = await call<TaskDto>("tasks.read", { id: task.id });
        await call("tasks.mcp.authorize", { id: task.id, expectedVersion: current.version, tools: [] });
        afterTools.resolve();
        await expectTaskResult(call, task, "写入与工具执行已核对");
        expect(await listDispatches(call, task.id)).toMatchObject([
          { dispatchId: run!.dispatchId, runId: run!.runId, attempt: 1 },
        ]);
        expect(upstream.calls).toHaveLength(1);
      },
      { plugins: { mcp: true } },
    );
  } finally {
    afterTools.resolve();
    await upstream.close();
  }
});

test("TW1 各可信终态显示独立运行结果并释放已证结束的占用", async () => {
  test.setTimeout(160_000);
  const held = holdFixture();
  try {
    await withTaskCodex(
      async (_request, index) => {
        if (index === 1) return { result: "独立成功结果" };
        if (index === 2) return { error: "独立失败原因" };
        if (index === 3) return { noFinal: true };
        await held.promise;
        return { result: "迟到结果" };
      },
      async ({ desktop: { page }, call, responses, gate }) => {
        const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
        const dispatch = async (title: string, dispatchId: string) => {
          const task = await call<TaskDto>("tasks.create", {
            title,
            body: title,
            type: "agent",
            execution: { spaceId: space!.id, provider: "codex" },
          });
          await call("tasks.dispatch", {
            taskId: task.id,
            dispatchId,
            expectedVersion: task.version,
            inputRevision: task.inputRevision,
            inputHash: task.inputHash,
          });
          const [row] = await listDispatches(call, task.id);
          return { task, runId: row!.runId };
        };
        const proof = async (task: TaskDto, runId: string, state: string) => {
          await expect
            .poll(() => call("tasks.runs", { id: task.id }), { timeout: 40_000 })
            .toMatchObject([{ id: runId, state, finishedAt: expect.any(String) }]);
          await expect
            .poll(() => call("tasks.dispatch.resources"), { timeout: 15_000 })
            .toMatchObject({ vault: { active: 0 }, device: { active: { occupied: 0 } } });
          expect(await call<TaskDto>("tasks.read", { id: task.id })).toMatchObject({ status: "open" });
          const row = await openRun(page, task.title);
          await expect(row).toHaveAttribute("data-run-id", runId);
          return row;
        };

        await writeFile(path.join(gate, "dispatch-id"), "tw1-dropped-ack");
        await writeFile(path.join(gate, "drop-once"), "");
        const success = await dispatch("TW1 成功和丢 ACK", "tw1-dropped-ack");
        await expect
          .poll(() => readFile(path.join(gate, "held.json"), "utf8").catch(() => ""), { timeout: 45_000 })
          .not.toBe("");
        await writeFile(path.join(gate, "release"), "");
        await expect(await proof(success.task, success.runId, "succeeded")).toContainText("独立成功结果");
        await expectTaskResult(call, success.task, "独立成功结果");

        const failed = await dispatch("TW1 原生失败", "tw1-native-failed");
        await expect(await proof(failed.task, failed.runId, "failed")).toContainText("独立失败原因");
        const empty = await dispatch("TW1 结束但结果未知", "tw1-no-final");
        await expect(await proof(empty.task, empty.runId, "unknown")).toContainText("执行已结束，结果待核实");

        const stopped = await dispatch("TW1 用户停止", "tw1-stopped");
        await expect.poll(() => responses.requests.length, { timeout: 30_000 }).toBe(4);
        const original = await openRun(page, stopped.task.title);
        await original.getByRole("button", { name: "停止本轮", exact: true }).click();
        await page.getByRole("button", { name: "确认停止本轮", exact: true }).click();
        await expect(await proof(stopped.task, stopped.runId, "cancelled")).toContainText("本轮已停止");
        expect(resultMessages(await call<TaskDto>("tasks.read", { id: stopped.task.id }))).toEqual([]);
        held.resolve();
      },
    );
  } finally {
    held.resolve();
  }
});

test("停用时已受理的手动和定时运行继续收尾，未受理队列重启不派发", async () => {
  test.setTimeout(180_000);
  const finish = holdFixture();
  try {
    await withTaskCodex(
      async ({ input }) => {
        const body = JSON.stringify(input);
        await finish.promise;
        return { result: body.includes("G1-MANUAL") ? "原手动运行已收尾" : "原定时运行已收尾" };
      },
      async ({ desktop: { page, vault }, call, responses }) => {
        const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
        const create = (title: string, tags: string[], availableAt?: string) =>
          call<TaskDto>("tasks.create", {
            title,
            body: title,
            tags,
            type: "agent",
            execution: { spaceId: space!.id, provider: "codex" },
            ...(availableAt && { availableAt }),
          });
        const manual = await create("G1-MANUAL", ["g1-manual"]);
        const timed = await create("G1-SCHEDULED", ["g1-scheduled"]);
        await call("settings.update", { patch: { dateTime: { zone: "UTC" } } });
        const late = schedule(33);
        const skipped = await create("G1-UNACCEPTED", ["g1-skipped"], late.at.toISOString());
        const { plan: manualPlan } = await createTaskScan(call, "g1-manual", { kind: "cron", expression: "0 0 1 1 *" });
        await createTaskScan(call, "g1-skipped", { kind: "once", at: late.at.toISOString() });
        const due = schedule(8);
        const { plan: timedPlan } = await createTaskScan(call, "g1-scheduled", {
          kind: "once",
          at: due.at.toISOString(),
        });
        expect(
          await call("automations.plans.runNow", {
            planId: manualPlan.planId,
            expectedRevision: manualPlan.revision,
            intentId: randomUUID(),
          }),
        ).toMatchObject({ outcome: "admitted" });
        await expect.poll(() => responses.requests.length, { timeout: 25_000 }).toBe(2);
        const accepted = async (taskId: string) => (await listDispatches(call, taskId))[0];
        await expect
          .poll(() => accepted(manual.id), { timeout: 12_000 })
          .toMatchObject({ state: "running", attempt: 1 });
        await expect
          .poll(() => accepted(timed.id), { timeout: 12_000 })
          .toMatchObject({ state: "running", attempt: 1 });
        const originalManual = (await accepted(manual.id))!;
        const originalTimed = (await accepted(timed.id))!;
        expect(originalManual.runId).not.toBe(originalTimed.runId);
        const scheduled = (await scanHistory(call, timedPlan.planId)).find(
          ({ timing }) => timing.trigger === "scheduled" && timing.scheduledFor === due.at.toISOString(),
        );
        expect(scheduled?.occurrenceId).toBeTruthy();
        expect(await call("tasks.automation.receipt", { operationRef: scheduled!.operationRef })).toMatchObject({
          executions: [{ receipt: { taskId: timed.id, runId: originalTimed.runId } }],
        });
        expect(await listDispatches(call, skipped.id)).toEqual([]);
        expect(Date.now()).toBeLessThan(late.at.getTime());
        expect(await call("plugins.setEnabled", { id: "automations", enabled: false })).toMatchObject({
          desiredEnabled: false,
          runtimeState: "inactive",
        });
        finish.resolve();
        await expectTaskResult(call, manual, "原手动运行已收尾");
        await expectTaskResult(call, timed, "原定时运行已收尾");
        await expect.poll(() => Date.now(), { timeout: 40_000 }).toBeGreaterThanOrEqual(late.at.getTime());
        await withFixtureDeadline(22_000, () => page.evaluate(() => window.huhuHost.vault.close()));
        expect(
          await withFixtureDeadline(25_000, () => page.evaluate((path) => window.huhuHost.vault.open(path), vault)),
        ).toMatchObject({ ok: true });
        await page.reload();
        await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
        expect(await listDispatches(call, skipped.id)).toEqual([]);
        expect(await listDispatches(call, manual.id)).toMatchObject([
          { runId: originalManual.runId, attempt: originalManual.attempt },
        ]);
        expect(await listDispatches(call, timed.id)).toMatchObject([
          { runId: originalTimed.runId, attempt: originalTimed.attempt },
        ]);
        expect((await call<TaskDto>("tasks.read", { id: skipped.id })).status).toBe("open");
        expect(responses.requests).toHaveLength(2);
      },
    );
  } finally {
    finish.resolve();
  }
});

test("受控 Task 经公开入口使用 SSH 和账本，撤权后原运行仍可读", async () => {
  test.setTimeout(120_000);
  let hostId: string;
  let bookId: string;
  const done = holdFixture();
  try {
    await withTaskCodex(
      async (_request, index) => {
        if (index === 1) return huhuMcpStep("ssh_resources_host_get", { hostId });
        if (index === 2) return huhuMcpStep("ledger_records_list", { bookId });
        await done.promise;
        return { result: "SSH 和账本查询已完成" };
      },
      async ({ desktop: { page }, call, responses, root }) => {
        ({ hostId } = await call<{ hostId: string }>("ssh.hosts.configure", {
          name: "Task SSH 回环目标",
          host: "127.0.0.1",
          port: 2222,
          user: "fixture",
          authKind: "password",
          jumpHostIds: [],
          expectedRevision: null,
          vaultPassphrase: "ssh-fixture-wrap",
          credentials: [{ purpose: "password", action: "replace", value: "fixture-only" }],
        }));
        ({ id: bookId } = await call<{ id: string }>("ledger.books.create", {
          name: "Task 授权账本",
          defaultCurrency: "TWD",
          firstAccount: { name: "银行" },
        }));
        const resources = { "ssh.hosts": [hostId] };
        const changes = ["ssh.resources.host.get", "ledger.records.list"].map((capability) => ({
          capability,
          exposed: true,
        }));
        const preview = await call<{ revision: number; catalogRevision: string }>("gateway.policy.preview", {
          resources,
          changes,
        });
        await call("gateway.policy.update", {
          resources,
          changes,
          expectedRevision: preview.revision,
          catalogRevision: preview.catalogRevision,
        });
        await call("gateway.mcp.update", { enabled: true });
        const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
        const task = await call<TaskDto>("tasks.create", {
          title: "SSH 和账本联合运行",
          body: "读取授权的 SSH 主机和账本记录。",
          type: "agent",
          execution: { spaceId: space!.id, provider: "codex" },
        });
        const tools: TaskMcpTool[] = changes.map(({ capability }) => ({
          sourceId: "builtin",
          upstreamIdentity: capability,
          sourceRevision: null,
        }));
        const granted = await call<TaskDto>("tasks.mcp.authorize", {
          id: task.id,
          expectedVersion: task.version,
          tools,
        });
        const detail = await openTask(page, task.title);
        await detail.getByRole("button", { name: "立即派遣", exact: true }).click();
        await expect.poll(() => responses.requests.length, { timeout: 45_000 }).toBe(3);
        expect(huhuMcpTools(responses.requests[0]).sort()).toEqual(["ledger_records_list", "ssh_resources_host_get"]);
        const outputs = responses.requests[2]!.input.filter(({ type }) => type === "function_call_output");
        expect(outputs).toHaveLength(2);
        expect(JSON.stringify(outputs[0]?.output)).toContain(hostId);
        expect(JSON.stringify(outputs[0]?.output)).not.toContain("fixture-only");
        expect(JSON.stringify(outputs[1]?.output)).not.toContain("PERMISSION_DENIED");
        const {
          mcp: { url },
        } = await call<{ mcp: { url: string } }>("gateway.get");
        const bearer = await taskFixtureBearer(root);
        const handle = await openMcpSession(url, bearer);
        const current = await call<TaskDto>("tasks.read", { id: task.id });
        expect(current.mcpAuthorization).toEqual(granted.mcpAuthorization);
        await call("tasks.mcp.authorize", { id: task.id, expectedVersion: current.version, tools: [] });
        expect(
          (
            await mcpRequest(
              url,
              bearer,
              mcpRpc("tools/call", { name: "ssh_resources_host_get", arguments: { hostId } }),
              handle,
            )
          ).status,
        ).toBe(401);
        done.resolve();
        await expectTaskResult(call, task, "SSH 和账本查询已完成");
        expect(await listDispatches(call, task.id)).toMatchObject([{ attempt: 1 }]);
        await expect(await openRun(page, task.title)).toContainText("SSH 和账本查询已完成");
      },
      { plugins: { mcp: true, ssh: true, ledger: true } },
    );
  } finally {
    done.resolve();
  }
});

test("前置解锁、有效截止与循环拒绝", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = caller(page);
    await call("settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
    const due = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format();
    const first = await call<{ folder: { id: string } }>("tasks.folders.create", { parentId: null, name: "准备" });
    const second = await call<{ folder: { id: string } }>("tasks.folders.create", { parentId: null, name: "交付" });
    const a = await call<TaskDto>("tasks.create", { title: "核对首页文案", folderId: first.folder.id });
    const b = await call<TaskDto>("tasks.create", { title: "生成首页预览", due, folderId: second.folder.id });
    const read = (id: string) => call<TaskDto>("tasks.read", { id });
    const next = () => call<TaskDto[]>("tasks.list", { category: "next" });
    await page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "任务", exact: true })
      .click();
    const active = page.locator('.tasks-views > [data-layer="active"]');
    const row = (id: string) => active.getByTestId("task-list").locator(`[data-task-id="${id}"]`);
    await row(b.id).getByRole("button", { name: "打开任务 生成首页预览" }).click();
    const panel = page.getByTestId("task-dependencies");
    const dependencyPicker = page.getByTestId("detail-dependency-add");
    await panel.getByRole("button", { name: "添加前置", exact: true }).click();
    await dependencyPicker.getByRole("combobox", { name: "选择任务" }).fill(a.title);
    await dependencyPicker.getByRole("option").filter({ hasText: a.title }).click();
    await dependencyPicker.getByRole("button", { name: "添加", exact: true }).click();
    await expect(dependencyPicker).toBeHidden();
    await expect(page.getByTestId("task-readiness-reasons")).toContainText("等待前置「核对首页文案」");

    await panel.getByRole("button", { name: a.title, exact: true }).click();
    const removeLink = () => panel.getByRole("button", { name: `移除关联 ${b.title}`, exact: true }).click();
    const confirmation = page.getByTestId("detail-dependency-remove");
    await removeLink();
    await expect(confirmation.locator("dd")).toHaveText([a.title, b.title]);
    const cancel = confirmation.getByRole("button", { name: "取消", exact: true });
    await expect(cancel).toBeFocused();
    await cancel.click();
    await expect(confirmation).toBeHidden();
    expect((await read(b.id)).prerequisiteIds).toEqual([a.id]);
    await removeLink();
    await confirmation.getByRole("button", { name: "删除依赖", exact: true }).click();
    await expect(confirmation).toBeHidden();
    await expect.poll(async () => (await read(b.id)).prerequisiteIds).toEqual([]);
    await panel.getByRole("button", { name: "添加后续", exact: true }).click();
    await dependencyPicker.getByRole("combobox", { name: "选择任务" }).fill(b.title);
    await dependencyPicker.getByRole("option").filter({ hasText: b.title }).click();
    await dependencyPicker.getByRole("button", { name: "添加", exact: true }).click();
    await expect(dependencyPicker).toBeHidden();
    await expect.poll(async () => (await read(b.id)).prerequisiteIds).toEqual([a.id]);
    await page.getByRole("button", { name: "关闭任务详情" }).click();

    const graph = await call<{ graphVersion: string; edges: [string, string][] }>("tasks.dependencies.graph");
    expect(graph.edges).toEqual([[a.id, b.id]]);
    await expect(
      call("tasks.dependencies.add", { beforeId: b.id, afterId: a.id, expectedGraphVersion: graph.graphVersion }),
    ).rejects.toThrow("任务依赖不能成环");
    const nextNav = page.getByRole("navigation", { name: "任务导航", exact: true }).getByTestId("task-nav-next");
    if (!(await nextNav.isVisible())) await page.getByTestId("task-nav-toggle").click();
    await nextNav.click();
    await expect(active.getByTestId("task-page-title")).toHaveText("接下来");
    await expect(row(b.id)).toHaveCount(0);
    await expect(row(a.id)).toContainText("后续 今天");
    await expect(row(a.id)).toContainText("解锁 1 项");
    expect(await next()).toMatchObject([
      { id: a.id, due: null, effectiveDue: due, effectiveDueSourceId: b.id, nextGroup: "today" },
    ]);

    await row(a.id).getByTestId("task-status").click();
    await expect.poll(async () => (await read(a.id)).status, { timeout: 10_000 }).toBe("completed");
    await expect(row(b.id)).toBeVisible();
    expect(await next()).toMatchObject([{ id: b.id, readiness: "ready" }]);
    const completed = await read(a.id);
    await call("tasks.setStatus", { id: a.id, status: "open", expectedVersion: completed.version });
    await expect(row(b.id)).toHaveCount(0);
    await expect(row(a.id)).toContainText("解锁 1 项");
    expect((await read(b.id)).inputRevision).toBe(b.inputRevision);
  } finally {
    await close();
  }
});

test("复制分类、批量串联和删除恢复", async () => {
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = caller(page);
    const read = (id: string) => call<TaskDto>("tasks.read", { id });
    const folder = (name: string, parentId: string | null = null) =>
      call<{ folder: { id: string } }>("tasks.folders.create", { name, parentId });
    const { folder: source } = await folder("交付模板");
    const { folder: child } = await folder("后续", source.id);
    const { folder: backlog } = await folder("待整理");
    const external = await call<TaskDto>("tasks.create", { title: "外部前置" });
    const a = await call<TaskDto>("tasks.create", {
      title: "完成验收",
      folderId: source.id,
      prerequisiteIds: [external.id],
    });
    await call("tasks.setStatus", { id: external.id, status: "completed", expectedVersion: external.version });
    const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
    const b = await call<TaskDto>("tasks.agent.create", {
      title: "生成归档文件",
      folderId: child.id,
      prerequisiteIds: [a.id],
      execution: { spaceId: space!.id, provider: "codex", target: { mode: "new" }, profile: "read-only" },
    });
    const currentA = await read(a.id);
    await call("tasks.setStatus", { id: a.id, status: "completed", expectedVersion: currentA.version });
    const first = await call<TaskDto>("tasks.create", { title: "批量甲", folderId: backlog.id, order: 1 });
    const second = await call<TaskDto>("tasks.create", { title: "批量乙", folderId: backlog.id, order: 2 });
    const historical = await call<TaskDto>("tasks.create", { title: "已归档旧项", folderId: backlog.id, order: 3 });
    await call("tasks.setStatus", { id: historical.id, status: "completed", expectedVersion: historical.version });

    const showTasks = () =>
      page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name: "任务", exact: true }).click();
    const folderLink = (id: string) => page.locator(`[data-folder-id="${id}"]`).getByTestId("task-folder-link");
    const active = page.locator('.tasks-views > [data-layer="active"]');
    const menu = page.getByTestId("task-folder-menu");
    const action = (name: string) => active.getByRole("button", { name, exact: true });
    const bulk = (name: string) =>
      active.getByRole("group", { name: "批量操作", exact: true }).getByRole("button", { name, exact: true });
    const row = (id: string) => active.getByTestId("task-list").locator(`[data-task-id="${id}"]`);
    const confirm = (testId: string) =>
      page.getByTestId(testId).getByRole("button", { name: "确认", exact: true }).click();
    const startBatch = async () => {
      await action("批量选择").click();
      await action("全选").click();
    };
    await showTasks();
    await folderLink(source.id).click();
    await active.getByTestId("task-folder-menu-open").click();
    await menu.getByRole("menuitem", { name: "复制分类", exact: true }).click();
    await page.getByTestId("task-copy-dialog").getByRole("button", { name: "复制", exact: true }).click();
    const copied = page.getByTestId("task-copy-receipt");
    await expect(copied).toContainText("交付模板 副本");
    const copiedId = (await copied.locator("[data-folder-id]").getAttribute("data-folder-id"))!;
    await expect(active.getByTestId("task-page-title")).toHaveText("交付模板 副本");
    expect(copiedId).not.toBe(source.id);
    await copied.getByRole("button", { name: "关闭", exact: true }).last().click();
    await expect(folderLink(copiedId)).toBeVisible();
    const copiedTasks = await call<TaskDto[]>("tasks.list", { folderId: copiedId, includeDescendants: true });
    const aCopy = copiedTasks.find(({ title }) => title === a.title)!;
    const bCopy = copiedTasks.find(({ title }) => title === b.title)!;
    expect(copiedTasks).toHaveLength(2);
    expect(aCopy).toMatchObject({ status: "open", completedAt: null, prerequisiteIds: [] });
    expect(bCopy).toMatchObject({
      type: "agent",
      status: "open",
      prerequisiteIds: [aCopy.id],
      execution: { target: { mode: "new" } },
      comments: [],
    });
    expect([aCopy.id, bCopy.id]).not.toContain(a.id);
    expect([aCopy.id, bCopy.id]).not.toContain(b.id);
    expect(bCopy.folderId).not.toBe(child.id);
    expect(await listDispatches(call, bCopy.id)).toEqual([]);

    await folderLink(backlog.id).click();
    await startBatch();
    await expect(row(first.id).getByRole("checkbox")).toBeChecked();
    await expect(row(second.id).getByRole("checkbox")).toBeChecked();
    await expect(row(historical.id).getByRole("checkbox")).toHaveCount(0);
    await bulk("按顺序串联").click();
    await confirm("task-chain-dialog");
    await expect.poll(async () => (await read(second.id)).prerequisiteIds).toEqual([first.id]);
    await expect(row(second.id)).toHaveAttribute("data-state", "wait");
    const ended = active.locator(`[data-group="ended-${backlog.id}"] > h2 > button`);
    await ended.click();
    await startBatch();
    await expect(row(historical.id).getByRole("checkbox")).toBeChecked();
    await bulk("完成").click();
    const early = page.getByTestId("task-status-dialog");
    await expect(early).toContainText("等待前置「批量甲」");
    await early.getByRole("button", { name: "取消", exact: true }).click();
    await expect(early).toBeHidden();
    expect((await read(second.id)).status).toBe("open");
    await bulk("完成").click();
    await confirm("task-status-dialog");
    await expect.poll(async () => (await read(second.id)).status).toBe("completed");
    await expect(row(second.id)).toHaveAttribute("data-state", "done");
    await startBatch();
    await bulk("重开").click();
    await confirm("task-status-dialog");
    await expect.poll(async () => (await read(first.id)).status).toBe("open");
    await expect(row(first.id)).toHaveAttribute("data-state", "ready");
    await startBatch();
    await bulk("移动").click();
    await page.getByTestId("task-move-dialog").getByLabel("目标分类").selectOption("");
    await confirm("task-move-dialog");
    await expect
      .poll(async () => (await Promise.all([read(first.id), read(second.id)])).map((task) => task.folderId))
      .toEqual([null, null]);
    const moved = await Promise.all([read(first.id), read(second.id), read(external.id)]);
    expect(moved[0].order).toBeGreaterThan(moved[2].order);
    expect(moved[1].order).toBeGreaterThan(moved[0].order);

    await app.evaluate(
      ({ shell }, input) => {
        const fs = process.getBuiltinModule("node:fs") as typeof import("node:fs");
        const path = process.getBuiltinModule("node:path") as typeof import("node:path");
        fs.mkdirSync(input.trash, { recursive: true });
        shell.trashItem = async (file) => {
          if (path.basename(file) === input.refuse) throw new Error("任务夹具拒收");
          fs.renameSync(file, path.join(input.trash, path.basename(file)));
        };
      },
      { trash: path.join(vault, ".huhu", "task-trash-fixture"), refuse: path.basename(aCopy.path) },
    );
    await folderLink(copiedId).click();
    const openDelete = async () => {
      await active.getByTestId("task-folder-menu-open").click();
      await menu.getByRole("menuitem", { name: "删除分类", exact: true }).click();
      await expect(page.getByTestId("task-folder-delete-dialog")).toContainText("2 个分类、2 项待办、0 条跨界关系");
    };
    const deletion = page.getByTestId("task-folder-delete-dialog");
    await openDelete();
    await deletion.getByRole("button", { name: "取消", exact: true }).click();
    await expect(deletion).toBeHidden();
    expect(await call("tasks.deletions.list")).toEqual([]);
    expect((await read(aCopy.id)).id).toBe(aCopy.id);
    expect((await read(bCopy.id)).prerequisiteIds).toEqual([aCopy.id]);
    await openDelete();
    await confirm("task-folder-delete-dialog");
    const receipt = page.getByTestId("task-delete-receipt");
    await expect(receipt.locator('[data-deletion-status="removed"]')).toContainText("已移入回收站");
    await expect(receipt.locator('[data-deletion-status="confirm-permanent"]')).toContainText("回收站拒收");
    const operationId = await receipt.locator("[data-operation-id]").getAttribute("data-operation-id");

    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await showTasks();
    await page.getByTestId("task-deletion-recovery").locator(`[data-operation-id="${operationId}"]`).click();
    await receipt.getByRole("button", { name: "确认永久删除…" }).click();
    await expect(receipt).toContainText("此操作无法撤销");
    expect((await read(aCopy.id)).id).toBe(aCopy.id);
    await receipt.getByRole("button", { name: "永久删除", exact: true }).click();
    await expect(receipt.locator(`[data-operation-id="${operationId}"]`)).toContainText("已永久删除");
    await expect(receipt.locator('[data-deletion-status="removed"]')).toHaveCount(2);
    await expect
      .poll(async () =>
        (await call<{ operationId: string; state: string }[]>("tasks.deletions.list")).filter(
          (entry) => entry.operationId === operationId,
        ),
      )
      .toMatchObject([{ operationId, state: "complete" }]);
    await expect(folderLink(copiedId)).toHaveCount(0);
    expect((await read(b.id)).prerequisiteIds).toEqual([a.id]);
  } finally {
    await close();
  }
});

test("CLI 创建到派发回执与人工完成", async ({ browserName: _browserName }, testInfo) => {
  test.setTimeout(160_000);
  const marker = "NX10 受控执行完成";
  await withTaskCodex(
    async () => ({ result: marker }),
    async ({ desktop: { page, vault }, call, responses, env }) => {
      await call("settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
      const { folder } = await call<TaskFolderWriteResult>("tasks.folders.create", {
        name: "闭环验收",
        parentId: null,
      });
      for (const capability of ["tasks.create", "tasks.read"])
        await call("gateway.update", { capability, exposed: true });

      const runCli = async (...args: string[]) => {
        const bin =
          process.env["HUHU_CLI_TEST_BUNDLE"] ?? path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
        const { stdout } = await promisify(execFile)(process.execPath, [bin, ...args, "--vault", vault, "--json"], {
          env,
          timeout: 20_000,
        });
        const result = JSON.parse(stdout) as CapabilityResult<TaskDto>;
        if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
        return result.data;
      };
      const endpoint = await page.evaluate(() => window.huhuHost.engine());
      const { token } = await call<{ token: string }>("access.keys.create", { purpose: "tool", name: "NX10 MCP 读回" });
      await call("gateway.mcp.update", { enabled: true });
      const url = `${endpoint.baseUrl}/mcp`;
      const session = await openMcpSession(url, token);
      const readMcp = async (id: string) => {
        const request = mcpRpc("tools/call", { name: "tasks_read", arguments: { id } });
        const response = await mcpRequest(url, token, request, session);
        expect(response.status).toBe(200);
        const envelope = (await response.json()) as {
          id: string;
          result: { isError?: boolean; structuredContent: { data: TaskDto } };
        };
        expect(envelope.id).toBe(request.id);
        expect(envelope.result.isError).not.toBe(true);
        return envelope.result.structuredContent.data;
      };
      const read = (id: string) => call<TaskDto>("tasks.read", { id });
      const active = page.locator('.tasks-views > [data-layer="active"]');
      const row = (id: string) => active.getByTestId("task-row").and(page.locator(`[data-task-id="${id}"]`));
      const enterTasks = () =>
        page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name: "任务", exact: true }).click();
      await enterTasks();
      await expect(active.getByTestId("task-page-title")).toHaveText("接下来");
      await expect(active.getByTestId("task-empty")).toBeVisible();
      const createArgs = [
        "tasks",
        "create",
        "--title",
        "核对交付输入",
        "--folder",
        folder.id,
        "--intent-key",
        randomUUID(),
      ];
      const before = await runCli(...createArgs);
      const identity = {
        id: before.id,
        folderId: folder.id,
        status: "open",
        origin: { kind: "external", caller: "cli" },
      };
      await expect(row(before.id)).toContainText(before.title);
      await expect(row(before.id).getByTestId("task-path")).toHaveText(folder.name);
      await row(before.id).getByTestId("task-open").click();
      await expect(page.getByTestId("task-creation-source")).toHaveText("外部 CLI");
      await page.getByTestId("detail-close").click();
      expect(await runCli(...createArgs)).toMatchObject(identity);
      expect(await runCli("call", "tasks.read", "--input-json", JSON.stringify({ id: before.id }))).toMatchObject(
        identity,
      );
      expect(await readMcp(before.id)).toMatchObject(identity);

      const added = await call<TaskDto>("tasks.create", {
        title: "补充待办",
        body: "保留补充内容",
        folderId: folder.id,
      });
      await expect(row(added.id)).toContainText(added.title);
      expect(await read(added.id)).toMatchObject({
        folderId: folder.id,
        body: added.body,
        origin: { kind: "desktop" },
      });

      const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
      const agent = await call<TaskDto>("tasks.agent.create", {
        title: "按已核对输入执行",
        body: `回复 ${marker}`,
        folderId: folder.id,
        tags: ["nx10"],
        execution: { spaceId: space!.id, provider: "codex", target: { mode: "new" } },
      });
      await row(agent.id).getByTestId("task-open").click();
      const dependencies = page.getByTestId("task-dependencies");
      await dependencies.getByRole("button", { name: "添加前置", exact: true }).click();
      const dependencyPicker = page.getByTestId("detail-dependency-add");
      await dependencyPicker.getByRole("combobox", { name: "选择任务" }).fill(before.title);
      await dependencyPicker.getByRole("option").filter({ hasText: before.title }).click();
      await dependencyPicker.getByRole("button", { name: "添加", exact: true }).click();
      await expect(dependencyPicker).toBeHidden();
      await expect(page.getByTestId("task-readiness-reasons")).toContainText(`等待前置「${before.title}」`);
      await page.getByTestId("detail-close").click();
      await expect(row(agent.id)).toHaveCount(0);
      expect(await read(agent.id)).toMatchObject({ id: agent.id, prerequisiteIds: [before.id] });

      const { plan: scan, draft } = await createTaskScan(call, "nx10", { kind: "cron", expression: "0 0 1 1 *" });
      const preview = () => call("automations.plans.preview", draft);
      expect(await preview()).toMatchObject({
        details: {
          candidates: [],
          skipped: expect.arrayContaining([
            expect.objectContaining({
              title: agent.title,
              reason: "task-blocked",
              detail: expect.stringContaining(before.title),
            }),
          ]),
        },
      });
      expect(await listDispatches(call, agent.id)).toEqual([]);
      expect(responses.requests).toHaveLength(0);

      await row(before.id).getByTestId("task-status").click();
      await expect.poll(async () => (await read(before.id)).status, { timeout: 10_000 }).toBe("completed");
      await expect(row(agent.id)).toBeVisible();
      expect(await preview()).toMatchObject({ details: { candidates: [{ title: agent.title }] } });
      await row(agent.id).getByTestId("task-open").click();
      await page.getByTestId("task-reminders").click();
      const reminders = page.getByTestId("detail-reminders");
      await reminders.getByRole("button", { name: "添加提醒", exact: true }).click();
      const reminderDialog = page.getByRole("dialog", { name: "提醒计划", exact: true });
      await fillDate(reminderDialog, "2099-04-13T09:30");
      await reminderDialog.getByRole("button", { name: "保存提醒", exact: true }).click();
      await expect(reminders.locator("[data-plan-id]")).toHaveCount(1);
      const { plans } = PlanListPageSchema.parse(
        await call("automations.plans.list", {
          sourcePlugin: "tasks",
          sourceObject: { kind: "task", id: agent.id },
          actionId: TASK_AUTOMATION_ACTIONS.reminder,
          limit: 10,
        }),
      );
      expect(plans).toMatchObject([
        { planId: expect.any(String), target: { kind: "task", id: agent.id }, nextAt: "2099-04-13T01:30:00.000Z" },
      ]);
      const plan = plans[0]!;
      await expect(reminders.locator("[data-plan-id]")).toHaveAttribute("data-plan-id", plan.planId);
      await reminders.getByRole("button", { name: "在自动化中查看" }).click();
      const center = page.getByTestId("rule-detail");
      await expect(center).toContainText(plan.title);
      await expect(page.getByTestId("plan-directory").locator(`tr[data-plan-id="${plan.planId}"]`)).toHaveAttribute(
        "data-selected",
        "true",
      );
      await center.getByRole("button", { name: "打开来源任务", exact: true }).click();
      await expect(page.getByTestId("detail-title")).toHaveValue(agent.title);

      const intent = { planId: scan.planId, expectedRevision: scan.revision, intentId: randomUUID() };
      const activation = PlanMutationResultSchema.parse(await call("automations.plans.runNow", intent));
      if (activation.outcome !== "admitted") throw new Error("扫描未获受理：" + JSON.stringify(activation));
      expect(await call("automations.plans.runNow", intent)).toEqual(activation);
      await expect.poll(() => listDispatches(call, agent.id)).toHaveLength(1);
      const [dispatch] = await listDispatches(call, agent.id);
      expect(dispatch).toMatchObject({
        taskId: agent.id,
        dispatchId: expect.any(String),
        runId: expect.any(String),
        attempt: 1,
      });
      const dispatchIdentity = { taskId: agent.id, dispatchId: dispatch!.dispatchId, runId: dispatch!.runId };
      await expect
        .poll(() => call("tasks.automation.receipt", { operationRef: activation.occurrence.operationRef }))
        .toMatchObject({
          executions: [{ receipt: dispatchIdentity }],
        });
      await expectTaskResult(call, agent, marker);
      const runs = () => call<TaskRunSummary[]>("tasks.runs", { id: agent.id });
      await expect.poll(runs).toMatchObject([
        {
          id: dispatchIdentity.runId,
          state: "succeeded",
          executionInput: { dispatchId: dispatchIdentity.dispatchId, attempt: 1 },
          result: { kind: "result", delivery: "delivered", receiptId: expect.any(String) },
        },
      ]);
      const [delivered] = await runs();
      const receiptId = delivered!.result!.receiptId;
      expect(await read(agent.id)).toMatchObject({
        id: agent.id,
        status: "open",
        completedAt: null,
        comments: expect.arrayContaining([
          expect.objectContaining({ source: "agent", event: "result", run: dispatch!.runId, body: marker }),
        ]),
      });
      expect(responses.requests).toHaveLength(1);
      const managed = page.getByTestId("task-detail").getByTestId("managed-task-run");
      await expect(managed).toHaveAttribute("data-run-id", dispatch!.runId);

      await page.getByTestId("detail-close").click();
      await row(agent.id).getByTestId("task-status").click();
      await expect.poll(async () => (await read(agent.id)).status, { timeout: 10_000 }).toBe("completed");
      await page.getByTestId("task-nav-completed").click();
      await expect(row(agent.id).getByTestId("task-status")).toHaveAttribute("data-status", "completed");
      const completed = await readMcp(agent.id);
      expect(completed).toMatchObject({
        id: agent.id,
        status: "completed",
        completedAt: expect.any(String),
        folderId: folder.id,
      });
      expect(await readFile(path.join(vault, completed.path), "utf8")).toContain(marker);
      expect(await listDispatches(call, agent.id)).toMatchObject([dispatchIdentity]);
      await testInfo.attach("nx10-identities", {
        body: JSON.stringify({
          predecessorId: before.id,
          addedTaskId: added.id,
          folderId: folder.id,
          planId: plan.planId,
          occurrenceId: activation.occurrence.occurrenceId,
          receiptId,
          ...dispatchIdentity,
        }),
        contentType: "application/json",
      });
    },
    { plugins: { mcp: true } },
  );
});

test("B11 已有笔记在正文和相关资源一致，返回仍保留同一任务", async () => {
  const { app, page, vault, close } = await openOwnedApp();
  let journeyFailed = false,
    closeFailed = false;
  let journeyError: unknown, closeError: unknown;
  try {
    for (const dir of ["B11项目/深层", "B11甲", "B11乙"]) await mkdir(path.join(vault, dir), { recursive: true });
    const exact = "B11项目/深层/会议 纪要.mdx";
    const longDirectory = "B11" + "很长路径".repeat(12);
    await mkdir(path.join(vault, longDirectory));
    const longCandidate = longDirectory + "/同名.md";
    await writeFile(path.join(vault, longCandidate), "B11 合成长路径候选");
    await writeFile(path.join(vault, exact), "B11 合成 MDX 正文");
    await writeFile(path.join(vault, "B11甲", "同名.md"), "B11 合成甲");
    await writeFile(path.join(vault, "B11乙", "同名.md"), "B11 合成乙");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 40000 });
    const call = await caller(page);
    const title = "B11 合成任务";
    const body = "已有 [[B11项目/深层/会议 纪要]] 和 [[同名]]，未判定 [[B11项目/深层/未来.mdx]]。";
    const task = await call<TaskDto>("tasks.create", { title, body });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1360, 900));
    const detail = await openTask(page, title);
    const selected = detail.getByTestId("detail-references");
    const related = selected.getByRole("button", { name: "B11项目/深层/会议 纪要", exact: true });
    await expect(related).toBeEnabled();
    await expect(selected).toContainText(exact);
    await expect(selected).toContainText("多个符合的资源，请选择");
    await expect(selected).toContainText("当前新建能力仅支持 .md，不会把 .mdx 改成 .md。");
    const missingChip = detail.getByRole("button", { name: "Wiki link: B11项目/深层/未来.mdx", exact: true });
    await expect(missingChip).toHaveAttribute("data-resolution-state", "unresolved");
    await missingChip.hover();
    await expect(page.locator('[data-slot="host-wiki-reference-state"]')).toContainText(
      "未证明真实缺失和写权限，此链接不能创建",
    );
    await expect(page.locator('[data-slot="wiki-link-prop-panel-create"]')).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(selected.getByRole("button", { name: "B11甲/同名.md", exact: true })).toBeVisible();
    await expect(selected.getByRole("button", { name: "B11乙/同名.md", exact: true })).toBeVisible();
    const splitter = page.getByRole("separator", { name: "调整详情栏宽度", exact: true });
    await expect(splitter).toBeVisible();
    // Genuine keyboard width adjustment through the existing separator owner.
    for (let i = 0; i < 20 && Number(await splitter.getAttribute("aria-valuenow")) > 320; i++) {
      await splitter.press("ArrowRight");
    }
    await expect(splitter).toHaveAttribute("aria-valuenow", "320");
    const pane = detail.locator(
      "xpath=ancestor::*[contains(concat(' ',normalize-space(@class),' '),' tasks-detail-pane ')]",
    );
    await expect.poll(() => pane.evaluate((el) => Math.abs(el.getBoundingClientRect().width - 320) <= 1)).toBe(true);
    const longLink = selected.getByRole("button", { name: longCandidate, exact: true });
    await expect(longLink).toBeVisible();
    await expect(longLink).toHaveAttribute("data-content-variant", "link");
    await expect(longLink).toHaveAttribute("data-content-link-layout", "full-row");
    await expect(longLink).toHaveCSS("white-space", "normal");
    await expect(longLink).toHaveCSS("overflow-wrap", "anywhere");
    await expect
      .poll(() =>
        selected.evaluate((section) => {
          const list = section.querySelector(".tasks-detail-links");
          if (!list) return false;
          const bounds = list.getBoundingClientRect();
          return (
            list.scrollWidth <= list.clientWidth + 1 &&
            [...list.querySelectorAll("li,button,.tasks-reference-label,small")].every((el) => {
              const node = el as HTMLElement;
              const rect = node.getBoundingClientRect();
              return (
                node.scrollWidth <= node.clientWidth + 1 &&
                rect.left >= bounds.left - 1 &&
                rect.right <= bounds.right + 1
              );
            })
          );
        }),
      )
      .toBe(true);
    await splitter.press("Home");

    const chip = detail.getByRole("button", { name: "Wiki link: B11项目/深层/会议 纪要", exact: true });
    await expect(chip).toHaveAttribute("data-resolution-state", "resolved");
    const ambiguousChip = detail.getByRole("button", { name: "Wiki link: 同名", exact: true });
    await expect(ambiguousChip).toHaveAttribute("data-resolution-state", "ambiguous");
    await ambiguousChip.hover();
    const choices = page.locator('[data-slot="host-wiki-reference-state"]');
    await expect(choices).toContainText("多个符合的资源，请选择");
    await expect(choices.getByRole("button", { name: "B11甲/同名.md", exact: true })).toBeVisible();
    await expect(choices.getByRole("button", { name: "B11乙/同名.md", exact: true })).toBeVisible();
    await expect(choices.getByRole("button", { name: longCandidate, exact: true })).toBeVisible();
    await expect
      .poll(() =>
        choices.evaluate((panel) => {
          const bounds = panel.getBoundingClientRect();
          return (
            panel.scrollWidth <= panel.clientWidth + 1 &&
            [...panel.querySelectorAll("button")].every((button) => {
              const rect = button.getBoundingClientRect();
              return (
                button.scrollWidth <= button.clientWidth + 1 &&
                rect.left >= bounds.left - 1 &&
                rect.right <= bounds.right + 1
              );
            })
          );
        }),
      )
      .toBe(true);
    await expect(page.locator('[data-slot="wiki-link-prop-panel-create"]')).toHaveCount(0);
    await page.keyboard.press("Escape");

    await chip.press("Enter");
    await expect(page.getByTestId("document-tab").filter({ hasText: "会议 纪要" })).toBeVisible();
    await expect(page.getByText("B11 合成 MDX 正文", { exact: true })).toBeVisible();
    await page
      .getByRole("navigation", { name: "功能图标栏", exact: true })
      .getByRole("button", { name: "任务", exact: true })
      .click();
    await expect(detail).toBeVisible();
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    await related.click();
    await expect(page.getByTestId("document-tab").filter({ hasText: "会议 纪要" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page
      .getByRole("navigation", { name: "功能图标栏", exact: true })
      .getByRole("button", { name: "任务", exact: true })
      .click();
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    await ambiguousChip.hover();
    await expect(choices.getByRole("button", { name: "B11乙/同名.md", exact: true })).toBeVisible();
    const target = "B11乙/同名.md";
    let step: "choose" | "selected-tab" | "visible-body" = "choose";
    try {
      await choices.getByRole("button", { name: target, exact: true }).click();
      step = "selected-tab";
      const chosenTab = page.getByTestId("document-tab").and(page.getByTitle(target, { exact: true }));
      await expect(chosenTab).toHaveAttribute("aria-selected", "true");
      step = "visible-body";
      const editor = page.getByTestId("note-document").getByTestId("markdown-editor");
      await expect(editor).toContainText("B11 合成乙");
      // The task preview and other retained panes may carry the same label.
      // Prove the selected note's actual visible editable paragraph, not a page-wide text hit.
      const paragraph = editor.locator(".ProseMirror p:visible").filter({ hasText: /^B11 合成乙$/u });
      await expect(paragraph).toHaveCount(1);
      await expect(paragraph).toHaveText("B11 合成乙", { useInnerText: true });
      await expect(paragraph).toBeVisible();
    } catch (error) {
      // Classify only the three synthetic fixture values; never report an arbitrary path, body or event.
      try {
        const state = await page.evaluate(() => {
          const visible = (node: Element) =>
            node.getClientRects().length > 0 && getComputedStyle(node).visibility !== "hidden";
          const shown = (q: string) => Array.from(document.querySelectorAll(q)).filter(visible);
          const tabs = shown('[data-testid="document-tab"][aria-selected="true"]');
          const title = tabs[0]?.getAttribute("title");
          const activeTab =
            tabs.length > 1
              ? "multiple"
              : !tabs.length
                ? "none"
                : title === "B11乙/同名.md"
                  ? "chosen"
                  : title === "B11甲/同名.md"
                    ? "sibling"
                    : title === "B11项目/深层/会议 纪要.mdx"
                      ? "previous"
                      : "other";
          const editors = shown('[data-testid="note-document"] [data-testid="markdown-editor"]');
          const bodies = editors.map((editor) => editor.textContent ?? "");
          const hits = ["B11 合成乙", "B11 合成甲", "B11 合成 MDX 正文"].map((value) =>
            bodies.some((body) => body.includes(value)),
          );
          const visibleBody = !editors.length
            ? "none"
            : hits.filter(Boolean).length > 1
              ? "mixed"
              : hits[0]
                ? "chosen"
                : hits[1]
                  ? "sibling"
                  : hits[2]
                    ? "previous"
                    : "other";
          return {
            activeTab,
            visibleBody,
            taskVisible: shown('[data-testid="task-detail"]').length > 0,
            choicesVisible: shown('[data-slot="host-wiki-reference-state"]').length > 0,
          };
        });
        await test.info().attach("B11-reference-open", {
          contentType: "application/json",
          body: Buffer.from(JSON.stringify({ step, ...state })),
        });
      } catch {
        // A missing diagnostic must not replace the original assertion failure.
      }
      throw error;
    }
    expect((await call<TaskDto>("tasks.read", { id: task.id })).body).toBe(body);
    expect(await readFile(path.join(vault, exact), "utf8")).toBe("B11 合成 MDX 正文");
  } catch (error) {
    journeyFailed = true;
    journeyError = error;
  } finally {
    try {
      await close();
    } catch (cleanup) {
      closeFailed = true;
      closeError = cleanup;
      // Preserve the first actual journey assertion; independent hosted owner
      // drainage still determines whether the failed stage can proceed.
      await test
        .info()
        .attach("B11-owned-close", {
          contentType: "application/json",
          body: JSON.stringify({ closed: false }),
        })
        .catch(() => {});
    }
  }
  if (journeyFailed) throw journeyError;
  if (closeFailed) throw closeError;
});
