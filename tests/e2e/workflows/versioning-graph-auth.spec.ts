import { chromium, expect, test, type Browser } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import { graphGitOverrides } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { graphSession, interruptibleGraphEvents } from "../helpers/versioning-graph-events.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { current, slow, marker, seedHistory, snapshot, holdFile } from "../helpers/versioning-graph-history.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

test.describe("B02 受邀 Web 的授权交接", () => {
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
