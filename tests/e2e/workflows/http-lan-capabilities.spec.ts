import { chromium, expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import path from "node:path";
import {
  webKeyLink,
  type AccessKeyCreateResult,
  type PublicHostStatus,
} from "../../../packages/contracts/src/public-host.js";
import { fillDate } from "../helpers/date-fields.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { browserBinary, sshSetting, sshSidebar } from "../ssh/workbench.js";

const noteName = "LAN 联验.md";
const password = "synthetic LAN safe passphrase";
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

test.use({ trace: "off", screenshot: "off", video: "off" });

function moduleButton(page: Page, name: string) {
  return page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name, exact: true });
}

async function openVaultSettings(page: Page) {
  await page.getByRole("button", { name: "设置", exact: true }).first().click();
  await page.getByTestId("settings-nav-vault").click();
  await expect(page.getByTestId("svault-copy")).toBeVisible();
}

test("非安全上下文的 UUID 与复制", async () => {
  test.setTimeout(120_000);
  const bind = Object.values(networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .find(
      ({ family, internal, address }) => family === "IPv4" && !internal && !address.startsWith("169.254."),
    )?.address;
  if (!bind) throw new Error("联验需要本机有非回环 IPv4 网卡");
  if (!browserBinary) throw new Error("联验需要 Playwright Chromium 或 Microsoft Edge");
  const desktop = await openApp(
    {},
    withPluginChoices({ ledger: true, safe: true, ssh: true }, (vault) => {
      writeFileSync(path.join(vault, noteName), "# LAN 笔记\n\n原始正文。\n");
    }),
  );
  try {
    await engineReady(desktop.page);
    await moduleButton(desktop.page, "保险箱").click();
    await expect(desktop.page.getByTestId("safe-setup")).toBeVisible();
    await desktop.page.getByLabel("主密码", { exact: true }).fill(password);
    await desktop.page.getByLabel("确认主密码").fill(password);
    await desktop.page.getByLabel("我已了解").check();
    await desktop.page.getByRole("button", { name: "创建保险箱" }).click();
    await expect(desktop.page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
    await desktop.page.getByRole("button", { name: "手动锁定" }).click();
    await expect(desktop.page.getByTestId("safe-locked")).toBeVisible();

    const status = await call<PublicHostStatus>(desktop.page, "host.configure", { enabled: true, bind, port: 0 });
    expect(status.state).toBe("running");
    if (status.state !== "running") throw new Error("公开 Host 未启动");
    const origin = `http://${bind}:${status.port}`;
    expect(status.addresses.map(({ url }) => new URL(url).origin)).toContain(origin);

    await openVaultSettings(desktop.page);
    const vaultId = (await desktop.page.getByTestId("svault-id").innerText()).trim();
    await desktop.page.getByTestId("svault-copy").getByRole("button").click();
    await expect(desktop.page.getByTestId("svault-copy").getByRole("status")).toContainText("已复制");

    const anonymous = await desktop.page.request.get(`${origin}/api/v1/capabilities?view=names`);
    try {
      expect(anonymous.status()).toBe(401);
    } finally {
      await anonymous.dispose();
    }
    const key = await call<AccessKeyCreateResult>(desktop.page, "access.keys.create", {
      name: "LAN 联验",
      purpose: "web",
    });
    const link = webKeyLink(status, key.token);
    if (!link || new URL(link).origin !== origin) throw new Error("Web Key 链接没有使用测试 LAN 来源");

    const browser = await chromium.launch({ executablePath: browserBinary, headless: true });
    try {
      const web = await browser.newPage({ viewport: { width: 1440, height: 960 } });
      try {
        await web.goto(link);
      } catch {
        throw new Error("无法打开 LAN Web Key 链接");
      }
      await expect(moduleButton(web, "任务")).toBeVisible({ timeout: 20_000 });
      expect(
        await web.evaluate(() => ({
          origin: location.origin,
          hash: location.hash,
          secure: isSecureContext,
          randomUUID: typeof crypto.randomUUID,
          getRandomValues: typeof crypto.getRandomValues,
          clipboard: typeof navigator.clipboard,
          nativeHost: typeof window.huhuHost,
        })),
      ).toEqual({
        origin,
        hash: "",
        secure: false,
        randomUUID: "undefined",
        getRandomValues: "function",
        clipboard: "undefined",
        nativeHost: "undefined",
      });

      await test.step("使用浏览器会话发现当前可用的业务能力", async () => {
        const response = await web.request.get(`${origin}/api/v1/capabilities?view=names`);
        try {
          expect(response.ok()).toBe(true);
          const names = ((await response.json()) as { name: string }[]).map(({ name }) => name);
          expect(names).toEqual(expect.arrayContaining(["notes.attach", "tasks.create", "safe.unlock", "host.status"]));
          expect(names).not.toContain("host.configure");
          expect(names).not.toContain("ssh.quickConnections.start");
        } finally {
          await response.dispose();
        }
      });

      await test.step("复制回退自动选择 Vault ID", async () => {
        await openVaultSettings(web);
        await web.getByTestId("svault-copy").getByRole("button").click();
        const dialog = web.getByRole("dialog", { name: "手动复制" });
        const field = dialog.getByRole("textbox", { name: "待复制文本" });
        await expect(dialog).toContainText("当前页面无法访问剪贴板");
        await expect(field).toHaveValue(vaultId);
        await expect(field).toBeFocused();
        expect(
          await field.evaluate((element: HTMLTextAreaElement) => [element.selectionStart, element.selectionEnd]),
        ).toEqual([0, vaultId.length]);
        await expect(web.getByTestId("svault-copy").locator(".hu-copy-feedback")).not.toHaveAttribute(
          "data-status",
          "success",
        );
        await field.press("Escape");
        await expect(dialog).toBeHidden();
      });

      await test.step("Notes 中文编辑和附件写到同一个 Vault", async () => {
        await moduleButton(web, "知识库").click();
        await web.getByTestId("notes-section-all").click();
        await treeItem(web, noteName).click();
        const editor = web.getByTestId("markdown-editor").locator(".ProseMirror").first();
        await expect(editor).toContainText("原始正文。");
        await editor.press("Control+End");
        await web.keyboard.insertText("普通局域网写入的中文。");
        await editor.evaluate((element, base64) => {
          const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
          const data = new DataTransfer();
          data.items.add(new File([bytes], "lan.png", { type: "image/png" }));
          element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
        }, png);
        const file = path.join(desktop.vault, noteName);
        await expect.poll(() => readFileSync(file, "utf8")).toContain("普通局域网写入的中文。");
        await expect.poll(() => readFileSync(file, "utf8")).toContain("attachments/lan.png");
        expect(readFileSync(path.join(desktop.vault, "attachments", "lan.png"))).toEqual(Buffer.from(png, "base64"));
        await expect
          .poll(() =>
            editor
              .locator("img")
              .first()
              .evaluate((image: HTMLImageElement) => image.naturalWidth),
          )
          .toBeGreaterThan(0);
      });

      await test.step("创建和修改任务后桌面能读到新标题", async () => {
        await moduleButton(web, "任务").click();
        const quick = web.getByTestId("task-quick-title");
        await quick.fill("HTTP 创建的任务");
        await quick.press("Enter");
        const row = web.getByTestId("task-row").filter({ hasText: "HTTP 创建的任务" });
        const id = await row.getAttribute("data-task-id");
        await row.getByTestId("task-open").click();
        const detail = web.getByRole("region", { name: "任务详情 HTTP 创建的任务" });
        const form = detail.getByTestId("task-detail-editor");
        await form.getByRole("textbox", { name: "任务名称" }).fill("HTTP 修改后的任务");
        await form.getByRole("textbox", { name: "任务名称" }).blur();
        await expect(web.getByTestId("task-save-state")).toHaveText("已保存");
        await expect(web.getByTestId("detail-title")).toHaveValue("HTTP 修改后的任务");
        await expect
          .poll(() => call<{ title: string }>(desktop.page, "tasks.read", { id }))
          .toMatchObject({ title: "HTTP 修改后的任务" });
      });

      await test.step("通过 LAN 会话解锁服务端保险箱", async () => {
        await moduleButton(web, "保险箱").click();
        await expect(web.getByTestId("safe-locked")).toBeVisible();
        await web.getByLabel("主密码", { exact: true }).fill(password);
        await web.getByRole("button", { name: "解锁保险箱", exact: true }).click();
        await expect(web.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
      });

      await test.step("固定收支规则以 UUID v4 写入服务端", async () => {
        await moduleButton(web, "账本").click();
        const ledger = web.getByTestId("ledger-module");
        await ledger.getByRole("button", { name: "创建第一个账本" }).click();
        const book = web.getByRole("dialog", { name: "新建账本" });
        await book.getByLabel("账本名称").fill("LAN 账本");
        await book.getByLabel("首个资金账户").fill("银行");
        await book.getByRole("button", { name: "创建账本", exact: true }).click();
        await expect(book).toBeHidden();
        const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop.page, "ledger.books.list", {});
        const { businessDate } = await call<{ businessDate: string }>(desktop.page, "ledger.accounts.list", { bookId });
        const next = new Date(Date.parse(businessDate) + 86_400_000).toISOString().slice(0, 10);
        await web.getByTestId("ledger-nav-recurring").click();
        await ledger.getByRole("button", { name: "新建固定收支" }).click();
        const recurring = web.getByRole("dialog", { name: "新建固定收支" });
        await recurring.getByLabel("固定收支名称").fill("LAN 固定支出");
        await recurring.getByLabel("金额", { exact: true }).fill("75");
        await fillDate(recurring.getByRole("group", { name: "起始业务日", exact: true }), next);
        await recurring.getByRole("button", { name: "创建暂停计划" }).click();
        const row = ledger.getByTestId("ledger-recurring-row");
        await expect(row).toContainText("LAN 固定支出");
        await row.hover();
        const [resumed] = await Promise.all([
          web.waitForResponse(
            (response) =>
              new URL(response.url()).pathname === "/api/v1/call" &&
              response.request().postDataJSON()?.capability === "automations.plans.resume",
          ),
          row.getByRole("button", { name: "启用计划" }).click(),
        ]);
        const receipt = await resumed.json();
        expect(receipt, receipt.error?.message).toMatchObject({ ok: true, data: { outcome: "completed" } });
        await expect(row).toContainText("已启用");
        const { rows } = await call<{
          rows: { rule: { id: string; title: string }; plan: { intent: string } | null }[];
        }>(desktop.page, "ledger.recurring.list", { bookId });
        const saved = rows.find(({ rule }) => rule.title === "LAN 固定支出");
        expect(saved?.rule.id).toMatch(uuidV4);
        expect(saved?.plan?.intent).toBe("enabled");
      });

      await test.step("保存 SSH 高亮并解释快速连接的授权限制", async () => {
        await moduleButton(web, "远程连接").click();
        await sshSetting(web, "设备与连接");
        const settings = web.getByTestId("ssh-settings");
        await settings.getByPlaceholder("搜索 SSH 设置").fill("终端关键词高亮");
        await settings.getByRole("button", { name: "添加高亮规则" }).click();
        await settings
          .getByRole("group", { name: "规则 1", exact: true })
          .getByLabel("规则内容")
          .fill("LAN-highlighting");
        await settings.getByRole("button", { name: "保存设置", exact: true }).click();
        const rules = await web.evaluate(() => {
          const value = localStorage.getItem("huhu.ssh.device-preferences.v1");
          return value
            ? (JSON.parse(value) as { terminalHighlightRules: { id: string; pattern: string }[] })
                .terminalHighlightRules
            : [];
        });
        expect(rules).toEqual([
          expect.objectContaining({ id: expect.stringMatching(uuidV4), pattern: "LAN-highlighting" }),
        ]);

        await (await sshSidebar(web)).getByRole("button", { name: "快速连接" }).click();
        const quick = web.getByRole("dialog", { name: "快速连接" });
        await expect(quick.getByRole("status")).toContainText("当前连接无权临时连接");
        await expect(quick.getByRole("button", { name: "连接", exact: true })).toBeDisabled();
      });
    } finally {
      await browser.close();
      await call(desktop.page, "access.keys.revoke", { id: key.id });
    }
  } finally {
    await desktop.close();
  }
});
