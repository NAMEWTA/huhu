import { chromium, expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  parseWebLocation,
  WEB_MODULE_ROUTES,
  type PublicHostStatus,
  type TaskDto,
  type WebBootstrap,
} from "../../../packages/contracts/src/index.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { fillDate } from "../helpers/date-fields.js";
import { lanDevice, lanMetrics, observeTaskEvents, peerConnections } from "../helpers/lan-client-metrics.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { fileRowAction, sshSessionPanel, sshSetting, sshSidebar } from "../ssh/workbench.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

type Metrics = Awaited<ReturnType<typeof lanMetrics>>;
const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
const viewport = { width: 1440, height: 960 };
const note = "联验笔记.md";
const text = "来自独立客户端的中文编辑。";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const seed = new Map([
  [note, Buffer.from("# LAN 笔记\n\n原始正文。\n")],
  ["图像.png", png],
  [
    "隔离预览.html",
    Buffer.from('<h1>隔离正文</h1><img src="./图像.png"><script>document.body.dataset.origin = self.origin;</script>'),
  ],
]);
const plugins = Object.fromEntries(
  ["notes", "tasks", "mail", "safe", "homecli", "ssh", "automations", "versioning", "ledger"].map((id) => [id, true]),
);
const password = "synthetic LAN safe passphrase";
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const navigate = (page: Page, module: string) =>
  page.locator(`[data-shell-rail-item][data-module-id="${module}"]`).click();

