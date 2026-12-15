import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { errors, type InboxArchiveCommit } from "@huhu/contracts";
import { OperationLog, SystemDeletion, VaultFiles, VaultIndex } from "@huhu/vault";
import { afterEach, describe, expect, test } from "vitest";
import { ArchivesService } from "../src/engine/archives/service.js";
import { NotesService, readConvertedDocumentId } from "../src/engine/service.js";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function setup(files: Record<string, string> = {}) {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-ar-"));
  dirs.push(d);
  const root = path.join(d, "v");
  mkdirSync(path.join(root, ".huhu"), { recursive: true });
  const put = (p: string, c: string) => {
    mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
    writeFileSync(path.join(root, p), c);
  };
  for (const [p, c] of Object.entries(files)) put(p, c);
  const vf = new VaultFiles(root);
  const index = new VaultIndex(root);
  await index.build();
  const ops = new OperationLog(vf, path.join(d, "ops"));
  const moved = path.join(d, "system-trash");
  const deletion = new SystemDeletion(vf, async ({ path: relative }) => {
    const target = path.join(moved, relative);
    mkdirSync(path.dirname(target), { recursive: true });
    renameSync(vf.abs(relative), target);
    return true;
  });
  const notes = new NotesService({ files: vf, stateDir: path.join(vf.root, ".huhu"), ops, index, deletion, now: () => new Date("2026-11-10T12:00:00Z"), zone: () => "UTC" });
  const events: unknown[] = [];
  const svc = new ArchivesService({ files: vf, ops, index, notes, publish: (t, p) => events.push([t, p]), now: () => new Date("2026-11-10T12:00:00Z") });
  return { svc, notes, root, put, rebuild: () => index.build(), events, ops, vf, moved };
}
const rd = (root: string, p: string) => readFileSync(path.join(root, p), "utf8");

test("档案独立于同名用户目录，重建后仍可打开记录、附件和反链", async () => {
  const personal = "Archives/通讯录/张三/index.md";
  const { notes, svc, root, rebuild, put } = await setup({ [personal]: "普通笔记" });
  expect(svc.types()).toEqual([]);
  expect(() => svc.read(personal)).toThrow();
  const type = await svc.saveType({ name: "通讯录", fields: [] });
  const record = await svc.create({ type: type.path, name: "张三", body: "独立档案" });
  expect(record.path).toBe(".huhu/notes/archives/通讯录/张三/");
  await notes.createFolder(record.path + "材料");
  const child = await notes.create({ folder: record.path + "材料", name: "摘要", body: "附属笔记" });
  const attachment = await notes.attach({ notePath: child.path, name: "图片.png", bytes: Buffer.from("image") });
  put("双链示例.md", `[[${record.path}]]`);
  await rebuild();
  expect(svc.read(record.path)).toMatchObject({ body: "独立档案", backlinks: [{ path: "双链示例.md" }] });
  expect(rd(root, attachment.path)).toBe("image");
  expect(notes.list("all").map(({ path }) => path)).toContain(personal);
  expect(rd(root, personal)).toBe("普通笔记");
  await expect(notes.create({ folder: ".huhu/local", name: "禁止写入" })).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
  await expect(notes.create({ folder: record.path + ".git", name: "禁止写入" })).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
});
const fields = [
  { name: "电话", type: "text" as const },
  { name: "生日", type: "date" as const },
  { name: "主页", type: "url" as const },
  { name: "年龄", type: "number" as const },
];

