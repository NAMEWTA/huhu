import {
  renameSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { unzipSync, zipSync } from "fflate";
import { createHash, randomBytes } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import { errors, HuhuError } from "@huhu/contracts";
import { renameNoReplace } from "../src/rename.js";
import { exportPackage, importPackage, readBoundedZip } from "../src/index.js";
import { MAX_ENTRIES, MAX_DIRECTORY_BYTES, MAX_MANIFEST_BYTES } from "../src/package/stream-zip.js";

vi.mock("../src/rename.js", async (original) => {
  const rename = await original<typeof import("../src/rename.js")>();
  return { ...rename, renameNoReplace: vi.fn(rename.renameNoReplace) };
});

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-pk-"));
  dirs.push(d);
  return d;
};
function makeVault() {
  const root = tmp();
  mkdirSync(path.join(root, ".huhu/runtime/m1"), { recursive: true });
  mkdirSync(path.join(root, ".huhu/safe"), { recursive: true });
  writeFileSync(
    path.join(root, ".huhu/vault.json"),
    JSON.stringify({
      kind: "huhu-vault",
      id: "vault-abc123",
      name: "测试库",
      description: "",
      formatVersion: 1,
      createdAt: "2026-11-10T00:00:00Z",
    }),
  );
  writeFileSync(path.join(root, ".huhu/runtime/m1/engine.json"), "runtime");
  writeFileSync(path.join(root, ".huhu/gateways.json"), '{"tokens":[{"id":"local-fixture"}]}');
  writeFileSync(path.join(root, ".huhu/safe/keyring.json"), "{}");
  writeFileSync(path.join(root, "笔记.md"), "# 笔记\n");
  writeFileSync(path.join(root, "pic.png"), Buffer.from([1, 2, 3]));
  return root;
}
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
function evilZip(files: Record<string, string>, manifestFiles?: { path: string; content: string }[]) {
  const entries: Record<string, Uint8Array> = {};
  for (const [p, c] of Object.entries(files)) entries[p] = Buffer.from(c);
  const list = (manifestFiles ?? Object.entries(files).map(([path, content]) => ({ path, content }))).map((f) => ({
    path: f.path,
    sha256: sha(Buffer.from(f.content)),
    size: Buffer.from(f.content).length,
  }));
  entries["huhu-package.json"] = Buffer.from(
    JSON.stringify({
      format: "huhu-package",
      version: 1,
      vaultId: "vault-x",
      vaultName: "x",
      createdAt: "",
      files: list,
    }),
  );
  const d = tmp();
  const p = path.join(d, "evil.zip");
  writeFileSync(p, zipSync(entries));
  return p;
}
const VJ = JSON.stringify({
  kind: "huhu-vault",
  id: "vault-evil1",
  name: "e",
  description: "",
  formatVersion: 1,
  createdAt: "",
});

// Upgrade the final entry's sizes in a two-file archive, keeping both local
// offsets unchanged. Use the ZIP64 directory record for the global bounds.
function zip64Fixture() {
  const archive = evilZip({ ".huhu/vault.json": VJ });
  const bytes = readFileSync(archive);
  const end = bytes.length - 22;
  const central = bytes.readUInt32LE(end + 16);
  const last = bytes.lastIndexOf(Buffer.from([80, 75, 1, 2]));
  const local = bytes.readUInt32LE(last + 42);
  const insert = local + 30 + bytes.readUInt16LE(local + 26);
  const extra = Buffer.alloc(20);
  extra.writeUInt16LE(1);
  extra.writeUInt16LE(16, 2);
  extra.writeBigUInt64LE(BigInt(bytes.readUInt32LE(last + 24)), 4);
  extra.writeBigUInt64LE(BigInt(bytes.readUInt32LE(last + 20)), 12);
  bytes.writeUInt16LE(45, local + 4);
  bytes.writeUInt16LE(45, last + 6);
  bytes.fill(255, local + 18, local + 26);
  bytes.fill(255, last + 20, last + 28);
  bytes.writeUInt16LE(extra.length, local + 28);
  bytes.writeUInt16LE(extra.length, last + 30);
  const footer = Buffer.alloc(56);
  footer.writeUInt32LE(0x06064b50);
  footer.writeBigUInt64LE(44n, 4);
  footer.writeUInt16LE(45, 12);
  footer.writeUInt16LE(45, 14);
  footer.writeBigUInt64LE(2n, 24);
  footer.writeBigUInt64LE(2n, 32);
  footer.writeBigUInt64LE(BigInt(end - central + 20), 40);
  footer.writeBigUInt64LE(BigInt(central + 20), 48);
  const locator = Buffer.alloc(20);
  locator.writeUInt32LE(0x07064b50);
  locator.writeBigUInt64LE(BigInt(end + 40), 8);
  locator.writeUInt32LE(1, 16);
  bytes.fill(255, end + 8, end + 20);
  const zip = Buffer.concat([
    bytes.subarray(0, insert),
    extra,
    bytes.subarray(insert, end),
    extra,
    footer,
    locator,
    bytes.subarray(end),
  ]);
  return { zip, archive, localExtra: insert, tail: end + 40, locator: end + 96 };
}

