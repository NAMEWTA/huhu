import { openWorkspaceTool } from "../helpers/homecli-tools.js";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { tmpdir } from "node:os";
import { expect, test } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { desktopCall } from "../ssh/workbench.js";
import type { WorkspaceLaunchView, WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";

test("#19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByRole("dialog", { name: "新建会话", exact: true })).toHaveCount(0);
    const pane = page.getByTestId("workspace-pane");
    const view = pane.getByTestId("terminal-view");
    await expect(view).toHaveAttribute("data-state", "open");
    await page.setViewportSize({ width: 800, height: 600 });
    await page.evaluate(() => {
      document.documentElement.style.zoom = "1.25";
    });
    const terminal = view.getByRole("application");
    await terminal.click();
    const screen = terminal.locator(".xterm-rows");
    const windows = process.platform === "win32";
    if (windows) await expect(screen).toContainText(/PS .*?>/u, { timeout: 20_000 });
    for (const [kind, name, type] of [
      ["drop", "demo.txt", "text/plain"],
      ["paste", "image.png", "image/png"],
    ] as const) {
      const marker = `REACHED-${kind}`;
      const output = new RegExp(`${marker}:${windows ? "[A-Za-z]:[\\\\/]" : "/"}`);
      await terminal
        .locator(".xterm-helper-textarea")
        .pressSequentially(windows ? `'${marker}:' + ` : `printf '${marker}:%s\\n' `);
      await expect(screen).toContainText(marker);
      await terminal.evaluate(
        (node, { kind, name, type }) => {
          const payload = new DataTransfer();
          payload.items.add(new File([new Uint8Array([32, 64, 255])], name, { type }));
          if (kind === "drop")
            node.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: payload }));
          else
            node.dispatchEvent(
              new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: payload }),
            );
        },
        { kind, name, type },
      );
      await expect(pane.getByRole("status")).toContainText("已插入 1 个目标路径");
      // 上一轮的同文案状态仍在场：以终端回显的新路径确认本轮已插入，再回车。
      await expect(screen).toContainText(new RegExp(`file-[\\w-]+\\.${name.split(".")[1]}`));
      await expect(screen).not.toContainText(output);
      await terminal.locator(".xterm-helper-textarea").press("Enter");
      await expect(screen).toContainText(output);
    }
  } finally {
    await close();
  }
});

test("#19 09 同一文件再次保存后，旧的提交确认会被拒绝", async () => {
  const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const { page, vault, close } = await openApp(
    {},
    withPluginChoices({ homecli: true }, (root) => {
      git(root, "init", "-b", "main");
      git(root, "config", "user.name", "Fixture");
      git(root, "config", "user.email", "workbench@example.invalid");
      git(root, "config", "core.hooksPath", process.platform === "win32" ? "NUL" : "/dev/null");
      git(root, "config", "commit.gpgsign", "false");
      const file = path.join(root, "reviewed.txt");
      writeFileSync(file, "base contents\n");
      git(root, "add", "--", "reviewed.txt");
      git(root, "commit", "-m", "initial");
      writeFileSync(file, "reviewed edit\n");
    }),
  );
  try {
    const initial = git(vault, "rev-parse", "HEAD");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByRole("button", { name: "Ctrl+Shift+P 命令", exact: true }).click();
    await page
      .getByRole("dialog", { name: "工作台命令" })
      .getByRole("button", { name: "工作区变更", exact: true })
      .click();
    const changes = page.getByRole("complementary", { name: "工作区变更" });
    await changes.getByRole("treeitem", { name: /reviewed\.txt/ }).click();
    const diff = changes.getByRole("region", { name: "差异 reviewed.txt" });
    await expect(diff).toContainText("reviewed edit");
    await diff.getByRole("tab", { name: "并排", exact: true }).click();
    await expect(diff.getByRole("tab", { name: "并排", exact: true })).toHaveAttribute("aria-selected", "true");
    await changes.getByRole("button", { name: "提交…", exact: true }).click();
    const confirmation = page.getByRole("dialog", { name: "确认提交文件" });
    await confirmation.getByLabel("提交说明").fill("reviewed");
    await expect(confirmation.getByRole("checkbox", { name: /reviewed\.txt/ })).toBeChecked();
    writeFileSync(path.join(vault, "reviewed.txt"), "changed again\n");
    await confirmation.getByRole("button", { name: /提交所选/ }).click();
    await expect(confirmation).toContainText("文件已被修改");
    expect(git(vault, "rev-parse", "HEAD")).toBe(initial);
    expect(git(vault, "status", "--porcelain", "--", "reviewed.txt")).toBe("M reviewed.txt");
  } finally {
    await close();
  }
});

