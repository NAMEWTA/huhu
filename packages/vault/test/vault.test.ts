import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { open, rm } from "node:fs/promises";
import fs, {
  openSync,
  fstatSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
  utimesSync,
} from "node:fs";
import os, { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { errors } from "@huhu/contracts";
import {
  exportPackage,
  importPackage,
  OperationLog,
  Vault,
  findVaultRoot,
  machineId,
  publicationIdentity,
  versionOf,
} from "../src/index.js";
import { publishByMove, renameNoReplace } from "../src/rename.js";

vi.mock("../src/rename.js", async (original) => {
  const rename = await original<typeof import("../src/rename.js")>();
  return { ...rename, publishByMove: vi.fn(rename.publishByMove), renameNoReplace: vi.fn(rename.renameNoReplace) };
});
vi.mock("node:fs/promises", async (original) => {
  const fs = await original<typeof import("node:fs/promises")>();
  return { ...fs, open: vi.fn(fs.open), rm: vi.fn(fs.rm) };
});
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    openSync: vi.fn(fs.openSync),
    fstatSync: vi.fn(fs.fstatSync),
    closeSync: vi.fn(fs.closeSync),
    renameSync: vi.fn(fs.renameSync),
    rmSync: vi.fn(fs.rmSync),
    lstatSync: vi.fn(fs.lstatSync),
    writeFileSync: vi.fn(fs.writeFileSync),
    utimesSync: vi.fn(fs.utimesSync),
  };
});

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-vl-"));
  dirs.push(d);
  return d;
};

