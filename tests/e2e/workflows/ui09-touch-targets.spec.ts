import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, expect, test, type Browser, type CDPSession, type Locator, type Page } from "@playwright/test";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

/** 先用键盘进入，再核对实际接收触摸的节点。边界取自按钮或分隔条自身，不计外层留白。 */
async function touchEdge(cdp: CDPSession, target: Locator, neighbor: Locator, edge: "left" | "right", drag = 0) {
  await expect(target).toBeVisible();
  await target.press("Shift+Tab");
  await expect(target).not.toBeFocused();
  await target.page().keyboard.press("Tab");
  await expect(target).toBeFocused();
  await target.scrollIntoViewIfNeeded();
  const initialWidth = await target.evaluate((node) => getComputedStyle(node).outlineWidth);
  const changed = await target.page().addStyleTag({ content: ":root { --focus-width: 4px; }" });
  let changedWidth: string;
  try {
    changedWidth = await target.evaluate((node) => getComputedStyle(node).outlineWidth);
  } finally {
    await changed.evaluate((node) => node.remove());
  }
  const sample = await target.evaluate((node) => {
    const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    const points = [left + 2, (left + right) / 2, right - 2].flatMap((x) => [top + 2, (top + bottom) / 2, bottom - 2].map((y) => ({ x, y, hit: node.contains(document.elementFromPoint(x, y)) })));
    return {
      name: node.getAttribute("aria-label") ?? node.textContent?.trim(),
      pressed: node.getAttribute("aria-pressed"),
      value: node.getAttribute("aria-valuenow"),
      coarse: matchMedia("(pointer: coarse)").matches,
      bounds: { left, right, top, bottom, width, height },
      points,
      visibleFocus: node.matches(":focus-visible"),
      outline: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      focusToken: getComputedStyle(document.documentElement).getPropertyValue("--focus-width").trim(),
      viewport: [innerWidth, innerHeight],
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  const adjacent = await neighbor.boundingBox();
  const box = sample.bounds;
  const start = { x: edge === "left" ? box.left + 2 : box.right - 2, y: (box.top + box.bottom) / 2 };
  const trace = await target.evaluateHandle((node) => {
    const events: { event: string; pointer: string; trusted: boolean; hit: boolean; x: number; y: number; value: string | null }[] = [];
    const listeners = new AbortController();
    function record(event: Event) {
      if (!(event instanceof PointerEvent)) return;
      events.push({ event: event.type, pointer: event.pointerType, trusted: event.isTrusted, hit: event.target instanceof Node && node.contains(event.target), x: event.clientX, y: event.clientY, value: node.getAttribute("aria-valuenow") });
    }
    for (const type of ["pointerdown", "pointerup", "pointercancel", "click"]) document.addEventListener(type, record, { capture: true, passive: true, signal: listeners.signal });
    return { events, stop: () => listeners.abort() };
  });
  let events: object[];
  try {
    expect(sample.coarse).toBe(true);
    expect(sample.visibleFocus).toBe(true);
    expect(sample.outline).toBe("solid");
    expect([initialWidth, changedWidth, sample.outlineWidth]).toEqual(["2px", "4px", "2px"]);
    expect(sample.outlineWidth).toBe(sample.focusToken);
    expect(sample.overflow).toBe(0);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(sample.points.filter((point) => !point.hit)).toEqual([]);
    expect(adjacent).not.toBeNull();
    if (edge === "left") expect(adjacent!.x + adjacent!.width).toBeLessThanOrEqual(box.left);
    else expect(adjacent!.x).toBeGreaterThanOrEqual(box.right);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    try {
      if (drag) {
        await expect(target).toHaveAttribute("data-resizing", "true");
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: start.x + drag, y: start.y }] });
        await expect(target).toHaveAttribute("aria-valuenow", String(Number(sample.value) + drag));
      }
    } finally {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    if (drag) await expect(target).not.toHaveAttribute("data-resizing", "true");
    else await expect.poll(() => trace.evaluate((probe) => probe.events.some(({ event }) => event === "click"))).toBe(true);
  } finally {
    events = await trace.evaluate((probe) => {
      probe.stop();
      return probe.events;
    });
    await trace.dispose();
    const label = sample.pressed === null ? sample.name : `${sample.name} · pressed=${sample.pressed}`;
    await test.info().attach(`${label} · ${edge}`, { contentType: "application/json", body: JSON.stringify({ ...sample, initialWidth, changedWidth, adjacent, start, drag, events }, null, 2) });
  }
  const expected = drag ? ["pointerdown", "pointerup"] : ["pointerdown", "pointerup", "click"];
  expect(events).toMatchObject(expected.map((event) => ({ event, pointer: "touch", trusted: true, hit: true })));
}

