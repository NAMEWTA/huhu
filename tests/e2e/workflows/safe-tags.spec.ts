import { expect, test, type Page } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";

const master = "safe tags test vault";
const shared = "共有标记5c61";
const extra = "交集标记5c61";
const renamed = "改名标记5c61";
const draft = "放弃标记5c61";
const privateNote = "私人备注5c61";
const privateEmail = "account5c61@example.test";
const secretWord = "password-only-5c61";
type ClipboardFixture = { restoreFixtureText?: () => Promise<void>; stopObservingWrites?: () => number };

async function setup(page: Page) {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  await page.getByRole("button", { name: "保险箱", exact: true }).first().click();
  await expect(page.getByTestId("safe-setup")).toBeVisible();
  await page.getByLabel("主密码", { exact: true }).fill(master);
  await page.getByLabel("确认主密码").fill(master);
  await page.getByLabel("我已了解").check();
  await page.getByRole("button", { name: "创建保险箱" }).click();
  await expect(page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
}

async function unlock(page: Page) {
  await expect(page.getByTestId("safe-locked")).toBeVisible();
  await page.getByLabel("主密码", { exact: true }).fill(master);
  await page.getByRole("button", { name: "解锁保险箱" }).click();
  await expect(page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
}

async function desktopCall(page: Page) {
  const endpoint = await page.evaluate(() => window.huhuHost.engine());
  expect(new URL(endpoint.baseUrl).hostname).toBe("127.0.0.1");
  return async <T>(capability: string, input: unknown = {}): Promise<T> => {
    const response = await page.request.post(`${endpoint.baseUrl}/api/v1/call`, {
      headers: { authorization: `Bearer ${endpoint.host.token}` },
      data: { capability, input, requestId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() },
    });
    try {
      const result = await response.json();
      expect(result.ok).toBe(true);
      return result.data as T;
    } finally {
      await response.dispose();
    }
  };
}

test("保险箱操作同排，行内编辑独立于选中项，账号字段顺序与回读", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setup(page);
    const call = await desktopCall(page);
    const session = await call<{ instanceId: string; generation: number }>("safe.status");
    await call("safe.entries.create", {
      session,
      expectedRevision: 0,
      name: "云端协作",
      url: "https://example.test",
      accounts: [
        { account: "editor@example.test", password: secretWord },
        { account: "工作室的备用账号（仅供排版与打印测试）", password: "" },
      ],
    });
    await call("safe.entries.create", {
      session,
      expectedRevision: 1,
      name: "自然观察资料归档与协作平台（测试）",
      accounts: [{ account: "记录员", password: "" }],
    });
    await page.getByRole("button", { name: "手动锁定" }).click();
    await unlock(page);
    const safe = page.getByTestId("safe-module");
    const entry = safe.getByTestId("safe-item").filter({ hasText: "云端协作" });
    await entry.click();
    const accounts = safe.getByTestId("safe-account-row");
    await accounts.first().click();
    const detail = safe.getByTestId("safe-account-detail");
    await expect(detail).toContainText("editor@example.test");
    const header = safe.locator(".hu-page-head");
    const checkHeader = async () => {
      await expect(header.getByRole("button")).toHaveCount(3);
      const heights = await header.evaluate((node) => {
        const controls = Array.from(node.querySelectorAll("h1,button"), (el) => el.getBoundingClientRect());
        return {
          sameRow: Math.max(...controls.map((r) => r.top)) < Math.min(...controls.map((r) => r.bottom)),
          fits: node.scrollWidth <= node.clientWidth,
        };
      });
      expect(heights).toEqual({ sameRow: true, fits: true });
    };
    await checkHeader();
    await expect(safe.getByRole("button", { name: /的操作$/ })).toHaveCount(0);
    await expect(safe.getByRole("button", { name: /^编辑 / })).toHaveCount(4);
    await expect(safe.getByRole("button", { name: /^删除 / })).toHaveCount(4);
    await page.screenshot({ path: test.info().outputPath("safe.png"), animations: "disabled" });
    await safe.getByRole("button", { name: "新增账号" }).click();
    const editor = page.getByTestId("safe-item-dialog");
    await expect(editor.getByLabel("账号（必填）")).toBeFocused();
    await editor.screenshot({ path: test.info().outputPath("add.png"), animations: "disabled" });
    const fields = ["账号（必填）", "密码", "手机号", "邮箱", "备注"].map((name) =>
      editor.getByLabel(name, { exact: true }),
    );
    for (const field of [
      fields[1]!,
      editor.getByRole("button", { name: "显示密码" }),
      editor.getByRole("button", { name: "生成随机密码" }),
      ...fields.slice(2),
    ]) {
      await page.keyboard.press("Tab");
      await expect(field).toBeFocused();
    }
    const [login, password, phone, email, note] = await Promise.all(
      fields.map((field) =>
        field.evaluate((el) => el.getBoundingClientRect().toJSON() as { x: number; y: number; width: number }),
      ),
    );
    expect(login!.y).toBe(password!.y);
    expect(phone!.y).toBe(email!.y);
    expect(phone!.y).toBeGreaterThan(login!.y);
    expect(note!.y).toBeGreaterThan(phone!.y);
    expect(note!.x).toBe(login!.x);
    expect(note!.width).toBeGreaterThanOrEqual(login!.width * 2);
    await editor.getByRole("button", { name: "取消编辑" }).click();
    await expect(editor).toBeHidden();

    await safe.getByRole("button", { name: /^编辑 自然观察/ }).press("Enter");
    await expect(editor.getByLabel("名称（必填）")).toHaveValue(/^自然观察/);
    await editor.getByRole("button", { name: "取消编辑" }).click();
    await expect(editor).toBeHidden();
    await expect(entry).toHaveAttribute("aria-current", "true");
    await safe.getByRole("button", { name: /^编辑 工作室/ }).press("Enter");
    await expect(fields[0]!).toHaveValue(/^工作室/);
    await fields[2]!.fill("01012345678");
    await fields[3]!.fill("print@example.test");
    await fields[4]!.fill("排版\n校对");
    await editor.getByRole("button", { name: "保存", exact: true }).click();
    await expect(editor).toBeHidden();
    await expect(detail).toContainText("print@example.test");
    await expect(accounts.nth(1)).toHaveAttribute("aria-pressed", "true");
    await header.getByRole("button", { name: "手动锁定" }).click();
    await unlock(page);
    await entry.click();
    await safe.getByRole("button", { name: /^编辑 工作室/ }).click();
    await expect(fields[2]!).toHaveValue("01012345678");
    await expect(fields[3]!).toHaveValue("print@example.test");
    await expect(fields[4]!).toHaveValue("排版\n校对");
    await page.setViewportSize({ width: 360, height: 750 });
    await expect.poll(() => editor.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await editor.screenshot({ path: test.info().outputPath("narrow-editor.png"), animations: "disabled" });
    await editor.getByRole("button", { name: "取消编辑" }).click();
    await expect(editor).toBeHidden();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await checkHeader();
    const actions = safe.getByTestId("safe-account-swipe-row").first();
    const edit = actions.getByRole("button", { name: /^编辑 / });
    const remove = actions.getByRole("button", { name: /^删除 / });
    await expect(edit).toBeVisible();
    await expect(remove).toBeVisible();
    await edit.scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath("narrow.png"), animations: "disabled" });
    for (const action of [edit, remove]) {
      const box = (await action.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    const box = (await accounts.first().boundingBox())!;
    const y = box.y + box.height / 2;
    const x = box.x + box.width * 0.8;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (const dx of [10, 35, 65, 100])
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - dx, y }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(actions).toHaveAttribute("data-open", "");
    await expect(actions.getByRole("button", { name: "收起 editor@example.test 的删除操作" })).toBeVisible();
    await expect(page.getByTestId("safe-remove-confirmation")).toHaveCount(0);
    await remove.click();
    const confirmation = page.getByTestId("safe-remove-confirmation");
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole("button", { name: "取消" }).click();
    await expect(confirmation).toBeHidden();
    await expect(accounts).toHaveCount(2);
    await cdp.detach();
    await header.getByRole("button", { name: "标签管理" }).focus();
    await expect(header.getByRole("button", { name: "标签管理" })).toBeFocused();
    await header.getByRole("button", { name: "标签管理" }).press("Enter");
    await expect(page.getByRole("dialog", { name: "标签管理" })).toBeVisible();
  } finally {
    await close();
  }
});