test("hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格", async () => {
  test.setTimeout(90_000);
  let review = "";
  const git = (cwd: string, ...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        cwd,
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { encoding: "utf8" },
    ).trim();
  const { page, vault, close } = await openApp(
    {},
    withPluginChoices({ homecli: true }, (root) => {
      review = `${root}-review`;
      git(root, "init", "-b", "main", "--template=");
      mkdirSync(path.join(root, "src"));
      // Vault boot installs bundled skills and runtime state in the main checkout.
      writeFileSync(path.join(root, ".gitignore"), "/.agents/\n/.huhu/\n");
      writeFileSync(path.join(root, "src", "same.md"), "共同版本\n");
      git(root, "add", ".gitignore", "src/same.md");
      git(root, "commit", "-m", "共同提交");
      git(root, "worktree", "add", "-b", "review", review);
      writeFileSync(path.join(review, "review.md"), "仅右栏的提交\n");
      git(review, "add", "review.md");
      git(review, "commit", "-m", "右侧提交");
      writeFileSync(path.join(root, "src", "same.md"), "左栏未提交\n");
      writeFileSync(path.join(review, "src", "same.md"), "右栏未提交\n");
    }),
  );
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const spaces = await desktopCall<{ id: string; root: string; revision: number }[]>(
      page,
      "homecli.workspaces.local.list",
    );
    const space = spaces.find(({ root }) => root === vault)!;
    const scope = { spaceId: space.id, spaceRevision: space.revision };
    const basis = await desktopCall<WorkspaceView>(page, "homecli.layout.local.get", { spaceId: space.id });
    const start = (name: string, baseVersion: number, target: object, checkoutRoot?: string) =>
      desktopCall<WorkspaceLaunchView>(page, "homecli.sessions.launchInWorkspace", {
        ...scope,
        requestId: randomUUID(),
        baseVersion,
        name,
        target,
        checkoutRoot,
        provider: "shell",
      });
    const left = await start("hc05-main-shell", basis.version, { kind: "tab" });
    const right = await start(
      "hc05-review-shell",
      left.workspace.version,
      { kind: "leaf", ...left.placement!, direction: "right" },
      review,
    );
    expect(right.placement?.tab).toBe(left.placement?.tab);
    expect(right.receipt.checkoutRoot).toBe(review);

    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const pane = (id: string) => page.getByTestId("workspace-pane").and(page.locator(`[data-session-id="${id}"]`));
    for (const item of [left, right])
      await expect(pane(item.sessionId).getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    const focus = async (session: WorkspaceLaunchView) => {
      const target = pane(session.sessionId);
      const input = target.locator(".xterm-helper-textarea");
      await input.focus();
      await expect(input).toBeFocused();
      await expect(target).toHaveAttribute("data-active", "true");
    };
    const file = page.getByRole("complementary", { name: "工作区文件", exact: true });
    const project = page.getByRole("listitem").filter({
      has: page.getByTestId("homecli-space-item").and(page.locator(`[data-space-id="${space.id}"]`)),
    });
    await project.getByRole("button", { name: /^展开 .+ 项目$/ }).click();
    await project
      .getByTestId("space-session")
      .and(page.locator(`[data-session-id="${left.sessionId}"]`))
      .click();
    await expect(pane(left.sessionId)).toHaveAttribute("data-active", "true");
    await openWorkspaceTool(page, "文件");
    await file.getByRole("treeitem", { name: "src", exact: true }).press("ArrowRight");
    await file.getByRole("treeitem", { name: "same.md", exact: true }).press("Enter");
    await expect(file.getByRole("region", { name: "所选文件" })).toContainText("左栏未提交");
    await focus(right);
    await file.getByRole("treeitem", { name: "src", exact: true }).press("ArrowRight");
    await file.getByRole("treeitem", { name: "same.md", exact: true }).press("Enter");
    await expect(file.getByRole("region", { name: "所选文件" })).toContainText("右栏未提交");
    await page.getByRole("button", { name: "转到工作区或 Agent（Ctrl+K）" }).click();
    const search = page.getByRole("dialog", { name: "转到工作区或 Agent" });
    await search.getByRole("searchbox", { name: "搜索工作区或 Agent" }).fill(left.receipt.address);
    await search.getByRole("button").filter({ hasText: left.receipt.address }).click();
    await expect(search).toHaveCount(0);
    await expect(pane(left.sessionId)).toHaveAttribute("data-active", "true");
    await expect(file.getByRole("region", { name: "所选文件" })).toContainText("左栏未提交");
    await focus(right);

    await openWorkspaceTool(page, "变更");
    const changes = page.getByRole("complementary", { name: "工作区变更", exact: true });
    await changes.getByRole("treeitem", { name: /same\.md/ }).press("Enter");
    await expect(changes.getByRole("region", { name: "差异 src/same.md" })).toContainText("右栏未提交");
    await changes.getByRole("button", { name: "打开图谱" }).click();
    const graph = page.getByRole("region", { name: "Git 提交图谱" });
    const rightCommit = graph.getByRole("button", { name: "右侧提交", exact: true });
    const sharedCommit = graph.getByRole("button", { name: "共同提交", exact: true });
    const backToGraph = graph.getByRole("button", { name: "返回图谱", exact: true });
    await expect(changes).toBeHidden();
    await rightCommit.click();
    await expect(graph.getByRole("region", { name: "差异 review.md" })).toContainText("仅右栏的提交");
    await graph.getByRole("treeitem", { name: /review\.md/ }).press("Enter");
    await expect(graph.getByRole("region", { name: "差异 review.md" })).toContainText("仅右栏的提交");
    await backToGraph.click();
    await expect(rightCommit).toBeFocused();
    await sharedCommit.click();
    await graph.getByRole("treeitem", { name: /same\.md/ }).press("Enter");
    await expect(graph.getByRole("region", { name: "差异 src/same.md" })).toContainText("共同版本");
    await graph.getByRole("button", { name: "返回工作区变更" }).click();
    await focus(left);
    await changes.getByRole("treeitem", { name: /same\.md/ }).press("Enter");
    await expect(changes.getByRole("region", { name: "差异 src/same.md" })).toContainText("左栏未提交");
    await focus(right);
    await changes.getByRole("button", { name: "打开图谱" }).click();
    await expect(graph.getByRole("region", { name: "差异 src/same.md" })).toContainText("共同版本");
    await backToGraph.click();
    await expect(sharedCommit).toHaveAttribute("aria-pressed", "true");
    await expect(sharedCommit).toBeFocused();
    await graph.getByRole("button", { name: "返回工作区变更" }).click();
    const reviewPanel = page.getByTestId("review-panel");
    const reviewToggle = page
      .getByRole("menu", { name: "分栏更多操作", exact: true })
      .getByTestId("homecli-review-toggle");
    for (const [session, checkoutRoot, label] of [
      [left, undefined, "左栏未提交"],
      [right, review, "右栏未提交"],
    ] as const) {
      await pane(session.sessionId).getByTestId("workspace-pane-menu").click();
      const [response] = await Promise.all([
        page.waitForResponse((response) => {
          const request = response.request();
          if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/v1/call") return false;
          const call = request.postDataJSON();
          return call?.capability === "homecli.workspaces.review.diff" && call.input?.spaceId === space.id;
        }),
        reviewToggle.click(),
      ]);
      expect(response.request().postDataJSON().input.checkoutRoot).toBe(checkoutRoot);
      expect(await response.json()).toMatchObject({
        ok: true,
        data: { files: [expect.objectContaining({ path: "src/same.md" })] },
      });
      await reviewPanel.getByRole("treeitem", { name: /same\.md/ }).press("Enter");
      await expect(reviewPanel.getByTestId("review-file-title")).toHaveText("src/same.md");
      await expect(reviewPanel).toContainText(label);
      await pane(session.sessionId).getByTestId("workspace-pane-menu").click();
      await reviewToggle.click();
      await expect(reviewPanel).toBeHidden();
    }
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await expect(page.getByLabel("目标工作树")).toHaveValue(review);
    const unchanged = await desktopCall<WorkspaceView>(page, "homecli.layout.local.get", { spaceId: space.id });
    expect(unchanged.version).toBe(right.workspace.version);
    expect(unchanged.layout).toEqual(right.workspace.layout);
    await page.keyboard.press("Escape");
    if (process.platform !== "win32") {
      git(vault, "worktree", "move", review, review + "-moved");
      await openWorkspaceTool(page, "文件");
      await expect(file.getByRole("status")).toHaveText("原工作树目录不可用。请选择有效工作树。");
      await expect(file.locator("code")).toHaveText(review);
      await expect(file.getByRole("button", { name: "选择工作树" })).toBeEnabled();
    }
  } finally {
    await close();
    rmSync(review, { recursive: true, force: true });
    rmSync(review + "-moved", { recursive: true, force: true });
  }
});