test("合法单盘 ZIP64 按两套长度恢复", () => {
  const { zip, archive } = zip64Fixture();
  writeFileSync(archive, zip);
  expect(importPackage(archive, path.join(tmp(), "target"))).toMatchObject({ vaultId: "vault-evil1", files: 1 });
});
test.each(["size", "packed", "disk", "disks", "length", "gap", "entries", "directory", "manifest"])(
  "导入阶段拒绝 ZIP64 异常或资源越界 %s",
  (mode) => {
    const { zip, archive, localExtra, tail, locator } = zip64Fixture();
    let reason = /zip/;
    if (mode === "size") zip.writeBigUInt64LE(1n, localExtra + 4);
    if (mode === "packed") zip.writeBigUInt64LE(1n, localExtra + 12);
    if (mode === "disk") zip.writeUInt32LE(1, locator + 4);
    if (mode === "disks") zip.writeUInt32LE(2, locator + 16);
    if (mode === "length") zip.writeBigUInt64LE(43n, tail + 4);
    if (mode === "gap") zip.writeBigUInt64LE(45n, tail + 4);
    if (mode === "entries") {
      zip.writeBigUInt64LE(BigInt(MAX_ENTRIES + 1), tail + 24);
      zip.writeBigUInt64LE(BigInt(MAX_ENTRIES + 1), tail + 32);
      reason = /条目数量/;
    }
    if (mode === "directory") {
      zip.writeBigUInt64LE(BigInt(MAX_DIRECTORY_BYTES + 1), tail + 40);
      reason = /中央目录/;
    }
    if (mode === "manifest") {
      zip.writeBigUInt64LE(BigInt(MAX_MANIFEST_BYTES + 1), tail - 16);
      zip.writeBigUInt64LE(BigInt(MAX_MANIFEST_BYTES + 1), localExtra + 4);
      reason = /清单超过/;
    }
    writeFileSync(archive, zip);
    const parent = tmp();
    expect(() => importPackage(archive, path.join(parent, "target"))).toThrow(reason);
    expect(readdirSync(parent)).toEqual([]);
  },
);
test.each([false, true])("先筛选源卷文件，再校验可移植名称，入选 %s", async (selected) => {
  const root = makeVault();
  const hidden = "unselected-private.md.";
  writeFileSync(path.toNamespacedPath(path.join(root, hidden)), "private");
  expect(readdirSync(root)).toContain(hidden);
  const zip = path.join(tmp(), "selection.zip");
  const task = exportPackage(root, zip, { includeFile: (name) => selected || name !== hidden });
  if (selected) {
    await expect(task).rejects.toThrow(/非法路径/);
    expect(existsSync(zip)).toBe(false);
  } else {
    const output = await task;
    expect(JSON.stringify(output)).not.toContain(hidden);
    expect(Object.keys(unzipSync(readFileSync(zip)))).not.toContain(hidden);
  }
});
test("未入选的计算条目不做规范检查也不消耗预算，已选计算条目仍覆盖源文件", async () => {
  const root = makeVault();
  const zip = path.join(tmp(), "selection.zip");
  const computedFiles = new Map<string, Uint8Array>([
    ["secret:private", Buffer.from("hidden")],
    ["笔记.md", Buffer.from("selected")],
  ]);
  for (let i = 0; i < 130; i++) computedFiles.set("secret" + i + "a".repeat(65000), new Uint8Array());
  const manifest = await exportPackage(root, zip, { computedFiles, includeFile: (name) => !name.startsWith("secret") });
  expect(JSON.stringify(manifest)).not.toContain("secret");
  expect(manifest.files.filter((f) => f.path === "笔记.md")).toHaveLength(1);
  expect(Buffer.from(unzipSync(readFileSync(zip))["笔记.md"]!).toString()).toBe("selected");
});
test("导出同样限制中央目录预算，拒绝后无半成品", async () => {
  const root = makeVault(),
    out = tmp();
  const computedFiles = new Map<string, Uint8Array>();
  for (let i = 0; i < 130; i++) computedFiles.set(i + "a".repeat(65000), new Uint8Array());
  await expect(exportPackage(root, path.join(out, "limit.zip"), { computedFiles })).rejects.toThrow(/中央目录/);
  expect(readdirSync(out)).toEqual([]);
});