test("保险箱标签：复用、随条目保存、改名变色、冲突和解除关联", async () => {
  const { page, vault, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await setup(page);
    const manage = page.getByRole("button", { name: "标签管理", exact: true });
    const manager = page.getByTestId("safe-tag-dialog");
    const editor = page.getByTestId("safe-item-dialog");
    const newEntry = page.getByTestId("safe-new");
    const row = (name: string) => page.getByTestId("safe-item").filter({ hasText: name });
    const tagRow = (name: string) => manager.getByTestId("safe-tag-row").filter({ hasText: name });
    const closeManager = async () => {
      await manager.getByRole("button", { name: "完成" }).click();
      await expect(manager).toBeHidden();
    };
    async function createTag(name: string, color: string) {
      await manager.getByRole("button", { name: "新建标签" }).press("Enter");
      await manager.getByLabel("标签名称").fill(name);
      await manager.getByLabel("颜色").selectOption(color);
      await manager.getByRole("button", { name: "保存标签" }).press("Enter");
      await expect(tagRow(name)).toBeVisible();
    }
    async function startEntry(name: string) {
      await expect(editor).toBeHidden();
      await newEntry.press("Enter");
      await editor.getByLabel("名称（必填）").fill(name);
      await editor.getByLabel("账号（必填）").fill("测试账号");
    }
    async function inlineTag(name: string) {
      await editor.getByRole("button", { name: "新增标签" }).press("Enter");
      await expect(editor.getByLabel("标签名称")).toBeFocused();
      await editor.getByLabel("标签名称").fill(name);
      await editor.getByLabel("颜色").selectOption("green");
      await editor.getByRole("button", { name: "应用标签" }).press("Enter");
      await expect(editor.getByRole("checkbox", { name, exact: true })).toBeChecked();
    }
    await manage.press("Enter");
    await expect(manager).toHaveCSS("width", "410px");
    await createTag(shared, "blue");
    await createTag(shared, "orange");
    await expect(manager.getByRole("status")).toHaveText("已复用现有标签");
    await expect(tagRow(shared)).toHaveCount(1);
    await expect(tagRow(shared).getByTitle("蓝色")).toBeVisible();
    await closeManager();

    await startEntry("放弃的条目");
    await inlineTag(draft);
    await editor.getByRole("button", { name: "取消编辑" }).click();
    await editor.getByRole("button", { name: "放弃更改" }).click();
    await manage.click();
    await expect(tagRow(draft)).toHaveCount(0);
    await closeManager();

    await startEntry("合成条目甲");
    await inlineTag(shared);
    await inlineTag(extra);
    await editor.getByLabel("备注").fill(privateNote);
    await editor.getByLabel("邮箱").fill(privateEmail);
    await editor.getByLabel("密码", { exact: true }).fill(secretWord);
    await editor.getByTestId("safe-save").press("Enter");
    await expect(row("合成条目甲")).toContainText(extra);
    await startEntry("合成条目乙");
    await editor.getByTestId("safe-save").press("Enter");
    await expect(row("合成条目乙")).toBeVisible();
    await page.getByRole("button", { name: "编辑条目" }).click();
    await editor.getByRole("checkbox", { name: shared, exact: true }).check();
    await editor.getByTestId("safe-save").press("Enter");
    await expect(row("合成条目乙")).toContainText(shared);

    await manage.click();
    await expect(tagRow(shared)).toContainText("2 个条目");
    await manager.getByRole("button", { name: `编辑 ${shared}` }).click();
    await manager.getByLabel("标签名称").fill(extra);
    const saveTag = manager.getByRole("button", { name: "保存标签" });
    await saveTag.click();
    await expect(manager.getByRole("alert")).toContainText("已有同名标签");
    await expect(manager.getByLabel("标签名称")).toHaveValue(extra);
    await manager.getByRole("button", { name: "返回标签管理" }).click();
    const discard = page.getByRole("dialog", { name: "放弃未保存的更改？" });
    await discard.getByRole("button", { name: "继续编辑" }).click();
    await expect(manager.getByLabel("标签名称")).toHaveValue(extra);
    await manager.getByRole("button", { name: "返回标签管理" }).click();
    await discard.getByRole("button", { name: "放弃更改" }).click();
    await expect(tagRow(shared)).toContainText("2 个条目");
    await expect(tagRow(extra)).toContainText("1 个条目");
    await manager.getByRole("button", { name: `编辑 ${shared}` }).click();
    await manager.getByLabel("标签名称").fill(renamed);
    await manager.getByLabel("颜色").selectOption("purple");
    await saveTag.click();
    await expect(tagRow(renamed)).toContainText("2 个条目");
    await closeManager();
    for (const name of ["合成条目甲", "合成条目乙"]) {
      await expect(row(name).getByTitle("紫色")).toHaveText(renamed);
    }
    await page.screenshot({ path: test.info().outputPath("safe-tag-links.png"), animations: "disabled" });
    const html = page.locator("html");
    const mode = await html.getAttribute("data-mode");
    const alternate = mode === "dark" ? "light" : "dark";
    await page.getByTestId("theme-toggle").click();
    await expect(html).toHaveAttribute("data-mode", alternate);
    await expect(row("合成条目甲").getByTitle("紫色")).toHaveText(renamed);
    await expect(row("合成条目甲").getByTitle("绿色")).toHaveText(extra);
    await page.screenshot({ path: test.info().outputPath(`safe-tag-links-${alternate}.png`), animations: "disabled" });

    await manage.click();
    const deleteTag = manager.getByRole("button", { name: `删除 ${renamed}` });
    await deleteTag.click();
    await expect(manager.getByText(/解除 2 个条目/)).toBeVisible();
    await manager.getByRole("button", { name: "取消删除" }).press("Enter");
    await expect(tagRow(renamed)).toContainText("2 个条目");
    await deleteTag.click();
    await manager.getByRole("button", { name: "确认删除标签" }).click();
    await expect(manager.getByRole("status")).toHaveText("已删除标签");
    await closeManager();
    await page.getByRole("button", { name: "手动锁定" }).click();
    await unlock(page);
    await expect(page.getByTestId("safe-item")).toHaveCount(2);
    await expect(row("合成条目甲")).toContainText(extra);
    const call = await desktopCall(page);
    const session = await call<{ instanceId: string; generation: number }>("safe.status");
    const { entries: details } = await call<{ entries: Array<{ tagIds: string[]; accounts: unknown[] }> }>(
      "safe.entries.summaryList",
      { session },
    );
    expect(JSON.stringify(details).includes(secretWord)).toBe(false);
    expect(details.map((entry) => entry.tagIds.length).sort()).toEqual([0, 1]);
    expect(details.map((entry) => entry.accounts.length)).toEqual([1, 1]);

    const markers = [shared, extra, renamed, draft, privateNote, "account5c61", secretWord];
    for (const entry of readdirSync(vault, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const bytes = readFileSync(path.join(entry.parentPath, entry.name));
      expect(markers.some((marker) => bytes.includes(marker))).toBe(false);
    }
    for (const query of markers) {
      expect((await call<{ hits: unknown[] }>("vault.search", { query })).hits).toEqual([]);
    }
  } finally {
    await close();
  }
});

test("保险箱复制所选账号，连续复制不误清，剪贴板拒绝有反馈且锁定拦截迟到复制", async () => {
  test.setTimeout(90_000);
  const { app, page, close } = await openApp({}, withPluginChoices({ safe: true }));
  const value = "synthetic-third-clipboard-value";
  const sentinel = `huhu-e2e-clipboard-${crypto.randomUUID()}`;
  try {
    await setup(page);
    const call = await desktopCall(page);
    const { instanceId, generation } = await call<{ instanceId: string; generation: number }>("safe.status");
    const session = { instanceId, generation };
    await call("safe.entries.create", {
      session,
      expectedRevision: 0,
      name: "复制测试条目",
      accounts: [
        { account: "第一账号", password: "synthetic-first-clipboard-value" },
        { account: "第二账号", password: "synthetic-second-clipboard-value" },
        { account: "第三账号", password: value },
      ],
    });
    // The backdoor write skips the list refresh; relock as the tag test does.
    await page.getByRole("button", { name: "手动锁定" }).click();
    await unlock(page);
    await page.getByTestId("safe-item").filter({ hasText: "复制测试条目" }).click();
    await page.getByTestId("safe-accounts").getByTestId("safe-account-row").filter({ hasText: "第三账号" }).click();
    const copy = page.getByRole("button", { name: "复制密码", exact: true });
    const masked = page.getByTestId("secret-value");
    await expect(masked).toHaveText("••••••••");
    await app.evaluate(
      async ({ clipboard }, fixtureTexts) => {
        const previousText = await clipboard.readText();
        const fixtureClipboard = clipboard as typeof clipboard & ClipboardFixture;
        fixtureClipboard.restoreFixtureText = async () => {
          if (!fixtureTexts.includes(await clipboard.readText())) return;
          if (previousText) await clipboard.writeText(previousText);
          else clipboard.clear();
        };
      },
      [value, "synthetic-second-clipboard-value", sentinel],
    );
    await copy.click();
    await expect(page.getByText("已复制密码。", { exact: true })).toBeVisible();
    await expect(masked).toHaveText("••••••••");
    await page.evaluate(() => {
      const input = document.createElement("input");
      input.setAttribute("aria-label", "隔离粘贴检查");
      document.body.prepend(input);
    });
    const paste = page.getByRole("textbox", { name: "隔离粘贴检查" });
    await paste.press(process.platform === "darwin" ? "Meta+V" : "Control+V");
    await expect(paste).toHaveValue(value);
    await paste.evaluate((input) => input.remove());
    const countdown = page.getByTestId("safe-clipboard-countdown");
    await expect(countdown).toBeVisible();
    await expect(countdown).toHaveText(/将在 (?:1\d|20) 秒后/, { timeout: 15_000 });
    await page.getByTestId("safe-account-row").filter({ hasText: "第二账号" }).click();
    await copy.click();
    await expect(countdown).toHaveText(/将在 (?:2\d|30) 秒后/);
    // The first 30-second deadline has now passed, while the second copy still has time left.
    await expect(countdown).toHaveText(/将在 [4-8] 秒后/, { timeout: 28_000 });
    expect(
      await app.evaluate(async ({ clipboard }) => (await clipboard.readText()) === "synthetic-second-clipboard-value"),
    ).toBe(true);
    await page.getByTestId("safe-account-row").filter({ hasText: "第三账号" }).click();
    await app.evaluate(({ clipboard }) => {
      const write = clipboard.writeText;
      clipboard.writeText = (...args) => {
        clipboard.writeText = write;
        throw new Error(`Synthetic clipboard refused ${args.length} arguments`);
      };
    });
    await copy.click();
    await expect(page.getByText("剪贴板访问被拒绝。可选择「显示密码」后手动复制。")).toBeVisible();
    await expect(masked).toHaveText("••••••••");
    await app.evaluate(async ({ clipboard }, text) => {
      await clipboard.writeText(text);
      const writeText = clipboard.writeText;
      const clear = clipboard.clear;
      const fixture = clipboard as typeof clipboard & ClipboardFixture;
      let writes = 0;
      clipboard.writeText = (...args) => {
        writes++;
        return writeText.call(clipboard, ...args);
      };
      clipboard.clear = (...args) => {
        writes++;
        clear.call(clipboard, ...args);
      };
      fixture.stopObservingWrites = () => {
        clipboard.writeText = writeText;
        clipboard.clear = clear;
        delete fixture.stopObservingWrites;
        return writes;
      };
    }, sentinel);
    const hasSentinel = () =>
      app.evaluate(async ({ clipboard }, text) => (await clipboard.readText()) === text, sentinel);
    await expect.poll(hasSentinel).toBe(true);
    let responseReady: boolean | undefined;
    const release = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<void>();
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().postDataJSON()?.capability !== "safe.accounts.reveal") return route.continue();
      const response = await route.fetch();
      try {
        responseReady = (await response.json()).ok === true;
        await release.promise;
        await route.fulfill({ response }).catch(() => undefined);
      } finally {
        await response.dispose();
        finished.resolve();
      }
    });
    try {
      await copy.click();
      await expect.poll(() => responseReady).toBe(true);
      const current = await call<{ instanceId: string; generation: number }>("safe.status");
      await call("safe.lock", { session: { instanceId: current.instanceId, generation: current.generation } });
      await expect(page.getByTestId("safe-locked")).toBeVisible();
      expect(await hasSentinel(), "锁定后、延迟回复放行前，剪贴板应保持原样").toBe(true);
    } finally {
      release.resolve();
    }
    await finished.promise;
    expect(
      await app.evaluate(({ clipboard }) => (clipboard as typeof clipboard & ClipboardFixture).stopObservingWrites!()),
    ).toBe(0);
    expect(await hasSentinel(), "延迟回复放行后，剪贴板应保持原样").toBe(true);
  } finally {
    await app
      .evaluate(async ({ clipboard }) => {
        const fixtureClipboard = clipboard as typeof clipboard & ClipboardFixture;
        fixtureClipboard.stopObservingWrites?.();
        await fixtureClipboard.restoreFixtureText?.();
        delete fixtureClipboard.restoreFixtureText;
      })
      .catch(() => undefined);
    await close();
  }
});

