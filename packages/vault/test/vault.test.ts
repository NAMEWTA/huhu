import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, utimesSync } from "node:fs";
import os, { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { errors } from "@huhu/contracts";
import { Vault, findVaultRoot, machineId } from "../src/index.js";
import { renameNoReplace } from "../src/rename.js";

vi.mock("../src/rename.js", async (original) => {
  const rename = await original<typeof import("../src/rename.js")>();
  return { ...rename, renameNoReplace: vi.fn(rename.renameNoReplace) };
});
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, rmSync: vi.fn(fs.rmSync), lstatSync: vi.fn(fs.lstatSync), writeFileSync: vi.fn(fs.writeFileSync), utimesSync: vi.fn(fs.utimesSync) };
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
    await expect(Vault.open(d)).rejects.toMatchObject({ code: "READ_ONLY_VAULT", recovery: [{ action: "open-readonly" }] });
    const ro = await Vault.open(d, { readOnly: true });
    expect(() => ro.assertWritable()).toThrowError(/只读/);
    await ro.close();
    await a.close();
    const b = await Vault.open(d);
    await b.close();
  });
  test("持锁 Engine 崩溃（pid 不存在）后立即回收陈旧锁；pid 仍存活时不抢", async () => {
    const d = tmp();
    const crashed = await Vault.open(d, { create: true });
    // 模拟崩溃：锁目录还在（未释放），pid 记录指向已死进程
    writeFileSync(path.join(d, ".huhu/writer.pid"), String(2 ** 22 + 12345));
    const b = await Vault.open(d);
    await crashed.close();
    expect(b.readOnly).toBe(false);
    await b.close();
    // pid 存活（本进程）→ 不抢锁
    const c = await Vault.open(d, { create: false });
    expect(Number(readFileSync(path.join(d, ".huhu/writer.pid"), "utf8"))).toBe(process.pid);
    const lock = path.join(d, ".huhu/writer.lock");
    const delayed = new Date(Date.now() - 30_000);
    utimesSync(path.join(lock, readdirSync(lock)[0]!), delayed, delayed);
    await expect(Vault.open(d)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
    await c.close();
    expect(existsSync(path.join(d, ".huhu/writer.pid"))).toBe(false);
  });
  test.skipIf(process.platform !== "win32")("Windows 暂时拒绝移动时只重试同一未发布锁，不覆盖已接管的目录", async () => {
    const root = tmp();
    const move = vi.mocked(renameNoReplace).mockClear();
    move.mockImplementationOnce(() => {
      throw errors.invalidInput("暂时拒绝移动");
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
      throw errors.invalidInput("暂时拒绝移动");
    });
    await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
    expect(move).toHaveBeenCalledTimes(1);
    expect(existsSync(path.join(root, ".huhu/writer.lock"))).toBe(true);
    expect(readFileSync(path.join(root, ".huhu/writer.pid"), "utf8")).toBe("123");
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
  test.each(["close", "verify", "write", "exit", "heartbeat"])("首次关闭前换主，A 在 %s 后无续期或退出清理，B 仍独占", async (mode) => {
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

  test("过新的 formatVersion → 拒绝写入打开", async () => {
    const d = tmp();
    mkdirSync(path.join(d, ".huhu"));
    writeFileSync(path.join(d, ".huhu/vault.json"), JSON.stringify({ kind: "huhu-vault", id: "vault-abc", name: "x", formatVersion: 99, createdAt: "" }));
    await expect(Vault.open(d)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
  });
  test("过新的 formatVersion 可以只读打开", async () => {
    const d = tmp();
    mkdirSync(path.join(d, ".huhu"));
    writeFileSync(path.join(d, ".huhu/vault.json"), JSON.stringify({ kind: "huhu-vault", id: "vault-abc", name: "x", formatVersion: 99, createdAt: "" }));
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
    expect(r).toMatchObject({ name: "新名称", description: "写给自己的说明", id: before.id, createdAt: before.createdAt });
    expect(v.info.name).toBe("新名称");
    expect(v.updateInfo({ description: "" }).name).toBe("新名称"); // 只改一个字段
    await v.close();
    const again = await Vault.open(d);
    expect(again.info).toMatchObject({ name: "新名称", description: "", id: before.id });
    expect(JSON.parse(readFileSync(path.join(d, ".huhu/vault.json"), "utf8"))).toMatchObject({ kind: "huhu-vault", name: "新名称" });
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
