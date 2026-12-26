import type { FileHandle } from "node:fs/promises";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { SshManager } from "../src/engine/manager.js";

const observed = vi.hoisted(() => new Map<string, (handle: FileHandle) => void>());
vi.mock("node:fs/promises", async (load) => {
  const fs = await load<typeof import("node:fs/promises")>();
  return {
    ...fs,
    open: async (...args: Parameters<typeof fs.open>) => {
      const handle = await fs.open(...args);
      if (typeof args[0] === "string") observed.get(args[0])?.(handle);
      return handle;
    },
  };
});

const dirs: string[] = [];
afterEach(async () => {
  observed.clear();
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

function barrier() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function fixture() {
  const dir = await mkdtemp(path.join(tmpdir(), "huhu-own-audit-lifetime-"));
  dirs.push(dir);
  const file = path.join(dir, "2026-12.ndjson");
  await writeFile(
    file,
    JSON.stringify({ at: "fixture", hostId: "test-host", action: "exec", result: "ok", detail: "" }) + "\n",
  );
  const manager = new SshManager({
    hosts: { list: () => [] },
    knownHostsFile: path.join(dir, "known_hosts"),
    auditDir: dir,
    now: () => new Date("2026-12-20T10:00:00Z"),
    publish: () => {},
    withManagedAuth: async () => {
      throw new Error("unexpected SSH connection");
    },
  });
  return { file, manager };
}

test.each(["read", "close"] as const)(
  "取消发生在真实文件 %s 完成与调用方取得结果之间时，不交付数据",
  async (method) => {
    const { file, manager } = await fixture();
    const reached = barrier();
    const release = barrier();
    const controller = new AbortController();
    const reason = new Error("revoked while the file operation was pending");
    let closes = 0;
    observed.set(file, (handle) => {
      const close = handle.close.bind(handle);
      handle.close = async () => {
        await close();
        closes++;
        if (method === "close") {
          reached.resolve();
          await release.promise;
        }
      };
      if (method === "read") {
        const read = handle.read.bind(handle);
        Object.defineProperty(handle, "read", {
          value: async (...args: unknown[]) => {
            const sampled = await Reflect.apply(read, handle, args);
            reached.resolve();
            await release.promise;
            return sampled;
          },
        });
      }
    });
    const pending = manager.auditList("test-host", 1, controller.signal);
    // A completion before the hook fires must fail, not hang silently.
    await Promise.race([
      reached.promise,
      pending.then(() => {
        throw new Error("did not observe the file operation");
      }),
    ]);
    controller.abort(reason);
    release.resolve();
    await expect(pending).rejects.toBe(reason);
    expect(closes).toBe(1);
  },
);

test("错误记录已失败时，关闭期间的取消不覆盖原错误，真实描述符仍释放", async () => {
  const { file, manager } = await fixture();
  await writeFile(file, "{INVALID_SYNTHETIC_AUDIT}\n");
  const reached = barrier();
  const release = barrier();
  const controller = new AbortController();
  let closes = 0;
  observed.set(file, (handle) => {
    const close = handle.close.bind(handle);
    handle.close = async () => {
      await close();
      closes++;
      reached.resolve();
      await release.promise;
    };
  });
  const pending = manager.auditList(undefined, 1, controller.signal);
  await Promise.race([
    reached.promise,
    pending.then(() => {
      throw new Error("did not observe descriptor close");
    }),
  ]);
  controller.abort(new Error("late cancellation"));
  release.resolve();
  await expect(pending).rejects.toThrow("SSH 审计日志记录无效");
  expect(closes).toBe(1);
});

test("内容和关闭同时失败时，保留两项错误及其顺序，不能用清理错误遮盖首因", async () => {
  const { file, manager } = await fixture();
  await writeFile(file, "{INVALID_SYNTHETIC_AUDIT}\n");
  const cleanup = new Error("synthetic close failure");
  let closes = 0;
  observed.set(file, (handle) => {
    const close = handle.close.bind(handle);
    handle.close = async () => {
      await close();
      closes++;
      throw cleanup;
    };
  });
  let observedError: unknown;
  try {
    await manager.auditList(undefined, 1);
  } catch (error) {
    observedError = error;
  }
  expect(observedError).toBeInstanceOf(AggregateError);
  const errors = (observedError as AggregateError).errors;
  expect(errors).toHaveLength(2);
  expect(errors[0]).toMatchObject({ message: "SSH 审计日志记录无效" });
  expect(errors[1]).toBe(cleanup);
  expect(closes).toBe(1);
});
