import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { openApp, root as desktopRoot } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const exec = promisify(execFile);
const session = process.env["HUHU_UI09_IME"];
type Composition = { type: string; data: string; trusted: boolean };
type CreateRequest = { capability: string; input: { title: string }; intentKey: string };

test("UI09 Linux Electron 真实中文候选确认、创建失败保留原稿与单次重试", async ({
  browserName: _browserName,
}, info) => {
  test.skip(
    process.platform !== "linux" || !session,
    "通过 tests/e2e/helpers/ui09-ime/run.sh 在私有 Xvfb 和 IBus 中运行",
  );
  test.setTimeout(90_000);
  if (!session || !/^\/tmp\/huhu-ui09-ime\.[A-Za-z0-9]+$/.test(session))
    throw new Error("需要输入法夹具的独立会话目录");
  expect(process.env["HOME"]).toBe(path.join(session, "home"));
  expect(process.env["XAUTHORITY"]).toBe(path.join(session, "Xauthority"));
  expect(process.env["IBUS_ADDRESS"]).toBe(`unix:path=${session}/runtime/ibus.sock`);
  expect(process.env["DISPLAY"]).toMatch(/^:\d+$/);
  const desktop = await openApp({ XDG_RUNTIME_DIR: path.join(session, "runtime") });
  const { page } = desktop;
  const title = page.getByTestId("task-quick-title").filter({ visible: true });
  const submit = page.getByTestId("task-quick-send").filter({ visible: true });
  const events: Composition[] = [];
  const attempts: CreateRequest[] = [];
  const failure = "UI09 本次写入未执行，请重试";
  let allowRetry!: () => void;
  const retryGate = new Promise<void>((resolve) => {
    allowRetry = resolve;
  });
  const evidence: {
    build?: unknown;
    engine?: string;
    window?: { xid: number; pid: number };
    candidate?: string;
    afterConfirmation?: { requests: number; tasks: number };
    afterFailure?: { message: string; draft: string; tasks: number };
    taskId?: string;
  } = {};
  try {
    evidence.build = JSON.parse(await readFile(path.join(desktopRoot, "out/build-info.json"), "utf8"));
    await engineReady(page);
    const window = await desktop.app.browserWindow(page);
    const native = await window.evaluate((win) => {
      win.setContentSize(1280, 800);
      win.show();
      win.focus();
      win.focusOnWebView();
      return { xid: win.getNativeWindowHandle().readUInt32LE(0), pid: process.pid };
    });
    evidence.window = native;
    await page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "任务", exact: true })
      .click();
    await page.exposeFunction("ui09Composition", (event: Composition) => events.push(event));
    await title.evaluate((input) => {
      const observer = window as unknown as { ui09Composition(event: Composition): Promise<void> };
      for (const type of ["compositionstart", "compositionupdate", "compositionend"] as const) {
        input.addEventListener(
          type,
          (event) => {
            void observer.ui09Composition({ type, data: (event as CompositionEvent).data, trusted: event.isTrusted });
          },
          true,
        );
      }
    });
    const tasks = () => call<{ id: string; title: string }[]>(page, "tasks.list", { category: "all" });
    expect(await tasks()).toHaveLength(0);
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      if (request.method() !== "POST") return route.continue();
      const body = request.postDataJSON() as CreateRequest;
      if (body.capability !== "tasks.create") return route.continue();
      attempts.push({ capability: body.capability, input: body.input, intentKey: body.intentKey });
      if (attempts.length === 1)
        return route.fulfill({ json: { ok: false, error: { code: "INTERNAL", message: failure } } });
      if (attempts.length === 2) await retryGate;
      await route.continue();
    });

    await title.click();
    await exec("ibus", ["engine", "libpinyin"], { timeout: 5000 });
    evidence.engine = (await exec("ibus", ["engine"], { timeout: 5000 })).stdout.trim();
    expect(evidence.engine).toBe("libpinyin");
    const keys = async (input: "nihao" | "space" | "Return") => {
      await expect(title).toBeFocused();
      await exec(path.join(session, "keys"), [String(native.xid), String(native.pid), input], { timeout: 5000 });
    };
    await keys("nihao");
    await expect
      .poll(() => events.some((event) => event.type === "compositionupdate" && event.data === "你好" && event.trusted))
      .toBe(true);
    expect(events[0]).toMatchObject({ type: "compositionstart", trusted: true });
    expect(events.some((event) => event.type === "compositionend")).toBe(false);
    expect(attempts).toHaveLength(0);
    const screenshot = info.outputPath("ibus-candidate.png");
    await exec("import", ["-window", "root", screenshot], { timeout: 5000 });
    await info.attach("ibus-candidate.png", { path: screenshot, contentType: "image/png" });
    // Intelligent Pinyin selects its first Chinese candidate with Space.
    await keys("space");
    await expect.poll(() => events.at(-1)?.type).toBe("compositionend");
    const candidate = events.at(-1)!.data;
    expect(candidate).toBe("你好");
    evidence.candidate = candidate;
    await expect(title).toHaveValue(candidate);
    evidence.afterConfirmation = { requests: attempts.length, tasks: (await tasks()).length };
    expect(evidence.afterConfirmation).toEqual({ requests: 0, tasks: 0 });

    await keys("Return");
    const alert = page.getByRole("alert").filter({ hasText: failure });
    await expect(alert).toBeVisible();
    evidence.afterFailure = {
      message: await alert.innerText(),
      draft: await title.inputValue(),
      tasks: (await tasks()).length,
    };
    expect(evidence.afterFailure).toMatchObject({ draft: candidate, tasks: 0 });
    expect(attempts).toHaveLength(1);

    await keys("Return");
    await expect.poll(() => attempts.length).toBe(2);
    await expect(submit).toBeDisabled();
    await keys("Return");
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    expect(attempts).toHaveLength(2);
    allowRetry();
    await expect(title).toHaveValue("");
    const rows = await tasks();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.title).toBe(candidate);
    evidence.taskId = rows[0]!.id;
    await expect(
      page
        .locator(`[data-task-id="${rows[0]!.id}"]`)
        .getByRole("button", { name: `打开任务 ${candidate}`, exact: true }),
    ).toBeVisible();
    expect(attempts[0]!.intentKey).toBeTruthy();
    expect(attempts[0]!.input.title).toBe(candidate);
    expect(attempts).toEqual([attempts[0], attempts[0]]);
  } finally {
    allowRetry();
    try {
      const record = info.outputPath("linux-ibus-composition-and-retry.json");
      await writeFile(record, JSON.stringify({ ...evidence, events, attempts }, null, 2));
      await info.attach("linux-ibus-composition-and-retry.json", { path: record, contentType: "application/json" });
    } finally {
      await desktop.close();
    }
  }
});