async function prepareDesktop(page: Page) {
  await engineReady(page);
  await navigate(page, "safe");
  await expect(page.getByTestId("safe-setup")).toBeVisible();
  await page.getByLabel("主密码", { exact: true }).fill(password);
  await page.getByLabel("确认主密码").fill(password);
  await page.getByLabel("我已了解").check();
  await page.getByRole("button", { name: "创建保险箱" }).click();
  await expect(page.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
  await page.getByRole("button", { name: "手动锁定" }).click();
  await expect(page.getByTestId("safe-locked")).toBeVisible();
  await navigate(page, "settings");
  await page.getByTestId("settings-nav-vault").click();
  return (await page.getByTestId("svault-id").innerText()).trim();
}

async function sessionProof(web: Page) {
  const { vaultId, hostVersion, webVersion, sessionId, generation, capabilities } = await web.evaluate(async () => {
    const response = await fetch("/api/v1/bootstrap", { cache: "no-store" });
    if (!response.ok) throw new Error("LAN 会话已失效");
    return (await response.json()) as WebBootstrap;
  });
  const names = capabilities.map(({ name }) => name);
  expect(names).toEqual(expect.arrayContaining(["notes.attach", "tasks.create", "safe.unlock", "host.status"]));
  expect(names).not.toContain("host.configure");
  expect(names).not.toContain("ssh.quickConnections.start");
  return { vaultId, hostVersion, webVersion, sessionSha256: sha256(sessionId), generation };
}

async function clipboard(web: Page, vaultId: string) {
  await navigate(web, "settings");
  await web.getByTestId("settings-nav-vault").click();
  await web.getByTestId("svault-copy").getByRole("button").click();
  const dialog = web.getByRole("dialog", { name: "手动复制" });
  const field = dialog.getByRole("textbox", { name: "待复制文本" });
  await expect(dialog).toContainText("当前页面无法访问剪贴板");
  await expect(field).toHaveValue(vaultId);
  await expect(field).toBeFocused();
  const selection = await field.evaluate((element: HTMLTextAreaElement) => [
    element.selectionStart,
    element.selectionEnd,
  ]);
  expect(selection).toEqual([0, vaultId.length]);
  await expect(web.getByTestId("svault-copy").locator(".hu-copy-feedback")).not.toHaveAttribute(
    "data-status",
    "success",
  );
  await field.press("Escape");
  await expect(dialog).toBeHidden();
  return { vaultId, selection };
}

async function notes(web: Page, vault: string, { measure }: Metrics) {
  await navigate(web, "notes");
  await web.getByTestId("notes-section-all").click();
  await treeItem(web, note).click();
  const editor = web.getByTestId("markdown-editor").locator(".ProseMirror").first();
  await expect(editor).toContainText("原始正文。");
  const body = () => readFileSync(path.join(vault, note), "utf8");
  await editor.press("Control+End");
  await measure("notesEditToDisk", async () => {
    await web.keyboard.insertText(text);
    await expect(editor).toContainText(text);
    await expect.poll(body).toContain(text);
  });
  await web.getByTestId("note-toolbar").getByRole("button", { name: "笔记操作" }).click();
  const choosing = web.waitForEvent("filechooser");
  await web.getByText("选择附件", { exact: true }).click();
  const picker = await choosing;
  await measure("notesAttachment", async () => {
    await picker.setFiles({ name: "lan.png", mimeType: "image/png", buffer: png });
    await expect.poll(body).toContain("attachments/lan.png");
    await expect
      .poll(() =>
        editor
          .locator("img")
          .first()
          .evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBe(1);
  });
  const bytes = readFileSync(path.join(vault, "attachments", "lan.png"));
  expect(bytes).toEqual(png);
  expect(body()).toContain(text);
  await treeItem(web, "隔离预览.html").click();
  const preview = web.getByTestId("html-preview-frame");
  const frame = preview.contentFrame();
  await expect(frame.getByRole("heading", { name: "隔离正文" })).toBeVisible();
  await expect(frame.locator("body")).toHaveAttribute("data-origin", "null");
  await expect.poll(() => frame.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  const direct = await web.context().newPage();
  try {
    await direct.goto(new URL((await preview.getAttribute("src"))!, web.url()).href);
    await expect(direct.locator("body")).toHaveAttribute("data-origin", "null");
  } finally {
    await direct.close();
  }
  return {
    text,
    savedSha256: sha256(body()),
    attachment: { bytes: bytes.length, sha256: sha256(bytes) },
    preview: { frameOrigin: "null", directOrigin: "null", imageWidth: 1 },
  };
}

async function tasks(
  web: Page,
  desktop: Page,
  { measure }: Metrics,
  events: Awaited<ReturnType<typeof observeTaskEvents>>,
  first: TaskDto,
) {
  const row = (id: string) => web.getByTestId("task-row").and(web.locator(`[data-task-id="${id}"]`));
  await measure("taskList", async () => {
    await navigate(web, "tasks");
    await expect(row(first.id)).toContainText(first.title);
    await expect(web.getByTestId("task-row")).toHaveCount(1);
  });
  const quick = web.getByTestId("task-quick-title");
  await quick.fill("HTTP 创建的任务");
  await quick.press("Enter");
  const created = web.getByTestId("task-row").filter({ hasText: "HTTP 创建的任务" });
  const id = (await created.getAttribute("data-task-id"))!;
  await created.getByTestId("task-open").click();
  const form = web.getByRole("region", { name: "任务详情 HTTP 创建的任务" }).getByTestId("task-detail-editor");
  const title = "HTTP 修改后的任务";
  await form.getByRole("textbox", { name: "任务名称" }).fill(title);
  await measure("taskEdit", async () => {
    await form.getByRole("textbox", { name: "任务名称" }).blur();
    await expect(web.getByTestId("task-save-state")).toHaveText("已保存");
    await expect(web.getByTestId("detail-title")).toHaveValue(title);
    await expect(row(id)).toContainText(title);
  });
  const saved = await call<TaskDto>(desktop, "tasks.read", { id });
  expect(saved).toMatchObject({ id, title });
  const original = events.connections.at(-1)!;
  await expect.poll(() => original.updates.some((item) => item.id === id)).toBe(true);
  const offlineAt = performance.now();
  const mark = await events.disconnect();
  const revised = await call<TaskDto>(desktop, "tasks.update", {
    id,
    expectedVersion: saved.version,
    patch: { title: "断线期间桌面修改" },
  });
  expect(revised).toMatchObject({ id, title: "断线期间桌面修改" });
  expect(revised.version).not.toBe(saved.version);
  await expect(row(id)).toContainText(title);
  let resumedAt = 0;
  const replay = () => events.connections.slice(mark).find((socket) => socket.updates.some((item) => item.id === id));
  await measure("eventRecovery", async () => {
    resumedAt = performance.now();
    await web.context().setOffline(false);
    await expect.poll(replay, { timeout: 15_000 }).toBeDefined();
    await expect(row(id)).toHaveCount(1);
    await expect(row(id)).toContainText(revised.title);
    await expect(web.getByTestId("detail-title")).toHaveValue(revised.title);
  });
  const socket = replay()!;
  expect(socket.epoch).toBe(original.hello);
  expect(socket.lastSeq).toBe(String(original.seq));
  const update = socket.updates.find((item) => item.id === id)!;
  expect(update.seq).toBeGreaterThan(Number(socket.lastSeq));
  expect(update.atMs).toBeGreaterThanOrEqual(resumedAt);
  return {
    id,
    title,
    version: saved.version,
    revisedTitle: revised.title,
    revisedVersion: revised.version,
    offlineMs: resumedAt - offlineAt,
    replayMs: update.atMs - resumedAt,
    replaySeq: update.seq,
    connections: structuredClone(events.connections),
  };
}

async function ledger(web: Page, desktop: Page) {
  await navigate(web, "ledger");
  const ledger = web.getByTestId("ledger-module");
  await ledger.getByRole("button", { name: "创建第一个账本" }).click();
  const book = web.getByRole("dialog", { name: "新建账本" });
  await book.getByLabel("账本名称").fill("LAN 账本");
  await book.getByLabel("首个资金账户").fill("银行");
  await book.getByRole("button", { name: "创建账本", exact: true }).click();
  await expect(book).toBeHidden();
  const { activeBookId: bookId } = await call<{ activeBookId: string }>(desktop, "ledger.books.list", {});
  const { businessDate } = await call<{ businessDate: string }>(desktop, "ledger.accounts.list", { bookId });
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
  const { rows } = await call<{ rows: { rule: { id: string; title: string }; plan: { intent: string } | null }[] }>(
    desktop,
    "ledger.recurring.list",
    { bookId },
  );
  const saved = rows.find(({ rule }) => rule.title === "LAN 固定支出");
  expect(saved?.rule.id).toMatch(uuidV4);
  expect(saved?.plan?.intent).toBe("enabled");
  return {
    bookId,
    ruleId: saved!.rule.id,
    title: saved!.rule.title,
    intent: saved!.plan!.intent,
    outcome: receipt.data.outcome,
  };
}

async function sshPreferences(web: Page) {
  await sshSetting(web, "设备与连接");
  const settings = web.getByTestId("ssh-settings");
  await settings.getByPlaceholder("搜索 SSH 设置").fill("终端关键词高亮");
  await settings.getByRole("button", { name: "添加高亮规则" }).click();
  await settings.getByRole("group", { name: "规则 1", exact: true }).getByLabel("规则内容").fill("LAN-highlighting");
  await settings.getByRole("button", { name: "保存设置", exact: true }).click();
  const rules = await web.evaluate(() => {
    const value = localStorage.getItem("huhu.ssh.device-preferences.v1");
    return value
      ? (JSON.parse(value) as { terminalHighlightRules: { id: string; pattern: string }[] }).terminalHighlightRules
      : [];
  });
  expect(rules).toEqual([expect.objectContaining({ id: expect.stringMatching(uuidV4), pattern: "LAN-highlighting" })]);

  await (await sshSidebar(web)).getByRole("button", { name: "快速连接" }).click();
  const quick = web.getByRole("dialog", { name: "快速连接" });
  await expect(quick.getByRole("status")).toContainText("当前连接无权临时连接");
  await expect(quick.getByRole("button", { name: "连接", exact: true })).toBeDisabled();
  await web.keyboard.press("Escape");
  await expect(quick).toBeHidden();
  return rules;
}

async function transfers(web: Page, desktop: Page, { measure, rpc }: Metrics) {
  const ssh = await startFakeSsh();
  try {
    const small = { name: "局域网小文件.bin", bytes: Buffer.alloc(4 * 1024 * 1024 + 17, 71) };
    const large = { name: "局域网大文件.bin", bytes: Buffer.alloc(40 * 1024 * 1024 + 17, 127) };
    ssh.fs.files.set("/home/test/" + large.name, large.bytes);
    const { hostId } = await call<{ hostId: string }>(desktop, "ssh.hosts.configure", {
      name: "LAN 传输测试",
      host: "127.0.0.1",
      port: ssh.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: "pw" }],
    });
    await navigate(web, "ssh");
    await web.getByTestId("ssh-module").getByRole("button", { name: "连接", exact: true }).last().click();
    const review = web.getByTestId("hostkey-dialog");
    await expect(review).toContainText(ssh.fingerprint);
    await review.getByRole("button", { name: "信任并连接", exact: true }).click();
    await expect(web.getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 20_000 });
    await sshSessionPanel(web, "文件");
    const files = web.getByTestId("files-panel");
    await files.getByRole("button", { name: "上传", exact: true }).click();
    const dialog = web.getByRole("dialog", { name: "上传文件", exact: true });
    await dialog
      .getByLabel("浏览器客户端文件")
      .setInputFiles({ name: small.name, mimeType: "application/octet-stream", buffer: small.bytes });
    await measure("upload", async () => {
      await dialog.getByRole("button", { name: "从浏览器上传" }).click();
      await expect(dialog.getByText("已发布 1 个文件。", { exact: true })).toBeVisible({ timeout: 30_000 });
    });
    const uploaded = ssh.fs.files.get("/home/test/" + small.name)!;
    const chunks = rpc.filter((name) => name === "ssh.transfers.upload.chunk").length;
    expect(chunks).toBeGreaterThan(1);
    expect(uploaded.length).toBe(small.bytes.length);
    expect(sha256(uploaded)).toBe(sha256(small.bytes));
    await dialog.getByRole("button", { name: "关闭", exact: true }).click();

    const downloads = [];
    for (const sample of [small, large]) {
      const download = await measure(sample === small ? "downloadSmall" : "downloadLarge", async () => {
        const pending = web.waitForEvent("download");
        await fileRowAction(files, sample.name, "下载");
        const item = await pending;
        await expect(files.getByText("已提交浏览器下载，可在下载列表查看进度", { exact: true }).first()).toBeVisible();
        expect(await item.failure()).toBeNull();
        return item;
      });
      const url = new URL(download.url());
      expect(url.origin).toBe(new URL(web.url()).origin);
      expect(url.pathname).toMatch(/^\/api\/v1\/transfers\/[\w-]+$/);
      expect(download.suggestedFilename()).toBe(sample.name);
      // Read the completed remote artifact after timing, outside the page heap.
      const hash = createHash("sha256");
      let bytes = 0;
      for await (const chunk of await download.createReadStream()) {
        hash.update(chunk);
        bytes += chunk.length;
      }
      const digest = hash.digest("hex");
      expect(bytes).toBe(sample.bytes.length);
      expect(digest).toBe(sha256(sample.bytes));
      const reuseStatus = await web.evaluate(async (target) => (await fetch(target)).status, url.href);
      expect(reuseStatus).toBe(404);
      downloads.push({ name: sample.name, bytes, sha256: digest, reuseStatus });
    }
    const grants = rpc.filter((name) => name === "ssh.sftp.download.grant").length;
    expect(grants).toBe(2);
    expect(rpc).not.toContain("ssh.sftp.download");
    const rules = await sshPreferences(web);
    return { hostId, rules, upload: { chunks, bytes: uploaded.length, sha256: sha256(uploaded) }, grants, downloads };
  } finally {
    await ssh.close();
  }
}