test("hc05 从所选工作树恢复原生历史并按新进程定位原分栏", async () => {
  const config = mkdtempSync(path.join(tmpdir(), "huhu-hc05-history-"));
  const command = path.join(config, process.platform === "win32" ? "pi-fixture.cmd" : "pi-fixture");
  const historyId = "hc05-linked-history";
  const historyTitle = "右侧工作树原始会话";
  let review = "";
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", [
      "-C",
      cwd,
      "-c",
      "core.symlinks=false",
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ]);
  try {
    const script =
      process.platform === "win32"
        ? '@echo off\r\nif "%~1"=="--version" (echo pi 1.0.0&exit /b 0)\r\nif "%~1"=="--help" (echo   --session PATH&exit /b 0)\r\necho hc05 Pi ready\r\nset /p "line="\r\n'
        : "#!/bin/sh\ncase \"$1\" in --version) echo 'pi 1.0.0';; --help) echo '  --session PATH';; *) echo 'hc05 Pi ready'; cat;; esac\n";
    writeFileSync(command, script, { mode: 0o755 });
    fixture = await openApp(
      {},
      withPluginChoices({ homecli: true }, (root) => {
        review = root + "-history";
        git(root, "init", "-b", "main", "--template=");
        git(root, "commit", "--allow-empty", "-m", "共同提交");
        git(root, "worktree", "add", "-b", "review-history", review);
        mkdirSync(path.join(review, "src"));
        const timestamp = "2026-12-01T10:00:00.000Z";
        const rows = [
          { type: "session", version: 3, id: historyId, timestamp, cwd: path.join(review, "src") },
          {
            type: "message",
            id: "p1",
            parentId: null,
            timestamp,
            message: { role: "user", content: [{ type: "text", text: historyTitle }] },
          },
        ];
        writeFileSync(
          path.join(config, historyId + ".jsonl"),
          rows.map((row) => JSON.stringify(row)).join("\n") + "\n",
        );
      }),
    );
    const { page, vault } = fixture;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await desktopCall(page, "homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: null,
      agents: {
        pi: { command, env: { PI_CODING_AGENT_DIR: config, PI_CODING_AGENT_SESSION_DIR: config } },
        claude: { enabled: false },
        codex: { enabled: false },
        agy: { enabled: false },
      },
    });
    const spaces = await desktopCall<{ id: string; root: string; revision: number }[]>(
      page,
      "homecli.workspaces.local.list",
    );
    const space = spaces.find(({ root }) => root === vault)!;
    const basis = await desktopCall<WorkspaceView>(page, "homecli.layout.local.get", { spaceId: space.id });
    const shell = await desktopCall<WorkspaceLaunchView>(page, "homecli.sessions.launchInWorkspace", {
      spaceId: space.id,
      spaceRevision: space.revision,
      baseVersion: basis.version,
      requestId: randomUUID(),
      target: { kind: "tab" },
      checkoutRoot: review,
      provider: "shell",
    });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const pane = (id: string) => page.getByTestId("workspace-pane").and(page.locator('[data-session-id="' + id + '"]'));
    await expect(pane(shell.sessionId).getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    await pane(shell.sessionId).locator(".xterm-helper-textarea").focus();
    const historyReply = (capability: string) =>
      page.waitForResponse((response) => {
        const request = response.request();
        if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/v1/call") return false;
        const call = request.postDataJSON();
        return call?.capability === capability && call.input?.spaceId === space.id;
      });
    const [reply] = await Promise.all([historyReply("homecli.history.local.list"), openWorkspaceTool(page, "历史")]);
    expect(reply.request().postDataJSON().input.checkoutRoot).toBe(review);
    expect(await reply.json()).toMatchObject({
      ok: true,
      data: {
        entries: [
          expect.objectContaining({
            nativeSessionId: historyId,
            title: historyTitle,
            cwd: path.join(review, "src"),
            canResume: true,
          }),
        ],
      },
    });
    const history = page.getByRole("complementary", { name: "会话历史", exact: true });
    const historyEntry = history.getByRole("button", { name: `查看记录 ${historyTitle}`, exact: true });
    await historyEntry.click();
    await history.getByTestId("history-resume").click();
    const [launched] = await Promise.all([
      historyReply("homecli.history.workspaceLaunch"),
      page.getByTestId("history-launch").getByRole("button", { name: "恢复会话" }).click(),
    ]);
    const { data: resumed } = (await launched.json()) as { data: WorkspaceLaunchView };
    expect(resumed.receipt.checkoutRoot).toBe(review);
    expect(resumed.placement).toMatchObject({ tab: expect.any(String), leaf: expect.any(String) });
    const sessions = () =>
      desktopCall<{ id: string; nativeSessionId?: string; cwd: string }[]>(page, "homecli.sessions.list");
    await expect
      .poll(async () => (await sessions()).find(({ nativeSessionId }) => nativeSessionId === historyId))
      .toMatchObject({ cwd: path.join(review, "src") });
    const restored = (await sessions()).find(({ nativeSessionId }) => nativeSessionId === historyId)!;
    expect(restored.id).toBe(resumed.sessionId);
    expect(restored.id).not.toBe(shell.sessionId);
    await expect(pane(restored.id).locator(".xterm-rows")).toContainText("hc05 Pi ready");
    const tabs = page.getByTestId("homecli-workspace-tabstrip").getByRole("tab");
    await expect(tabs).toHaveCount(2);
    const resumedTab = tabs.and(page.locator(`[data-strip-tab="${resumed.placement!.tab}"]`));
    await expect(resumedTab).toHaveAttribute("aria-selected", "true");
    // 关闭标签会终止进程。切回 Shell，让恢复的会话留在后台，再从历史定位到原分栏。
    await tabs.and(page.locator(`[data-strip-tab="${shell.placement!.tab}"]`)).click();
    await expect(tabs).toHaveCount(2);
    await expect(resumedTab).toHaveAttribute("aria-selected", "false");
    await expect(pane(shell.sessionId)).toHaveAttribute("data-active", "true");
    await openWorkspaceTool(page, "历史");
    await expect(historyEntry).toContainText("运行中");
    if ((await historyEntry.getAttribute("aria-expanded")) !== "true") await historyEntry.click();
    await expect(history.getByTestId("history-locate")).toBeVisible();
    const [located] = await Promise.all([
      historyReply("homecli.history.locate"),
      history.getByTestId("history-locate").click(),
    ]);
    expect(located.request().postDataJSON().input.checkoutRoot).toBe(review);
    const placement = await located.json();
    expect(placement).toMatchObject({
      ok: true,
      data: {
        spaceId: space.id,
        sessionId: restored.id,
        terminalId: resumed.receipt.address,
        generation: resumed.receipt.processGeneration,
        tab: resumed.placement!.tab,
        leaf: resumed.placement!.leaf,
      },
    });
    await expect(history).toBeHidden();
    await expect(resumedTab).toHaveAttribute("aria-selected", "true");
    await expect(pane(restored.id)).toHaveAttribute("data-pane-id", placement.data.leaf);
    await expect(pane(restored.id)).toHaveAttribute("data-active", "true");
    await expect(pane(restored.id).locator(".xterm-helper-textarea")).toBeFocused();
    await expect(tabs).toHaveCount(2);
    expect(
      (await sessions()).filter(({ nativeSessionId }) => nativeSessionId === historyId).map(({ id }) => id),
    ).toEqual([restored.id]);
  } finally {
    await fixture?.close();
    if (review) rmSync(review, { recursive: true, force: true });
    rmSync(config, { recursive: true, force: true });
  }
});

