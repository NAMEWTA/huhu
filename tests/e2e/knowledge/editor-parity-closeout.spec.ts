import { expect, test, type Page } from "@playwright/test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp } from "../helpers/launch.js";
import { treeItem, treeRename, treeSettled } from "../helpers/tree.js";

const note = "复刻验收";
const filename = `${note}.md`;
const prose = (page: Page) => page.getByTestId("markdown-editor").locator(".ProseMirror");

async function openNote(page: Page): Promise<void> {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
  await page.getByRole("button", { name: "知识库" }).first().click();
  await treeSettled(page);
  await treeItem(page, filename).click();
  await expect(prose(page)).toBeVisible({ timeout: 30_000 });
}

async function reopenSavedNote(page: Page, file: string, expected: string): Promise<void> {
  await expect.poll(() => readFileSync(file, "utf8"), { timeout: 10_000 }).toBe(expected);
  await expect(page.getByTestId("save-state")).toHaveText("已保存", { timeout: 10_000 });
  await page.getByRole("button", { name: `关闭 ${note}`, exact: true }).click();
  await expect(prose(page)).toHaveCount(0);
  await treeItem(page, filename).click();
  await expect(prose(page)).toBeVisible({ timeout: 30_000 });
  expect(readFileSync(file)).toEqual(Buffer.from(expected));
}

test("查找替换快捷键打开查找栏、定位下一个匹配并一次替换保存", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  try {
    writeFileSync(file, "alpha beta alpha\n");
    await openNote(page);
    await prose(page).getByText("alpha beta alpha", { exact: true }).click();
    await page.keyboard.press("ControlOrMeta+f");
    const bar = page.getByTestId("find-replace-bar");
    const find = bar.getByRole("textbox").first();
    await expect(find).toBeFocused();
    await find.fill("alpha");
    await expect(bar.getByRole("status")).toHaveText("1 / 2");
    await page.keyboard.press("F3");
    await expect(bar.getByRole("status")).toHaveText("2 / 2");
    await expect(prose(page).locator(".editor-find-match-active")).toHaveText("alpha");

    await page.keyboard.press("Control+h");
    const replace = bar.getByRole("textbox").last();
    await expect(replace).toBeVisible();
    await replace.fill("gamma");
    const beforeComposition = await bar.getByRole("status").textContent();
    await replace.dispatchEvent("keydown", { key: "Enter", isComposing: true });
    await expect(bar.getByRole("status")).toHaveText(beforeComposition ?? "");
    await expect(prose(page)).toContainText("alpha beta alpha");
    await bar.getByRole("button", { name: /Replace all matches|替换所有|全部替换/ }).click();
    await expect(prose(page)).toContainText("gamma beta gamma");
    await page.keyboard.press("Escape");
    await expect(bar).toHaveCount(0);
    await reopenSavedNote(page, file, "gamma beta gamma\n");
    await expect(prose(page)).toContainText("gamma beta gamma");
    await expect(prose(page).locator(".editor-find-match")).toHaveCount(0);
  } finally {
    await close();
  }
});

test("阅读与源码共用内联查找，跨行命中、组合输入与撤销保留 CRLF", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = "第一行\r\n\r\n第二行\r\n";
  try {
    writeFileSync(file, original);
    await openNote(page);
    const toolbar = page.getByTestId("note-toolbar");
    await toolbar.getByRole("tab", { name: "阅读" }).click();
    await prose(page).click();
    await page.keyboard.press("ControlOrMeta+f");
    const bar = page.getByTestId("find-replace-bar");
    const input = bar.getByRole("textbox").first();
    await input.fill("第一行\n第二行");
    await expect(bar.getByRole("status")).toHaveText("1 / 1");
    await expect(bar.getByRole("textbox").last()).toBeDisabled();
    await expect(prose(page).locator(".editor-find-match-active")).toHaveText(["第一行", "第二行"]);
    await page.keyboard.press("Escape");
    await expect(prose(page)).toBeFocused();
    await toolbar.getByRole("tab", { name: "源码" }).click();
    const source = page.getByTestId("markdown-editor").locator(".cm-content");
    await source.click();
    await page.keyboard.press("ControlOrMeta+f");
    await input.fill("一行\r\n\r\n第二");
    await expect(bar.getByRole("status")).toHaveText("1 / 1");
    const replacement = bar.getByRole("textbox").last();
    await replacement.fill("三");
    await replacement.dispatchEvent("keydown", { key: "Enter", isComposing: true });
    await expect(source).toContainText("第二行");
    await replacement.press("Enter");
    await expect(source).toContainText("第三行");
    await page.keyboard.press("Escape");
    await expect(source).toBeFocused();
    await page.keyboard.press("ControlOrMeta+s");
    await expect.poll(() => readFileSync(file, "utf8")).toBe("第三行\r\n");
    await page.keyboard.press("ControlOrMeta+z");
    await page.keyboard.press("ControlOrMeta+s");
    await expect.poll(() => readFileSync(file, "utf8")).toBe(original);
  } finally {
    await close();
  }
});