async function deepLinks(web: Page, { cdp }: Metrics, origin: string) {
  expect(WEB_MODULE_ROUTES).toHaveLength(15);
  const insets = { top: 20, right: 4, bottom: 16, left: 4 };
  const observations = [];
  for (const width of [320, 390]) {
    await web.setViewportSize({ width, height: 844 });
    for (const { segment, module } of WEB_MODULE_ROUTES) {
      const url = new URL("/" + segment, origin).href;
      const surface = web.locator(`.shell-main-body.hu-module-${module}`);
      expect((await web.goto(url))?.status()).toBe(200);
      await expect(surface).toBeVisible();
      expect((await web.reload())?.status()).toBe(200);
      await expect(surface).toBeVisible();
      const current = new URL(web.url());
      expect(current.origin).toBe(origin);
      expect(parseWebLocation(current.pathname)?.module).toBe(module);
      await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets });
      const shell = web.locator(".hu-app");
      await expect(shell).toHaveCSS("padding-top", insets.top + "px");
      const layout = await shell.evaluate((element) => {
        const style = getComputedStyle(element);
        const rect = (selector: string) => element.querySelector(selector)!.getBoundingClientRect();
        const main = rect('[data-region="content"]');
        return {
          width: innerWidth,
          overflow: Math.max(
            document.documentElement.scrollWidth - innerWidth,
            element.scrollWidth - element.clientWidth,
          ),
          padding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].map(parseFloat),
          top: rect('[data-testid="window-titlebar"]').top,
          left: main.left,
          right: innerWidth - main.right,
          bottom: innerHeight - main.bottom,
        };
      });
      expect(layout.width).toBe(width);
      expect(layout.overflow).toBe(0);
      expect(layout.padding).toEqual([insets.top, insets.right, insets.bottom, insets.left]);
      for (const edge of ["left", "right", "top", "bottom"] as const)
        expect(layout[edge]).toBeGreaterThanOrEqual(insets[edge]);
      if (module === "notes") {
        const browser = web.getByRole("dialog", { name: "笔记列表" });
        await expect(browser).toBeVisible();
        await web.keyboard.press("Escape");
        await expect(browser).toBeHidden();
      }
      await web.getByTestId("workbench-nav-button").click();
      await expect(web.getByTestId("rail-module-" + module)).toHaveAttribute("aria-current", "page");
      await web.keyboard.press("Escape");
      await expect(web.getByTestId("workbench-drawer")).toBeHidden();
      observations.push({ module, segment, reloaded: current.pathname, layout });
    }
  }
  return { insets, observations };
}

