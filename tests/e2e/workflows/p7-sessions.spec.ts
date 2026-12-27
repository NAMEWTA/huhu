import { expect, test, type Locator, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { seedCommitGraph } from "../../../packages/ui/test/commit-graph-fixture.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { startHcTargetWorkspaces } from "../../../plugins/homecli/test/fixtures/hc-target-workspaces.js";
import { startHcHistoryCore } from "../../../plugins/homecli/test/fixtures/hc-history-core.js";
import {
  diagnosticScrollTop,
  terminalIntersection,
} from "../../../plugins/homecli/test/fixtures/terminal-visibility.js";
import { openApp, rmTree, withPluginChoices } from "../helpers/launch.js";
import { withTaskCodex } from "../helpers/task-codex.js";
import { leaves, type WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";
import { capture } from "../helpers/p7-capture.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";
import { desktopCall, sshSidebar } from "../ssh/workbench.js";

const button = (scope: Page | Locator, name: string) => scope.getByRole("button", { name, exact: true });
const tab = (scope: Page | Locator, name: string) => scope.getByRole("tab", { name, exact: true });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const rail = (page: Page, name: string) => button(page.getByRole("navigation", { name: "功能图标栏" }), name);
const temp = () => realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-p7-sessions-")));
const record = (name: string, data: object) =>
  test.info().attach(name, { body: JSON.stringify(data, null, 2), contentType: "application/json" });

async function scene(page: Page, id: string, anchor: Locator) {
  await test.step(id, async () => {
    await expect(anchor).toBeVisible();
    await expect(anchor).toBeInViewport();
    await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1440, 900]);
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "claude");
    await expect(page.locator("html")).toHaveAttribute("data-density", "default");
    await expect(page.locator("html")).toHaveCSS("--font-size", "14px");
    if (process.env["HUHU_P7_CAPTURE"] === "1") await capture(page, id);
  });
}

async function identity(node: Locator, attribute: string) {
  await expect(node).toHaveAttribute(attribute, /.+/);
  return (await node.getAttribute(attribute))!;
}

function observe(page: Page) {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/v1/call") return;
    const { capability } = request.postDataJSON();
    if (typeof capability === "string") calls.push(capability);
  });
  return (...names: string[]) =>
    Object.fromEntries(names.map((name) => [name, calls.filter((item) => item === name).length]));
}

type Desktop = Awaited<ReturnType<typeof openApp>>;
async function desktop(
  plugins: Record<string, boolean>,
  run: (app: Desktop) => Promise<void>,
  prepare?: (root: string) => void,
  endpoint?: string,
) {
  test.setTimeout(150_000);
  // Never borrow the Core or the terminal identity of the process running Playwright.
  const app = await openApp(
    {
      HC_TERMINAL_ID: undefined,
      HC_ENDPOINT: undefined,
      HC_SESSION: undefined,
      HUHU_HOMECLI_CORE_ENDPOINT: endpoint,
      HUHU_HOMECLI_CORE_SESSION: endpoint ? "p7-fixture" : undefined,
      HUHU_HOMECLI_ISOLATED_CORE: "1",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
    },
    withPluginChoices(plugins, prepare),
  );
  try {
    await app.page.setViewportSize({ width: 1440, height: 900 });
    await app.page.emulateMedia({ colorScheme: "light" });
    await engineReady(app.page);
    await run(app);
  } finally {
    await app.close();
  }
}

type Server = Awaited<ReturnType<typeof startFakeSsh>>;
const station = "工作室 · 资料站";
const other = "预览站";
async function configure(page: Page, server: Server, name: string) {
  const { hostId } = await desktopCall<{ hostId: string }>(page, "ssh.hosts.configure", {
    name,
    host: "127.0.0.1",
    port: server.port,
    user: "fixture",
    authKind: "password",
    expectedRevision: null,
    credentials: [],
  });
  return hostId;
}

test("P7 U10 主机概况、命令、编辑和新建取消不连接或保存", async () => {
  const server = await startFakeSsh({ password: randomUUID() });
  try {
    await desktop({ ssh: true }, async ({ page }) => {
      const hostId = await configure(page, server, station);
      const count = observe(page);
      await rail(page, "远程连接").click();
      const module = page.getByTestId("ssh-module");
      const sidebar = await sshSidebar(page);
      await sidebar
        .getByRole("button", { name: /^工作室 · 资料站 127/ })
        .first()
        .click();
      await scene(page, "ssh", module.getByRole("heading", { name: station, exact: true }));
      const form = page.getByTestId("ssh-host-dialog");
      for (const [key, trigger, panel] of [
        ["ssh-quick", button(sidebar, "快速连接"), dialog(page, "快速连接")],
        ["ssh-create", button(sidebar, "新建主机"), form],
        ["ssh-edit", module.getByTestId("ssh-host-edit"), form],
        ["ssh-palette", sidebar.getByRole("button", { name: /^命令/ }), dialog(page, "SSH 命令")],
      ] as const) {
        await trigger.click();
        await scene(page, key, panel);
        if (key === "ssh-edit") {
          await expect(form.locator('input[name="name"]')).toHaveValue(station);
          await form.locator('input[name="name"]').fill("仅草稿");
        }
        await page.keyboard.press("Escape");
        await expect(panel).toBeHidden();
        await expect(trigger).toBeFocused();
      }
      const more = button(module, "更多操作");
      await more.click();
      await scene(page, "ssh-host-more", page.getByRole("menuitem", { name: "复制主机" }));
      await page.keyboard.press("Escape");
      await expect(more).toBeFocused();
      await button(sidebar, "设置").click();
      await button(module.getByRole("navigation", { name: "SSH 设置分类" }), "监控与工作区模板").click();
      await button(module, "隧道恢复").click();
      const create = button(module, "新建规则");
      await create.click();
      const rule = dialog(page, "新建转发规则");
      await scene(page, "ssh-rule", rule.getByLabel("规则名称"));
      await page.keyboard.press("Escape");
      await expect(rule).toBeHidden();
      await expect(create).toBeFocused();
      expect(await desktopCall(page, "ssh.hosts.list")).toEqual([
        expect.objectContaining({ id: hostId, name: station }),
      ]);
      expect(server.conns).toHaveLength(0);
      const operations = count(
        "ssh.connect",
        "ssh.hosts.configure",
        "ssh.forwarding.rules.save",
        "ssh.forwarding.runs.start",
      );
      expect(Object.values(operations)).toEqual([0, 0, 0, 0]);
      await record("ssh-cancel", { hostId, operations });
    });
  } finally {
    await server.close();
  }
});

