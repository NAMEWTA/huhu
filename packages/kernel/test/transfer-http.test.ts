import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { request as httpRequest, type IncomingMessage } from "node:http";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { errors } from "@huhu/contracts";
import { exportPackage, importPackage, Vault } from "@huhu/vault";
import { expect, test } from "vitest";
import { publicTransferFixture } from "./fixtures/public-transfer.js";

const endpoint = (handle: string) => `/api/v1/transfers/${handle}`;
const octetStream = "application/octet-stream";

test("授权下载只允许同一 Web 会话、同一方向成功领取一次，UTF-8 文件名和 MIME 安全", async () => {
  const f = await publicTransferFixture();
  const first = await f.login();
  const second = await f.login();
  const handle = f.handles.issue({
    direction: "download",
    session: first.principal,
    filename: "folder\\账单\r\n. zip",
    size: 4,
    contentType: "application/zip",
    async *read() {
      yield Buffer.from("data");
    },
  });
  expect(handle).toMatch(/^[\da-f-]+$/);
  const url = endpoint(handle);
  expect((await f.request(url)).status).toBe(401);
  expect((await f.request(url, { headers: { cookie: second.cookie } })).status).toBe(404);
  expect(
    (
      await f.request(url, {
        method: "PUT",
        headers: { origin: f.origin, cookie: first.cookie, "content-type": octetStream },
      })
    ).status,
  ).toBe(404);
  expect((await f.request(url, { method: "HEAD", headers: { cookie: first.cookie } })).status).toBe(405);
  const same = { headers: { cookie: first.cookie } };
  const results = await Promise.all([f.request(url, same), f.request(url, same)]);
  expect(results.map(({ status }) => status).sort()).toEqual([200, 404]);
  const file = results.find(({ status }) => status === 200)!;
  expect(file.headers.get("content-type")).toBe("application/zip");
  expect(file.headers.get("content-length")).toBe("4");
  expect(file.headers.get("content-disposition")).toBe(
    "attachment; filename=\"__. zip\"; filename*=UTF-8''%E8%B4%A6%E5%8D%95.%20zip",
  );
  expect(file.headers.get("x-content-type-options")).toBe("nosniff");
  expect(file.headers.get("cache-control")).toBe("no-store");
  expect(await file.text()).toBe("data");
  expect((await f.request(endpoint(randomUUID()), same)).status).toBe(404);

  const activeContent = f.handles.issue({
    direction: "download",
    session: first.principal,
    filename: "page.html",
    contentType: "text/html",
    async *read() {
      yield Buffer.from("<h1>local file");
      yield Buffer.from("</h1>");
    },
  });
  const response = await f.request(endpoint(activeContent), same);
  expect(response.headers.get("content-type")).toBe(octetStream);
  expect(response.headers.has("content-length")).toBe(false);
  expect(await response.text()).toBe("<h1>local file</h1>");
});

test("未领取句柄到期，并且被撤销的源和会话在独立层失效", async () => {
  const f = await publicTransferFixture(40);
  const { cookie, principal } = await f.login();
  const create = (resourceSignal?: AbortSignal) =>
    f.handles.issue({
      direction: "download",
      session: principal,
      filename: "empty",
      size: 0,
      ...(resourceSignal && { resourceSignal }),
      async *read() {},
    });
  const expired = create();
  await delay(60);
  expect((await f.request(endpoint(expired), { headers: { cookie } })).status).toBe(404);

  const source = new AbortController();
  const revoked = create(source.signal);
  source.abort();
  expect((await f.request(endpoint(revoked), { headers: { cookie } })).status).toBe(404);
  const session = create();
  f.revokeKey();
  expect((await f.request(endpoint(session), { headers: { cookie } })).status).toBe(401);
});

test("下载在模块核对前保留最后一块，版本错误和真实会话撤销中途断开", async () => {
  const f = await publicTransferFixture();
  const { cookie, principal } = await f.login();
  const changed = f.handles.issue({
    direction: "download",
    filename: "changed",
    size: 4,
    session: principal,
    async *read() {
      yield Buffer.from("data");
      throw errors.versionConflict("changed");
    },
  });
  const invalid = await f.request(endpoint(changed), { headers: { cookie } });
  expect(invalid.status).toBe(409);
  expect(invalid.headers.has("content-disposition")).toBe(false);

  let cleanup!: () => void;
  const closed = new Promise<void>((resolve) => {
    cleanup = resolve;
  });
  const inflight = f.handles.issue({
    direction: "download",
    session: principal,
    filename: "withheld",
    size: 12,
    async *read(signal) {
      try {
        yield Buffer.from("one!");
        yield Buffer.from("two!");
        await delay(15_000, undefined, { signal });
      } finally {
        cleanup();
      }
    },
  });
  const response = await f.request(endpoint(inflight), { headers: { cookie } });
  expect(response.status).toBe(200);
  const fullBody = expect(response.arrayBuffer()).rejects.toThrow();
  const logout = await f.request("/api/v1/session", { method: "DELETE", headers: { origin: f.origin, cookie } });
  expect(logout.status).toBe(204);
  await fullBody;
  await closed;
});

