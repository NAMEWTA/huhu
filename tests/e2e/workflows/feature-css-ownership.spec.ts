import { chromium, expect, test, type Browser } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { graphGitOverrides, initGraphRepository } from "../../../packages/ui/test/commit-graph-fixture.js";
import postcss from "postcss";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
const artifact = process.env["HUHU_U0_DESKTOP_APP"];
test.skip(!artifact, "需要同一产品的桌面与 Web 真实构建");

for (const [first, target] of [
  ["", "笔记"],
  ["版本历史", "笔记"],
  ["HomeCLI", "笔记"],
  ["HomeCLI", "版本历史"],
  ["版本历史", "HomeCLI"],
  ["版本历史", "版本历史"],
] as const) {
  const graph = target !== "笔记";
  const title = graph
    ? "A14 " + first + " 图谱样式首次失败后" + (first === target ? "原位重试" : "转到 " + target)
    : first
      ? "A14 " + first + " 差异样式首次失败后转到 Notes 恢复相同资源"
      : "A14 专属CSS不进入root，Notes查看差异才实际加载且失败不丢编辑";
  test(title, async ({ browserName }, info) => {
    void browserName;
    test.setTimeout(180_000);
    const stylePaths = new Set<string>();
    const groups = {
      xterm: ".xterm",
      terminal: ".hu-terminal-wrap",
      review: ".hu-review-diff",
      graph: ".hu-commit-graph-page",
      tree: ".hu-file-tree > file-tree-container",
      status: ".hu-status-tree",
    };
    for (const root of [
      path.join(artifact!, "out/renderer"),
      path.resolve(artifact!, "../web/dist"),
      path.resolve(artifact!, "../web/out/standalone"),
    ]) {
      const manifest = JSON.parse(readFileSync(path.join(root, "renderer-assets.json"), "utf8")) as {
        host: string;
        files: Record<string, { required: boolean; size: number }>;
      };
      const found = new Map<string, Set<string>>();
      for (const [name, metadata] of Object.entries(manifest.files)) {
        if (!name.endsWith(".css")) continue;
        postcss.parse(readFileSync(path.join(root, name), "utf8")).walkRules((rule) => {
          for (const [group, selector] of Object.entries(groups)) {
            const normalized = (value: string) => value.replace(/\s+/g, " ").replace(/\s*([>+~,])\s*/g, "$1");
            if (normalized(rule.selector) !== normalized(selector)) continue;
            expect(metadata.required, `${root} ${group} ${name}`).toBe(false);
            let names = found.get(group);
            if (!names) found.set(group, (names = new Set()));
            names.add(name);
            if (group === (graph ? "graph" : "review") && manifest.host === "web") stylePaths.add("/" + name);
          }
        });
      }
      for (const group of Object.keys(groups)) expect(found.get(group)?.size, `${root} ${group}`).toBe(1);
      await info.attach(`owned-css-${path.basename(root)}`, {
        body: JSON.stringify(Object.fromEntries([...found].map(([group, names]) => [group, [...names]]))),
        contentType: "application/json",
      });
    }

    const note = "差异按需.md";
    const desktop = await openApp(
      graph ? graphGitOverrides(tmpdir()) : {},
      withPluginChoices(
        { notes: true, versioning: graph || first === "版本历史", homecli: graph || first === "HomeCLI" },
        (folder) => {
          if (graph) initGraphRepository(folder);
          writeFileSync(path.join(folder, note), "# 原内容\n");
        },
      ),
      artifact!,
    );
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({ headless: true });
      await engineReady(desktop.page);
      await call(desktop.page, "settings.update", { patch: { editor: { autosave: false } } });
      const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "真实差异按需");
      const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
      const requested: string[] = [];
      page.on("request", (request) => {
        const pathname = new URL(request.url()).pathname;
        if (stylePaths.has(pathname)) requested.push(pathname);
      });
      await connectWebWorkbench(page, access.link);
      await page.goto(new URL(formatWebLocation({ module: "notes", target: note }), access.origin).href);
      const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
      await expect(editor).toContainText("原内容");
      expect(requested).toEqual([]);
      let failed = false;
      const retry = Promise.withResolvers<void>();
      await page.route(
        (url) => stylePaths.has(url.pathname),
        async (route) => {
          if (!failed) {
            failed = true;
            await route.abort();
          } else {
            await retry.promise;
            await route.continue();
          }
        },
      );

      if (first) {
        await page.getByRole("button", { name: first, exact: true }).first().click();
        await expect(
          page.getByText(first === "HomeCLI" ? "智能体加载失败" : "版本加载失败", { exact: true }),
        ).toBeVisible();
        expect(failed).toBe(true);
        expect(requested).toHaveLength(1);
        if (graph) {
          const module = page.getByTestId(target === "HomeCLI" ? "homecli-module" : "versioning-module");
          try {
            if (first === target) {
              await page
                .getByRole("status")
                .filter({ hasText: "版本加载失败" })
                .getByRole("button", { name: "重试", exact: true })
                .click();
            } else {
              await page.getByRole("button", { name: target, exact: true }).first().click();
            }
            await expect.poll(() => requested.length).toBe(2);
            expect(requested[1]).toBe(requested[0]);
            await expect(module).toHaveCount(0);
          } finally {
            retry.resolve();
          }
          await expect(module).toBeVisible();
          const view = page.getByTestId("git-page").getByTestId("commit-graph");
          if (target !== "版本历史") {
            await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
            const error = page.getByRole("status").filter({ hasText: "版本加载失败" });
            await expect(view.or(error).first()).toBeVisible();
            if (await error.isVisible()) await error.getByRole("button", { name: "重试", exact: true }).click();
          }
          await expect(view).toBeVisible();
          await expect(view).toHaveCSS("container-type", "inline-size");
          await expect(view).toHaveCSS("display", "flex");
          expect(requested).toHaveLength(2);
          await info.attach("graph-actual-loads", {
            body: JSON.stringify({ requested }),
            contentType: "application/json",
          });
          return;
        }
        await page.getByRole("button", { name: "知识库", exact: true }).first().click();
        await expect(editor).toContainText("原内容");
      }
      await editor.click();
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.insertText("我的一行");
      await expect(editor).toContainText("我的一行");
      const savedEditor = await editor.elementHandle();
      const file = path.join(desktop.vault, note);
      expect(readFileSync(file, "utf8")).not.toContain("我的一行");
      writeFileSync(file, "# 外部一行\n");
      await expect(page.getByTestId("note-view-diff")).toBeVisible({ timeout: 10_000 });
      expect(requested).toHaveLength(first ? 1 : 0);

      const dialog = page.getByTestId("note-diff-dialog");
      try {
        await page.getByTestId("note-view-diff").click();
        if (!first) {
          await expect(dialog.getByText("文档差异加载失败", { exact: true })).toBeVisible();
          expect(failed).toBe(true);
          expect(await editor.evaluate((node, previous) => node === previous, savedEditor)).toBe(true);
          await expect(editor).toContainText("我的一行");
          await dialog.getByRole("button", { name: "重试", exact: true }).click();
        }
        await expect.poll(() => requested.length).toBe(2);
        expect(requested[1]).toBe(requested[0]);
        await expect(dialog.locator(".hu-review-diff")).toHaveCount(0);
        await expect(editor).toContainText("我的一行");
      } finally {
        retry.resolve();
      }
      await expect(dialog).toContainText("外部一行");
      await expect(dialog).toContainText("我的一行");
      await expect(dialog.locator(".hu-review-diff")).toHaveCSS("border-top-style", "solid");
      await expect(dialog.locator(".hu-review-diff")).toHaveCSS("border-top-width", "1px");
      expect(requested).toHaveLength(2);
      await dialog.getByRole("button", { name: "关闭", exact: true }).last().click();
      await expect(dialog).toBeHidden();
      expect(await editor.evaluate((node, previous) => node === previous, savedEditor)).toBe(true);
      await expect(editor).toContainText("我的一行");
      await page.getByTestId("note-view-diff").click();
      await expect(dialog).toContainText("外部一行");
      expect(requested).toHaveLength(2);
      await dialog.getByRole("button", { name: "关闭", exact: true }).last().click();
      await page.getByTestId("note-keep-mine").click();
      await expect(page.getByTestId("note-keep-mine")).toHaveCount(0);
      await page.getByTestId("note-save").click();
      await expect.poll(() => readFileSync(file, "utf8")).toContain("我的一行");
      expect(readFileSync(file, "utf8")).not.toContain("外部一行");
      await info.attach("review-actual-loads", {
        body: JSON.stringify({ requested }),
        contentType: "application/json",
      });
    } finally {
      try {
        await browser?.close();
      } finally {
        await desktop.close();
      }
    }
  });
}
