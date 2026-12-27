import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { fillDate, expectDate } from "../helpers/date-fields.js";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { AUTOMATION_DATABASE_PATH } from "../../../packages/vault/src/paths.js";
import {
  DOMAIN_AUTOMATION_ACTIONS as domain,
  TASK_AUTOMATION_ACTIONS as tasks,
  OccurrenceDetailSchema,
  PlanMutationResultSchema,
  type Occurrence,
  type OwnedAutomationPlan,
  type PlanDraft,
  type PlanRef,
  type TaskDto,
} from "../../../packages/contracts/src/index.js";
import { retiredTemplatePath } from "../../../plugins/tasks/src/engine/task-deletion-steps.js";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { LINUX_SAMPLE, PLATFORM_COMMAND } from "../../../plugins/ssh/src/engine/monitor-sample.js";
import type { MonitorPanel, MonitorPanelRun } from "../../../plugins/ssh/src/shared/monitoring.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { openApp, rmTree, withPluginChoices } from "../helpers/launch.js";
import { observeTaskQuit } from "../helpers/perf-diagnostics.js";
import { disposeCandidate } from "../helpers/candidate-package.js";
import { HerdrClient } from "../../../packages/herdr-client/src/client.js";
import { candidateCoreEndpoint, openCandidateDesktop, withFixtureCleanup } from "../helpers/candidate-desktop.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { exerciseTaskReminderLifecycle } from "../helpers/task-reminder-lifecycle.js";
import { withTaskCodex } from "../helpers/task-codex.js";

type Plan = OwnedAutomationPlan["detail"];
type Summary = Omit<Plan, "createdVia" | "action" | "policy">;
const listPlans = (page: Page, filter: object = {}) =>
  call<{ plans: Summary[] }>(page, "automations.plans.list", { limit: 100, ...filter });
const readPlan = (page: Page, planId: string) => call<Plan>(page, "automations.plans.read", { planId });
const operation = (plan: PlanRef) => ({ planId: plan.planId, expectedRevision: plan.revision, intentId: randomUUID() });
const history = async (page: Page, plan: PlanRef) =>
  (await call<{ occurrences: Occurrence[] }>(page, "automations.plans.history", { planId: plan.planId, limit: 100 }))
    .occurrences;
const occurrenceDetail = async (page: Page, id: string) =>
  OccurrenceDetailSchema.parse(await call(page, "automations.plans.readOccurrence", { occurrenceId: id }));
const create = async (page: Page, draft: PlanDraft) => {
  const result = PlanMutationResultSchema.parse(
    await call(page, "automations.plans.createUser", { ...draft, intentId: randomUUID() }),
  );
  if (result.outcome !== "completed") throw new Error(JSON.stringify(result));
  return result.plan;
};
const once = (at: string) => ({ kind: "once", at }) as const;
const interval = (every: number) => ({ kind: "interval", every, unit: "seconds" }) as const;
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString();
async function reminder(page: Page, text: string, mode = "notification", intent: PlanDraft["intent"] = "enabled") {
  const { plans } = await listPlans(page, { actionId: tasks.scan });
  return create(page, {
    actionId: domain.reminder,
    target: plans[0]!.target,
    intent,
    trigger: { kind: "cron", expression: "0 9 1 * *" },
    params: { text, mode },
  });
}
async function taskReminder(page: Page, id: string, at: string, intent: PlanDraft["intent"] = "enabled") {
  return create(page, {
    actionId: tasks.reminder,
    target: { kind: "task", id },
    intent,
    trigger: once(at),
    params: {},
  });
}
async function run(page: Page, plan: PlanRef, intentId = randomUUID()) {
  const result = PlanMutationResultSchema.parse(
    await call(page, "automations.plans.runNow", { ...operation(plan), intentId }),
  );
  if (result.outcome !== "admitted") throw new Error(JSON.stringify(result));
  return result.occurrence;
}
const rowFor = (page: Page, id: string) => page.getByTestId("plan-directory").locator(`[data-plan-id="${id}"]`);
const occurrenceRow = (page: Page, id: string) =>
  page.locator(
    `[data-layer="active"] [data-testid="automation-occurrence-history"]:not([inert] *) tr[data-occurrence-id="${id}"]`,
  );
const occurrenceTrigger = (page: Page, id: string) =>
  occurrenceRow(page, id).getByRole("button", { name: /^查看(计划运行回执|触发记录)/ });
async function openOccurrence(page: Page, id: string) {
  await occurrenceRow(page, id).hover();
  await occurrenceTrigger(page, id).click();
}
async function inspect(page: Page, plan: PlanRef, occurrence: Occurrence) {
  await openPlanDirectory(page);
  await rowFor(page, plan.planId).locator("td").nth(1).click();
  await expect(page.getByRole("dialog", { name: "计划详情" })).toHaveAttribute("data-side", "right");
  await page.getByRole("button", { name: "查看触发记录" }).click();
  await occurrenceRow(page, occurrence.occurrenceId).locator("time").click();
  await expect(page.getByRole("dialog", { name: "触发记录详情" })).toHaveAttribute("data-side", "right");
  return page.getByTestId("occurrence-detail");
}

// Model a domain write that succeeded before the journal acknowledged its result.
function interruptCommentAcknowledgement(vault: string, occurrence: Occurrence, effectId: string) {
  const db = new DatabaseSync(path.join(vault, AUTOMATION_DATABASE_PATH));
  try {
    expect(
      db
        .prepare(
          "UPDATE effects SET payload=json_set(payload,'$.state','unknown') WHERE occurrence_id=? AND effect_id=?",
        )
        .run(occurrence.occurrenceId, effectId).changes,
    ).toBe(1);
  } finally {
    db.close();
  }
}

async function openPlanDirectory(page: Page) {
  await page
    .getByRole("navigation", { name: "功能图标栏" })
    .getByRole("button", { name: "自动化", exact: true })
    .click();
  const directory = page.getByTestId("plan-directory");
  if (!(await directory.isVisible())) await page.getByRole("button", { name: "计划", exact: true }).click();
  await expect(directory).toBeVisible();
  return directory;
}

async function invitePlans(desktop: Page, browser: Browser) {
  const access = await createWebAccess(desktop, await startLocalHost(desktop), "自动化目录");
  const invited = await browser.newPage();
  await connectWebWorkbench(invited, access.link);
  return invited;
}

async function openDomainPlans(
  use: (fixture: {
    page: Page;
    vault: string;
    sandbox: string;
    mail: Summary;
    git: Summary;
    gitPull: Summary;
    ssh: Summary;
    samples: () => { mail: number; git: number; ssh: number };
    saveMail(label: string): Promise<{ accountId: string }>;
    configureGit(remote: string): Promise<void>;
    alternateRemote: string;
    deliverMail(): number;
    mailAccountId: string;
  }) => Promise<void>,
  choices: { homecli?: true; ledger?: true } = {},
) {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-plan-domains-"));
  let imap: Awaited<ReturnType<typeof openImapFixture>> | undefined;
  let ssh: Awaited<ReturnType<typeof startFakeSsh>> | undefined;
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  await withFixtureCleanup(async () => {
    const counters = { ssh: 0 };
    const mailbox = {
      uidValidity: 42,
      messages: [] as import("../../../plugins/mail/test/fixtures/imap.js").FixtureImapMessage[],
    };
    const deliverMail = () => {
      const uid = mailbox.messages.length + 1;
      const subject = `周期邮件 ${uid}`;
      mailbox.messages.push({
        uid,
        uidValidity: 42,
        subject,
        source: `From: Fixture <sender@example.test>\r\nSubject: ${subject}\r\n\r\nFixture body\r\n`,
      });
      return uid;
    };
    deliverMail();
    const imapFixture = (imap = await openImapFixture({ allowIdle: false, windows: { INBOX: mailbox } }));
    const sshFixture = (ssh = await startFakeSsh({
      onExec(command) {
        if (command === PLATFORM_COMMAND) return { stdout: "Linux" };
        if (command === LINUX_SAMPLE) {
          counters.ssh++;
          return { stdout: "memory 8192 4096\nuptime 3600\n" };
        }
      },
    }));
    const trace = path.join(sandbox, "git-trace.log");
    const git = (directory: string, ...args: string[]) =>
      execFileSync("git", ["-C", directory, ...args], { timeout: 10_000, stdio: "pipe" });
    const source = path.join(sandbox, "git-seed");
    mkdirSync(source);
    git(source, "init", "--initial-branch=main", "--template=");
    git(
      source,
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "commit",
      "--allow-empty",
      "-m",
      "fixture",
    );
    for (const name of ["origin.git", "alternate.git"]) git(sandbox, "clone", "--bare", source, name);
    desktop = await openApp(
      { GIT_TRACE: trace },
      withPluginChoices({ mail: true, ssh: true, versioning: true, ...choices }),
    );
    const { page, vault } = desktop;
    await engineReady(page);
    const remote = (name: string) => pathToFileURL(path.join(sandbox, name)).href;
    await call(page, "git.init", {});
    const configureGit = async (url: string) => {
      const { revision } = await call<{ revision: string }>(page, "sync.get", {});
      await call(page, "sync.update", {
        expectedRevision: revision,
        remote: url,
        branch: "main",
        mode: "full",
        pullIntervalSec: 30,
        pushIntervalSec: 30,
      });
    };
    await configureGit(remote("origin.git"));
    const getGit = () => call<{ periodics: { sync: Plan; pull: Plan } }>(page, "sync.get", {});

    const saveMail = async (label: string) => {
      const endpoint = { host: "127.0.0.1", port: imapFixture.port, security: "none" };
      const { setupId } = await call<{ setupId: string }>(page, "mail.accounts.testConnection", {
        settings: {
          provider: "custom_imap",
          email: `${label}@example.test`,
          label,
          auth: "password",
          imap: endpoint,
          smtpEnabled: false,
          smtp: endpoint,
        },
        password: "synthetic-loopback-password",
      });
      return call<{ accountId: string }>(page, "mail.accounts.save", { setupId, folders: ["INBOX"] });
    };
    const { accountId: mailAccountId } = await saveMail("original");
    const initialMail = (
      await listPlans(page, {
        actionId: "mail.sync.refresh",
        sourceObject: { kind: "mail-account", id: mailAccountId },
      })
    ).plans[0]!;
    const { plan: mail } = await call<{ plan: Plan }>(page, "automations.plans.update", {
      ...operation(initialMail),
      patch: { "trigger.every": 1 },
    });

    const { hostId } = await call<{ hostId: string }>(page, "ssh.hosts.configure", {
      name: "原监控主机",
      host: "127.0.0.1",
      port: sshFixture.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: "pw" }],
    });
    const panel = await call<MonitorPanel>(page, "ssh.monitor.panels.save", {
      name: "原监控面板",
      hostIds: [hostId],
      note: "",
      interval: 2,
      retention: 15,
    });
    const readPanel = () => call<MonitorPanelRun>(page, "ssh.monitor.panels.run", { id: panel.id });

    await call(page, "ssh.monitor.panels.change", { id: panel.id, expectedRevision: panel.revision, action: "start" });
    await expect.poll(async () => (await readPanel())?.hosts[0]?.prompt).toBeTruthy();
    const prompt = (await readPanel()).hosts[0]!.prompt!;
    await call(page, "ssh.hostKey.decide", {
      attemptId: prompt.attemptId,
      hop: prompt.hop,
      promptId: prompt.promptId,
      accept: true,
      remember: true,
    });
    const samples = () => ({
      mail: imapFixture.commands.filter((command) => command === "EXAMINE" || command === "SELECT").length,
      git: existsSync(trace)
        ? readFileSync(trace, "utf8")
            .split("\n")
            .filter((line) => /run_command:.*git-upload-pack .*origin\.git/.test(line)).length
        : 0,
      ssh: counters.ssh,
    });
    const {
      periodics: { sync: gitSync, pull: gitPull },
    } = await getGit();
    await use({
      page,
      vault,
      sandbox,
      mail,
      git: gitSync,
      gitPull,
      ssh: (await readPanel()).plan!,
      samples,
      saveMail,
      configureGit,
      deliverMail,
      mailAccountId,
      alternateRemote: remote("alternate.git"),
    });
  }, [
    ["关闭桌面", () => desktop?.close()],
    ["关闭 IMAP", () => imap?.close()],
    ["关闭 SSH", () => ssh?.close()],
    ["清理本地远端", () => rmTree(sandbox)],
  ]);
}

