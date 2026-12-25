import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

type Handler = (
  event: { senderFrame: { url: string } },
  value: unknown,
  clearAfterMs: unknown,
  vaultId?: unknown,
) => Promise<void> | undefined;

const mocks = vi.hoisted(() => ({
  ready: Promise.withResolvers<void>(),
  handlers: new Map<string, Handler>(),
  clipboard: {
    writeText: vi.fn<(text: string) => Promise<void>>(),
    readText: vi.fn<() => Promise<string>>(),
    clear: vi.fn(),
  },
}));

// The main process reads the last vault on startup. Give this test its own empty profile.
const profile = path.join(tmpdir(), `huhu-clipboard-${randomUUID()}`);

vi.mock("electron", () => ({
  app: {
    commandLine: { getSwitchValue: () => "", appendSwitch: vi.fn() },
    getPath: () => profile,
    requestSingleInstanceLock: () => true,
    whenReady: () => mocks.ready.promise,
    on: vi.fn(),
  },
  BrowserWindow: class {
    once = vi.fn();
    on = vi.fn();
    webContents = { on: vi.fn(), setWindowOpenHandler: vi.fn() };
    loadURL = vi.fn(async () => undefined);
  },
  clipboard: mocks.clipboard,
  protocol: { registerSchemesAsPrivileged: vi.fn(), handle: vi.fn() },
  ipcMain: { handle: (channel: string, handler: Handler) => mocks.handlers.set(channel, handler) },
  powerMonitor: { on: vi.fn() },
  dialog: {},
}));
vi.mock("../src/main/app-menu.js", () => ({ installAppMenu: () => undefined }));
vi.mock("../src/main/window-chrome.js", () => ({
  installWindowChrome: () => ({ attach() {} }),
  nativeTitleOptions: () => ({}),
}));
vi.mock("../src/main/preview-session.js", () => ({
  previewSchemePrivileges: {},
  registerPreviewHandlers: vi.fn(),
  hardenWindowForPreview: vi.fn(),
}));

vi.stubEnv("HUHU_VAULT", undefined);
await import("../src/main/index.js");
// Run the main-process startup once, as Electron does after its own ready event.
mocks.ready.resolve();
await mocks.ready.promise;
await new Promise((resolve) => setTimeout(resolve, 0));
vi.unstubAllEnvs();

beforeEach(() => {
  vi.useFakeTimers();
  mocks.clipboard.writeText.mockReset().mockResolvedValue(undefined);
  mocks.clipboard.readText.mockReset().mockResolvedValue("");
  mocks.clipboard.clear.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

const copy = (value: string, clearAfterMs = 30_000) =>
  mocks.handlers.get("huhu:copyText")!(
    { senderFrame: { url: "huhu-app://workbench/desktop.html" } },
    value,
    clearAfterMs,
  )!;

test("复制 IPC 等待异步写入，从成功时起计时并等待异步读回", async () => {
  const write = Promise.withResolvers<void>();
  const read = Promise.withResolvers<string>();
  const finished = vi.fn();
  mocks.clipboard.writeText.mockReturnValueOnce(write.promise);
  mocks.clipboard.readText.mockReturnValueOnce(read.promise);
  const copied = copy("合成密码").then(finished);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(finished).not.toHaveBeenCalled();
  expect(mocks.clipboard.readText).not.toHaveBeenCalled();

  write.resolve();
  await copied;
  await vi.advanceTimersByTimeAsync(29_999);
  expect(mocks.clipboard.readText).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(mocks.clipboard.readText).toHaveBeenCalledTimes(1);
  expect(mocks.clipboard.clear).not.toHaveBeenCalled();

  read.resolve("合成密码");
  await vi.advanceTimersByTimeAsync(0);
  expect(mocks.clipboard.clear).toHaveBeenCalledTimes(1);
});

test("异步拒绝返回给 IPC 调用者，成功重试且保留用户后来复制的内容", async () => {
  const denied = new Error("剪贴板拒绝写入");
  mocks.clipboard.writeText.mockRejectedValueOnce(denied);
  await expect(copy("写入失败")).rejects.toBe(denied);
  expect(vi.getTimerCount()).toBe(0);

  await copy("合成密码");
  mocks.clipboard.readText.mockResolvedValueOnce("用户随后复制的内容");
  await vi.advanceTimersByTimeAsync(30_000);
  expect(mocks.clipboard.readText).toHaveBeenCalledTimes(1);
  expect(mocks.clipboard.clear).not.toHaveBeenCalled();
});

test("旧计时器正在读取时重复制同一值，旧清理发生在新写入之前", async () => {
  const read = Promise.withResolvers<string>();
  mocks.clipboard.readText.mockReturnValueOnce(read.promise);
  await copy("同一合成密码");
  await vi.advanceTimersByTimeAsync(30_000);

  const newer = copy("同一合成密码", 0);
  await vi.advanceTimersByTimeAsync(0);
  expect(mocks.clipboard.writeText).toHaveBeenCalledTimes(1);

  read.resolve("同一合成密码");
  await newer;
  expect(mocks.clipboard.clear).toHaveBeenCalledTimes(1);
  expect(mocks.clipboard.clear.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.clipboard.writeText.mock.invocationCallOrder[1]!,
  );
  expect(vi.getTimerCount()).toBe(0);
});

test("原 Vault 已关闭的等待中路径复制在真正队列写入前拒绝，不碰剪贴板", async () => {
  const previous = Promise.withResolvers<void>();
  mocks.clipboard.writeText.mockReturnValueOnce(previous.promise);
  const first = copy("合成的普通文本", 0);
  const scoped = mocks.handlers.get("huhu:copyText")!(
    { senderFrame: { url: "huhu-app://workbench/desktop.html" } },
    "合成路径.md",
    undefined,
    "已关闭的合成Vault",
  )!;
  const rejected = expect(scoped).rejects.toThrow("原 Vault 已关闭或已切换");
  await vi.advanceTimersByTimeAsync(0);
  expect(mocks.clipboard.writeText).toHaveBeenCalledTimes(1);
  previous.resolve();
  await first;
  await rejected;
  expect(mocks.clipboard.writeText).toHaveBeenCalledExactlyOnceWith("合成的普通文本");
  expect(mocks.clipboard.clear).not.toHaveBeenCalled();
});
