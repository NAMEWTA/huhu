import { chromium, expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import { hex } from "../../../packages/ui/src/themes/color.js";
import {
  graphGitOverrides,
  initGraphRepository,
  seedCommitGraph,
  seedLargeCommitGraph,
} from "../../../packages/ui/test/commit-graph-fixture.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import {
  expectWorkbenchAppearance,
  setWorkbenchAppearance,
  workbenchAppearanceSamples,
  type AppearanceSample,
} from "../helpers/workbench-appearance-matrix.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

const title = "合并来自不同设备的计划修订，核对迁移后的长中文文件名和两份会议记录，保留后续讨论中的全部批注";
const body = "第一份会议记录保留原始标题。\n第二份记录补充审阅意见。";

async function measure(control: Locator) {
  return control.evaluate((element) => {
    const rect = (node: Element) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x, y, width, height };
    };
    const graph = element.closest(".hu-commit-graph-page")!;
    const owner = element.closest(".hu-graph-toolbar, .hu-graph-list, .hu-graph-details, .hu-master-detail-detail")!;
    const box = rect(element);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const left = rect(owner).x + owner.clientLeft;
    const target = document.elementFromPoint(x, y);
    return {
      viewport: [innerWidth, innerHeight],
      graph: rect(graph),
      layout: rect(graph.querySelector(".hu-graph-layout")!),
      parent: rect(owner),
      control: box,
      scrollTop: owner.scrollTop,
      overflow: Math.max(
        document.documentElement.scrollWidth - innerWidth,
        graph.scrollWidth - graph.clientWidth,
        owner.scrollWidth - owner.clientWidth,
      ),
      fits: box.x >= Math.max(0, left) - 1 && box.x + box.width <= Math.min(innerWidth, left + owner.clientWidth) + 1,
      hit: !element.closest("[inert], [hidden]") && element.contains(target),
    };
  });
}

