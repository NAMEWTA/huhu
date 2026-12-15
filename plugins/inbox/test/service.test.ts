import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { OperationLog, SemanticRepository, SystemDeletion, VaultFiles } from "@huhu/vault";
import { afterEach, describe, expect, test, vi } from "vitest";
import { InboxService, sourceFor, type ConvertTarget } from "../src/engine/service.js";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function setup(opts: { disabled?: ConvertTarget[]; failBeforeCreate?: boolean; loseCreateReply?: boolean; beforeArchiveCommit?(): void } = {}) {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-i-"));
  dirs.push(d);
  const root = path.join(d, "v");
  mkdirSync(path.join(root, ".huhu"), { recursive: true });
  const files = new VaultFiles(root);
  const repo = new SemanticRepository(files, new OperationLog(files, path.join(d, "ops")));
  const created = new Map<string, { id: string }>();
  const transportCache = new Set<string>();
  let createCalls = 0;
  const service = () => {
    const svc: InboxService = new InboxService({
      repo,
      deletion: new SystemDeletion(files, async ({ path: relative }) => {
        renameSync(files.abs(relative), path.join(d, "os-trash.md"));
        return true;
      }),
      publish: () => undefined,
      now: () => new Date("2026-11-10T12:00:00Z"),
      isTargetEnabled: (k) => !(opts.disabled ?? []).includes(k),
      createTarget: async (kind, _fields, key) => {
        createCalls++;
        if (opts.failBeforeCreate) throw new Error("目标调用在写入前中断");
        if (transportCache.has(key)) return;
        if (kind === "archive") {
          const commit = svc.archiveCommit(key)!;
          const template = { fields: [], templateVersion: "v1" };
          commit.assertCurrent(template);
          opts.beforeArchiveCommit?.();
          await repo.operations.run("inbox-convert-" + key, "inbox-document", [commit.source], { beforeCommit: () => commit.assertCurrent(template) });
          created.set(key, { id: commit.path });
        } else {
          created.set(key, { id: `${kind}-new${createCalls}` });
        }
        transportCache.add(key);
        if (opts.loseCreateReply) throw new Error("目标已落盘但没有回执");
      },
      readTarget: (_kind, key) => created.get(key)?.id ?? null,
    });
    return svc;
  };
  return { svc: service(), service, repo, root, created, transportCache, calls: () => createCalls };
}

describe("来源（ACC-IN-05）", () => {
  test("由调用者身份决定；输入里的来源只对桌面调用生效", () => {
    expect(sourceFor("mcp", "quick")).toBe("mcp");
    expect(sourceFor("cli", "import")).toBe("cli");
    expect(sourceFor("http")).toBe("http");
    expect(sourceFor("plugin:clipper", "quick")).toBe("plugin:clipper");
    expect(sourceFor("desktop", "note-excerpt")).toBe("note-excerpt");
    expect(sourceFor("desktop", "mcp")).toBe("quick");
    expect(sourceFor("desktop")).toBe("quick");
  });
});

