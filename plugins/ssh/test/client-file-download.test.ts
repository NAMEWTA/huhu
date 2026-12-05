import { createHash } from "node:crypto";
import { EngineClient } from "@huhu/workbench";
import { afterEach, expect, test, vi } from "vitest";
import type { FileSession } from "../src/shared/files.js";
import { browserDownloads } from "../src/ui/client-file-download.js";

const session: FileSession = {
  fileSessionId: "d6444e57-cd58-4e99-aae1-95eba8a33080",
  hostId: "host",
  connectionId: "connection",
  name: "SSH fixture",
  host: "example.test",
  user: "fixture",
  port: 22,
  state: "ready",
};

function downloadFixture() {
  const payload = Buffer.from([0, 1, 255]);
  const digest = createHash("sha256").update(payload).digest("hex");
  const call = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const { capability } = JSON.parse(String(init?.body)) as { capability: string };
    const data =
      capability === "ssh.fileSessions.open"
        ? { ...session, fileSessionId: "a52d113d-136d-4e92-9365-35fcf6a44557" }
        : capability === "ssh.sftp.download"
          ? { dataBase64: payload.toString("base64"), size: payload.length, nextOffset: payload.length, revision: "revision", sha256: digest, fileSha256: digest, eof: true }
          : null;
    return Response.json({ ok: true, data });
  });
  const engine = new EngineClient({ baseUrl: "http://lan.test", vaultId: "vault", host: { kind: "browser", sessionId: "session", draftScopeId: "scope", generation: "generation" } }, call);
  return { call, payload, downloads: browserDownloads(engine) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test.each([undefined, "NotAllowedError"])("保存选择器不可用时通过浏览器提交已校验的小文件（%s）", async (failure) => {
  vi.useFakeTimers();
  const openPicker = failure
    ? async () => {
        throw new DOMException("不可用", failure);
      }
    : undefined;
  const link = { href: "", download: "", click: vi.fn() };
  vi.stubGlobal("window", { showSaveFilePicker: openPicker, setTimeout });
  vi.stubGlobal("document", { createElement: () => link });
  const objectUrl = vi.spyOn(URL, "createObjectURL");
  const revoke = vi.spyOn(URL, "revokeObjectURL");
  const { downloads, payload } = downloadFixture();
  await downloads.start(session, "/tmp/test.bin", "test.bin", payload.length);
  expect(downloads.snapshot()).toMatchObject([{ state: "done", bytes: payload.length }]);
  expect(link.download).toBe("test.bin");
  expect(link.click).toHaveBeenCalledOnce();
  expect(Buffer.from(await objectUrl.mock.calls[0]![0].arrayBuffer())).toEqual(payload);
  await vi.runOnlyPendingTimersAsync();
  expect(revoke).toHaveBeenCalledWith(link.href);
});

test("保存选择器取消时不请求远端内容", async () => {
  vi.stubGlobal("window", {
    showSaveFilePicker: async () => {
      throw new DOMException("取消", "AbortError");
    },
  });
  const { call, downloads, payload } = downloadFixture();
  await downloads.start(session, "/tmp/test.bin", "test.bin", payload.length);
  expect(downloads.snapshot()).toMatchObject([{ state: "cancelled", bytes: 0 }]);
  expect(call).not.toHaveBeenCalled();
});

test("缺少保存选择器时在请求远端内容前拒绝超过内存上限的文件", async () => {
  vi.stubGlobal("window", {});
  const { call, downloads } = downloadFixture();
  await downloads.start(session, "/tmp/too-big.bin", "too-big.bin", 32 * 1024 * 1024 + 1);
  expect(downloads.snapshot()).toMatchObject([{ state: "failed", bytes: 0, error: expect.stringContaining("32 MiB") }]);
  expect(call).not.toHaveBeenCalled();
});