test("P7 U10 组合03 双主机往返保留终端草稿、SFTP 子目录和连接身份，断开仅清理原主机", async () => {
  const firstPassword = randomUUID();
  const secondPassword = randomUUID();
  const a = await startFakeSsh({ password: firstPassword });
  let b: Server | undefined;
  try {
    const second = (b = await startFakeSsh({ password: secondPassword }));
    a.fs.dirs.add("/home/test/maps");
    await desktop({ ssh: true, tasks: true }, async ({ page }) => {
      const firstId = await configure(page, a, station);
      const secondId = await configure(page, second, other);
      const count = observe(page);
      const remote = rail(page, "远程连接");
      await remote.click();
      const module = page.getByTestId("ssh-module");
      const sidebar = await sshSidebar(page);
      const connected = sidebar.getByRole("navigation", { name: "已连接" });
      const session = module.locator(".ssh-connection-workspace:visible");
      const views = session.getByRole("tablist", { name: "会话视图" });
      const terminal = session.getByTestId("terminal-view");
      const pane = session.locator(".ssh-terminal-pane");
      const files = session.getByTestId("files-panel");
      const attachment = session.locator('[data-panel="files"]');
      async function connect(server: Server, name: string, hostId: string) {
        await sidebar
          .getByRole("button", { name: new RegExp("^" + name + " 127") })
          .first()
          .click();
        await button(module, "连接").click();
        const trust = page.getByTestId("hostkey-dialog");
        await expect(trust).toContainText("fixture@127.0.0.1:" + server.port);
        await expect(trust).toContainText(server.fingerprint);
        await expect(button(trust, "取消连接")).toBeFocused();
        if (server === a) await scene(page, "ssh-trust", trust);
        await button(trust, server === a ? "信任并连接" : "仅本次信任").click();
        const prompt = dialog(page, "输入密码");
        await prompt.getByLabel("本次连接密码").fill(server === a ? firstPassword : secondPassword);
        await button(prompt, "提交回答").click();
        await expect(prompt).toBeHidden();
        await expect(terminal).toHaveAttribute("data-state", "open");
        const shell = await identity(pane, "data-session-id");
        const connection = await identity(session, "data-connection");
        await expect(connected.locator('[data-session-id="' + shell + '"]')).toBeVisible();
        expect(await desktopCall(page, "ssh.shells.list", { hostId })).toContainEqual(
          expect.objectContaining({ id: shell, state: "running" }),
        );
        return { hostId, shell, connection };
      }
      const first = await connect(a, station, firstId);
      await tab(views, "Shell").click();
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("p7-map-draft");
      const draft = terminal.locator(".xterm-rows");
      await expect(draft).toContainText("p7-map-draft");
      await tab(views, "SFTP").click();
      await button(files, "maps").click();
      await expect(files.getByTestId("files-path")).toHaveText("/home/test/maps");
      const fileSession = await identity(attachment, "data-file-session-id");
      const channels = a.sftpChannels().opened;
      expect(channels).toBeGreaterThan(0);
      await tab(views, "并排").click();
      await scene(page, "ssh-session", files);
      const sessionActions = button(session, "会话操作");
      await sessionActions.click();
      await page.getByRole("menuitem", { name: "传输中心", exact: true }).click();
      await scene(page, "ssh-transfer", dialog(page, "传输中心"));
      await page.keyboard.press("Escape");
      await expect(sessionActions).toBeFocused();

      const assertFirst = async () => {
        await expect(session).toHaveAttribute("data-connection", first.connection);
        await expect(pane).toHaveAttribute("data-session-id", first.shell);
        await expect(attachment).toHaveAttribute("data-file-session-id", fileSession);
        await expect(files.getByTestId("files-path")).toHaveText("/home/test/maps");
        await expect(draft).toContainText("p7-map-draft");
        expect(a.conns).toHaveLength(1);
        expect(a.sftpChannels().opened).toBe(channels);
      };
      await button(session, "连接信息").click();
      await page.getByRole("group", { name: "连接信息" }).getByRole("button", { name: "主机概况" }).click();
      await expect(session.locator(".ssh-host-details")).toContainText(a.fingerprint);
      await button(session, "返回会话文件").click();
      await expect(session).toHaveAttribute("data-view", "files");
      await tab(views, "并排").click();
      await assertFirst();

      await button(sidebar, "设置").click();
      const nav = module.getByRole("navigation", { name: "SSH 设置分类" });
      for (const [key, title] of Object.entries({
        grants: "授权",
        known: "已知主机",
        routes: "跳板路由",
        keys: "密钥",
        logs: "会话日志",
        shortcuts: "快捷命令",
        tools: "监控与工作区模板",
        directory: "分组管理",
        device: "设备与连接",
      })) {
        await button(nav, title).click();
        const section = module.locator('.ssh-settings-view[data-section="' + key + '"] .ssh-settings-content');
        await expect(section).toBeVisible();
        await expect(section).not.toHaveText("");
        await expect(section).not.toContainText(/正在读取|加载中/);
        await expect(section.getByRole("alert")).toHaveCount(0);
        if (key === "known") await expect(section.getByTestId("ssh-known-hosts")).toContainText(a.fingerprint);
        await scene(page, "ssh-settings-" + key, section);
      }
      await button(module, "返回会话").click();
      await expect(session).toHaveAttribute("data-view", "split");
      await assertFirst();
      await rail(page, "任务").click();
      await expect(module).toBeHidden();
      await remote.click();
      await assertFirst();
      const next = await connect(second, other, secondId);
      expect(next.connection).not.toBe(first.connection);
      expect(next.shell).not.toBe(first.shell);
      const firstLink = connected.locator('[data-session-id="' + first.shell + '"]');
      const currentLink = connected.locator('[aria-current="true"]');
      await expect(currentLink).toHaveAttribute("data-session-id", next.shell);
      await firstLink.press("Enter");
      await expect(currentLink).toHaveAttribute("data-session-id", first.shell);
      await expect(firstLink).toHaveCSS("box-shadow", /inset/);
      await assertFirst();
      await expect(pane).toHaveAttribute("data-focused", "true");
      await button(session, "断开连接").click();
      await button(page.getByTestId("ssh-end-session"), "断开并结束终端").click();
      await expect(connected.getByRole("button")).toHaveCount(1);
      await expect(connected.locator('[data-session-id="' + first.shell + '"]')).toHaveCount(0);
      await expect.poll(() => a.closed()).toBe(1);
      expect(second.closed()).toBe(0);
      await connected.locator('[data-session-id="' + next.shell + '"]').click();
      await expect(session).toHaveAttribute("data-connection", next.connection);
      await expect(pane).toHaveAttribute("data-session-id", next.shell);
      await expect(terminal).toHaveAttribute("data-state", "open");
      expect(second.conns).toHaveLength(1);
      expect(a.conns).toHaveLength(1);
      const operations = count("ssh.connect", "ssh.disconnect");
      expect(operations).toEqual({ "ssh.connect": 2, "ssh.disconnect": 1 });
      await record("ssh-round-trip", { first, next, fileSession, channels, operations });
    });
  } finally {
    try {
      await b?.close();
    } finally {
      await a.close();
    }
  }
});

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-C", cwd, "-c", "core.symlinks=false", ...args], {
    encoding: "utf8",
    windowsHide: true,
    env: {
      ...process.env,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
      GIT_ALLOW_PROTOCOL: "file",
    },
  }).trim();

function repository(root: string, label: string) {
  const run = (...args: string[]) => git(root, ...args);
  run("init", "-q", "-b", "main", "--template=");
  run("config", "user.name", label);
  run("config", "user.email", "p7@example.invalid");
  run("config", "core.autocrlf", "false");
  mkdirSync(path.join(root, ".git/info"), { recursive: true });
  appendFileSync(path.join(root, ".git/info/exclude"), "\n.huhu/\n.agents/\n");
  const ids = seedCommitGraph(root, run);
  writeFileSync(path.join(root, "uncommitted.md"), label + "待校对\n");
  return ids;
}

function snapshot(root: string) {
  return {
    head: git(root, "rev-parse", "HEAD"),
    refs: git(root, "show-ref"),
    index: git(root, "ls-files", "--stage"),
    changes: git(root, "--no-optional-locks", "status", "--porcelain=v1", "-uall"),
    diff: git(root, "diff", "--no-ext-diff", "--binary", "HEAD"),
    draft: readFileSync(path.join(root, "uncommitted.md"), "utf8"),
  };
}

const treeFile = (scope: Locator, file: string) => scope.locator('[role="treeitem"][data-item-path="' + file + '"]');
type Graph = ReturnType<typeof seedCommitGraph>;

async function inspectGraph(
  page: Page,
  opener: Locator,
  exit: string,
  ids: Graph,
  excluded: Graph,
  key?: string,
  checkDraft?: (stage: string) => Promise<void>,
) {
  await opener.click();
  const graph = page.getByRole("region", { name: "Git 提交图谱", exact: true });
  const row = (sha: string) => graph.locator('tr[data-commit="' + sha + '"]').getByRole("button");
  const detail = graph.getByRole("complementary", { name: "所选提交详情" });
  await graph.getByLabel("范围").selectOption("@head");
  await checkDraft?.(exit + "前 · 图谱列表");
  await row(ids.head).press("Enter");
  await expect(row(excluded.head)).toHaveCount(0);
  await expect(button(detail, "跳转到父提交 " + ids.main)).toBeVisible();
  await checkDraft?.(exit + "前 · 展开提交详情");
  await treeFile(detail, "cover.png").click();
  await expect(detail).toContainText("二进制文件");
  await button(detail, "跳转到父提交 " + ids.side).click();
  const renamed = treeFile(detail, "renamed.md");
  await expect(renamed).toHaveAttribute("title", "old.md → renamed.md");
  await renamed.click();
  await tab(detail, "并排").click();
  await expect(detail.getByRole("region", { name: "差异 renamed.md" })).toContainText("根文件");
  if (key) await scene(page, key, detail);
  // 详情在窄栏覆盖列表。先用键盘返回刚刚查看的父提交，再选合并点。
  await tab(detail, "并排").press("Escape");
  await expect(row(ids.side)).toBeFocused();
  await row(ids.head).click();
  await button(detail, "跳转到父提交 " + ids.main).click();
  await treeFile(detail, "remove.md").click();
  await tab(detail, "删除前").click();
  await expect(detail.locator("pre")).toHaveText("删除前正文");
  await button(detail, "跳转到父提交 " + ids.base).click();
  await expect(detail).toContainText("空树 → " + ids.base.slice(0, 12));
  await button(graph, exit).click();
  await expect(opener).toBeFocused();
  await checkDraft?.(exit);
}

test("P7 U14 文件版本只保存一次，比较后取消恢复并归焦原条目", async () => {
  const file = "沿海步道.md";
  const content = "# 沿海步道\n\n北入口第一版\n";
  await desktop(
    { versioning: true },
    async ({ page, vault }) => {
      await rail(page, "版本历史").click();
      await page.getByTestId("versioning-nav-history").click();
      await page.getByTestId("history-file").fill("沿海步道");
      await page.getByRole("option", { name: file, exact: true }).click();
      await scene(page, "versioning", page.getByText("这个文件还没有历史版本"));
      const count = observe(page);
      const name = page.getByLabel("版本名称", { exact: true });
      await name.fill("校对前");
      await button(page, "保存当前版本").click();
      const entry = page.getByTestId("history-entry").filter({ hasText: "校对前" });
      await expect(entry).toHaveCount(1);
      const timeline = () => desktopCall<{ id: string }[]>(page, "history.timeline", { path: file });
      const history = await timeline();
      expect(history).toHaveLength(1);
      const { version } = await desktopCall<{ version: string }>(page, "notes.read", { path: file });
      const edited = content.replace("第一版", "第二版");
      await desktopCall(page, "notes.save", { path: file, text: edited, expectedVersion: version });
      await entry.click();
      const diff = page.getByTestId("history-content");
      await expect(diff).toContainText("北入口第一版");
      await expect(diff).toContainText("北入口第二版");
      await scene(page, "versioning-diff", diff);
      await button(page, "恢复到此版本").click();
      const confirm = dialog(page, "恢复到此版本");
      await expect(confirm).toContainText(file);
      await button(confirm, "取消").click();
      await expect(entry).toBeFocused();
      expect(readFileSync(path.join(vault, file), "utf8")).toBe(edited);
      expect((await timeline()).map(({ id }) => id)).toContain(history[0]!.id);
      const operations = count("history.checkpoint", "history.restore");
      expect(operations).toEqual({ "history.checkpoint": 1, "history.restore": 0 });
      await record("versioning-checkpoint", { file, entryId: history[0]!.id, operations });
    },
    (root) => writeFileSync(path.join(root, file), content),
  );
});