test("保险箱标签：多标签交集、账号命中、无标签及锁定清除", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await setup(page);
    const call = await desktopCall(page);
    const session = await call<{ instanceId: string; generation: number }>("safe.status");
    const a = await call<{ tagId: string }>("safe.tags.create", {
      session,
      expectedRevision: 0,
      name: shared,
      color: "blue",
    });
    const b = await call<{ tagId: string }>("safe.tags.create", {
      session,
      expectedRevision: 1,
      name: extra,
      color: "green",
    });
    await call("safe.entries.create", {
      session,
      expectedRevision: 2,
      name: "两个标签",
      url: "https://url-marker5c61.example.test",
      tagIds: [a.tagId, b.tagId],
      accounts: [
        { account: "同名账号" },
        { account: "同名账号", email: privateEmail, phone: "0012561", note: privateNote, password: secretWord },
      ],
    });
    await call("safe.entries.create", {
      session,
      expectedRevision: 3,
      name: "一个标签",
      tagIds: [a.tagId],
      accounts: [{ account: "一个" }],
    });
    await call("safe.entries.create", {
      session,
      expectedRevision: 4,
      name: "没有标签",
      accounts: [{ account: "无" }],
    });
    await page.getByRole("button", { name: "手动锁定" }).click();
    await unlock(page);

    const rows = page.getByTestId("safe-item");
    const filters = page.getByRole("group", { name: "筛选标签" });
    const search = page.getByPlaceholder("搜索名称、账号、标签或备注…");
    const unlabeled = filters.getByRole("button", { name: "无标签" });
    const all = filters.getByRole("button", { name: "全部" });
    const first = filters.getByRole("button", { name: shared, exact: true });
    const second = filters.getByRole("button", { name: extra, exact: true });
    await expect(rows).toHaveCount(3);
    await first.press("Enter");
    await expect(rows).toHaveCount(2);
    await second.press("Enter");
    await expect(rows).toHaveCount(1);
    const selectedAccount = page
      .getByTestId("safe-accounts")
      .locator('[data-testid="safe-account-row"][aria-pressed="true"]');
    for (const query of [privateEmail, privateNote, "0012561"]) {
      await search.fill(query);
      await expect(rows).toContainText("命中账号 · 2. 同名账号");
      await rows.press("Enter");
      await expect(selectedAccount).toContainText("2. 同名账号");
    }
    for (const query of [extra, "url-marker5c61", "两个标签"]) {
      await search.fill(query);
      await expect(rows).toHaveCount(1);
    }
    await search.fill(secretWord);
    await expect(rows).toHaveCount(0);
    await expect(page.getByTestId("secret-value")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "编辑账号", exact: true })).toHaveCount(0);
    await search.fill("");
    await unlabeled.press("Enter");
    await expect(unlabeled).toHaveAttribute("aria-pressed", "true");
    await expect(first).toHaveAttribute("aria-pressed", "false");
    await expect(second).toHaveAttribute("aria-pressed", "false");
    await expect(rows).toHaveText(/没有标签/);
    await unlabeled.press("Enter");
    await expect(all).toHaveAttribute("aria-pressed", "true");
    await expect(rows).toHaveCount(3);
    await unlabeled.press("Enter");
    await first.press("Enter");
    await expect(unlabeled).toHaveAttribute("aria-pressed", "false");
    await expect(rows).toHaveCount(2);
    await all.press("Enter");
    await expect(rows).toHaveCount(3);
    await second.press("Enter");
    await search.fill(privateNote);
    await rows.press("Enter");
    await page.getByRole("button", { name: "手动锁定" }).click();
    await expect(search).toHaveCount(0);
    await expect(filters).toHaveCount(0);
    await expect(selectedAccount).toHaveCount(0);
    await unlock(page);
    await expect(search).toHaveValue("");
    await expect(all).toHaveAttribute("aria-pressed", "true");
    await expect(rows).toHaveCount(3);
    await expect(selectedAccount).toHaveCount(0);

    let fetched: boolean | undefined;
    const release = Promise.withResolvers<void>();
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().postDataJSON()?.capability !== "safe.entries.summaryList") return route.continue();
      const response = await route.fetch();
      try {
        fetched = (await response.json()).ok === true;
        await release.promise;
        await route.fulfill({ response }).catch(() => undefined);
      } finally {
        await response.dispose();
      }
    });
    try {
      const tabs = page.getByTestId("workbench-tabs");
      await tabs.getByRole("tab", { name: "工作台", exact: true }).click();
      // A quick return can reuse the leaving pane before CrossfadeSwitch unmounts it.
      await expect(page.locator('[data-pane="safe"]')).toHaveCount(0);
      await tabs.getByRole("tab", { name: "保险箱", exact: true }).click();
      await expect.poll(() => fetched).toBe(true);
      await call("safe.lock");
      await expect(page.getByTestId("safe-locked")).toBeVisible();
    } finally {
      release.resolve();
      await page.unrouteAll({ behavior: "wait" });
    }
    await expect(filters).toHaveCount(0);
    await expect(rows).toHaveCount(0);
  } finally {
    await close();
  }
});