async function inspectGraph(page: Page, sample: AppearanceSample, head: string, side: string) {
  const graph = page.getByTestId("commit-graph");
  const pane = graph.locator(".hu-graph-layout");
  const list = graph.getByRole("region", { name: "浏览提交" });
  const worktree = list.getByTestId("commit-graph-worktree-row").getByRole("button");
  const merge = list.locator(`tr[data-commit="${head}"]`).getByRole("button");
  const details = graph.getByRole("complementary", { name: "所选提交详情" });
  const records: Record<string, Awaited<ReturnType<typeof measure>>> = {};
  const readings: Record<string, unknown> = {};
  const reachable = async (name: string, control: Locator) => {
    await expect
      .poll(
        async () => {
          const result = await measure(control);
          records[name] = result;
          return result.hit && result.fits && result.overflow <= 1;
        },
        { message: name + " 应在当前面板可命中且不需要水平滚动" },
      )
      .toBe(true);
  };
  try {
    await expectWorkbenchAppearance(page, sample);
    await expect(worktree).toHaveAccessibleName(/^打开工作区变更 未暂存 [1-9]\d* · 暂存 0$/);
    await expect(list.locator("tbody tr").first()).toHaveAttribute("data-testid", "commit-graph-worktree-row");
    await expect(merge).toHaveAttribute("aria-pressed", "true");
    const layout = (await pane.evaluate((el) => el.getBoundingClientRect().width)) >= 560 ? "split" : "stack";
    await expect(pane).toHaveAttribute("data-layout", layout);
    if (sample.width <= 390) expect(layout).toBe("stack");
    if (sample.width >= 1280) expect(layout).toBe("split");
    if (layout === "stack") {
      await expect(pane).toHaveAttribute("data-detail", "closed");
      await expect(details).toHaveCount(0);
    }
    const search = graph.getByLabel("查找提交、作者或哈希");
    await reachable("查找提交", search);
    await reachable("刷新提交", graph.getByRole("button", { name: "刷新提交" }));
    await reachable("分支范围", graph.getByRole("combobox", { name: "范围" }));
    await reachable("推送与同步", graph.getByTestId("graph-open-sync"));
    await reachable("工作区首行", worktree);
    await expect(worktree).toBeInViewport({ ratio: 0.99 });
    if (sample.width === 320 && sample.fontSize === 18) {
      await search.fill("不同设备");
      const clear = graph.getByRole("button", { name: "清空搜索", exact: true });
      await reachable("清空搜索", clear);
      await reachable("有内容的搜索框", search);
      expect(records["有内容的搜索框"]!.control.width).toBeGreaterThanOrEqual(44);
      expect(records["清空搜索"]!.control.width).toBeGreaterThanOrEqual(44);
      await clear.click();
      await expect(search).toHaveValue("");
      await reachable("清空后首行", worktree);
    }
    await worktree.press("ArrowDown");
    await expect(merge).toBeFocused();
    await reachable("合并行", merge);
    await expect(merge).toHaveAttribute("title", new RegExp("^" + title));
    const appearance = await merge.locator("span").evaluate((el) => {
      const root = document.documentElement;
      const style = getComputedStyle(root);
      return {
        theme: root.dataset.theme,
        mode: style.colorScheme,
        density: root.dataset.density,
        motion: root.dataset.motion,
        rootSize: parseFloat(style.fontSize),
        listSize: parseFloat(getComputedStyle(el).fontSize),
        titleWidth: el.clientWidth,
        background: getComputedStyle(el.closest(".hu-graph-list")!).backgroundColor,
        node: getComputedStyle(el.closest("tr")!.querySelector("circle")!).fill,
        panel: style.getPropertyValue("--panel").trim(),
        accent: style.getPropertyValue("--accent").trim(),
      };
    });
    readings.appearance = appearance;
    expect(hex(appearance.background)).toBe(hex(appearance.panel));
    expect(hex(appearance.node)).toBe(hex(appearance.accent));
    expect(appearance.listSize).toBeCloseTo(Math.max(12, appearance.rootSize * 0.75, (sample.fontSize * 13) / 14), 1);
    expect(appearance.titleWidth).toBeGreaterThan(appearance.listSize);
    await page.keyboard.press("Enter");
    await expect(pane).not.toHaveAttribute("data-moving", "opening");
    await expect(details).toBeFocused();
    await expect(details.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(details.locator(".hu-graph-message")).toHaveText(body);
    const back = graph.getByRole("button", { name: "返回图谱", exact: true });
    if (layout === "split") {
      const left = (await list.boundingBox())!;
      const right = (await details.boundingBox())!;
      readings.split = { left, right };
      expect(right.x).toBeGreaterThanOrEqual(left.x + left.width - 1);
      expect(right.width).toBeGreaterThan(240);
      await page.keyboard.press("Tab");
      await expect(back).toBeFocused();
    } else {
      await expect(pane).toHaveAttribute("data-detail", "open");
      await expect(list).toHaveCount(0);
    }
    await reachable("返回图谱", back);
    for (const name of ["复制作者", "复制提交时间", "复制完整 OID"]) {
      await page.keyboard.press("Tab");
      const button = details.getByRole("button", { name, exact: true });
      await expect(button).toBeFocused();
      await reachable(name, button);
    }
    const parent = details.getByLabel("比较父提交", { exact: true });
    await parent.scrollIntoViewIfNeeded();
    await reachable("比较父提交", parent);
    await parent.selectOption(side);
    const file = details.locator('[role="treeitem"][data-item-path="main.md"]');
    await file.press("Enter");
    const diff = details.getByRole("region", { name: "差异 main.md", exact: true });
    await expect(diff).toContainText("父提交 " + side.slice(0, 12));
    await expect(diff).toContainText("第二行");
    const returnFile = details.getByRole("button", { name: "返回文件", exact: true });
    await returnFile.scrollIntoViewIfNeeded();
    await reachable("返回文件", returnFile);
    await returnFile.press("Enter");
    await expect(file).toBeFocused();
    await expect(file).toBeInViewport();
    await details.press("Escape");
    await expect(pane).not.toHaveAttribute("data-moving", "closing");
    await expect(merge).toBeFocused();
    await reachable("回到合并行", merge);

    // Walk past the measured scrollport, not a fixed number of rows.
    const start = await list.evaluate((el) => ({ top: el.scrollTop, height: el.clientHeight }));
    const steps = Math.ceil(start.height / records["回到合并行"]!.control.height) + 1;
    for (let step = 1; step <= steps; step++) {
      await page.keyboard.press("ArrowDown");
      await expect(list.locator(`tr[aria-rowindex="${3 + step}"] button`)).toBeFocused();
    }
    const next = list.locator(`tr[aria-rowindex="${3 + steps}"] button`);
    await reachable("滚动后提交", next);
    const offset = await list.evaluate((el) => el.scrollTop);
    expect(offset).toBeGreaterThan(start.top);
    await page.keyboard.press("Enter");
    await expect(details).toBeFocused();
    await expect(pane).not.toHaveAttribute("data-moving", "opening");
    await page.keyboard.press("Escape");
    await expect(pane).not.toHaveAttribute("data-moving", "closing");
    await expect(next).toBeFocused();
    await expect(next).toHaveAttribute("aria-pressed", "true");
    await reachable("回到滚动位置", next);
    expect(Math.abs((await list.evaluate((el) => el.scrollTop)) - offset)).toBeLessThanOrEqual(1);
  } finally {
    await test.info().attach(`graph-${sample.theme}-${sample.mode}.json`, {
      body: JSON.stringify({ sample, readings, records }),
      contentType: "application/json",
    });
  }
}

test("B01 B02 受邀 Web 图谱八组外观下先见工作区，长中文双父详情、键盘滚动和回焦", async () => {
  test.setTimeout(180_000);
  let git!: ReturnType<typeof initGraphRepository>;
  let side!: string;
  const desktop = await openOwnedApp(
    graphGitOverrides(tmpdir()),
    withPluginChoices({ versioning: true }, (root) => {
      git = initGraphRepository(root);
      git("config", "core.autocrlf", "false");
      seedLargeCommitGraph(root, 18);
      side = seedCommitGraph(root, git).side;
      git("commit", "--amend", "-qm", title + "\n\n" + body);
    }),
  );
  let browser: Browser | undefined;
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "图谱外观");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ locale: "zh-CN" });
    await connectWebWorkbench(page, access.link);
    const snapshot = () => ({
      head: git("rev-parse", "HEAD"),
      index: createHash("sha256")
        .update(readFileSync(join(desktop.vault, ".git", "index")))
        .digest("hex"),
      draft: readFileSync(join(desktop.vault, "uncommitted.md"), "utf8"),
    });
    const before = snapshot();
    const entry = new URL(formatWebLocation({ module: "versioning" }), access.origin);
    for (const sample of workbenchAppearanceSamples) {
      await test.step(`${sample.theme} ${sample.mode} ${sample.width}×${sample.height} ${sample.density} ${sample.fontSize}px`, async () => {
        await setWorkbenchAppearance(page, sample);
        // A fresh route without a saved node must not reopen the previous detail.
        await page.goto(entry.href);
        await engineReady(page);
        await inspectGraph(page, sample, before.head, side);
        expect(snapshot()).toEqual(before);
      });
    }
  } finally {
    await browser?.close();
    await desktop.close();
  }
});