async function notes(page: Page, cdp: CDPSession, narrow: boolean) {
  await enterMotionModule(page, "知识库");
  const explorer = page.getByRole("complementary", { name: "知识库", exact: true });
  await explorer.getByRole("tab", { name: "标签", exact: true }).press("Enter");
  const all = explorer.getByRole("button", { name: "全部标签", exact: true });
  const tag = explorer.getByRole("button", { name: "短", exact: true });
  await expect(tag).toBeVisible();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await touchEdge(cdp, all, tag, "right");
  await expect(tag).toHaveAttribute("aria-pressed", "false");
  await touchEdge(cdp, tag, all, "left");
  await expect(tag).toHaveAttribute("aria-pressed", "true");
  await touchEdge(cdp, tag, all, "left");
  await expect(all).toHaveAttribute("aria-pressed", "false");
  await expect(tag).toHaveAttribute("aria-pressed", "true");

  await explorer.getByRole("tab", { name: "档案", exact: true }).press("Enter");
  const toggle = explorer.getByRole("button", { name: /^(展开|折叠) 通讯录$/ });
  const type = explorer.getByRole("button", { name: /^通讯录/ });
  const record = explorer.getByRole("button", { name: "张三", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await touchEdge(cdp, toggle, type, "right");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(record).toBeVisible();
  await expect(type).not.toHaveAttribute("aria-current", "true");
  await touchEdge(cdp, toggle, type, "right");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(record).toBeHidden();
  await expect(type).not.toHaveAttribute("aria-current", "true");
  if (narrow) {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "笔记列表" })).toBeHidden();
  }
}

async function tasks(page: Page, cdp: CDPSession, owner: Page) {
  await enterMotionModule(page, "任务");
  const name = "核对触摸边界";
  const title = page.getByRole("textbox", { name: "添加任务标题", exact: true });
  const folder = page.getByRole("button", { name: "添加到 根目录，点击更换" });
  const submit = page.getByRole("button", { name: "添加任务", exact: true });
  await title.fill(name);
  await expect(submit).toBeEnabled();
  await expect(submit).toHaveCSS("border-radius", "50%");
  await touchEdge(cdp, submit, folder, "left");
  await expect(title).toHaveValue("");
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("task-editor")).toBeHidden();
  const rows = await call<{ title: string }[]>(owner, "tasks.list", { category: "all" });
  expect(rows.filter((row) => row.title === name)).toHaveLength(1);

  const open = page.getByRole("button", { name: `打开任务 ${name}`, exact: true });
  const complete = page.getByRole("button", { name: `完成 ${name}`, exact: true });
  const undo = page.getByRole("button", { name: `撤销完成 ${name}`, exact: true });
  await expect(complete.locator(":scope > [aria-hidden]")).toHaveCSS("border-radius", "50%");
  await touchEdge(cdp, complete, open, "right");
  await expect(undo).toHaveAttribute("data-status", "completed");
  await expect(page.getByTestId("task-detail")).toBeHidden();
  await touchEdge(cdp, undo, open, "right");
  await expect(complete).toHaveAttribute("data-status", "open");
  await expect(page.getByTestId("task-detail")).toBeHidden();
}