describe("Vault 生命周期", () => {
  test.skipIf(!process.getuid)("无 passwd 条目的数字 UID 也有稳定、按用户隔离的运行目录标识", () => {
    const uid = vi.spyOn(process as Required<Pick<NodeJS.Process, "getuid">>, "getuid").mockReturnValue(42001);
    const lookup = vi.spyOn(os, "userInfo").mockImplementation(() => {
      throw new Error("uv_os_get_passwd failed");
    });
    try {
      const first = machineId();
      expect(first).toMatch(/^[0-9a-f]{12}$/);
      expect(machineId()).toBe(first);
      uid.mockReturnValue(42002);
      expect(machineId()).not.toBe(first);
      expect(lookup).not.toHaveBeenCalled();
    } finally {
      lookup.mockRestore();
      uid.mockRestore();
    }
  });

  test("新建：只创建 .huhu/vault.json，不动已有文件", async () => {
    const d = tmp();
    writeFileSync(path.join(d, "readme.md"), "hi");
    const v = await Vault.open(d, { create: true, name: "我的库" });
    expect(v.info).toMatchObject({ kind: "huhu-vault", name: "我的库", formatVersion: 1 });
    expect(v.id).toMatch(/^vault-/);
    expect(readFileSync(path.join(d, "readme.md"), "utf8")).toBe("hi");
    await v.close();
    const again = await Vault.open(d);
    expect(again.id).toBe(v.id);
    await again.close();
  });
  test("非 Vault 目录且未 create → NOT_FOUND；目录不存在 → NOT_FOUND", async () => {
    await expect(Vault.open(tmp())).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(Vault.open("/nonexistent/xyz")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  test("写者锁：第二个实例不能写入，可只读打开", async () => {
    const d = tmp();
    const a = await Vault.open(d, { create: true });
    await expect(Vault.open(d)).rejects.toMatchObject({
      code: "READ_ONLY_VAULT",
      recovery: [{ action: "open-readonly" }],
    });
    const ro = await Vault.open(d, { readOnly: true });
    expect(() => ro.assertWritable()).toThrowError(/只读/);
    await ro.close();
    await a.close();
    const b = await Vault.open(d);
    await b.close();
  });
  test("强制结束独立写者进程后可回收，活写者心跳迟到或 PID 记录丢失时仍不抢锁", async () => {
    const d = tmp();
    const tsx = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
    const source = pathToFileURL(path.resolve(import.meta.dirname, "../src/vault.ts")).href;
    const script = `import { Vault } from ${JSON.stringify(source)};
      const v = await Vault.open(process.argv[1], { create: true });
      process.send("ready");
      setInterval(() => v.assertWritable(), 1000);`;
    const child = spawn(process.execPath, ["--import", tsx, "--input-type=module", "--eval", script, d], {
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe", "ipc"],
    });
    let diagnostics = "";
    child.stderr!.on("data", (bytes) => {
      diagnostics += bytes;
    });
    const exit = once(child, "exit");
    try {
      expect(
        await Promise.race([
          once(child, "message", { signal: AbortSignal.timeout(15000) }).then(([msg]) => msg),
          exit.then(() => diagnostics),
        ]),
      ).toBe("ready");
      expect(readFileSync(path.join(d, ".huhu/writer.pid"), "utf8")).toBe(String(child.pid));
      await expect(Vault.open(d)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      await exit;
    }
    const b = await Vault.open(d);
    b.assertWritable();
    await b.close();
    const c = await Vault.open(d, { create: false });
    expect(Number(readFileSync(path.join(d, ".huhu/writer.pid"), "utf8"))).toBe(process.pid);
    const lock = path.join(d, ".huhu/writer.lock");
    const delayed = new Date(Date.now() - 30_000);
    utimesSync(path.join(lock, readdirSync(lock)[0]!), delayed, delayed);
    await expect(Vault.open(d)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
    rmSync(path.join(d, ".huhu/writer.pid"));
    await expect(Vault.open(d)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
    await c.close();
    expect(existsSync(lock)).toBe(false);
  });
  test.skipIf(process.platform !== "win32")(
    "Windows 暂时拒绝移动时只重试同一未发布锁，不覆盖已接管的目录",
    async () => {
      const root = tmp();
      const move = vi.mocked(renameNoReplace).mockClear();
      move.mockImplementationOnce(() => {
        throw Object.assign(new Error("暂时拒绝移动"), { code: "EPERM" });
      });
      const vault = await Vault.open(root, { create: true });
      try {
        expect(move).toHaveBeenCalledTimes(2);
        expect(move.mock.calls[0]).toEqual(move.mock.calls[1]);
      } finally {
        await vault.close();
      }
      move.mockClear().mockImplementationOnce((_, lock) => {
        mkdirSync(lock);
        writeFileSync(path.join(root, ".huhu/writer.pid"), "123");
        throw Object.assign(new Error("暂时拒绝移动"), { code: "EPERM" });
      });
      await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
      expect(move).toHaveBeenCalledTimes(1);
      expect(existsSync(path.join(root, ".huhu/writer.lock"))).toBe(true);
      expect(readFileSync(path.join(root, ".huhu/writer.pid"), "utf8")).toBe("123");
    },
  );
  test("陈旧租约的 PID 已被存活的其他进程复用，按启动身份回收", async () => {
    const root = tmp();
    await (await Vault.open(root, { create: true })).close();
    const lock = path.join(root, ".huhu/writer.lock");
    mkdirSync(lock);
    const marker = path.join(lock, "lease-00000000-0000-4000-8000-000000000000");
    writeFileSync(marker, JSON.stringify({ pid: process.pid, start: "different-incarnation" }));
    writeFileSync(path.join(root, ".huhu/writer.pid"), String(process.pid));
    const old = new Date(Date.now() - 30_000);
    utimesSync(marker, old, old);
    const live = await Vault.open(root);
    try {
      expect(existsSync(marker)).toBe(false);
      await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
    } finally {
      await live.close();
    }
  });

  test.each(["stat", "heartbeat", "close"])("原锁短暂核验失败后停写，恢复后可安全关闭重开 %s", async (phase) => {
    const root = tmp();
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const diagnostic = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const a = await Vault.open(root, { create: true });
      const deny = () => {
        throw new Error("transient");
      };
      if (phase === "heartbeat") {
        vi.mocked(utimesSync).mockImplementationOnce(deny);
        vi.advanceTimersByTime(5000);
        expect(diagnostic).toHaveBeenCalledOnce();
      } else {
        vi.mocked(lstatSync).mockImplementationOnce(deny);
        if (phase === "stat") expect(() => a.assertWritable()).toThrow("transient");
        else await expect(a.close()).rejects.toThrow("transient");
      }
      expect(() => a.assertWritable()).toThrow();
      await a.close();
      expect(existsSync(path.join(root, ".huhu/writer.pid"))).toBe(false);
      const b = await Vault.open(root);
      await b.close();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
      diagnostic.mockRestore();
    }
  });

  test("锁暂存在独占移动前被替换，保全替代目录内容并报告", async () => {
    const root = tmp();
    const diagnostic = vi.spyOn(console, "error").mockImplementation(() => {});
    let victim = "";
    vi.mocked(renameNoReplace).mockImplementationOnce((stage) => {
      renameSync(stage, stage + ".aside");
      mkdirSync(stage);
      victim = path.join(stage, "other");
      writeFileSync(victim, "preserve");
      throw errors.invalidInput("publish failed");
    });
    try {
      await expect(Vault.open(root, { create: true })).rejects.toThrow("publish failed");
      expect(readFileSync(victim, "utf8")).toBe("preserve");
      expect(diagnostic).toHaveBeenCalledOnce();
    } finally {
      diagnostic.mockRestore();
    }
  });

  test("发布 writer.pid 失败仍释放锁，重复关闭不能删除同进程新写者的 PID", async () => {
    const root = tmp();
    const pid = path.join(root, ".huhu/writer.pid");
    mkdirSync(pid, { recursive: true });
    await expect(Vault.open(root, { create: true })).rejects.toThrow();
    expect(existsSync(path.join(root, ".huhu/writer.lock"))).toBe(false);
    rmSync(pid, { recursive: true });
    const first = await Vault.open(root);
    await Promise.all([first.close(), first.close()]);
    const second = await Vault.open(root);
    try {
      await first.close();
      expect(readFileSync(pid, "utf8")).toBe(String(process.pid));
      await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
      writeFileSync(pid, "123");
    } finally {
      await second.close();
    }
    expect(readFileSync(pid, "utf8")).toBe("123");
  });
  test.each(["close", "verify", "write", "exit", "heartbeat"])(
    "首次关闭前换主，A 在 %s 后无续期或退出清理，B 仍独占",
    async (mode) => {
      const root = tmp();
      const lock = path.join(root, ".huhu/writer.lock");
      const pid = path.join(root, ".huhu/writer.pid");
      const previous = process.listeners("exit");
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      try {
        const a = await Vault.open(root, { create: true });
        const exit = process.listeners("exit").find((f) => !previous.includes(f))!;
        expect(exit).toBeTypeOf("function");
        renameSync(lock, lock + ".old");
        const b = await Vault.open(root);
        const marker = readdirSync(lock);
        try {
          if (mode === "verify" || mode === "write") {
            vi.mocked(lstatSync).mockImplementationOnce(() => {
              throw new Error("stat denied");
            });
            if (mode === "write") {
              expect(() => a.assertWritable()).toThrow("stat denied");
              expect(process.listeners("exit")).not.toContain(exit);
              expect(vi.getTimerCount()).toBe(1);
              await a.close();
            } else await expect(a.close()).rejects.toThrow("stat denied");
          } else {
            if (mode === "exit") exit(0);
            if (mode === "heartbeat") vi.advanceTimersByTime(5000);
            await a.close();
          }
          expect(process.listeners("exit")).not.toContain(exit);
          expect(() => a.assertWritable()).toThrow();
          vi.mocked(utimesSync).mockClear();
          vi.advanceTimersByTime(10000);
          expect(utimesSync).toHaveBeenCalledTimes(2);
          exit(0);
          expect(readdirSync(lock)).toEqual(marker);
          expect(readFileSync(pid, "utf8")).toBe(String(process.pid));
          await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
          b.assertWritable();
        } finally {
          await b.close();
        }
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        vi.useRealTimers();
      }
    },
  );
  test("PID 发布前短暂无法核验自己的锁，回滚后可以重开", async () => {
    const root = tmp();
    await (await Vault.open(root, { create: true })).close();
    vi.mocked(writeFileSync)
      .mockImplementationOnce(fs.writeFileSync)
      .mockImplementationOnce((...args) => {
        fs.writeFileSync(...args);
        vi.mocked(lstatSync)
          .mockImplementationOnce(fs.lstatSync)
          .mockImplementationOnce(() => {
            throw new Error("transient before PID");
          });
      });
    await expect(Vault.open(root)).rejects.toThrow("transient before PID");
    expect(existsSync(path.join(root, ".huhu/writer.lock"))).toBe(false);
    await (await Vault.open(root)).close();
  });

  test("PID 发布前锁已被换主，失败回滚不删除接管者的锁和 PID", async () => {
    const root = tmp();
    await (await Vault.open(root, { create: true })).close();
    const lock = path.join(root, ".huhu/writer.lock");
    const pid = path.join(root, ".huhu/writer.pid");
    const fs = await vi.importActual<typeof import("node:fs")>("node:fs");
    const exits = process.listenerCount("exit");
    vi.mocked(writeFileSync)
      .mockImplementationOnce(fs.writeFileSync)
      .mockImplementationOnce((...args) => {
        fs.writeFileSync(...args);
        renameSync(lock, lock + ".old");
        mkdirSync(lock);
        fs.writeFileSync(pid, String(process.pid));
      });
    await expect(Vault.open(root)).rejects.toThrow("写者锁已更换");
    expect(process.listenerCount("exit")).toBe(exits);
    expect(existsSync(lock)).toBe(true);
    expect(readFileSync(pid, "utf8")).toBe(String(process.pid));
    await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
  });

  test("删除 PID 时仍持锁，删除失败也必须解锁", async () => {
    const root = tmp();
    const v = await Vault.open(root, { create: true });
    const lock = path.join(root, ".huhu/writer.lock");
    vi.mocked(rmSync).mockImplementationOnce((file) => {
      expect(file).toBe(path.join(root, ".huhu/writer.pid"));
      expect(existsSync(lock)).toBe(true);
      throw Object.assign(new Error("PID busy"), { code: "EBUSY" });
    });
    await expect(v.close()).rejects.toThrow("PID busy");
    expect(existsSync(lock)).toBe(false);
    const reopened = await Vault.open(root);
    await reopened.close();
  });

  test("原子更换的同值 PID 不再属于旧实例", async () => {
    const root = tmp();
    const v = await Vault.open(root, { create: true });
    const pid = path.join(root, ".huhu/writer.pid");
    writeFileSync(pid + ".new", String(process.pid));
    renameSync(pid + ".new", pid);
    await v.close();
    expect(readFileSync(pid, "utf8")).toBe(String(process.pid));
    expect(existsSync(path.join(root, ".huhu/writer.lock"))).toBe(false);
  });

  function deferred<T = void>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  test.each(["seal", "lost", "in-flight", "in-flight-busy", "takeover-close", "replaced", "busy"])(
    "普通创建后台清理在 %s 时只由持锁者安全收尾",
    async (point) => {
      const root = tmp();
      const a = await Vault.open(root, { create: true });
      const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
      const entered = deferred<void>(),
        resume = deferred<void>();
      vi.mocked(publishByMove).mockReturnValueOnce(false);
      const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
      const busy = Object.assign(new Error("stage busy"), { code: "EBUSY" });
      let calls = 0;
      vi.mocked(rm).mockImplementation(async (...args) => {
        if (++calls === 1 || point === "busy") throw busy;
        if (calls === 2 && (point.startsWith("in-flight") || point === "seal")) {
          entered.resolve();
          await resume.promise;
          if (point === "in-flight-busy") throw busy;
        }
        return actual.rm(...args);
      });
      let b: Vault | undefined;
      try {
        await a.files.write("created", Buffer.from("done"), { expectedVersion: null });
        const name = readdirSync(root).find((n) => n.startsWith(".huhu-create-"))!;
        expect(a.files.receipts.isTemporaryFile(name)).toBe(true);
        const stage = path.join(root, name);
        const target = path.join(root, "created");
        expect(fs.statSync(target).nlink).toBe(2);
        if (point === "lost" || point === "takeover-close") {
          renameSync(path.join(root, ".huhu/writer.lock"), path.join(root, ".huhu/old.lock"));
          b = await Vault.open(root);
          if (point === "lost") await vi.waitFor(() => expect(a.files.receipts.isTemporaryFile(name)).toBe(false));
          await a.close();
          expect(calls).toBe(1);
          expect(readFileSync(stage, "utf8")).toBe("done");
        } else if (point === "replaced") {
          rmSync(stage);
          writeFileSync(stage, "other");
          await a.close();
          expect(calls).toBe(1);
          expect(readFileSync(stage, "utf8")).toBe("other");
        } else if (point === "busy") {
          await a.close();
          expect(calls).toBe(2);
          expect(readFileSync(stage, "utf8")).toBe("done");
          expect(warning).toHaveBeenCalledWith(
            expect.stringContaining("stage cleanup"),
            expect.stringContaining(name),
            busy,
          );
        } else {
          if (point.startsWith("in-flight")) await entered.promise;
          const closing = a.close();
          await Promise.race([entered.promise, closing]);
          if (calls > 1) await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
          resume.resolve();
          await closing;
          b = await Vault.open(root);
          if (point === "seal") {
            const zip = path.join(tmp(), "copy.zip");
            const restored = path.join(tmp(), "restored");
            const manifest = await exportPackage(b.root, zip);
            expect(manifest.files.map((file) => file.path)).toContain("created");
            importPackage(zip, restored);
            expect(readFileSync(path.join(restored, "created"))).toEqual(Buffer.from("done"));
            await new Promise((resolve) => setTimeout(resolve, 350));
          }
          expect(calls).toBe(point === "in-flight-busy" ? 3 : 2);
          expect(existsSync(stage)).toBe(false);
          expect(fs.statSync(target).nlink).toBe(1);
        }
        expect(a.files.receipts.isTemporaryFile(name)).toBe(false);
        expect(readFileSync(path.join(root, "created"), "utf8")).toBe("done");
      } finally {
        resume.resolve();
        await a.close();
        await b?.close();
        vi.mocked(rm).mockReset();
        warning.mockRestore();
      }
    },
  );

  test("普通写入已交给系统改名，关闭等到回执后才交出写锁", async () => {
    const root = tmp();
    const a = await Vault.open(root, { create: true });
    const parked = deferred<void>();
    const resume = deferred<void>();
    const rename = fs.rename;
    const pending = vi.spyOn(fs, "rename").mockImplementationOnce((from, to, callback) => {
      rename(from, to, (error) => {
        parked.resolve();
        void resume.promise.then(() => callback(error));
      });
    });
    try {
      const writing = a.files.write("item.md", Buffer.from("committed"));
      await parked.promise;
      const closing = a.close();
      expect(() => a.assertWritable()).toThrow();
      await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
      resume.resolve();
      await Promise.all([writing, closing]);
      const b = await Vault.open(root);
      try {
        expect(b.files.read("item.md")?.bytes.toString()).toBe("committed");
        await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
      } finally {
        await b.close();
      }
    } finally {
      resume.resolve();
      pending.mockRestore();
      await a.close();
    }
  });

  const tree = (folder: string) =>
    readdirSync(folder, { recursive: true, encoding: "utf8" })
      .sort()
      .map((name) => {
        const file = path.join(folder, name);
        const info = fs.lstatSync(file, { bigint: true });
        return {
          name,
          identity: publicationIdentity(info),
          links: info.nlink,
          text: info.isFile() ? readFileSync(file, "utf8") : null,
        };
      });

  for (const sync of [false, true]) {
    for (const stop of ["takeover", "probe"]) {
      test.each(["wx", "stat", "draft"])(
        "创建暂存 " + (sync ? "同步" : "异步") + " " + stop + " 于 %s，未正式登记的条目保留待核",
        async (point) => {
          const root = tmp();
          const a = await Vault.open(root, { create: true });
          const operations = path.join(a.stateDir, "operations");
          const notes = path.join(root, "notes");
          const log = new OperationLog(a.files, operations);
          const cause = new Error("probe failed once");
          const probe = vi.spyOn(a.files, "assertWritable");
          let stopped: ReturnType<typeof tree>[] | undefined;
          const interrupt = () => {
            if (stopped) return;
            stopped = [tree(operations), tree(notes)];
            if (stop === "takeover")
              renameSync(path.join(a.stateDir, "writer.lock"), path.join(a.stateDir, "old.lock"));
            else
              probe.mockImplementationOnce(() => {
                throw cause;
              });
          };
          const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
          let stageFd: number | undefined;
          const syncOpen = vi.mocked(openSync).mockImplementation((name, flags, mode) => {
            const fd = fs.openSync(name, flags, mode);
            if (String(name).includes(".huhu-create-")) {
              stageFd = fd;
              if (point === "wx") interrupt();
            }
            return fd;
          });
          const syncStat = vi.mocked(fstatSync).mockImplementation(((fd: number, options: fs.StatOptions) => {
            const info = fs.fstatSync(fd, options);
            if (fd === stageFd && point === "stat") interrupt();
            return info;
          }) as typeof fstatSync);
          if (!sync)
            vi.mocked(open).mockImplementationOnce(async (...args) => {
              const file = await actual.open(...args);
              if (point === "wx") interrupt();
              if (point === "stat") {
                const stat = file.stat.bind(file);
                vi.spyOn(file, "stat").mockImplementationOnce(async () => {
                  const info = await stat({ bigint: true });
                  interrupt();
                  return info;
                });
              }
              return file;
            });
          const writer = vi.mocked(writeFileSync).mockImplementation((...args) => {
            fs.writeFileSync(...args);
            if (point === "draft" && String(args[1]).includes('"creationStageIdentity"')) interrupt();
          });
          try {
            await expect(
              log.run(
                "copy",
                "notes.copy",
                [{ action: "write", path: "notes/a", bytes: Buffer.from("new") }],
                sync ? { beforePublish: () => {} } : {},
              ),
            ).rejects.toMatchObject({
              code: "WRITE_PARTIAL",
              details: { opId: "copy" },
              ...(stop === "probe" && { cause }),
            });
            expect([tree(operations), tree(notes)]).toEqual(stopped);
            const step = log.load("copy")!.steps[0]!;
            expect(step.creationStageIdentity).toBeUndefined();
            expect(readFileSync(path.join(root, step.creationStage!))).toHaveLength(0);
            await expect(a.files.write("stale", Buffer.from("stale"))).rejects.toMatchObject({
              code: "READ_ONLY_VAULT",
            });
            await a.close();
            const b = await Vault.open(root);
            try {
              const next = new OperationLog(b.files, operations);
              expect(next.recover()).toMatchObject([
                {
                  state: "needs_attention",
                  attention: ["notes/a"],
                  diagnostics: [{ path: step.creationStage, reason: expect.any(String) }],
                },
              ]);
              expect(next.recover()).toEqual([]);
              expect(tree(notes)).toEqual(stopped![1]);
            } finally {
              await b.close();
            }
          } finally {
            probe.mockRestore();
            syncOpen.mockReset();
            syncStat.mockReset();
            writer.mockReset();
            await a.close();
          }
        },
      );
    }
  }

  for (const first of ["create", "replace"]) {
    test.each(["before-open", "opened", "stat", "identity-draft", "identified"])(
      "首步 " + first + " 后第二步覆盖在 %s 换主，正式路径先于 wx，缺身份不删",
      async (point) => {
        const root = tmp();
        const a = await Vault.open(root, { create: true });
        const operations = path.join(a.stateDir, "operations");
        const log = new OperationLog(a.files, operations);
        const dir = path.join(root, "notes");
        mkdirSync(dir);
        if (first === "replace") writeFileSync(path.join(dir, "copy"), "before");
        writeFileSync(path.join(dir, "ids"), "old");
        const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
        const parked = deferred<void>();
        const resume = deferred<void>();
        let interrupted: ReturnType<typeof tree>[] | undefined;
        const interrupt = () => {
          renameSync(path.join(a.stateDir, "writer.lock"), path.join(a.stateDir, "old.lock"));
          interrupted = [tree(operations), tree(dir)];
          parked.resolve();
        };
        let atOpen: string | undefined;
        const result = log
          .run(
            "edit",
            "copy",
            [
              { action: "write", path: "notes/copy", bytes: Buffer.from("first") },
              { action: "write", path: "notes/ids", bytes: Buffer.from("new") },
            ],
            {
              afterStep(i) {
                if (i !== 0) return;
                vi.mocked(open).mockImplementationOnce(async (...args) => {
                  atOpen = log.load("edit")!.steps[1]!.creationStage;
                  expect(args[0]).toBe(path.join(root, atOpen!));
                  expect(args[1]).toBe("wx");
                  if (point === "before-open") {
                    interrupt();
                    await resume.promise;
                    throw new Error("open did not start");
                  }
                  const file = await actual.open(...args);
                  if (point === "opened") {
                    interrupt();
                    await resume.promise;
                  }
                  if (point === "stat") {
                    const stat = file.stat.bind(file);
                    vi.spyOn(file, "stat").mockImplementationOnce(async () => {
                      const info = await stat({ bigint: true });
                      interrupt();
                      await resume.promise;
                      return info;
                    });
                  }
                  if (point === "identity-draft")
                    vi.mocked(writeFileSync).mockImplementationOnce((...writeArgs) => {
                      fs.writeFileSync(...writeArgs);
                      interrupt();
                    });
                  if (point === "identified")
                    vi.spyOn(file, "writeFile").mockImplementationOnce(async () => {
                      interrupt();
                      await resume.promise;
                    });
                  return file;
                });
              },
            },
          )
          .catch((error: unknown) => error);
        let b: Vault | undefined;
        try {
          await Promise.race([
            parked.promise,
            result.then((error) => {
              if (!interrupted) throw error;
            }),
          ]);
          b = await Vault.open(root);
          const next = new OperationLog(b.files, operations);
          if (point !== "identity-draft") expect(() => next.recover()).toThrow(/路径正在提交/);
          resume.resolve();
          expect(await result).toMatchObject({ code: "WRITE_PARTIAL", details: { opId: "edit" } });
          expect([tree(operations), tree(dir)]).toEqual(interrupted);
          await a.close();
          const unrelated = path.join(dir, ".huhu-create-unrelated");
          writeFileSync(unrelated, "keep");
          const link = unrelated + "-link";
          fs.linkSync(unrelated, link);
          const folder = unrelated + "-folder";
          mkdirSync(folder);
          writeFileSync(path.join(folder, "keep"), "untouched");
          const uncertain = point !== "before-open" && point !== "identified";
          expect(next.recover()).toMatchObject([
            {
              state: uncertain ? "needs_attention" : "rolled_back",
              ...(uncertain && { attention: ["notes/ids"], diagnostics: [{ path: atOpen }] }),
            },
          ]);
          expect(existsSync(path.join(root, atOpen!))).toBe(uncertain);
          expect(b.files.read("notes/copy")?.bytes.toString()).toBe(first === "replace" ? "before" : undefined);
          expect(b.files.read("notes/ids")?.bytes.toString()).toBe("old");
          const settled = tree(dir);
          expect(next.recover()).toEqual([]);
          expect(tree(dir)).toEqual(settled);
          expect(fs.statSync(link).nlink).toBe(2);
          expect(readFileSync(path.join(folder, "keep"), "utf8")).toBe("untouched");
        } finally {
          resume.resolve();
          await result;
          await a.close();
          await b?.close();
        }
      },
    );
  }

  for (const first of ["create", "replace"]) {
    test.each(["takeover", "takeover-close", "verify", "close"])(
      "第二步覆盖在 fsync 挂起，首步 " + first + " 在 %s 后只由持锁者回滚",
      async (stop) => {
        const root = tmp();
        const a = await Vault.open(root, { create: true });
        const lock = path.join(a.stateDir, "writer.lock");
        const operations = path.join(a.stateDir, "operations");
        const dir = path.join(root, "notes");
        mkdirSync(dir);
        if (first === "replace") writeFileSync(path.join(dir, "copy.md"), "before");
        writeFileSync(path.join(dir, "identities.json"), "original");
        const log = new OperationLog(a.files, operations);
        const parked = deferred<void>();
        const resume = deferred<void>();
        const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
        const pending = log
          .run(
            "copy",
            "notes.copy",
            [
              {
                action: "write",
                path: "notes/copy.md",
                bytes: Buffer.from("published"),
                expectedVersion: first === "create" ? null : versionOf(Buffer.from("before")),
              },
              {
                action: "write",
                path: "notes/identities.json",
                bytes: Buffer.from("staged"),
                expectedVersion: versionOf(Buffer.from("original")),
              },
            ],
            {
              afterStep(i) {
                if (i !== 0) return;
                vi.mocked(open).mockImplementationOnce(async (...args) => {
                  const file = await actual.open(...args);
                  const sync = file.sync.bind(file);
                  vi.spyOn(file, "sync").mockImplementationOnce(async () => {
                    await sync();
                    parked.resolve();
                    await resume.promise;
                  });
                  return file;
                });
              },
            },
          )
          .then(
            () => null,
            (error: unknown) => error,
          );
        const snapshot = (folder: string) =>
          readdirSync(folder, { recursive: true, encoding: "utf8" })
            .sort()
            .map((name) => {
              const file = path.join(folder, name);
              const stat = lstatSync(file, { bigint: true });
              return {
                name,
                identity: publicationIdentity(stat),
                text: stat.isFile() ? readFileSync(file, "utf8") : null,
              };
            });
        let b: Vault | undefined;
        try {
          await Promise.race([
            parked.promise,
            pending.then((error) => {
              throw error ?? new Error("事务没有停在第二步");
            }),
          ]);
          if (stop.startsWith("takeover")) {
            renameSync(lock, lock + ".old");
            b = await Vault.open(root);
            await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
          }
          const entries = snapshot(dir);
          const journal = snapshot(operations);
          expect(entries.map((entry) => entry.text)).toEqual(
            expect.arrayContaining(["published", "original", "staged", ...(first === "replace" ? ["before"] : [])]),
          );
          expect(log.load("copy")).toMatchObject({ state: "prepared", steps: [{ done: true }, { done: false }] });
          if (stop === "verify")
            vi.mocked(lstatSync).mockImplementationOnce(() => {
              throw new Error("lease probe failed");
            });
          const closing = stop.endsWith("close") ? a.close() : undefined;
          if (closing) await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
          resume.resolve();
          expect(await pending).toMatchObject({ code: "WRITE_PARTIAL", details: { opId: "copy" } });
          await (closing ?? a.close());
          b ??= await Vault.open(root);
          const next = new OperationLog(b.files, operations);
          if (stop === "close") {
            expect(next.load("copy")?.state).toBe("rolled_back");
          } else {
            expect(snapshot(operations)).toEqual(journal);
            expect(snapshot(dir)).toEqual(entries);
            expect(next.recover()).toMatchObject([{ opId: "copy", state: "rolled_back" }]);
          }
          expect(next.recover()).toEqual([]);
          expect(readdirSync(dir).sort()).toEqual(
            first === "create" ? ["identities.json"] : ["copy.md", "identities.json"],
          );
          expect(b.files.read("notes/copy.md")?.bytes.toString()).toBe(first === "create" ? undefined : "before");
          expect(b.files.read("notes/identities.json")?.bytes.toString()).toBe("original");
          await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
        } finally {
          resume.resolve();
          await pending;
          await a.close();
          await b?.close();
        }
      },
    );
  }

  for (const stop of ["close", "takeover", "verify"]) {
    test.each(["queue", "unconditional", "version", "create"])(
      "排队或刷新中的旧写不能越过 " + stop + " 发布 %s",
      async (phase) => {
        const root = tmp();
        const a = await Vault.open(root, { create: true });
        const lock = path.join(root, ".huhu/writer.lock");
        const target = path.join(root, "item.md");
        if (phase !== "create") writeFileSync(target, "old");
        const parked = deferred<void>();
        const resume = deferred<void>();
        let blocker: Promise<void> | undefined;
        if (phase === "queue") {
          blocker = a.files.withCommit(["item.md"], async () => {
            parked.resolve();
            await resume.promise;
          });
          await parked.promise;
        } else {
          const fs = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
          vi.mocked(open).mockImplementationOnce(async (...args) => {
            const file = await fs.open(...args);
            const sync = file.sync.bind(file);
            vi.spyOn(file, "sync").mockImplementationOnce(async () => {
              await sync();
              parked.resolve();
              await resume.promise;
            });
            return file;
          });
        }
        const opts =
          phase === "version"
            ? { expectedVersion: versionOf(Buffer.from("old")) }
            : phase === "create"
              ? { expectedVersion: null }
              : {};
        const stale = a.files.write("item.md", Buffer.from("stale"), opts);
        const rejected = expect(stale).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
        const transaction = vi.fn();
        const queued =
          phase === "queue"
            ? expect(a.files.withCommit(["item.md"], transaction)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" })
            : undefined;
        await parked.promise;
        let b: Vault | undefined;
        if (stop === "takeover") {
          renameSync(lock, lock + ".old");
          b = await Vault.open(root);
        } else if (stop === "verify") {
          vi.mocked(lstatSync).mockImplementationOnce(() => {
            throw new Error("verify failed");
          });
          expect(() => a.assertWritable()).toThrow("verify failed");
        }
        const closing = stop === "close" ? a.close() : undefined;
        if (closing) {
          expect(() => a.assertWritable()).toThrow();
          await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
        }
        resume.resolve();
        await Promise.all([rejected, queued, blocker, closing]);
        expect(transaction).not.toHaveBeenCalled();
        await a.close();
        b ??= await Vault.open(root);
        try {
          expect(b.files.read("item.md")?.bytes.toString()).toBe(phase === "create" ? undefined : "old");
          const left = readdirSync(root).filter((name) => name.startsWith(".huhu-create-"));
          if (stop === "close" || phase === "queue") expect(left).toEqual([]);
          else {
            expect(left).toHaveLength(1);
            expect(readFileSync(path.join(root, left[0]!), "utf8")).toBe("stale");
          }
          await b.files.write("item.md", Buffer.from("winner"));
          await expect(a.files.write("item.md", Buffer.from("stale"))).rejects.toMatchObject({
            code: "READ_ONLY_VAULT",
          });
          expect(readFileSync(target, "utf8")).toBe("winner");
          await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
        } finally {
          await b.close();
        }
      },
    );
  }

  test("过新的 formatVersion → 拒绝写入打开", async () => {
    const d = tmp();
    mkdirSync(path.join(d, ".huhu"));
    writeFileSync(
      path.join(d, ".huhu/vault.json"),
      JSON.stringify({ kind: "huhu-vault", id: "vault-abc", name: "x", formatVersion: 99, createdAt: "" }),
    );
    await expect(Vault.open(d)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
  });
  test("过新的 formatVersion 可以只读打开", async () => {
    const d = tmp();
    mkdirSync(path.join(d, ".huhu"));
    writeFileSync(
      path.join(d, ".huhu/vault.json"),
      JSON.stringify({ kind: "huhu-vault", id: "vault-abc", name: "x", formatVersion: 99, createdAt: "" }),
    );
    const v = await Vault.open(d, { readOnly: true });
    expect(v.readOnly).toBe(true);
    await v.close();
  });
  test("坏的 vault.json → INVALID_INPUT", async () => {
    const d = tmp();
    mkdirSync(path.join(d, ".huhu"));
    writeFileSync(path.join(d, ".huhu/vault.json"), JSON.stringify({ kind: "nope" }));
    await expect(Vault.open(d)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
  test("向上查找 Vault 根", async () => {
    const d = tmp();
    (await Vault.open(d, { create: true })).close();
    mkdirSync(path.join(d, "a/b"), { recursive: true });
    expect(findVaultRoot(path.join(d, "a/b"))).toBe(path.resolve(d));
    expect(findVaultRoot(tmp())).toBeNull();
  });
});

describe("Vault 名称与描述", () => {
  test("updateInfo：只改 vault.json 的名称与描述，去首尾空白，重新打开仍在；其余字段（id、createdAt）不变", async () => {
    const d = tmp();
    const v = await Vault.open(d, { create: true, name: "旧名" });
    const before = { ...v.info };
    const r = v.updateInfo({ name: "  新名称  ", description: " 写给自己的说明 " });
    expect(r).toMatchObject({
      name: "新名称",
      description: "写给自己的说明",
      id: before.id,
      createdAt: before.createdAt,
    });
    expect(v.info.name).toBe("新名称");
    expect(v.updateInfo({ description: "" }).name).toBe("新名称"); // 只改一个字段
    await v.close();
    const again = await Vault.open(d);
    expect(again.info).toMatchObject({ name: "新名称", description: "", id: before.id });
    expect(JSON.parse(readFileSync(path.join(d, ".huhu/vault.json"), "utf8"))).toMatchObject({
      kind: "huhu-vault",
      name: "新名称",
    });
    expect(readdirSync(path.join(d, ".huhu")).filter((f) => f.endsWith(".tmp"))).toEqual([]);
    await again.close();
  });
  test("updateInfo 以磁盘上的最新 vault.json 为基础：同步拉取/外部改名后只改描述不会把名字改回去；currentInfo 反映磁盘", async () => {
    const d = tmp();
    const v = await Vault.open(d, { create: true, name: "本地旧名" });
    const f = path.join(d, ".huhu/vault.json");
    writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, "utf8")), name: "远端新名" }, null, 2));
    expect(v.currentInfo().name).toBe("远端新名");
    writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, "utf8")), name: "再次远端改名" }, null, 2));
    const r = v.updateInfo({ description: "只改描述" });
    expect(r).toMatchObject({ name: "再次远端改名", description: "只改描述" });
    expect(JSON.parse(readFileSync(f, "utf8"))).toMatchObject({ name: "再次远端改名", description: "只改描述" });
    writeFileSync(f, "{坏的"); // 文件损坏：读取退回缓存；写入拒绝（不用缓存去覆盖用户的文件）
    expect(v.currentInfo().name).toBe("再次远端改名");
    expect(() => v.updateInfo({ description: "x" })).toThrow(/无法读取/);
    expect(readFileSync(f, "utf8")).toBe("{坏的");
    await v.close();
  });
  test("updateInfo：长度按字符计（emoji 不按 UTF-16 码元算两个）", async () => {
    const v = await Vault.open(tmp(), { create: true, name: "库" });
    expect(v.updateInfo({ name: "😀".repeat(80) }).name).toBe("😀".repeat(80));
    expect(() => v.updateInfo({ name: "😀".repeat(81) })).toThrow();
    await v.close();
  });
  test("updateInfo：名称不能含换行/控制字符；描述可以换行但不能含其他控制字符", async () => {
    const d = tmp();
    const v = await Vault.open(d, { create: true, name: "库" });
    expect(() => v.updateInfo({ name: "第一行\n第二行" })).toThrow();
    expect(() => v.updateInfo({ description: "a\u0000b" })).toThrow();
    expect(v.updateInfo({ description: "第一行\n第二行" }).description).toBe("第一行\n第二行");
    await v.close();
  });
  test("updateInfo：名称不能为空或超过 80 字，描述最多 500 字；失败不改变文件；只读 Vault 拒绝", async () => {
    const d = tmp();
    const v = await Vault.open(d, { create: true, name: "库" });
    expect(() => v.updateInfo({ name: "   " })).toThrow();
    expect(() => v.updateInfo({ name: "长".repeat(81) })).toThrow();
    expect(() => v.updateInfo({ description: "长".repeat(501) })).toThrow();
    expect(JSON.parse(readFileSync(path.join(d, ".huhu/vault.json"), "utf8")).name).toBe("库");
    const ro = await Vault.open(d, { readOnly: true });
    expect(() => ro.updateInfo({ name: "改" })).toThrowError(expect.objectContaining({ code: "READ_ONLY_VAULT" }));
    await ro.close();
    await v.close();
  });
});