test("保险箱条目行：直接删除先确认，取消保留条目，确认后行高收起，锁定后明文清空", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await setup(page);
    const call = await desktopCall(page);
    const session = await call<{ instanceId: string; generation: number }>("safe.status");
    await call("safe.entries.create", {
      session,
      expectedRevision: 0,
      name: "待删除条目",
      accounts: [{ account: "唯一账号", password: secretWord }],
    });
    await page.getByRole("button", { name: "手动锁定" }).click();
    await unlock(page);
    const rows = page.getByTestId("safe-item");
    await expect(rows).toHaveCount(1);

    const remove = page.getByRole("button", { name: "删除 待删除条目" });
    await remove.press("Enter");
    const confirmation = page.getByTestId("safe-remove-confirmation");
    await expect(confirmation.getByRole("button", { name: "取消" })).toBeFocused();
    await confirmation.getByRole("button", { name: "取消" }).click();
    await expect(confirmation).toBeHidden();
    await expect(remove).toBeFocused();
    await expect(rows).toHaveCount(1);

    // 展开账号并显示明文后锁定：任何转场层里都不能残留明文。
    await rows.click();
    await page.getByTestId("safe-accounts").getByTestId("safe-account-row").first().click();
    await page.getByRole("button", { name: "显示密码", exact: true }).click();
    await expect(page.getByTestId("secret-value")).toHaveText(secretWord);
    await page.getByRole("button", { name: "手动锁定" }).click();
    await expect(page.getByTestId("safe-locked")).toBeVisible();
    await expect(page.getByText(secretWord)).toHaveCount(0);
    await expect(page.getByTestId("safe-item")).toHaveCount(0);

    await unlock(page);
    await page.getByRole("button", { name: "删除 待删除条目" }).click();
    await page.getByTestId("safe-remove-confirmation").getByRole("button", { name: "确认删除条目" }).click();
    await expect(rows).toHaveCount(0);
  } finally {
    await close();
  }
});

test("保险箱离场当帧清除明文，锁库回执前快返也无法复用会话", async () => verifyLeaveLock(false));
test("保险箱离场后另一客户端关闭锁定策略，快返收到同代跳过回执才恢复操作", async () => verifyLeaveLock(true));
test("A05 离场期间执行全局锁定，离场已锁时不重复写", async () => verifyLeaveLock(false, true));
test("A05 离场期间执行全局锁定，策略关闭后同代跳过才转手动锁", async () => verifyLeaveLock(true, true));