describe("U06 收件转档案", () => {
  async function conversion() {
    const source = ".huhu/inbox/captures/采访.md";
    const fixture = await setup({ [source]: "原件" });
    const { svc, vf } = fixture;
    const type = await svc.saveType({ name: "通讯录", fields });
    const input = { type: type.path, name: "Alice", fields: { 电话: "0123" } };
    const dir = type.path + "Alice/";
    const commit: InboxArchiveCommit & { id: string } = {
      id: randomUUID(),
      path: dir,
      source: { action: "write", path: source, bytes: Buffer.from("已整理"), entityId: "capture-test", expectedVersion: vf.currentVersion(source)! },
      assertCurrent() {},
    };
    return { ...fixture, input, dir, commit, source };
  }

  test.each(["目录", "文件", "模板", "来源"] as const)("等候提交时%s变化，拒绝落盘且不自动改名", async (race) => {
    const { svc, vf, notes, root, put, dir, input, commit, source } = await conversion();
    const idx = dir + "index.md";
    const before = notes.identities();
    let pending!: ReturnType<typeof svc.create>;
    await vf.withCommit([idx], () => {
      pending = svc.create(input, commit);
      if (race === "目录") mkdirSync(vf.abs(input.type + "alice"));
      if (race === "文件") put(input.type + "ALICE", "其他写者");
      if (race === "模板") put(input.type + "index.md", rd(root, input.type + "index.md").replace("type: text", "type: number"));
      if (race === "来源") put(source, "新原件");
    });
    const code = race === "模板" ? "INVALID_INPUT" : race === "来源" ? "VERSION_CONFLICT" : "NAME_CONFLICT";
    await expect(pending).rejects.toMatchObject({ code });
    expect(rd(root, source)).toBe(race === "来源" ? "新原件" : "原件");
    expect(svc.list().map((a) => a.name)).toEqual(race === "目录" ? ["alice"] : []);
    expect(vf.exists(idx)).toBe(false);
    expect(notes.identities()).toEqual(before);
    expect(readConvertedDocumentId(vf, commit.id)).toBeNull();
  });

  test.each(["正文", "来源"] as const)("%s已写后撤权回滚，保留原件并允许同名重试", async (phase) => {
    const { svc, vf, ops, notes, root, input, dir, commit, source } = await conversion();
    const before = notes.identities();
    await expect(
      svc.create(input, {
        ...commit,
        assertCurrent() {
          const written = phase === "正文" ? vf.exists(dir + "index.md") : rd(root, source) === "已整理";
          if (written) throw errors.permissionDenied("archives.create");
        },
      }),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "rolled_back" } });
    expect(rd(root, source)).toBe("原件");
    expect(vf.exists(dir)).toBe(false);
    expect(notes.identities()).toEqual(before);
    expect(readConvertedDocumentId(vf, commit.id)).toBeNull();

    const id = randomUUID();
    const result = await svc.create(input, { ...commit, id });
    expect(result).toMatchObject({ path: dir, fields: { 电话: "0123" } });
    expect(rd(root, source)).toBe("已整理");
    expect(svc.list().map((a) => a.path)).toEqual([dir]);
    expect(readConvertedDocumentId(vf, id)).toBe(dir);
    expect(ops.load("inbox-convert-" + id)).toMatchObject({ state: "committed" });
    expect(notes.noteId(dir + "index.md")).toBe(result.noteId);
  });

  test("同一名称并发仅一次成功，普通创建仍追加随机码", async () => {
    const { svc, input, dir, commit } = await conversion();
    const first = svc.create(input, commit);
    await expect(svc.create(input, { ...commit, id: randomUUID() })).rejects.toMatchObject({ code: "NAME_CONFLICT" });
    await expect(first).resolves.toMatchObject({ path: dir });
    expect(svc.list()).toHaveLength(1);
    expect((await svc.create(input)).name).toMatch(/^Alice-[a-z0-9]{4}$/);
  });
});

