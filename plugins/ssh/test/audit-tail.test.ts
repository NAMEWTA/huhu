import { mkdtemp, mkdir, open, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { SshManager, type AuditEntry } from "../src/engine/manager.js";

const dirs: string[] = [];
const month = "2026-12.ndjson";
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(dirs.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-ssh-audit-tail-"));
  dirs.push(root);
  const local = path.join(root, "audit");
  await mkdir(local);
  const external = path.join(root, "public-audit");
  const manager = new SshManager({
    hosts: { list: () => [] },
    knownHostsFile: path.join(root, "known_hosts"),
    auditDir: local,
    externalAudit: { directory: external, vaultInstance: "fixture-vault" },
    now: () => new Date("2026-12-20T10:00:00Z"),
    withManagedAuth: async () => {
      throw new Error("the audit reader must never establish a connection");
    },
    publish: () => {},
  });
  return { local, external, manager };
}

const row = (hostId: string, action: string, detail = ""): AuditEntry => ({
  at: "2026-12-20T10:00:00.000Z",
  hostId,
  action,
  detail,
  result: "ok",
});
const encoded = (items: AuditEntry[]) => items.map((entry) => JSON.stringify(entry)).join("\n");

test("最近两条 SSH 审计从真实月文件尾部异步取回，不读取较早的绝大部分字节", async () => {
  const { local, manager } = await fixture();
  const filename = path.join(local, month);
  const records = Array.from({ length: 9_000 }, (_, index) => row("other", String(index), "x".repeat(110)));
  records.push(row("selected", "first"), row("other", "ignore"), row("selected", "second"));
  await writeFile(filename, encoded(records) + "\n");
  const probe = await open(filename, "r");
  const size = (await probe.stat()).size;
  const prototype = Object.getPrototypeOf(probe) as { read: (...args: unknown[]) => unknown };
  await probe.close();
  const reads = vi.spyOn(prototype, "read");
  const pending = manager.auditList("selected", 2);
  expect(pending).toBeInstanceOf(Promise);
  expect((await pending).map((item) => item.action)).toEqual(["second", "first"]);
  const calls = reads.mock.calls.map((args) => ({ length: args[2], position: args[3] }));
  expect(calls.length).toBeGreaterThan(0);
  expect(
    calls.every(
      ({ length, position }) =>
        typeof length === "number" && length > 0 && typeof position === "number" && position >= size - 128 * 1024,
    ),
  ).toBe(true);
  expect(calls.reduce((sum, call) => sum + Number(call.length), 0)).toBeLessThanOrEqual(128 * 1024);
});

test("稀疏筛选跨多个块保留完整 UTF-8、空行和没有最终换行的最后记录", async () => {
  const { local, manager } = await fixture();
  const first = row("target", "最早", "跨边界🦉".repeat(18_111));
  const recent = row("target", "最后", "汉字🍊");
  const many = Array.from({ length: 2_700 }, (_, index) => row("other", String(index), "无关".repeat(18)));
  await writeFile(
    path.join(local, month),
    JSON.stringify(first) + "\n\n" + encoded(many) + "\r\n" + JSON.stringify(recent),
  );
  expect(await manager.auditList("target", 2)).toEqual([recent, first]);
});

test("没有本月文件返回空；读取中的迹线中止时不能交付部分审计", async () => {
  const { local, manager } = await fixture();
  expect(await manager.auditList()).toEqual([]);
  await writeFile(path.join(local, month), encoded([row("one", "entry")]));
  const controller = new AbortController();
  const pending = manager.auditList(undefined, 2, controller.signal);
  const reason = new Error("test request cancelled");
  controller.abort(reason);
  await expect(pending).rejects.toBe(reason);
});

test("外部审计在异步读取后重核主体和获准路由，不向结果投射内部细节", async () => {
  const { manager } = await fixture();
  const initial = new Map([
    ["h1", { routeRevision: "r1" }],
    ["h2", { routeRevision: "r2" }],
  ]);
  const current = vi.fn(
    () =>
      new Map([
        ["h1", { routeRevision: "r-new" }],
        ["h2", { routeRevision: "r2" }],
      ]),
  );
  manager.recordExternalAudit("owner-a", { hostId: "h1", routeRevision: "r1" }, "connect", "ok");
  manager.recordExternalAudit("owner-a", { hostId: "h2", routeRevision: "r2" }, "exec", "ok");
  manager.recordExternalAudit("owner-b", { hostId: "h2", routeRevision: "r2" }, "exec", "failed");
  const result = await manager.externalAuditList(
    "owner-a",
    initial,
    undefined,
    10,
    current,
    new AbortController().signal,
  );
  expect(current).toHaveBeenCalledOnce();
  expect(result).toEqual([row("h2", "exec")]);
  expect(Object.keys(result[0]!).sort()).toEqual(["action", "at", "detail", "hostId", "result"]);
});

test("对读取范围中的损坏记录失败，不把原始审计内容当作错误文本发给调用方", async () => {
  const { local, manager } = await fixture();
  await writeFile(path.join(local, month), encoded([row("one", "good")]) + "\n{BROKEN_SYNTHETIC_AUDIT}\n");
  const pending = manager.auditList(undefined, 5);
  await expect(pending).rejects.toThrow("SSH 审计日志记录无效");
  await expect(pending).rejects.not.toThrow("BROKEN_SYNTHETIC_AUDIT");
});