async function verifyLeaveLock(disableWhileLeaving: boolean, manual = false) {
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  const lockStarted = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const releaseManual = Promise.withResolvers<void>();
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await setup(page);
    const call = await desktopCall(page);
    const { instanceId, generation } = await call<{ instanceId: string; generation: number }>("safe.status");
    const session = { instanceId, generation };
    await call("safe.settings.update", { session, lockOnLeave: true });
    await call("safe.entries.create", {
      session,
      expectedRevision: 0,
      name: "离场验证条目",
      accounts: [{ account: "离场验证账号", password: secretWord, note: privateNote }],
    });
    await page.getByRole("button", { name: "手动锁定" }).click();
    await unlock(page);
    await page.getByTestId("safe-item").click();
    await page.getByTestId("safe-account-row").click();
    await page.getByRole("button", { name: "显示密码", exact: true }).click();
    await expect(page.getByTestId("secret-value")).toHaveText(secretWord);
    await expect(page.getByText(privateNote, { exact: true })).toBeVisible();

    const active = await call<{ instanceId: string; generation: number }>("safe.status");
    const current = { instanceId: active.instanceId, generation: active.generation };
    const locks: unknown[] = [];
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().method() === "POST") {
        const { capability, input } = route.request().postDataJSON();
        if (capability === "safe.lock") locks.push(input);
        if (capability === "safe.lock" && !input.reason && manual) await releaseManual.promise;
        if (capability === "safe.lock" && input.reason === "leave") {
          lockStarted.resolve();
          await release.promise;
        }
      }
      await route.continue();
    });
    const tabs = page.getByTestId("workbench-tabs");
    const home = tabs.getByRole("tab", { name: "工作台", exact: true });
    const safe = tabs.getByRole("tab", { name: "保险箱", exact: true });
    await safe.evaluate(
      (button, secrets) => {
        const observer = new MutationObserver(() => {
          // The workbench switches modules instantly. Sample the first home commit
          // before paint, while the original lock request is still blocked.
          if (!document.querySelector('.shell-page-surface > [data-pane="home"][data-layer="active"]')) return;
          observer.disconnect();
          const text = document.body.textContent ?? "";
          document.documentElement.dataset["safeExitRedacted"] = String(
            !document.querySelector('[data-pane="safe"]') && secrets.every((secret) => !text.includes(secret)),
          );
          (button as HTMLElement).click();
        });
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["data-layer"],
        });
      },
      [secretWord, privateNote],
    );
    await home.click();
    await lockStarted.promise;
    await expect(page.locator("html")).toHaveAttribute("data-safe-exit-redacted", "true");
    await expect(safe).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("safe-account-detail")).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: "正在锁定保险箱" })).toBeVisible();
    if (manual) await lockFromPalette(page);
    const leave = { session: current, reason: "leave" };
    expect(locks).toEqual([leave]);
    if (disableWhileLeaving) {
      await call("safe.settings.update", { session: current, lockOnLeave: false });
      expect(await call("safe.status")).toMatchObject({ ...current, locked: false, lockOnLeave: false });
      await expect(page.getByTestId("safe-unlocked")).toHaveCount(0);
    }
    release.resolve();
    if (disableWhileLeaving && !manual) {
      await expect(page.getByTestId("safe-new")).toBeEnabled();
      await page.getByTestId("safe-item").click();
      await page.getByTestId("safe-account-row").click();
      await expect(page.getByTestId("secret-value")).toHaveText("••••••••");
      expect(await call("safe.status")).toMatchObject({ ...current, locked: false });
    } else {
      if (disableWhileLeaving) {
        await expect.poll(() => locks).toEqual([leave, { session: current }]);
        await expect(page.getByTestId("safe-unlocked")).toHaveCount(0);
        await expect(page.getByRole("status").filter({ hasText: "正在锁定保险箱" })).toBeVisible();
        releaseManual.resolve();
      }
      await expect(page.getByTestId("safe-locked")).toBeVisible();
      expect(await call("safe.status")).toMatchObject({
        instanceId: current.instanceId,
        locked: true,
        generation: current.generation + 1,
      });
    }
    expect(locks).toEqual(manual && disableWhileLeaving ? [leave, { session: current }] : [leave]);
  } finally {
    release.resolve();
    releaseManual.resolve();
    await close();
  }
}

test("J14 初设、错误解锁与访问记录只使用隔离的演示库", async () => {
  test.setTimeout(75_000);
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "保险箱", exact: true }).first().click();
    const setupView = page.getByTestId("safe-setup");
    const password = setupView.getByLabel("主密码", { exact: true });
    const confirm = setupView.getByLabel("确认主密码");
    const submit = setupView.getByRole("button", { name: "创建保险箱" });
    await expect(setupView.getByRole("note")).toContainText("无法恢复");
    await password.fill("short");
    await password.press("Tab");
    await expect(password).toHaveAttribute("aria-invalid", "true");
    await password.fill(master);
    await confirm.fill(master + "-mismatch");
    await confirm.press("Tab");
    await expect(confirm).toHaveAccessibleDescription("两次输入的主密码不一致");
    await expect(submit).toBeDisabled();
    await confirm.fill(master);
    await expect(submit).toBeDisabled();
    await setupView.getByLabel("我已了解").check();
    await confirm.press("Enter");
    await expect(page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
    await page.getByRole("button", { name: "手动锁定" }).click();
    const unlockInput = page.getByTestId("safe-locked").getByLabel("主密码", { exact: true });
    await unlockInput.fill(master + "-wrong");
    await unlockInput.press("Enter");
    await expect(unlockInput).toHaveAccessibleDescription("主密码不正确", { timeout: 15_000 });
    await expect(unlockInput).toBeFocused();
    await expect(unlockInput).toHaveValue(master + "-wrong");
    await unlockInput.fill(master);
    await unlockInput.press("Enter");
    await expect(page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
    await page.getByRole("tab", { name: "访问记录", exact: true }).click();
    const audit = page.getByTestId("safe-audit");
    await expect(audit).toContainText("解锁失败");
    await expect(audit).toContainText("解锁成功");
    await expect(audit.locator("time").first()).toBeVisible();
    expect((await audit.textContent())?.includes(master)).toBe(false);
    await expect(page.getByTestId("safe-unlocked")).toHaveCount(0);
  } finally {
    await close();
  }
});

async function lockFromPalette(page: Page) {
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByTestId("command-palette");
  await palette.getByRole("combobox").fill("立即锁定保险箱");
  await page
    .getByRole("listbox", { name: "搜索结果" })
    .getByRole("option")
    .filter({ hasText: "立即锁定保险箱" })
    .click();
}

async function watchSafeReturn(page: Page) {
  const monitor = await page.evaluateHandle(() => {
    const selector = '[data-testid="safe-unlocked"]';
    let mounts = 0;
    const observer = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) mounts++;
    });
    observer.observe(document.body, { subtree: true, childList: true });
    return {
      stop() {
        observer.disconnect();
        return mounts;
      },
    };
  });
  const reads: string[] = [];
  const writes: unknown[] = [];
  page.on("request", (request) => {
    if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
    const { capability, input } = request.postDataJSON();
    if (capability === "safe.entries.summaryList" || capability === "safe.tags.list") reads.push(capability);
    if (capability === "safe.lock") writes.push(input);
  });
  return {
    writes,
    async check() {
      expect(await monitor.evaluate((tracker) => tracker.stop())).toBe(0);
      await monitor.dispose();
      expect(reads).toEqual([]);
    },
  };
}

test("A05 主页全局锁前读时快返，首帧不挂个人页且原代只写一次", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  const release = Promise.withResolvers<void>();
  try {
    await setup(page);
    const call = await desktopCall(page);
    const { instanceId, generation } = await call<{ instanceId: string; generation: number }>("safe.status");
    const session = { instanceId, generation };
    const tabs = page.getByTestId("workbench-tabs");
    await tabs.getByRole("tab", { name: "工作台", exact: true }).click();
    await expect(page.getByTestId("safe-module")).toHaveCount(0);
    expect(await call("safe.status")).toMatchObject({ ...session, locked: false, lockOnLeave: false });
    const watch = await watchSafeReturn(page);
    let reads = 0;
    let held = false;
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      if (request.method() !== "POST" || request.postDataJSON().capability !== "safe.status" || ++reads !== 1)
        return route.continue();
      const response = await route.fetch();
      held = true;
      await release.promise;
      await route.fulfill({ response });
    });
    await lockFromPalette(page);
    await expect.poll(() => held).toBe(true);
    expect(reads).toBe(1);
    await tabs.getByRole("tab", { name: "保险箱", exact: true }).click();
    await expect(page.getByTestId("safe-module").getByRole("status")).toContainText("正在锁定保险箱");
    expect(watch.writes).toEqual([]);
    release.resolve();
    await expect(page.getByTestId("safe-locked")).toBeVisible();
    expect(await call("safe.status")).toMatchObject({ instanceId, generation: generation + 1, locked: true });
    await watch.check();
    expect(watch.writes).toEqual([{ session }]);
  } finally {
    release.resolve();
    await close();
  }
});

