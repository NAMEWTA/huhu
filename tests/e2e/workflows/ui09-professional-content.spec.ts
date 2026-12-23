import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.setTimeout(150_000);

async function moduleButton(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).first().click();
}

async function appearances(
  page: Page,
  module: string,
  check: (theme: string, mode: "light" | "dark") => Promise<void>,
) {
  const html = page.locator("html");
  for (const [theme, density, label, size] of [
    ["claude", "default", "默认", 14],
    ["apple", "compact", "紧凑", 12],
    ["notion", "touch", "触摸", 18],
    ["vercel", "default", "默认", 14],
  ] as const) {
    await moduleButton(page, "设置");
    await page.getByTestId("settings-nav-appearance").click();
    await page.getByTestId(`theme-${theme}`).click();
    await page.getByRole("tab", { name: "浅色", exact: true }).click();
    await page.getByRole("tab", { name: label, exact: true }).click();
    const slider = page.getByRole("slider", { name: "界面字号", exact: true });
    await slider.press(size === 18 ? "End" : "Home");
    if (size === 14) {
      await slider.press("ArrowRight");
      await slider.press("ArrowRight");
    }
    await page.getByRole("tab", { name: "减少", exact: true }).click();
    await expect(html).toHaveAttribute("data-theme", theme);
    await expect(html).toHaveAttribute("data-density", density);
    await expect(html).toHaveCSS("--font-size", size + "px");
    await moduleButton(page, module);
    for (const mode of ["light", "dark"] as const) {
      await test.step(theme + " " + mode, async () => {
        if (mode === "dark") await page.getByTestId("theme-toggle").click();
        await expect(html).toHaveAttribute("data-mode", mode);
        await check(theme, mode);
      });
    }
  }
}

test("AC4 ECharts 图例、分类画布和可读表格指向同一笔流水", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ledger: true }));
  try {
    await engineReady(page);
    const book = await call<{ id: string; revision: string }>(page, "ledger.books.create", {
      name: "主题账本",
      defaultCurrency: "TWD",
      firstAccount: { name: "现金" },
    });
    const { accounts } = await call<{ accounts: { id: string }[] }>(page, "ledger.accounts.list", { bookId: book.id });
    await call(page, "ledger.records.create", {
      bookId: book.id,
      expectedRevision: book.revision,
      intentKey: randomUUID(),
      title: "主题车票",
      record: {
        type: "expense",
        accountId: accounts[0]!.id,
        currency: "TWD",
        amountMinor: "679",
        occurredAt: new Date().toISOString(),
        categoryId: null,
        tagIds: [],
        payee: null,
        memo: null,
        attachmentIds: [],
      },
    });
    // 两个分类才有占比可比较。小额对照项也能验证下钻不会混入其他分类。
    const revision = async () =>
      (await call<{ book: { revision: string } }>(page, "ledger.accounts.list", { bookId: book.id })).book.revision;
    const extra = await call<{ id: string }>(page, "ledger.dictionaries.save", {
      bookId: book.id,
      expectedRevision: await revision(),
      kind: "category",
      name: "餐饮",
    });
    await call(page, "ledger.records.create", {
      bookId: book.id,
      expectedRevision: await revision(),
      intentKey: randomUUID(),
      title: "主题茶点",
      record: {
        type: "expense",
        accountId: accounts[0]!.id,
        currency: "TWD",
        amountMinor: "125",
        occurredAt: new Date().toISOString(),
        categoryId: extra.id,
        tagIds: [],
        payee: null,
        memo: null,
        attachmentIds: [],
      },
    });
    const ledger = page.getByTestId("ledger-module");
    const canvas = ledger.getByTestId("ledger-chart-category-expense").locator("canvas").first();
    const table = ledger.getByRole("table", { name: "支出分类分布", exact: true });
    const drill = page.getByRole("dialog", { name: "未分类", exact: true });
    async function checkDrill() {
      await expect(drill.getByRole("rowheader")).toHaveText(["主题车票"]);
      await drill.getByRole("button", { name: "关闭" }).click();
      await expect(drill).toBeHidden();
    }
    await appearances(page, "账本", async (_theme, mode) => {
      if (mode === "light") {
        await page.getByTestId("ledger-nav-reports").click();
        if (!(await table.isVisible())) await ledger.getByText("支出分类分布数据", { exact: true }).click();
      }
      await expect(table.getByRole("cell", { name: "TWD 6.79" })).toBeVisible();
      await expect(canvas).toBeVisible();
      await canvas.scrollIntoViewIfNeeded();
      const box = (await canvas.boundingBox())!;
      const height = box.height - 24;
      const sector = { x: box.width / 2 + Math.min(box.width, height) * 0.29, y: height * 0.45 };
      const sectorColor = () =>
        canvas.evaluate((node: HTMLCanvasElement, point) => {
          const rect = node.getBoundingClientRect();
          const pixels = node
            .getContext("2d")!
            .getImageData(
              Math.floor((point.x * node.width) / rect.width),
              Math.floor((point.y * node.height) / rect.height),
              1,
              1,
            ).data;
          if (pixels[3] === 0) return "transparent";
          return "#" + Array.from(pixels.slice(0, 3), (n) => n.toString(16).padStart(2, "0")).join("");
        }, sector);
      // 点击居中排列的「未分类、餐饮」中第一项。
      const legend = { x: box.width / 2 - 25, y: box.height - 12 };
      await page.mouse.move(0, 0);
      const palette = await canvas.evaluate((node) =>
        getComputedStyle(node).getPropertyValue("--tag-1").trim().toLowerCase(),
      );
      await expect.poll(sectorColor).toBe(palette);
      await canvas.click({ position: legend });
      await page.mouse.move(0, 0);
      await expect.poll(sectorColor).not.toBe(palette);
      await canvas.click({ position: legend });
      await page.mouse.move(0, 0);
      await expect.poll(sectorColor).toBe(palette);
      await canvas.click({ position: sector });
      await checkDrill();
      await table.getByRole("button", { name: "未分类", exact: true }).press("Enter");
      await checkDrill();
    });
  } finally {
    await close();
  }
});

