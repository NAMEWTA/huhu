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
const size = 40 * 1024 * 1024;
const handle = "a52d113d-136d-4e92-9365-35fcf6a44557";
const revision = "a".repeat(64);

function downloadFixture(currentSize = size) {
  const requests: { capability: string; input: unknown }[] = [];
  const call = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as (typeof requests)[number];
    requests.push(body);
    const data =
      body.capability === "ssh.fileSessions.properties" ? { revision, type: "file", size: currentSize } : { handle };
    return Response.json({ ok: true, data });
  });
  const engine = new EngineClient(
    {
      baseUrl: "http://lan.test",
      vaultId: "vault",
      host: { kind: "browser", sessionId: "session", draftScopeId: "scope", generation: "generation" },
    },
    call,
  );
  return { call, requests, downloads: browserDownloads(engine) };
}

afterEach(() => vi.unstubAllGlobals());

test.each([undefined, "NotAllowedError"])("无保存选择器时把大文件交给原生下载管理器（%s）", async (failure) => {
  const openPicker = failure
    ? async () => {
        throw new DOMException("不可用", failure);
      }
    : undefined;
  const link = { href: "", download: "", click: vi.fn() };
  vi.stubGlobal("window", { showSaveFilePicker: openPicker });
  vi.stubGlobal("document", { createElement: () => link });
  const { downloads, requests } = downloadFixture();
  await downloads.start(session, "/tmp/test.bin", "test.bin", size);
  expect(requests).toMatchObject([
    {
      capability: "ssh.fileSessions.properties",
      input: { fileSessionId: session.fileSessionId, path: "/tmp/test.bin" },
    },
    {
      capability: "ssh.sftp.download.grant",
      input: { fileSessionId: session.fileSessionId, remotePath: "/tmp/test.bin", expectedRevision: revision },
    },
  ]);
  expect(downloads.snapshot()).toMatchObject([{ state: "submitted", bytes: 0 }]);
  expect(link.href).toBe("/api/v1/transfers/" + handle);
  expect(link.click).toHaveBeenCalledOnce();
});

test("保存选择器取消时不请求远端内容", async () => {
  vi.stubGlobal("window", {
    showSaveFilePicker: async () => {
      throw new DOMException("取消", "AbortError");
    },
  });
  const { call, downloads } = downloadFixture();
  await downloads.start(session, "/tmp/test.bin", "test.bin", size);
  expect(downloads.snapshot()).toMatchObject([{ state: "cancelled", bytes: 0 }]);
  expect(call).not.toHaveBeenCalled();
});

test("文件列表中的大小失效时不签发下载", async () => {
  vi.stubGlobal("window", {});
  const { call, downloads } = downloadFixture(size + 1);
  await downloads.start(session, "/tmp/changed.bin", "changed.bin", size);
  expect(downloads.snapshot()).toMatchObject([
    { state: "failed", bytes: 0, error: expect.stringContaining("远端文件已变化") },
  ]);
  expect(call).toHaveBeenCalledOnce();
});