test("设置页 Ctrl+F 不打开隐藏笔记的查找栏", async () => {
  const { page, vault, close } = await openApp();
  try {
    writeFileSync(path.join(vault, filename), "留在笔记中的正文\n");
    await openNote(page);
    const rail = page.locator('[data-region="rail"]');
    await rail.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-editor").click();
    const language = page.getByLabel("知识库编辑器语言", { exact: true });
    await language.focus();
    await expect(language).toBeFocused();
    await page.keyboard.press("ControlOrMeta+f");
    await expect(language).toBeFocused();
    const bar = page.getByTestId("find-replace-bar");
    await expect(bar).toHaveCount(0);

    await rail.getByRole("button", { name: "知识库", exact: true }).click();
    await expect(prose(page)).toContainText("留在笔记中的正文");
    await expect(bar).toHaveCount(0);
    await prose(page).focus();
    await page.keyboard.press("ControlOrMeta+f");
    await expect(bar.getByRole("textbox").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(bar).toHaveCount(0);
  } finally {
    await close();
  }
});

test("原生新建笔记对话框独占查找快捷键，Esc 关闭对话框并保留背景查找", async () => {
  const { page, vault, close } = await openApp();
  try {
    writeFileSync(path.join(vault, filename), "alpha beta alpha\n");
    await openNote(page);
    const bar = page.getByTestId("find-replace-bar");
    const dialog = page.getByTestId("new-note-dialog");
    const openDialog = async () => {
      await page.locator(".notes-note-list").getByRole("button", { name: "新建笔记", exact: true }).click();
      await expect(dialog).toBeVisible();
      expect(await dialog.evaluate((el) => el.matches("dialog:modal"))).toBe(true);
      const button = dialog.getByRole("button", { name: "关闭", exact: true });
      await button.focus();
      await page.keyboard.press("ControlOrMeta+f");
      await expect(button).toBeFocused();
    };
    await openDialog();
    await expect(bar).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await prose(page).click();
    await page.keyboard.press("ControlOrMeta+f");
    const input = bar.getByRole("textbox").first();
    await input.fill("alpha");
    await input.press("Enter");
    await expect(bar.getByRole("status")).toHaveText("2 / 2");
    await openDialog();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(input).toHaveValue("alpha");
    await expect(bar.getByRole("status")).toHaveText("2 / 2");
    await expect(prose(page).locator(".editor-find-match-active")).toHaveText("alpha");
    await input.press("Escape");
    await expect(bar).toHaveCount(0);
    await expect(prose(page)).toBeFocused();
  } finally {
    await close();
  }
});

test("查找替换仅在相关快捷键查询浮层，浮层仍优先处理按键", async () => {
  const { page, vault, close } = await openApp();
  try {
    writeFileSync(path.join(vault, filename), "alpha beta\n");
    await openNote(page);
    const editor = prose(page);
    await editor.click();
    await page.keyboard.press("End");
    const probe = await page.evaluateHandle(() => {
      const original = document.querySelectorAll;
      const probe = { count: 0 };
      document.querySelectorAll = function (selector: string) {
        if (
          selector.includes('[data-state="open"][role="listbox"]') &&
          selector.includes("[data-radix-popper-content-wrapper]")
        ) {
          probe.count++;
        }
        return original.call(this, selector);
      };
      return probe;
    });
    const count = () => probe.evaluate((value) => value.count);
    const bar = page.getByTestId("find-replace-bar");

    await page.keyboard.type("abc");
    await expect(editor).toContainText("alpha betaabc");
    expect(await count(), "在查找栏关闭时输入").toBe(0);

    await page.keyboard.press("ControlOrMeta+f");
    const find = bar.getByRole("textbox").first();
    await expect(find).toBeFocused();
    const afterOpen = await count();
    expect(afterOpen).toBeGreaterThan(0);
    await page.keyboard.type("abc");
    await expect(find).toHaveValue("abc");
    expect(await count(), "在查找栏打开时输入").toBe(afterOpen);

    const overlay = await page.evaluateHandle(() => {
      const menu = document.createElement("div");
      menu.setAttribute("role", "menu");
      menu.setAttribute("data-state", "open");
      menu.tabIndex = -1;
      document.body.append(menu);
      menu.focus();
      return menu;
    });
    await page.keyboard.press("Escape");
    await expect(bar).toBeVisible();
    await overlay.evaluate((menu) => menu.remove());
    await page.keyboard.press("Escape");
    await expect(bar).toHaveCount(0);
  } finally {
    await close();
  }
});

test("下划线、高亮、转义、HTML 块、行内 JSX 与未知 MDX 在富文本编辑重开后保真", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = [
    "起始",
    "",
    "<u>下划线</u> ==高亮== \\*转义",
    "",
    "<!DOCTYPE html>",
    "",
    '行内 <img src="./fixture.png" alt="示例" /> 图像',
    "",
    "<UnknownWidget label={expression} />",
    "",
  ].join("\n");
  try {
    writeFileSync(file, original);
    writeFileSync(
      path.join(vault, "fixture.png"),
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+YhXYAAAAASUVORK5CYII=",
        "base64",
      ),
    );
    await openNote(page);
    await prose(page).getByText("起始", { exact: true }).click();
    await page.keyboard.press("End");
    await page.keyboard.insertText("修改");
    await reopenSavedNote(page, file, original.replace("起始", "起始修改"));
    await expect(prose(page).getByText("起始修改", { exact: true })).toBeVisible();
    await expect(prose(page).locator("u")).toHaveText("下划线");
    await expect(prose(page).locator("mark")).toHaveText("高亮");
    await expect(prose(page).locator("[data-escape-mark]")).toHaveText("*");
    await expect(prose(page).getByText("<!DOCTYPE html>", { exact: true })).toBeVisible();
    await expect(prose(page).locator("[data-jsx-inline][data-component-name='img']")).toBeVisible();
    await expect(prose(page).locator(".cm-content")).toContainText("UnknownWidget");
  } finally {
    await close();
  }
});