test("AU15 全局暂停从中心写入并在设置中恢复", async ({ browserName: _browserName }) => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    const control = page.getByTestId("automatic-run-control");
    await control.getByRole("button", { name: "暂停自动运行" }).click();
    await page.getByRole("dialog", { name: "暂停自动运行" }).getByRole("button", { name: "暂停自动运行" }).click();
    await expect(control.getByRole("status")).toHaveText("自动运行已全局暂停");
    await page.getByRole("button", { name: "设置", exact: true }).first().click();
    const settings = page.getByTestId("settings-module");
    await page.getByTestId("settings-nav-automations").click();
    await expect(settings.getByTestId("automatic-run-control").getByRole("status")).toHaveText("自动运行已全局暂停");
    await settings.getByRole("button", { name: "恢复自动运行" }).click();
    await page.getByRole("dialog", { name: "恢复自动运行" }).getByRole("button", { name: "恢复自动运行" }).click();
    await expect(settings.getByTestId("automatic-run-control").getByRole("status")).toHaveText("自动运行已开启");
  } finally {
    await close();
  }
});

test("AU13 重试原建任务效果，保留通知和任务身份", async ({ browserName: _browserName }) => {
  const { page, vault, close } = await openApp();
  const title = "原效果重试夹具";
  try {
    await engineReady(page);
    const plan = await reminder(page, title, "both");
    // Hold task creation while reading the actual domain identity allocated by the reminder.
    await call(page, "plugins.setEnabled", { id: "tasks", enabled: false });
    const occurrence = await run(page, plan);
    const read = () => occurrenceDetail(page, occurrence.occurrenceId);
    await expect.poll(async () => (await read()).effects.length).toBe(2);
    const before = await read();
    const task = before.effects.find((effect) => effect.domainRef?.kind === "task")!;
    const taskId = task.domainRef!.id;
    const notice = before.effects.find((effect) => effect.domainRef?.kind === "notification")!;
    expect(notice.state).toBe("completed");
    const retired = path.join(vault, retiredTemplatePath(taskId));
    mkdirSync(path.dirname(retired), { recursive: true });
    writeFileSync(retired, "{}", { flag: "wx" });
    await call(page, "plugins.setEnabled", { id: "tasks", enabled: true });
    // The scheduler now receives an actual Tasks rejection for this identity.
    await expect.poll(read, { timeout: 20_000 }).toMatchObject({
      occurrence: { phase: "acknowledged", state: "completed", reason: "partial-delivery" },
      effects: expect.arrayContaining([expect.objectContaining({ effectId: task.effectId, state: "failed" })]),
    });
    expect(await call(page, "tasks.list", {})).toEqual([]);
    unlinkSync(retired);
    const detail = await inspect(page, plan, occurrence);
    const effect = detail.locator(`[data-effect-id="${task.effectId}"]`);
    await expect(effect).toContainText("失败");
    await effect.getByRole("button", { name: "重试该效果" }).click();
    await expect(effect).toContainText("已完成");
    const after = await read();
    expect(after.effects).toHaveLength(2);
    expect(after.effects).toEqual(expect.arrayContaining([notice, { ...task, state: "completed" }]));
    expect(after.occurrence.operationRef).toBe(occurrence.operationRef);
    expect(await history(page, plan)).toHaveLength(1);
    const tasks = await call<{ id: string }[]>(page, "tasks.list", {});
    expect(tasks.map(({ id }) => id)).toEqual([taskId]);
    const notices = await call<{ title: string }[]>(page, "notifications.list", {});
    expect(notices.filter((row) => row.title === title)).toMatchObject([
      { id: notice.domainRef!.id, occurrence: { planId: plan.planId, occurrenceId: occurrence.occurrenceId } },
    ]);
  } finally {
    await close();
  }
});

test("AU18 桌面和获邀 Web 同步显示同一次通知和发生", async ({ browserName: _browserName }) => {
  const { page, close } = await openApp();
  let browser: Browser | undefined;
  const title = "同一 Engine 的通知";
  try {
    await engineReady(page);
    browser = await chromium.launch();
    const web = await invitePlans(page, browser);
    for (const client of [page, web]) {
      await client.getByTestId("bell").click();
      await expect(client.getByTestId("notice-item")).toHaveCount(0);
    }
    const plan = await reminder(page, title);
    const original = await run(page, plan);
    for (const client of [page, web]) {
      const notice = client.getByTestId("notice-item").filter({ hasText: title });
      await expect(notice).toHaveCount(1);
      await notice.click();
      const occurrence = client.getByTestId("notification-occurrence");
      await expect(occurrence.locator("[data-effect-id]")).toContainText("已完成");
      await expect(occurrence.getByTestId("occurrence-detail")).toHaveAttribute(
        "data-occurrence-id",
        original.occurrenceId,
      );
      await expect(occurrence.getByTestId("occurrence-detail")).toHaveAttribute("data-plan-id", plan.planId);
    }
  } finally {
    await browser?.close();
    await close();
  }
});

async function draftDialog(page: Page, actionId: string) {
  await page.getByRole("button", { name: "新建计划", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "新建计划" });
  await dialog.getByRole("combobox", { name: "动作", exact: true }).selectOption(actionId);
  await dialog.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "高级 Cron" });
  await dialog.getByLabel("Cron 表达式").fill("0 9 1 * *");
  return dialog;
}

test.afterAll(disposeCandidate);