type Session = {
  id: string;
  spaceId: string;
  state: string;
  terminalId: string;
  generation?: string;
  nativeSessionId?: string;
  cwd: string;
};
const sessions = (page: Page) => desktopCall<Session[]>(page, "homecli.sessions.list");
const panes = (page: Page) => page.getByTestId("workspace-pane");

test("Codex 受理后定位与任务返回同一会话", async () => {
  test.setTimeout(120_000);
  await withTaskCodex(
    async () => ({
      tool: "request_user_input",
      arguments: {
        questions: [
          {
            id: "shape",
            header: "Shape",
            question: "Choose a shape.",
            options: [
              { label: "Circle", description: "Round" },
              { label: "Square", description: "Four corners" },
            ],
          },
        ],
      },
    }),
    async ({ desktop: { page }, call, responses }) => {
      const [space] = await call<{ id: string }[]>("homecli.workspaces.local.list");
      const title = "核对受理后的原会话";
      const task = await call<{ id: string }>("tasks.create", {
        title,
        body: "Choose a shape.",
        type: "agent",
        execution: { spaceId: space!.id, provider: "codex", target: { mode: "new" } },
      });
      await rail(page, "任务").click();
      const detail = page
        .getByTestId("task-detail")
        .and(page.getByRole("region", { name: "任务详情 " + title, exact: true }));
      if (!(await detail.isVisible())) await button(page, "打开任务 " + title).click();
      await button(detail, "立即派遣").click();
      const questions = () =>
        call<{ sessionId: string; runId: string; status: string }[]>("tasks.questions.list", { taskId: task.id });
      await expect.poll(questions, { timeout: 45_000 }).toMatchObject([{ status: "awaiting" }]);
      const [question] = await questions();
      await expect(detail).toBeVisible();
      const layout = () => call<WorkspaceView>("homecli.layout.local.get", { spaceId: space!.id });
      const original = await layout();
      const placed = (view: WorkspaceView) =>
        view.layout.tabs
          .flatMap(({ pane }) => leaves(pane))
          .filter(({ sessionId }) => sessionId === question!.sessionId);
      expect(placed(original)).toHaveLength(1);
      const run = detail.getByTestId("managed-task-run");
      for (let visit = 0; visit < 2; visit++) {
        if (await button(run, "展开结果").isVisible()) await button(run, "展开结果").click();
        await button(run, "定位原会话").click();
        await expect(panes(page).and(page.locator('[data-session-id="' + question!.sessionId + '"]'))).toBeVisible();
        await button(page.getByTestId("homecli-module"), "打开原任务").click();
        await expect(detail).toBeVisible();
        expect(placed(await layout())).toEqual(placed(original));
        expect(await questions()).toMatchObject([
          { sessionId: question!.sessionId, runId: question!.runId, status: "awaiting" },
        ]);
      }
      expect(responses.requests).toHaveLength(1);
      if (await button(run, "展开结果").isVisible()) await button(run, "展开结果").click();
      await button(run, "停止本轮").click();
      await button(page, "确认停止本轮").click();
      await expect
        .poll(() => call("tasks.runs", { id: task.id }), { timeout: 30_000 })
        .toMatchObject([{ id: question!.runId, finishedAt: expect.any(String) }]);
    },
  );
});

const spaceRow = (page: Page, id: string) =>
  page.locator('[data-testid="homecli-space-item"][data-space-id="' + id + '"]');

// Observe only the isolated desktop fixture. Never collect input, output text, URLs or control IDs.
function terminalConnections(page: Page) {
  type Connection = { attempt: number; cols: number; rows: number; mode: string; bytes: number };
  const latest = new Map<string, Connection>();
  page.on("websocket", (socket) => {
    const url = new URL(socket.url());
    if (!url.pathname.startsWith("/ws/terminal/")) return;
    const id = decodeURIComponent(url.pathname.split("/").at(-1)!);
    const connection = {
      attempt: (latest.get(id)?.attempt ?? 0) + 1,
      mode: "connecting",
      bytes: 0,
      cols: Number(url.searchParams.get("cols")),
      rows: Number(url.searchParams.get("rows")),
    };
    latest.set(id, connection);
    const log = (event: string) => console.info("[p7-terminal]", JSON.stringify({ id, event, ...connection }));
    log("attach");
    socket.on("framesent", ({ payload }) => {
      if (typeof payload !== "string") return;
      const frame = JSON.parse(payload);
      if (frame.type !== "resize") return;
      connection.cols = frame.cols;
      connection.rows = frame.rows;
      log("resize");
    });
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string") {
        const first = !connection.bytes && payload.byteLength > 0;
        connection.bytes += payload.byteLength;
        if (first) log("first-data");
        return;
      }
      const frame = JSON.parse(payload);
      if (frame.type === "mode") {
        connection.mode = frame.mode;
        log("mode");
      }
    });
    socket.on("close", () => {
      connection.mode = "closed";
      log("close");
    });
  });
  return latest;
}