test("空文档显示占位符，Shift-Tab 保留编辑焦点，键入后持久化", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  try {
    writeFileSync(file, "");
    await openNote(page);
    const editor = prose(page);
    const placeholder = editor.locator("[data-placeholder]");
    await expect(placeholder).toHaveAttribute("data-placeholder", /\//);
    await editor.click();
    await page.keyboard.press("Shift+Tab");
    await expect(editor).toBeFocused();
    await page.keyboard.insertText("占位符消失");
    await expect(placeholder).toHaveCount(0);
    await reopenSavedNote(page, file, "占位符消失\n");
    await expect(editor).toContainText("占位符消失");
    await expect(placeholder).toHaveCount(0);
  } finally {
    await close();
  }
});

test("井号保持为正文，维基链接候选来自当前 Vault 并可保存重开", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  try {
    writeFileSync(path.join(vault, "target-note.md"), "# Vault 目标\n\n索引内容 #closeout\n");
    writeFileSync(file, "候选 ");
    await openNote(page);
    const editor = prose(page);
    await editor.getByText("候选").click();
    await page.keyboard.press("End");
    // 起始 Markdown 尾随空格在富文本显示中被折叠。
    await page.keyboard.type(" #closeout");
    await expect(editor).toContainText("#closeout");
    await expect(editor.locator("[data-tag]")).toHaveCount(0);
    await page.keyboard.press("End");
    await page.keyboard.type(" [[target-note#Vault");
    const target = page.getByRole("option").filter({ hasText: "Vault 目标" });
    await expect(target).toBeVisible({ timeout: 10_000 });
    await target.click();
    await expect(editor.locator("[data-wiki-link]")).toContainText("target-note");
    await expect
      .poll(() => readFileSync(file, "utf8"), { timeout: 10_000 })
      .toMatch(/#closeout.*\[\[target-note(?:\.md)?#[^\]]+\]\]/);
    const saved = readFileSync(file, "utf8");
    await reopenSavedNote(page, file, saved);
    await expect(editor).toContainText("#closeout");
    await expect(editor.locator("[data-wiki-link]")).toContainText("target-note");
  } finally {
    await close();
  }
});

test("表格光标显示行列句柄，拖拽移动数据行并保存重开", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  try {
    writeFileSync(file, "| 名称 | 数字 |\n| --- | --- |\n| 第一行 | 一 |\n| 第二行 | 二 |\n| 第三行 | 三 |\n");
    await openNote(page);
    const editor = prose(page);
    const rows = editor.getByRole("row");
    const second = editor.getByRole("cell", { name: "第二行", exact: true });
    const last = editor.getByRole("cell", { name: "第三行", exact: true });
    await second.getByText("第二行", { exact: true }).click();
    await expect(page.getByTestId("table-cell-handle")).toHaveCount(2);
    const rowHandle = page.getByRole("button", { name: /Row options|行选项/ });
    const from = await rowHandle.boundingBox();
    const to = await last.boundingBox();
    if (!from || !to) throw new Error("行句柄或目标行缺少布局坐标");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 5, to.y + to.height - 1, { steps: 10 });
    await page.mouse.up();

    await expect(rows).toHaveText([/名称.*数字/, /第一行.*一/, /第三行.*三/, /第二行.*二/]);
    await expect
      .poll(() => readFileSync(file, "utf8"), { timeout: 10_000 })
      .toMatch(/第一行[^\n]*\n[^\n]*第三行[^\n]*\n[^\n]*第二行/);
    await reopenSavedNote(page, file, readFileSync(file, "utf8"));
    await expect(rows).toHaveText([/名称.*数字/, /第一行.*一/, /第三行.*三/, /第二行.*二/]);
  } finally {
    await close();
  }
});

test("TXT 与 JSON 纯文本编辑各自保存后关闭重开，保留原格式", async () => {
  const { page, vault, close } = await openApp();
  try {
    const text = "纯文本.txt";
    const json = "结构.json";
    writeFileSync(path.join(vault, text), "first\r\n");
    writeFileSync(path.join(vault, json), '{ "amount": 1 }\n');
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    await page.getByRole("button", { name: "知识库" }).first().click();
    await treeSettled(page);

    const editor = page.getByTestId("plain-text-editor").locator(".cm-content");
    for (const fixture of [
      { name: text, originalText: "first", inserted: "second", atEnd: true, expected: "first\r\nsecond" },
      {
        name: json,
        originalText: "amount",
        inserted: ' "extra": 2,',
        atEnd: false,
        expected: '{ "extra": 2, "amount": 1 }\n',
      },
    ]) {
      await treeItem(page, fixture.name).click();
      await expect(editor).toContainText(fixture.originalText);
      await editor.click();
      await expect(editor).toBeFocused();
      if (fixture.atEnd) {
        await page.keyboard.press("ControlOrMeta+End");
      } else {
        await page.keyboard.press("ControlOrMeta+Home");
        await page.keyboard.press("ArrowRight");
      }
      await page.keyboard.insertText(fixture.inserted);
      await expect(editor).toContainText(fixture.inserted.trim());
      const file = path.join(vault, fixture.name);
      await expect.poll(() => readFileSync(file, "utf8"), { timeout: 10_000 }).toBe(fixture.expected);
      await page.getByRole("button", { name: `关闭 ${fixture.name}`, exact: true }).click();
      await expect(page.getByTestId("document-tab").filter({ hasText: fixture.name })).toHaveCount(0);
      await treeItem(page, fixture.name).click();
      await expect(editor).toContainText(fixture.inserted.trim());
      expect(readFileSync(file)).toEqual(Buffer.from(fixture.expected));
    }
  } finally {
    await close();
  }
});