test("固定终端计划在桌面批准后只启动一次，撤销后保留原回执", async () => {
  test.skip(!["linux", "win32"].includes(process.platform), "此用例覆盖本机 sh 和 Windows PowerShell");
  const choices = withPluginChoices({ homecli: true, automations: true, safe: true });
  const packaged = process.env["HUHU_ACCEPTANCE_MODE"] === "rule";
  const packagedDesktop = packaged
    ? await openCandidateDesktop({ prepareVault: choices, identityAttachment: "fixed-terminal-plan-candidate" })
    : undefined;
  const desktop = packagedDesktop ?? (await openApp({}, choices));
  const { page, close } = desktop;
  try {
    await engineReady(page);
    const [space] = await call<{ id: string; root: string }[]>(page, "homecli.workspaces.local.list", {});
    if (!space) throw new Error("缺少本地工作区");
    const initial = await call<{ enabled: number }>(page, "automations.plans.summary", {});
    const originalSessions = new Set(
      (await call<{ id: string }[]>(page, "homecli.sessions.list", {})).map(({ id }) => id),
    );
    await openPlanDirectory(page);
    const dialog = await draftDialog(page, domain.terminal);
    await dialog.getByRole("combobox", { name: "本机工作区" }).selectOption(space.id);
    const windows = process.platform === "win32";
    await expect(dialog.getByRole("button", { name: "保存计划" })).toBeDisabled();
    const command = windows
      ? '[Console]::WriteLine("fixed-plan-ready")'
      : (packaged ? "sleep 2; " : "") + "printf 'fixed-plan-ready\\n'";
    await dialog.getByLabel("命令", { exact: true }).fill(command);
    await dialog
      .getByRole("combobox", { name: "Shell", exact: true })
      .selectOption({ label: windows ? "powershell" : "sh" });
    await dialog.getByRole("combobox", { name: "保存后", exact: true }).selectOption("enabled");
    await dialog.getByRole("button", { name: "预览计划" }).click();
    await dialog.getByRole("button", { name: "保存计划" }).click();
    const inspector = page.getByTestId("rule-detail");
    const approval = inspector.getByRole("region", { name: "本机终端批准" });
    await expect(approval).toContainText(space.root);
    await expect(approval).toContainText(command);
    const { plans } = await listPlans(page, { actionId: domain.terminal });
    expect(plans).toHaveLength(1);
    const plan = plans[0]!;
    expect(plan.state).toBe("blocked");
    expect(await call(page, "home.summary", {})).toMatchObject({ plansEnabled: initial.enabled + 1 });
    const review = () =>
      call<{ target: string; approvalId: string | null }>(page, "automations.terminal.approval.review", {
        planId: plan.planId,
      });
    const pending = await review();
    expect(pending).toMatchObject({
      revision: plan.revision,
      command,
      space: { id: space.id, root: space.root },
      approved: false,
      rejected: false,
      approvalId: null,
    });
    const rejected = await test.step("首次拒绝后仍受阻，立即运行不产生触发记录或终端", async () => {
      await approval.getByRole("button", { name: "拒绝此命令", exact: true }).click();
      await expect(approval.getByRole("status")).toHaveText("本机已拒绝此命令。");
      await expect(approval.getByRole("button", { name: "拒绝此命令", exact: true })).toHaveCount(0);
      const decision = await review();
      expect(decision).toEqual({ ...pending, rejected: true, approvalId: expect.any(String) });
      const blocked = await readPlan(page, plan.planId);
      expect(blocked).toMatchObject({ revision: plan.revision, state: "blocked" });
      expect(blocked.policy.allowedOperations).not.toContain("runNow");
      expect(await call(page, "automations.plans.runNow", operation(plan))).toMatchObject({
        outcome: "not-accepted",
        error: { kind: "forbidden" },
      });
      expect(await history(page, plan)).toHaveLength(0);
      const sessions = await call<{ id: string }[]>(page, "homecli.sessions.list", {});
      expect(sessions.filter(({ id }) => !originalSessions.has(id))).toHaveLength(0);
      return decision;
    });
    expect(await review()).toEqual(rejected);
    await approval.getByRole("button", { name: "批准此命令" }).click();
    await expect(approval.getByRole("status")).toHaveText("本机已批准此命令。");
    const approved = await review();
    expect(approved).toEqual({ ...pending, approved: true, approvalId: expect.any(String) });
    expect(approved.approvalId).not.toBe(rejected.approvalId);
    await call(page, "plugins.setEnabled", { id: "safe", enabled: false });
    await inspector.getByRole("button", { name: "立即运行", exact: true }).click();
    await page.getByRole("dialog", { name: "立即运行" }).getByRole("button", { name: "确认立即运行" }).click();
    await expect.poll(async () => (await history(page, plan)).length).toBe(1);
    const [occurrence] = await history(page, plan);
    const detail = () => occurrenceDetail(page, occurrence!.occurrenceId);
    await expect.poll(async () => (await detail()).effects[0]?.domainRef?.kind).toBe("homecli-session");
    const sessionId = (await detail()).effects[0]!.domainRef!.id;
    if (packaged && process.platform === "linux") {
      if (!packagedDesktop) throw new Error("缺少实包会话环境");
      const session = (await call<{ id: string; terminalId: string }[]>(page, "homecli.sessions.list", {})).find(
        (item) => item.id === sessionId,
      );
      if (!session?.terminalId) throw new Error("计划回执没有对应的终端");
      const client = new HerdrClient({ endpoint: candidateCoreEndpoint(packagedDesktop.env) });
      const signal = AbortSignal.timeout(8000);
      try {
        await client.connect(signal);
        const { address, pid, argv, state, created_ms } = await client.call<{
          address: string;
          pid: number;
          argv: string[];
          state: string;
          created_ms: number;
        }>("terminal.get", { terminal: session.terminalId }, signal);
        expect({ address, argv, state }).toEqual({
          address: session.terminalId,
          argv: ["sh", "-c", command],
          state: "live",
        });
        const executable = realpathSync("/proc/" + pid + "/exe");
        const cmdline = readFileSync("/proc/" + pid + "/cmdline", "utf8")
          .split("\0")
          .slice(0, -1);
        expect(cmdline).toEqual(argv);
        expect(executable).toBe(realpathSync("/bin/sh"));
        const operationRef = (await detail()).effects[0]!.operationRef;
        expect(operationRef).toBeTruthy();
        await test.info().attach("hc-scheduled-shell.json", {
          contentType: "application/json",
          body: JSON.stringify({
            planId: plan.planId,
            occurrenceId: occurrence!.occurrenceId,
            operationRef,
            sessionId,
            terminalId: address,
            pid,
            created_ms,
            state,
            argv,
            cmdline,
            executable,
          }),
        });
      } finally {
        client.close();
      }
    }
    await expect
      .poll(async () => (await call<{ text: string }>(page, "homecli.sessions.output", { id: sessionId })).text)
      .toContain("fixed-plan-ready");
    await approval.getByRole("button", { name: "撤销本机批准" }).click();
    await expect(approval.getByRole("status")).toHaveText("此命令待本机批准。");
    expect(await review()).toEqual(pending);
    expect(await call(page, "automations.plans.runNow", operation(plan))).toMatchObject({ outcome: "not-accepted" });
    expect(await history(page, plan)).toHaveLength(1);
    expect((await detail()).effects[0]?.domainRef?.id).toBe(sessionId);
    const sessions = await call<{ id: string }[]>(page, "homecli.sessions.list", {});
    expect(sessions.map(({ id }) => id).filter((id) => !originalSessions.has(id))).toEqual([sessionId]);
  } finally {
    await close();
  }
});

test("AW2 模板只填草稿，组合筛选保留原计划身份", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const center = await openPlanDirectory(page);
    const newPlan = center.getByRole("button", { name: "新建计划", exact: true });
    await expect
      .poll(() =>
        newPlan.evaluate((button) => {
          const host = button.closest(".automations-center-host")!;
          const { x, y, width, height } = button.getBoundingClientRect();
          return (
            host.clientWidth > 0 &&
            host.clientWidth === host.parentElement!.clientWidth &&
            button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
          );
        }),
      )
      .toBe(true);
    const filter = { actionId: domain.reminder, managementKind: "user" };
    const dialog = page.getByRole("dialog", { name: "新建计划" });
    async function fillTemplate() {
      await newPlan.click();
      await dialog.getByRole("button", { name: "从模板填入" }).click();
      await page.getByRole("dialog", { name: "选择计划模板" }).getByRole("button", { name: "一次性任务提醒" }).click();
      await expect(dialog.getByRole("combobox", { name: "动作", exact: true })).toHaveValue(tasks.reminder);
      await dialog.getByRole("combobox", { name: "动作", exact: true }).selectOption(domain.reminder);
      await dialog.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "高级 Cron" });
      await dialog.getByLabel("Cron 表达式").fill("0 9 * * *");
    }
    await fillTemplate();
    await dialog.getByLabel("提醒文本").fill("写周报");
    await dialog.getByRole("button", { name: "预览计划" }).click();
    await expect(dialog.getByRole("button", { name: "保存计划" })).toBeEnabled();
    expect((await listPlans(page, filter)).plans).toEqual([]);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "放弃更改" }).click();
    expect((await listPlans(page, filter)).plans).toEqual([]);
    await fillTemplate();
    await dialog.getByLabel("提醒文本").fill("写周报");
    await dialog.getByRole("button", { name: "预览计划" }).click();
    await dialog.getByRole("button", { name: "保存计划" }).click();
    await expect(dialog).toBeHidden();
    const [plan] = (await listPlans(page, filter)).plans;
    expect(plan).toMatchObject({ intent: "paused" });
    await center.getByRole("button", { name: "关闭详情", exact: true }).click();
    await expect(center.getByTestId("rule-detail")).toHaveCount(0);
    await center.getByRole("button", { name: "筛选计划", exact: true }).click();
    const filters = page.getByRole("dialog", { name: "筛选计划", exact: true });
    await filters.getByRole("combobox", { name: "来源", exact: true }).selectOption("automations");
    await filters.getByRole("combobox", { name: "状态", exact: true }).selectOption("paused");
    await filters.getByRole("combobox", { name: "动作", exact: true }).selectOption(domain.reminder);
    await filters.getByRole("combobox", { name: "管理方式", exact: true }).selectOption("user");
    await filters.getByRole("button", { name: "应用筛选" }).click();
    await expect(filters).toBeHidden();
    await center.getByLabel("搜索计划").fill(plan!.title);
    await expect(center.getByTestId("rule-row")).toHaveCount(1);
    await expect(center.getByTestId("rule-detail")).toHaveCount(0);
    await rowFor(page, plan!.planId).getByTestId("rule-row").press("Enter");
    await expect(page).toHaveURL(new RegExp("automation-plan=" + plan!.planId));
    await expect(center.getByRole("heading", { name: plan!.title, exact: true })).toBeFocused();
    const inspector = center.getByTestId("rule-detail");
    await expect(rowFor(page, plan!.planId)).toBeVisible();
    await inspector.getByRole("button", { name: "恢复", exact: true }).click();
    await page.getByRole("dialog", { name: "恢复" }).getByRole("button", { name: "取消" }).click();
    await expect(page.locator("dialog:modal")).toHaveCount(1);
    await expect(inspector).toBeVisible();
    expect(await readPlan(page, plan!.planId)).toMatchObject({ revision: plan!.revision, intent: "paused" });
    await center.getByRole("button", { name: "关闭详情" }).click();
    // A native modal keeps background controls inert until the exit animation finishes.
    await expect(inspector).toHaveCount(0);
    const search = center.getByLabel("搜索计划");
    await search.click();
    await search.fill("没有匹配值");
    await expect(search).toHaveValue("没有匹配值");
    await expect(center).toContainText("没有匹配的计划");
  } finally {
    await close();
  }
});