function shellDrafts(page: Page) {
  const connections = terminalConnections(page);
  const opened: {
    session: string;
    leaf: string;
    terminalId: string;
    generation: string;
    marker: string;
    node: Awaited<ReturnType<Locator["elementHandle"]>>;
  }[] = [];
  const paneFor = (session: string) => panes(page).and(page.locator('[data-session-id="' + session + '"]'));

  const sample = () =>
    panes(page)
      .evaluateAll(
        async (nodes, targets) => {
          const rectOf = ({ left, top, right, bottom }: DOMRectReadOnly) => ({ left, top, right, bottom });
          const bounds = (element?: Element | null) => (element ? rectOf(element.getBoundingClientRect()) : null);
          const scrollport = (element?: Element | null) => {
            if (!element) return null;
            const rect = element.getBoundingClientRect();
            const { clientWidth, clientHeight, scrollLeft, scrollTop, scrollWidth, scrollHeight } = element;
            const left = rect.left + element.clientLeft;
            const top = rect.top + element.clientTop;
            return {
              left,
              top,
              right: left + clientWidth,
              bottom: top + clientHeight,
              clientWidth,
              clientHeight,
              scrollLeft,
              scrollTop,
              scrollWidth,
              scrollHeight,
            };
          };
          const observations = new Map<Element, IntersectionObserverEntry>();
          const collect = (entries: IntersectionObserverEntry[]) => {
            for (const entry of entries) observations.set(entry.target, entry);
          };
          const observer = new IntersectionObserver(collect);
          const views = targets.map((target) => {
            const pane = nodes.find((node) => node.getAttribute("data-session-id") === target.session);
            const view = pane?.querySelector('[data-testid="terminal-view"]');
            const host = view?.querySelector(".hu-terminal");
            const screen = host?.querySelector(".xterm-screen");
            if (screen) observer.observe(screen);
            return { target, pane, view, host, screen, width: host?.clientWidth, height: host?.clientHeight };
          });
          try {
            await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            collect(observer.takeRecords());
          } finally {
            observer.disconnect();
          }
          return views.map(({ target, pane, view, host, screen, width, height }) => {
            const rows = Array.from(host?.querySelectorAll(".xterm-rows > div") ?? []);
            const lines = rows.map((row) => row.textContent ?? "");
            const painted = rows.findIndex((row) => row.querySelector(".xterm-cursor"));
            // Before first focus xterm positions its IME textarea but may not paint the cursor yet.
            const input = host?.querySelector<HTMLTextAreaElement>(".xterm-helper-textarea");
            const ime = input?.style;
            let cursor = painted;
            if (cursor < 0 && ime?.top && parseFloat(ime.height) > 0)
              cursor = Math.round(parseFloat(ime.top) / parseFloat(ime.height));
            // The fixture is ASCII. Join only full-width predecessors of the measured row.
            const logicalLine = (end: number) => {
              let value = lines[end] ?? "";
              for (let i = end - 1; i >= 0 && lines[i]!.length === target.cols; i--) value = lines[i] + value;
              return value;
            };
            const line = logicalLine(cursor);
            // Locate the complete command independently of the caret. Never log terminal text.
            const command = "echo " + target.marker;
            const endRow = lines.findIndex((part, i) => part.trimEnd() && logicalLine(i).trimEnd().endsWith(command));
            const draftEnd = endRow < 0 ? null : { row: endRow, column: lines[endRow]!.trimEnd().length };
            const cell = rows[painted]?.querySelector(".xterm-cursor");
            let column: number | null = null;
            if (cell) {
              const prefix = document.createRange();
              prefix.selectNodeContents(rows[painted]!);
              prefix.setEndBefore(cell);
              column = prefix.toString().length;
            }
            const rect = host?.getBoundingClientRect();
            const visible =
              !!rect &&
              rect.width > 0 &&
              rect.height > 0 &&
              rect.bottom > 0 &&
              rect.top < innerHeight &&
              rect.right > 0 &&
              rect.left < innerWidth &&
              !!host?.checkVisibility({ opacityProperty: true, visibilityProperty: true });
            const text = lines.join("");
            const observed = screen && observations.get(screen);
            const focus = document.activeElement;
            const geometry = {
              window: { left: 0, top: 0, right: innerWidth, bottom: innerHeight },
              main: scrollport(pane?.closest(".homecli-main")),
              canvas: scrollport(pane?.closest('[data-testid="homecli-workspace-canvas"]')),
              terminalViewport: scrollport(host?.querySelector(".xterm-viewport")),
              pane: bounds(pane),
              host: bounds(host),
              screen: bounds(screen),
              firstRow: bounds(rows[0]),
              cursorRow: bounds(rows[cursor]),
              observed: observed
                ? { isIntersecting: observed.isIntersecting, intersection: rectOf(observed.intersectionRect) }
                : null,
              focus: focus === pane ? "pane" : focus === input ? "input" : pane?.contains(focus) ? "inside" : "outside",
            };
            return {
              geometry,
              leaf: pane?.getAttribute("data-pane-id"),
              sameNode: host?.querySelector(".xterm") === target.node,
              state: view?.getAttribute("data-state"),
              active: pane?.getAttribute("data-active") === "true",
              focused: input === document.activeElement,
              visible,
              width,
              height,
              stable: !!host?.isConnected && width === host.clientWidth && height === host.clientHeight,
              cols: target.cols,
              rows: rows.length,
              cursor,
              painted,
              chars: text.trimEnd().length,
              prompt: /[>$#❯]/.test(line),
              draft: line.includes(command),
              column,
              draftEnd,
              cursorAtEnd:
                !!draftEnd && painted === draftEnd.row && column === Math.min(draftEnd.column, (target.cols ?? 0) - 1),
              hits: targets.map(({ marker }) => text.split(marker).length - 1),
            };
          });
        },
        opened.map(({ session, node, marker }) => ({ session, node, marker, cols: connections.get(session)?.cols })),
      )
      .then((readings) =>
        readings.map((reading) => ({ ...reading, intersection: terminalIntersection(reading.geometry) })),
      );

  type Readings = Awaited<ReturnType<typeof sample>>;

  // Only after the original first-screen assertion has failed. No focus, input,
  // resize or retry of the assertion. The caller always rethrows that failure.
  const compareClipping = async (before: Readings) => {
    const upper = before[1];
    const lower = before[2];
    const target = opened[2];
    if (
      !upper ||
      !lower ||
      !target ||
      lower.chars ||
      !lower.active ||
      !lower.stable ||
      !lower.sameNode ||
      lower.leaf !== target.leaf
    )
      return;
    if (lower.state !== "open" || !upper.sameNode || !upper.stable || !upper.draft) return;
    const connection = connections.get(target.session);
    if (!connection?.bytes || connection.mode !== "control" || !lower.geometry.canvas) return;
    const top = diagnosticScrollTop(upper.geometry, lower.geometry);
    if (top === null) return;
    const prior = { ...connection };
    const original = lower.geometry.canvas.scrollTop;
    const move = (from: number, to: number) =>
      target.node.evaluate(
        (terminal, offsets) => {
          const canvas = terminal.closest<HTMLElement>('[data-testid="homecli-workspace-canvas"]');
          if (
            !terminal.isConnected ||
            !canvas ||
            canvas.scrollTop !== offsets.from ||
            !terminal.closest('[data-active="true"][data-pane-id]:not([hidden])')
          )
            return null;
          canvas.scrollTop = offsets.to;
          return canvas.scrollTop;
        },
        { from, to },
      );
    console.info("[p7-clip-before]", JSON.stringify({ prior, before, top }));
    const moved = await move(original, top);
    if (moved === null || moved === original) return;
    try {
      // Let the xterm intersection callback and the deferred paint each run.
      const entering = await sample();
      const after = await sample();
      const actual = (await sessions(page)).find((item) => item.id === target.session);
      const latest = connections.get(target.session);
      console.info(
        "[p7-clip-after]",
        JSON.stringify({
          moved,
          entering,
          after,
          latest,
          sameConnection: latest === connection,
          sameTerminal: actual?.terminalId === target.terminalId,
          sameGeneration: actual?.generation === target.generation,
          sameBytes: latest?.bytes === prior.bytes,
          sameRequestedGrid: latest?.rows === prior.rows && latest?.cols === prior.cols,
          sameFocus: after[2]?.geometry.focus === lower.geometry.focus,
        }),
      );
    } finally {
      await move(moved, original);
    }
  };

  const check = async (
    stage: string,
    options: { prompt?: string; typing?: string; zoom?: string; restored?: boolean; hidden?: boolean } = {},
  ) => {
    await test.step(stage, async () => {
      const current = await sessions(page);
      const assertIdentity = (items: Session[]) => {
        for (const { session, terminalId, generation } of opened) {
          const actual = items.find((item) => item.id === session);
          expect(actual?.terminalId).toBe(terminalId);
          expect(actual?.generation === generation).toBe(true);
        }
      };
      let readings: Readings = [];
      let first: Readings | undefined;
      let firstMissing: number[] | undefined;
      const timeout = options.prompt ? 20_000 : options.restored ? 15_000 : 5_000;
      const visits: Readings = [];
      const deadline = Date.now() + timeout;
      const remaining = () => Math.max(1, deadline - Date.now());
      const screenStatus = (reading: Readings[number], index: number) => {
        const { session, leaf } = opened[index]!;
        const connection = connections.get(session);
        if (reading.leaf !== leaf) return "窗格身份变化";
        if (reading.state !== "open" || connection?.mode !== "control") return "未取得控制权";
        if (options.hidden || (options.zoom && session !== options.zoom)) return reading.visible ? "应隐藏" : "就绪";
        if (!reading.visible || !reading.stable) return "未稳定显示";
        if (connection.cols !== reading.cols || connection.cols < 1 || connection.rows !== reading.rows)
          return "网格未同步";
        if (!connection.bytes || !reading.chars) return "首屏或当前屏幕为空";
        return null;
      };
      const focusStatus = (reading: Readings[number]) => {
        if (!reading.active || !reading.focused) return "原分栏输入框未获焦";
        if (!reading.intersection.visible) return "终端屏幕未进入可视区";
        if (reading.painted < 0) return "定位后未见光标";
        const row = reading.geometry.cursorRow;
        const visible = reading.intersection.cursorRow;
        if (
          !row ||
          !visible.width ||
          !visible.height ||
          visible.width < row.right - row.left ||
          visible.height < row.bottom - row.top
        )
          return "输入光标行被裁切";
        return null;
      };
      const draftStatus = (reading: Readings[number], index: number) => {
        const pending = opened[index]!.session === options.prompt;
        if (pending && process.platform === "win32" && !reading.prompt) return "未见提示符";
        if (reading.hits.some((count, i) => count !== (i === index && !pending ? 1 : 0))) return "草稿缺失、重复或串栏";
        const checkCursor = options.restored || (process.platform === "win32" && opened.length === 3 && !pending);
        if (checkCursor && !reading.draftEnd) return "屏幕未见完整草稿";
        if (checkCursor && !reading.cursorAtEnd) return "草稿完整但输入光标不在末尾";
        if (!pending && !reading.draft) return "光标行缺少完整草稿";
        return "就绪";
      };
      try {
        assertIdentity(current);
        if (options.restored) {
          // The upper and lower input rows cannot both fit. Visit each pane once within
          // the original deadline, collecting all three paints before judging the drafts.
          for (const [index, key] of [
            [2, "Alt+ArrowUp"],
            [1, "Alt+ArrowLeft"],
            [0, "Alt+ArrowDown"],
          ] as const) {
            await expect
              .poll(
                async () => {
                  readings = await sample();
                  first ??= readings;
                  const reading = readings[index]!;
                  return focusStatus(reading) ?? screenStatus(reading, index) ?? "就绪";
                },
                { timeout: remaining(), message: stage + " · 第 " + (index + 1) + " 栏" },
              )
              .toBe("就绪");
            visits[index] = readings[index]!;
            await page.keyboard.press(key);
          }
        }
        await expect
          .poll(
            async () => {
              readings = await sample();
              first ??= readings;
              const missing = readings.flatMap((reading, i) => {
                const { session } = opened[i]!;
                if (session === options.prompt || session === options.typing || options.restored) return [];
                return reading.stable && reading.visible && !reading.draft ? [i + 1] : [];
              });
              if (missing.length && !firstMissing) firstMissing = missing;
              return readings.map((reading, index) => {
                const { session } = opened[index]!;
                const status = screenStatus(reading, index);
                if (status) return status;
                if (options.restored && index === 2) return focusStatus(reading) ?? draftStatus(reading, index);
                const canvas = reading.geometry.canvas;
                const fits =
                  canvas && canvas.scrollHeight <= canvas.clientHeight && canvas.scrollWidth <= canvas.clientWidth;
                if (
                  (options.prompt ||
                    (options.restored && fits) ||
                    session === options.typing ||
                    session === options.zoom) &&
                  !reading.intersection.visible
                )
                  return "终端屏幕未进入可视区";
                return draftStatus(reading, index);
              });
            },
            { timeout: remaining(), message: stage },
          )
          .toEqual(opened.map(() => "就绪"));
        if (options.restored) {
          expect(visits.map(draftStatus), "逐栏获焦时的草稿和输入光标").toEqual(opened.map(() => "就绪"));
          assertIdentity(await sessions(page));
        }
      } catch (failure) {
        if (options.prompt && opened.length === 3 && opened[2]?.session === options.prompt) {
          await compareClipping(readings).catch(() => console.info("[p7-clip] 未完成失败后对照"));
        }
        throw failure;
      } finally {
        const states = opened.map(({ session, terminalId, generation, leaf }, i) => {
          const actual = current.find((item) => item.id === session);
          return {
            session,
            terminalId,
            leaf,
            sameTerminal: actual?.terminalId === terminalId,
            sameGeneration: actual?.generation === generation,
            connection: connections.get(session),
            first: first?.[i],
            focused: visits[i],
            screen: readings[i],
          };
        });
        console.info("[p7-drafts]", JSON.stringify({ stage, firstMissing, panes: states }));
      }
    });
  };

  const draft = async (marker: string) => {
    const added = (await sessions(page)).filter((item) => !opened.some(({ session }) => session === item.id));
    expect(added.map(({ id }) => id)).toHaveLength(1);
    const { id: session, terminalId, generation } = added[0]!;
    expect(terminalId).toBeTruthy();
    expect(generation).toBeTruthy();
    const pane = paneFor(session);
    const leaf = await identity(pane, "data-pane-id");
    await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 20_000 });
    const node = await pane.locator(".xterm").elementHandle();
    opened.push({ session, leaf, terminalId, generation: generation!, marker, node });
    await check(`第 ${opened.length} 栏首屏与既有草稿`, { prompt: session });
    const screen = pane.locator(".xterm-rows");
    if (process.platform === "win32") await expect(screen).toContainText(/[>$#❯]/, { timeout: 20_000 });
    const input = pane.locator(".xterm-helper-textarea");
    await input.focus();
    await expect(input).toBeFocused();
    await expect(pane).toHaveAttribute("data-active", "true");
    await input.pressSequentially("echo " + marker);
    await check(`第 ${opened.length} 栏输入后`, { typing: session });
    await expect(screen).toContainText(marker);
    return { session, leaf, terminalId, marker };
  };
  return { draft, check, paneFor };
}

const newShell = async (page: Page) => {
  await button(page.locator(".homecli-space-heading"), "新建会话").click();
  await page.getByTestId("launch-shell").click();
  await expect(panes(page).getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 20_000 });
};