test("复制与剪切分离公开文本和评论原文，粘回后保存重开", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = "公开内容 %%仅内部评论%% 尾部\n";
  try {
    writeFileSync(file, original);
    await openNote(page);
    const editor = prose(page);
    await expect(editor.locator("[data-comment-mark]")).toHaveText("仅内部评论");
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toContain("仅内部评论");

    const copy = await editor.evaluate((element) => {
      const data = new DataTransfer();
      element.dispatchEvent(new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData: data }));
      return {
        plain: data.getData("text/plain"),
        html: data.getData("text/html"),
        internal: data.getData("application/x-openknowledge-markdown"),
      };
    });
    expect(copy.plain).toContain("公开内容");
    expect(copy.plain).not.toContain("仅内部评论");
    expect(copy.html).not.toContain("仅内部评论");
    expect(copy.internal).toContain("%%仅内部评论%%");
    await expect(editor.locator("[data-comment-mark]")).toHaveCount(1);

    const cut = await editor.evaluate((element) => {
      const data = new DataTransfer();
      element.dispatchEvent(new ClipboardEvent("cut", { bubbles: true, cancelable: true, clipboardData: data }));
      return data.getData("application/x-openknowledge-markdown");
    });
    expect(cut).toBe(copy.internal);
    await expect(editor).not.toContainText("公开内容");
    await expect.poll(() => readFileSync(file, "utf8"), { timeout: 10_000 }).not.toContain("公开内容");

    await editor.evaluate((element, originalClipboard) => {
      const data = new DataTransfer();
      data.setData("text/plain", originalClipboard.plain);
      data.setData("text/html", originalClipboard.html);
      data.setData("application/x-openknowledge-markdown", originalClipboard.internal);
      element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
    }, copy);
    await expect(editor.locator("[data-comment-mark]")).toHaveText("仅内部评论");
    await reopenSavedNote(page, file, original);
    await expect(editor.locator("[data-comment-mark]")).toHaveText("仅内部评论");
  } finally {
    await close();
  }
});

test("折叠块、对齐、音频、文件、数学和嵌入块保存重开后仍可渲染", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = [
    "起始",
    "",
    '<Accordion title="折叠甲">',
    "",
    "折叠甲正文",
    "",
    "</Accordion>",
    "",
    '<Toggle title="折叠乙">',
    "",
    "折叠乙正文",
    "",
    "</Toggle>",
    "",
    '<div align="center">',
    "",
    "居中正文",
    "",
    "</div>",
    "",
    '<audio src="./sample.wav" title="音频样本" preload="none" />',
    "",
    '<File src="./sample.txt" name="附件样本" size="16 B" />',
    "",
    "$$",
    "a^2 + b^2 = c^2",
    "$$",
    "",
    '<Embed src="https://example.invalid/embed-test" title="嵌入样本" />',
    "",
  ].join("\n");
  try {
    writeFileSync(file, original);
    writeFileSync(path.join(vault, "sample.txt"), "attachment bytes");
    await openNote(page);
    const editor = prose(page);
    await editor.getByText("起始", { exact: true }).click();
    await expect(editor).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.insertText("修改");
    await reopenSavedNote(page, file, original.replace("起始", "起始修改"));
    await expect(editor.getByText("起始修改", { exact: true })).toBeVisible();

    for (const title of ["折叠甲", "折叠乙"]) {
      const paragraph = editor.getByText(`${title}正文`, { exact: true });
      const summary = editor.locator("summary").filter({ hasText: title });
      await expect(paragraph).toBeHidden();
      await summary.click();
      await expect(paragraph).toBeVisible();
      await summary.click();
      await expect(paragraph).toBeHidden();
    }
    const aligned = editor.locator('[data-component-type="align-block"]');
    await expect(aligned).toContainText("居中正文");
    await expect(aligned).toHaveCSS("text-align", "center");
    const audio = editor.locator('audio[title="音频样本"]');
    await expect(audio).toHaveAttribute("controls", "");
    await expect(audio).toHaveAttribute("src", /sample\.wav$/);
    const attachment = editor.getByRole("link", { name: /附件样本/ });
    await expect(attachment).toContainText("16 B");
    await expect(attachment).toHaveAttribute("href", /sample\.txt$/);
    await expect(editor.locator(".katex-display math")).toContainText("a");
    const embed = editor.locator('[data-component-name="Embed"]');
    await expect(embed.getByRole("status")).toContainText(/Off — external links|关闭——外部链接只显示 URL/);
    await expect(embed.getByRole("status")).toContainText("https://example.invalid/embed-test");
    await expect(embed.locator("iframe")).toHaveCount(0);
  } finally {
    await close();
  }
});