test("bounded ZIP inspection rejects non-canonical paths, case collisions and excess declared data", () => {
  const byte = new Uint8Array([1]);
  const limits = { archiveBytes: 4096, entryBytes: 10, totalBytes: 12, entries: 5 };
  expect(() => readBoundedZip(zipSync({ "../outside.txt": byte }), limits)).toThrow();
  expect(() => readBoundedZip(zipSync({ Foo: byte, foo: byte }), limits)).toThrow(/重复/);
  expect(() => readBoundedZip(zipSync({ first: new Uint8Array(7), second: new Uint8Array(6) }), limits)).toThrow(
    /超出上限/,
  );
  expect(() => readBoundedZip(zipSync({ large: new Uint8Array(11) }), limits)).toThrow(/超出上限/);
  expect(readBoundedZip(zipSync({ "data/info.txt": byte }), limits).get("data/info.txt")).toEqual(byte);
});

describe("数据包", () => {
  test("导出排除运行和认证状态，导入后保留业务数据及 Vault ID", async () => {
    const root = makeVault();
    const zip = path.join(tmp(), "out.zip");
    const m = await exportPackage(root, zip);
    expect(m.files.map((f) => f.path)).toEqual([".huhu/safe/keyring.json", ".huhu/vault.json", "pic.png", "笔记.md"]);
    const target = path.join(tmp(), "imported");
    const r = importPackage(zip, target);
    expect(r.vaultId).toBe("vault-abc123");
    expect(readFileSync(path.join(target, "笔记.md"), "utf8")).toBe("# 笔记\n");
    expect([...readFileSync(path.join(target, "pic.png"))]).toEqual([1, 2, 3]);
    expect(existsSync(path.join(target, ".huhu/runtime"))).toBe(false);
    expect(existsSync(path.join(target, ".huhu/gateways.json"))).toBe(false);
  });
  test("整棵本地目录不出库，携带密文并保留同前缀目录", async () => {
    const root = makeVault();
    for (const file of [
      ".huhu/local/ssh/passphrase",
      ".huhu/local/private/nested/backup",
      ".huhu/localize/shared.json",
      ".huhu/ssh/credentials/key.json",
    ]) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), "fixture");
    }
    linkSync(path.join(root, ".huhu/local/ssh/passphrase"), path.join(root, "alias.md"));
    const zip = path.join(tmp(), "portable.zip");
    const files = (await exportPackage(root, zip)).files.map(({ path }) => path);
    expect(files).not.toContain("alias.md");
    expect(files).toContain(".huhu/ssh/credentials/key.json");
    expect(files).toContain(".huhu/localize/shared.json");
    expect(files.some((item) => item.startsWith(".huhu/local/"))).toBe(false);
    expect(Object.keys(unzipSync(readFileSync(zip))).some((item) => item.startsWith(".huhu/local/"))).toBe(false);
    const target = path.join(tmp(), "restore");
    importPackage(evilZip({ ".huhu/vault.json": VJ, ".huhu/local/nested/file": "omitted" }), target);
    expect(existsSync(path.join(target, ".huhu/local"))).toBe(false);
  });
  test("B07 首次和再次保存显示偏好不改变包清单，忽略外来偏好并保留相近文件", async () => {
    const root = makeVault();
    const file = ".huhu/notes/ui-preferences.json";
    const sibling = file + ".notes";
    const ordinary = "notes/ui-preferences.json";
    for (const relative of [sibling, ordinary]) {
      mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
      writeFileSync(path.join(root, relative), "kept");
    }
    const snapshot = async () => {
      const zip = path.join(tmp(), "portable.zip");
      const manifest = await exportPackage(root, zip);
      const names = Object.keys(unzipSync(readFileSync(zip)));
      expect(names).not.toContain(file);
      expect(names).toEqual(expect.arrayContaining([sibling, ordinary]));
      return manifest.files;
    };
    const baseline = await snapshot();
    for (const displayIgnore of ["/notes/", "/.agents/skills/fixture/"]) {
      const text = JSON.stringify({ displayIgnore });
      writeFileSync(path.join(root, file), text);
      expect(await snapshot()).toEqual(baseline);
      expect(readFileSync(path.join(root, file), "utf8")).toBe(text);
    }
    const source = ".huhu/notes/UI-Preferences.json";
    const target = path.join(tmp(), "restored");
    importPackage(evilZip({ ".huhu/vault.json": VJ, [source]: "foreign", [sibling]: "keep" }), target);
    expect(existsSync(path.join(target, source))).toBe(false);
    expect(readFileSync(path.join(target, sibling), "utf8")).toBe("keep");
  });
  test("B07 外来包不能用同名目录占据显示偏好文件，保留相近目录的普通文件", () => {
    const reserved = ".huhu/notes/UI-Preferences.json";
    const sibling = ".huhu/notes/ui-preferences.json.notes/nested/keep.md";
    const target = path.join(tmp(), "restored");
    const zip = evilZip({
      ".huhu/vault.json": VJ,
      [reserved + "/nested/unwanted.md"]: "foreign",
      [sibling]: "keep",
    });
    importPackage(zip, target);
    expect(existsSync(path.join(target, reserved))).toBe(false);
    expect(readFileSync(path.join(target, sibling), "utf8")).toBe("keep");
  });
  test("SSH 凭证随库，主机指纹不进入包也不从包恢复", async () => {
    const root = makeVault();
    const trust = ".huhu/ssh/known_hosts";
    const credential = ".huhu/ssh/credentials/synthetic.json";
    const sibling = ".huhu/ssh/known_hosts_notes.md";
    mkdirSync(path.dirname(path.join(root, credential)), { recursive: true });
    writeFileSync(path.join(root, trust), "device-only");
    writeFileSync(path.join(root, credential), "vault-owned");
    writeFileSync(path.join(root, sibling), "notes");
    const zip = path.join(tmp(), "portable.zip");
    const manifest = await exportPackage(root, zip);
    expect(manifest.files.map(({ path }) => path)).not.toContain(trust);
    const names = Object.keys(unzipSync(readFileSync(zip)));
    expect(names).not.toContain(trust);
    expect(names).toEqual(expect.arrayContaining([credential, sibling]));
    expect(readFileSync(path.join(root, trust), "utf8")).toBe("device-only");
    const target = path.join(tmp(), "imported");
    importPackage(
      evilZip({
        ".huhu/vault.json": VJ,
        ".huhu/ssh/Known_Hosts": "foreign",
        [credential]: "vault-owned",
        [sibling]: "notes",
      }),
      target,
    );
    expect(existsSync(path.join(target, ".huhu/ssh/Known_Hosts"))).toBe(false);
    expect(readFileSync(path.join(target, credential), "utf8")).toBe("vault-owned");
    expect(readFileSync(path.join(target, sibling), "utf8")).toBe("notes");
  });
  test("不含附件", async () => {
    const m = await exportPackage(makeVault(), path.join(tmp(), "o.zip"), { includeAttachments: false });
    expect(m.files.map((f) => f.path)).not.toContain("pic.png");
  });
  test("导出时跳过正在写入的计划主库和回滚日志，导入时过滤全部 SQLite 本机条目", async () => {
    const root = makeVault();
    const relative = ".huhu/automations/automations.sqlite";
    const file = path.join(root, relative);
    mkdirSync(path.dirname(file));
    writeFileSync(path.join(root, ".huhu/automations/scripts.json"), "{}");
    const db = new DatabaseSync(file);
    try {
      expect(db.prepare("PRAGMA journal_mode=DELETE").get()).toMatchObject({ journal_mode: "delete" });
      db.exec("CREATE TABLE plans (id TEXT); BEGIN IMMEDIATE; INSERT INTO plans VALUES ('local-only')");
      expect(existsSync(file + "-journal")).toBe(true);
      const destination = path.join(tmp(), "export.zip");
      const manifest = await exportPackage(root, destination);
      expect(manifest.files.some(({ path }) => path.startsWith(relative))).toBe(false);
      expect(Object.keys(unzipSync(readFileSync(destination))).some((name) => name.startsWith(relative))).toBe(false);
      const restored = path.join(tmp(), "restored");
      importPackage(destination, restored);
      expect(readdirSync(path.join(restored, ".huhu/automations"))).toEqual(["scripts.json"]);
      expect(readFileSync(path.join(restored, "笔记.md"), "utf8")).toBe("# 笔记\n");
      expect(existsSync(file + "-journal")).toBe(true);
    } finally {
      db.close();
    }
    const supplied = evilZip({
      ".huhu/vault.json": VJ,
      ".huhu/AUTOMATIONS/Automations.sqlite": "machine-local",
      [relative + "-journal"]: "rollback",
      [relative + "-wal"]: "WAL",
      [relative + "-shm"]: "WAL index",
      ".huhu/automations/scripts.json": "{}",
      "笔记.md": "# 哨兵",
    });
    const target = path.join(tmp(), "filtered");
    expect(importPackage(supplied, target).files).toBe(3);
    expect(readdirSync(path.join(target, ".huhu/automations"))).toEqual(["scripts.json"]);
    expect(readFileSync(path.join(target, "笔记.md"), "utf8")).toBe("# 哨兵");
  });
  const dispatch = ["codex", "claude", "pi", "agy"].map((cli) => `.huhu/homecli/${cli}-dispatch`);
  const portable = [
    ".huhu/history/managed-versions/fixture.json",
    ".huhu/homecli/spaces/space-fixture.json",
    ".huhu/homecli/workspace-layout.snapshot.json",
    ".huhu/homecli/codex-dispatch-notes/example.json",
    ".huhu/ssh/credentials/key.json",
  ];
  const local = [
    ".huhu/history/local/fixture.json",
    ".huhu/runtime/win/herdr/state/herdr-core/huhu/docs.json",
    ...["sessions", "launch-requests", "dispatches", "dispatch-input-intents", "dispatch-stop-intents"].map(
      (dir) => `.huhu/homecli/${dir}/fixture.json`,
    ),
    ...dispatch.flatMap((dir) => [dir + "/run/control.json", dir.toUpperCase() + "/stop.json"]),
  ];
  test("导入只还原业务定义，忽略本地 Core 状态、会话回执与 HomeCLI 执行控制", () => {
    const files = Object.fromEntries([...portable, ...local].map((name) => [name, name]));
    const file = evilZip({ ...files, ".huhu/vault.json": VJ, ".huhu/Gateways.json": '{"tokens":[{"id":"local"}]}' });
    const target = path.join(tmp(), "unpacked");
    expect(importPackage(file, target).files).toBe(portable.length + 1);
    for (const name of portable) expect(readFileSync(path.join(target, name), "utf8")).toBe(name);
    for (const name of local) expect(existsSync(path.join(target, name))).toBe(false);
    for (const dir of ["runtime", "homecli/sessions", "homecli/launch-requests"])
      expect(existsSync(path.join(target, ".huhu", dir))).toBe(false);
  });
  test.each([true, false])("保留工作区和凭据，排除 HomeCLI 执行控制，含附件 %s", async (includeAttachments) => {
    const root = makeVault();
    for (const relative of [...portable, ...local]) {
      const target = path.join(root, relative);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, relative);
    }
    const zip = path.join(tmp(), "exported.zip");
    const computedFiles = new Map([[".huhu/HomeCLI/Pi-Dispatch/start.json", Buffer.from("{}")]]);
    await expect(exportPackage(root, zip, { computedFiles })).rejects.toThrow(/计算的数据包条目无效/);
    const { files } = await exportPackage(root, zip, { includeAttachments, includeFile: () => true });
    const entries = files.map((file) => file.path);
    expect(Object.keys(unzipSync(readFileSync(zip))).sort()).toEqual([...entries, "huhu-package.json"].sort());
    const names = new Set(entries.map((name) => name.toLowerCase()));
    const imported = path.join(tmp(), "imported");
    importPackage(zip, imported);
    for (const relative of portable) {
      expect(entries).toContain(relative);
      expect(readFileSync(path.join(imported, relative), "utf8")).toBe(relative);
    }
    for (const relative of local) {
      expect(names.has(relative.toLowerCase())).toBe(false);
      expect(existsSync(path.join(imported, relative))).toBe(false);
    }
  });
  test("同 id 已存在 → 生成新 id", async () => {
    const zip = path.join(tmp(), "o.zip");
    await exportPackage(makeVault(), zip);
    const r = importPackage(zip, path.join(tmp(), "t"), { existingVaultIds: ["vault-abc123"] });
    expect(r.vaultId).not.toBe("vault-abc123");
  });
  test("取消导出不留半成品", async () => {
    const ac = new AbortController();
    ac.abort();
    const dest = path.join(tmp(), "o.zip");
    await expect(exportPackage(makeVault(), dest, { signal: ac.signal })).rejects.toThrow();
    expect(existsSync(dest)).toBe(false);
    expect(readdirSync(path.dirname(dest)).filter((f) => f.endsWith(".partial"))).toEqual([]);
  });
  test("目标非空 → 拒绝", async () => {
    const zip = path.join(tmp(), "o.zip");
    await exportPackage(makeVault(), zip);
    const t = tmp();
    writeFileSync(path.join(t, "x"), "1");
    expect(() => importPackage(zip, t)).toThrowError(/必须为空/);
  });
  test("暂存核验期间写入原目标的文件不会被覆盖", async () => {
    const zip = path.join(tmp(), "staged.zip");
    await exportPackage(makeVault(), zip);
    const target = tmp();
    expect(() =>
      importPackage(zip, target, {
        validateStaging(files, restored) {
          expect(files.readOnly).toBe(true);
          expect(files.read("笔记.md")?.bytes.toString()).toBe("# 笔记\n");
          expect(restored.get("笔记.md")).toBe(sha(Buffer.from("# 笔记\n")));
          writeFileSync(path.join(target, "other.txt"), "保留");
        },
      }),
    ).toThrow();
    expect(readdirSync(target)).toEqual(["other.txt"]);
    expect(readFileSync(path.join(target, "other.txt"), "utf8")).toBe("保留");
  });
  const cases: [string, () => string, RegExp][] = [
    ["绝对路径", () => evilZip({ "/etc/x": "1", ".huhu/vault.json": VJ }), /非法路径/],
    ["..", () => evilZip({ "../escape.md": "1", ".huhu/vault.json": VJ }), /非法路径/],
    ["重复路径(大小写)", () => evilZip({ "A.md": "1", "a.md": "2", ".huhu/vault.json": VJ }), /重复路径/],
    [
      "哈希不符",
      () =>
        evilZip({ "a.md": "tampered", ".huhu/vault.json": VJ }, [
          { path: "a.md", content: "original" },
          { path: ".huhu/vault.json", content: VJ },
        ]),
      /哈希不符/,
    ],
    [
      "清单外文件",
      () => {
        const zip = evilZip({ ".huhu/vault.json": VJ });
        const entries = unzipSync(readFileSync(zip));
        entries["extra.md"] = Buffer.from("x");
        writeFileSync(zip, zipSync(entries));
        return zip;
      },
      /清单之外/,
    ],
    ["缺 vault.json", () => evilZip({ "a.md": "1" }), /缺少 \.huhu\/vault\.json/],
  ];
  for (const [name, make, msg] of cases) {
    test(`ACC-WB-04：恶意包被拒且不留文件：${name}`, () => {
      const zip = make();
      const parent = tmp();
      const target = path.join(parent, "t");
      expect(() => importPackage(zip, target)).toThrowError(msg);
      expect(existsSync(target)).toBe(false);
      expect(readdirSync(parent)).toEqual([]);
    });
  }
  test("不是 zip", () => {
    const f = path.join(tmp(), "x.zip");
    writeFileSync(f, "not a zip");
    expect(() => importPackage(f, path.join(tmp(), "t"))).toThrowError(/zip/);
  });
});

