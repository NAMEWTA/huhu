import { expect, test, type Request } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem, treeSettled } from "../helpers/tree.js";

function readName(request: Request) {
  if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/v1/call") return;
  const { capability, input } = request.postDataJSON() as { capability: string; input?: { filter?: unknown } };
  if (capability === "vault.indexSnapshot" || (capability === "notes.list" && input?.filter === "all"))
    return capability;
}

test("知识库持续挂载超过五秒，打开和切换正文沿用同一份全量笔记和引用索引", async () => {
  const names = ["甲文稿", "乙文稿"];
  const { page, close } = await openApp(
    {},
    withPluginChoices({ notes: true, homecli: false }, (vault) => {
      for (const name of names) writeFileSync(join(vault, name + ".md"), "# " + name + "\n\n正文" + name + "\n");
    }),
  );
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    const reads: string[] = [];
    page.on("request", (request) => {
      const name = readName(request);
      if (name) reads.push(name);
    });
    const responses = Promise.all(
      ["notes.list", "vault.indexSnapshot"].map((name) =>
        page.waitForResponse((response) => readName(response.request()) === name),
      ),
    );
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    for (const response of await responses) {
      expect(response.ok()).toBe(true);
      expect(await response.json()).toMatchObject({ ok: true });
    }
    await expect(treeItem(page, "甲文稿.md")).toBeVisible();
    await treeSettled(page);
    const existing = reads.slice();
    expect(existing).toEqual(expect.arrayContaining(["notes.list", "vault.indexSnapshot"]));
    expect(existing.filter((name) => name === "notes.list")).toHaveLength(1);
    const start = await page.evaluate(() => Date.now());
    for (const [index, name] of names.entries()) {
      // 只推进渲染器日期，不让计时器跳过回执或失效事件。
      await page.clock.setFixedTime(start + 10_000 * (index + 1));
      await treeItem(page, name + ".md").click();
      const body = page.getByTestId("markdown-editor").locator('.ProseMirror[contenteditable="true"]');
      await expect(body).toContainText("正文" + name);
      await treeSettled(page);
      expect(reads).toEqual(existing);
    }
  } finally {
    await close();
  }
});