test("原子 JSX 块可用上下键选中，Escape 退出后可继续编辑并重开", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = '前文\n\n<File src="./sample.txt" name="键盘附件" />\n\n后文\n';
  try {
    writeFileSync(file, original);
    writeFileSync(path.join(vault, "sample.txt"), "键盘附件");
    await openNote(page);
    const editor = prose(page);
    const selected = editor.locator(".ProseMirror-selectednode").filter({ hasText: "键盘附件" });
    await editor.getByText("前文", { exact: true }).click();
    await expect(editor).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowDown");
    await expect(selected).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(editor).not.toBeFocused();

    await editor.getByText("后文", { exact: true }).click();
    await expect(editor).toBeFocused();
    await page.keyboard.press("Home");
    // 等待 ProseMirror 接收原生 selectionchange，然后再发送下一次方向键。
    await expect
      .poll(() =>
        editor.evaluate((element) => {
          const root = element as HTMLElement & {
            editor?: { state: { selection: { $head: { parentOffset: number; parent: { textContent: string } } } } };
          };
          const head = root.editor?.state.selection.$head;
          return { offset: head?.parentOffset, text: head?.parent.textContent };
        }),
      )
      .toEqual({ offset: 0, text: "后文" });
    await page.keyboard.press("ArrowUp");
    await expect(selected).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(editor).not.toBeFocused();

    await editor.getByText("后文", { exact: true }).click();
    await expect(editor).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.insertText("续写");
    await reopenSavedNote(page, file, original.replace("后文", "后文续写"));
    await expect(editor.getByText("后文续写", { exact: true })).toBeVisible();
    await expect(editor.getByRole("link", { name: "键盘附件" })).toBeVisible();
  } finally {
    await close();
  }
});

test("气泡工具栏把选区转换为脚注，引用和定义保存重开后配对", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  try {
    writeFileSync(file, "# 脚注\n\n这是脚注用例的前置正文。\n\n需要注释\n");
    await openNote(page);
    const editor = prose(page);
    await editor.getByText("需要注释", { exact: true }).click();
    await expect(editor).toBeFocused();
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+End");
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe("需要注释");
    await page.getByTestId("footnote-bubble-button").click({ timeout: 10_000 });

    const ref = editor.locator("sup[data-footnote-ref]");
    await expect(ref).toBeVisible();
    const id = await ref.getAttribute("data-footnote-id");
    expect(id).toBeTruthy();
    const definition = editor.locator("[data-footnote-def]");
    await expect(definition).toContainText("需要注释");
    await expect(definition).toHaveAttribute("data-footnote-id", id!);
    await expect.poll(() => readFileSync(file, "utf8"), { timeout: 10_000 }).toContain(`[^${id}]: 需要注释`);
    const markdown = readFileSync(file, "utf8");
    expect(markdown).toMatch(/^\[\^[^\]]+\]$/m);
    await reopenSavedNote(page, file, markdown);
    await expect(ref).toHaveAttribute("data-footnote-id", id!);
    await expect(definition).toHaveAttribute("data-footnote-id", id!);
    await expect(definition).toContainText("需要注释");
  } finally {
    await close();
  }
});

test("Backspace 按字符编辑行尾井号正文，维基链接仍可整体删除", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  try {
    writeFileSync(path.join(vault, "target-note.md"), "# 目标\n");
    writeFileSync(file, "标签正文 #erase\n\n链接正文 [[target-note]]\n");
    await openNote(page);
    const editor = prose(page);
    await editor.getByText("标签正文", { exact: false }).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Backspace");
    await expect(editor).toContainText("#eras");
    await editor.getByText("链接正文", { exact: false }).last().click();
    await page.keyboard.press("End");
    await page.keyboard.press("Backspace");
    await expect(editor.locator("[data-wiki-link]")).toHaveCount(0);
    await expect
      .poll(() => readFileSync(file, "utf8"), { timeout: 10_000 })
      .toMatch(/^标签正文 #eras *\n\n链接正文 *\n$/);
    await reopenSavedNote(page, file, readFileSync(file, "utf8"));
    await expect(editor.getByText("标签正文 #eras", { exact: true })).toBeVisible();
    await expect(editor.getByText("链接正文", { exact: true })).toBeVisible();
    await expect(editor.locator("[data-tag], [data-wiki-link]")).toHaveCount(0);
  } finally {
    await close();
  }
});

test("上下方向键进入未知 MDX，嵌套 CodeMirror 撤销重做后保存重开", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = '前文\n\n<UnknownWidget name="old" />\n\n后文\n';
  try {
    writeFileSync(file, original);
    await openNote(page);
    const editor = prose(page);
    const embedded = editor.locator(".cm-content");
    await editor.getByText("前文", { exact: true }).click();
    await expect(editor).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowDown");
    await expect(embedded).toBeFocused();

    await page.keyboard.press("End");
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
    await page.keyboard.insertText("X");
    await expect(embedded).toContainText('name="oldX"');
    await page.keyboard.press("ControlOrMeta+z");
    await expect(embedded).toContainText('name="old"');
    await page.keyboard.press("ControlOrMeta+y");
    await expect(embedded).toContainText('name="oldX"');

    await reopenSavedNote(page, file, original.replace('name="old"', 'name="oldX"'));
    await expect(embedded).toContainText('name="oldX"');
    await editor.getByText("后文", { exact: true }).click();
    await expect(editor).toBeFocused();
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowUp");
    await expect(embedded).toBeFocused();
  } finally {
    await close();
  }
});