async function openWorkspaceTool(page: Page, name: string) {
  const toggle = button(page, "工作区工具");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  const item = tab(page.getByRole("tablist", { name: "工作区工具" }), name);
  if ((await item.getAttribute("aria-selected")) !== "true") await item.click();
}

test("关闭最后一个会话不被迟到导航选回", async () => {
  await desktop({ homecli: true, versioning: true }, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 850 });
    await rail(page, "HomeCLI").click();
    await newShell(page);
    const pane = panes(page);
    const sessionId = await identity(pane, "data-session-id");
    const launched = (await sessions(page)).find((item) => item.id === sessionId)!;
    expect(launched.generation).toBeTruthy();
    const layout = () =>
      desktopCall<{ layout: { tabs: unknown[] } }>(page, "homecli.layout.local.get", { spaceId: launched.spaceId });
    expect((await layout()).layout.tabs).toHaveLength(1);
    expect((await pane.boundingBox())!.height).toBeGreaterThanOrEqual(680);
    await expect(pane.locator("header")).toHaveCount(0);
    await expect(page.locator(".homecli-space-heading code")).toHaveCount(1);
    const strip = page.getByTestId("homecli-workspace-tabstrip");
    const gate = Promise.withResolvers<void>();
    const captured = Promise.withResolvers<void>();
    let delayed = false;
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      if (delayed || request.method() !== "POST" || request.postDataJSON()?.capability !== "homecli.sessions.list")
        return route.continue();
      delayed = true;
      const response = await route.fetch();
      captured.resolve();
      await gate.promise;
      await route.fulfill({ response });
    });
    try {
      await captured.promise;
      await strip.getByRole("button", { name: /^终止并关闭/ }).click();
      await expect.poll(async () => (await layout()).layout.tabs.length).toBe(0);
    } finally {
      gate.resolve();
    }
    await expect(page.locator(".homecli-workspace-empty")).toContainText("新建会话");
    await expect.poll(async () => (await sessions(page)).find((item) => item.id === sessionId)?.state).toBe("exited");
    await expect
      .poll(async () =>
        (
          await desktopCall<{ agents: { address: string; activity: string }[] }>(page, "homecli.sessions.live")
        ).agents.some((row) => row.address === launched.terminalId && row.activity !== "ended"),
      )
      .toBe(false);
    await rail(page, "版本历史").click();
    await rail(page, "HomeCLI").click();
    await expect(panes(page)).toHaveCount(0);
    await expect(page.locator(".homecli-workspace-empty")).toContainText("新建会话");
    expect((await layout()).layout.tabs).toEqual([]);
  });
});

test("P7 U09 U14 组合03 两个独立仓库的工作区、审阅、Git 与同步返回原对象，不提交或推拉", async () => {
  const base = temp();
  const workspace = path.join(base, "trail");
  const bare = path.join(base, "vault.git");
  try {
    mkdirSync(workspace);
    const work = repository(workspace, "工作区");
    git(base, "init", "--bare", "-q", "-b", "main", "--template=", bare);
    let local!: Graph;
    await desktop(
      { versioning: true, homecli: true },
      async ({ page, vault }) => {
        expect(local.head).not.toBe(work.head);
        const { id } = await desktopCall<{ id: string }>(page, "homecli.workspaces.local.save", {
          name: "沿海步道",
          root: workspace,
        });
        await desktopCall(page, "sync.update", { remote: bare, branch: "main" });
        const cli = rail(page, "HomeCLI");
        const versions = rail(page, "版本历史");
        await cli.click();
        await spaceRow(page, id).click();
        await expect(page.locator(".homecli-space-heading code")).toHaveText(workspace);
        const { draft, check, paneFor } = shellDrafts(page);
        await newShell(page);
        await expect(panes(page)).toHaveCount(1);
        const { session: sessionId, leaf: paneId } = await draft("p7-draft");
        const pane = paneFor(sessionId);
        const screen = pane.locator(".xterm-rows");
        const count = observe(page);
        const before = snapshot(workspace);
        await openWorkspaceTool(page, "文件");
        const files = page.getByRole("complementary", { name: "工作区文件" });
        await scene(page, "homecli-files", files.getByRole("treeitem", { name: /uncommitted\.md/ }));
        await check("展开文件栏");
        await tab(page, "变更").click();
        const changes = page.getByRole("complementary", { name: "工作区变更" });
        const pending = treeFile(changes, "uncommitted.md");
        await pending.click();
        await expect(changes.getByRole("region", { name: "差异 uncommitted.md" })).toContainText("工作区待校对");
        await scene(page, "homecli-changes", changes);
        await check("切到变更");
        await inspectGraph(page, button(changes, "打开图谱"), "返回工作区变更", work, local, "homecli-commits", check);
        await expect(pending).toHaveAttribute("aria-selected", "true");
        await button(changes, "预览与审查").click();
        const review = page.getByTestId("review-panel");
        await treeFile(review, "uncommitted.md").click();
        await expect(review.getByTestId("review-file-title")).toHaveText("uncommitted.md");
        await scene(page, "homecli-review", review);
        await check("切到审阅");
        await inspectGraph(page, button(page, "提交图谱"), "返回审阅", work, local, undefined, check);
        await expect(review.getByTestId("review-file-title")).toHaveText("uncommitted.md");
        expect(snapshot(workspace)).toEqual(before);

        await check("离开 HomeCLI 前");
        await versions.click();
        await page.getByTestId("versioning-nav-git").click();
        await check("版本历史中隐藏原终端", { hidden: true });
        const filter = page.getByLabel("搜索变更文件");
        await filter.fill("uncommitted");
        const initial = snapshot(vault);
        const refs = git(bare, "show-ref");
        await inspectGraph(page, button(page, "提交历史"), "返回 Git 变更", local, work, "versioning-git");
        await expect(filter).toHaveValue("uncommitted");
        expect(snapshot(vault)).toEqual(initial);

        await page.getByTestId("versioning-nav-sync").click();
        await page.getByTestId("sync-preview").click();
        const preview = page.getByTestId("sync-preview-result");
        await expect(preview).toContainText(/本地领先\s*2/);
        await expect(preview).toContainText(/远端领先\s*1/);
        await expect(preview.getByRole("tab", { name: /^待推送 · / })).toHaveAttribute("aria-selected", "true");
        const outgoing = preview.getByRole("treeitem", { name: "uncommitted.md", exact: true });
        await outgoing.click();
        await expect(preview.getByRole("region", { name: "差异 uncommitted.md" })).toContainText("资料库待校对");
        const pull = tab(preview, "待拉取 · 1");
        const incoming = preview.getByRole("treeitem", { name: "incoming.md", exact: true });
        await pull.click();
        await incoming.click();
        const incomingDiff = preview.getByRole("region", { name: "差异 incoming.md" });
        await expect(incomingDiff).toContainText("另一端校样");
        await tab(incomingDiff, "并排").click();
        const afterPreview = snapshot(vault);
        expect(afterPreview.head).toBe(initial.head);
        await scene(page, "versioning-sync", preview);
        await inspectGraph(page, button(page, "打开图谱"), "返回同步对比", local, work);
        await expect(pull).toHaveAttribute("aria-selected", "true");
        await expect(incoming).toHaveAttribute("aria-selected", "true");
        await expect(tab(incomingDiff, "并排")).toHaveAttribute("aria-selected", "true");
        await cli.click();
        await expect(panes(page)).toHaveCount(1);
        await check("同步预览后返回 HomeCLI");
        await expect(pane).toHaveAttribute("data-session-id", sessionId);
        await expect(pane).toHaveAttribute("data-pane-id", paneId);
        await expect(screen).toContainText("p7-draft");
        await versions.click();
        await expect(pull).toHaveAttribute("aria-selected", "true");
        await expect(incoming).toHaveAttribute("aria-selected", "true");
        expect(snapshot(vault)).toEqual(afterPreview);
        expect(snapshot(workspace)).toEqual(before);
        expect(git(bare, "show-ref")).toBe(refs);
        const operations = count(
          "sync.preview",
          "sync.run",
          "git.commit",
          "git.stage",
          "git.unstage",
          "homecli.workspaces.local.commit",
          "homecli.workspaces.review.send",
          "homecli.sessions.launchInWorkspace",
        );
        expect(Object.values(operations)).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
        await record("graph-round-trip", {
          spaceId: id,
          sessionId,
          paneId,
          work,
          local,
          incoming: git(bare, "rev-parse", "HEAD"),
          operations,
        });
      },
      (root) => {
        local = repository(root, "资料库");
        git(root, "switch", "-qc", "incoming", local.side);
        writeFileSync(path.join(root, "incoming.md"), "另一端校样\n");
        git(root, "add", "incoming.md");
        git(root, "commit", "-qm", "另一端修改");
        git(bare, "fetch", "-q", "--no-tags", root, "incoming:refs/heads/main");
        git(root, "switch", "-q", "main");
      },
    );
  } finally {
    rmTree(base);
  }
});