test("hc05 Home CLI 与 Vault 同步对比来回切换，分别恢复差异文件和原终端", async () => {
  const scratch = mkdtempSync(path.join(tmpdir(), "huhu-hc05-sync-"));
  const remote = path.join(scratch, "vault.git");
  const git = (cwd: string, ...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        cwd,
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { encoding: "utf8" },
    ).trim();
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    git(scratch, "init", "--bare", "-q", "-b", "main", remote);
    fixture = await openApp(
      {},
      withPluginChoices({ homecli: true, versioning: true }, (root) => {
        git(root, "init", "-q", "-b", "main", "--template=");
        writeFileSync(path.join(root, "local.md"), "本地初始版本\n");
        git(root, "add", "local.md");
        git(root, "commit", "-qm", "共同提交");
        git(root, "switch", "-qc", "fixture-remote");
        writeFileSync(path.join(root, "a-first.md"), "远端首个文件\n");
        writeFileSync(path.join(root, "b-selected.md"), "远端选中的版本\n");
        git(root, "add", "a-first.md", "b-selected.md");
        git(root, "commit", "-qm", "远端新增两份文件");
        git(root, "push", "-q", remote, "HEAD:main");
        git(root, "switch", "-q", "main");
        writeFileSync(path.join(root, "local.md"), "原窗格的本地草稿\n");
      }),
    );
    const { page, vault } = fixture;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    let previewRequests = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/api/v1/call" &&
        request.postDataJSON()?.capability === "sync.preview"
      )
        previewRequests++;
    });
    await desktopCall(page, "sync.update", { remote, branch: "main" });

    const home = page.getByRole("button", { name: "HomeCLI", exact: true }).first();
    const versioning = page.getByRole("button", { name: "版本历史", exact: true }).first();
    await home.click();
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    const pane = page.getByTestId("workspace-pane");
    const terminal = pane.getByTestId("terminal-view");
    await expect(terminal).toHaveAttribute("data-state", "open");
    const originalTerminal = await terminal.elementHandle();
    const originalSession = await pane.getAttribute("data-session-id");
    if (process.platform === "win32")
      await expect(terminal.locator(".xterm-rows")).toContainText(/PS .*?>/u, { timeout: 20_000 });
    await terminal.locator(".xterm-helper-textarea").pressSequentially("draft-hc05-sync");
    await expect(terminal.locator(".xterm-rows")).toContainText("draft-hc05-sync");
    await openWorkspaceTool(page, "变更");
    const changes = page.getByRole("complementary", { name: "工作区变更", exact: true });
    await changes.getByRole("treeitem", { name: /local\.md/ }).press("Enter");
    const localDiff = changes.getByRole("region", { name: "差异 local.md", exact: true });
    await expect(localDiff).toContainText("原窗格的本地草稿");

    await versioning.click();
    await page.getByTestId("versioning-nav-sync").click();
    await page.getByTestId("sync-preview").click();
    const sync = page.getByTestId("sync-preview-result");
    const pull = sync.getByRole("tab", { name: "待拉取 · 2", exact: true });
    const selected = sync.getByRole("treeitem", { name: "b-selected.md", exact: true });
    await pull.click();
    await selected.click();
    const remoteDiff = sync.getByRole("region", { name: "差异 b-selected.md", exact: true });
    await expect(remoteDiff).toContainText("远端选中的版本");
    const originalHead = git(vault, "rev-parse", "HEAD");

    await home.click();
    const versionPane = page.locator('[data-pane="versioning"]').filter({ has: page.getByTestId("versioning-module") });
    await expect(versionPane).toHaveAttribute("data-layer", "hidden");
    await expect(versionPane).toHaveAttribute("inert", "");
    await expect(versionPane).toHaveAttribute("aria-hidden", "true");
    await expect(pane).toHaveAttribute("data-session-id", originalSession!);
    await expect(terminal.locator(".xterm-rows")).toContainText("draft-hc05-sync");
    expect(await terminal.evaluate((node, previous) => node === previous, originalTerminal)).toBe(true);
    await expect(localDiff).toContainText("原窗格的本地草稿");

    await versioning.click();
    await expect(versionPane).toHaveAttribute("data-layer", "active");
    await expect(page.getByTestId("versioning-nav-sync")).toHaveAttribute("aria-pressed", "true");
    await expect(pull).toHaveAttribute("aria-selected", "true");
    await expect(selected).toHaveAttribute("aria-selected", "true");
    await expect(remoteDiff).toContainText("远端选中的版本");
    expect(previewRequests).toBe(1);
    expect(git(vault, "rev-parse", "HEAD")).toBe(originalHead);
  } finally {
    await fixture?.close();
    rmSync(scratch, { recursive: true, force: true });
  }
});