test("AW3 扫描预览无写入，关闭保护和并发冲突保留原输入", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    await call(page, "tasks.create", { title: "人工任务 · 仅供预览" });
    await openPlanDirectory(page);
    const dialog = await draftDialog(page, tasks.scan);
    await dialog.getByRole("button", { name: "更多动作选项" }).click();
    await dialog.getByRole("combobox", { name: "任务派遣窗口", exact: true }).selectOption({ label: "本周" });
    await dialog.getByLabel("包括已到期任务").check();
    await dialog.getByLabel("同时派遣上限").fill("3");
    await dialog.getByLabel("补充指令").fill("初版草稿");
    await dialog.getByRole("button", { name: "预览计划" }).click();
    await expect(dialog).toContainText("可派遣任务 0 项");
    await expect(dialog).toContainText("人工任务 · 仅供预览");
    await expect(dialog.getByRole("button", { name: "保存计划" })).toBeEnabled();
    expect((await listPlans(page, { actionId: tasks.scan, managementKind: "user" })).plans).toHaveLength(0);
    expect(await call(page, "automations.plans.history", { limit: 1 })).toMatchObject({ occurrences: [] });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "继续编辑" }).click();
    await expect(dialog.getByLabel("补充指令")).toHaveValue("初版草稿");
    await dialog.getByRole("button", { name: "保存计划" }).click();
    await expect(dialog).toBeHidden();
    const detail = page.getByTestId("rule-detail");
    await expect(detail.getByLabel("同时派遣上限")).toHaveValue("3");
    await expect(detail.getByLabel("包括已到期任务")).toBeChecked();
    await expect(detail.getByLabel("任务派遣窗口")).toHaveValue(JSON.stringify("week"));
    const [plan] = (await listPlans(page, { actionId: tasks.scan, managementKind: "user" })).plans;
    await detail.getByLabel("补充指令").fill("并发时保留这份输入");
    await expect(detail.getByRole("button", { name: "保存调整" })).toBeEnabled();
    expect(
      await call(page, "automations.plans.update", {
        ...operation(plan!),
        patch: { "params.instructions": "另一端已保存", "params.maxConcurrent": 2 },
      }),
    ).toMatchObject({ outcome: "completed" });
    await expect(detail.getByText("当前值：另一端已保存", { exact: true })).toBeVisible();
    await expect(detail.getByText("本次修改：并发时保留这份输入", { exact: true })).toBeVisible();
    await expect(detail.getByLabel("补充指令")).toHaveValue("并发时保留这份输入");
    await detail.getByRole("button", { name: "按当前修订继续编辑" }).click();
    await detail.getByRole("button", { name: "保存调整" }).click();
    await expect
      .poll(() => readPlan(page, plan!.planId))
      .toMatchObject({
        policy: {
          fieldValues: {
            "params.instructions": { safeValue: "并发时保留这份输入" },
            "params.maxConcurrent": { safeValue: 2 },
          },
        },
      });
    // The engine can expose the revision while the editing window still owns the draft.
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "计划已更新" })).toBeVisible();
    await expect(detail.getByRole("button", { name: "保存调整" })).toBeDisabled();
    await expect(detail.getByLabel("补充指令")).toHaveValue("并发时保留这份输入");
  } finally {
    await close();
  }
});

test("AW3：暂停规则的手动请求断线后从原意图核实", async () => {
  const { page, close } = await openApp();
  const title = "手动核实的提醒";
  try {
    await engineReady(page);
    const plan = await reminder(page, title, "notification", "paused");
    await openPlanDirectory(page);
    await rowFor(page, plan.planId).getByTestId("rule-row").click();
    const requests: { intentId: string; idempotencyKey: string }[] = [];
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON() as {
        capability: string;
        input: { intentId: string };
        idempotencyKey: string;
      };
      if (request.capability !== "automations.plans.runNow") return route.continue();
      requests.push({ intentId: request.input.intentId, idempotencyKey: request.idempotencyKey });
      if (requests.length > 1) return route.continue();
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort();
    });
    const detail = page.getByTestId("rule-detail");
    await detail.getByRole("button", { name: "立即运行", exact: true }).click();
    const confirm = page.getByRole("dialog", { name: "立即运行" });
    await confirm.getByRole("button", { name: "确认立即运行" }).click();
    await confirm.getByRole("button", { name: "核对原请求" }).click();
    await expect(confirm).toBeHidden();
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual(requests[0]);
    const records = await history(page, plan);
    expect(records).toMatchObject([{ timing: { trigger: "manual" } }]);
    await detail.getByRole("button", { name: "查看触发记录" }).click();
    await openOccurrence(page, records[0]!.occurrenceId);
    await expect(page.getByTestId("occurrence-detail")).toContainText("立即运行");
    expect(await readPlan(page, plan.planId)).toMatchObject({ revision: plan.revision, intent: "paused" });
  } finally {
    await close();
  }
});

test("AW3：独立 Web 窄容器保留编辑内容和返回焦点", async () => {
  const { page, close } = await openApp();
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    const plan = await reminder(page, "独立窄屏");
    const access = await createWebAccess(page, await startLocalHost(page), "自动化测试");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await connectWebWorkbench(web, access.link);
    await web.getByTestId("workbench-nav-button").click();
    await web.getByTestId("workbench-drawer").getByRole("button", { name: "自动化", exact: true }).click();
    const row = rowFor(web, plan.planId).getByTestId("rule-row");
    await row.click();
    const detail = web.getByTestId("rule-detail");
    await expect(detail.getByLabel("Cron 表达式")).toHaveValue("0 9 1 * *");
    await detail.getByLabel("提醒文本").fill("窄工作台输入");
    expect(await detail.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await detail.getByRole("button", { name: "保存调整" }).click();
    await expect
      .poll(() => readPlan(page, plan.planId))
      .toMatchObject({ policy: { fieldValues: { "params.text": { safeValue: "窄工作台输入" } } } });
    await expect(web.locator("[data-sonner-toast]").filter({ hasText: "计划已更新" })).toBeVisible();
    await detail.getByRole("heading", { level: 2 }).focus();
    await web.keyboard.press("Escape");
    await expect(web.locator('dialog[data-testid="plan-pane"][open]')).toHaveCount(0);
    await expect(row).toBeFocused();
  } finally {
    await browser?.close();
    await close();
  }
});

test("计划改期后核对原触发记录", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    await call(page, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
    const { plans } = await listPlans(page, { actionId: tasks.scan });
    const plan = await create(page, {
      actionId: domain.reminder,
      target: plans[0]!.target,
      trigger: interval(3),
      intent: "enabled",
      params: { text: "核对改期前的提醒", mode: "notification" },
    });
    const completed = async () =>
      (await history(page, plan)).find((row) => row.timing.trigger === "scheduled" && row.state === "completed");
    await expect.poll(completed, { timeout: 20_000 }).toBeDefined();
    const original = (await completed())!;
    if (original.timing.trigger !== "scheduled" || !original.actualAt) throw new Error("缺少原定或实际触发时间");
    const center = await openPlanDirectory(page);
    await center.getByLabel("搜索计划").fill(plan.title);
    const row = rowFor(page, plan.planId).getByTestId("rule-row");
    await row.click();
    const detail = page.getByTestId("rule-detail");
    await detail.getByLabel("运行频率").fill("600");
    await detail.getByRole("button", { name: "暂停", exact: true }).click();
    await page.getByRole("button", { name: "继续编辑" }).click();
    await expect(detail.getByLabel("运行频率")).toHaveValue("600");
    await detail.getByRole("button", { name: "保存调整" }).click();
    const read = () => readPlan(page, plan.planId);
    await expect.poll(read).toMatchObject({ policy: { fieldValues: { "trigger.every": { safeValue: 600 } } } });
    await expect(detail.getByRole("button", { name: "保存调整" })).toBeDisabled();
    await detail.getByRole("button", { name: "暂停", exact: true }).click();
    await page.getByRole("button", { name: "确认暂停" }).click();
    await expect.poll(read).toMatchObject({ intent: "paused", nextAt: null });
    await expect(detail.getByRole("button", { name: "撤销", exact: true })).toBeVisible();
    await detail.getByRole("button", { name: "删除计划", exact: true }).click();
    const cancel = page.getByRole("dialog", { name: "删除计划" }).getByRole("button", { name: "取消" });
    await expect(cancel).toBeFocused();
    await cancel.click();
    await detail.getByRole("button", { name: "查看触发记录" }).click();
    await openOccurrence(page, original.occurrenceId);
    const record = page.getByTestId("occurrence-detail");
    await expect(page.locator("dialog:modal")).toHaveCount(1);
    await expect(record.locator("time").first()).toHaveAttribute("datetime", original.timing.scheduledFor);
    await expect(record.locator("time").nth(1)).toHaveAttribute("datetime", original.actualAt);
    await expect(record).toContainText("通知已送达");
    await expect(record).not.toContainText(/计划 ID|发生 ID|计划修订|Asia\/Taipei|UTC/);
    expect((await occurrenceDetail(page, original.occurrenceId)).occurrence).toMatchObject({
      timing: original.timing,
      actualAt: original.actualAt,
      plan: original.plan,
    });
    await page.keyboard.press("Escape");
    await expect(occurrenceTrigger(page, original.occurrenceId)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(detail).toContainText("已暂停");
    await expect(page.locator("dialog:modal")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(row).toBeFocused();
    await expect(center.getByLabel("搜索计划")).toHaveValue(plan.title);
  } finally {
    await close();
  }
});

test("自动化中心新建每周任务提醒按资料库日期取星期", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    await call(page, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
    const task = await call<TaskDto>(page, "tasks.create", { title: "跨日每周提醒", type: "human" });
    const center = await openPlanDirectory(page);
    await center.getByRole("button", { name: "新建计划" }).click();
    const dialog = page.getByRole("dialog", { name: "新建计划" });
    await dialog.getByRole("combobox", { name: "动作", exact: true }).selectOption(tasks.reminder);
    await dialog.getByRole("combobox", { name: "任务", exact: true }).selectOption(task.id);
    const rule = dialog.getByRole("combobox", { name: "重复规则" });
    await expect(rule.locator("option")).toHaveText(["一次性", "每日", "每周"]);
    await rule.selectOption("weekly");
    await fillDate(dialog, "2099-01-01T00:30");
    await dialog.getByRole("button", { name: "预览计划" }).click();
    await dialog.getByRole("button", { name: "保存计划" }).click();
    await expect(dialog).toBeHidden();
    const [created] = (await listPlans(page, { reminderTaskId: task.id })).plans;
    expect(created).toMatchObject({ intent: "paused" });
    expect(await readPlan(page, created!.planId)).toMatchObject({
      policy: {
        fieldValues: {
          "trigger.frequency": { safeValue: "weekly" },
          "trigger.startOn": { safeValue: "2099-01-01" },
          "trigger.time": { safeValue: "00:30" },
          "trigger.weekdays": { safeValue: [4] },
        },
      },
    });
  } finally {
    await close();
  }
});