test("气泡块类型菜单显示完整类别，选取二级标题后保存重开", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = "# 块类型\n\n这是块类型用例的前置正文。\n\n转换目标\n";
  try {
    writeFileSync(file, original);
    await openNote(page);
    const editor = prose(page);
    await editor.getByText("转换目标", { exact: true }).click();
    await expect(editor).toBeFocused();
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+End");
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe("转换目标");
    await page.getByRole("button", { name: "文本", exact: true }).click({ timeout: 10_000 });
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toHaveText([
      "文本",
      "一级标题",
      "二级标题",
      "三级标题",
      "无序列表",
      "有序列表",
      "任务清单",
      "引用",
      "代码块",
    ]);
    await menu.getByRole("menuitem", { name: "二级标题" }).click();
    await expect(editor.getByRole("heading", { level: 2, name: "转换目标" })).toBeVisible();
    await reopenSavedNote(page, file, original.replace("转换目标", "## 转换目标"));
    await expect(editor.getByRole("heading", { level: 2, name: "转换目标" })).toBeVisible();
  } finally {
    await close();
  }
});

test("文件树重命名拒绝带路径分隔符的名称，并保留 Markdown 扩展名", async () => {
  const { page, vault, close } = await openApp();
  const original = "# 重命名保真\n";
  const file = path.join(vault, filename);
  try {
    writeFileSync(file, original);
    await openNote(page);
    await treeRename(page, treeItem(page, filename), "拒绝/迁移");
    await expect(treeItem(page, filename)).toBeVisible();
    expect(readFileSync(file, "utf8")).toBe(original);
    expect(existsSync(path.join(vault, "拒绝", "迁移.md"))).toBe(false);
    await page.keyboard.press("Escape");

    const renamed = "确认改名.md";
    await treeRename(page, treeItem(page, filename), "确认改名");
    await expect.poll(() => existsSync(path.join(vault, renamed)), { timeout: 15_000 }).toBe(true);
    expect(existsSync(file)).toBe(false);
    expect(readFileSync(path.join(vault, renamed), "utf8")).toBe(original);
    await page.getByRole("button", { name: "关闭 确认改名", exact: true }).click();
    await treeItem(page, renamed).click();
    await expect(prose(page).getByRole("heading", { name: "重命名保真" })).toBeVisible();
  } finally {
    await close();
  }
});

test("B02 同一混合笔记的编辑、阅读与保存重开保留结构与内容", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = [
    "# 混合语料",
    "",
    "入口 **重点** *斜体* `行内代码` [外链](https://example.com/path) [[目标页]]。",
    "",
    "- 外层",
    "  - 内层",
    "",
    "- [ ] 待处理",
    "- [x] 已完成",
    "",
    "> 引用语料",
    "",
    "```js",
    "const answer = 42;",
    "```",
    "",
    '图像 <img src="./fixture.png" alt="示例图像" />。',
    "",
    "| 列甲 | 列乙 |",
    "| --- | --- |",
    "| 单元甲 | 单元乙 |",
    "",
    "行内公式 $x^2$。",
    "",
    "```mermaid",
    "graph TD",
    "  One --> Two",
    "```",
    "",
    "脚注正文[^a]。",
    "",
    "[^a]: 说明文字",
    "",
  ].join("\n");
  try {
    writeFileSync(file, original);
    writeFileSync(path.join(vault, "目标页.md"), "# 目标页\n");
    writeFileSync(
      path.join(vault, "fixture.png"),
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+YhXYAAAAASUVORK5CYII=",
        "base64",
      ),
    );
    await openNote(page);
    const editor = prose(page);
    async function verify() {
      await expect(editor.getByRole("heading", { name: /混合语料$/, level: 1 })).toBeVisible();
      await expect(editor.locator("strong")).toHaveText("重点");
      await expect(editor.locator("em")).toHaveText("斜体");
      await expect(editor.locator("p > code")).toHaveText("行内代码");
      await expect(editor.getByRole("list").nth(1).getByRole("listitem")).toContainText("内层");
      await expect(editor.getByRole("checkbox").first()).not.toBeChecked();
      await expect(editor.getByRole("checkbox").last()).toBeChecked();
      await expect(editor.locator("blockquote")).toHaveText("引用语料");
      await expect(editor.locator("pre code").filter({ hasText: "const answer" })).toContainText("const answer = 42;");
      await expect(editor.getByRole("link", { name: /example\.com\/path/ })).toHaveAttribute(
        "href",
        "https://example.com/path",
      );
      await expect(editor.locator("[data-wiki-link]")).toContainText("目标页");
      // 懒加载图片尚无固有尺寸，先把包含它的段落滚入编辑器视口。
      await editor.locator("p:has(img[alt='示例图像'])").scrollIntoViewIfNeeded();
      const image = editor.locator("img[alt='示例图像']");
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1);
      await expect(editor.getByRole("columnheader")).toHaveText(["列甲", "列乙"]);
      await expect(editor.getByRole("cell")).toHaveText(["单元甲", "单元乙"]);
      await expect(editor.locator(".katex math")).toContainText("x");
      await expect(editor.locator(".mermaid svg").filter({ hasText: "One" }).first()).toContainText("Two");
      const footnote = editor.locator("a[data-footnote-ref], sup a").first();
      const destination = await footnote.getAttribute("href");
      expect(destination).toMatch(/^#/);
      await expect(editor.locator(`[id="${destination?.slice(1)}"]`)).toContainText("说明文字");
    }
    await verify();
    await editor.getByRole("heading", { name: "混合语料" }).click();
    await page.keyboard.press("Home");
    await page.keyboard.insertText("已编辑 ");
    const edited = original.replace("# 混合语料", "# 已编辑 混合语料");
    await expect.poll(() => readFileSync(file, "utf8")).toBe(edited);
    await expect(editor.getByRole("heading", { name: "已编辑 混合语料" })).toBeVisible();
    await page.getByRole("tab", { name: "阅读", exact: true }).click();
    await expect(editor).toHaveAttribute("contenteditable", "false");
    await verify();
    await reopenSavedNote(page, file, edited);
    await verify();
  } finally {
    await close();
  }
});

