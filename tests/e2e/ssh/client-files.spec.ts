import { chromium, expect, test, type Browser } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { ConnectionStatus } from "../../../plugins/ssh/src/shared/trust.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openApp } from "../helpers/launch.js";
import { browserBinary, desktopCall, localWebLink, sshSessionPanel } from "./workbench.js";

test("D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件", async () => {
  test.skip(!browserBinary, "需要 Playwright Chromium");
  test.setTimeout(60_000);
  const password = randomUUID();
  const server = await startFakeSsh({ password });
  const { page, close } = await openApp();
  let browser: Browser | undefined;
  let releaseSecondPage: (() => void) | undefined;
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const { hostId } = await desktopCall<{ hostId: string }>(page, "ssh.hosts.configure", {
      name: "浏览器上传夹具",
      host: "127.0.0.1",
      port: server.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      credentials: [{ purpose: "password", action: "replace", value: password }],
    });
    await desktopCall(page, "ssh.connect", { hostId, background: true });
    const state = async () => (await desktopCall<ConnectionStatus[]>(page, "ssh.connections.status")).find((item) => item.hostId === hostId);
    await expect.poll(async () => (await state())?.state).toBe("waiting");
    const pending = await state();
    if (pending?.state !== "waiting") throw new Error("缺少测试主机的首次指纹");
    await desktopCall(page, "ssh.hostKey.decide", { attemptId: pending.attemptId, hop: 0, promptId: pending.prompt.promptId, accept: true });
    await expect.poll(async () => (await state())?.state).toBe("connected");

    const link = await localWebLink(page);
    browser = await chromium.launch({ executablePath: browserBinary });
    const web = await browser.newPage({ acceptDownloads: true });
    await web.addInitScript(() => Object.defineProperty(window, "showSaveFilePicker", { value: undefined }));
    await web.goto(link);
    await web.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const ssh = web.getByTestId("ssh-module");
    await ssh.getByRole("button", { name: "切换到连接", exact: true }).click();
    await sshSessionPanel(web, "文件");
    const files = ssh.getByTestId("files-panel");
    await expect(files).toBeVisible();
    await expect(files.getByTestId("files-upload-from")).toHaveCount(0);
    const bytes = Buffer.concat([Buffer.alloc(300 * 1024, 252), Buffer.from([0, 255, 2])]);
    await files.getByRole("button", { name: "上传", exact: true }).click();
    const upload = web.getByRole("dialog", { name: "上传文件", exact: true });
    const selected = upload.getByLabel("浏览器客户端文件");
    const label = "中文 文件.bin";
    const remote = "/home/test/" + label;
    await selected.setInputFiles([
      { name: label, mimeType: "application/octet-stream", buffer: bytes },
      { name: "空文件.txt", mimeType: "text/plain", buffer: Buffer.alloc(0) },
    ]);
    await upload.getByRole("button", { name: "从浏览器上传" }).click();
    await expect(upload.getByText("已发布 2 个文件。", { exact: true })).toBeVisible();
    expect(server.fs.files.get(remote)).toEqual(bytes);
    expect(server.fs.files.get("/home/test/空文件.txt")?.length).toBe(0);

    const replacement = Buffer.from("different local file");
    await selected.setInputFiles([
      { name: label, mimeType: "application/octet-stream", buffer: replacement },
      { name: "空文件.txt", mimeType: "text/plain", buffer: replacement },
    ]);
    await upload.getByRole("button", { name: "从浏览器上传" }).click();
    const conflict = web.getByRole("dialog", { name: "远端已有同名文件" });
    await conflict.getByLabel("将此操作用于本批次后续的同名文件").check();
    await conflict.getByRole("button", { name: "保留两者" }).click();
    await expect(upload.getByText("已发布 2 个文件。", { exact: true })).toBeVisible();
    expect(server.fs.files.get(remote)).toEqual(bytes);
    expect(server.fs.files.get("/home/test/中文 文件 (1).bin")).toEqual(replacement);
    expect(server.fs.files.get("/home/test/空文件.txt")?.length).toBe(0);
    expect(server.fs.files.get("/home/test/空文件 (1).txt")).toEqual(replacement);

    await upload.getByRole("button", { name: "关闭", exact: true }).click();
    async function download() {
      await files.getByRole("button", { name: `${label} 的操作`, exact: true }).click();
      await web.getByRole("button", { name: "下载", exact: true }).click();
    }
    const downloading = web.waitForEvent("download");
    await download();
    await expect(files.getByText("已提交浏览器保存", { exact: true })).toBeVisible();
    const downloaded = await downloading;
    expect(downloaded.suggestedFilename()).toBe(label);
    const actual = await downloaded.path();
    expect(actual).toBeTruthy();
    expect(await readFile(actual!)).toEqual(bytes);

    type ReadPage = { fileSessionId: string; transferId: string; offset: number };
    const reads: ReadPage[] = [];
    const cancellations: Omit<ReadPage, "offset">[] = [];
    const hold = new Promise<void>((resolve) => {
      releaseSecondPage = resolve;
    });
    let publications = 0;
    web.on("download", () => publications++);
    await web.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (request?.capability === "ssh.sftp.cancel") cancellations.push(request.input);
      if (request?.capability !== "ssh.sftp.download") return route.continue();
      reads.push(request.input as ReadPage);
      if (request.input.offset === 0) return route.continue();
      await hold;
      await route.abort().catch(() => undefined);
    });
    await download();
    await expect.poll(() => reads.length).toBe(2);
    const [first, second] = reads;
    expect(second).toMatchObject({ fileSessionId: first!.fileSessionId, transferId: first!.transferId, offset: 256 * 1024 });
    await expect(files.getByRole("progressbar", { name: `${label} 下载进度` })).toHaveAttribute("value", String(256 * 1024));
    await sshSessionPanel(web, "隧道");
    await sshSessionPanel(web, "文件");
    await files.getByRole("button", { name: `取消下载 ${label}` }).click();
    await expect(files.getByText("已取消下载", { exact: true })).toBeVisible();
    expect(cancellations).toMatchObject([{ fileSessionId: first!.fileSessionId, transferId: first!.transferId }]);
    expect(publications).toBe(0);

    releaseSecondPage?.();
    await web.unroute("**/api/v1/call");
    let modified = false;
    server.fs.timestamps.set(remote, 1_701_234_567);
    await web.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON();
      if (!modified && request?.capability === "ssh.sftp.download" && request.input.offset > 0) {
        modified = true;
        server.fs.files.set(remote, Buffer.alloc(bytes.length, 151));
      }
      await route.continue();
    });
    await download();
    await expect(files.getByRole("alert").filter({ hasText: "整文件摘要不符" })).toBeVisible();
    expect(modified).toBe(true);
    expect(publications).toBe(0);
  } finally {
    releaseSecondPage?.();
    await browser?.close();
    await close();
    await server.close();
  }
});