test("AW5：筛选原发生和逐项效果，重新读取不会再次发送通知", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const title = "检查原通知效果";
    const plan = await reminder(page, title);
    const unrelated = await run(page, await reminder(page, "另一计划的通知"));
    const occurrence = await run(page, plan);
    await expect.poll(async () => (await occurrenceDetail(page, occurrence.occurrenceId)).effects.length).toBe(1);
    const detail = await inspect(page, plan, occurrence);
    const effect = detail.locator("[data-effect-id]");
    await expect(effect).toHaveCount(1);
    await expect(effect).toContainText("提醒通知");
    await expect(effect).toContainText("已完成");
    await detail.getByRole("button", { name: "重新读取触发记录" }).click();
    await expect(effect).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(occurrenceRow(page, occurrence.occurrenceId)).toBeFocused();
    await openOccurrence(page, occurrence.occurrenceId);
    await expect(detail).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(occurrenceTrigger(page, occurrence.occurrenceId)).toBeFocused();
    await expect(occurrenceRow(page, unrelated.occurrenceId)).toHaveCount(0);
    expect(await history(page, plan)).toMatchObject([{ occurrenceId: occurrence.occurrenceId }]);
    const notices = await call<{ title: string }[]>(page, "notifications.list", {});
    expect(notices.filter((notice) => notice.title === title)).toHaveLength(1);
  } finally {
    await close();
  }
});

test("AW4 AU16 专注来源与中心共享计划修订和下次时间", async () => {
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    const focus = page.getByTestId("card-focus");
    await focus.getByTestId("focus-start").click();
    const readFocus = () =>
      call<{ running: boolean; endsAt: string | null; plan: { planId: string; revision: string } }>(
        page,
        "home.focus.get",
        {},
      );
    await expect.poll(readFocus).toMatchObject({ running: true, plan: { planId: expect.any(String) } });
    const source = await readFocus();
    const read = () => call<Plan>(page, "automations.plans.read", { planId: source.plan.planId });
    expect(await read()).toMatchObject({ ...source.plan, intent: "enabled", nextAt: source.endsAt });
    const eligible = (await listPlans(page, { state: "scheduled" })).plans.filter((plan) => plan.nextAt);
    eligible.sort((a, b) => a.nextAt!.localeCompare(b.nextAt!) || a.planId.localeCompare(b.planId));
    const { planId, revision, nextAt } = eligible[0]!;
    expect(await call(page, "automations.plans.summary", {})).toMatchObject({ next: { planId, revision, nextAt } });
    await focus.getByRole("button", { name: "在自动化中心管理计划" }).click();
    const inspector = page.getByTestId("rule-detail");
    await expect(inspector.getByRole("heading", { name: "专注计时" })).toBeVisible();
    await inspector.getByRole("button", { name: "暂停", exact: true }).click();
    await page.getByRole("dialog", { name: "暂停" }).getByRole("button", { name: "确认暂停" }).click();
    await expect(page.locator("dialog:modal")).toHaveCount(1);
    await expect.poll(read).toMatchObject({ planId: source.plan.planId, intent: "paused", nextAt: null });
    expect(await readFocus()).toMatchObject({
      running: false,
      plan: { planId: source.plan.planId, revision: (await read()).revision },
    });
    await inspector.getByRole("button", { name: "打开来源专注", exact: true }).press("Enter");
    await expect(focus.getByTestId("focus-start")).toBeVisible();
    await focus.getByTestId("focus-start").click();
    await expect.poll(read).toMatchObject({ planId: source.plan.planId, intent: "enabled" });
  } finally {
    await close();
  }
});

test("AW6 AU16 AU17 获邀 Web 在任务来源管理原提醒，停用来源时中心显示准确状态", async ({
  browserName: _browserName,
}) => {
  const { page: desktop, close } = await openApp();
  let browser: Browser | undefined;
  try {
    await engineReady(desktop);
    const task = await call<{ id: string }>(desktop, "tasks.create", { title: "核对采购付款", type: "human" });
    const scheduledFor = tomorrow();
    const reminder = await taskReminder(desktop, task.id, scheduledFor, "paused");
    const { planId } = reminder;
    const read = () => call<Plan>(desktop, "automations.plans.read", { planId });

    browser = await chromium.launch();
    const web = await invitePlans(desktop, browser);
    for (const client of [desktop, web]) {
      await openPlanDirectory(client);
      await rowFor(client, planId).getByTestId("rule-row").click();
    }
    const detail = web.getByTestId("rule-detail");
    await detail.getByRole("button", { name: "打开来源任务" }).click();
    const reminderTrigger = web.getByTestId("task-reminders");
    await reminderTrigger.click();
    const reminders = web.getByTestId("detail-reminders");
    const sourceRow = reminders.locator(`[data-plan-id="${planId}"]`);
    await sourceRow.getByRole("switch", { name: /启用提醒/ }).click();
    await expect.poll(read).toMatchObject({ planId, intent: "enabled", nextAt: scheduledFor });
    const enabled = await read();
    expect(enabled.revision).not.toBe(reminder.revision);
    await expect(rowFor(desktop, planId).locator("time")).toHaveAttribute("datetime", scheduledFor);
    await reminders.getByRole("button", { name: "在自动化中查看" }).click();
    await expect(rowFor(web, planId).locator("time")).toHaveAttribute("datetime", scheduledFor);

    await call(desktop, "plugins.setEnabled", { id: "tasks", enabled: false });
    await expect(detail).toContainText("来源插件未启用");
    await expect(detail.getByRole("button", { name: "打开来源任务" })).toHaveCount(0);
    expect(await read()).toMatchObject({
      planId,
      revision: enabled.revision,
      nextAt: null,
      availability: { state: "blocked", reason: "plugin-disabled" },
    });
    await detail.getByRole("button", { name: "暂停", exact: true }).click();
    await web.getByRole("button", { name: "确认暂停" }).click();
    await expect.poll(read).toMatchObject({ planId, intent: "paused", nextAt: null });
    await expect(detail.getByRole("button", { name: "暂停", exact: true })).toHaveCount(0);
    await expect(detail.getByRole("button", { name: "撤销", exact: true })).toHaveCount(0);
    await expect(web.locator("[data-sonner-toast]").filter({ hasText: "计划已暂停" })).toBeVisible();
    await expect(
      web
        .locator("[data-sonner-toast]")
        .filter({ hasText: "计划已暂停" })
        .locator("button")
        .filter({ hasText: "撤销" }),
    ).toHaveCount(0);

    await call(desktop, "plugins.setEnabled", { id: "tasks", enabled: true });
    await expect(detail.getByRole("button", { name: "打开来源任务" })).toBeVisible();
    await detail.getByRole("button", { name: "打开来源任务" }).click();
    await reminderTrigger.click();
    await expect(sourceRow).toContainText("已暂停");
    expect(await read()).toMatchObject({ policy: { fieldValues: { "trigger.at": { safeValue: scheduledFor } } } });
  } finally {
    await browser?.close();
    await close();
  }
});