test("B07 原生键盘复制、剪切与粘贴保留格式并实际保存", async () => {
  const { app, page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  try {
    writeFileSync(file, "**复制语料**\n\n剪切语料\n\n落点\n");
    await openNote(page);
    const editor = prose(page);
    const selectLine = async (text: string) => {
      await editor.getByText(text, { exact: true }).click();
      await page.keyboard.press("Home");
      await page.keyboard.press("Shift+End");
      await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(text);
    };
    const clipboard = async () => (await app.evaluate(({ clipboard }) => clipboard.readText())).trimEnd();
    await selectLine("复制语料");
    await page.keyboard.press("ControlOrMeta+c");
    await expect.poll(clipboard).toBe("**复制语料**");

    await editor.getByText("落点", { exact: true }).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("ControlOrMeta+v");
    await expect(editor.locator("strong")).toHaveText(["复制语料", "复制语料"]);

    await selectLine("剪切语料");
    await page.keyboard.press("ControlOrMeta+x");
    await expect.poll(clipboard).toBe("剪切语料");
    await expect(editor).not.toContainText("剪切语料");
    await editor.getByText("落点", { exact: true }).click();
    await page.keyboard.press("End");
    await page.keyboard.press("ControlOrMeta+v");
    await expect(editor).toContainText("落点剪切语料");
    await expect.poll(() => readFileSync(file, "utf8")).toContain("落点剪切语料\n\n**复制语料**");
    const saved = readFileSync(file, "utf8");
    await reopenSavedNote(page, file, saved);
    await expect(editor.locator("strong")).toHaveText(["复制语料", "复制语料"]);
    await expect(editor).toContainText("落点剪切语料");
  } finally {
    await close();
  }
});

test("B01 引用、两种硬换行和链接引用定义在富文本修改后保留 Markdown", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = [
    "> 引用前",
    "",
    "换行甲  ",
    "换行乙\\",
    "换行丙",
    "",
    "[引用链接][ref]",
    "",
    '[ref]: https://example.invalid/ref "引用标题"',
    "",
  ].join("\n");
  try {
    writeFileSync(file, original);
    await openNote(page);
    const editor = prose(page);
    const quote = editor.locator("blockquote p");
    const breaks = editor.locator("p").filter({ hasText: "换行甲" });
    const link = editor.locator('[data-link][href="https://example.invalid/ref"]');
    await expect(quote).toContainText("引用前");
    await expect(breaks.locator("br")).toHaveCount(2);
    await expect(link).toContainText("引用链接");
    await expect(editor.locator("[data-link-ref-def]")).toHaveText('[ref]: https://example.invalid/ref "引用标题"');

    await quote.click();
    await page.keyboard.press("Home");
    await page.keyboard.insertText("新");
    await expect(quote).toContainText("新引用前");
    await breaks.click({ position: { x: 2, y: 3 } });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Home");
    await page.keyboard.insertText("新");
    await expect(breaks).toContainText("新换行乙");

    const updated = original.replace("引用前", "新引用前").replace("换行乙", "新换行乙");
    await reopenSavedNote(page, file, updated);
    await expect(quote).toContainText("新引用前");
    await expect(breaks.locator("br")).toHaveCount(2);
    await expect(link).toContainText("引用链接");
  } finally {
    await close();
  }
});

test("B01 重名标题锚点更新，脚注链接和返回链接滚动到各自目标", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const blocks = Array.from({ length: 48 }, (_, index) => `用于撑开滚动区的第 ${index + 1} 段。`);
  const original = ["# Alpha", "# Alpha", "引用位置[^a]", ...blocks, "[^a]: 脚注位置"].join("\n\n") + "\n";
  try {
    writeFileSync(file, original);
    await openNote(page);
    const editor = prose(page);
    const headings = editor.getByRole("heading", { name: "Alpha", exact: true });
    await expect(headings.first()).toHaveAttribute("id", "alpha");
    await expect(headings.last()).toHaveAttribute("id", "alpha-1");
    await headings.last().click();
    await page.keyboard.press("End");
    await page.keyboard.insertText(" Beta");
    await expect(editor.getByRole("heading", { name: "Alpha Beta" })).toHaveAttribute("id", "alpha-beta");

    const reference = editor.locator('a[href="#fn-a"]');
    const definition = editor.locator("#fn-a");
    await expect(definition).not.toBeInViewport();
    await reference.click();
    await expect(definition).toBeInViewport({ timeout: 10_000 });
    await definition.locator('a[href="#fnref-a"]').click();
    await expect(reference).toBeInViewport({ timeout: 10_000 });
    await expect
      .poll(() => readFileSync(file, "utf8"))
      .toBe(original.replace("# Alpha\n\n引用", "# Alpha Beta\n\n引用"));
  } finally {
    await close();
  }
});