test("A05 他端锁事件后回读失败，快返首帧无旧代个人页和目录请求", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await setup(page);
    const call = await desktopCall(page);
    const { instanceId, generation } = await call<{ instanceId: string; generation: number }>("safe.status");
    let blocked = true;
    let failures = 0;
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      if (blocked && request.method() === "POST" && request.postDataJSON().capability === "safe.status") {
        failures++;
        return route.abort("failed");
      }
      await route.continue();
    });
    const watch = await watchSafeReturn(page);
    expect(await call("safe.lock", { session: { instanceId, generation } })).toMatchObject({
      locked: true,
      generation: generation + 1,
    });
    const locked = page.getByTestId("safe-locked");
    const failed = page.getByRole("alert").filter({ hasText: "读取保险箱状态失败" });
    await expect(locked).toBeVisible();
    await expect(failed).toBeVisible();
    const tabs = page.getByTestId("workbench-tabs");
    await tabs.getByRole("tab", { name: "工作台", exact: true }).click();
    await expect(page.getByTestId("safe-module")).toHaveCount(0);
    const before = failures;
    expect(before).toBeGreaterThan(0);
    await tabs.getByRole("tab", { name: "保险箱", exact: true }).click();
    await expect.poll(() => failures).toBeGreaterThan(before);
    await expect(failed).toBeVisible();
    const password = locked.getByLabel("主密码", { exact: true });
    const submit = locked.getByRole("button", { name: "解锁保险箱" });
    await expect(password).toHaveValue("");
    await password.fill(master);
    await expect(submit).toBeDisabled();
    blocked = false;
    await page.getByRole("button", { name: "重新读取状态", exact: true }).click();
    await expect(submit).toBeEnabled();
    await expect(password).toHaveValue(master);
    expect(await call("safe.status")).toMatchObject({ instanceId, generation: generation + 1, locked: true });
    await watch.check();
    expect(watch.writes).toEqual([]);
    await password.press("Enter");
    await expect(page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
    expect(await call("safe.status")).toMatchObject({ instanceId, generation: generation + 2, locked: false });
  } finally {
    await close();
  }
});

test("A05 解锁已进入下一代时，迟到的全局锁定回执不再提示已锁", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  const release = Promise.withResolvers<void>();
  try {
    await setup(page);
    const call = await desktopCall(page);
    const { instanceId, generation } = await call<{ instanceId: string; generation: number }>("safe.status");
    let locks = 0;
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      if (request.method() !== "POST" || request.postDataJSON().capability !== "safe.lock") return route.continue();
      if (++locks !== 1) return route.continue();
      const response = await route.fetch();
      await release.promise;
      await route.fulfill({ response });
    });
    await lockFromPalette(page);
    await expect(page.getByTestId("safe-locked")).toBeVisible();
    expect(await call("safe.status")).toMatchObject({ instanceId, generation: generation + 1, locked: true });
    await unlock(page);
    const current = { instanceId, generation: generation + 2, locked: false };
    expect(await call("safe.status")).toMatchObject(current);
    const toast = page.locator("[data-sonner-toast]").filter({ hasText: "保险箱已锁定" });
    const finished = page.waitForEvent(
      "requestfinished",
      (request) =>
        request.url().endsWith("/api/v1/call") &&
        request.method() === "POST" &&
        request.postDataJSON().capability === "safe.lock",
    );
    release.resolve();
    await finished;
    await page.evaluate(
      () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    );
    await expect(toast).toHaveCount(0);
    await expect(page.getByTestId("safe-new")).toBeEnabled();
    expect(await call("safe.status")).toMatchObject(current);
    expect(locks).toBe(1);
    await lockFromPalette(page);
    await expect(toast).toBeVisible();
    await expect(page.getByTestId("safe-locked")).toBeVisible();
    expect(locks).toBe(2);
  } finally {
    release.resolve();
    await close();
  }
});

test("A05 手动锁回执丢失后才收到锁事件，快返再次发令只核对，追平后可另行锁定", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  const releaseEvent = Promise.withResolvers<void>();
  const releaseRead = Promise.withResolvers<void>();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    // Attach before the renderer opens its event stream. Keep later frames in sequence behind the real lock.
    let held: unknown;
    await page.routeWebSocket(/\/ws\/events(?:\?|$)/, (socket) => {
      socket.connectToServer().onMessage(async (message) => {
        const event = JSON.parse(String(message));
        if (event.type === "safe.locked") held ??= event.payload;
        if (held) await releaseEvent.promise;
        socket.send(message);
      });
    });
    await page.reload();
    await setup(page);
    const call = await desktopCall(page);
    const { instanceId, generation } = await call<{ instanceId: string; generation: number }>("safe.status");
    const session = { instanceId, generation };
    const next = { instanceId, generation: generation + 1 };
    const locked = page.getByTestId("safe-locked");
    const password = locked.getByLabel("主密码", { exact: true });
    const submit = locked.getByRole("button", { name: "解锁保险箱" });
    const failed = page.getByRole("alert").filter({ hasText: "读取保险箱状态失败" });
    const watch = await watchSafeReturn(page);
    let phase: "fail" | "verify" | "normal" = "fail";
    let receipt: unknown;
    let failures = 0;
    let unlocks = 0;
    const checks: unknown[] = [];
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const { capability } = route.request().postDataJSON();
      if (capability === "safe.unlock") unlocks++;
      if (capability === "safe.lock" && phase === "fail") {
        const response = await route.fetch();
        receipt = (await response.json()).data;
        await response.dispose();
        return route.abort("failed");
      }
      if (capability === "safe.status" && phase === "fail") {
        failures++;
        return route.abort("failed");
      }
      if (capability === "safe.status" && phase === "verify") {
        const response = await route.fetch();
        checks.push((await response.json()).data);
        await releaseRead.promise;
        return route.fulfill({ response });
      }
      await route.continue();
    });
    await lockFromPalette(page);
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "锁定结果尚未确认" })).toBeVisible();
    expect(receipt).toMatchObject({ locked: true, generation: next.generation });
    await expect.poll(() => held).toMatchObject({ ...next, reason: "manual" });
    await expect(failed).toBeVisible();
    await expect(locked).toHaveCount(0);
    releaseEvent.resolve();
    await expect(password).toHaveValue("");
    const tabs = page.getByTestId("workbench-tabs");
    await tabs.getByRole("tab", { name: "工作台", exact: true }).click();
    await expect(page.getByTestId("safe-module")).toHaveCount(0);
    const before = failures;
    await tabs.getByRole("tab", { name: "保险箱", exact: true }).click();
    await expect.poll(() => failures).toBeGreaterThan(before);
    await expect(failed).toBeVisible();
    await expect(password).toHaveValue("");
    await password.fill(master);
    await expect(submit).toBeDisabled();
    await password.press("Enter");
    expect(watch.writes).toEqual([{ session }]);

    phase = "verify";
    await lockFromPalette(page);
    await expect.poll(() => checks).toMatchObject([{ ...next, locked: true }]);
    await expect(locked).toHaveCount(0);
    releaseRead.resolve();
    await expect(password).toHaveValue("");
    await password.fill(master);
    await expect(submit).toBeEnabled();
    expect(await call("safe.status")).toMatchObject({ ...next, locked: true });
    expect(checks).toHaveLength(1);
    expect(watch.writes).toEqual([{ session }]);
    expect(unlocks).toBe(0);

    phase = "normal";
    await lockFromPalette(page);
    await expect(password).toHaveValue("");
    await expect.poll(() => watch.writes).toEqual([{ session }, { session: next }]);
    await expect
      .poll(() => call("safe.status"))
      .toMatchObject({ instanceId, generation: generation + 2, locked: true });
    await watch.check();
  } finally {
    releaseEvent.resolve();
    releaseRead.resolve();
    await close();
  }
});

test("A05 工作台锁写已送达但回执丢失，再次发令只读新代状态", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await setup(page);
    const call = await desktopCall(page);
    const { instanceId, generation } = await call<{ instanceId: string; generation: number }>("safe.status");
    await page.getByTestId("workbench-tabs").getByRole("tab", { name: "工作台", exact: true }).click();
    await expect(page.getByTestId("safe-module")).toHaveCount(0);
    let writes = 0;
    let receipt: unknown;
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      if (request.method() !== "POST" || request.postDataJSON().capability !== "safe.lock") return route.continue();
      writes++;
      const response = await route.fetch();
      receipt = (await response.json()).data;
      await response.dispose();
      return route.abort("failed");
    });
    await lockFromPalette(page);
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "锁定结果尚未确认" })).toBeVisible();
    const locked = { instanceId, generation: generation + 1, locked: true };
    expect(receipt).toMatchObject({ locked: true, generation: locked.generation });
    expect(await call("safe.status")).toMatchObject(locked);
    const read = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v1/call") &&
        response.request().method() === "POST" &&
        response.request().postDataJSON().capability === "safe.status",
    );
    await lockFromPalette(page);
    expect((await (await read).json()).data).toMatchObject(locked);
    await page.getByRole("button", { name: "保险箱", exact: true }).first().click();
    await expect(page.getByTestId("safe-locked")).toBeVisible();
    expect(await call("safe.status")).toMatchObject(locked);
    expect(writes).toBe(1);
    await unlock(page);
  } finally {
    await close();
  }
});

