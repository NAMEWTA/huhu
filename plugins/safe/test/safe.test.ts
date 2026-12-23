import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os, { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { VaultFiles } from "../../../packages/vault/src/write.js";
import * as crypto from "../src/engine/crypto.js";
import { deriveKek, newKdf, open, seal, SealError } from "../src/engine/crypto.js";
import { CreateEntry } from "../src/engine/personal.js";
import { Safe } from "../src/engine/safe.js";
import { SafeStore, safeGitSnapshots, withSafePackageSnapshot } from "../src/engine/store.js";
import { writeLegacyItem } from "./legacy-fixture.js";
import { signal } from "./signal.js";

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const FAST = { N: 2 ** 10, r: 8, p: 1 }; // 测试用低成本参数；生产为 N=2^17
const PW = "correct horse battery";
const deriveWithoutGate = deriveKek;
const local = { subject: "desktop", check: () => undefined };

function leaseDir(root: string) {
  const cache =
    process.platform === "win32" ? "AppData/Local" : process.platform === "darwin" ? "Library/Caches" : ".cache";
  return path.join(
    os.userInfo().homedir,
    cache,
    "huhu",
    "safe-export-leases",
    createHash("sha256").update(realpathSync.native(root)).digest("hex"),
  );
}

function currentSession(safe: Safe) {
  const { instanceId, generation } = safe.status();
  return { instanceId, generation };
}

function personalEntry(safe: Safe, password: string) {
  return CreateEntry.parse({
    session: currentSession(safe),
    expectedRevision: 0,
    name: "Synthetic account",
    accounts: [{ account: "fixture", password }],
  });
}

function setup() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-s-"));
  dirs.push(root);
  const dir = path.join(root, ".huhu", "safe");
  const files = new VaultFiles(root);
  let now = 1_700_000_000_000;
  const timers: { fn: () => void; at: number; id: number }[] = [];
  let tid = 0;
  const makeSafe = () =>
    new Safe({
      dir,
      files,
      now: () => now,
      publish: () => undefined,
      kdfParams: FAST,
      setTimer: (fn, ms) => {
        const t = { fn, at: now + ms, id: ++tid };
        timers.push(t);
        return t.id;
      },
      clearTimer: (h) => {
        const i = timers.findIndex((t) => t.id === h);
        if (i >= 0) timers.splice(i, 1);
      },
    });
  const safe = makeSafe();
  const advance = (ms: number) => {
    now += ms;
    for (const t of [...timers].filter((x) => x.at <= now)) {
      timers.splice(timers.indexOf(t), 1);
      t.fn();
    }
  };
  return { safe, root, dir, files, makeSafe, advance, timers: () => timers.length };
}

function blockNextDerivation() {
  const entered = signal();
  const release = signal();
  vi.spyOn(crypto, "deriveKek").mockImplementationOnce(async (password, kdf) => {
    entered.resolve();
    await release.promise;
    return deriveWithoutGate(password, kdf);
  });
  return { entered: entered.promise, release: release.resolve };
}

describe("密码学", () => {
  test("seal/open 往返；篡改、错误密钥、AAD 不符都失败", async () => {
    const key = await deriveKek("pw-long-enough", newKdf(FAST));
    const sealed = seal(key, Buffer.from("秘密"), "item:a");
    expect(open(key, sealed, "item:a").toString()).toBe("秘密");
    expect(() => open(key, sealed, "item:b")).toThrow(SealError); // 换 itemId
    const tampered = Buffer.from(sealed);
    tampered[tampered.length - 1] = (tampered[tampered.length - 1] ?? 0) ^ 1;
    expect(() => open(key, tampered, "item:a")).toThrow(SealError);
    expect(() => open(Buffer.alloc(32, 1), sealed, "item:a")).toThrow(SealError);
    expect(() => open(key, Buffer.from("junk"), "item:a")).toThrow(SealError);
  });
  test("每次封装 IV 不同", async () => {
    const key = Buffer.alloc(32, 7);
    expect(seal(key, Buffer.from("x"), "a").equals(seal(key, Buffer.from("x"), "a"))).toBe(false);
  });
  test("锁定后导出登记的散列仍逐项对应原密文字节，损坏信封会拒绝导出", async () => {
    const { dir, files, safe } = setup();
    await safe.setup(PW);
    await safe.createEntry(personalEntry(safe, "synthetic backup secret"), local);
    safe.lock();
    const store = new SafeStore(files, dir);
    const originals = store.currentFileBytes();
    expect(originals.size).toBe(3);
    const expected = [...originals].map(([file, bytes]) => [file, createHash("sha256").update(bytes).digest("hex")]);
    expect([...store.packageFiles()]).toEqual(expected);
    expect([...store.packageFiles()]).toEqual(expected);
    const encryptedEntry = [...originals.keys()].find((file) => file.endsWith(".bin"))!;
    writeFileSync(files.abs(encryptedEntry), "invalid envelope");
    expect(() => store.packageFiles()).toThrow(/备份所需的保险箱文件/);
  });
});