test("AC4 OK 打开的文档跨主题继续编辑且写回同一文件", async () => {
  const filename = "专业内容.md";
  const { page, vault, close } = await openApp(
    {},
    withPluginChoices({ notes: true }, (root) => writeFileSync(path.join(root, filename), "# 专业内容\n\n编辑起点\n")),
  );
  try {
    await engineReady(page);
    await moduleButton(page, "知识库");
    await treeSettled(page);
    await treeItem(page, "专业内容").click();
    const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
    let content = "编辑起点";
    await appearances(page, "知识库", async (theme, mode) => {
      await expect(editor).toContainText(content);
      await editor.click();
      await editor.press("ControlOrMeta+End");
      const addition = ` ${theme}-${mode}`;
      await page.keyboard.insertText(addition);
      content += addition;
      await expect(editor).toContainText(content);
      await expect.poll(() => readFileSync(path.join(vault, filename), "utf8")).toContain(content);
    });
  } finally {
    await close();
  }
});

test("AC4 xterm 同一会话在每种配色下继续接收输入并保留输出", async () => {
  test.skip(process.platform === "win32", "本旅程使用 POSIX shell");
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    await engineReady(page);
    await moduleButton(page, "HomeCLI");
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    const pane = page.getByTestId("workspace-pane");
    const terminal = pane.getByTestId("terminal-view");
    await expect(terminal).toHaveAttribute("data-state", "open");
    await expect(pane).toHaveAttribute("data-session-id", /.+/);
    const id = await pane.getAttribute("data-session-id");
    const original = await terminal.elementHandle();
    const input = terminal.locator(".xterm-helper-textarea");
    const rows = terminal.locator(".xterm-rows");
    async function output(marker: string) {
      await input.pressSequentially(`printf '%s%s\\n' AC4_ ${marker}`);
      await input.press("Enter");
      await expect(rows).toContainText("AC4_" + marker);
    }
    await output("START");
    let last = "START";
    await appearances(page, "HomeCLI", async (theme, mode) => {
      await expect(pane).toHaveAttribute("data-session-id", id!);
      expect(await terminal.evaluate((node, first) => node === first, original!)).toBe(true);
      await expect
        .poll(() =>
          rows.evaluate((el) => {
            const style = getComputedStyle(el);
            const color = document.createElement("canvas").getContext("2d")!;
            color.fillStyle = style.color;
            const rendered = color.fillStyle;
            color.fillStyle = style.getPropertyValue("--term-fg").trim();
            return rendered === color.fillStyle;
          }),
        )
        .toBe(true);
      await expect(rows).toContainText("AC4_" + last);
      last = theme + "_" + mode;
      await output(last);
    });
  } finally {
    await close();
  }
});