test("A05 锁写送达前断流，同代已锁只读恢复空表单，初设和解锁仍可提交", async () => {
  test.setTimeout(90_000);
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "保险箱", exact: true }).first().click();
    const call = await desktopCall(page);
    let interrupt = false;
    let offline = false;
    let locks = 0;
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const { capability } = route.request().postDataJSON();
      if (capability === "safe.lock") {
        locks++;
        if (interrupt) {
          offline = true;
          return route.abort("failed");
        }
      }
      if (offline && capability === "safe.status") return route.abort("failed");
      await route.continue();
    });
    for (const initialized of [false, true]) {
      if (initialized) await page.getByRole("button", { name: "手动锁定" }).click();
      const view = page.getByTestId(initialized ? "safe-locked" : "safe-setup");
      const password = view.getByLabel("主密码", { exact: true });
      const confirm = view.getByLabel("确认主密码");
      const understood = view.getByLabel("我已了解");
      const submit = view.getByRole("button", { name: initialized ? "解锁保险箱" : "创建保险箱" });
      const fill = async () => {
        await password.fill(master);
        if (!initialized) {
          await confirm.fill(master);
          await understood.check();
        }
        await expect(submit).toBeEnabled();
      };
      await fill();
      const before = await call<{ instanceId: string; generation: number }>("safe.status");
      const expectedLocks = locks + 1;
      interrupt = true;
      await lockFromPalette(page);
      await expect(page.getByRole("alert").filter({ hasText: "读取保险箱状态失败" })).toBeVisible();
      await expect(view).toHaveCount(0);
      offline = false;
      await page.getByRole("button", { name: "重新读取状态", exact: true }).click();
      await expect(password).toHaveValue("");
      if (!initialized) {
        await expect(confirm).toHaveValue("");
        await expect(understood).not.toBeChecked();
      }
      await expect(submit).toBeDisabled();
      expect(await call("safe.status")).toMatchObject({
        instanceId: before.instanceId,
        generation: before.generation,
        initialized,
        locked: true,
      });
      await fill();
      await (initialized ? password : confirm).press("Enter");
      await expect(page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
      expect(await call("safe.status")).toMatchObject({
        instanceId: before.instanceId,
        generation: before.generation + 1,
        initialized: true,
        locked: false,
      });
      expect(locks).toBe(expectedLocks);
      interrupt = false;
    }
  } finally {
    await close();
  }
});

test("A05 全局锁定先清空初设与解锁表单，状态回补失败只重读", async () => {
  test.setTimeout(90_000);
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  const setupRead = Promise.withResolvers<void>();
  const unlockRead = Promise.withResolvers<void>();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "保险箱", exact: true }).first().click();
    const setupView = page.getByTestId("safe-setup");
    const first = setupView.getByLabel("主密码", { exact: true });
    const confirm = setupView.getByLabel("确认主密码");
    const understood = setupView.getByLabel("我已了解");
    const create = setupView.getByRole("button", { name: "创建保险箱" });
    const fill = async () => {
      await first.fill(master);
      await confirm.fill(master);
      await understood.check();
    };
    await fill();
    await expect(create).toBeEnabled();
    const call = await desktopCall(page);
    const initial = await call<{ instanceId: string; generation: number }>("safe.status");
    const writes: string[] = [];
    let phase: "setup" | "backfill" | "normal" | "unlock" = "setup";
    let waiting = false;
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const { capability } = route.request().postDataJSON();
      if (["safe.lock", "safe.setup", "safe.unlock"].includes(capability)) writes.push(capability);
      if (capability === "safe.lock" && phase === "setup") phase = "backfill";
      if (capability === "safe.status") {
        if (phase === "backfill") return route.abort("failed");
        if (phase === "setup") {
          waiting = true;
          await setupRead.promise;
        } else if (phase === "unlock") {
          waiting = true;
          await unlockRead.promise;
          return route.abort("failed");
        }
      }
      await route.continue();
    });
    await lockFromPalette(page);
    await expect.poll(() => waiting).toBe(true);
    await expect(setupView).toHaveCount(0);
    expect(writes).toEqual([]);
    setupRead.resolve();
    await expect(page.getByRole("alert").filter({ hasText: "读取保险箱状态失败" })).toBeVisible();
    await expect(first).toHaveValue("");
    await expect(confirm).toHaveValue("");
    await expect(understood).not.toBeChecked();
    expect(await call("safe.status")).toMatchObject({
      instanceId: initial.instanceId,
      generation: initial.generation + 1,
      initialized: false,
      locked: true,
    });
    await fill();
    await expect(create).toBeDisabled();
    await confirm.press("Enter");
    phase = "normal";
    await page.getByRole("button", { name: "重新读取状态", exact: true }).click();
    await expect(create).toBeEnabled();
    await expect(confirm).toHaveValue(master);
    expect(writes).toEqual(["safe.lock"]);
    await create.click();
    await expect(page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
    await page.getByRole("button", { name: "手动锁定" }).click();
    const locked = page.getByTestId("safe-locked");
    const password = locked.getByLabel("主密码", { exact: true });
    await password.fill(master);
    await expect(locked.getByRole("button", { name: "解锁保险箱" })).toBeEnabled();
    waiting = false;
    phase = "unlock";
    await lockFromPalette(page);
    await expect.poll(() => waiting).toBe(true);
    await expect(locked).toHaveCount(0);
    unlockRead.resolve();
    await expect(password).toHaveValue("");
    await expect(locked.getByRole("button", { name: "解锁保险箱" })).toBeDisabled();
    expect(writes).toEqual(["safe.lock", "safe.setup", "safe.lock"]);
    phase = "normal";
    await unlock(page);
  } finally {
    setupRead.resolve();
    unlockRead.resolve();
    await close();
  }
});

test("保险箱改密校验与回读，在工作台使用全局命令锁定", async () => {
  test.setTimeout(90_000);
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await setup(page);
    const call = await desktopCall(page);
    const next = "Synthetic-passphrase-94";
    await page.getByTestId("safe-open-settings").click();
    const settings = page.getByTestId("safe-settings");
    const current = settings.getByLabel("当前主密码", { exact: true });
    const first = settings.getByLabel("新主密码", { exact: true });
    const confirm = settings.getByLabel("确认新主密码", { exact: true });
    const submit = settings.getByRole("button", { name: "修改主密码" });
    await current.fill(master);
    await first.fill("lowercaseonly");
    await confirm.fill("lowercaseonly");
    await expect(first).toHaveAccessibleDescription(/强度不足/);
    await expect(submit).toBeDisabled();
    await first.fill(next);
    await expect(confirm).toHaveAccessibleDescription("两次输入的新主密码不一致");
    await expect(submit).toBeDisabled();
    await confirm.fill(next);
    await submit.click();
    await expect(settings.getByText("主密码已修改")).toBeVisible({ timeout: 15_000 });
    for (const field of [current, first, confirm]) await expect(field).toHaveValue("");
    const tabs = page.getByTestId("workbench-tabs");
    await tabs.getByRole("tab", { name: "工作台", exact: true }).click();
    await expect(settings).toHaveCount(0);
    expect(await call("safe.status")).toMatchObject({ locked: false });
    await lockFromPalette(page);
    await expect.poll(() => call("safe.status")).toMatchObject({ locked: true });
    await page.getByRole("button", { name: "保险箱", exact: true }).first().click();
    const unlockInput = page.getByTestId("safe-locked").getByLabel("主密码", { exact: true });
    const { instanceId, generation } = await call<{ instanceId: string; generation: number }>("safe.status");
    await unlockInput.fill(next);
    const unlockButton = page.getByRole("button", { name: "解锁保险箱" });
    await expect(unlockButton).toBeEnabled();
    await lockFromPalette(page);
    await expect
      .poll(() => call("safe.status"))
      .toMatchObject({ locked: true, instanceId, generation: generation + 1 });
    await expect(unlockInput).toHaveValue("");
    await expect(unlockButton).toBeDisabled();
    await unlockInput.fill(master);
    await unlockInput.press("Enter");
    await expect(unlockInput).toHaveAccessibleDescription("主密码不正确", { timeout: 15_000 });
    await expect(unlockInput).toHaveValue(master);
    await unlockInput.fill(next);
    await unlockInput.press("Enter");
    await expect(page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
  } finally {
    await close();
  }
});