describe("设置与解锁", () => {
  test("同一 Safe 并发初始化只提交一次，成功请求的密码可重开", async () => {
    const { safe } = setup();
    const passwords = [PW, "alternate-password", "third-test-password"];
    const results = await Promise.allSettled(passwords.map((password) => safe.setup(password)));
    expect(results.map((result) => result.status)).toEqual(["fulfilled", "rejected", "rejected"]);
    safe.lock();
    await expect(safe.unlock(PW)).resolves.toBeUndefined();
  });
  test.each(["manual", "close"] as const)("scrypt 等待期间 %s 锁定后拒绝迟到的解锁", async (reason) => {
    const { safe, timers } = setup();
    await safe.setup(PW);
    safe.lock();
    const gate = blockNextDerivation();
    const unlocking = safe.unlock(PW);
    const result = expect(unlocking).rejects.toMatchObject({ code: "SAFE_LOCKED" });
    await gate.entered;
    safe.lock(reason);
    gate.release();
    await result;
    expect(safe.status().locked).toBe(true);
    expect(timers()).toBe(0);
    expect(safe.auditList().some((entry) => entry.action === "unlock")).toBe(false);
  });
  test("仅剩损坏的当前格式清单时拒绝重建，保留原始字节", async () => {
    const { safe, dir } = setup();
    const current = path.join(dir, "current");
    mkdirSync(current, { recursive: true });
    const file = path.join(current, "manifest.json");
    const original = Buffer.from("{damaged");
    writeFileSync(file, original);
    expect(safe.status()).toMatchObject({ corrupt: true, locked: true });
    await expect(safe.setup(PW)).rejects.toThrow(/损坏/);
    expect(readFileSync(file)).toEqual(original);
  });
  test("停用时阻止仍在派生密钥的初始化；新实例可正常设置", async () => {
    const { safe, dir, makeSafe } = setup();
    const gate = blockNextDerivation();
    const result = expect(safe.setup(PW)).rejects.toMatchObject({ code: "SAFE_LOCKED" });
    await gate.entered;
    safe.lock("close");
    gate.release();
    await result;
    expect(existsSync(path.join(dir, "current"))).toBe(false);
    await expect(safe.setup(PW)).rejects.toMatchObject({ code: "SAFE_LOCKED" });
    await expect(makeSafe().setup(PW)).resolves.toBeUndefined();
  });
  test("第二个文件写失败后没有半个保险箱，并可重试初始化", async () => {
    const { safe, files, dir, makeSafe } = setup();
    const write = files.write.bind(files);
    vi.spyOn(files, "write").mockImplementation(async (file, data, options) => {
      if (file.endsWith("/manifest.json")) throw new Error("synthetic manifest write failure");
      return write(file, data, options);
    });
    await expect(safe.setup(PW)).rejects.toThrow("synthetic manifest write failure");
    expect(existsSync(path.join(dir, "current"))).toBe(false);
    expect(safe.status()).toMatchObject({ initialized: false, locked: true, corrupt: false });
    vi.restoreAllMocks();
    await safe.setup(PW);
    const current = path.join(dir, "current");
    const ring = JSON.parse(readFileSync(path.join(current, "keyring.json"), "utf8")) as { vaultKeyId: string };
    expect(ring).toMatchObject({ format: 1 });
    expect(JSON.parse(readFileSync(path.join(current, "manifest.json"), "utf8"))).toMatchObject({
      format: 1,
      vaultKeyId: ring.vaultKeyId,
      revision: 0,
      entries: {},
      tags: null,
    });
    const reopened = makeSafe();
    expect(reopened.status()).toMatchObject({ initialized: true, locked: true, generation: 0 });
    await reopened.unlock(PW);
    expect(reopened.status()).toMatchObject({ locked: false, generation: 1 });
  });
  test("锁定发生于改密暂存写之后、发布前：原包装密钥保持可用", async () => {
    const { safe, files, dir } = setup();
    await safe.setup(PW);
    const ring = path.join(dir, "current", "keyring.json");
    const original = readFileSync(ring);
    const write = files.write.bind(files);
    const written = signal();
    const release = signal();
    vi.spyOn(files, "write").mockImplementationOnce(async (...args) => {
      const receipt = await write(...args);
      written.resolve();
      await release.promise;
      return receipt;
    });
    const result = expect(safe.changePassword(PW, "new-test-password")).rejects.toMatchObject({ code: "SAFE_LOCKED" });
    await written.promise;
    safe.lock();
    release.resolve();
    await result;
    expect(readFileSync(ring)).toEqual(original);
    await safe.unlock(PW);
  });
  test.each(["仅有旧环", "新旧环混合", "清单损坏"] as const)(
    "%s 拒绝解锁、初始化和导出，磁盘逐字节不变",
    async (scenario) => {
      const { safe, root, dir, files } = setup();
      if (scenario === "仅有旧环") {
        await writeLegacyItem(root, {
          masterPassword: PW,
          value: "retired-test-item",
          type: "token",
          allowedModules: ["ssh"],
        });
      } else {
        await safe.setup(PW);
        await safe.createEntry(personalEntry(safe, "fixture"), local);
        safe.lock();
        if (scenario === "新旧环混合") {
          const old = setup();
          await writeLegacyItem(old.root, { masterPassword: PW, value: "old", type: "token", allowedModules: [] });
          writeFileSync(path.join(dir, "keyring.json"), readFileSync(path.join(old.dir, "keyring.json")));
        } else writeFileSync(path.join(dir, "current", "manifest.json"), "{damaged");
      }
      const bytes = () =>
        readdirSync(dir, { recursive: true, withFileTypes: true })
          .filter((item) => item.isFile())
          .map((item) => [path.join(item.parentPath, item.name), readFileSync(path.join(item.parentPath, item.name))]);
      const before = bytes();
      expect(safe.status()).toMatchObject({ initialized: true, locked: true, corrupt: true });
      for (const call of [
        () => safe.unlock(PW),
        () => safe.setup(PW),
        () => withSafePackageSnapshot(files, async () => undefined),
      ]) {
        await expect(call()).rejects.toThrow(scenario === "清单损坏" ? /manifest.json.*损坏/ : /旧格式/);
        expect(bytes()).toEqual(before);
      }
      if (scenario === "仅有旧环") expect(existsSync(path.join(dir, "current"))).toBe(false);
    },
  );
  test("密码太短拒绝；设置后可解锁；重复设置拒绝", async () => {
    const { safe } = setup();
    await expect(safe.setup("short")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await safe.setup(PW);
    expect(safe.status()).toMatchObject({ initialized: true, locked: false });
    await expect(safe.setup(PW)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    safe.lock();
    expect(safe.status().locked).toBe(true);
    await safe.unlock(PW);
    expect(safe.status().locked).toBe(false);
  });
  test("ACC-SF-02 错误密码 5 次后进入 30 秒冷却，冷却后可再试", async () => {
    const { safe, advance } = setup();
    await safe.setup(PW);
    safe.lock();
    for (let i = 0; i < 5; i++)
      await expect(safe.unlock("wrong-password-1")).rejects.toMatchObject({ code: "SAFE_BAD_PASSWORD" });
    await expect(safe.unlock(PW)).rejects.toMatchObject({
      code: "SAFE_BAD_PASSWORD",
      details: { cooldownSeconds: 30 },
    }); // 正确密码也被拒
    expect(safe.status().cooldownSeconds).toBeGreaterThan(0);
    advance(31_000);
    await safe.unlock(PW);
    expect(safe.status().locked).toBe(false);
  });
  test("锁定状态下操作 → SAFE_LOCKED 带解锁动作", async () => {
    const { safe } = setup();
    await safe.setup(PW);
    safe.lock();
    await expect(safe.listEntries(currentSession(safe), local)).rejects.toMatchObject({
      code: "SAFE_LOCKED",
      recovery: [{ action: "unlock-safe", label: "解锁保险箱" }],
    });
  });
  test("keyring 损坏 → 不可用且不覆盖文件", async () => {
    const { safe, dir } = setup();
    await safe.setup(PW);
    const file = path.join(dir, "current", "keyring.json");
    const original = readFileSync(file, "utf8").replace('"autoLockMinutes": 5', '"autoLockMinutes": 1');
    writeFileSync(file, original);
    expect(safe.status()).toMatchObject({ corrupt: true, locked: true });
    await expect(safe.unlock(PW)).rejects.toThrowError(/损坏/);
    await expect(safe.setup(PW)).rejects.toThrow(/损坏/);
    expect(readFileSync(file, "utf8")).toBe(original);
  });
  test("能通过文件校验和的清单篡改仍会被数据密钥认证拒绝", async () => {
    const { safe, root, dir, files, makeSafe } = setup();
    await safe.setup(PW);
    safe.lock();
    const file = path.join(dir, "current", "manifest.json");
    const valid = readFileSync(file);
    const { checksum: _, ...manifest } = JSON.parse(readFileSync(file, "utf8")) as {
      checksum: string;
      revision: number;
    };
    manifest.revision++;
    const original = JSON.stringify({
      ...manifest,
      checksum: createHash("sha256").update(JSON.stringify(manifest)).digest("hex"),
    });
    writeFileSync(file, original);
    const contents = () =>
      readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((item) => item.isFile())
        .map((item) => [item.name, readFileSync(path.join(item.parentPath, item.name))]);
    const before = contents();
    await expect(safe.unlock(PW)).rejects.toThrow(/manifest.json.*损坏/);
    expect(safe.status()).toMatchObject({ corrupt: true, locked: true, cooldownSeconds: 0 });
    const output = path.join(root, "invalid.zip");
    const exportPackage = vi.fn(async () => writeFileSync(output, "must not publish"));
    await expect(withSafePackageSnapshot(new VaultFiles(root, undefined, true), exportPackage)).rejects.toThrow(
      /manifest.json.*损坏/,
    );
    expect(exportPackage).not.toHaveBeenCalled();
    expect(existsSync(output)).toBe(false);
    expect(() => safeGitSnapshots(files).capture()).toThrow(/manifest.json.*损坏/);
    await expect(makeSafe().setup(PW)).rejects.toThrow(/manifest.json.*损坏/);
    await expect(safe.changePassword(PW, "replacement")).rejects.toThrow(/manifest.json.*损坏/);
    expect(contents()).toEqual(before);
    writeFileSync(file, valid);
    expect(await withSafePackageSnapshot(files, async (required) => required.size)).toBe(2);
    await safe.unlock(PW);
  });
});

describe("自动锁定（ACC-SF-05）", () => {
  test("无操作超时自动锁定；有操作会重置计时", async () => {
    const { safe, advance } = setup();
    await safe.setup(PW);
    await safe.updateSettings({ autoLockMinutes: 1 });
    advance(50_000);
    await safe.listEntries(currentSession(safe), local);
    advance(50_000);
    expect(safe.status().locked).toBe(false);
    advance(15_000);
    expect(safe.status().locked).toBe(true);
    expect(safe.auditList().some((a) => a.action === "lock" && a.subject === "auto")).toBe(true);
  });
  test("非法的自动锁定时间被拒绝；手动锁定后不再有定时器", async () => {
    const { safe, timers } = setup();
    await safe.setup(PW);
    await expect(safe.updateSettings({ autoLockMinutes: 7 })).rejects.toThrow();
    safe.lock();
    expect(timers()).toBe(0);
  });
  test("离开遵循设置；旧会话在重开后也不能返回迟到数据或提交写入", async () => {
    const { safe, files } = setup();
    await safe.setup(PW);
    const original = safe.status().generation;
    safe.lock("leave");
    expect(safe.status()).toMatchObject({ locked: false, generation: original });
    await safe.updateSettings({ lockOnLeave: true });
    const reached = signal(),
      release = signal();
    const writeFile = files.write.bind(files);
    vi.spyOn(files, "write").mockImplementation(async (...args) => {
      if (args[0].endsWith("/entry.bin")) {
        reached.resolve();
        await release.promise;
      }
      return writeFile(...args);
    });
    const write = expect(safe.createEntry(personalEntry(safe, "synthetic"), local)).rejects.toMatchObject({
      code: "SAFE_LOCKED",
    });
    await reached.promise;
    const read = expect(safe.listEntries(currentSession(safe), local)).rejects.toMatchObject({ code: "SAFE_LOCKED" });
    safe.lock("leave");
    expect(safe.status()).toMatchObject({ locked: true, generation: original + 1 });
    await safe.unlock(PW);
    release.resolve();
    await Promise.all([read, write]);
    expect(await safe.listEntries(currentSession(safe), local)).toEqual({ revision: 0, entries: [] });
    expect(safe.auditList()).toContainEqual(expect.objectContaining({ action: "lock", subject: "leave" }));
  });
});

describe("个人条目与旧数据保全", () => {
  test("个人账号只经显式读取取密码，账号内容与名字不进入明文存储", async () => {
    const { safe, root } = setup();
    await safe.setup(PW);
    const value = "synthetic-personal-marker";
    const created = await safe.createEntry(personalEntry(safe, value), local);
    const session = currentSession(safe);
    expect(await safe.revealAccount(session, created.entryId, created.accountIds[0]!, local)).toEqual({
      password: value,
    });
    const detail = await safe.getEntry(session, created.entryId, local);
    expect(detail.accounts[0]?.hasPassword).toBe(true);
    expect(JSON.stringify(detail)).not.toContain(value);
    safe.lock();
    const contains = (dir: string): boolean =>
      readdirSync(dir).some((name) => {
        const file = path.join(dir, name);
        return statSync(file).isDirectory() ? contains(file) : readFileSync(file).includes(value);
      });
    expect(contains(root)).toBe(false);
  });

  test("显示密码在解密前和交付前复核权限，读取期间撤权不交付明文", async () => {
    const { safe } = setup();
    await safe.setup(PW);
    const { entryId, accountIds } = await safe.createEntry(personalEntry(safe, "sensitive fixture"), local);
    const session = currentSession(safe);
    const read = vi.spyOn(SafeStore.prototype, "readEntry");
    let allowed = false;
    const access = {
      subject: "http",
      check() {
        if (!allowed) throw new Error("权限已撤销");
      },
    };
    const reveal = () => safe.revealAccount(session, entryId, accountIds[0]!, access);
    await expect(reveal()).rejects.toThrow("权限已撤销");
    expect(read).not.toHaveBeenCalled();
    allowed = true;
    const pending = reveal();
    expect(read).toHaveBeenCalledOnce();
    allowed = false;
    await expect(pending).rejects.toThrow("权限已撤销");
  });

  test("主密码轮换只替换包裹，同一账号密文及清单字节保留", async () => {
    const { safe, dir } = setup();
    await safe.setup(PW);
    const value = "synthetic-rotation-fixture";
    const it = await safe.createEntry(personalEntry(safe, value), local);
    const dataFile = path.join(dir, "current", "entries", it.entryId + "-1.bin");
    const manifestFile = path.join(dir, "current", "manifest.json");
    const ringFile = path.join(dir, "current", "keyring.json");
    const before = [dataFile, manifestFile, ringFile].map((file) => readFileSync(file));
    await expect(safe.changePassword("wrong-old-pass", "brand-new-password")).rejects.toMatchObject({
      code: "SAFE_BAD_PASSWORD",
    });
    await safe.changePassword(PW, "brand-new-password");
    safe.lock();
    await expect(safe.unlock(PW)).rejects.toMatchObject({ code: "SAFE_BAD_PASSWORD" });
    await safe.unlock("brand-new-password");
    expect(await safe.revealAccount(currentSession(safe), it.entryId, it.accountIds[0]!, local)).toEqual({
      password: value,
    });
    expect(readFileSync(dataFile)).toEqual(before[0]);
    expect(readFileSync(manifestFile)).toEqual(before[1]);
    expect(readFileSync(ringFile)).not.toEqual(before[2]);
  });

  test("发布新清单后回收已替换的条目和标签，保留当前对象、非本库对象和未知文件", async () => {
    const { safe, dir } = setup();
    await safe.setup(PW);
    const session = currentSession(safe);
    const made = await safe.createEntry(personalEntry(safe, "first"), local);
    const tag = await safe.createTag({ session, expectedRevision: 1, name: "示例", color: "blue" }, local);
    const entries = path.join(dir, "current", "entries");
    const tags = path.join(dir, "current", "tags");
    const old = path.join(entries, made.entryId + "-1.bin");
    const unknown = path.join(entries, made.entryId + "-9.bin");
    writeFileSync(unknown, readFileSync(old));
    await safe.updateEntry({ session, entryId: made.entryId, expectedRevision: 1, name: "更新" }, local);
    expect(existsSync(old)).toBe(false);
    expect(existsSync(path.join(tags, "1.bin"))).toBe(true);
    await safe.updateTag({ session, expectedRevision: 3, tagId: tag.tagId, name: "修改", color: "blue" }, local);
    expect(readdirSync(tags)).toEqual(["2.bin"]);
    expect((await safe.getEntry(session, made.entryId, local)).name).toBe("更新");
    await safe.deleteEntry({ session, entryId: made.entryId, expectedRevision: 2, confirmedAccountCount: 1 }, local);
    expect(readdirSync(entries)).toEqual([path.basename(unknown)]);
    safe.lock();
    await safe.unlock(PW);
    expect((await safe.listTags(currentSession(safe), local)).tags[0]?.name).toBe("修改");
  });

  test("共用同一文件服务的导出和发布排队，任何一方在途时都不会回收被引用的对象", async () => {
    const { safe, dir, files } = setup();
    await safe.setup(PW);
    const session = currentSession(safe);
    const { entryId } = await safe.createEntry(personalEntry(safe, "initial"), local);
    const old = `.huhu/safe/current/entries/${entryId}-1.bin`;
    const entered = signal(),
      release = signal();
    const snapshot = withSafePackageSnapshot(files, async (required) => {
      entered.resolve();
      await release.promise;
      expect(required.get(old)).toBe(
        createHash("sha256")
          .update(readFileSync(files.abs(old)))
          .digest("hex"),
      );
    });
    await entered.promise;
    const staged = signal(),
      publish = signal();
    const write = files.write.bind(files);
    vi.spyOn(files, "write").mockImplementation(async (file, bytes, options) => {
      const result = await write(file, bytes, options);
      if (file.endsWith("/manifest.json")) {
        staged.resolve();
        await publish.promise;
      }
      return result;
    });
    const updating = safe.updateEntry({ session, entryId, expectedRevision: 1, name: "新名称" }, local);
    await new Promise((resolve) => setImmediate(resolve));
    const pending = vi.mocked(files.write).mock.calls.length;
    release.resolve();
    await snapshot;
    await Promise.race([staged.promise, updating]);
    const reading = withSafePackageSnapshot(files, async (required) => [...required.keys()]);
    try {
      expect(pending).toBe(0);
      expect(readdirSync(path.join(dir, "current", "entries"))).toEqual([entryId + "-1.bin"]);
    } finally {
      publish.resolve();
    }
    await updating;
    expect(await reading).toContain(`.huhu/safe/current/entries/${entryId}-2.bin`);
    expect(existsSync(files.abs(old))).toBe(false);
  });

  test("不同文件服务的重叠导出不阻塞写入，最后一个读者释放前保留旧密文", async () => {
    const { safe, files, root } = setup();
    await safe.setup(PW);
    const session = currentSession(safe);
    const { entryId } = await safe.createEntry(personalEntry(safe, "initial"), local);
    const file = (version: number) => files.abs(`.huhu/safe/current/entries/${entryId}-${version}.bin`);
    const update = (expectedRevision: number) =>
      safe.updateEntry({ session, entryId, expectedRevision, name: "版本" + expectedRevision }, local);
    const first = signal(),
      second = signal(),
      release = signal(),
      last = signal();
    const a = withSafePackageSnapshot(new VaultFiles(root, undefined, true), async () => {
      first.resolve();
      await release.promise;
    });
    const b = withSafePackageSnapshot(new VaultFiles(root, undefined, true), async () => {
      second.resolve();
      await last.promise;
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("独立文件服务的写入被导出阻塞")), 3000);
      });
      await Promise.race([Promise.all([first.promise, second.promise]).then(() => update(1)), timeout]);
      expect(existsSync(file(1))).toBe(true);
      release.resolve();
      await a;
      await update(2);
      expect(existsSync(file(1))).toBe(true);
      expect(existsSync(file(2))).toBe(true);
    } finally {
      clearTimeout(timer);
      release.resolve();
      last.resolve();
      await Promise.all([a, b]);
    }
    await update(3);
    expect([1, 2, 3, 4].map((n) => existsSync(file(n)))).toEqual([false, false, false, true]);
  });

  test("不同临时目录和主目录环境变量的跨进程只读导出共享租约，释放后下一次发布才回收", async () => {
    const { safe, files, root } = setup();
    await safe.setup(PW);
    const session = currentSession(safe);
    const { entryId } = await safe.createEntry(personalEntry(safe, "original"), local);
    const object = (version: number) => `.huhu/safe/current/entries/${entryId}-${version}.bin`;
    const tsx = createRequire(path.resolve(import.meta.dirname, "../../../apps/cli/package.json")).resolve("tsx");
    const env = { ...process.env };
    for (const key of ["TEMP", "TMP", "TMPDIR", "HOME", "USERPROFILE"]) {
      for (const name of Object.keys(env)) if (name.toUpperCase() === key) delete env[name];
      const external = mkdtempSync(path.join(tmpdir(), "huhu-reader-" + key + "-"));
      dirs.push(external);
      env[key] = external;
    }
    const child = spawn(
      process.execPath,
      [
        "--import",
        pathToFileURL(tsx).href,
        fileURLToPath(new URL("./export-reader.ts", import.meta.url)),
        root,
        object(1),
      ],
      {
        env,
        windowsHide: true,
        timeout: 20_000,
        stdio: ["ignore", "ignore", "pipe", "ipc"],
      },
    );
    let error = "";
    child.stderr!.setEncoding("utf8").on("data", (chunk: string) => {
      error += chunk;
    });
    const closed = once(child, "close");
    try {
      expect(await Promise.race([once(child, "message").then(([value]) => value), closed.then(() => error)])).toBe(
        "selected",
      );
      const leases = readdirSync(leaseDir(root));
      expect(leases).toHaveLength(1);
      expect(JSON.parse(readFileSync(path.join(leaseDir(root), leases[0]!), "utf8"))).toMatchObject({
        pid: child.pid,
        createdAt: expect.any(Number),
      });
      await safe.updateEntry({ session, entryId, expectedRevision: 1, name: "第二版" }, local);
      expect(existsSync(files.abs(object(1)))).toBe(true);
      expect(existsSync(files.abs(object(2)))).toBe(true);
    } finally {
      if (child.connected) child.send("read");
      const [code] = await closed;
      expect(code, error).toBe(0);
    }
    expect(existsSync(leaseDir(root))).toBe(false);
    await safe.updateEntry({ session, entryId, expectedRevision: 2, name: "第三版" }, local);
    expect([1, 2, 3].map((n) => existsSync(files.abs(object(n))))).toEqual([false, false, true]);
  }, 30_000);

  test("导出在选定文件之前就有租约，回调失败也会释放且只读库不落盘", async () => {
    const { root } = setup();
    const reader = new VaultFiles(root, undefined, true);
    const capture = SafeStore.prototype.packageFiles;
    const files = vi.spyOn(SafeStore.prototype, "packageFiles").mockImplementation(function (this: SafeStore) {
      expect(readdirSync(leaseDir(root))).toHaveLength(1);
      return capture.call(this);
    });
    await expect(
      withSafePackageSnapshot(reader, async () => {
        expect(readdirSync(leaseDir(root))).toHaveLength(1);
        throw new Error("导出回调中断");
      }),
    ).rejects.toThrow("导出回调中断");
    expect(files).toHaveBeenCalledOnce();
    expect(existsSync(leaseDir(root))).toBe(false);
    expect(readdirSync(root)).toEqual([]);
  });

  test.each(["无法查询", "位于库内", "缓存路径异常", "缓存目录链接到库内"])(
    "系统用户目录%s时拒绝导出，独立发布保留旧密文",
    async (reason) => {
      const { safe, files, root } = setup();
      await safe.setup(PW);
      const session = currentSession(safe);
      const { entryId } = await safe.createEntry(personalEntry(safe, "initial"), local);
      const info = os.userInfo();
      const userInfo = vi.spyOn(os, "userInfo");
      if (reason === "无法查询")
        userInfo.mockImplementation(() => {
          throw new Error("no profile");
        });
      else if (reason === "位于库内") userInfo.mockReturnValue({ ...info, homedir: root });
      else {
        const home = mkdtempSync(path.join(tmpdir(), "huhu-profile-"));
        dirs.push(home);
        userInfo.mockReturnValue({ ...info, homedir: home });
        const base = path.dirname(leaseDir(root));
        mkdirSync(path.dirname(base), { recursive: true });
        if (reason === "缓存目录链接到库内") symlinkSync(root, base, process.platform === "win32" ? "junction" : "dir");
        else writeFileSync(base, "occupied");
      }
      const before = readdirSync(root, { recursive: true });
      await expect(
        withSafePackageSnapshot(new VaultFiles(root, undefined, true), async () => undefined),
      ).rejects.toThrow();
      expect(readdirSync(root, { recursive: true })).toEqual(before);
      await safe.updateEntry({ session, entryId, expectedRevision: 1, name: "第二版" }, local);
      expect(
        [1, 2].map((revision) => existsSync(files.abs(`.huhu/safe/current/entries/${entryId}-${revision}.bin`))),
      ).toEqual([true, true]);
    },
  );

  test("无法解析或无权探测的租约保留旧对象，只清理明确失效的租约", async () => {
    const { safe, files, root } = setup();
    await safe.setup(PW);
    const session = currentSession(safe);
    const { entryId } = await safe.createEntry(personalEntry(safe, "initial"), local);
    const old = files.abs(`.huhu/safe/current/entries/${entryId}-1.bin`);
    const update = (expectedRevision: number) =>
      safe.updateEntry({ session, entryId, expectedRevision, name: "版本" + expectedRevision }, local);
    const dir = leaseDir(root);
    const file = path.join(dir, randomUUID() + ".lease");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    try {
      writeFileSync(file, "{incomplete");
      await update(1);
      expect(existsSync(old)).toBe(true);
      expect(readFileSync(file, "utf8")).toBe("{incomplete");
      const pid = 2147483647;
      writeFileSync(file, JSON.stringify({ pid, createdAt: Date.now() }));
      const probe = vi.spyOn(process, "kill");
      for (const code of ["EPERM", "ESRCH"]) {
        probe.mockImplementationOnce(() => {
          throw Object.assign(new Error(code), { code });
        });
        await update(code === "EPERM" ? 2 : 3);
        expect(probe).toHaveBeenLastCalledWith(pid, 0);
        expect(existsSync(file)).toBe(code === "EPERM");
        expect(existsSync(old)).toBe(code === "EPERM");
      }
    } finally {
      rmSync(file, { force: true });
      rmdirSync(dir);
    }
  });

  test.each(["Git 跟踪", "同步排除", "另有硬链接", "归属不明"] as const)("%s 时保留本地旧密文", async (reason) => {
    const { safe, root, dir, files } = setup();
    await safe.setup(PW);
    const session = currentSession(safe);
    await safe.createTag({ session, expectedRevision: 0, name: "首个", color: "blue" }, local);
    const old = path.join(dir, "current", "tags", "1.bin");
    const bytes = readFileSync(old);
    if (reason === "Git 跟踪") {
      mkdirSync(path.join(root, ".git"));
      expect(safeGitSnapshots(files).capture().get(".huhu/safe/current/tags/1.bin")).toEqual(bytes);
    } else if (reason === "同步排除") {
      mkdirSync(path.join(root, ".huhu", "sync"));
      writeFileSync(path.join(root, ".huhu", "sync", "config.json"), JSON.stringify({ exclude: [".huhu/safe/**"] }));
    } else if (reason === "另有硬链接") {
      linkSync(old, path.join(dir, "保留.bin"));
    } else {
      const write = files.write.bind(files);
      vi.spyOn(files, "write").mockImplementation(async (file, data, options) => {
        const result = await write(file, data, options);
        if (file.endsWith("/manifest.json")) {
          bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 1;
          writeFileSync(old, bytes);
        }
        return result;
      });
    }
    await safe.createTag({ session, expectedRevision: 1, name: "第二个", color: "green" }, local);
    expect(readFileSync(old)).toEqual(bytes);
    expect((await safe.listTags(session, local)).tags).toHaveLength(2);
  });
});