test("旅程 4 · 独立 LAN Chromium 跨模块读写与 F05 基线", async () => {
  test.skip(!process.env.HUHU_LAN_PEER, "由 tests/e2e/helpers/run-lan-client-baseline.sh 创建隔离网络和另一客户端");
  test.setTimeout(360_000);
  const device = lanDevice();
  const evidence: Record<string, unknown> = {
    device,
    viewport,
    samplesPerPhase: 1,
    timing:
      "Wall ms from Playwright action to asserted result. Startup begins with a fresh context on an already running browser and Host. Native downloads end at browser completion, before artifact readback.",
    networkBytes:
      "CDP encoded HTTP completions, request bodies and received WS payloads during each window. Native transfer lengths and SHA-256 are recorded separately.",
    files: Array.from(seed, ([name, bytes]) => ({ name, bytes: bytes.length, sha256: sha256(bytes) })),
    plugins,
  };
  const desktop = await openApp(
    {},
    withPluginChoices(plugins, (vault) => {
      for (const [name, bytes] of seed) writeFileSync(path.join(vault, name), bytes);
    }),
  );
  try {
    const vaultId = await prepareDesktop(desktop.page);
    const first = await call<TaskDto>(desktop.page, "tasks.create", { type: "human", title: "固定样本任务" });
    evidence.initialTask = { id: first.id, title: first.title, version: first.version, count: 1 };
    const bind = device.host.address;
    const status = await call<PublicHostStatus>(desktop.page, "host.configure", { enabled: true, bind, port: 0 });
    if (status.state !== "running") throw new Error("LAN 公开 Host 未启动");
    const { origin, link, id } = await createWebAccess(desktop.page, status, "独立 LAN 客户端");
    expect(origin).toBe(`http://${bind}:${status.port}`);
    const browser = await chromium.connect(`ws://${device.client.address}:${process.env.HUHU_LAN_ENDPOINT}`, {
      timeout: 15_000,
    });
    try {
      const control = await browser.newBrowserCDPSession();
      const command = await control.send("Browser.getBrowserCommandLine");
      const exceptions = command.arguments.filter((arg) =>
        /^--(unsafely-treat-insecure-origin-as-secure|disable-web-security)(=|$)/.test(arg),
      );
      evidence.browser = { version: browser.version(), exceptions };
      expect(exceptions).toEqual([]);
      const profile = await browser.newContext({
        viewport,
        acceptDownloads: true,
        deviceScaleFactor: 1,
        locale: "zh-CN",
        timezoneId: "Asia/Taipei",
      });
      const web = await profile.newPage();
      web.setDefaultTimeout(20_000);
      const errors: string[] = [];
      web.on("pageerror", (error) => errors.push(error.name));
      evidence.pageErrors = errors;
      const metrics = await lanMetrics(web);
      evidence.phases = metrics.phases;
      const events = await observeTaskEvents(web);
      const keyField = web.getByLabel("网页访问密钥", { exact: true });
      const address = await metrics.measure("startupToLoginForm", async () => {
        const response = await web.goto(origin);
        expect(response?.status()).toBe(200);
        await expect(keyField).toBeVisible({ timeout: 20_000 });
        return response!.serverAddr();
      });
      expect(address).toEqual({ ipAddress: bind, port: status.port });
      await keyField.fill(new URLSearchParams(new URL(link).hash.slice(1)).get("key")!);
      await metrics.measure("loginToWorkbench", async () => {
        const response = web.waitForResponse(
          (reply) => reply.url() === origin + "/api/v1/session" && reply.request().method() === "POST",
        );
        await web.getByRole("button", { name: "登录", exact: true }).click();
        expect((await response).status()).toBe(204);
        await expect(web.getByTestId("home-dashboard")).toBeVisible({ timeout: 20_000 });
        await expect.poll(() => events.connections.at(-1)?.hello).toBeTruthy();
      });
      const established = peerConnections(status.port, device.client.address);
      evidence.listener = { origin, address, established, webKeyId: id };
      expect(established).toBeGreaterThan(0);
      const context = await web.evaluate(() => ({
        origin: location.origin,
        hash: location.hash,
        secure: isSecureContext,
        randomUUID: typeof crypto.randomUUID,
        getRandomValues: typeof crypto.getRandomValues,
        clipboard: typeof navigator.clipboard,
        savePicker: typeof Reflect.get(window, "showSaveFilePicker"),
        nativeHost: typeof window.huhuHost,
        dpr: devicePixelRatio,
        logicalCpus: navigator.hardwareConcurrency,
        userAgent: navigator.userAgent,
      }));
      evidence.context = context;
      expect(context).toMatchObject({
        origin,
        hash: "",
        secure: false,
        randomUUID: "undefined",
        getRandomValues: "function",
        clipboard: "undefined",
        savePicker: "undefined",
        nativeHost: "undefined",
        dpr: 1,
      });
      const initialSession = await sessionProof(web);
      expect(initialSession.vaultId).toBe(vaultId);
      evidence.initialSession = initialSession;
      evidence.clipboard = await test.step("手动复制同一 Vault ID", () => clipboard(web, vaultId));
      evidence.notes = await test.step("中文编辑、附件回读与隔离预览", () => notes(web, desktop.vault, metrics));
      evidence.tasks = await test.step("任务双向读写与断线补发", () =>
        tasks(web, desktop.page, metrics, events, first));
      await navigate(web, "safe");
      await expect(web.getByTestId("safe-locked")).toBeVisible();
      await web.getByLabel("主密码", { exact: true }).fill(password);
      await web.getByRole("button", { name: "解锁保险箱", exact: true }).click();
      await expect(web.getByTestId("safe-new")).toBeEnabled({ timeout: 15_000 });
      evidence.safeUnlocked = true;
      evidence.ledger = await test.step("固定收支 UUID 与启用回执", () => ledger(web, desktop.page));
      evidence.ssh = await test.step("SSH 分块上传、流式下载和高亮规则", () => transfers(web, desktop.page, metrics));
      evidence.routes = await test.step("两种窄屏下逐模块深链刷新和安全区", () => deepLinks(web, metrics, origin));
      evidence.finalSession = await sessionProof(web);
      expect(evidence.finalSession).toEqual(initialSession);
      expect(errors).toEqual([]);
      evidence.completed = true;
    } finally {
      await browser.close();
      await call(desktop.page, "access.keys.revoke", { id });
    }
  } finally {
    try {
      const file = "/evidence/lan-client-baseline.json";
      writeFileSync(file, JSON.stringify(evidence, null, 2) + "\n");
      await test.info().attach("lan-client-baseline", { path: file, contentType: "application/json" });
    } finally {
      await desktop.close();
    }
  }
});