test("B01 选择文字后气泡显示六个格式按钮，点击逐项生成标记并保存", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const actions = [
    ["粗体", "粗体语料", "strong", "**粗体语料**"],
    ["斜体", "斜体语料", "em", "*斜体语料*"],
    ["下划线", "下划线语料", "u", "<u>下划线语料</u>"],
    ["删除线", "删除线语料", "s", "~~删除线语料~~"],
    ["行内代码", "代码语料", "code", "`代码语料`"],
    ["高亮", "高亮语料", "mark", "==高亮语料=="],
  ] as const;
  try {
    const heading = "# 格式样本\n\n选择下方的独立文本。\n\n";
    writeFileSync(file, heading + actions.map(([, text]) => text).join("\n\n") + "\n");
    await openNote(page);
    const editor = prose(page);
    const bubble = page.getByTestId("bubble-menu-bar");
    await expect(bubble).toBeHidden();
    for (const [label, text, tag] of actions) {
      const paragraph = editor.getByText(text, { exact: true });
      await paragraph.click();
      await page.keyboard.press("Home");
      await page.keyboard.press("Shift+End");
      await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(text);
      await expect(bubble).toBeVisible({ timeout: 10_000 });
      await bubble.getByRole("button", { name: label, exact: true }).click();
      await expect(editor.locator(tag)).toHaveText(text);
    }
    await page.keyboard.press("ArrowRight");
    await expect(bubble).toBeHidden();
    await reopenSavedNote(page, file, heading + actions.map(([, , , markdown]) => markdown).join("\n\n") + "\n");
    for (const [, text, tag] of actions) await expect(editor.locator(tag)).toHaveText(text);
  } finally {
    await close();
  }
});

test("B01 源码原生复制和粘贴保留 Markdown，富文本粘贴裸 URL 创建链接", async () => {
  const { app, page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = "**源格式**\n";
  const url = "https://example.invalid/b01";
  try {
    writeFileSync(file, original);
    await openNote(page);
    await page.getByRole("tab", { name: "源码", exact: true }).click();
    const source = page.getByTestId("markdown-editor").locator(".cm-content");
    await source.locator(".cm-line").filter({ hasText: "源格式" }).click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+End");
    await page.keyboard.press("ControlOrMeta+c");
    await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe("**源格式**");
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.press("ControlOrMeta+v");
    await expect(source).toContainText("**源格式**");
    await expect.poll(() => readFileSync(file, "utf8")).toBe("**源格式**\n\n**源格式**\n");
    await page.getByRole("tab", { name: "实时预览", exact: true }).click();
    const editor = prose(page);
    await expect(editor.locator("strong")).toHaveText(["源格式", "源格式"]);
    await editor.locator("strong").last().click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await app.evaluate(({ clipboard }, value) => clipboard.writeText(value), url);
    await page.keyboard.press("ControlOrMeta+v");
    await expect(editor.locator(`[data-link][href="${url}"]`)).toHaveText(url);
    await expect.poll(() => readFileSync(file, "utf8")).toContain(url);
  } finally {
    await close();
  }
});

test("B01 表格边缘加号追加行和列，重开保持三列及空行", async () => {
  const { page, vault, close } = await openApp();
  const file = path.join(vault, filename);
  const original = "# 表格样本\n\n表格前的正文段落。\n\n| 左 | 右 |\n| --- | --- |\n| 甲 | 乙 |\n";
  try {
    writeFileSync(file, original);
    await openNote(page);
    const editor = prose(page);
    const last = editor.getByRole("cell", { name: "乙" });
    const row = page.getByRole("button", { name: "Add row" });
    const column = page.getByRole("button", { name: "Add column" });
    await last.hover();
    await expect(row).toHaveClass(/is-active/);
    await expect(column).toHaveClass(/is-active/);
    await column.click();
    await expect(editor.getByRole("columnheader")).toHaveText(["左", "右", ""]);
    await last.hover();
    await row.click();
    await expect(editor.getByRole("row").last().getByRole("cell")).toHaveText(["", "", ""]);

    const read = () => readFileSync(file, "utf8");
    await expect
      .poll(read)
      .toMatch(/\|\s*左\s*\|\s*右\s*\|\s*\|\n[\s\S]*\|\s*甲\s*\|\s*乙\s*\|\s*\|\n\|\s*\|\s*\|\s*\|/);
    await reopenSavedNote(page, file, read());
    await expect(editor.getByRole("row")).toHaveCount(3);
    await expect(editor.getByRole("columnheader")).toHaveText(["左", "右", ""]);
    await expect(editor.getByRole("row").last().getByRole("cell")).toHaveText(["", "", ""]);
  } finally {
    await close();
  }
});
