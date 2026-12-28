import { chromium, expect, test, type Browser, type Locator } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import { graphGitOverrides, initGraphRepository, runGraphGit } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { graphSession, interruptibleGraphEvents } from "../helpers/versioning-graph-events.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const current = "中文 稿.md";
const slow = "slow.md";
const marker = "迟到正文不可回闪";
const oldPath = ".agents/hidden.md";
const newPath = "renamed.md";
const secret = "合成受保护内容";

function seedHistory(root: string) {
  const git = initGraphRepository(root);
  git("config", "core.autocrlf", "false");
  const write = (file: string, body: string | Buffer) => writeFileSync(join(root, file), body);
  write(current, "未获取的祖先\n");
  git("add", "--", current);
  git("commit", "-qm", "未获取的祖先");
  const missing = git("rev-parse", "HEAD");
  mkdirSync(join(root, ".agents"));
  write(oldPath, secret);
  write(current, "浅边界旧稿\n");
  git("add", "--", oldPath, current);
  git("commit", "-qm", "浅边界");
  const boundary = git("rev-parse", "HEAD");
  git("mv", "--", oldPath, newPath);
  write(current, "选中提交新稿\n");
  write(slow, marker + "\n");
  write("cover.png", Buffer.from([0, 255, 34]));
  write("large.txt", "x".repeat(96 * 1024 + 1));
  git("add", "--", current, slow, "cover.png", "large.txt");
  git("commit", "-qm", "分离版本");
  expect(git("diff", "--name-status", "-M", boundary, "HEAD")).toContain(`R100\t${oldPath}\t${newPath}`);
  return { missing, boundary, head: git("rev-parse", "HEAD") };
}

function snapshot(vault: string, shallow = true) {
  const git = (...args: string[]) => runGraphGit(vault, ["--no-optional-locks", ...args]);
  const digest = (file: string) =>
    createHash("sha256")
      .update(readFileSync(join(vault, file)))
      .digest("hex");
  return {
    head: git("rev-parse", "HEAD"),
    branch: git("rev-parse", "--abbrev-ref", "HEAD"),
    refs: git("show-ref"),
    index: digest(".git/index"),
    shallow: shallow ? digest(".git/shallow") : null,
    tracked: git("ls-files", "--stage", "-z"),
    files: [current, slow, newPath, "cover.png", "large.txt", "draft.md"].map(digest),
  };
}

// Hold the real, decoded result. Delaying the HTTP request alone lets the browser
// cancel it on selection change and never exercises a late successful read.
async function holdFile(details: Locator, head: string) {
  return details.evaluateHandle(
    (pane, { head, slow, marker }) => {
      const decode = Response.prototype.json;
      const gate = Promise.withResolvers<void>();
      let heldAt: number | undefined;
      let delivered = false;
      let flashed = false;
      const observer = new MutationObserver(() => {
        if (pane.textContent?.includes(marker)) flashed = true;
      });
      observer.observe(pane, { childList: true, subtree: true, characterData: true });
      Response.prototype.json = async function (this: Response) {
        const result = await decode.call(this);
        const data = result?.data;
        if (
          this.url.endsWith("/api/v1/call") &&
          result?.ok &&
          data?.kind === "file" &&
          data.id === head &&
          data.path === slow &&
          data.after?.text === marker + "\n"
        ) {
          heldAt = performance.now();
          await gate.promise;
          delivered = true;
        }
        return result;
      };
      return {
        ready: () => heldAt !== undefined && performance.now() - heldAt >= 500,
        async finish() {
          Response.prototype.json = decode;
          gate.resolve();
          await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          observer.disconnect();
          return { delivered, flashed, connected: pane.isConnected };
        },
      };
    },
    { head, slow, marker },
  );
}