test("同一 Vault 的双端目录列出每个来源并同步修订", async () => {
  test.setTimeout(90_000);
  await openDomainPlans(
    async ({ page, mail, git, gitPull, ssh }) => {
      const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
      const task = await call<TaskDto>(page, "tasks.create", {
        title: "双端原任务",
        type: "agent",
        execution: { spaceId: space!.id, provider: "codex" },
      });
      const scheduledFor = new Date(Date.now() + 86_400_000).toISOString();
      const reminder = await taskReminder(page, task.id, scheduledFor);
      const followUp = await create(page, {
        actionId: tasks.followUp,
        target: { kind: "task", id: task.id },
        trigger: once(scheduledFor),
        params: {},
        intent: "enabled",
      });
      const [spaceVersion] = await call<{ id: string; revision: number }[]>(page, "homecli.workspaces.local.list", {});
      const session = await call<{ id: string }>(page, "homecli.sessions.launch", {
        provider: "shell",
        spaceId: spaceVersion!.id,
        spaceRevision: spaceVersion!.revision,
        command: "sleep 90",
        requestId: randomUUID(),
      });
      const observations = [];
      for (const [title, target] of [
        ["任务观察", { kind: "task", id: task.id }],
        ["会话观察", { kind: "homecli-observation", id: session.id }],
      ] as const) {
        const actionId = target.kind === "task" ? domain.taskObserve : domain.homecliObserve;
        observations.push(
          await create(page, {
            actionId,
            target,
            trigger: interval(60),
            params: { title, condition: "change" },
            intent: "enabled",
          }),
        );
      }
      const { plan: focus } = await call<{ plan: Pick<Plan, "planId" | "revision"> }>(page, "home.focus.update", {
        action: "start",
      });
      const generic = await create(page, {
        actionId: domain.reminder,
        target: { kind: "vault", id: reminder.owner.vaultId },
        trigger: { kind: "cron", expression: "0 0 1 1 *" },
        params: { text: "规则提醒" },
        intent: "paused",
      });
      const book = await call<{ id: string; revision: string }>(page, "ledger.books.create", {
        name: "双端账本",
        defaultCurrency: "TWD",
        firstAccount: { name: "银行", type: "bank" },
      });
      const { accounts, businessDate } = await call<{ accounts: { id: string }[]; businessDate: string }>(
        page,
        "ledger.accounts.list",
        { bookId: book.id },
      );
      const { plan: ledger } = await call<{ plan: Plan }>(page, "ledger.recurring.create", {
        bookId: book.id,
        expectedRevision: book.revision,
        rule: {
          id: randomUUID(),
          title: "双端账本计划",
          type: "expense",
          accountId: accounts[0]!.id,
          currency: "TWD",
          amountMinor: "7500",
          startOn: new Date(Date.parse(businessDate) + 86_400_000).toISOString().slice(0, 10),
          frequency: "monthly",
          memo: null,
        },
      });

      const browser = await chromium.launch();
      try {
        const web = await invitePlans(page, browser);
        const known = [
          mail.planId,
          git.planId,
          gitPull.planId,
          ssh.planId,
          reminder.planId,
          followUp.planId,
          ...observations.map(({ planId }) => planId),
          focus.planId,
          generic.planId,
          ledger.planId,
        ];
        const [desktopDirectory, webDirectory] = await Promise.all([openPlanDirectory(page), openPlanDirectory(web)]);
        const project = async (client: Page) =>
          (await listPlans(client)).plans
            .filter(({ planId }) => known.includes(planId))
            .map(({ planId, revision, source }) => ({ planId, revision, source }))
            .sort((a, b) => a.planId.localeCompare(b.planId));
        expect((await project(page)).map(({ planId }) => planId)).toEqual(
          [...known].sort((a, b) => a.localeCompare(b)),
        );
        expect(await project(web)).toEqual(await project(page));
        for (const center of [desktopDirectory, webDirectory])
          for (const planId of known) {
            await expect(center.locator(`[data-plan-id="${planId}"]`)).toBeVisible();
          }

        for (const [author, stale, observing] of [
          [page, web, webDirectory],
          [web, page, desktopDirectory],
        ] as const) {
          const snapshot = await readPlan(stale, reminder.planId);
          const newDate = new Date(Date.parse(snapshot.nextAt!) + 3_600_000).toISOString();
          const patch = { "trigger.at": newDate };
          const current = await call<{ plan: Plan }>(author, "automations.plans.update", {
            ...operation(snapshot),
            patch,
          });
          expect(current.plan).toMatchObject({ planId: snapshot.planId, nextAt: newDate });
          expect(current.plan.revision).not.toBe(snapshot.revision);
          await expect(observing.locator(`[data-plan-id="${reminder.planId}"] time`)).toHaveAttribute(
            "datetime",
            newDate,
          );
          for (const method of ["update", "pause", "delete"]) {
            expect(
              await call(stale, "automations.plans." + method, {
                ...operation(snapshot),
                ...(method === "update" && { patch }),
              }),
            ).toMatchObject({
              outcome: "not-accepted",
              error: { kind: "revision-conflict", currentRevision: current.plan.revision },
            });
          }
          expect(await readPlan(stale, reminder.planId)).toMatchObject({
            revision: current.plan.revision,
            intent: "enabled",
          });
        }
        const pause = await call<{ plan: Plan }>(
          web,
          "automations.plans.pause",
          operation(await readPlan(web, reminder.planId)),
        );
        expect(pause.plan).toMatchObject({ intent: "paused" });
        await expect(rowFor(page, reminder.planId)).toContainText("已暂停");
        expect(await call(page, "automations.plans.delete", operation(pause.plan))).toMatchObject({
          outcome: "completed",
        });
        await expect(webDirectory.locator(`[data-plan-id="${reminder.planId}"]`)).toHaveCount(0);
      } finally {
        await browser.close();
      }
    },
    { homecli: true, ledger: true },
  );
});

test("停用、换实例和切库后受阻状态正确，删除的计划不复活", async () => {
  test.setTimeout(300_000);
  await openDomainPlans(
    async ({
      page,
      vault,
      sandbox,
      mail,
      git,
      gitPull,
      ssh,
      samples,
      saveMail,
      configureGit,
      alternateRemote,
      deliverMail,
      mailAccountId,
    }) => {
      const read = (plan: PlanRef) => readPlan(page, plan.planId);
      const original = samples();
      await expect
        .poll(async () => (await read(mail))!.lastOccurrence?.state, { timeout: 75_000, intervals: [1_000] })
        .toMatch(/^(completed|no-change)$/);
      expect(samples().mail).toBeGreaterThan(original.mail);
      const firstMail = (await read(mail))!.lastOccurrence!;
      const previousMailReads = samples().mail;
      const uid = deliverMail();
      await expect
        .poll(
          async () => {
            const current = (await read(mail))!.lastOccurrence;
            return current?.occurrenceId === firstMail.occurrenceId ? null : current;
          },
          { timeout: 75_000, intervals: [1_000] },
        )
        .toMatchObject({ state: "completed" });
      expect(samples().mail).toBeGreaterThan(previousMailReads);
      expect(await call(page, "mail.messages.latest", { accountId: mailAccountId, folder: "INBOX" })).toMatchObject({
        message: { uid },
      });
      expect(samples().git).toBeGreaterThan(original.git);
      expect(samples().ssh).toBeGreaterThan(original.ssh + 1);
      const firstGit = (await read(git))!.lastOccurrence!;
      expect(firstGit.occurrenceId).toBeTruthy();
      await call(page, "plugins.setEnabled", { id: "versioning", enabled: false });
      try {
        expect(await read(git)).toMatchObject({
          intent: "enabled",
          nextAt: null,
          availability: { state: "blocked", reason: "plugin-disabled" },
        });
      } finally {
        await call(page, "plugins.setEnabled", { id: "versioning", enabled: true });
      }
      const task = await call<TaskDto>(page, "tasks.create", { title: "删除后不投递" });
      const deleted = await taskReminder(page, task.id, new Date(Date.now() + 60_000).toISOString());
      expect(await call(page, "automations.plans.delete", operation(deleted))).toMatchObject({ outcome: "completed" });
      const { accounts } = await call<{ accounts: { accountId: string; revision: string }[] }>(
        page,
        "mail.accounts.list",
        {},
      );
      const key = {
        accountId: mailAccountId,
        expectedRevision: accounts.find((item) => item.accountId === mailAccountId)!.revision,
      };
      const { impactKey } = await call<{ impactKey: string }>(page, "mail.accounts.previewRemoval", key);
      await call(page, "mail.accounts.remove", { ...key, impactKey });
      const monitor = await call<MonitorPanelRun>(page, "ssh.monitor.panels.run", { id: ssh.target.id });
      await call(page, "ssh.monitor.panels.delete", { id: monitor.id, expectedRevision: monitor.revision });
      await configureGit(alternateRemote);
      // Both builtin intents follow the source configuration.
      expect(await call(page, "automations.plans.pause", operation(await read(gitPull)))).toMatchObject({
        outcome: "completed",
      });
      expect((await occurrenceDetail(page, firstGit.occurrenceId)).occurrence).toMatchObject({
        occurrenceId: firstGit.occurrenceId,
        plan: { planId: git.planId, revision: git.revision },
      });
      const replacement = await saveMail("replacement");
      const replacementPlan = (
        await listPlans(page, {
          actionId: "mail.sync.refresh",
          sourceObject: { kind: "mail-account", id: replacement.accountId },
        })
      ).plans[0]!;
      expect(replacementPlan.planId).not.toBe(mail.planId);
      expect(await call(page, "automations.plans.pause", operation(replacementPlan))).toMatchObject({
        outcome: "completed",
      });
      const afterSetup = samples();
      const open = async (location: string, kind: "new" | "open", readOnly = false) => {
        expect(
          await page.evaluate(
            ({ location, kind, readOnly }) => window.huhuHost.vault.open(location, { kind, readOnly }),
            { location, kind, readOnly },
          ),
        ).toMatchObject({ ok: true });
        await page.reload();
        await engineReady(page);
      };
      const clone = path.join(sandbox, "copy");
      const other = path.join(sandbox, "other");
      mkdirSync(other);
      await open(other, "new");
      expect((await listPlans(page)).plans.map(({ planId }) => planId)).not.toContain(git.planId);
      const paths = [".huhu/vault.json", AUTOMATION_DATABASE_PATH];
      for (const file of paths) {
        mkdirSync(path.dirname(path.join(clone, file)), { recursive: true });
        copyFileSync(path.join(vault, file), path.join(clone, file));
      }
      seedPluginPreferences(clone, { versioning: true });
      await open(clone, "open");
      // A copied directory has its own physical instance and cannot read the original plans.
      expect(await read(git)).toBeNull();
      expect((await listPlans(page)).plans.map((p) => p.planId)).not.toContain(git.planId);
      // Give the copy's own device-bound scan a foreign machine identity with its Engine closed.
      const [localScan] = (await listPlans(page, { actionId: tasks.scan, managementKind: "builtin" })).plans;
      expect(localScan!.owner.scope).toBe("device");
      const scanHistory = await history(page, localScan!);
      await open(other, "open");
      const copiedDb = new DatabaseSync(path.join(clone, AUTOMATION_DATABASE_PATH));
      try {
        const foreign = randomUUID();
        expect(
          copiedDb
            .prepare(
              "UPDATE plans SET owner_machine=?, payload=json_set(payload,'$.owner.machineId',?) WHERE plan_id=? AND owner_scope='device'",
            )
            .run(foreign, foreign, localScan!.planId).changes,
        ).toBe(1);
      } finally {
        copiedDb.close();
      }
      await open(clone, "open");
      expect(await read(localScan!)).toMatchObject({
        nextAt: null,
        availability: { state: "blocked", reason: "foreign-owner" },
      });
      expect(await history(page, localScan!)).toEqual(scanHistory);
      await open(vault, "open", true);
      expect(await read(git)).toMatchObject({ nextAt: null, availability: { state: "blocked", reason: "read-only" } });
      await open(vault, "open");
      for (const plan of [deleted, mail, ssh]) {
        expect(await read(plan)).toMatchObject({ state: "retired", nextAt: null });
        expect((await listPlans(page)).plans.map(({ planId }) => planId)).not.toContain(plan.planId);
      }
      const completedOldCycle = Date.now() + 62_000;
      const next = (await read(git))!.lastOccurrence;
      await expect
        .poll(async () => (await read(git))!.lastOccurrence?.occurrenceId, { timeout: 45_000 })
        .not.toBe(next?.occurrenceId);
      await expect.poll(Date.now, { timeout: 68_000, intervals: [1_000] }).toBeGreaterThan(completedOldCycle);
      expect(samples()).toEqual(afterSetup);
      expect(await history(page, deleted)).toEqual([]);
      expect(
        (await call<{ occurrence?: { planId: string } }[]>(page, "notifications.list", {})).filter(
          (notice) => notice.occurrence?.planId === deleted.planId,
        ),
      ).toEqual([]);
    },
  );
});