test("分块解压期间可取消并完全清理暂存目录，随后重试可发布", async () => {
  const root = makeVault(),
    out = tmp();
  const archive = path.join(out, "large.zip"),
    target = path.join(out, "restored");
  const payload = randomBytes(3 * 1024 * 1024);
  writeFileSync(path.join(root, "large.bin"), payload);
  await exportPackage(root, archive);
  const stop = new AbortController();
  const pending = importPackage(archive, target, { signal: stop.signal });
  await new Promise<void>((resolve) => setImmediate(resolve));
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(readdirSync(out).some((p) => p.startsWith(".huhu-import-"))).toBe(true);
  stop.abort();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(readdirSync(out)).toEqual(["large.zip"]);
  const done = await importPackage(archive, target, { signal: new AbortController().signal });
  expect(done.vaultId).toBe("vault-abc123");
  expect(sha(readFileSync(path.join(target, "large.bin")))).toBe(sha(payload));
});
test.skipIf(process.platform !== "win32").each(["success", "abort", "conflict"])(
  "恢复目录独占移动暂时失败，重试前重新核验 %s",
  async (mode) => {
    const stop = new AbortController();
    const out = tmp();
    const target = path.join(out, "target");
    const archive = evilZip({ ".huhu/vault.json": VJ });
    const move = vi.mocked(renameNoReplace).mockClear();
    move.mockImplementationOnce(() => {
      if (mode === "abort") stop.abort();
      if (mode === "conflict") {
        mkdirSync(target);
        writeFileSync(path.join(target, "winner"), "original");
      }
      throw new HuhuError("INVALID_INPUT", "暂时拒绝移动", { details: { systemCode: 5 } });
    });
    const restore = importPackage(archive, target, { signal: stop.signal });
    if (mode === "success") {
      await expect(restore).resolves.toMatchObject({ vaultId: "vault-evil1" });
      expect(move.mock.calls[0]).toEqual(move.mock.calls[1]);
      expect(readFileSync(path.join(target, ".huhu/vault.json"), "utf8")).toBe(VJ);
    } else {
      await expect(restore).rejects.toMatchObject(
        mode === "abort" ? { name: "AbortError" } : { code: "NAME_CONFLICT" },
      );
      expect(move).toHaveBeenCalledTimes(1);
      if (mode === "conflict") expect(readFileSync(path.join(target, "winner"), "utf8")).toBe("original");
    }
    expect(readdirSync(out)).toEqual(mode === "abort" ? [] : ["target"]);
  },
);
test.skipIf(process.platform !== "win32").each([1, 17, 50, 87, 183, "EINVAL", "EXDEV", "EEXIST", "INVALID_INPUT"])(
  "独占移动错误 %s 不得重试",
  async (code) => {
    const archive = evilZip({ ".huhu/vault.json": VJ });
    const failure =
      typeof code === "number"
        ? new HuhuError("INVALID_INPUT", "拒绝", { details: { systemCode: code } })
        : Object.assign(new Error("拒绝"), { code });
    const move = vi
      .mocked(renameNoReplace)
      .mockClear()
      .mockImplementationOnce(() => {
        throw failure;
      });
    const out = tmp();
    await expect(
      importPackage(archive, path.join(out, "target"), { signal: new AbortController().signal }),
    ).rejects.toBe(failure);
    expect(move).toHaveBeenCalledOnce();
    expect(readdirSync(out)).toEqual([]);
  },
);
test.each(["failure", "abort", "wait", "wait-abort"])("暂存路径已被替换，失败和取消不删除替代目录 %s", async (mode) => {
  const archive = evilZip({ ".huhu/vault.json": VJ });
  const out = tmp();
  const stop = new AbortController();
  const victim = (stage: string) => {
    renameSync(stage, path.join(out, "aside"));
    mkdirSync(stage);
    writeFileSync(path.join(stage, "other"), "preserve");
    if (mode.endsWith("abort")) stop.abort();
  };
  const delayed = mode.startsWith("wait") && process.platform === "win32";
  const move = vi.mocked(renameNoReplace).mockClear();
  if (delayed)
    move.mockImplementationOnce((stage) => {
      queueMicrotask(() => victim(stage));
      throw Object.assign(new Error("busy"), { code: "EACCES" });
    });
  const diagnostic = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const result = importPackage(archive, path.join(out, "target"), {
      signal: stop.signal,
      validateStaging(files) {
        if (delayed) return;
        victim(files.root);
        if (!stop.signal.aborted) throw errors.invalidInput("validation failed");
      },
    });
    if (mode.endsWith("abort")) await expect(result).rejects.toMatchObject({ name: "AbortError" });
    else await expect(result).rejects.toThrow(delayed ? /暂存目录已更换/ : /validation failed/);
    expect(move).toHaveBeenCalledTimes(delayed ? 1 : 0);
    expect(existsSync(path.join(out, "target"))).toBe(false);
    const kept = readdirSync(out).find((item) => item.startsWith(".huhu-import-"))!;
    expect(readFileSync(path.join(out, kept, "other"), "utf8")).toBe("preserve");
    expect(diagnostic).toHaveBeenCalledOnce();
  } finally {
    diagnostic.mockRestore();
  }
});
test("暂存回调取消绝不发布，原空目录保留", async () => {
  const stop = new AbortController(),
    target = tmp();
  const archive = evilZip({ ".huhu/vault.json": VJ });
  await expect(
    importPackage(archive, target, {
      signal: stop.signal,
      validateStaging() {
        stop.abort();
      },
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(readdirSync(target)).toEqual([]);
});
test("拒绝与中央目录不一致的流式数据描述符", async () => {
  const out = tmp();
  const archive = path.join(out, "descriptor.zip");
  await exportPackage(makeVault(), archive);
  const bytes = readFileSync(archive);
  const descriptor = bytes.indexOf(Buffer.from([80, 75, 7, 8]));
  expect(descriptor).toBeGreaterThan(0);
  bytes.writeUInt32LE(0xffffffff, descriptor + 12);
  writeFileSync(archive, bytes);
  expect(() => importPackage(archive, path.join(out, "target"))).toThrow(/zip/);
  expect(readdirSync(out)).toEqual(["descriptor.zip"]);
});
test.each(["size", "truncated", "local-name", "duplicate"])("拒绝 ZIP 条目 %s 异常且清理暂存", (mode) => {
  const archive = evilZip({ ".huhu/vault.json": VJ, "a.md": "1", "b.md": "1" });
  const bytes = readFileSync(archive);
  const central = bytes.indexOf(Buffer.from([80, 75, 1, 2]));
  if (mode === "size") bytes.writeUInt32LE(200 * 1024 * 1024 + 1, central + 24);
  if (mode === "local-name") bytes[30] = 97;
  if (mode === "duplicate") {
    bytes.write("a.md", bytes.indexOf("b.md"));
    bytes.write("a.md", bytes.lastIndexOf("b.md"));
  }
  writeFileSync(archive, mode === "truncated" ? bytes.subarray(0, -3) : bytes);
  const parent = tmp();
  expect(() => importPackage(archive, path.join(parent, "target"))).toThrow();
  expect(readdirSync(parent)).toEqual([]);
});
describe("导出的安全与内存", () => {
  test("同一进程同时导出到相同路径，只发表一份完整的数据包", async () => {
    const root = makeVault();
    const out = tmp();
    const zip = path.join(out, "one.zip");
    const results = await Promise.allSettled([exportPackage(root, zip), exportPackage(root, zip)]);
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(readdirSync(out)).toEqual(["one.zip"]);
    expect(importPackage(zip, path.join(out, "restored")).vaultId).toBe("vault-abc123");
  });
  test("预置的 <dest>.partial 符号链接不会被跟随：导出到别处不动被指向的文件；临时名随机、用完不留", async () => {
    const root = makeVault();
    const out = tmp();
    const victim = path.join(out, "victim.txt");
    writeFileSync(victim, "原内容");
    const reserved = path.join(out, "o.zip.partial");
    try {
      symlinkSync(victim, reserved, "file");
    } catch (error) {
      if (process.platform !== "win32" || (error as NodeJS.ErrnoException).code !== "EPERM") throw error;
      const target = path.join(out, "linked-folder");
      mkdirSync(target);
      writeFileSync(path.join(target, "sentinel.txt"), "保留");
      symlinkSync(target, reserved, "junction");
    }
    const dest = path.join(out, "o.zip");
    await exportPackage(root, dest);
    expect(readFileSync(victim, "utf8")).toBe("原内容");
    if (existsSync(path.join(out, "linked-folder")))
      expect(readFileSync(path.join(out, "linked-folder", "sentinel.txt"), "utf8")).toBe("保留");
    expect(readFileSync(dest).subarray(0, 2).toString()).toBe("PK");
    expect(readdirSync(out).filter((f) => f.endsWith(".partial") && f !== "o.zip.partial")).toEqual([]);
  });
  test("大文件分块压缩：内容完整往返（含 > 1 MiB 的文件），导出期间事件循环有机会运行", async () => {
    const root = makeVault();
    const big = Buffer.alloc(3 * 1024 * 1024 + 123, 7);
    writeFileSync(path.join(root, "big.bin"), big);
    const zip = path.join(tmp(), "big.zip");
    let ticks = 0;
    const timer = setInterval(() => {
      ticks++;
    }, 1);
    await exportPackage(root, zip);
    clearInterval(timer);
    expect(ticks).toBeGreaterThan(0);
    const target = path.join(tmp(), "back");
    importPackage(zip, target);
    expect(readFileSync(path.join(target, "big.bin")).equals(big)).toBe(true);
  });
});
