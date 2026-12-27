import { chromium, expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:https";
import { networkInterfaces, tmpdir } from "node:os";
import path from "node:path";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import {
  webKeyLink,
  type AccessKeyCreateResult,
  type PublicHostStatus,
} from "../../../packages/contracts/src/public-host.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { startWebOAuthIssuer } from "../../../plugins/mail/test/fixtures/web-oauth.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import type { ConnectionStatus } from "../../../plugins/ssh/src/shared/trust.js";
import { openApp, rmTree } from "../helpers/launch.js";
import { engineCall } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { browserBinary, fileRowAction, sshSessionPanel } from "../ssh/workbench.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const image = "图像.png";

async function login(page: Page, status: PublicHostStatus, key: AccessKeyCreateResult) {
  const link = webKeyLink(status, key.token);
  if (!link) throw new Error("公开 Host 没有可用访问链接");
  try {
    await page.goto(link);
  } catch {
    throw new Error("无法以测试 Web Key 登录");
  }
  await expect(page.getByRole("button", { name: "设置", exact: true }).first()).toBeVisible({ timeout: 20_000 });
}

const enable = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first().click();

test("无保存器大文件与数据包", async () => {
  test.setTimeout(120_000);
  const bind = Object.values(networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .find(
      ({ family, internal, address }) => family === "IPv4" && !internal && !address.startsWith("169.254."),
    )?.address;
  if (!bind || !browserBinary) throw new Error("需要实际非回环 IPv4 与 Chromium");
  const ssh = await startFakeSsh();
  const desktop = await openApp({}, (vault) => {
    seedPluginPreferences(vault, { ssh: true, notes: true });
    writeFileSync(path.join(vault, "包内说明.md"), "Web 导出和恢复联验。\n");
  });
  try {
    await engineReady(desktop.page);
    const { hostId } = await call<{ hostId: string }>(desktop.page, "ssh.hosts.configure", {
      name: "LAN 下载测试",
      host: "127.0.0.1",
      port: ssh.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: "pw" }],
    });
    await call(desktop.page, "ssh.connect", { hostId, background: true });
    const state = async () =>
      (await call<ConnectionStatus[]>(desktop.page, "ssh.connections.status", {})).find(
        (entry) => entry.hostId === hostId,
      );
    await expect.poll(async () => (await state())?.state).toBe("waiting");
    const waiting = await state();
    if (waiting?.state !== "waiting") throw new Error("缺少 SSH 测试主机指纹");
    await call(desktop.page, "ssh.hostKey.decide", {
      attemptId: waiting.attemptId,
      hop: waiting.prompt.hop,
      promptId: waiting.prompt.promptId,
      accept: true,
    });
    await expect.poll(async () => (await state())?.state).toBe("connected");
    const samples = [
      { name: "局域网小文件.bin", bytes: Buffer.alloc(4 * 1024 * 1024 + 17, 71) },
      { name: "局域网大文件.bin", bytes: Buffer.alloc(40 * 1024 * 1024 + 17, 127) },
    ];
    for (const { name, bytes } of samples) ssh.fs.files.set("/home/test/" + name, bytes);
    const status = await call<PublicHostStatus>(desktop.page, "host.configure", { enabled: true, bind, port: 0 });
    const key = await call<AccessKeyCreateResult>(desktop.page, "access.keys.create", {
      name: "LAN 文件验收",
      purpose: "web",
    });
    const browser = await chromium.launch({ executablePath: browserBinary });
    try {
      const web = await browser.newPage({ acceptDownloads: true, viewport: { width: 1360, height: 900 } });
      await login(web, status, key);
      expect(await web.evaluate(() => [isSecureContext, typeof Reflect.get(window, "showSaveFilePicker")])).toEqual([
        false,
        "undefined",
      ]);
      await enable(web, "远程连接");
      await web.getByTestId("ssh-module").getByRole("button", { name: "切换到连接", exact: true }).click();
      await sshSessionPanel(web, "文件");
      const files = web.getByTestId("files-panel");
      const performance = await web.context().newCDPSession(web);
      const heapBytes = async () => {
        const { usedSize, backingStorageSize } = await performance.send("Runtime.getHeapUsage");
        return usedSize + backingStorageSize;
      };
      const measurements: { bytes: number; rendererGrowth: number; digest: string }[] = [];
      const rpc: string[] = [];
      web.on("request", (req) => {
        if (req.method() === "POST" && new URL(req.url()).pathname === "/api/v1/call")
          rpc.push(req.postDataJSON()?.capability);
      });
      for (const { name, bytes } of samples) {
        const before = await heapBytes();
        let peak = before;
        const sample = () =>
          heapBytes().then((size) => {
            peak = Math.max(peak, size);
          });
        const monitor = setInterval(() => {
          void sample().catch(() => undefined);
        }, 25);
        try {
          const downloading = web.waitForEvent("download");
          await fileRowAction(files, name, "下载");
          const download = await downloading;
          await expect(
            files.getByText("已提交浏览器下载，可在下载列表查看进度", { exact: true }).first(),
          ).toBeVisible();
          expect(new URL(download.url()).pathname).toMatch(/^\/api\/v1\/transfers\/[\w-]+$/);
          expect(download.suggestedFilename()).toBe(name);
          expect(await download.failure()).toBeNull();
          await sample();
          const content = readFileSync((await download.path())!);
          expect(content.byteLength).toBe(bytes.byteLength);
          const digest = sha256(content);
          expect(digest).toBe(sha256(bytes));
          expect((await web.request.get(download.url())).status()).toBe(404);
          measurements.push({ bytes: bytes.byteLength, rendererGrowth: peak - before, digest });
        } finally {
          clearInterval(monitor);
        }
      }
      expect(measurements[1]!.rendererGrowth).toBeLessThan(16 * 1024 * 1024);
      await test.info().attach("browser download measurements", {
        body: JSON.stringify(measurements),
        contentType: "application/json",
      });
      expect(rpc.filter((name) => name === "ssh.sftp.download.grant")).toHaveLength(2);
      expect(rpc).not.toContain("ssh.sftp.download");

      await enable(web, "设置");
      await web.getByTestId("settings-nav-data").click();
      await web.getByTestId("settings-storage").getByRole("tab", { name: "导出与迁移" }).click();
      await web.getByTestId("package-filename").fill("LAN 客户端数据.zip");
      const bundleDownload = web.waitForEvent("download");
      await web.getByRole("button", { name: "下载到本机", exact: true }).click();
      const bundle = await bundleDownload;
      expect(bundle.suggestedFilename()).toBe("LAN 客户端数据.zip");
      expect(await bundle.failure()).toBeNull();

      await web.getByTestId("package-destination").selectOption("server");
      await web.getByTestId("package-filename").fill("LAN 服务器数据.zip");
      await web.getByRole("button", { name: "保存到服务器", exact: true }).click();
      await expect(web.getByTestId("package-export-result")).toContainText("已保存到服务器");

      const restore = web.getByRole("button", { name: "导入到服务器新 Vault", exact: true });
      await web.getByTestId("package-restore-name").fill("从本机上传恢复");
      await web.getByTestId("package-file").setInputFiles([]);
      await expect(restore).toBeDisabled();
      await web.getByTestId("package-file").setInputFiles({
        name: "LAN 客户端数据.zip",
        mimeType: "application/zip",
        buffer: readFileSync((await bundle.path())!),
      });
      const upload = web.waitForRequest(
        (req) => req.method() === "PUT" && new URL(req.url()).pathname.startsWith("/api/v1/transfers/"),
      );
      await restore.click();
      expect((await upload).headers()["content-type"]).toBe("application/octet-stream");
      await expect(web.getByTestId("package-import-result")).toContainText("从本机上传恢复");

      await web.getByTestId("package-source").selectOption("server");
      await web.getByTestId("package-server-source").selectOption("LAN 服务器数据.zip");
      await web.getByTestId("package-restore-name").fill("从服务器恢复");
      await restore.click();
      await expect(web.getByTestId("package-import-result")).toContainText("从服务器恢复");
      const address = (await web.getByTestId("package-import-result").innerText()).split("服务器新 Vault ").at(-1)!;
      expect(readFileSync(path.join(address, "包内说明.md"), "utf8")).toBe("Web 导出和恢复联验。\n");
    } finally {
      await browser.close();
      await call(desktop.page, "access.keys.revoke", { id: key.id });
    }
  } finally {
    await desktop.close();
    await ssh.close();
  }
});