test("旧提醒候选取消，评论效果中断后按原发生核实", async () => {
  test.setTimeout(100_000);
  const { page, vault, close } = await openApp();
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    const task = await call<TaskDto>(page, "tasks.create", { title: "提醒与评论的原任务", type: "human" });
    const oldSlot = new Date(Date.now() + 8_000).toISOString();
    const reminder = await taskReminder(page, task.id, oldSlot);
    expect(
      await call(page, "automations.plans.update", { ...operation(reminder), patch: { "trigger.at": tomorrow() } }),
    ).toMatchObject({ outcome: "completed" });
    const plan = await create(page, {
      actionId: domain.taskObserve,
      target: { kind: "task", id: task.id },
      trigger: interval(1),
      intent: "enabled",
      params: { title: "观察后的原评论", effect: "comment", condition: "open", seconds: 1, repeat: false },
    });
    const comments = async () =>
      (await call<TaskDto>(page, "tasks.read", { id: task.id })).comments.filter(
        ({ event }) => event === "observation",
      );
    await expect.poll(comments, { timeout: 20_000 }).toHaveLength(1);
    await expect.poll(async () => (await history(page, plan)).some((row) => row.state === "completed")).toBe(true);
    const original = (await history(page, plan)).find((row) => row.state === "completed")!;
    const before = await comments();
    const comment = (await occurrenceDetail(page, original.occurrenceId)).effects.find(
      (effect) => effect.safeSummary === "任务评论",
    )!;
    interruptCommentAcknowledgement(vault, original, comment.effectId);
    expect(await call(page, "automations.plans.pause", operation(plan))).toMatchObject({ outcome: "completed" });
    browser = await chromium.launch();
    const web = await invitePlans(page, browser);
    for (const client of [page, web]) {
      const inspector = await inspect(client, plan, original);
      await expect(inspector).toHaveAttribute("data-occurrence-id", original.occurrenceId);
      await expect(inspector.locator(`[data-effect-id="${comment.effectId}"]`)).toContainText("待核实");
    }
    await web.getByRole("button", { name: "核实该效果" }).click();
    for (const client of [web, page]) {
      const inspector = client.getByTestId("occurrence-detail");
      if (client === page) await inspector.getByRole("button", { name: "重新读取触发记录" }).click();
      await expect(inspector.locator(`[data-effect-id="${comment.effectId}"]`)).toContainText("已完成");
    }
    expect(await comments()).toEqual(before);
    expect(before).toMatchObject([{ id: expect.any(String), body: "观察后的原评论：待推进" }]);
    await expect.poll(Date.now, { timeout: 12_000 }).toBeGreaterThan(Date.parse(oldSlot));
    expect(await history(page, reminder)).toEqual([]);
    expect((await call<{ title: string }[]>(page, "notifications.list", {})).map(({ title }) => title)).not.toContain(
      "任务提醒：提醒与评论的原任务",
    );
  } finally {
    try {
      await browser?.close();
    } finally {
      await close();
    }
  }
});

test("AW3：保存请求在途时退出不被取消，响应返回后桌面进程退出", async () => {
  test.setTimeout(90_000);
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ homecli: true }));
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let createHeld = false;
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    const editor = await draftDialog(page, domain.prompt);
    const [space] = await call<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
    await editor.getByRole("combobox", { name: "工作区", exact: true }).selectOption(space!.id);
    await editor.getByRole("combobox", { name: "Agent", exact: true }).selectOption({ label: "claude" });
    await editor.getByLabel("提示词", { exact: true }).fill("请整理本周的工作记录，写成周报。");
    await editor.getByRole("button", { name: "预览计划" }).click();
    await page.route("**/api/v1/call", async (route) => {
      if (!route.request().postData()?.includes("automations.plans.createUser")) return route.fallback();
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      expect(await response.json()).toMatchObject({ ok: true, data: { outcome: "completed" } });
      createHeld = true;
      await held;
      await route.fulfill({ response });
    });
    await editor.getByRole("button", { name: "保存计划" }).click();
    await expect.poll(() => createHeld).toBe(true);
    await observeTaskQuit(app, vault);
    const exited = new Promise<"exited">((resolve) => app.process().once("exit", () => resolve("exited")));
    await app.evaluate(({ app }) => app.quit());
    // 请求仍在途时退出检查应等待，而不是立即回答“留下”。
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    expect(app.process().exitCode).toBeNull();
    expect(app.process().signalCode).toBeNull();
    release();
    const outcome = await Promise.race([
      exited,
      new Promise<"still-running">((resolve) => setTimeout(() => resolve("still-running"), 12_000)),
    ]);
    expect(outcome).toBe("exited");
  } finally {
    release();
    await close().catch(() => undefined);
    rmTree(vault);
  }
});