async function mail(page: Page, cdp: CDPSession, owner: Page, narrow: boolean) {
  await enterMotionModule(page, "邮件");
  const workspace = page.getByTestId("mail-workspace");
  const pane = workspace.getByTestId("mail-pane");
  const accounts = workspace.getByRole("complementary", { name: "邮箱账号" });
  const contacts = workspace.getByRole("complementary", { name: "联系人对话" });
  const accountSeparator = workspace.getByRole("separator", { name: "调整账号栏宽度" });
  const contactSeparator = workspace.getByRole("separator", { name: "调整联系人栏宽度" });
  if (narrow) {
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(accountSeparator).toBeHidden();
    await expect(contactSeparator).toBeHidden();
    await workspace.getByRole("button", { name: "切换邮箱" }).tap();
    const drawer = page.getByRole("dialog", { name: "邮箱账号" });
    await drawer.getByRole("button", { name: "触控邮箱", exact: true }).tap();
    await expect(drawer).toBeHidden();
    await expect(contacts.getByRole("heading", { name: "触控邮箱" })).toBeVisible();
    return;
  }

  await expect(pane).toHaveAttribute("data-layout", "split");
  const all = accounts.getByRole("button", { name: "全部账号", exact: true });
  await expect(all).toHaveAttribute("aria-pressed", "true");
  for (const [separator, column, key] of [
    [accountSeparator, accounts, "accountWidth"],
    [contactSeparator, contacts, "contactWidth"],
  ] as const) {
    const before = Number(await separator.getAttribute("aria-valuenow"));
    await expect.poll(async () => (await column.boundingBox())?.width).toBe(before);
    await touchEdge(cdp, separator, column, "left", -28);
    const after = before - 28;
    await expect(separator).toHaveAttribute("aria-valuenow", String(after));
    await expect.poll(async () => (await column.boundingBox())?.width).toBe(after);
    await expect.poll(() => call(owner, "settings.get", {})).toMatchObject({ mail: { [key]: after } });
    await separator.press("ArrowRight");
    await expect(separator).toHaveAttribute("aria-valuenow", String(after + 12));
    await expect.poll(() => call(owner, "settings.get", {})).toMatchObject({ mail: { [key]: after + 12 } });
    await expect(all).toHaveAttribute("aria-pressed", "true");
    await expect(workspace.getByRole("dialog")).toHaveCount(0);
  }
  const accountBox = (await accountSeparator.boundingBox())!;
  const contactBox = (await contactSeparator.boundingBox())!;
  const split = (await pane.boundingBox())!;
  expect(accountBox.x + accountBox.width).toBeLessThanOrEqual((await contacts.boundingBox())!.x);
  expect(split.x + split.width - contactBox.x - contactBox.width).toBeGreaterThanOrEqual(320);

  // 把账号栏拉到上限，检查受限空间里两条轨道仍完整保留，并且不挤掉联系人栏和阅读栏。
  if (page !== owner) {
    const width = page.viewportSize()!.width - Math.round((await workspace.boundingBox())!.width) + 950;
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(async () => Number(await accountSeparator.getAttribute("aria-valuemax"))).toBeLessThan(440);
    await accountSeparator.press("End");
    await expect(contactSeparator).toHaveAttribute("aria-valuenow", "160");
    await expect.poll(async () => (await contacts.boundingBox())?.width).toBe(160);
    const available = (await pane.boundingBox())!;
    const divider = (await contactSeparator.boundingBox())!;
    expect((await accountSeparator.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    expect(divider.width).toBeGreaterThanOrEqual(44);
    expect(available.x + available.width - divider.x - divider.width).toBeGreaterThanOrEqual(320);
  }
}

for (const [host, width] of [
  ["H5", 320],
  ["H5", 390],
  ["Web", 1280],
  ["Electron", 1280],
] as const) {
  test(`UI09 ${host} ${width}px 粗指针边缘命中、相邻操作与键盘焦点`, async () => {
    test.setTimeout(120_000);
    const imap = await openImapFixture();
    try {
      const desktop = await openApp(
        {},
        withPluginChoices({ mail: true }, (vault) => {
          writeFileSync(join(vault, "触控笔记.md"), "---\ntags: [短]\n---\n\n标签筛选\n");
        }),
      );
      let browser: Browser | undefined;
      try {
        const owner = desktop.page;
        await engineReady(owner);
        await call(owner, "archives.types.save", { name: "通讯录", fields: [{ name: "电话", type: "text" }] });
        await call(owner, "archives.create", { type: "通讯录", name: "张三", fields: { 电话: "123" } });
        const local = { host: "127.0.0.1", port: imap.port, security: "none" };
        const { setupId } = await call<{ setupId: string }>(owner, "mail.accounts.testConnection", {
          settings: { provider: "custom_imap", email: "touch@example.test", label: "触控邮箱", auth: "password", imap: local, smtpEnabled: false, smtp: local },
          password: "synthetic-loopback-password",
        });
        await call(owner, "mail.accounts.save", { setupId, folders: ["INBOX"] });

        const narrow = host === "H5";
        const viewport = { width, height: 844 };
        let page = owner;
        if (host === "Electron") {
          const native = await desktop.app.browserWindow(page);
          await native.evaluate((win, size) => win.setContentSize(size.width, size.height), viewport);
        } else {
          const { link } = await createWebAccess(owner, await startLocalHost(owner), "UI09 触控验收");
          browser = await chromium.launch();
          page = await browser.newPage({ viewport, isMobile: narrow, hasTouch: true, locale: "zh-CN" });
          await connectWebWorkbench(page, link);
        }
        const cdp = await page.context().newCDPSession(page);
        try {
          if (host === "Electron") await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
          await expect.poll(() => page.evaluate(() => ({ width: innerWidth, coarse: matchMedia("(pointer: coarse)").matches, touch: navigator.maxTouchPoints > 0 }))).toEqual({ width, coarse: true, touch: true });
          await test.step("底栏的触控范围完整留在视口内", async () => {
            const footer = page.locator("footer.shell-status-bar");
            await expect(footer.getByRole("button", { name: "快捷键" })).toBeVisible();
            for (const button of await footer.getByRole("button").all()) {
              const rect = await button.evaluate((node) => {
                const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
                const hit = [left + 2, right - 2].every((x) => [top + 2, bottom - 2].every((y) => node.contains(document.elementFromPoint(x, y))));
                return { width, height, hit, left, top, bottom, innerHeight, label: node.getAttribute("aria-label") || node.textContent };
              });
              expect(rect.width).toBeGreaterThanOrEqual(44);
              expect(rect.height).toBeGreaterThanOrEqual(44);
              expect(rect.hit, JSON.stringify(rect)).toBe(true);
            }
          });
          await test.step("知识库选中标签与档案展开", () => notes(page, cdp, narrow));
          await test.step("任务圆形提交、完成和撤销", () => tasks(page, cdp, owner));
          await test.step("邮件分隔条与单栏切换", () => mail(page, cdp, owner, narrow));
        } finally {
          await cdp.detach();
        }
      } finally {
        try {
          await browser?.close();
        } finally {
          await desktop.close();
        }
      }
    } finally {
      await imap.close();
    }
  });
}