test("J14 追加移除、网址校验、第二账号三种密码处理与相邻账号选择", async () => {
  test.setTimeout(90_000);
  const { page, close } = await openApp({}, withPluginChoices({ safe: true }));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setup(page);
    await page.getByTestId("safe-new").click();
    const editor = page.getByTestId("safe-item-dialog");
    const save = editor.getByTestId("safe-save");
    const usernames = editor.getByLabel("账号（必填）");
    const append = editor.getByRole("button", { name: "再添加一个账号" });
    const url = editor.getByLabel("网址");
    const accounts = page.getByTestId("safe-account-row");
    const detail = page.getByTestId("safe-account-detail");
    const secret = detail.getByTestId("secret-value");
    const edit = detail.getByRole("button", { name: "编辑账号", exact: true });
    const hide = detail.getByRole("button", { name: "隐藏密码", exact: true });
    const checkValue = async (expected: string) => {
      await detail.getByRole("button", { name: "显示密码", exact: true }).click();
      await expect.poll(async () => (await secret.textContent()) === expected).toBe(true);
      await hide.click();
    };
    const saved = async () => {
      await save.click();
      await expect(editor).toBeHidden();
    };
    const names = ["陈舟 · 排版", "林可 · 校对", "张三 · 交付"];
    const fixture = (position: number) => "fixture-only-safe-" + position;
    await expect(editor).toHaveCSS("width", "590px");
    await editor.getByLabel("名称（必填）").fill("地图印刷");
    await url.fill("ftp://invalid.example.test");
    await usernames.fill(names[0]!);
    await editor.getByLabel("密码", { exact: true }).fill(fixture(0));
    await save.click();
    await expect(url).toBeFocused();
    await expect(url).toHaveAttribute("aria-invalid", "true");
    await url.fill("print.example.test");
    await append.click();
    await expect(usernames.last()).toBeFocused();
    await editor.getByRole("button", { name: "移除此账号 · 第 2 个" }).click();
    await expect(usernames).toHaveCount(1);
    await expect(usernames).toBeFocused();
    await expect(editor.getByRole("button", { name: /移除此账号/ })).toHaveCount(0);
    await append.click();
    await usernames.last().fill(names[1]!);
    await editor.getByLabel("密码", { exact: true }).last().fill(fixture(1));
    await editor.getByLabel("备注").last().fill("旧码头校样");
    await editor.getByLabel("邮箱").last().fill("invalid");
    await save.click();
    await expect(editor.getByLabel("邮箱").last()).toBeFocused();
    await editor.getByLabel("邮箱").last().fill("proof@example.test");
    await saved();
    await expect(accounts).toHaveCount(2);
    await expect(page.getByTestId("safe-item")).toHaveCSS("padding", "10px");
    await expect(accounts.first()).toHaveCSS("padding", "9px");
    await expect(accounts.first()).toHaveCSS("column-gap", "9px");
    await page.getByRole("button", { name: "新增账号", exact: true }).click();
    await expect(editor).toHaveCSS("width", "540px");
    await usernames.fill(names[2]!);
    await editor.getByLabel("密码", { exact: true }).fill(fixture(2));
    await saved();
    await expect(accounts.nth(2)).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "编辑条目", exact: true }).click();
    await expect(usernames).toHaveCount(0);
    await url.fill("print.example.test/proof");
    await saved();
    await expect(page.getByTestId("safe-accounts")).toContainText("https://print.example.test/proof");
    await checkValue(fixture(2));

    await accounts.nth(1).press("Enter");
    await expect(accounts.nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("safe-account-swipe-row").nth(1).locator(".hu-swipe-row-scroller")).toHaveCSS(
      "scroll-snap-type",
      "x mandatory",
    );
    await expect(page.getByTestId("safe-account-swipe-row").nth(1).locator(".hu-swipe-row-face")).toHaveCSS(
      "box-shadow",
      /inset/,
    );
    await expect(accounts.nth(2)).toHaveAttribute("aria-pressed", "false");
    await expect(detail.getByRole("button", { name: "复制备注" })).toBeVisible();
    await edit.click();
    const replacement = editor.getByLabel("新密码", { exact: true });
    const clear = editor.getByRole("switch", { name: "清空密码" });
    await expect(replacement).toHaveValue("");
    await editor.getByLabel("备注").fill("旧码头校样 · 已核对");
    await saved();
    await expect(detail).toContainText("已核对");
    await checkValue(fixture(1));
    await edit.click();
    await editor.getByRole("button", { name: "生成随机密码" }).click();
    expect(await replacement.evaluate((input: HTMLInputElement) => /^[a-zA-Z0-9_-]{24}$/.test(input.value))).toBe(true);
    await editor.getByRole("button", { name: "显示密码", exact: true }).click();
    await expect(replacement).toHaveAttribute("type", "text");
    await editor.getByRole("button", { name: "隐藏密码", exact: true }).click();
    await expect(replacement).toHaveAttribute("type", "password");
    await clear.check();
    await expect(replacement).toBeDisabled();
    await clear.uncheck();
    await expect(replacement).toHaveValue("");
    await replacement.fill(fixture(3));
    await saved();
    await checkValue(fixture(3));
    await edit.click();
    await clear.check();
    await editor.getByRole("button", { name: "取消编辑" }).click();
    await editor.getByRole("button", { name: "放弃更改" }).click();
    await expect(editor).toBeHidden();
    await checkValue(fixture(3));
    await edit.click();
    await clear.check();
    await saved();
    await expect(secret).toHaveText("未设置");
    await expect(detail.getByRole("button", { name: /显示密码|复制密码/ })).toHaveCount(0);
    for (const index of [0, 2]) {
      await accounts.nth(index).click();
      await expect(detail.getByRole("heading", { name: names[index]!, exact: true })).toBeFocused();
      await checkValue(fixture(index));
    }

    await accounts.nth(1).click();
    await detail.getByRole("button", { name: "删除账号", exact: true }).click();
    const remove = page.getByTestId("safe-remove-confirmation");
    await expect(remove).toContainText(names[1]!);
    await remove.getByRole("button", { name: "确认删除账号" }).click();
    await expect(accounts).toHaveCount(2);
    await expect(accounts.last()).toHaveAttribute("aria-pressed", "true");
    await expect(detail.getByRole("heading", { name: names[2]!, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "手动锁定" }).click();
    await expect(detail).toHaveCount(0);
    await unlock(page);
    await page.getByTestId("safe-item").filter({ hasText: "地图印刷" }).click();
    await expect(accounts).toHaveCount(2);
    await accounts.last().click();
    await checkValue(fixture(2));
  } finally {
    await close();
  }
});
