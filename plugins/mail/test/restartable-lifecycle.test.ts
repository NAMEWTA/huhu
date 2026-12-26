import { spawn } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { openRestartableOwnedApp } from "../../../tests/e2e/helpers/launch.js";
import * as fixture from "../../../tests/e2e/helpers/owned-restartable-fixture.js";
const { assertNoUnverifiedCoreDirectory, createOwnedRestartLifecycle, hasOwnedTerminalExit, waitForOwnedChildExit } =
  fixture;

const launch = vi.hoisted(() => vi.fn());
vi.mock("@playwright/test", () => ({ _electron: { launch } }));

test.each(["停放重开", "首窗失败", "关闭报错"])(
  "桌面夹具%s在 Playwright 注销应用后仍等待本轮原进程",
  async (scenario) => {
    const children: ReturnType<typeof spawn>[] = [];
    const waited = vi.spyOn(fixture, "waitForOwnedChildExit");
    const failure = new Error(scenario);
    let root = "";
    let inode: bigint | undefined;
    launch.mockImplementation(async () => {
      const child = spawn(process.execPath, ["-e", "process.stdin.resume()"], {
        stdio: ["pipe", "ignore", "ignore"],
        windowsHide: true,
      });
      children.push(child);
      let disposed = false;
      return {
        process() {
          if (disposed) throw new Error("关闭后 Playwright 已注销此应用");
          return child;
        },
        async firstWindow() {
          if (scenario === "首窗失败") throw failure;
          return {};
        },
        windows: () => [],
        evaluate: async () => [child.pid],
        async close() {
          disposed = true;
          child.stdin?.end();
          if (scenario === "关闭报错") throw failure;
        },
      };
    });
    try {
      const opening = openRestartableOwnedApp({}, (vault) => {
        expect(path.basename(vault)).toBe("vault");
        root = path.dirname(vault);
        expect(path.dirname(root)).toBe(realpathSync.native(tmpdir()));
        inode = lstatSync(root, { bigint: true }).ino;
      });
      if (scenario === "首窗失败") await expect(opening).rejects.toBe(failure);
      else {
        const session = await opening;
        if (scenario === "关闭报错") await expect(session.close()).rejects.toMatchObject({ errors: [failure] });
        else {
          await session.park();
          expect(children[0]?.exitCode).toBe(0);
          await session.reopen();
          await session.close();
        }
      }
      expect(children).toHaveLength(scenario === "停放重开" ? 2 : 1);
      expect(waited).toHaveBeenCalledTimes(children.length);
      for (const [index, child] of children.entries()) {
        expect(waited.mock.calls[index]?.[0]).toBe(child);
        expect(child.exitCode).toBe(0);
      }
      expect(existsSync(root)).toBe(scenario !== "停放重开");
    } finally {
      waited.mockRestore();
      launch.mockReset();
      for (const child of children) {
        if (!child.stdin?.writableEnded) child.stdin?.end();
        await waitForOwnedChildExit(child);
      }
      if (inode && lstatSync(root, { bigint: true, throwIfNoEntry: false })?.ino === inode)
        rmSync(root, { recursive: true, force: true });
    }
  },
);

test("两组同宿夹具的停止/重开只使用本组原句柄，最终仅回收本组", async () => {
  const alive = new Set(["a1", "b"]);
  const disposed: string[] = [];
  const stop = async (session: string) => {
    expect(alive.delete(session)).toBe(true);
  };
  const a = createOwnedRestartLifecycle(
    "a1",
    async () => {
      alive.add("a2");
      return "a2";
    },
    stop,
    () => {
      disposed.push("a");
    },
  );
  const b = createOwnedRestartLifecycle(
    "b",
    async () => "unused",
    stop,
    () => {
      disposed.push("b");
    },
  );
  await a.park();
  expect([...alive]).toEqual(["b"]);
  expect(disposed).toEqual([]);
  expect(await a.reopen()).toBe("a2");
  expect([...alive].sort()).toEqual(["a2", "b"]);
  await a.close();
  expect([...alive]).toEqual(["b"]);
  expect(disposed).toEqual(["a"]);
  await b.close();
  expect(alive.size).toBe(0);
  expect(disposed).toEqual(["a", "b"]);
});

test("停放后直接最终关闭，不再次关闭或唤起已经停止的旧会话", async () => {
  const events: string[] = [];
  const life = createOwnedRestartLifecycle(
    "first",
    async () => {
      events.push("launch");
      return "other";
    },
    async () => {
      events.push("stop");
    },
    () => {
      events.push("dispose");
    },
  );
  await life.park();
  await life.close();
  await life.close();
  await expect(life.reopen()).rejects.toThrow();
  expect(events).toEqual(["stop", "dispose"]);
});

test("停止失败未证明归属清退时保留该夹具，不重开、不重试、不删除", async () => {
  const error = new Error("fixture drain unconfirmed");
  const events: string[] = [];
  const life = createOwnedRestartLifecycle(
    "first",
    async () => {
      events.push("launch");
      return "other";
    },
    async () => {
      events.push("stop");
      throw error;
    },
    () => {
      events.push("dispose");
    },
  );
  await expect(life.park()).rejects.toBe(error);
  await expect(life.reopen()).rejects.toBe(error);
  await expect(life.close()).rejects.toBe(error);
  expect(events).toEqual(["stop"]);
});

