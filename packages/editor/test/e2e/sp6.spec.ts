// SP-6 运行时闸门：真实 Electron 里 LocalDocProvider 挂上游 TiptapEditor / SourceEditor。
// 运行：pnpm --filter @huhu/editor exec vite build -c vite.harness.config.ts && pnpm exec playwright test -c playwright.vendor.config.ts
import { _electron as electron, expect, test, type Page } from "@playwright/test";
import path from "node:path";

const HERE = import.meta.dirname;
const MAIN = path.resolve(HERE, "../../harness/electron-main.cjs");
const DOC_A =
  "---\ntitle: Alpha\ntags: [a, b]\n---\n\n# Alpha\n\nFirst paragraph.\n\n- item one\n- item two\n\nSecond   paragraph with *emphasis*.\n";
const DOC_B = "# Beta\n\nBeta body line.\n\n| a | b |\n| - | - |\n| 1 | 2 |\n";

async function boot() {
  const app = await electron.launch({ args: [MAIN] });
  const page = await app.firstWindow();
  await page.waitForFunction(() => Boolean((window as never as { __harness?: unknown }).__harness), null, {
    timeout: 30_000,
  });
  return { app, page };
}

const open = async (page: Page, name: string) => {
  await page.evaluate((n) => (window as never as { __harness: { open(n: string): void } }).__harness.open(n), name);
};
const ytext = (page: Page, name: string) =>
  page.evaluate((n) => (window as never as { __harness: { ytext(n: string): string } }).__harness.ytext(n), name);

test.describe.configure({ mode: "serial" });

test("紧凑编辑器的 @ 菜单随索引就绪和撤权更新，旧行不能写入草稿", async () => {
  const { app, page } = await boot();
  try {
    const publish = (paths: string[]) =>
      page.evaluate((next) => {
        const harness: unknown = "__harness" in window ? window.__harness : undefined;
        if (
          typeof harness !== "object" ||
          harness === null ||
          !("setReferencePaths" in harness) ||
          typeof harness.setReferencePaths !== "function"
        )
          throw new Error("缺少实际引用索引 harness");
        harness.setReferencePaths(next);
      }, paths);
    await publish([]);
    const input = page.locator(".ProseMirror[contenteditable=true]").first();
    await input.click();
    await page.keyboard.type("draft @p");
    const menu = page.getByTestId("editor-ref-menu");
    await expect(menu).toBeAttached();
    await expect(menu).toBeHidden();
    const original = await input.elementHandle();
    await publish(["private.md"]);
    const option = menu.getByRole("option");
    await expect(option).toContainText("private.md");
    const old = await option.elementHandle();
    await publish([]);
    await expect(menu).toBeHidden();
    await expect(menu.locator('[role="option"]')).toHaveCount(0);
    await old.evaluate((row) => row.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })));
    expect(await original.evaluate((node) => node === document.activeElement)).toBe(true);
    await expect(input).toHaveText("draft @p");
    await page.keyboard.press("Enter");
    await expect(input).toContainText("draft @p");
    await expect(input).not.toContainText("private.md");
    await page.keyboard.type(" @p");
    await publish(["public.md"]);
    await expect(option).toContainText("public.md");
    await page.keyboard.press("Enter");
    await expect
      .poll(() =>
        page.evaluate(() => {
          const harness: unknown = "__harness" in window ? window.__harness : undefined;
          if (
            typeof harness !== "object" ||
            harness === null ||
            !("writes" in harness) ||
            !Array.isArray(harness.writes)
          )
            throw new Error("缺少实际引用编辑写入记录");
          const last: unknown = harness.writes.at(-1);
          if (last === undefined) return undefined;
          if (typeof last !== "object" || last === null || !("text" in last) || typeof last.text !== "string")
            throw new Error("实际引用编辑写入记录无效");
          return last.text;
        }),
      )
      .toContain("[[public.md]]");
  } finally {
    await app.close();
  }
});

test("SP-6：打开 / 无编辑不改源文本 / 输入 / 来回切 / 源码模式 / 撤销", async () => {
  const { app, page } = await boot();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.evaluate(
    ([a, b]) => {
      const h = (window as never as { __harness: { seed(n: string, t: string): void } }).__harness;
      h.seed("A.md", a as string);
      h.seed("B.md", b as string);
    },
    [DOC_A, DOC_B],
  );

  // 1. 打开 A，无编辑，Y.Text 逐字节等于磁盘内容
  await open(page, "A.md");
  await expect(page.locator(".ProseMirror").first()).toContainText("First paragraph.", { timeout: 20_000 });
  expect(await ytext(page, "A.md")).toBe(DOC_A);

  // 2. 输入后 Y.Text 反映编辑（PM → Text 桥）
  await page.locator(".ProseMirror").first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("TYPED-ONE");
  await expect.poll(() => ytext(page, "A.md"), { timeout: 10_000 }).toContain("TYPED-ONE");
  const afterTyping = await ytext(page, "A.md");

  // 3. 切到 B 再切回 A（editor-cache park）：内容与 Y.Text 一致，输入保留
  await open(page, "B.md");
  await expect(page.locator(".ProseMirror").first()).toContainText("Beta body line.", { timeout: 20_000 });
  expect(await ytext(page, "B.md")).toBe(DOC_B);
  await open(page, "A.md");
  await expect(page.locator(".ProseMirror").first()).toContainText("TYPED-ONE", { timeout: 20_000 });
  expect(await ytext(page, "A.md")).toBe(afterTyping);

  // 4. 源码模式：CodeMirror 显示同一份文本，在源码里输入后富文本跟随（Text → PM 桥）
  await page.evaluate(() =>
    (window as never as { __harness: { setSourceMode(on: boolean): void } }).__harness.setSourceMode(true),
  );
  await expect(page.locator(".cm-content").first()).toContainText("TYPED-ONE", { timeout: 20_000 });
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("SRC-TWO");
  await expect.poll(() => ytext(page, "A.md"), { timeout: 10_000 }).toContain("SRC-TWO");
  await page.evaluate(() =>
    (window as never as { __harness: { setSourceMode(on: boolean): void } }).__harness.setSourceMode(false),
  );
  await expect(page.locator(".ProseMirror").first()).toContainText("SRC-TWO", { timeout: 20_000 });

  // 5. 撤销：富文本里 Ctrl+Z 回退最近的输入
  await page.locator(".ProseMirror").first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("UNDO-ME");
  await expect.poll(() => ytext(page, "A.md"), { timeout: 10_000 }).toContain("UNDO-ME");
  await page.keyboard.press("Control+z");
  await expect.poll(() => ytext(page, "A.md"), { timeout: 10_000 }).not.toContain("UNDO-ME");

  // 6. 打开 12 个文档触发 cache 驱逐（MAX_CACHE=10），再回到 A
  for (let i = 0; i < 12; i++) {
    await page.evaluate(
      (i) =>
        (window as never as { __harness: { seed(n: string, t: string): void } }).__harness.seed(
          `N${i}.md`,
          `# N${i}\n\nbody ${i}\n`,
        ),
      i,
    );
    await open(page, `N${i}.md`);
    await expect(page.locator(".ProseMirror").first()).toContainText(`body ${i}`, { timeout: 20_000 });
  }
  await open(page, "A.md");
  await expect(page.locator(".ProseMirror").first()).toContainText("SRC-TWO", { timeout: 20_000 });

  console.log("PAGE_ERRORS", JSON.stringify(errors));
  await page.screenshot({
    path: path.resolve(HERE, "../../../../temp/skills-hub/dev/2026-11-14-knowledge-ok-parity/spikes/sp6-harness.png"),
  });
  await app.close();
});
