import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { seedCommitGraph } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openApp, withPluginChoices } from "../../../tests/e2e/helpers/launch.js";

function fingerprint(root: string) {
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", root, "--no-optional-locks", ...args], { encoding: "utf8" });
  return [
    git("show-ref"),
    git("ls-files", "--stage"),
    git("diff", "--no-ext-diff"),
    readFileSync(join(root, "uncommitted.md"), "utf8"),
  ];
}

for (const surface of ["工作区", "同步"] as const) {
  test(`U01 ${surface}提交图谱在 560px 分栏，窄栏按键返回同一节点`, async () => {
    let ids!: ReturnType<typeof seedCommitGraph>;
    const { page, vault, close } = await openApp(
      {},
      withPluginChoices({ homecli: true, versioning: true }, (root) => {
        ids = seedCommitGraph(root);
      }),
    );
    try {
      await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
      const colorScheme = surface === "同步" ? "dark" : "light";
      await page.emulateMedia({ colorScheme });
      await expect(page.locator("html")).toHaveAttribute("data-mode", colorScheme);
      await page.setViewportSize({ width: 1440, height: 900 });
      const inspector = page.getByRole("separator", { name: "调整工作区工具宽度" });
      if (surface === "工作区") {
        await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
        await page.getByRole("button", { name: "Ctrl+Shift+P 命令", exact: true }).click();
        await page
          .getByRole("dialog", { name: "工作台命令" })
          .getByRole("button", { name: "工作区变更", exact: true })
          .click();
        await expect(page.getByRole("dialog", { name: "工作台命令" })).toHaveCount(0);
        await expect(inspector).toHaveAttribute("aria-valuemax", "560");
        await inspector.focus();
        await expect(inspector).toBeFocused();
        await page.keyboard.press("End");
        await expect(inspector).toHaveAttribute("aria-valuenow", "560");
      } else {
        await page.getByRole("button", { name: "版本历史" }).first().click();
        await page.getByTestId("versioning-nav-sync").click();
      }
      const before = fingerprint(vault);
      await page.getByRole("button", { name: "打开图谱" }).click();
      const graph = page.getByTestId("commit-graph");
      const pane = graph.locator(".hu-graph-layout");
      const row = (id: string) => graph.locator(`tr[data-commit="${id}"]`);
      const details = graph.getByRole("complementary", { name: "所选提交详情" });
      const size = async (width: number) => {
        if (surface === "同步") {
          // 同步页没有工作区分隔条，沿用容器宽度夹具覆盖相同断点。
          await graph.evaluate((element, value) => {
            element.style.inlineSize = value + "px";
          }, width);
        } else if (width < 560) {
          const current = Number(await inspector.getAttribute("aria-valuenow"));
          const box = (await inspector.boundingBox())!;
          const x = box.x + box.width / 2;
          const y = box.y + box.height / 2;
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x + current - width, y);
          await page.mouse.up();
          await expect(inspector).toHaveAttribute("aria-valuenow", String(width));
        }
        await expect(pane).toHaveCSS("width", `${width}px`);
      };
      await size(560);
      await expect(pane).toHaveAttribute("data-layout", "split");
      console.log("initial graph", await graph.evaluate(node => [node.getBoundingClientRect().width,node.textContent?.slice(0,260)]));
      const start=performance.now();
      const reopened = page.getByRole("button", {name: "打开图谱",exact:true});
      await expect(reopened.or(details).first()).toBeVisible();
      if (await reopened.isVisible()) {
        console.log("returned to changes page",performance.now()-start);
        await reopened.click();
        await expect(graph).toBeVisible();
      }
      console.log("read-state",performance.now()-start, await graph.evaluate(node=>node.textContent?.split("当前分支").at(-1)?.slice(0,160)));
      await expect(details).toContainText("二进制文件");
      await expect(row(ids.head)).toHaveCSS("height", "56px");
      await expect(row(ids.head).locator("circle")).toHaveAttribute("r", "4.5");
      await expect(row(ids.side).locator("circle")).toHaveAttribute("cx", "25");
      await expect(row(ids.main).locator("circle")).toHaveAttribute("cx", "10");
      await expect
        .poll(async () => (await graph.locator(".hu-master-detail-master").boundingBox())?.width)
        .toBeCloseTo(560 * 0.43, 0);
      await details.getByRole("button", { name: `跳转到父提交 ${ids.side}` }).click();
      await details.locator('[role="treeitem"][data-item-path="renamed.md"]').click();
      await details.getByRole("tab", { name: "改名前" }).click();
      await expect(details.locator("pre")).toHaveText("根文件");
      await details.getByRole("button", { name: "返回图谱" }).click();
      await size(559);
      await expect(pane).toHaveAttribute("data-layout", "stack");
      const search = graph.getByLabel("查找提交、作者或哈希");
      await search.fill("主线");
      await expect(graph.locator("tr[data-matched=true]")).toHaveCount(1);
      await expect(graph.locator("tr[data-commit]")).toHaveCount(4);
      await size(324);
      const button = row(ids.main).getByRole("button");
      const list = graph.locator(".hu-graph-list");
      await list.evaluate((element) => {
        element.style.maxBlockSize = "180px";
        element.scrollTop = element.scrollHeight;
      });
      await button.focus();
      const offset = await list.evaluate((element) => element.scrollTop);
      expect(offset).toBeGreaterThan(0);
      const hits = await button.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return [2, rect.width / 2, rect.width - 2].flatMap((x) =>
          [2, rect.height / 2, rect.height - 2].map((y) =>
            element.contains(document.elementFromPoint(rect.left + x, rect.top + y)),
          ),
        );
      });
      console.log("U01 hit points", JSON.stringify(await button.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const describe = (e:Element) => [e.localName,e.className,e.getAttribute("role"),e.getBoundingClientRect().x,e.getBoundingClientRect().width];
        return {button:describe(element), hits:[2, rect.width / 2, rect.width - 2].flatMap(x =>
          [2,rect.height / 2,rect.height - 2].map(y => document.elementsFromPoint(rect.left+x,rect.top+y).slice(0,3).map(describe)))};
      })));
      expect(hits).toEqual(Array(9).fill(true));
      await button.press("Enter");
      await expect(details).toContainText(`第一父提交 ${ids.base.slice(0, 12)}`);
      await expect(details.getByRole("region", { name: "差异 main.md" })).toContainText("第二行");
      await details.locator('[role="treeitem"][data-item-path="remove.md"]').click();
      await details.getByRole("tab", { name: "删除前" }).click();
      await expect(details.locator("pre")).toHaveText("删除前正文");
      await page.keyboard.press("Escape");
      await expect(button).toBeFocused();
      await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBe(offset);
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(search).toHaveValue("主线");
      await row(ids.base).getByRole("button").press("Space");
      await expect(details).toContainText(`空树 → ${ids.base.slice(0, 12)}`);
      await graph.getByRole("button", { name: "返回图谱", exact: true }).click();
      await expect(row(ids.base).getByRole("button")).toBeFocused();
      // Keep the viewport small across the actual unmount, with the sticky header visible.
      await page.addStyleTag({ content: ".hu-graph-list { max-block-size: 180px }" });
      await page.keyboard.press("Escape");
      await expect(graph).toHaveCount(0);
      await page.getByRole("button", { name: "打开图谱" }).click();
      const restored = row(ids.base).getByRole("button");
      await expect(restored).toHaveAttribute("aria-pressed", "true");
      await expect
        .poll(() =>
          restored.evaluate((button) => {
            const viewport = button.closest(".hu-graph-list")!;
            const bounds = button.getBoundingClientRect();
            return (
              viewport.scrollTop > 0 &&
              bounds.top >= viewport.querySelector("thead")!.getBoundingClientRect().bottom - 1 &&
              bounds.bottom <= viewport.getBoundingClientRect().bottom + 1
            );
          }),
        )
        .toBe(true);
      await expect(
        graph.getByRole("button", { name: surface === "同步" ? "返回同步对比" : "返回工作区变更", exact: true }),
      ).toBeFocused();
      await expect(search).toHaveValue("主线");
      expect(fingerprint(vault)).toEqual(before);
    } finally {
      await close();
    }
  });
}