test("重开失败保留原私有根及首因，不将未核验新会话当作成功", async () => {
  const error = new Error("fixture launch unconfirmed");
  const events: string[] = [];
  const life = createOwnedRestartLifecycle(
    "first",
    async () => {
      events.push("launch");
      throw error;
    },
    async () => {
      events.push("stop");
    },
    () => {
      events.push("dispose");
    },
  );
  await life.park();
  await expect(life.reopen()).rejects.toBe(error);
  await expect(life.close()).rejects.toBe(error);
  expect(events).toEqual(["stop", "launch"]);
});

test("停放尚未清退时拒绝并发重开及最终清理", async () => {
  const gate = Promise.withResolvers<void>();
  const events: string[] = [];
  const life = createOwnedRestartLifecycle(
    "first",
    async () => {
      events.push("launch");
      return "next";
    },
    async () => {
      events.push("stop");
      await gate.promise;
    },
    () => {
      events.push("dispose");
    },
  );
  const parking = life.park();
  await expect(life.reopen()).rejects.toThrow();
  await expect(life.close()).rejects.toThrow();
  expect(events).toEqual(["stop"]);
  gate.resolve();
  await parking;
  await life.close();
  expect(events).toEqual(["stop", "dispose"]);
});

test("最终私有根清理失败不重复执行，保留失败回执", async () => {
  const error = new Error("fixture root disposal failed");
  const events: string[] = [];
  const life = createOwnedRestartLifecycle(
    "first",
    async () => "other",
    async () => {
      events.push("stop");
    },
    () => {
      events.push("dispose");
      throw error;
    },
  );
  await expect(life.close()).rejects.toBe(error);
  await expect(life.close()).rejects.toBe(error);
  expect(events).toEqual(["stop", "dispose"]);
});

// Actual two normal, independently held child handles; no OS-wide
// discovery or process signal. EOF is the fixture-owned exit contract.
test("实际两个本机子句柄中 A 自然退出不关闭 B，未退出的 B 不会被假报已清退", async () => {
  const argv = ["-e", 'process.stdin.resume(); process.stdin.on("end", () => {});'];
  const a = spawn(process.execPath, argv, { stdio: ["pipe", "ignore", "ignore"] });
  const b = spawn(process.execPath, argv, { stdio: ["pipe", "ignore", "ignore"] });
  try {
    expect(a.pid).toEqual(expect.any(Number));
    expect(b.pid).not.toBe(a.pid);
    expect(a.stdin).not.toBeNull();
    a.stdin?.end();
    await waitForOwnedChildExit(a);
    expect(a.exitCode).toBe(0);
    await expect(waitForOwnedChildExit(b, 20)).rejects.toThrow("本次夹具实际进程未退出");
    expect(b.exitCode).toBeNull();
    expect(b.signalCode).toBeNull();
    expect(b.stdin).not.toBeNull();
    b.stdin?.end();
    await waitForOwnedChildExit(b);
    expect(b.exitCode).toBe(0);
  } finally {
    if (a.stdin && !a.stdin.writableEnded) a.stdin.end();
    if (b.stdin && !b.stdin.writableEnded) b.stdin.end();
    await Promise.all([waitForOwnedChildExit(a), waitForOwnedChildExit(b)]);
  }
});

test("无已知Core归属的普通合成夹具只保留原运行目录，不推测端点、不清理另一夹具", async () => {
  const root = realpathSync.native(mkdtempSync(path.join(tmpdir(), "huhu-fixture-core-proof-")));
  const machine = "syntheticmachine";
  const a = path.join(root, "a"),
    b = path.join(root, "b");
  const unexpected = path.join(a, ".huhu", "runtime", machine, "herdr");
  const marker = path.join(unexpected, "ordinary-fixture-marker");
  const otherMarker = path.join(b, "ordinary-other-fixture-marker");
  try {
    mkdirSync(unexpected, { recursive: true });
    mkdirSync(b);
    writeFileSync(marker, "a retained");
    writeFileSync(otherMarker, "b untouched");
    expect(() => assertNoUnverifiedCoreDirectory(b, machine)).not.toThrow();
    let disposals = 0,
      launches = 0;
    const life = createOwnedRestartLifecycle(
      a,
      async () => {
        launches++;
        return a;
      },
      async () => {
        assertNoUnverifiedCoreDirectory(a, machine);
      },
      () => {
        disposals++;
      },
    );
    await expect(life.close()).rejects.toThrow("本次夹具发现未经归属证明的 Core 运行目录");
    await expect(life.reopen()).rejects.toThrow("本次夹具发现未经归属证明的 Core 运行目录");
    expect(launches).toBe(0);
    expect(disposals).toBe(0);
    expect(readFileSync(marker, "utf8")).toBe("a retained");
    expect(readFileSync(otherMarker, "utf8")).toBe("b untouched");
  } finally {
    // Only disposable synthetic files were created, never an actual Core.
    rmSync(root, { recursive: true, force: true });
  }
});

test("真实退出字段才可核验，未知或矛盾字段不是已退出", () => {
  expect(hasOwnedTerminalExit(0, null)).toBe(true);
  expect(hasOwnedTerminalExit(null, "SIGTERM")).toBe(true);
  for (const [code, signal] of [
    [undefined, undefined],
    [null, null],
    [0, undefined],
    [undefined, "SIGTERM"],
    [0, "SIGTERM"],
    [null, ""],
    [null, "closed"],
    [null, "SIGUNKNOWN"],
    [NaN, null],
  ])
    expect(hasOwnedTerminalExit(code, signal)).toBe(false);
});
