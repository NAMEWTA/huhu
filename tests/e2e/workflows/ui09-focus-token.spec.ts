import { writeFile } from "node:fs/promises";
import { chromium, expect, test, type Browser, type Locator, type Page, type TestInfo } from "@playwright/test";
import { screen } from "../helpers/a09/screens.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const size = { width: 1280, height: 800 };

async function measureFocus(button: Locator, previous: Locator) {
  await previous.press("Tab");
  await expect(button).toBeFocused();
  return button.evaluate((node) => {
    const root = document.documentElement;
    const style = getComputedStyle(node);
    return {
      name: node.getAttribute("aria-label") ?? node.textContent?.trim(),
      keyboardFocus: node.matches(":focus-visible"),
      token: getComputedStyle(root).getPropertyValue("--focus-width").trim(),
      outlineWidth: style.outlineWidth,
      outlineStyle: style.outlineStyle,
      outlineColor: style.outlineColor,
      outlineOffset: style.outlineOffset,
      theme: root.dataset["theme"],
      mode: root.dataset["mode"],
      density: root.dataset["density"],
      viewport: [innerWidth, innerHeight],
    };
  });
}

async function verifyPropagation(page: Page, info: TestInfo, host: string) {
  const rail = page.getByRole("navigation", { name: "功能图标栏" });
  async function enter(name: string) {
    const destination = rail.getByRole("button", { name, exact: true });
    if ((await destination.getAttribute("aria-current")) !== "page") await destination.click();
    await expect(destination).toHaveAttribute("aria-current", "page");
  }
  const appearance = page.getByTestId("settings-appearance");
  const reset = appearance.getByRole("button", { name: "恢复默认外观", exact: true });
  const navWidth = appearance.getByRole("slider", { name: "导航栏宽度" });
  const mail = page.getByTestId("mail-workspace");
  const title = page.getByTestId("task-quick-title");
  const submit = page.getByTestId("task-quick-send");
  const taskName = `UI09 三处焦点 ${host}`;
  const measurements: { phase: string; module: string; value: Awaited<ReturnType<typeof measureFocus>> }[] = [];
  async function sample(phase: "原始" | "更改" | "恢复", width: string) {
    async function record(module: string, button: Locator, previous: Locator) {
      const value = await measureFocus(button, previous);
      measurements.push({ phase, module, value });
      expect(value).toMatchObject({ keyboardFocus: true, token: width, outlineWidth: width, outlineStyle: "solid", density: "default" });
      if (process.env["HUHU_A09_ROOT"] && phase === "更改") await screen(page, `ui-focus-${host}-${module}.product.png`);
      return value;
    }
    await enter("设置");
    await page.getByTestId("settings-nav-appearance").click();
    const settingsValue = await record("Settings", reset, navWidth);
    await enter("邮件");
    const mailValue = await record("Mail", mail.getByRole("button", { name: "邮件设置", exact: true }), mail.getByRole("button", { name: "发件箱", exact: true }));
    await enter("任务");
    if (phase === "原始") await expect(submit).toBeDisabled();
    await title.fill(taskName);
    await expect(submit).toHaveAccessibleName("添加任务");
    await expect(submit).toHaveCSS("border-radius", "50%");
    const taskValue = await record("Tasks", submit, page.getByTestId("task-quick-target"));
    return [settingsValue, mailValue, taskValue];
  }

  try {
    const original = await sample("原始", "2px");
    const override = await page.addStyleTag({ content: ":root { --focus-width: 4px; }" });
    try {
      await enter("设置");
      await page.getByTestId("settings-nav-appearance").click();
      await appearance.getByRole("tab", { name: "紧凑", exact: true }).click();
      await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
      await navWidth.press("Tab");
      await expect(reset).toBeFocused();
      await expect(reset).toHaveCSS("outline-width", "4px");
      await reset.press("Enter");
      await expect(page.locator("html")).toHaveAttribute("data-density", "default");
      await expect(reset).toBeEnabled();
      const changed = await sample("更改", "4px");
      expect(changed).toEqual(original.map((value) => ({ ...value, token: "4px", outlineWidth: "4px" })));
    } finally {
      await override.evaluate((style) => style.remove());
    }
    expect(await sample("恢复", "2px")).toEqual(original);
    await submit.press("Enter");
    await expect(title).toHaveValue("");
    const rows = await call<{ title: string }[]>(page, "tasks.list", { category: "all" });
    expect(rows.filter(({ title }) => title === taskName)).toHaveLength(1);
  } finally {
    const filename = `${host}-focus-width.json`;
    const path = info.outputPath(filename);
    await writeFile(path, JSON.stringify(measurements, null, 2));
    await info.attach(filename, { path, contentType: "application/json" });
  }
}

for (const host of ["Electron", "Chromium Web"] as const) {
  test(`UI09 ${host} 单一焦点宽度在设置、邮件和任务间传播并恢复`, async ({ browserName: _browserName }, info) => {
    const desktop = await openApp({}, withPluginChoices({ mail: true }));
    let web: Browser | undefined;
    try {
      await engineReady(desktop.page);
      let page = desktop.page;
      if (host === "Electron") {
        const window = await desktop.app.browserWindow(page);
        await window.evaluate((native, viewport) => native.setContentSize(viewport.width, viewport.height), size);
      } else {
        const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "UI09 焦点验收");
        web = await chromium.launch();
        page = await web.newPage({ viewport: size });
        await connectWebWorkbench(page, access.link);
      }
      await verifyPropagation(page, info, host);
    } finally {
      try {
        await web?.close();
      } finally {
        await desktop.close();
      }
    }
  });
}