test("B01–03 浅克隆分离 HEAD 保留缺父提示，换文件不回闪且保留暂存和工作区", async () => {
  test.setTimeout(90_000);
  const source = mkdtempSync(join(tmpdir(), "huhu-graph-edges-"));
  let app: Awaited<ReturnType<typeof openOwnedApp>> | undefined;
  try {
    const { head, boundary, missing } = seedHistory(source);
    app = await openOwnedApp(graphGitOverrides(source), (root) => {
      const git = (...args: string[]) => runGraphGit(root, args);
      git("clone", "--template=", "--depth=2", "-q", pathToFileURL(source).href, ".");
      git("switch", "-q", "--detach", head);
      git("remote", "remove", "origin");
      git("branch", "-f", "main", boundary);
      expect(git("rev-parse", "--is-shallow-repository")).toBe("true");
      expect(git("rev-list", "--parents", "HEAD")).toBe(`${head} ${boundary}\n${boundary}`);
      expect(git("cat-file", "-p", boundary)).toContain("parent " + missing);
      writeFileSync(join(root, current), "手工暂存稿\n");
      git("add", "--", current);
      writeFileSync(join(root, current), "暂存后继续修改\n");
      writeFileSync(join(root, "draft.md"), "未跟踪草稿\n");
      withPluginChoices({ versioning: true })(root);
    });
    const { page, vault } = app;
    await engineReady(page);
    const before = snapshot(vault);
    expect(before).toMatchObject({ head, branch: "HEAD", refs: boundary + " refs/heads/main" });
    expect(runGraphGit(vault, ["show", ":" + current])).toBe("手工暂存稿");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("workbench-nav-button").click();
    const drawer = page.getByTestId("workbench-drawer");
    await drawer.getByRole("button", { name: "版本历史", exact: true }).click();
    await expect(drawer).toBeHidden();
    const graph = page.getByTestId("git-page").getByTestId("commit-graph");
    const row = (id: string) => graph.locator(`tr[data-commit="${id}"]`);
    const details = graph.getByRole("complementary", { name: "所选提交详情" });
    const entry = (path: string) => details.locator(`[role="treeitem"][data-item-path="${path}"]`);
    const diff = (path: string) => details.getByRole("region", { name: "差异 " + path, exact: true });
    await expect(graph.getByText("分离 HEAD", { exact: true })).toBeVisible();
    await expect(graph.locator("tr[data-commit]")).toHaveCount(2);
    await expect(row(head).locator('[data-kind="head"]')).toHaveText("HEAD");
    await expect(row(missing)).toHaveCount(0);
    await expect(graph.getByTestId("commit-graph-worktree-row").getByRole("button")).toHaveAccessibleName(
      /^打开工作区变更 未暂存 [1-9]\d* · 暂存 1$/,
    );
    await row(boundary).getByRole("button").press("Enter");
    await expect(details.getByRole("button", { name: "跳转到父提交 " + missing })).toBeVisible();
    const missingParent = "比较所需的父提交或文件对象不可用。";
    await expect(details.getByRole("status").filter({ hasText: missingParent })).toHaveText(missingParent);
    await expect(details.getByRole("treeitem")).toHaveCount(0);
    await expect(details.getByRole("region", { name: "文件预览" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(row(boundary).getByRole("button")).toBeFocused();
    await row(head).getByRole("button").press("Enter");
    await expect(details.getByText("受保护的路径已隐藏，不计入统计。")).toBeVisible();
    await expect(details.getByRole("treeitem")).toHaveCount(4);
    await expect(details).not.toContainText(/hidden\.md|renamed\.md|合成受保护内容/u);
    const restricted = await call(page, "git.history", { request: { kind: "file", id: head, path: newPath } });
    expect(restricted).toMatchObject({ oldPath: null, before: { kind: "restricted" }, after: { kind: "restricted" } });
    expect(JSON.stringify(restricted)).not.toContain(secret);
    expect(JSON.stringify(restricted)).not.toContain(oldPath);
    for (const [file, hint] of [
      ["cover.png", "二进制文件，无法显示文本"],
      ["large.txt", "文件超过预览上限"],
    ] as const) {
      await entry(file).press("Enter");
      await expect(diff(file)).toContainText(head.slice(0, 12) + " · " + hint);
      await expect(diff(file)).toContainText("第一父提交 " + boundary.slice(0, 12) + " · 此版本无文件");
      await expect(details.getByRole("tab", { name: "删除前" })).toHaveCount(0);
    }
    const pending = await holdFile(details, head);
    let observed;
    try {
      await entry(slow).press("Enter");
      await expect.poll(() => pending.evaluate((probe) => probe.ready()), { timeout: 12_000 }).toBe(true);
      await expect(details.getByText("正在读取文件版本…")).toBeVisible();
      await entry(current).press("Enter");
      await expect(diff(current)).toContainText("浅边界旧稿");
      await expect(diff(current)).toContainText("选中提交新稿");
    } finally {
      observed = await pending.evaluate((probe) => probe.finish());
      await pending.dispose();
    }
    expect(observed).toEqual({ delivered: true, flashed: false, connected: true });
    await expect(entry(current)).toHaveAttribute("aria-selected", "true");
    await expect(diff(current)).toContainText("第一父提交 " + boundary.slice(0, 12));
    await expect(details).not.toContainText(/迟到正文|手工暂存稿|暂存后继续修改/u);
    await details.getByRole("tab", { name: "文件内容" }).click();
    await expect(details.locator("pre")).toHaveText("选中提交新稿");
    await page.keyboard.press("Escape");
    await expect(row(head).getByRole("button")).toBeFocused();
    expect(snapshot(vault)).toEqual(before);
  } finally {
    try {
      await app?.close();
    } finally {
      rmSync(source, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});

test.describe("B02 受邀 Web 的授权交接", () => {
  test.use({ trace: "off", video: "off", screenshot: "off" });

  test("已解码差异在断线撤权后迟到，换主体登录不得回闪或复用旧响应", async () => {
    test.setTimeout(100_000);
    let head!: string;
    const { page, vault, close } = await openOwnedApp(
      graphGitOverrides(tmpdir()),
      withPluginChoices({ versioning: true }, (root) => {
        head = seedHistory(root).head;
        writeFileSync(join(root, "draft.md"), "未跟踪草稿\n", { flag: "wx" });
      }),
    );
    let browser: Browser | undefined;
    try {
      await engineReady(page);
      const listener = await startLocalHost(page);
      const first = await createWebAccess(page, listener, "B02 原图谱会话");
      const next = await createWebAccess(page, listener, "B02 新图谱会话");
      expect(next.id).not.toBe(first.id);
      const before = snapshot(vault, false);
      browser = await chromium.launch({ headless: true });
      const web = await browser.newPage({
        viewport: { width: 1440, height: 800 },
        reducedMotion: "reduce",
        locale: "zh-CN",
      });
      const stream = await interruptibleGraphEvents(web);
      const link = new URL(first.link);
      link.pathname = formatWebLocation({ module: "versioning", target: "git/commits/" + head });
      await connectWebWorkbench(web, link.href);
      const previous = await graphSession(web, first.origin);
      const graph = web.getByTestId("git-page").getByTestId("commit-graph");
      const details = graph.getByRole("complementary", { name: "所选提交详情" });
      const row = (path: string) => details.locator('[role="treeitem"][data-item-path="' + path + '"]');
      const diff = (path: string) => details.getByRole("region", { name: "差异 " + path, exact: true });
      const selectControl = async () => {
        await expect(details.locator('code[title="' + head + '"]')).toBeVisible();
        await expect(details.getByText("受保护的路径已隐藏，不计入统计。")).toBeVisible();
        await expect(details).not.toContainText(/hidden\.md|renamed\.md|合成受保护内容/u);
        await row(current).press("Enter");
        await expect(diff(current)).toContainText("浅边界旧稿");
        await expect(diff(current)).toContainText("选中提交新稿");
      };
      await selectControl();
      // Observe the document, not the outgoing pane. A second login replaces the pane.
      const pending = await holdFile(web.locator("body"), head);
      let observed;
      try {
        await row(slow).press("Enter");
        await expect.poll(() => pending.evaluate((probe) => probe.ready()), { timeout: 12_000 }).toBe(true);
        await expect(details.getByText("正在读取文件版本…")).toBeVisible();
        await stream.interrupt(async () => {
          expect(await call(page, "access.keys.revoke", { id: first.id })).toEqual({ revoked: true });
        });
        const login = web.getByLabel("网页访问密钥", { exact: true });
        await expect(web.getByRole("alert").filter({ hasText: "浏览器会话已失效" })).toBeVisible({ timeout: 12_000 });
        await expect(login).toBeVisible();
        await expect(graph).toHaveCount(0);
        await expect(web.locator("body")).not.toContainText(/迟到正文|浅边界旧稿|选中提交新稿|中文 稿\.md|slow\.md/u);
        const denied = await web.request.get(first.origin + "/api/v1/bootstrap");
        try {
          expect(denied.status()).toBe(401);
        } finally {
          await denied.dispose();
        }
        const key = new URLSearchParams(new URL(next.link).hash.slice(1)).get("key");
        if (!key) throw new Error("新测试会话缺少网页访问密钥");
        await login.fill(key);
        await web.getByRole("button", { name: "登录", exact: true }).click();
        await engineReady(web);
        const resumed = await graphSession(web, next.origin);
        expect(resumed.vaultInstance === previous.vaultInstance).toBe(true);
        expect(resumed.sessionId !== previous.sessionId).toBe(true);
        expect(resumed.draftScopeId !== previous.draftScopeId).toBe(true);
        await selectControl();
      } finally {
        observed = await pending.evaluate((probe) => probe.finish());
        await pending.dispose();
      }
      expect(observed).toEqual({ delivered: true, flashed: false, connected: true });
      await expect(row(current)).toHaveAttribute("aria-selected", "true");
      await expect(diff(current)).toContainText("选中提交新稿");
      await expect(details).not.toContainText(marker);
      const [fresh] = await Promise.all([
        web.waitForResponse((response) => {
          const req = response.request();
          if (req.method() !== "POST" || new URL(req.url()).pathname !== "/api/v1/call") return false;
          const body = req.postDataJSON();
          const file = body?.input?.request;
          return body?.capability === "git.history" && file?.kind === "file" && file.id === head && file.path === slow;
        }),
        row(slow).press("Enter"),
      ]);
      expect(fresh.ok()).toBe(true);
      expect(await fresh.json()).toMatchObject({
        ok: true,
        data: { kind: "file", id: head, path: slow, after: { text: marker + "\n" } },
      });
      await expect(row(slow)).toHaveAttribute("aria-selected", "true");
      await expect(diff(slow)).toContainText(marker);
      expect(snapshot(vault, false)).toEqual(before);
    } finally {
      try {
        await browser?.close();
      } finally {
        await close();
      }
    }
  });
});