test("隔离预览与邮箱回调", async () => {
  test.setTimeout(120_000);
  if (!browserBinary) throw new Error("需要 Playwright Chromium");
  const root = mkdtempSync(path.join(tmpdir(), "huhu-p2-web-"));
  const vault = path.join(root, "vault");
  const device = path.join(root, "device");
  mkdirSync(vault);
  mkdirSync(device);
  seedPluginPreferences(vault, { notes: true, mail: true });
  writeFileSync(path.join(vault, image), png);
  writeFileSync(
    path.join(vault, "隔离预览.html"),
    `<h1>隔离正文</h1><img src="./${image}"><script>document.body.dataset.origin = self.origin;</script>`,
  );
  writeFileSync(path.join(vault, "附件测试.md"), "# 从文件选择器插入附件\n");
  const provider = await startWebOAuthIssuer();
  const imap = await openImapFixture({
    acceptOAuth: (email, token) => email === "mail-fixture@example.test" && token === "fixture-access",
  });
  provider.issuer.protocol = {
    imap: { host: "127.0.0.1", port: imap.port, security: "none" },
    smtp: { host: "127.0.0.1", port: 465, security: "tls" },
  };
  const cert = path.resolve(import.meta.dirname, "../../../plugins/mail/test/fixtures/loopback-cert.pem");
  let targetPort = 0;
  const proxy = createServer(
    { cert: readFileSync(cert), key: readFileSync(cert.replace("cert.pem", "key.pem")) },
    (req, res) => {
      const upstream = request(
        { hostname: "127.0.0.1", port: targetPort, method: req.method, path: req.url, headers: req.headers },
        (reply) => {
          res.writeHead(reply.statusCode ?? 502, reply.headers);
          reply.pipe(res);
        },
      );
      upstream.on("error", () => res.writeHead(502).end());
      req.pipe(upstream);
    },
  );
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  const address = proxy.address();
  if (!address || typeof address === "string") throw new Error("HTTPS 反代未启动");
  const origin = "https://127.0.0.1:" + address.port;
  let engine: RunningEngine | undefined;
  try {
    engine = await boot({
      vaultPath: vault,
      webAssetsDir: path.resolve(import.meta.dirname, "../../../apps/web/dist"),
      desktopUserData: device,
      moduleCredentialProtection: new TestProtection(device),
      create: true,
      mailOAuth: {
        hostLabel: "Controlled OAuth fixture",
        openBrowser: async () => {
          throw new Error("Web OAuth unexpectedly invoked desktop");
        },
        issuers: {},
        webIssuers: { gmail: provider.issuer },
      },
    });
    const status = await engineCall<PublicHostStatus>(engine, "host.configure", {
      enabled: true,
      bind: "127.0.0.1",
      port: 0,
      publicOrigin: origin,
    });
    if (status.state !== "running") throw new Error("HTTPS 测试 Host 未启动");
    targetPort = status.port;
    const key = await engineCall<AccessKeyCreateResult>(engine, "access.keys.create", {
      name: "预览 OAuth 测试",
      purpose: "web",
    });
    const browser = await chromium.launch({ executablePath: browserBinary });
    try {
      const context = await browser.newContext({
        ignoreHTTPSErrors: true,
        acceptDownloads: true,
        viewport: { width: 1360, height: 900 },
      });
      const web = await context.newPage();
      const lan = await browser.newPage({ viewport: { width: 1360, height: 900 } });
      const { publicOrigin: _publicOrigin, ...lanStatus } = status;
      await login(lan, lanStatus, key);
      await enable(lan, "邮件");
      await lan.getByRole("button", { name: "添加第一个邮箱" }).click();
      const lanDialog = lan.getByRole("dialog", { name: "添加邮箱" });
      await lanDialog.locator('select[name="provider"]').selectOption("gmail");
      await lanDialog.locator('input[name="email"]').fill("mail-fixture@example.test");
      await lanDialog.getByRole("button", { name: "下一步" }).click();
      await expect(lanDialog).toContainText("此 Host 未配置 Web OAuth 回调");
      await expect(lanDialog.getByRole("button", { name: "开始 OAuth 授权" })).toBeDisabled();
      await lan.close();
      await login(web, status, key);
      await enable(web, "知识库");
      await web.getByTestId("notes-section-all").click();
      await treeItem(web, "隔离预览.html").click();
      const frame = web.frameLocator('[data-testid="html-preview-frame"]');
      await expect(frame.getByRole("heading", { name: "隔离正文" })).toBeVisible();
      await expect(frame.locator("body")).toHaveAttribute("data-origin", "null");
      await expect
        .poll(() => frame.locator("img").evaluate((element: HTMLImageElement) => element.naturalWidth))
        .toBe(1);
      const previewUrl = await web.getByTestId("html-preview-frame").getAttribute("src");
      const direct = await web.context().newPage();
      await direct.goto(new URL(previewUrl!, origin).href);
      await expect(direct.locator("body")).toHaveAttribute("data-origin", "null");
      await direct.close();

      await treeItem(web, "附件测试.md").click();
      const prose = web.getByTestId("markdown-editor").locator('.ProseMirror[contenteditable="true"]');
      await expect(prose).toContainText("从文件选择器插入附件");
      const chooseAttachment = async () => {
        await web.getByTestId("note-toolbar").getByRole("button", { name: "笔记操作" }).click();
        const menu = web.getByRole("menu", { name: "文件操作菜单" });
        const item = menu.getByRole("menuitem", { name: "选择附件", exact: true });
        await expect(item).toBeEnabled();
        const [chooser] = await Promise.all([web.waitForEvent("filechooser", { timeout: 10000 }), item.click()]);
        return chooser;
      };
      await (await chooseAttachment()).setFiles([]);
      // The closing layer is inert before ActionMenu releases its dispatch guard.
      // A second invocation starts when the previous menu has actually exited.
      await expect(web.locator("[data-notes-toolbar-menu]")).toHaveCount(0);
      await expect(web.getByTestId("markdown-editor").locator("img")).toHaveCount(0);
      await (await chooseAttachment()).setFiles({ name: image, mimeType: "image/png", buffer: png });
      await expect(web.getByTestId("markdown-editor").locator("img")).toBeVisible();

      await enable(web, "邮件");
      await web.getByRole("button", { name: "添加第一个邮箱" }).click();
      const dialog = web.getByRole("dialog", { name: "添加邮箱" });
      await dialog.locator('select[name="provider"]').selectOption("gmail");
      await dialog.locator('input[name="email"]').fill("mail-fixture@example.test");
      await dialog.getByRole("button", { name: "下一步" }).click();
      await expect(dialog.getByText(origin + "/mail/oauth/callback", { exact: true })).toBeVisible();

      const providerRequests: string[] = [];
      await web.context().route("https://provider.example.test/authorize?**", async (route) => {
        providerRequests.push(route.request().url());
        await route.fulfill({
          contentType: "text/html; charset=utf-8",
          body: "<title>授权测试提供方</title><h1>授权测试提供方</h1>",
        });
      });
      const popupRequest = web.context().waitForEvent("page");
      await dialog.getByRole("button", { name: "开始 OAuth 授权" }).click();
      const popup = await popupRequest;
      await expect(popup.getByRole("heading", { name: "授权测试提供方" })).toBeVisible();
      expect(await popup.evaluate(() => window.opener === null)).toBe(true);
      const callback = provider.callback(providerRequests[0]!);
      const wrong = new URL(callback);
      wrong.searchParams.set("state", "wrong");
      expect((await popup.goto(wrong.href))?.status()).toBe(400);
      expect((await popup.goto(callback.href))?.status()).toBe(200);
      expect((await popup.goto(callback.href))?.status()).toBe(400);
      await expect(dialog).toBeHidden();
      await expect(web.getByText("mail-fixture@example.test", { exact: true }).first()).toBeVisible();
      expect(provider.exchanges).toHaveLength(1);
    } finally {
      await browser.close();
    }
  } finally {
    await engine?.shutdown();
    await new Promise<void>((resolve) => proxy.close(() => resolve()));
    await imap.close();
    await provider.close();
    rmTree(root);
  }
});