test("任务解锁至自动派发仅受理一次", async () => {
  test.setTimeout(100_000);
  const title = "验证解锁后的派发";
  const result = "解锁后的任务只运行一轮";
  await withTaskCodex(
    () => ({ result }),
    async ({ desktop: { page }, call, responses }) => {
      const before = await call<TaskDto>("tasks.create", { title: "核对扫描所需资料" });
      const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
      const task = await call<TaskDto>("tasks.create", {
        title,
        body: "把已解锁的任务交给本地夹具",
        type: "agent",
        tags: ["unlock-once"],
        prerequisiteIds: [before.id],
        execution: { spaceId: space!.id, provider: "codex", target: { mode: "new" } },
      });
      const { plans } = await listPlans(page, { actionId: tasks.scan });
      const draft: PlanDraft = {
        actionId: tasks.scan,
        target: plans[0]!.target,
        intent: "enabled",
        trigger: { kind: "cron", expression: "0 0 1 1 *" },
        params: { tags: "unlock-once", includeUnscheduled: true },
      };
      const plan = await create(page, draft);
      const preview = () => call("automations.plans.preview", draft);
      const runs = () => call<{ dispatchId: string; runId: string }[]>("tasks.dispatch.list", { taskId: task.id });
      const receipt = (o: Occurrence) => call("tasks.automation.receipt", { operationRef: o.operationRef });
      expect(await preview()).toMatchObject({ safeSummary: expect.stringContaining("可派遣任务 0 项") });
      const locked = await run(page, plan);
      await expect
        .poll(() => receipt(locked))
        .toMatchObject({
          executions: [],
          skipped: expect.arrayContaining([expect.objectContaining({ taskId: task.id, reason: "task-blocked" })]),
        });
      expect(await runs()).toEqual([]);
      expect(responses.requests).toHaveLength(0);

      const rail = page.getByRole("navigation", { name: "功能图标栏" });
      await rail.getByRole("button", { name: "任务", exact: true }).click();
      const row = page
        .getByTestId("task-row")
        .filter({ has: page.getByRole("button", { name: "打开任务 核对扫描所需资料" }) });
      await row.getByTestId("task-status").click();
      await expect
        .poll(async () => (await call<TaskDto>("tasks.read", { id: before.id })).status, { timeout: 10_000 })
        .toBe("completed");
      expect(await preview()).toMatchObject({ safeSummary: expect.stringContaining("可派遣任务 1 项") });
      const key = randomUUID();
      const first = await run(page, plan, key);
      expect(await run(page, plan, key)).toEqual(first);
      await expect.poll(runs).toHaveLength(1);
      const { dispatchId, runId } = (await runs())[0]!;
      await expect
        .poll(() => receipt(first))
        .toMatchObject({ executions: [{ receipt: { taskId: task.id, dispatchId, runId } }] });

      await page.getByRole("button", { name: `打开任务 ${title}`, exact: true }).click();
      const detail = page.getByTestId("task-detail");
      const managed = detail.getByTestId("managed-task-run");
      await expect(managed).toHaveAttribute("data-run-id", runId);
      await managed.getByRole("button", { name: "展开结果", exact: true }).click();
      await expect(managed.getByTestId("managed-run-result")).toContainText(result, { timeout: 45_000 });
      await expect
        .poll(async () => (await history(page, plan)).find((row) => row.occurrenceId === first.occurrenceId)?.state, {
          timeout: 45_000,
        })
        .toBe("completed");
      const repeated = await run(page, plan);
      await expect.poll(() => receipt(repeated)).toMatchObject({ executions: [] });
      expect(await runs()).toMatchObject([{ dispatchId, runId }]);
      expect(await call<TaskDto>("tasks.read", { id: task.id })).toMatchObject({ status: "open", completedAt: null });

      await rail.getByRole("button", { name: "自动化", exact: true }).click();
      await page
        .getByRole("navigation", { name: "自动化导航" })
        .getByRole("button", { name: "运行结果", exact: true })
        .click();
      await page.getByRole("tab", { name: "计划运行回执", exact: true }).click();
      await openOccurrence(page, first.occurrenceId);
      const runDetail = page.getByTestId("occurrence-detail");
      await expect(runDetail).toHaveAttribute("data-operation-ref", first.operationRef);
      await runDetail.getByRole("button", { name: "查看任务 " + task.title }).click();
      await expect(managed).toHaveAttribute("data-run-id", runId);
      if (!(await managed.getByTestId("managed-run-result").isVisible()))
        await managed.getByRole("button", { name: "展开结果" }).click();
      await expect(managed.getByTestId("managed-run-result")).toContainText(result);
      expect(responses.requests).toHaveLength(1);
    },
    { requireProvider: true },
  );
});

test("任务月历选日创建和统一提醒", async () => {
  const { page, vault, close } = await openApp();
  try {
    await engineReady(page);
    await call(page, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
    const fixedNow = new Date("2099-04-10T04:00:00Z");
    const today = "2099-04-10";
    await page.clock.setFixedTime(fixedNow);
    await page.reload();
    await engineReady(page);
    const historical = await call<TaskDto>(page, "tasks.create", { title: "今日截止并完成", due: today });
    await call(page, "tasks.setStatus", {
      id: historical.id,
      expectedVersion: historical.version,
      status: "completed",
    });
    // The Engine has its own clock. Pin the completed fixture to the renderer's calendar day.
    const file = path.join(vault, historical.path);
    const originalFile = readFileSync(file, "utf8");
    const completedAt = new Date(fixedNow.getTime() - 60_000).toISOString();
    const fixedFile = originalFile.replace(/^completedAt: .*$/m, `completedAt: "${completedAt}"`);
    expect(fixedFile).not.toBe(originalFile);
    writeFileSync(file, fixedFile);
    expect(await call<TaskDto>(page, "tasks.read", { id: historical.id })).toMatchObject({ completedAt });

    await page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "任务", exact: true })
      .click();
    await page.getByTestId("task-nav-calendar").click();
    const active = page.locator('.tasks-views > [data-layer="active"]');
    const calendar = active.getByTestId("task-calendar");
    const day = active.getByTestId("calendar-day");
    await expect(calendar.locator('[aria-current="date"]')).toHaveAttribute("data-date", today);
    const both = day.locator(`[data-task-id="${historical.id}"]`);
    await expect(both).toHaveCount(1);
    const dueMark = both.locator('[data-calendar-mark="due"]');
    const completedMark = both.locator('[data-calendar-mark="completed"]');
    await expect(dueMark).toHaveText("截止");
    await expect(completedMark).toHaveText("完成");
    await expect(dueMark).toBeVisible();
    await expect(completedMark).toBeVisible();
    const todayCell = calendar.locator(`[data-date="${today}"]`);
    await expect(todayCell).toHaveAccessibleName(`${today} 有截止 有完成`);
    await expect(todayCell.locator('[data-calendar-mark="due"]')).toBeVisible();
    await expect(todayCell.locator('[data-calendar-mark="completed"]')).toBeVisible();

    const initialMonth = await calendar.getByTestId("calendar-month").textContent();
    await calendar.getByRole("button", { name: "下个月" }).click();
    await expect(calendar.getByTestId("calendar-month")).not.toHaveText(initialMonth!);
    const selected = calendar.locator('[data-date$="-04"]');
    await selected.click();
    const due = (await selected.getAttribute("data-date"))!;
    expect(due.slice(0, 7)).not.toBe(today.slice(0, 7));
    const title = "选日新建的两条提醒";
    await active.getByTestId("task-quick-title").fill(title);
    await active.getByTestId("task-quick-send").click();
    const taskButton = day.getByRole("button", { name: `打开任务 ${title}` });
    await expect(taskButton).toBeVisible();
    const source = (await call<TaskDto[]>(page, "tasks.list", { query: title }))[0]!;
    expect(source).toMatchObject({ title, due });
    await taskButton.click();
    await page.getByTestId("task-reminders").click();
    const reminders = page.getByTestId("detail-reminders");
    const scope = {
      limit: 10,
      sourcePlugin: "tasks",
      sourceObject: { kind: "task", id: source.id },
      actionId: tasks.reminder,
    };
    const taskPlans = async () => (await call<{ plans: Summary[] }>(page, "automations.plans.list", scope)).plans;
    const initial = { wall: "2099-04-13T09:30", instant: "2099-04-13T01:30:00.000Z" };
    const second = { wall: "2099-04-14T09:30", instant: "2099-04-14T01:30:00.000Z" };
    const revised = { wall: "2099-04-15T09:30", instant: "2099-04-15T01:30:00.000Z" };
    for (const { wall } of [initial, second]) {
      await reminders.getByRole("button", { name: "添加提醒", exact: true }).click();
      const add = page.getByRole("dialog", { name: "提醒计划" });
      await fillDate(add, wall);
      await add.getByRole("button", { name: "保存提醒", exact: true }).click();
      await expect(add.getByRole("button", { name: "添加提醒", exact: true })).toBeVisible();
    }
    await expect.poll(async () => (await taskPlans()).length).toBe(2);
    const plans = await taskPlans();
    const original = plans.find(({ nextAt }) => nextAt === initial.instant)!;
    const other = plans.find(({ nextAt }) => nextAt === second.instant)!;
    expect(original.planId).not.toBe(other.planId);
    const reminder = reminders.locator(`[data-plan-id="${original.planId}"]`);
    await reminder.getByRole("button", { name: "编辑提醒" }).click();
    await fillDate(reminders, revised.wall);
    await reminders.getByRole("button", { name: "应用更改" }).click();
    await expect(reminder.locator("time")).toHaveAttribute("datetime", revised.instant);
    const updated = await readPlan(page, original.planId);
    expect(updated?.revision).not.toBe(original.revision);
    await reminder.getByRole("switch", { name: /启用提醒/ }).click();
    await expect(reminder).toContainText("已暂停");
    const paused = await readPlan(page, original.planId);
    expect(paused).toMatchObject({
      planId: original.planId,
      intent: "paused",
      nextAt: null,
      policy: { fieldValues: { "trigger.at": { safeValue: revised.instant } } },
    });
    expect(paused?.revision).not.toBe(updated?.revision);
    expect(await readPlan(page, other.planId)).toMatchObject({ revision: other.revision, nextAt: second.instant });
    await reminder.getByRole("button", { name: "编辑提醒" }).click();
    await reminders.getByRole("button", { name: "在自动化中查看" }).click();
    const detail = page.getByTestId("rule-detail");
    await expect(page).toHaveURL(new RegExp("automation-plan=" + original.planId));
    await expect(detail).toContainText("已暂停");
    await expectDate(detail, revised.wall);
    await expect(detail.getByRole("button", { name: "恢复", exact: true })).toBeVisible();
    expect(await readPlan(page, original.planId)).toMatchObject({
      planId: original.planId,
      revision: paused!.revision,
    });
  } finally {
    await close();
  }
});

test("P36 来源停用期间零投递，P37 保留暂停意图", async () => {
  test.setTimeout(95_000);
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    await exerciseTaskReminderLifecycle(page, async (enabled) => {
      expect(await call(page, "plugins.setEnabled", { id: "tasks", enabled })).toMatchObject({
        desiredEnabled: enabled,
        runtimeState: enabled ? "active" : "inactive",
      });
    });
  } finally {
    await close();
  }
});