test("暂停读取的 HTTP 客户端产生背压，断开后立即关闭模块读取器", async () => {
  const f = await publicTransferFixture();
  const { cookie, principal } = await f.login();
  const block = Buffer.alloc(64 * 1024);
  const blocks = 1024;
  let produced = 0;
  let closeReader!: () => void;
  const closed = new Promise<void>((resolve) => {
    closeReader = resolve;
  });
  const handle = f.handles.issue({
    direction: "download",
    session: principal,
    filename: "bounded.bin",
    size: blocks * block.length,
    async *read() {
      try {
        while (produced < blocks) {
          produced++;
          yield block;
        }
      } finally {
        closeReader();
      }
    },
  });
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    const req = httpRequest(f.origin + endpoint(handle), { headers: { cookie } }, resolve);
    req.on("error", reject);
    req.end();
  });
  response.on("error", () => undefined);
  try {
    response.pause();
    await delay(40);
    expect(produced).toBeGreaterThan(0);
    expect(produced).toBeLessThan(blocks);
  } finally {
    response.destroy();
  }
  await closed;
});

test("上传把完整的私有暂存文件交给实际数据包导入，确认结束后清理", async () => {
  const f = await publicTransferFixture();
  const { cookie, principal } = await f.login();
  const source = path.join(f.root, "source");
  const archive = path.join(f.root, "fixture.zip");
  const destination = path.join(f.root, "restored");
  mkdirSync(source);
  await (await Vault.open(source, { create: true })).close();
  writeFileSync(path.join(source, "transfer-sentinel.md"), "上传 ZIP 回执");
  await exportPackage(source, archive);
  const bytes = readFileSync(archive);
  const handle = f.handles.issue({
    direction: "upload",
    session: principal,
    maxBytes: bytes.length,
    expectedSize: bytes.length,
    async complete(file, signal) {
      expect(file.size).toBe(bytes.length);
      expect(path.dirname(path.dirname(file.path))).toBe(f.stagingRoot);
      if (process.getuid) expect(statSync(file.path).mode & 0o777).toBe(0o600);
      signal.throwIfAborted();
      return importPackage(file.path, destination, { regenerateId: true });
    },
  });
  const url = endpoint(handle);
  expect((await f.request(url, { headers: { cookie } })).status).toBe(404);
  const init = { method: "PUT", body: bytes, headers: { cookie, "content-type": octetStream } };
  expect((await f.request(url, init)).status).toBe(403);
  const done = await f.request(url, { ...init, headers: { ...init.headers, origin: f.origin } });
  expect(done.status).toBe(200);
  expect(await done.json()).toMatchObject({ ok: true });
  expect(readFileSync(path.join(destination, "transfer-sentinel.md"), "utf8")).toBe("上传 ZIP 回执");
  expect(readdirSync(f.stagingRoot)).toEqual([]);
});

test("上传提交后撤权需按原句柄核对，明确版本冲突保留 409", async () => {
  const f = await publicTransferFixture();
  const { cookie, principal } = await f.login();
  const send = (handle: string) =>
    f.request(endpoint(handle), {
      method: "PUT",
      headers: { cookie, origin: f.origin, "content-type": octetStream },
      body: "data",
    });
  for (const conflict of [true, false]) {
    const source = new AbortController();
    const handle = f.handles.issue({
      direction: "upload",
      session: principal,
      resourceSignal: source.signal,
      maxBytes: 16,
      async complete() {
        if (conflict) throw errors.versionConflict("next");
        source.abort();
        return { published: true };
      },
    });
    const response = await send(handle);
    expect(response.status).toBe(conflict ? 409 : 403);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: {
        code: conflict ? "VERSION_CONFLICT" : "PERMISSION_DENIED",
        retryable: false,
        details: { handle, outcome: conflict ? "rejected" : "unknown" },
      },
    });
  }
  expect(readdirSync(f.stagingRoot)).toEqual([]);
});
test("分块超限、暂存失败和发送端中断均不会交回不完整上传", async () => {
  const f = await publicTransferFixture();
  const { cookie, principal } = await f.login();
  const headers = { cookie, origin: f.origin, "content-type": octetStream };
  let accepted = 0;
  const create = () =>
    f.handles.issue({
      direction: "upload",
      session: principal,
      maxBytes: 8,
      async complete() {
        accepted++;
      },
    });
  const declared = await f.request(endpoint(create()), { method: "PUT", headers, body: "123456789" });
  expect(await declared.clone().json()).toMatchObject({ ok: false, error: { details: { outcome: "rejected" } } });
  expect(declared.status).toBe(413);

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(Buffer.from("1234"));
      controller.enqueue(Buffer.from("56789"));
      controller.close();
    },
  });
  const chunked: RequestInit & { duplex: "half" } = { method: "PUT", headers, body, duplex: "half" };
  const exceeded = await f.request(endpoint(create()), chunked);
  expect(exceeded.status).toBe(413);
  expect(readdirSync(f.stagingRoot)).toEqual([]);

  const fullDisk = f.handles.issue({
    direction: "upload",
    session: principal,
    maxBytes: 8,
    async complete() {
      throw Object.assign(new Error("fixture storage exhausted"), { code: "ENOSPC" });
    },
  });
  expect((await f.request(endpoint(fullDisk), { method: "PUT", headers, body: "1234" })).status).toBe(507);
  expect(readdirSync(f.stagingRoot)).toEqual([]);

  const req = httpRequest(f.origin + endpoint(create()), { method: "PUT", headers });
  req.on("error", () => undefined);
  req.write("1234");
  try {
    await expect.poll(() => readdirSync(f.stagingRoot).length).toBe(1);
  } finally {
    req.destroy();
  }
  await expect.poll(() => readdirSync(f.stagingRoot)).toEqual([]);
  rmdirSync(f.stagingRoot);
  const storageError = await f.request(endpoint(create()), { method: "PUT", headers, body: "1234" });
  expect(storageError.status).toBe(500);
  expect(accepted).toBe(0);
});