describe("捕获", () => {
  test("ACC-IN-01 写入 .huhu/inbox/captures/，标题缺省取首行前 40 字，空内容拒绝", async () => {
    const { svc, root } = setup();
    const c = await svc.capture({ body: "让 MCP 能力和插件状态保持一致\n第二行", source: "quick" });
    expect(c).toMatchObject({ status: "pending", source: "quick", title: "让 MCP 能力和插件状态保持一致" });
    expect(readdirSync(path.join(root, ".huhu/inbox/captures"))).toHaveLength(1);
    const long = await svc.capture({ body: "一".repeat(60), source: "quick" });
    expect([...long.title]).toHaveLength(40);
    await expect(svc.capture({ body: "  ", source: "quick" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
  test("筛选：状态/来源/搜索", async () => {
    const { svc } = setup();
    const a = await svc.capture({ body: "苹果", source: "quick" });
    await svc.capture({ body: "香蕉", source: "plugin:clipper" });
    await svc.dismiss(a.id);
    expect(svc.list({ status: "dismissed" }).map((c) => c.id)).toEqual([a.id]);
    expect(svc.list({ source: "plugin" })).toHaveLength(1);
    expect(svc.list({ query: "香" })).toHaveLength(1);
  });
});

describe("转换", () => {
  test("转换落盘后回填中断，重启和缓存失效后核实原任务", async () => {
    const { svc, service, repo, created, transportCache, calls } = setup();
    const capture = await svc.capture({ body: "继续原转换" });
    const patch = repo.patch.bind(repo);
    const failure = vi.spyOn(repo, "patch").mockImplementation((...args) => {
      if (args[0] === "capture" && args[2].status === "processed") return Promise.reject(new Error("中断"));
      return patch(...args);
    });
    await expect(svc.convert(capture.id, "task", { title: "继续原转换" })).rejects.toMatchObject({ details: { outcome: "unknown" } });
    const original = [...created.values()][0]!;
    failure.mockRestore();
    transportCache.clear(); // 普通调用缓存已经过期，目标文件仍在。
    const restored = await service().convert(capture.id, "task", { title: "继续原转换" });
    expect(restored.result).toEqual({ kind: "task", id: original.id });
    expect(calls()).toBe(1);
  });
  test("ACC-IN-02 转为任务：processed + result；不可重复处理", async () => {
    const { svc } = setup();
    const c = await svc.capture({ body: "写周报", source: "quick" });
    const done = await svc.convert(c.id, "task", { title: "写周报" });
    expect(done).toMatchObject({ status: "processed", result: { kind: "task" } });
    expect(done.processedAt).toBe("2026-11-10T12:00:00Z");
    await expect(svc.convert(c.id, "task", {})).rejects.toMatchObject({ details: { outcome: "unknown" } });
  });
  test.each(["task", "archive", "note"] as const)("目标 %s 回执丢失后依靠创建凭据结算，同一来源重交只返回原结果", async (kind) => {
    const { svc, service, created, calls } = setup({ loseCreateReply: true });
    const capture = await svc.capture({ body: "原始正文" });
    const fields = { name: "目的", title: "目的", type: "测试类型" };
    const converted = await svc.convert(capture.id, kind, fields, { expectedVersion: capture.version });
    const replay = await service().convert(capture.id, kind, fields, { expectedVersion: capture.version });
    expect(replay).toEqual(converted);
    expect(created.size).toBe(1);
    expect(calls()).toBe(1);

    await svc.dismiss(capture.id);
    expect(await service().restore(capture.id)).toMatchObject({ status: "processed", result: converted.result });
  });
  test.each(["prepared", "needs_attention"])("U06 档案日志 %s 在重开和重新提交后仍绑定原操作", async (state) => {
    const { svc, repo, root, service, calls } = setup();
    const capture = await svc.capture({ title: "项目", body: "材料", source: "quick" });
    const fields = { type: "测试类型", name: "目的" };
    let opId = "";
    const journal = () => path.join(root, "../ops", opId + ".json");
    vi.spyOn(repo.operations, "run").mockImplementationOnce(async (id, kind, steps) => {
      opId = id;
      mkdirSync(path.dirname(journal()), { recursive: true });
      writeFileSync(journal(), JSON.stringify({ opId, kind, state, steps: steps.map(({ path }) => ({ path })) }));
      throw new Error("准备后中断");
    });
    await expect(svc.convert(capture.id, "archive", fields)).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { outcome: "unknown", state } });
    expect(svc.list()[0]?.pendingConversion).toBe("archive");
    const reopened = service();
    expect(reopened.read(capture.id).pendingConversion).toBe("archive");
    await expect(reopened.convert(capture.id, "archive", fields)).rejects.toMatchObject({ details: { opId, state } });
    await expect(reopened.convert(capture.id, "archive", {}, { resume: true })).rejects.toMatchObject({ details: { opId, state } });
    expect(calls()).toBe(1);
    writeFileSync(journal(), JSON.stringify({ opId, state: "rolled_back", steps: [] }));
    expect(reopened.read(capture.id).pendingConversion).toBeNull();
    await expect(reopened.convert(capture.id, "archive", fields)).resolves.toMatchObject({ status: "processed" });
    expect(calls()).toBe(2);
  });
  test("U06 档案目录或字段预期不符时不绑定来源、不写入目标", async () => {
    const { svc, created } = setup();
    const capture = await svc.capture({ body: "原始正文" });
    const input = { type: "测试类型", name: "目的" };
    for (const expected of [
      { path: ".huhu/notes/archives/测试类型/别处/", templateVersion: "v1", fields: [] },
      { path: ".huhu/notes/archives/测试类型/目的/", templateVersion: "v0", fields: [] },
      { path: ".huhu/notes/archives/测试类型/目的/", templateVersion: "v1", fields: [{ name: "电话", type: "text" }] },
    ]) {
      await expect(svc.convert(capture.id, "archive", { ...input, expected })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    }
    await expect(svc.convert(capture.id, "archive", { ...input, name: "目的/别处" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(svc.read(capture.id)).toEqual(capture);
    expect(created.size).toBe(0);
  });

  test("U06 档案提交时取消、撤权或重名不改来源，恢复后同一版本仅提交一次", async () => {
    const controller = new AbortController();
    let mode = "cancel";
    let allowed = true;
    const { svc, root, created } = setup({
      beforeArchiveCommit() {
        if (mode === "cancel") controller.abort();
        if (mode === "deny") allowed = false;
        if (mode === "taken") throw Object.assign(new Error("重名"), { code: "NAME_CONFLICT" });
      },
    });
    const capture = await svc.capture({ body: "原始正文" });
    const original = readFileSync(path.join(root, capture.path));
    const convert = () =>
      svc.change(capture.id, () =>
        svc.convert(
          capture.id,
          "archive",
          { type: "测试类型", name: "目的" },
          {
            expectedVersion: capture.version,
            ...(mode === "cancel" && { signal: controller.signal }),
            assertCurrent() {
              if (!allowed) throw errors.permissionDenied("inbox.convert");
            },
          },
        ),
      );
    await expect(convert()).rejects.toMatchObject({ name: "AbortError" });
    mode = "deny";
    await expect(convert()).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
    allowed = true;
    mode = "taken";
    await expect(convert()).rejects.toMatchObject({ code: "NAME_CONFLICT" });
    expect(readFileSync(path.join(root, capture.path))).toEqual(original);
    expect(created.size).toBe(0);
    mode = "retry";
    const [first, replay] = await Promise.all([convert(), convert()]);
    expect(first.result).toEqual({ kind: "archive", id: ".huhu/notes/archives/测试类型/目的/" });
    expect(replay).toEqual(first);
    expect(created.size).toBe(1);
    expect(svc.archiveCommit([...created.keys()][0]!)).toBeUndefined();
  });

  test("目标写入前中断或缺少目标凭据保持待核实，改参数和重启都不会新建", async () => {
    const { svc, service, created, calls } = setup({ failBeforeCreate: true });
    const capture = await svc.capture({ body: "原始正文" });
    const input = { title: "原目标" };
    const unknown = { details: { outcome: "unknown", target: "task" } };
    await expect(svc.convert(capture.id, "task", input)).rejects.toMatchObject(unknown);
    const pending = service().read(capture.id);
    expect(pending).toMatchObject({ status: "pending", pendingConversion: "task" });
    await expect(service().convert(capture.id, "task", {}, { resume: true })).rejects.toMatchObject(unknown);
    await expect(service().convert(capture.id, "note", { name: "不同目标" })).rejects.toMatchObject(unknown);
    await svc.update(capture.id, pending.version, { body: "新的捕获内容" });
    await expect(service().convert(capture.id, "task", input)).rejects.toMatchObject(unknown);
    expect(calls()).toBe(1);
    expect(created.size).toBe(0);
  });
  test("ACC-IN-04 撤销处理：回到待处理、清空 result，不删除生成内容", async () => {
    const { svc, created } = setup();
    const c = await svc.capture({ body: "x", source: "quick" });
    await svc.convert(c.id, "note", { name: "x" });
    const undone = await svc.undo(c.id);
    expect(undone).toMatchObject({ status: "pending", result: null, processedAt: null });
    expect(created.size).toBe(1); // 生成的内容仍在
    await expect(svc.undo(c.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
  test("撤销处理后再次转换会创建新对象，而不是复用旧结果", async () => {
    const { svc, created } = setup();
    const c = await svc.capture({ body: "x", source: "quick" });
    const first = await svc.convert(c.id, "task", { title: "x" });
    await svc.undo(c.id);
    const second = await svc.convert(c.id, "task", { title: "x" });
    expect(second.result?.id).not.toBe(first.result?.id);
    expect(created.size).toBe(2);
  });
  test("ACC-IN-06 目标插件停用：拒绝转换并提示启用", async () => {
    const { svc, calls } = setup({ disabled: ["archive"] });
    const c = await svc.capture({ body: "x", source: "quick" });
    await expect(svc.convert(c.id, "archive", {})).rejects.toThrowError(/插件中心/);
    expect(calls()).toBe(0);
    expect(svc.read(c.id).status).toBe("pending");
  });
  test("删除只移走原始记录", async () => {
    const { svc, root } = setup();
    const c = await svc.capture({ body: "x", source: "quick" });
    await expect(svc.delete(c.id, { owner: "fixture" })).resolves.toMatchObject({ status: "removed", disposition: "trash" });
    expect(readdirSync(path.join(root, ".huhu/inbox/captures"))).toEqual([]);
    expect(readdirSync(path.dirname(root))).toContain("os-trash.md");
  });
});
