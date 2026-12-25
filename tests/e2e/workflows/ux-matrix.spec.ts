import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  PlanDetailSchema,
  PlanListPageSchema,
} from "../../../packages/contracts/src/index.js";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { calendarTrigger, dateSegment, expectDate, expectTime, fillDate, fillTime } from "../helpers/date-fields.js";
import { openApp, rmTree, stubSystemTrash, withPluginChoices } from "../helpers/launch.js";
import { candidateHostHc } from "../helpers/candidate-package.js";
import { openNoteProperties, treeItem, treeMenu } from "../helpers/tree.js";
import { sshSidebar, sshTool } from "../ssh/workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const candidate = process.env["HUHU_U09_DESKTOP_APP"];
test.skip(process.platform !== "linux" || !candidate, "U09 由 Lead 在同一 Linux 桌面开发构建上运行");
test.setTimeout(120_000);

const modes = ["light", "dark"] as const;
const windows = [
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
] as const;
const scales = [1, 1.25, 1.5] as const;
const minDesktopWidth = 820;
const matrix = modes.flatMap((mode) => [
  ...windows.flatMap(({ width, height }) => scales.map((dpr) => ({ mode, width, height, dpr, textScale: 1 }))),
  { mode, width: minDesktopWidth, height: 600, dpr: 1, textScale: 1 },
  { mode, width: 1280, height: 800, dpr: 1, textScale: 2 },
  { mode, width: minDesktopWidth, height: 600, dpr: 1, textScale: 2 },
]);

type MatrixCell = (typeof matrix)[number];
type Desktop = Awaited<ReturnType<typeof openApp>>;
type TabStop = Locator | { backwards: Locator };
type Checkpoint = (id: string, surface: Locator, ...actions: TabStop[]) => Promise<void>;

const note = "候选属性.md";
const plain = "候选普通正文.md";
const disposable = "候选删除.md";
const recordTitle = "核对候选清单";
const shell = (page: Page) => page.locator('[data-region="content"]');
const area = (page: Page) => page.getByRole("navigation", { name: "功能图标栏" });

function seedNotes(vault: string) {
  writeFileSync(path.join(vault, note), "---\ntags: [矩阵标签]\nstatus: 待核对\n---\n\n属性样本 #正文标签\n");
  writeFileSync(path.join(vault, plain), "未标记的内容 #正文标签\n");
  writeFileSync(path.join(vault, disposable), "系统删除夹具\n");
}

async function enter(page: Page, name: string) {
  if (await area(page).isVisible()) {
    await area(page).getByRole("button", { name, exact: true }).click();
    return;
  }
  await page.getByTestId("workbench-nav-button").click();
  const drawer = page.getByTestId("workbench-drawer");
  await drawer.getByRole("button", { name, exact: true }).click();
  await expect(drawer).toBeHidden();
}

async function applyRendererMetrics(page: Page, cell: MatrixCell) {
  const { width, height, dpr, mode, textScale } = cell;

  // The native window supplies the title-bar geometry. CDP adds the requested renderer DPR.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile: false });
  if (textScale === 2) {
    // Use Huhu's typography scale while holding the viewport and DPR fixed.
    await page.addStyleTag({ content: ":root { --font-size: 28px !important; }" });
  }
  await expect(page.locator("html")).toHaveAttribute("data-theme", "claude");
  await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
  const metrics = () =>
    page.evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
      dpr: devicePixelRatio,
      fontSize: getComputedStyle(document.body).fontSize,
    }));
  await expect.poll(metrics).toEqual({ width, height, dpr, fontSize: `${14 * textScale}px` });
  return metrics();
}