describe("类型（AR-01 / AR-13）", () => {
  test("新建类型：磁盘上出现 .huhu/notes/archives/<名>/index.md，frontmatter 含 icon 与 fields；分配 noteId；重名追加随机码", async () => {
    const { svc, root } = await setup();
    const t = await svc.saveType({ name: "通讯录", icon: "users", fields });
    expect(t).toMatchObject({ path: ".huhu/notes/archives/通讯录/", name: "通讯录", icon: "users", count: 0 });
    expect(t.noteId).toMatch(/^note-/);
    const text = rd(root, ".huhu/notes/archives/通讯录/index.md");
    expect(text).toContain("icon: users");
    expect(text).toContain("- name: 电话\n    type: text");
    const dup = await svc.saveType({ name: "通讯录", fields: [] });
    expect(dup.name).toMatch(/^通讯录-[a-z0-9]{4}$/);
  });
  test("字段校验：保留名、非法字符、重复（NFC / 首尾空白后判断）、空名", async () => {
    const { svc } = await setup();
    for (const bad of ["title", "Tags", "huhuX", "a:b", "a#b", "", "  "]) await expect(svc.saveType({ name: "x", fields: [{ name: bad, type: "text" }] })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(
      svc.saveType({
        name: "x",
        fields: [
          { name: "é", type: "text" },
          { name: " é ", type: "text" },
        ],
      }),
    ).rejects.toThrow(/重复/); // e + 组合重音 与 é
  });
  test("AR-13 命令行建的目录无需索引：mkdir 出来的类型和档案都能枚举，noteId 为 null", async () => {
    const { svc, root } = await setup();
    mkdirSync(path.join(root, ".huhu/notes/archives/书籍/三体"), { recursive: true });
    expect(svc.types()).toMatchObject([{ path: ".huhu/notes/archives/书籍/", name: "书籍", fields: [], count: 1, noteId: null }]);
    expect(svc.list()).toMatchObject([{ path: ".huhu/notes/archives/书籍/三体/", name: "三体", type: ".huhu/notes/archives/书籍/", noteId: null, fields: {} }]);
  });
});

describe("档案（AR-02 / AR-03 / AR-05 / AR-19）", () => {
  test("创建：文本字段带引号，键名即字段名；同名追加 4 位随机码且之后不变", async () => {
    const { svc, root } = await setup();
    await svc.saveType({ name: "通讯录", fields });
    const a = await svc.create({ type: "通讯录", name: "张三", fields: { 电话: "0123", 年龄: 34, 生日: "1990-05-01", 主页: "https://example.com" } });
    expect(a).toMatchObject({ path: ".huhu/notes/archives/通讯录/张三/", fields: { 电话: "0123", 年龄: 34, 生日: "1990-05-01" }, invalidFields: [], undefinedFields: [] });
    expect(rd(root, ".huhu/notes/archives/通讯录/张三/index.md")).toBe('---\n电话: "0123"\n生日: 1990-05-01\n主页: https://example.com\n年龄: 34\n---\n');
    expect(a.noteId).toMatch(/^note-/);
    const b = await svc.create({ type: "通讯录", name: "张三" });
    expect(b.name).toMatch(/^张三-[a-z0-9]{4}$/);
    expect(svc.list().map((x) => x.name)).toContain(b.name);
    const c = await svc.create({ type: "通讯录", name: "ZHANG" });
    const d = await svc.create({ type: "通讯录", name: "zhang" }); // 大小写不敏感
    expect(c.name).toBe("ZHANG");
    expect(d.name).toMatch(/^zhang-[a-z0-9]{4}$/);
  });
  test("AR-03 经能力写入不合法的值被拒绝；直接改文件写入的仍读出并标红", async () => {
    const { svc, root, rebuild } = await setup();
    await svc.saveType({ name: "通讯录", fields });
    await expect(svc.create({ type: "通讯录", name: "李四", fields: { 生日: "1990/5/1" } })).rejects.toThrow(/YYYY-MM-DD/);
    await expect(svc.create({ type: "通讯录", name: "李四", fields: { 主页: "ftp://x" } })).rejects.toThrow(/http/);
    await expect(svc.create({ type: "通讯录", name: "李四", fields: { 年龄: "abc" } })).rejects.toThrow(/数字/);
    await expect(svc.create({ type: "通讯录", name: "李四", fields: { 不存在: "x" } })).rejects.toThrow(/不是该类型的字段/);
    const a = await svc.create({ type: "通讯录", name: "王五" });
    writeFileSync(path.join(root, ".huhu/notes/archives/通讯录/王五/index.md"), "---\n生日: 1990/5/1\n---\n");
    await rebuild();
    expect(svc.read(".huhu/notes/archives/通讯录/王五/").invalidFields).toEqual([{ name: "生日", reason: "「生日」日期格式应为 YYYY-MM-DD" }]);
    expect(a.path).toBe(".huhu/notes/archives/通讯录/王五/");
  });
  test('AR-19 手写 电话: 0123 读出 "0123"，不是 123', async () => {
    const { svc, put } = await setup({ ".huhu/notes/archives/通讯录/index.md": "---\nfields:\n  - {name: 电话, type: text}\n---\n" });
    put(".huhu/notes/archives/通讯录/张三/index.md", "---\n电话: 0123\n---\n");
    expect(svc.read(".huhu/notes/archives/通讯录/张三/").fields).toEqual({ 电话: "0123" });
  });
  test("AR-05 模板里没有的键列为未定义字段、原样保留；removeKeys 删除；保留键不能删除", async () => {
    const { svc, root, put } = await setup({ ".huhu/notes/archives/通讯录/index.md": "---\nfields:\n  - {name: 电话, type: text}\n---\n" });
    put(".huhu/notes/archives/通讯录/张三/index.md", "---\n电话: '1'\n主页: https://x.com\n备注: 手写\n---\n正文\n");
    const a = svc.read(".huhu/notes/archives/通讯录/张三/");
    expect(a.undefinedFields).toEqual(["主页", "备注"]);
    expect(a.body).toBe("正文\n");
    const u = await svc.update({ path: a.path, expectedVersion: a.version!, removeKeys: ["主页"] });
    expect(u.undefinedFields).toEqual(["备注"]);
    expect(rd(root, ".huhu/notes/archives/通讯录/张三/index.md")).toBe("---\n电话: '1'\n备注: 手写\n---\n正文\n");
    await expect(svc.update({ path: a.path, removeKeys: ["huhu"] })).rejects.toThrow(/不能删除/);
  });
  test("update：字段与已有值合并、清空字段删除键、版本冲突被拒绝；没有 index.md 的档案第一次保存时创建", async () => {
    const { svc, root } = await setup({ ".huhu/notes/archives/通讯录/index.md": "---\nfields:\n  - {name: 电话, type: text}\n  - {name: 年龄, type: number}\n---\n", ".huhu/notes/archives/通讯录/空/资料.md": "# 资料\n" });
    const e = svc.read(".huhu/notes/archives/通讯录/空/");
    expect(e.version).toBeNull();
    const created = await svc.update({ path: e.path, fields: { 电话: "1" } });
    expect(created.noteId).toMatch(/^note-/);
    expect(rd(root, ".huhu/notes/archives/通讯录/空/index.md")).toBe('---\n电话: "1"\n---\n');
    const cur = svc.read(e.path);
    await svc.update({ path: e.path, expectedVersion: cur.version!, fields: { 年龄: 3 } });
    expect(rd(root, ".huhu/notes/archives/通讯录/空/index.md")).toBe('---\n电话: "1"\n年龄: 3\n---\n');
    await expect(svc.update({ path: e.path, expectedVersion: cur.version!, fields: { 年龄: 4 } })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    const now = svc.read(e.path);
    await svc.update({ path: e.path, expectedVersion: now.version!, fields: { 年龄: "" }, body: "新正文\n" });
    expect(rd(root, ".huhu/notes/archives/通讯录/空/index.md")).toBe('---\n电话: "1"\n---\n新正文\n');
  });

  test("带旧版本的档案字段更新被拒绝，外部移走的 index.md 不会重建", async () => {
    const archivePath = ".huhu/notes/archives/通讯录/张三/";
    const indexPath = `${archivePath}index.md`;
    const original = '---\n电话: "0123"\n---\n原正文\n';
    const { svc, root } = await setup({
      ".huhu/notes/archives/通讯录/index.md": "---\nfields:\n  - {name: 电话, type: text}\n---\n",
      [indexPath]: original,
    });
    const archive = svc.read(archivePath);
    expect(archive.version).toEqual(expect.any(String));
    const request = { path: archive.path, expectedVersion: archive.version!, fields: { 电话: "0456" } };

    const originalPath = path.join(root, indexPath);
    const movedPath = path.join(root, "外部移走的档案.md");
    renameSync(originalPath, movedPath);
    expect(existsSync(path.dirname(originalPath))).toBe(true);
    expect(existsSync(originalPath)).toBe(false);

    const [result] = await Promise.allSettled([svc.update(request)]);
    expect.soft(result.status).toBe("rejected");
    expect(existsSync(originalPath)).toBe(false);
    expect(readFileSync(movedPath, "utf8")).toBe(original);
  });
});

describe("字段改名（AR-04 / AR-20）", () => {
  const tpl = "---\nicon: users\nfields:\n  - {name: 电话, type: text}\n  - {name: 生日, type: date}\n---\n";
  test("renames 在一个操作中改所有档案的键，其他键的值与顺序不变；模板同时更新", async () => {
    const { svc, root, put } = await setup({ ".huhu/notes/archives/通讯录/index.md": tpl });
    put(".huhu/notes/archives/通讯录/张三/index.md", "---\n生日: 1990-05-01\n电话: '1'\n---\n正文\n");
    put(".huhu/notes/archives/通讯录/李四/index.md", "---\n电话: '2'\n---\n");
    put(".huhu/notes/archives/通讯录/空白/资料.md", "# 无 index\n");
    const t = await svc.saveType({
      path: ".huhu/notes/archives/通讯录/",
      name: "通讯录",
      fields: [
        { name: "手机", type: "text" },
        { name: "生日", type: "date" },
      ],
      renames: [{ from: "电话", to: "手机" }],
    });
    expect(t.fields.map((f) => f.name)).toEqual(["手机", "生日"]);
    expect(rd(root, ".huhu/notes/archives/通讯录/张三/index.md")).toBe("---\n生日: 1990-05-01\n手机: '1'\n---\n正文\n");
    expect(rd(root, ".huhu/notes/archives/通讯录/李四/index.md")).toBe("---\n手机: '2'\n---\n");
    expect(rd(root, ".huhu/notes/archives/通讯录/index.md")).toContain("icon: users");
  });
  test("AR-20 某个档案已有目标键或 frontmatter 无法解析 → 整体拒绝并列出文件，所有文件保持原样", async () => {
    const { svc, root, put } = await setup({ ".huhu/notes/archives/通讯录/index.md": tpl });
    put(".huhu/notes/archives/通讯录/张三/index.md", "---\n电话: '1'\n手机: '9'\n---\n");
    put(".huhu/notes/archives/通讯录/李四/index.md", "---\n电话: '2'\n---\n");
    put(".huhu/notes/archives/通讯录/坏/index.md", "---\n电话: [\n---\n");
    const before = ["index.md", "张三/index.md", "李四/index.md", "坏/index.md"].map((f) => rd(root, `.huhu/notes/archives/通讯录/${f}`));
    const err = await svc
      .saveType({
        path: ".huhu/notes/archives/通讯录/",
        name: "通讯录",
        fields: [
          { name: "手机", type: "text" },
          { name: "生日", type: "date" },
        ],
        renames: [{ from: "电话", to: "手机" }],
      })
      .catch((e: Error) => e);
    expect(err).toMatchObject({ code: "INVALID_INPUT" });
    expect((err as Error).message).toContain(".huhu/notes/archives/通讯录/张三/index.md");
    expect((err as Error).message).toContain(".huhu/notes/archives/通讯录/坏/index.md");
    expect((err as Error).message).not.toContain("李四");
    expect(["index.md", "张三/index.md", "李四/index.md", "坏/index.md"].map((f) => rd(root, `.huhu/notes/archives/通讯录/${f}`))).toEqual(before);
  });
  test("renames 的目标字段必须在新字段列表里", async () => {
    const { svc } = await setup({ ".huhu/notes/archives/通讯录/index.md": tpl });
    await expect(svc.saveType({ path: ".huhu/notes/archives/通讯录/", name: "通讯录", fields: [{ name: "生日", type: "date" }], renames: [{ from: "电话", to: "手机" }] })).rejects.toThrow(/不在字段列表/);
  });
});

describe("移动、改名与删除（AR-07 / AR-08 / AR-12 / AR-18）", () => {
  test("改名：双链改写、noteId 不变；移到其他类型：文件夹移动并改写双链，重名加随机码", async () => {
    const { svc, root, put, rebuild } = await setup({ ".huhu/notes/archives/通讯录/index.md": "---\nfields:\n  - {name: 电话, type: text}\n---\n", ".huhu/notes/archives/同事/index.md": "" });
    const a = await svc.create({ type: "通讯录", name: "张三", fields: { 电话: "1" } });
    put("项目/年度计划.md", "见 [[.huhu/notes/archives/通讯录/张三/]] 与 [[.huhu/notes/archives/通讯录/张三/index.md]]\n");
    await rebuild();
    const renamed = await svc.update({ path: a.path, name: "张三丰" });
    expect(renamed).toMatchObject({ path: ".huhu/notes/archives/通讯录/张三丰/", name: "张三丰", noteId: a.noteId });
    expect(rd(root, "项目/年度计划.md")).toBe("见 [[.huhu/notes/archives/通讯录/张三丰/]] 与 [[.huhu/notes/archives/通讯录/张三丰/index.md]]\n");
    mkdirSync(path.join(root, ".huhu/notes/archives/同事/张三丰"), { recursive: true });
    await rebuild();
    const moved = await svc.move({ path: renamed.path, type: "同事" });
    expect(moved.type).toBe(".huhu/notes/archives/同事/");
    expect(moved.name).toMatch(/^张三丰-[a-z0-9]{4}$/);
    expect(moved.noteId).toBe(a.noteId);
    expect(rd(root, "项目/年度计划.md")).toContain(`[[.huhu/notes/archives/同事/${moved.name}/]]`);
    expect(existsSync(path.join(root, ".huhu/notes/archives/通讯录/张三丰"))).toBe(false);
  });
  test("AR-18 被链接只算档案外部的链接：[[index]] 与档案内部文件之间的链接都不算", async () => {
    const { svc, put, rebuild } = await setup({ ".huhu/notes/archives/通讯录/index.md": "" });
    const a = await svc.create({ type: "通讯录", name: "张三" });
    put(".huhu/notes/archives/通讯录/张三/资料.md", "内部 [[.huhu/notes/archives/通讯录/张三/]]\n");
    put("外部.md", "指向 [[.huhu/notes/archives/通讯录/张三/]]\n");
    put("文件.md", "指向内部文件 [[.huhu/notes/archives/通讯录/张三/资料.md]]\n");
    put("裸名.md", "[[index]]\n");
    await rebuild();
    const r = svc.read(a.path);
    expect(r.backlinks.map((b) => b.path).sort()).toEqual(["externo".replace("externo", "外部.md"), "文件.md"].sort());
    expect(r.files).toEqual([{ path: ".huhu/notes/archives/通讯录/张三/资料.md", name: "资料.md", kind: "note" }]);
    expect(r.outgoing).toEqual([]);
  });
  test("E05 附件反链仅匹配档案内真实资源路径", async () => {
    const { svc, put, rebuild } = await setup({ ".huhu/notes/archives/通讯录/index.md": "" });
    const archive = await svc.create({ type: "通讯录", name: "张三" });
    put(".huhu/notes/archives/通讯录/张三/附件.html", "<h1>档案附件</h1>");
    put("附件.html", "<h1>同名文件</h1>");
    put("正确.md", "[[.huhu/notes/archives/通讯录/张三/附件.html]]\n");
    put("别处.md", "[[附件.html]]\n");
    put(".huhu/notes/archives/通讯录/张三/正文.md", "[[.huhu/notes/archives/通讯录/张三/附件.html]]\n");
    await rebuild();
    expect(svc.read(archive.path).backlinks.map((link) => link.path)).toEqual(["正确.md"]);
  });
  test("AR-12 删除把整个档案目录交给系统回收站", async () => {
    const { svc, root, put, rebuild, moved } = await setup({ ".huhu/notes/archives/通讯录/index.md": "" });
    const archive = await svc.create({ type: "通讯录", name: "张三", body: "正文\n" });
    put(".huhu/notes/archives/通讯录/张三/资料.md", "# 资料\n");
    await rebuild();
    await expect(svc.delete(archive.path, { owner: "fixture", expectedVersion: archive.deletionRevision! })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(existsSync(moved)).toBe(false);
    const current = svc.read(archive.path);
    expect(await svc.delete(archive.path, { owner: "fixture", expectedVersion: current.deletionRevision! })).toMatchObject({ status: "removed", disposition: "trash" });
    expect(existsSync(path.join(root, ".huhu/notes/archives/通讯录/张三"))).toBe(false);
    expect(rd(moved, ".huhu/notes/archives/通讯录/张三/index.md")).toBe("正文\n");
    expect(rd(moved, ".huhu/notes/archives/通讯录/张三/资料.md")).toBe("# 资料\n");
  });
  test("没有 index.md 的同名空档案也不能替代已确认的目录", async () => {
    const { svc, root, moved } = await setup();
    const original = ".huhu/notes/archives/通讯录/张三";
    mkdirSync(path.join(root, original), { recursive: true });
    const [shown] = svc.list({ type: "通讯录" });
    expect(shown?.noteId).toBeNull();
    renameSync(path.join(root, original), path.join(root, ".huhu/notes/archives/通讯录/原档案"));
    mkdirSync(path.join(root, original));
    await expect(svc.delete(shown!.path, { owner: "fixture", expectedVersion: shown!.deletionRevision! })).rejects.toMatchObject({ code: "VERSION_CONFLICT", message: expect.stringContaining("重新确认") });
    expect(existsSync(path.join(root, original))).toBe(true);
    expect(existsSync(path.join(root, ".huhu/notes/archives/通讯录/原档案"))).toBe(true);
    expect(existsSync(moved)).toBe(false);
  });
  test("含有受保护子目录的档案仍可查看，但不能移到回收站", async () => {
    const { svc, root } = await setup({ ".huhu/notes/archives/通讯录/张三/index.md": "资料" });
    mkdirSync(path.join(root, ".huhu/notes/archives/通讯录/张三/.git"));
    expect(svc.list({ type: "通讯录" })).toMatchObject([{ deletionRevision: null }]);
    expect(svc.read(".huhu/notes/archives/通讯录/张三")).toMatchObject({ body: "资料", deletionRevision: null });
  });
  test("删除类型：整个类型文件夹进回收站", async () => {
    const { svc, root } = await setup({ ".huhu/notes/archives/通讯录/index.md": "" });
    await svc.create({ type: "通讯录", name: "张三" });
    expect(await svc.deleteType(".huhu/notes/archives/通讯录/", { owner: "fixture" })).toMatchObject({ status: "removed", disposition: "trash" });
    expect(existsSync(path.join(root, ".huhu/notes/archives/通讯录"))).toBe(false);
  });
  test("路径防护：档案根下的层级不正确时返回 NOT_FOUND", async () => {
    const { svc } = await setup({ ".huhu/notes/archives/通讯录/index.md": "", "其他/x.md": "" });
    expect(() => svc.read("其他/x")).toThrow(/档案不存在/);
    expect(() => svc.read(".huhu/notes/archives/通讯录/")).toThrow();
    expect(() => svc.read("../外面/")).toThrow();
    await expect(svc.update({ path: ".huhu/notes/archives/不存在/张三/" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  test("类型改名：经 notes 移动逻辑，档案与双链随之移动；重名加随机码", async () => {
    const { svc, root, put, rebuild } = await setup({ ".huhu/notes/archives/通讯录/index.md": "---\nfields:\n  - {name: 电话, type: text}\n---\n", ".huhu/notes/archives/联系人/占位.md": "x" });
    await svc.create({ type: "通讯录", name: "张三" });
    put("笔记.md", "[[.huhu/notes/archives/通讯录/张三/]]\n");
    await rebuild();
    const t = await svc.saveType({ path: ".huhu/notes/archives/通讯录/", name: "朋友", fields: [{ name: "电话", type: "text" }] });
    expect(t.path).toBe(".huhu/notes/archives/朋友/");
    expect(rd(root, "笔记.md")).toBe("[[.huhu/notes/archives/朋友/张三/]]\n");
    const again = await svc.saveType({ path: ".huhu/notes/archives/朋友/", name: "联系人", fields: [{ name: "电话", type: "text" }] }); // 已有同名类型：加随机码，不报错
    expect(again.name).toMatch(/^联系人-[a-z0-9]{4}$/);
  });
});

test("旧编码的档案和类型按项降级，批量属性改写保留所有字节", async () => {
  const normal = ".huhu/notes/archives/正常/正常记录/index.md";
  const legacy = ".huhu/notes/archives/正常/旧记录/index.md";
  const template = ".huhu/notes/archives/旧编码/index.md";
  const { svc, root } = await setup({
    ".huhu/notes/archives/正常/index.md": "---\nfields:\n  - name: 电话\n    type: text\n---\n",
    [normal]: "---\n电话: '123'\n---\n正常正文",
    [legacy]: "old",
    [template]: "old",
    ".huhu/notes/archives/旧编码/仍可读取/index.md": "正常兄弟项",
  });
  const bytes = Buffer.from([0xc4, 0xe3, 0xba, 0xc3]);
  writeFileSync(path.join(root, legacy), bytes);
  writeFileSync(path.join(root, template), bytes);
  expect(svc.types()).toEqual(expect.arrayContaining([expect.objectContaining({ name: "正常", count: 2 }), expect.objectContaining({ encodingIssue: { path: template, message: expect.stringContaining("UTF-8") } })]));
  expect(svc.list()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: "正常记录", fields: { 电话: "123" } }),
      expect.objectContaining({ name: "仍可读取" }),
      expect.objectContaining({ encodingIssue: { path: legacy, message: expect.stringContaining("UTF-8") } }),
    ]),
  );
  expect(svc.read(".huhu/notes/archives/旧编码/仍可读取").body).toBe("正常兄弟项");
  await expect(svc.update({ path: legacy, body: "不可覆盖" })).rejects.toThrow(/旧记录\/index\.md/);
  await expect(svc.saveType({ path: "正常", name: "正常", fields: [{ name: "手机", type: "text" }], renames: [{ from: "电话", to: "手机" }] })).rejects.toThrow(/旧记录\/index\.md/);
  await expect(svc.saveType({ path: "旧编码", name: "旧编码", fields: [] })).rejects.toThrow(/旧编码\/index\.md/);
  expect(readFileSync(path.join(root, legacy))).toEqual(bytes);
  expect(readFileSync(path.join(root, template))).toEqual(bytes);
  expect(svc.read(normal).fields).toEqual({ 电话: "123" });
});