test("P7 U09 Space 操作、新建工作树取消、三分栏放大还原和退出菜单", async () => {
  const project = temp();
  try {
    repository(project, "沿海步道");
    await desktop({ homecli: true }, async ({ page }) => {
      const list = await desktopCall<{ id: string }[]>(page, "homecli.workspaces.local.list");
      const { id } = await desktopCall<{ id: string }>(page, "homecli.workspaces.local.save", {
        name: "沿海步道",
        root: project,
      });
      const count = observe(page);
      await rail(page, "HomeCLI").click();
      const module = page.getByTestId("homecli-module");
      const row = spaceRow(page, id);
      await row.click();
      await expect(module.locator(".homecli-space-heading code")).toHaveText(project);
      await scene(page, "homecli", row);
      const machines = button(module, "机器管理");
      await machines.click();
      await scene(page, "homecli-machines", dialog(page, "机器管理"));
      await page.keyboard.press("Escape");
      await expect(machines).toBeFocused();
      const create = module.getByTestId("space-new");
      await create.click();
      const form = page.getByTestId("space-dialog");
      await scene(page, "homecli-space-new", form.getByLabel("工作空间名称"));
      await page.keyboard.press("Escape");
      await expect(create).toBeFocused();
      await expect(module.getByTestId("homecli-checkout").filter({ hasText: "main" }).first()).toBeVisible();
      await row.press("Shift+F10");
      const menu = page.getByRole("menu", { name: "沿海步道 的 Space 操作" });
      await scene(page, "homecli-space-menu", menu);
      await menu.getByRole("menuitem", { name: "新建 Git 工作树…" }).click();
      const trees = module.getByRole("region", { name: "Git 工作树" });
      await scene(page, "homecli-worktree-new", trees.getByLabel("新分支"));
      await button(trees, "返回文件").click();
      await button(module, "关闭 工作区文件").click();
      expect(git(project, "worktree", "list", "--porcelain").match(/^worktree /gm)).toHaveLength(1);

      const panesHere = panes(page);
      const { draft, check, paneFor } = shellDrafts(page);
      const shell = page.getByTestId("launch-shell");
      const launch = async (trigger: Locator, size: number, key: string) => {
        await trigger.click();
        if (size === 1) await scene(page, "homecli-new", shell);
        await shell.click();
        await expect(panesHere).toHaveCount(size);
        const target = await draft("draft-p7-" + size);
        await scene(page, key, paneFor(target.session));
        return target;
      };
      const first = await launch(button(module, "新建会话"), 1, "homecli-terminal");
      const second = await launch(module.getByTestId("workspace-split-right"), 2, "homecli-split");
      const third = await launch(paneFor(second.session).getByTestId("workspace-split-down"), 3, "homecli-panes");
      const opened = [first, second, third];
      const original = await sessions(page);
      expect(original.map((s) => s.id).sort()).toEqual(opened.map((p) => p.session).sort());
      expect(new Set(opened.map((p) => p.terminalId)).size).toBe(3);
      const zoomed = paneFor(third.session);
      const ratios = () =>
        module
          .getByTestId("workspace-divider")
          .evaluateAll((nodes) =>
            nodes.map((node) => [node.getAttribute("data-divider"), node.getAttribute("data-saved-ratio")]),
          );
      await check("三栏放大前");
      const initialRatios = await ratios();
      expect(initialRatios).toHaveLength(2);
      await button(zoomed, "放大分栏").click();
      await expect(paneFor(first.session)).toBeHidden();
      await expect(paneFor(second.session)).toBeHidden();
      await check("放大第三栏", { zoom: third.session });
      await scene(page, "homecli-zoom", button(zoomed, "还原分栏"));
      await button(zoomed, "还原分栏").click();
      await expect(paneFor(first.session)).toBeVisible();
      await check("还原三栏");
      expect(await ratios()).toEqual(initialRatios);
      const commands = button(module, "Ctrl+Shift+P 命令");
      await commands.click();
      await scene(page, "homecli-commands", dialog(page, "工作台命令"));
      await page.keyboard.press("Escape");
      await expect(commands).toBeFocused();
      const strip = module.getByTestId("homecli-workspace-tabstrip");
      await strip.getByRole("tab").click({ button: "right" });
      await expect(page.getByRole("menuitem", { name: "全部关闭", exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await check("退出标签菜单，离开 Space 前");
      const otherSpace = spaceRow(page, list[0]!.id);
      await otherSpace.click();
      await expect(otherSpace).toHaveAttribute("aria-pressed", "true");
      await expect(row).toHaveAttribute("aria-pressed", "false");
      for (const { session } of opened) await expect(paneFor(session)).toHaveCount(0);
      await row.click();
      await expect(row).toHaveAttribute("aria-pressed", "true");
      await expect(module.locator(".homecli-space-heading code")).toHaveText(project);
      await expect(panesHere).toHaveCount(3);
      for (const { session, leaf } of opened) {
        const restored = paneFor(session);
        await expect(restored).toHaveAttribute("data-pane-id", leaf);
        await expect(restored.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 20_000 });
      }
      await check("切回原 Space 后重新附着", { restored: true });
      expect(await ratios()).toEqual(initialRatios);
      for (const { session, marker } of opened) {
        await expect(paneFor(session).locator(".xterm-rows")).toContainText(marker, { timeout: 15_000 });
      }
      expect((await sessions(page)).map((s) => s.id).sort()).toEqual(original.map((s) => s.id).sort());
      const operations = count("homecli.sessions.launchInWorkspace", "homecli.workspaces.local.save");
      expect(Object.values(operations)).toEqual([3, 0]);
      await record("workspace-panes", { spaceId: id, opened, operations });
    });
  } finally {
    rmTree(project);
  }
});

function piFixture(base: string) {
  const directory = path.join(base, "sessions");
  mkdirSync(directory);
  const command = path.join(base, process.platform === "win32" ? "pi-fixture.cmd" : "pi-fixture");
  // Only this probe is launched. It cannot run user input, contact a provider or read a real history.
  const script =
    process.platform === "win32"
      ? [
          "@echo off",
          'if "%~1"=="--version" (echo pi 1.0.0&exit /b 0)',
          'if "%~1"=="--help" goto help',
          "echo P7 Pi ready",
          'set /p "line="',
          "exit /b 0",
          ":help",
          "echo   --session PATH",
          "echo   --fork PATH",
          "echo   --session-id ID",
          "",
        ].join("\r\n")
      : "#!/bin/sh\ncase \"$1\" in --version) echo 'pi 1.0.0';; --help) printf '  --session PATH\\n  --fork PATH\\n  --session-id ID\\n';; *) echo 'P7 Pi ready'; read -r line;; esac\n";
  writeFileSync(command, script, { mode: 0o755 });
  const add = (id: string, cwd: string, title: string, minute: number, child?: string, partial = false) => {
    const timestamp = new Date(Date.UTC(2026, 1, 1, 10, minute)).toISOString();
    const message = (key: string, parentId: string | null, text: string) => ({
      type: "message",
      id: key,
      parentId,
      timestamp,
      message: { role: "user", content: [{ type: "text", text }] },
    });
    const rows = [
      { type: "session", version: 3, id, timestamp, cwd },
      message("p1", partial ? "missing-parent" : null, title),
    ];
    if (child) rows.push(message("p2", "p1", child));
    const file = path.join(directory, id + ".jsonl");
    writeFileSync(file, rows.map((row) => JSON.stringify(row)).join("\n") + "\n");
    utimesSync(file, new Date(timestamp), new Date(timestamp));
    return file;
  };
  const enable = (page: Page) =>
    desktopCall(page, "homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: null,
      agents: {
        pi: { command, env: { PI_CODING_AGENT_DIR: base, PI_CODING_AGENT_SESSION_DIR: directory } },
        codex: { enabled: false },
        claude: { enabled: false },
        agy: { enabled: false },
      },
    });
  return { add, enable };
}

test("P7 U09 工作目录、工作树、项目和整机历史按授权范围检索，来源缺失不能启动", async () => {
  const base = temp();
  try {
    const pi = piFixture(base);
    const linked = path.join(base, "map");
    const sibling = path.join(base, "other");
    mkdirSync(sibling);
    let missing = "";
    await desktop(
      { homecli: true },
      async ({ page }) => {
        await pi.enable(page);
        await desktopCall(page, "homecli.workspaces.local.save", { name: "预览站", root: sibling });
        const count = observe(page);
        await rail(page, "HomeCLI").click();
        const sidebar = page.getByTestId("homecli-module").getByRole("region", { name: "本机", exact: true });
        const primary = (await desktopCall<{ id: string; root: string }[]>(page, "homecli.workspaces.local.list")).find(
          (item) => item.root !== sibling,
        )!;
        await spaceRow(page, primary.id).click();
        await openWorkspaceTool(page, "历史");
        const panel = page.getByTestId("homecli-history");
        const rows = panel.getByTestId("history-title");
        const query = panel.getByRole("searchbox", { name: "搜索会话历史" });
        const checkout = sidebar.getByTestId("homecli-checkout");
        await expect(rows).toHaveCount(12);
        await scene(page, "homecli-history", panel);
        await button(panel, "加载更多").click();
        await expect(rows).toHaveCount(15);
        await checkout.filter({ hasText: "feature/map" }).click();
        await expect(rows).toHaveText(["地图分支专属"]);
        await scene(page, "homecli-worktree", rows);
        await checkout.filter({ hasText: "main" }).click();
        await expect(rows).toContainText(["北入口无障碍路线"]);
        await tab(panel, "项目").click();
        await expect(tab(panel, "项目")).toHaveAttribute("aria-selected", "true");
        await expect(rows).toContainText(["地图分支专属"], { timeout: 20_000 });
        await expect(panel.getByText("预览站项目专属")).toHaveCount(0);
        await scene(page, "homecli-project", panel);
        await tab(panel, "整台机器").click();
        await expect(rows).toContainText(["预览站项目专属", "地图分支专属"]);
        await scene(page, "homecli-machine-history", panel);

        const filter = button(panel, "筛选历史");
        await filter.click();
        const options = page.getByRole("dialog", { name: "筛选历史" });
        await button(options, "清空").click();
        await button(options, "Pi").click();
        await options.getByRole("combobox", { name: "分组", exact: true }).selectOption("agent");
        await options.getByRole("switch", { name: "搜索可读对话" }).click();
        await button(options, "重置筛选").scrollIntoViewIfNeeded();
        await scene(page, "homecli-history-filter", button(options, "重置筛选"));
        await page.keyboard.press("Escape");
        await expect(options).toBeHidden();
        await expect(filter).toBeFocused();
        await query.fill("旧码头");
        await expect(rows).toHaveText(["旧码头补拍计划", "北入口无障碍路线"]);
        await scene(
          page,
          "homecli-history-search",
          panel.locator(".homecli-history-sample").filter({ hasText: "补拍旧码头路标" }),
        );
        const back = button(panel, "返回历史");
        const detail = panel.getByTestId("history-transcript");
        const entry = button(panel, "查看记录 北入口无障碍路线");
        await entry.click();
        await expect(detail).toContainText("首条可读指令");
        await expect(detail).toContainText("p7-north");
        await scene(page, "homecli-history-detail", detail);
        await back.click();
        await expect(entry).toBeFocused();
        await expect(query).toHaveValue("旧码头");
        await query.fill("p7-partial");
        await button(panel, "查看记录 旧码头补拍计划").click();
        await expect(detail).toContainText("仅有部分记录可读");
        await scene(page, "homecli-partial", detail);
        await back.click();
        await query.fill("p7-missing");
        const archived = button(panel, "查看记录 归档的访谈摘录");
        await expect(archived).toBeVisible();
        // Remove only this test's source from the provider directory after the listing has settled.
        renameSync(missing, path.join(base, "removed.jsonl"));
        await archived.click();
        await expect(detail.getByRole("alert")).toContainText("历史文件或其原工作目录已不可用");
        await expect(detail.getByTestId("history-resume")).toBeDisabled();
        await expect(detail.getByTestId("history-fork")).toBeDisabled();
        await expect(detail.getByTestId("transcript-message")).toHaveCount(0);
        await scene(page, "homecli-missing", detail);
        expect(await sessions(page)).toEqual([]);
        const operations = count("homecli.history.workspaceLaunch");
        expect(operations["homecli.history.workspaceLaunch"]).toBe(0);
        await record("history-scope", { spaceId: primary.id, source: "p7-missing", operations });
      },
      (root) => {
        repository(root, "资料库");
        git(root, "worktree", "add", "-q", "-b", "feature/map", linked);
        for (let i = 0; i < 12; i++) pi.add("p7-page-" + i, root, "路线记录 " + i, i);
        pi.add("p7-north", root, "北入口无障碍路线", 20, "补拍旧码头路标");
        pi.add("p7-partial", root, "旧码头补拍计划", 21, undefined, true);
        missing = pi.add("p7-missing", root, "归档的访谈摘录", 22);
        pi.add("p7-branch", linked, "地图分支专属", 23);
        pi.add("p7-sibling", sibling, "预览站项目专属", 24);
      },
    );
  } finally {
    rmTree(base);
  }
});

test("P7 U09 原目录恢复、切换标签后定位和显式分支保持各自的进程身份", async () => {
  const base = temp();
  try {
    const pi = piFixture(base);
    await desktop(
      { homecli: true },
      async ({ page, vault }) => {
        await pi.enable(page);
        await rail(page, "HomeCLI").click();
        await newShell(page);
        const count = observe(page);
        const history = page.getByTestId("homecli-history");
        const tabs = page.getByTestId("homecli-workspace-tabstrip").getByRole("tab");
        const source = "p7-guide";
        const entry = button(history, "查看记录 整理步道导览");
        const launch = page.getByTestId("history-launch");
        const pane = (id: string) => panes(page).and(page.locator('[data-session-id="' + id + '"]'));
        await openWorkspaceTool(page, "历史");
        await entry.click();
        await history.getByTestId("history-resume").click();
        await expect(launch).toContainText(source);
        await expect(launch).toContainText(vault);
        await scene(page, "homecli-resume", launch);
        await button(launch, "恢复会话").click();
        await expect(tabs).toHaveCount(2);
        const resumed = (await sessions(page)).find((item) => item.nativeSessionId === source)!;
        expect(resumed.cwd).toBe(vault);
        await expect(pane(resumed.id).locator(".xterm-rows")).toContainText("P7 Pi ready");
        await tabs.first().click();
        await expect(tabs).toHaveCount(2);
        await openWorkspaceTool(page, "历史");
        await entry.click();
        const locate = history.getByTestId("history-locate");
        await expect(locate).toBeEnabled();
        const [response] = await Promise.all([
          page.waitForResponse((result) => {
            const req = result.request();
            return (
              req.method() === "POST" &&
              new URL(req.url()).pathname === "/api/v1/call" &&
              req.postDataJSON()?.capability === "homecli.history.locate"
            );
          }),
          locate.click(),
        ]);
        const { data } = await response.json();
        expect(data).toMatchObject({ sessionId: resumed.id, generation: expect.any(String), leaf: expect.any(String) });
        await expect(pane(resumed.id)).toHaveAttribute("data-pane-id", data.leaf);
        await expect(pane(resumed.id).locator(".xterm-helper-textarea")).toBeFocused();
        await scene(page, "homecli-live", pane(resumed.id));
        await openWorkspaceTool(page, "历史");
        const back = button(history, "返回历史");
        if (await back.isVisible()) await back.click();
        await button(history, "查看记录 分支校样").click();
        await history.getByTestId("history-fork").click();
        await expect(launch).toContainText("p7-fork");
        await scene(page, "homecli-fork", launch);
        await button(launch, "创建分支").click();
        await expect(tabs).toHaveCount(3);
        const live = await sessions(page);
        const fork = live.find((item) => item.nativeSessionId?.startsWith("huhu-"))!;
        await expect(pane(fork.id).locator(".xterm-rows")).toContainText("P7 Pi ready");
        expect(fork.id).not.toBe(resumed.id);
        expect(fork.nativeSessionId).not.toBe("p7-fork");
        expect(live.filter((item) => item.nativeSessionId === source).map((item) => item.id)).toEqual([resumed.id]);
        const operations = count("homecli.history.workspaceLaunch", "homecli.history.locate");
        expect(Object.values(operations)).toEqual([2, 1]);
        await record("history-identity", {
          source,
          sessionId: resumed.id,
          leaf: data.leaf,
          generation: data.generation,
          forkSource: "p7-fork",
          forkId: fork.nativeSessionId,
          operations,
        });
      },
      (root) => {
        pi.add("p7-guide", root, "整理步道导览", 1);
        pi.add("p7-fork", root, "分支校样", 2);
      },
    );
  } finally {
    rmTree(base);
  }
});

async function target(page: Page, name: string, project: string) {
  // This request is handled solely by the named-pipe Core fixture passed to desktop().
  await desktopCall(page, "homecli.machines.add", {
    id: "hc-terminal-" + randomUUID(),
    target: { kind: "via", name, command: "/fixture" },
    interactive: false,
  });
  return desktopCall<{ id: string; revision: number }>(page, "homecli.workspaces.save", {
    machineId: "host-" + name,
    directory: "/srv/app",
    name: project,
  });
}

test("P7 U09 组合03 相同目录和原生 ID 的双机历史不串读，取消不启动", async () => {
  const core = await startHcHistoryCore();
  try {
    await desktop(
      { homecli: true },
      async ({ page }) => {
        const box = await target(page, "box", "沿海步道");
        const lab = await target(page, "lab", "预览站");
        await rail(page, "HomeCLI").click();
        const panel = page.getByRole("region", { name: "目标机会话历史" });
        const source = "019a7c31-2b9e-7c12-85fd-98abc0123500";
        for (const [name, project] of [
          ["box", box],
          ["lab", lab],
          ["box", box],
        ] as const) {
          await spaceRow(page, project.id).click();
          if (!(await panel.isVisible())) await openWorkspaceTool(page, "历史");
          const original = "host-" + name + " 原句";
          await button(panel, "查看记录 " + original).click();
          const detail = panel.getByTestId("history-transcript");
          await expect(detail.getByTestId("transcript-message").first()).toContainText(original);
          await expect(detail).toContainText(source);
          await expect(detail).toContainText("/srv/app");
          await expect(detail).not.toContainText(name === "box" ? "host-lab 原句" : "host-box 原句");
          if (name === "lab") {
            await scene(page, "homecli-remote", detail);
            await panel.getByTestId("history-resume").click();
            const confirm = page.getByTestId("history-launch");
            await expect(confirm).toContainText("预览站");
            await expect(button(confirm, "恢复会话")).toBeDisabled();
            await page.keyboard.press("Escape");
            await expect(confirm).toBeHidden();
          }
          await button(panel, "返回历史").click();
          await expect(button(panel, "查看记录 " + original)).toBeFocused();
        }
        const launches = core.calls.filter(({ method }) => method === "terminal.run").length;
        expect(launches).toBe(0);
        await record("same-path", { source, box: box.id, lab: lab.id, launches });
      },
      undefined,
      core.endpoint,
    );
  } finally {
    await core.close();
  }
});

test("P7 U09 双机 Agents、子任务预览返回、等待输入与未读完成、未归类归入沿用原终端", async () => {
  const core = await startHcTargetWorkspaces();
  try {
    await desktop(
      { homecli: true },
      async ({ page }) => {
        const box = await target(page, "box", "沿海步道");
        const lab = await target(page, "lab", "预览站");
        const live = {
          created_ms: Date.now(),
          state: "live",
          labels: {},
          finished_ms: null,
          exit_code: null,
          cwd: "/srv/app",
        };
        core.terminals.set("box/t3", {
          ...live,
          pid: 7303,
          address: "box/t3",
          title: "整理步道导览",
          status: { state: "working", app: "codex" },
        });
        core.terminals.set("box/t4", {
          ...live,
          pid: 7304,
          address: "box/t4",
          title: "核对地图编号",
          parent: "box/t3",
          status: { state: "working", app: "pi" },
        });
        core.terminals.set("lab/t3", {
          ...live,
          pid: 7305,
          address: "lab/t3",
          title: "审阅地图校样",
          status: { state: "blocked", app: "codex" },
        });
        core.terminals.set("box/t5", { ...live, pid: 7306, cwd: "/srv/temp", address: "box/t5", title: "未归类资料" });
        const completed = {
          ...live,
          pid: 7307,
          address: "lab/t6",
          title: "汇总照片清单",
          status: { state: "done", app: "pi" },
          status_ms: live.created_ms + 1,
        };
        core.terminals.set(completed.address, completed);
        core.terminals.set("lab/t7", {
          ...live,
          pid: 7308,
          address: "lab/t7",
          title: "草图待命",
          status: { state: "idle", app: "pi" },
        });
        await rail(page, "HomeCLI").click();
        const sidebar = page.getByRole("region", { name: "机器与 Space", exact: true });
        const machine = sidebar.getByRole("region", { name: "box", exact: true });
        const origin = sidebar.locator('[data-testid="homecli-space-item"][aria-pressed="true"]');
        const originalSpace = await identity(origin, "data-space-id");
        const tree = page.getByTestId("homecli-agents");
        await button(tree, "Agents").click();
        const row = (title: string) => tree.getByTestId("homecli-agent").filter({ hasText: title });
        const child = row("核对地图编号");
        await expect(child).toHaveAttribute("title", /box\/t4/);
        const childId = await identity(child, "data-agent-id");
        await button(tree, "收起子 Agent").click();
        await expect(tree.locator("[inert]").getByTestId("homecli-agent")).toHaveAttribute("data-agent-id", childId);
        await button(tree, "展开子 Agent").click();
        await expect(row("草图待命")).toContainText("待命");
        await expect(row("汇总照片清单")).toContainText("未读完成");
        await expect(row("审阅地图校样")).toContainText("等待输入");
        await scene(page, "homecli-agents", child);
        await child.click();
        const peek = dialog(page, "预览终端");
        const preview = peek.getByTestId("homecli-live-terminal");
        await expect(peek.locator("[data-agent-id]")).toHaveAttribute("data-agent-id", childId);
        await expect(preview).toContainText("box/t4");
        await expect(preview.locator(".xterm-helper-textarea")).toBeFocused();
        await scene(page, "homecli-peek", preview);
        await button(peek, "关闭预览").click();
        await expect(child).toBeFocused();
        await expect(origin).toHaveAttribute("data-space-id", originalSpace);
        expect(core.terminals.get("box/t4")?.state).toBe("live");

        await button(tree, "仅看需要处理的 Agent").click();
        await expect(tree.getByTestId("homecli-agent")).toHaveCount(2);
        const blocked = row("审阅地图校样");
        await blocked.click();
        await expect(preview).toContainText("lab/t3");
        await expect(preview.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
        await expect(preview).toContainText("等待输入");
        await scene(page, "homecli-waiting", preview);
        await button(peek, "关闭预览").press("Escape");
        await expect(blocked).toBeFocused();
        await expect(blocked).toContainText("等待输入");
        await button(tree, "显示全部 Agent").click();

        await button(page, "全部会话").click();
        const all = page.getByRole("region", { name: "全部会话", exact: true });
        await all.getByRole("radio", { name: "Space", exact: true }).press("Space");
        await expect(all.getByRole("heading", { name: /box \/ 沿海步道/ })).toBeVisible();
        await scene(page, "homecli-all", all);
        const waiting = all.getByTestId("space-session").filter({ hasText: "审阅地图校样" });
        const agentId = await identity(waiting, "data-agent-id");
        await all.getByRole("button", { name: /^筛选会话/ }).click();
        await all.getByRole("group", { name: "状态" }).getByRole("radio", { name: "待处理" }).press("Space");
        await expect(all.getByTestId("space-session")).toHaveCount(2);
        await all.getByRole("button", { name: /^筛选会话/ }).click();
        await expect(waiting).toHaveAttribute("data-agent-id", agentId);
        const done = all.getByTestId("space-session").filter({ hasText: "汇总照片清单" });
        const doneId = await identity(done, "data-agent-id");
        await expect(done).toContainText("未读完成");
        await expect(waiting).toContainText("等待输入");
        await scene(page, "homecli-pending", waiting);
        await done.click();
        await expect(preview).toContainText("lab/t6");
        await expect(preview.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
        await expect(preview).toContainText("空闲");
        await button(peek, "关闭预览").click();
        await expect(peek).toBeHidden();
        await expect(done).toHaveCount(0);
        await expect(all.getByRole("button", { name: /^筛选会话/ })).toBeFocused();
        await expect(waiting).toHaveAttribute("data-agent-id", agentId);
        await expect(row("汇总照片清单")).toContainText("空闲");
        completed.status_ms++;
        await expect(done).toHaveAttribute("data-agent-id", doneId, { timeout: 12_000 });
        await expect(done).toContainText("未读完成");
        for (const address of ["box/t4", "lab/t3", "lab/t6"])
          expect(core.attached.filter((id) => id === address)).toHaveLength(1);
        await test.step("390px 会话导航 → Agents → 子任务预览 → 返回", async () => {
          await page.setViewportSize({ width: 390, height: 844 });
          const navigation = button(page.getByTestId("homecli-module"), "会话导航");
          await navigation.click();
          const drawer = page.getByTestId("homecli-sidebar-drawer");
          const toggle = button(drawer, "Agents");
          await expect(toggle).toHaveAttribute("aria-expanded", "false");
          await toggle.click();
          await expect(toggle).toHaveAttribute("aria-expanded", "true");
          const mobileChild = drawer.getByTestId("homecli-agent").filter({ hasText: "核对地图编号" });
          await expect(mobileChild).toHaveAttribute("data-agent-id", childId);
          await mobileChild.click();
          await expect(drawer).toBeHidden();
          await expect(preview).toContainText("box/t4");
          await expect(preview.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
          await button(peek, "关闭预览").click();
          await expect(navigation).toBeFocused();
          await expect(all).toBeVisible();
          await expect(done).toHaveAttribute("data-agent-id", doneId);
          expect(core.attached.filter((id) => id === "box/t4")).toHaveLength(2);
          await page.setViewportSize({ width: 1440, height: 900 });
        });
        const current = page.getByTestId("homecli-live-terminal");
        await machine.getByRole("button", { name: /未归类/ }).click();
        const unassigned = page.getByRole("region", { name: "box / 未归类" });
        await unassigned.getByRole("button", { name: /未归类资料/ }).click();
        await expect(current).toContainText("box/t5");
        await button(page, "归入 Space").click();
        const assign = dialog(page, "归入 Space");
        await assign.getByRole("combobox", { name: "这台机器上的 Space" }).selectOption(box.id);
        await scene(page, "homecli-unassigned", assign);
        await button(assign, "继续").click();
        await expect(assign).toBeHidden();
        await expect(current).toContainText("box/t5");
        const launches = core.calls.filter(({ method }) => method === "terminal.run").length;
        expect(launches).toBe(0);
        await record("agent-identities", {
          originalSpace,
          childId,
          agentId,
          doneId,
          box: box.id,
          lab: lab.id,
          attached: core.attached,
          launches,
        });
      },
      undefined,
      core.endpoint,
    );
  } finally {
    await core.close();
  }
});