async function configureMatrix({ app, page }: Desktop, info: TestInfo, cell: MatrixCell) {
  await engineReady(page);
  await call(page, "settings.update", {
    patch: {
      appearance: { theme: "claude", mode: cell.mode, fontSize: 14, motion: "reduced", density: "default" },
      dateTime: { zone: "Asia/Taipei" },
    },
  });
  await page.reload();
  await engineReady(page);
  const window = await app.browserWindow(page);
  await window.evaluate((native, { width, height }) => native.setContentSize(width, height), cell);
  await expect.poll(() => window.evaluate((native) => native.getContentSize())).toEqual([cell.width, cell.height]);
  const observed = await applyRendererMetrics(page, cell);
  const runtime = await app.evaluate(() => ({
    electron: process.versions.electron,
    chromium: process.versions.chrome,
  }));
  const buildInfo = path.join(candidate!, "out", "build-info.json");
  await info.attach("matrix", {
    body: JSON.stringify(
      {
        ...cell,
        ...runtime,
        observed,
        candidate,
        build: existsSync(buildInfo) ? JSON.parse(readFileSync(buildInfo, "utf8")) : null,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
}

async function horizontalOverflow(surface: Locator) {
  return surface.evaluate((element) => {
    const { left, right } = element.getBoundingClientRect();
    return {
      scroll: Math.max(0, element.scrollWidth - element.clientWidth),
      left: Math.max(0, Math.floor(-left)),
      right: Math.max(0, Math.floor(right - innerWidth)),
    };
  });
}

function keyboardAppearance(action: Locator) {
  return action.evaluate((element) => {
    const paint = [element, element.parentElement, element.parentElement?.parentElement].flatMap((node) => {
      if (!node) return [];
      const css = getComputedStyle(node);
      return [
        [
          css.outlineStyle,
          css.outlineWidth,
          css.outlineColor,
          css.boxShadow,
          css.borderColor,
          css.backgroundColor,
          css.textDecorationLine,
        ],
      ];
    });
    return { keyboard: element.matches(":focus-visible"), paint };
  });
}

async function reachWithTab(page: Page, stop: TabStop) {
  const backwards = "backwards" in stop;
  const action = backwards ? stop.backwards : stop;
  await expect(action).toBeVisible();
  await expect(action).toBeEnabled();
  if (await action.evaluate((element) => element.matches(":focus")))
    await page.keyboard.press(backwards ? "Tab" : "Shift+Tab");
  const before = await keyboardAppearance(action);
  const visited = new Set<string>();
  for (let index = 0; index < 80; index++) {
    await page.keyboard.press(backwards ? "Shift+Tab" : "Tab");
    const focus = await action.evaluate((element) => {
      if (element.matches(":focus")) return null;
      const active = element.ownerDocument.activeElement;
      return [
        active?.tagName,
        active?.getAttribute("data-testid") ?? active?.getAttribute("aria-label") ?? active?.classList[0],
      ]
        .filter(Boolean)
        .join(".");
    });
    if (focus === null) break;
    visited.add(focus);
  }
  await expect(action, `键盘走查经过 ${[...visited].join(" → ")}`).toBeFocused();
  await expect(action).toBeInViewport({ ratio: 0.95 });
  await expect.poll(async () => (await keyboardAppearance(action)).keyboard).toBe(true);
  await expect.poll(async () => (await keyboardAppearance(action)).paint).not.toEqual(before.paint);
  await expect
    .poll(() =>
      action.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const root = element.getRootNode() as Document | ShadowRoot;
        const hit = root.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return hit !== null && element.contains(hit);
      }),
    )
    .toBe(true);
}

function checkpoint(page: Page, info: TestInfo): Checkpoint {
  return async (id, surface, ...actions) => {
    await test.step(id, async () => {
      await expect(surface).toBeVisible();
      const surfaces = [page.locator("html"), page.locator("body"), page.locator("#root"), shell(page), surface];
      for (const region of surfaces) {
        await expect
          .poll(() => horizontalOverflow(region), { message: `${id} 横向边界 ${region}` })
          .toEqual({ scroll: 0, left: 0, right: 0 });
      }
      for (const action of actions) await reachWithTab(page, action);
      await page.screenshot({ path: info.outputPath(`${id}.png`), animations: "disabled", caret: "hide" });
    });
  };
}

async function escapeTo(page: Page, overlay: Locator, trigger: Locator) {
  await page.keyboard.press("Escape");
  await expect(overlay).toBeHidden();
  await expect(trigger).toBeFocused();
}

function noNativeDates(surface: Locator) {
  // React Aria adds a visually hidden, non-tabbable autofill input outside form submission.
  return expect(
    surface.locator(
      'input:is([type="date"], [type="datetime-local"], [type="time"], [type="month"]):not([data-testid="hidden-dateinput-container"][aria-hidden="true"] > input[tabindex="-1"][form=""])',
    ),
  ).toHaveCount(0);
}

async function tabMenu(page: Page, strip: Locator, save: Checkpoint, id: string) {
  const selected = strip.getByRole("tab", { selected: true });
  await save(`${id}-tabs`, strip, selected);
  const trace = await page.evaluateHandle(() => {
    const events: object[] = [];
    const describe = (target: EventTarget | null) =>
      target instanceof Element && {
        tag: target.tagName,
        role: target.getAttribute("role"),
        label:
          target.getAttribute("aria-label") ??
          target.getAttribute("data-testid") ??
          (target.matches("button") ? target.textContent : null),
        layer: target.closest(".hu-anchored-popover")?.outerHTML.split(">")[0],
      };
    const record = (event: Event) => {
      events.push({
        time: performance.now(),
        type: event.type,
        key: event instanceof KeyboardEvent ? event.key : undefined,
        target: describe(event.target),
        active: describe(document.activeElement),
      });
    };
    const types = ["keydown", "keyup", "focusin", "focusout", "beforetoggle", "toggle"];
    for (const type of types) document.addEventListener(type, record, true);
    return () => {
      for (const type of types) document.removeEventListener(type, record, true);
      return {
        events,
        active: describe(document.activeElement),
        layers: [...document.querySelectorAll(".hu-tabstrip-popup")].map((surface) => surface.parentElement?.outerHTML),
      };
    };
  });
  try {
    await selected.press("Shift+F10");
    const menu = page.getByRole("menu", { name: "标签页操作", exact: true });
    for (const name of ["关闭", "关闭其他", "关闭左侧", "关闭右侧", "全部关闭"]) {
      await expect(menu.getByRole("menuitem", { name, exact: true })).toBeVisible();
    }
    await save(`${id}-menu`, menu);
    await escapeTo(page, menu, selected);
    const layout = strip.getByRole("button", { name: "标签排列" });
    await reachWithTab(page, layout);
    await layout.press("Enter");
    const modes = page.getByRole("menu", { name: "标签排列", exact: true });
    await expect(modes).toBeVisible();
    await page.keyboard.press("End");
    await expect(modes.getByRole("menuitemradio", { name: /多行/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(strip).toHaveAttribute("data-layout", "multi");
    await expect(layout).toBeFocused();
    await save(`${id}-multiline`, strip, { backwards: selected });
    await layout.press("Enter");
    await expect(modes).toBeVisible();
    await page.keyboard.press("Home");
    await expect(modes.getByRole("menuitemradio", { name: /单行/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(strip).toHaveAttribute("data-layout", "single");
  } finally {
    const observed = await trace.evaluate((finish) => finish());
    await trace.dispose();
    await test
      .info()
      .attach(id + "-keyboard", { body: JSON.stringify(observed, null, 2), contentType: "application/json" });
  }
}

async function knowledge({ app, page, vault }: Desktop, save: Checkpoint) {
  const trash = path.join(vault, ".huhu", "os-trash-fixture");
  await stubSystemTrash(app, trash);
  await enter(page, "知识库");
  const explorer = page.getByRole("complementary", { name: "知识库", exact: true });
  const tags = page.getByTestId("notes-section-tags");
  await expect(explorer).toContainText("文件资源管理器");
  await expect(explorer.getByRole("tab", { name: "回收站", exact: true })).toHaveCount(0);
  await save("K1-explorer", explorer, tags);
  await tags.press("Enter");
  await page.getByTestId("notes-tags-full-view").press("Enter");
  const list = page.getByTestId("notes-explorer-tree");
  const row = list.getByTestId("note-item").filter({ hasText: "候选属性" });
  await expect(list.getByTestId("note-item")).toHaveCount(1);
  await expect(list).toContainText("矩阵标签");
  await expect(page.getByRole("button", { name: "正文标签", exact: true })).toHaveCount(0);
  await save("K4-tags", explorer, row);
  await row.press("Enter");
  const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
  await expect(editor).toContainText("#正文标签");
  await expect(editor.locator("[data-tag]")).toHaveCount(0);
  const properties = await openNoteProperties(page);
  await expect(properties).toContainText("待核对");
  await save("K3-properties", properties, properties.getByRole("button", { name: "添加笔记属性" }));

  await page.getByTestId("notes-section-all").click();
  await treeItem(page, plain).click();
  await tabMenu(page, page.getByTestId("document-tabs"), save, "W1-notes");

  await treeMenu(page, treeItem(page, disposable), /删除|移到/);
  const deletion = page.getByTestId("notes-delete-dialog");
  const confirm = deletion.getByTestId("notes-delete-confirm");
  await expect(deletion).toContainText("系统回收站");
  await expect(deletion.getByRole("button", { name: "取消", exact: true })).toBeFocused();
  await save("K2-system-trash", deletion, confirm);
  await confirm.press("Enter");
  await expect(deletion).toBeHidden();
  await expect(treeItem(page, disposable)).toHaveCount(0);
  await expect.poll(() => existsSync(path.join(trash, disposable))).toBe(true);
}

async function tasks({ page }: Desktop, save: Checkpoint) {
  const { id } = await call<{ id: string }>(page, "tasks.create", {
    title: recordTitle,
    due: "2026-12-02",
    tags: ["发布", "核对"],
  });
  await enter(page, "任务");
  const next = page.getByTestId("task-page").and(page.locator('[data-page="next"]'));
  await expect(next.getByTestId("task-page-title")).toHaveText("接下来");
  const list = next.getByTestId("task-list");
  const row = list.getByTestId("task-row").and(page.locator(`[data-task-id="${id}"]`));
  const status = row.getByTestId("task-status");
  await expect(row).toHaveAttribute("data-task-id", id);
  await save("T1-T2-S1-task-list", list, status);
  await expect(status).toHaveAccessibleName(`完成 ${recordTitle}`);
  await save("T1-task-status", status);
  await status.press("Space");
  await expect(status).toHaveAttribute("data-status", "completed");
  await expect(status).toHaveAccessibleName(`撤销完成 ${recordTitle}`);
  await status.press("Space");
  await expect(status).toHaveAttribute("data-status", "open");

  const pane = page.getByTestId("task-pane");
  const returnToList = async () => {
    if ((await pane.getAttribute("data-detail")) !== "open") return;
    const back = pane.getByTestId("task-pane-back");
    await reachWithTab(page, back);
    await page.keyboard.press("Enter");
    await expect(pane).toHaveAttribute("data-detail", "closed");
    await expect(back).toBeHidden();
  };
  await returnToList();
  const trigger = page.getByTestId("task-new");
  await reachWithTab(page, trigger);
  await trigger.press("Enter");
  const dialog = page.getByTestId("task-editor");
  const name = dialog.getByRole("textbox", { name: "任务名称" });
  await expect(name).toBeFocused();
  await page.keyboard.insertText("矩阵新增个人待办");
  const date = calendarTrigger(dialog.getByTestId("task-due"));
  await reachWithTab(page, date);
  await date.press("Enter");
  const calendar = page.getByRole("dialog", { name: "选择截止日期", exact: true });
  await expect(calendar.getByRole("grid")).toHaveCount(1);
  await expect(calendar.getByRole("combobox").locator("option:checked")).toHaveText(/\d{4}年\d{1,2}月/u);
  const weekdays = calendar.getByRole("grid").locator("thead th");
  await expect(weekdays).toHaveCount(7);
  await expect(weekdays.last()).toBeInViewport({ ratio: 1 });
  await expect(calendar.getByRole("gridcell", { name: /星期日/u }).first()).toBeVisible();
  await expect(calendar.getByRole("button", { name: "清除", exact: true })).toBeInViewport({ ratio: 1 });
  await save("D1-task-calendar", calendar);
  await escapeTo(page, calendar, date);
  await expect(dialog).toBeVisible();

  const submit = dialog.getByTestId("task-save");
  await save("F1-S1-personal-task", dialog, submit);
  await submit.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(pane.getByTestId("detail-title")).toHaveValue("矩阵新增个人待办");
  await returnToList();
  await expect(list.getByTestId("task-row").filter({ hasText: "矩阵新增个人待办" })).toBeVisible();

  await reachWithTab(page, trigger);
  await trigger.press("Enter");
  await expect(name).toBeFocused();
  const body = dialog.getByTestId("task-body").locator(".tiptap");
  await expect(body).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(body).toBeFocused();
  const type = dialog.getByTestId("task-type");
  await reachWithTab(page, type);
  await type.selectOption("agent");
  const earliest = dialog.getByTestId("task-available-at");
  const hour = dateSegment(earliest, "hour");
  await expect(hour).toBeVisible();
  await noNativeDates(dialog);
  await save("F1-D2-D3-S1-task-dialog", dialog, hour);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await expect(type).toHaveValue("agent");
  await expect(name).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(list.getByTestId("task-row")).toHaveCount(2);
}

async function ledger({ page }: Desktop, save: Checkpoint) {
  await enter(page, "账本");
  const module = page.getByTestId("ledger-module");
  const empty = module.getByRole("button", { name: "创建第一个账本", exact: true });
  await save("L1-ledger-empty", module, empty);
  await empty.press("Enter");
  const book = page.getByRole("dialog", { name: "新建账本", exact: true });
  await book.getByLabel("账本名称").fill("矩阵账本");
  await book.getByLabel("默认币种").selectOption("TWD");
  await book.getByLabel("首个资金账户").fill("矩阵账户");
  await book.getByRole("button", { name: "创建账本", exact: true }).press("Enter");
  await expect(book).toBeHidden();
  await expect(module.getByRole("region", { name: "账本总览", exact: true })).toBeVisible();
  const entry = module.getByRole("button", { name: "记一笔", exact: true });
  await save("L1-ledger-overview", module, entry);
  await entry.press("Enter");
  const form = page.getByRole("dialog", { name: "记一笔", exact: true });
  await noNativeDates(form);
  await save(
    "D1-D3-S1-ledger-record",
    form,
    calendarTrigger(form.getByRole("group", { name: "业务日期", exact: true })),
  );
  await escapeTo(page, form, entry);

  await page.getByTestId("ledger-nav-accounts").click();
  const accounts = module.getByRole("table", { name: "资金账户", exact: true });
  const accountsScroll = module.getByRole("region", { name: "滚动查看资金账户", exact: true });
  await expect(accounts).toContainText("矩阵账户");
  // The resize separator also contributes its accessible label to the header name.
  const accountHeader = accounts.getByRole("columnheader").filter({ hasText: /^账户$/u });
  await expect(accountHeader).toHaveAttribute("scope", "col");
  await expect(accountHeader).toBeInViewport({ ratio: 0.95 });
  await expect.poll(() => horizontalOverflow(accountsScroll)).toMatchObject({ left: 0, right: 0 });
  await save(
    "S1-ledger-data-table",
    module,
    module.getByRole("button", { name: "新增账户", exact: true }),
    accountsScroll,
  );
  if ((await horizontalOverflow(accountsScroll)).scroll > 0) {
    await accountsScroll.press("ArrowRight");
    await expect.poll(() => accountsScroll.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    await expect.poll(() => horizontalOverflow(module)).toEqual({ left: 0, right: 0, scroll: 0 });
  }
  await page.getByTestId("ledger-nav-reports").click();
  const period = calendarTrigger(module.getByRole("group", { name: "报表期间", exact: true }));
  await noNativeDates(module);
  await save("L2-ledger-reports", module, period);
  await period.press("Enter");
  const range = page.getByRole("dialog", { name: "选择报表期间", exact: true });
  await expect(range.getByRole("grid")).toHaveCount(2);
  const month = range.getByRole("button", { name: "本月", exact: true });
  await save("L2-D3-ledger-range", range, { backwards: month });
  await month.press("Enter");
  await expect(range).toBeHidden();
  await expect(period).toBeFocused();
}

async function mail({ page }: Desktop, save: Checkpoint, cell: MatrixCell) {
  await enter(page, "邮件");
  await expect(page.getByTestId("mail-no-accounts")).toBeVisible();
  const add = page.getByRole("button", { name: "添加第一个邮箱", exact: true });
  await save("M1-mail-empty", shell(page), add);
  await add.press("Enter");
  const dialog = page.getByRole("dialog", { name: "添加邮箱", exact: true });
  await save("M1-mail-add", dialog);
  await escapeTo(page, dialog, add);

  const subject = "矩阵邮件";
  const imap = await openImapFixture({
    message: {
      uid: 1,
      uidValidity: 42,
      subject,
      source: `From: Sender <sender@example.test>\r\nTo: reader@example.test\r\nSubject: ${subject}\r\nDate: ${new Date().toUTCString()}\r\n\r\n矩阵邮件正文\r\n`,
    },
  });
  try {
    const address = { host: "127.0.0.1", port: imap.port, security: "none" } as const;
    const { setupId } = await call<{ setupId: string }>(page, "mail.accounts.testConnection", {
      settings: {
        provider: "custom_imap",
        email: "reader@example.test",
        label: "矩阵邮箱",
        auth: "password",
        imap: address,
        smtpEnabled: false,
        smtp: address,
      },
      password: "synthetic-loopback-password",
    });
    const { accountId } = await call<{ accountId: string }>(page, "mail.accounts.save", {
      setupId,
      folders: ["INBOX"],
    });
    await call(page, "mail.sync.refresh", { accountId, folder: "INBOX" });
    await page.reload();
    await engineReady(page);
    await applyRendererMetrics(page, cell);
    await enter(page, "邮件");
    const account = page.getByRole("button", { name: "矩阵邮箱", exact: true });
    const switchAccounts = page.getByRole("button", { name: "切换邮箱", exact: true });
    await expect(switchAccounts.or(account).first()).toBeVisible();
    if (await switchAccounts.isVisible()) {
      await reachWithTab(page, switchAccounts);
      await switchAccounts.press("Enter");
    }
    await account.click();
    await page
      .getByRole("complementary", { name: "联系人对话" })
      .getByRole("button", { name: /sender@example\.test/ })
      .click();
    await page.getByRole("region", { name: "往来邮件" }).getByRole("button", { name: subject, exact: true }).click();
    await expect(page.getByText("矩阵邮件正文", { exact: true })).toBeVisible();
    const reply = page.getByRole("button", { name: "引用回复", exact: true });
    await save("M1-mail-reading", shell(page), reply);
    await reply.press("Enter");
    const composer = page.getByRole("form", { name: "回复邮件", exact: true });
    const close = composer.getByRole("button", { name: "关闭写信", exact: true });
    await save("M1-S1-mail-compose", composer, close);
    await close.press("Enter");
    const discard = page.getByRole("dialog", { name: "丢弃草稿？", exact: true });
    const discardAction = discard.getByRole("button", { name: "丢弃草稿", exact: true });
    await save("M1-mail-close", discard, discardAction);
    await discardAction.press("Enter");
    await expect(composer).toBeHidden();
    await expect(reply).toBeFocused();
  } finally {
    await imap.close();
  }
}

async function automation({ page, vault }: Desktop, save: Checkpoint) {
  const actionId = DOMAIN_AUTOMATION_ACTIONS.reminder;
  const text = "核对候选布局";
  const start = "2099-04-13";
  const next = ["2099-04-13T01:30:00.000Z", "2099-04-14T01:30:00.000Z", "2099-04-15T01:30:00.000Z"];
  const list = async () =>
    PlanListPageSchema.parse(
      await call(page, "automations.plans.list", { actionId, managementKind: "user", limit: 10 }),
    ).plans;
  expect(await list()).toHaveLength(0);

  await enter(page, "自动化");
  const directory = page.getByTestId("plan-directory");
  const trigger = directory.getByRole("button", { name: "新建计划", exact: true });
  await reachWithTab(page, trigger);
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "新建计划", exact: true });
  const action = dialog.getByRole("combobox", { name: "动作", exact: true });
  await expect(action).toBeFocused();
  await action.selectOption(actionId);
  await dialog.getByRole("textbox", { name: "提醒文本", exact: true }).fill(text);
  await dialog.getByRole("combobox", { name: "保存后", exact: true }).selectOption("enabled");
  await dialog.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "日历" });
  await dialog.getByRole("combobox", { name: "周期", exact: true }).selectOption({ label: "每天" });
  const startOn = dialog.getByRole("group", { name: "起始日期", exact: true });
  const time = dialog.getByRole("group", { name: "本地时间", exact: true });
  const hour = dateSegment(time, "hour");
  await reachWithTab(page, hour);
  await fillTime(time, "09:30");
  await fillDate(startOn, start);
  await expectTime(time, "09:30");
  await expectDate(startOn, start);
  await expect(dialog.getByRole("button", { name: "更多动作选项" })).toHaveAttribute("aria-expanded", "false");
  await noNativeDates(dialog);

  const preview = dialog.getByRole("button", { name: "预览计划", exact: true });
  const submit = dialog.getByRole("button", { name: "保存计划", exact: true });
  await expect(submit).toBeDisabled();
  await reachWithTab(page, preview);
  await preview.press("Enter");
  const previewTimes = dialog.locator("ol time");
  await expect(previewTimes).toHaveCount(next.length);
  for (const [index, instant] of next.entries())
    await expect(previewTimes.nth(index)).toHaveAttribute("datetime", instant);
  expect(await list()).toHaveLength(0);
  await save("F2-D3-S1-automation", dialog, hour, submit);
  await submit.press("Enter");
  await expect(dialog).toBeHidden();

  await expect.poll(async () => (await list()).length).toBe(1);
  const [created] = await list();
  expect(created).toBeDefined();
  const plan = PlanDetailSchema.parse(await call(page, "automations.plans.read", { planId: created!.planId }));
  expect(plan).toMatchObject({
    planId: created!.planId,
    revision: created!.revision,
    actionId,
    managementKind: "user",
    intent: "enabled",
    state: "scheduled",
    nextAt: next[0],
  });
  expect(plan.policy.fieldValues).toMatchObject({
    "trigger.kind": { safeValue: "calendar" },
    "trigger.frequency": { safeValue: "daily" },
    "trigger.time": { safeValue: "09:30" },
    "trigger.startOn": { safeValue: start },
    "params.text": { safeValue: text },
  });
  const detail = page.getByTestId("rule-detail");
  await expect(detail.getByRole("heading", { name: "通用提醒", exact: true })).toBeVisible();
  await expect(detail).toContainText(`每日 09:30 · ${start} 起`);

  await detail.getByRole("button", { name: "查看触发记录" }).click();
  const back = page.getByRole("button", { name: "返回计划详情", exact: true });
  await reachWithTab(page, back);
  await back.press("Enter");
  await page.getByRole("button", { name: "关闭详情" }).click();
  const row = directory.locator(`[data-plan-id="${plan.planId}"]`);
  await expect(
    row.getByRole("button", { name: `打开计划 通用提醒 · ${path.basename(vault)}`, exact: true }),
  ).toBeVisible();
  await expect(row.locator("time")).toHaveAttribute("datetime", next[0]!);
}

async function extensionsAndGateway({ page }: Desktop, save: Checkpoint, cell: MatrixCell) {
  await enter(page, "插件中心");
  await page.getByRole("tab", { name: "发现插件", exact: true }).click();
  const card = page.locator('[data-testid="plugin-example"][data-plugin="quick-clip"]');
  await expect(card.getByRole("group", { name: "权限" }).locator("code")).toContainText("notes.write");
  await expect(card.getByRole("group", { name: "分类" })).toBeVisible();
  const install = card.getByTestId("plugin-example-install");
  await save("X1-extension", card, install);
  await install.press("Enter");
  const permission = page.getByTestId("plugin-permission-dialog");
  await save("X1-extension-permissions", permission);
  await escapeTo(page, permission, install);

  await enter(page, "MCP 管理");
  await page.getByRole("tab", { name: "工具目录", exact: true }).click();
  const tools = page.getByTestId("mcp-module");
  const search = tools.getByRole("textbox", { name: "筛选能力", exact: true });
  await search.fill("tasks.create");
  const catalog = tools.getByRole("table", { name: "MCP 能力目录", exact: true });
  const row = catalog.getByTestId("cap-row").filter({ hasText: "tasks.create" });
  const toggle = row.getByRole("switch");
  await save("G1-S1-gateway", catalog, search, toggle);
  await toggle.press("Space");
  await expect(toggle).toBeChecked();
  await expect(toggle).toBeEnabled();
  await row.getByRole("checkbox").check();
  const close = tools.getByRole("button", { name: "关闭所选", exact: true });
  await reachWithTab(page, close);
  await close.press("Enter");
  const preview = page.getByRole("dialog", { name: "关闭所选", exact: true });
  await expect(preview).toContainText("tasks.create");
  await save("G1-gateway-preview", preview);
  await escapeTo(page, preview, close);

  for (const name of ["知识库", "任务", "账本", "邮件", "自动化", "远程连接", "设置"]) await enter(page, name);
  const strip = page.getByTestId("workbench-tabs");
  await tabMenu(page, strip, save, "W1-workbench");
  if (cell.width === minDesktopWidth) {
    const more = strip.getByRole("button", { name: /另有 \d+ 个标签被收起/ });
    await reachWithTab(page, more);
    await more.press("Enter");
    const popup = page.getByRole("dialog", { name: "被收起的标签", exact: true });
    const filter = popup.getByRole("combobox", { name: "过滤被收起的标签" });
    await expect(filter).toBeFocused();
    await filter.press("ArrowDown");
    const option = popup.getByRole("option", { selected: true });
    await expect(option).toBeVisible();
    const label = (await option.innerText()).trim();
    await filter.fill(label);
    await expect(option).toContainText(label);
    await save("W1-workbench-overflow", popup);
    await filter.press("Enter");
    await expect(popup).toBeHidden();
    await expect(strip.getByRole("tab", { name: label, exact: true, selected: true })).toBeInViewport({ ratio: 0.95 });
  }
}

async function homecli({ page }: Desktop, save: Checkpoint) {
  await enter(page, "HomeCLI");
  const strip = page.getByTestId("homecli-workspace-tabstrip");
  for (let count = 1; count <= 2; count++) {
    const launch = page.getByRole("button", { name: "新建会话", exact: true });
    await reachWithTab(page, launch);
    await launch.press("Enter");
    const launcher = page.getByRole("dialog", { name: "新建会话" });
    const ordinaryShell = launcher.getByRole("radio", { name: "Shell", exact: true });
    await ordinaryShell.check();
    await expect(ordinaryShell).toBeChecked();
    const shellAction = launcher.getByRole("button", { name: "启动会话", exact: true });
    await save("W1-homecli-launcher-" + count, launcher, shellAction);
    await shellAction.press("Enter");
    await expect(strip.getByRole("tab")).toHaveCount(count);
    const pane = page.getByTestId("workspace-pane").filter({ visible: true });
    const terminal = pane.getByTestId("terminal-view");
    await expect(terminal).toHaveAttribute("data-state", "open");
    await expect.poll(() => pane.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("F6");
    await expect(
      (await area(page).isVisible())
        ? area(page).getByRole("button", { name: "HomeCLI", exact: true })
        : page.getByTestId("workbench-nav-button"),
    ).toBeFocused();
  }
  await tabMenu(page, strip, save, "W1-homecli");
}

async function ssh({ page }: Desktop, save: Checkpoint) {
  const password = "synthetic-loopback-password";
  const server = await startFakeSsh({ password });
  let runId: string | undefined;
  try {
    await enter(page, "远程连接");
    const add = (await sshSidebar(page)).getByRole("button", { name: "新建主机", exact: true });
    await reachWithTab(page, add);
    await add.press("Enter");
    const host = page.getByTestId("ssh-host-dialog");
    await save("S1-ssh-host", host, host.getByLabel("显示名称"));
    await escapeTo(page, host, add);

    const label = "矩阵 SSH 主机";
    const { hostId } = await call<{ hostId: string }>(page, "ssh.hosts.configure", {
      name: label,
      host: "127.0.0.1",
      port: server.port,
      user: "workspace-fixture",
      authKind: "password",
      expectedRevision: null,
      connectTimeoutSec: 5,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: password }],
    });
    const started = await call<{ id: string }>(page, "ssh.workspace.runs.start", {
      name: "矩阵 SSH 工作区",
      layout: { kind: "tabs" },
      panes: [{ hostId }],
    });
    runId = started.id;
    await sshTool(page, "工作区模板");
    await page.getByRole("button", { name: /矩阵 SSH 工作区.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    await expect(run).toHaveAttribute("data-run-id", runId);
    const pane = run.getByRole("article", { name: label, exact: true });
    const trust = pane.getByRole("button", { name: "信任并连接", exact: true });
    await save("W1-ssh-trust", run, trust);
    await trust.press("Enter");
    await expect(pane).toHaveAttribute("data-phase", "ready");
    await page.keyboard.press("F6");
    await expect(
      (await area(page).isVisible())
        ? area(page).getByRole("button", { name: "远程连接", exact: true })
        : page.getByTestId("workbench-nav-button"),
    ).toBeFocused();
    await tabMenu(page, run.locator(".hu-tabstrip"), save, "W1-ssh");
  } finally {
    try {
      if (runId) await call(page, "ssh.workspace.runs.close", { id: runId });
    } finally {
      await server.close();
    }
  }
}

type Scene = {
  title: string;
  run: (desktop: Desktop, save: Checkpoint, cell: MatrixCell) => Promise<void>;
  plugins?: Readonly<Record<string, boolean>>;
  seed?: (vault: string) => void;
  needsCore?: true;
};

const scenes: Scene[] = [
  { title: "K1–K4 W1 知识库", run: knowledge, seed: seedNotes },
  { title: "T1–T2 F1 D1–D3 S1 任务与共享日期", run: tasks },
  { title: "L1–L2 D1 D3 S1 账本总览与报表", run: ledger, plugins: { ledger: true } },
  { title: "M1 S1 邮件", run: mail, plugins: { mail: true } },
  { title: "F2 D3 S1 自动化表单", run: automation, plugins: { automations: true, notes: false, tasks: false } },
  {
    title: "X1 G1 W1 S1 扩展、网关与模块标签栏",
    run: extensionsAndGateway,
    plugins: { ledger: true, mail: true, automations: true, ssh: true },
  },
  { title: "W1 HomeCLI 工作台", run: homecli, needsCore: true, plugins: { homecli: true } },
  { title: "W1 S1 SSH 工作台", run: ssh, plugins: { ssh: true } },
];

async function coreFixture() {
  const bin = await candidateHostHc();
  if (!bin) throw new Error("请为 U09 homecli 矩阵准备宿主官方 HC");
  const runtime = mkdtempSync(path.join(tmpdir(), "huhu-u09-core-"));
  return {
    env: { XDG_RUNTIME_DIR: runtime, HUHU_HOMECLI_HC_BIN: bin },
    close() {
      rmTree(runtime);
    },
  };
}

for (const scene of scenes) {
  test.describe(`U09 ${scene.title}`, () => {
    for (const cell of matrix) {
      const { width, height, dpr, mode, textScale } = cell;
      test(`${width}×${height} DPR ${dpr} ${mode} text ${textScale * 100}%`, async () => {
        const info = test.info();
        const core = scene.needsCore ? await coreFixture() : undefined;
        let desktop: Desktop | undefined;
        try {
          desktop = await openApp(
            { ...core?.env, HUHU_HOMECLI_CORE_ENDPOINT: "" },
            withPluginChoices(scene.plugins ?? {}, scene.seed),
            candidate,
          );
          await configureMatrix(desktop, info, cell);
          await scene.run(desktop, checkpoint(desktop.page, info), cell);
        } catch (error) {
          await desktop?.page
            .screenshot({ path: info.outputPath("failure.png"), animations: "disabled", caret: "hide", timeout: 5_000 })
            .catch(() => undefined);
          throw error;
        } finally {
          try {
            await desktop?.close();
          } finally {
            core?.close();
          }
        }
      });
    }
  });
}
