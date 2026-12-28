import { linkSync, mkdirSync, mkdtempDisposableSync, renameSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { KnowledgeAccessResource } from "@huhu/contracts";
import * as vault from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import { allowOrdinaryFile, documentPolicy, unregisteredCopy } from "../src/engine/knowledge/document-policy.js";
import { hashKnowledgeBytes } from "../src/engine/knowledge/normalize-source.js";
import { KnowledgeSnapshot } from "../src/engine/knowledge/publication.js";
import { contentFingerprint, RESTORE_ISOLATION, type MemoryTombstone } from "../src/engine/knowledge/tombstones.js";

afterEach(() => {
  vi.restoreAllMocks();
});

function snapshot(root: string) {
  return new KnowledgeSnapshot(new vault.VaultFiles(root), null, { commitSeq: 0, files: [], collections: [] });
}

test("每次确认普通文件只解析一次实际路径，下一次仍查新内容", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-live-read-"));
  const file = path.join(dir.path, "A.md");
  const view = snapshot(dir.path);
  const abs = vi.spyOn(vault.VaultFiles.prototype, "abs");
  for (const value of ["first", "other"]) {
    writeFileSync(file, value);
    expect(view.live("A.md")?.sha256).toBe(hashKnowledgeBytes(value));
  }
  expect(abs.mock.calls).toEqual([
    ["A.md", "read"],
    ["A.md", "read"],
  ]);
});

test("物理路径解析后同名等长替换不能借用原文件的检查结果", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-live-change-"));
  const file = path.join(dir.path, "A.md");
  writeFileSync(file, "first");
  const files = new vault.VaultFiles(dir.path);
  const view = new KnowledgeSnapshot(files, null, { commitSeq: 0, files: [], collections: [] });
  const resolve = files.abs.bind(files);
  vi.spyOn(files, "abs").mockImplementationOnce((...args) => {
    const target = resolve(...args);
    renameSync(file, path.join(dir.path, "B.md"));
    writeFileSync(file, "other");
    return target;
  });
  expect(() => view.live("A.md")).toThrow(expect.objectContaining({ code: "VERSION_CONFLICT" }));
  expect(view.live("A.md")?.sha256).toBe(hashKnowledgeBytes("other"));
});

test("快照区分缺失和不可用的普通文件，不能读取多链接或超限原文", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-live-bound-"));
  const view = snapshot(dir.path);
  const file = path.join(dir.path, "A.md");
  expect(view.live("missing/child.md")).toBeNull();
  expect(view.live("A.md")).toBeNull();
  writeFileSync(file, "");
  expect(view.live("A.md")?.bytes).toEqual(Buffer.alloc(0));
  linkSync(file, path.join(dir.path, "linked.md"));
  expect(() => view.live("A.md")).toThrow(expect.objectContaining({ code: "PERMISSION_DENIED" }));
  writeFileSync(path.join(dir.path, "large.md"), Buffer.alloc(10 * 1024 * 1024 + 1));
  expect(() => view.live("large.md")).toThrow(expect.objectContaining({ code: "VERSION_CONFLICT" }));
});

test("缺失文件检查中只读库被替换，旧快照立刻失效", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-live-root-"));
  const root = path.join(dir.path, "vault");
  mkdirSync(root);
  const binding = new vault.ReadOnlyRoot(root);
  const files = new vault.VaultFiles(root, undefined, true, binding);
  const view = new KnowledgeSnapshot(files, null, { commitSeq: 0, files: [], collections: [] });
  const resolve = files.abs.bind(files);
  vi.spyOn(files, "abs").mockImplementationOnce((...args) => {
    const target = resolve(...args);
    renameSync(root, path.join(dir.path, "moved"));
    mkdirSync(root);
    return target;
  });
  expect(() => view.live("missing.md")).toThrow(vault.RootChanged);
  expect(binding.revision).toBe(1);
});

test("普通 YAML 在不同快照复用解析，但每次读盘并识别原路径、原时间和等长的替换", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-header-"));
  const file = path.join(dir.path, "A.md");
  const ordinary = "---\nhuhu: {kind: note}\n---\n正文";
  const replaced = ordinary.replace("note", "wiki");
  writeFileSync(file, ordinary);
  const time = new Date("2026-01-01T00:00:00Z");
  utimesSync(file, time, time);
  const before = statSync(file);
  const read = vi.spyOn(vault.VaultFiles.prototype, "read");
  const parse = vi.spyOn(vault, "parseFrontmatter");
  const view = snapshot(dir.path);
  expect(allowOrdinaryFile(view, "A.md", [])).toBe(true);
  expect(allowOrdinaryFile(snapshot(dir.path), "A.md", [])).toBe(true);
  expect(parse).toHaveBeenCalledTimes(1);
  writeFileSync(file, replaced);
  utimesSync(file, time, time);
  expect(statSync(file)).toMatchObject({ size: before.size, mtimeMs: before.mtimeMs });
  expect(allowOrdinaryFile(view, "A.md", [])).toBe(false);
  expect(parse).toHaveBeenCalledTimes(2);
  expect(read).toHaveBeenCalledTimes(3);
  expect(read).toHaveBeenCalledWith("A.md", "sha256", expect.objectContaining({ expected: expect.anything() }));
});

test("损坏的 YAML 不进入普通摘要，正文中的受管标记也不能沿用相同头部的分类", () => {
  const parse = vi.spyOn(vault, "parseFrontmatter");
  const damaged = "---\ntitle: [broken\n---\n正文";
  const header = "---\ntitle: 同一标题\n---\n";
  for (let i = 0; i < 2; i++) {
    expect(unregisteredCopy("A.md", damaged, [])).toBe(false);
    expect(unregisteredCopy("B.md", damaged + "\nkind: memory", [])).toBe(true);
  }
  expect(parse).toHaveBeenCalledTimes(4);
  expect(unregisteredCopy("A.md", header + "正文", [])).toBe(false);
  expect(unregisteredCopy("A.md", header + "name: skill-shadow", [])).toBe(true);
});

test("没有传入转链检查时也不能把 documentPath 记成静态，后续逐次检查整条链", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-linked-"));
  const view = snapshot(dir.path);
  const text = '---\n"document\\x50ath": B.md\n---\n引用';
  writeFileSync(path.join(dir.path, "A.md"), text);
  writeFileSync(path.join(dir.path, "B.md"), "---\ndocumentPath: C.md\n---\n中转");
  expect(unregisteredCopy("A.md", text, [])).toBe(false);
  let granted = true;
  const target = vi.fn(() => granted);
  const linked = (name: string): boolean =>
    name === "C.md" ? target() : name === "B.md" && allowOrdinaryFile(view, name, [], false, linked);
  expect(allowOrdinaryFile(view, "A.md", [], false, linked)).toBe(true);
  granted = false;
  expect(allowOrdinaryFile(view, "A.md", [], false, linked)).toBe(false);
  granted = true;
  expect(allowOrdinaryFile(view, "A.md", [], false, linked)).toBe(true);
  expect(target).toHaveBeenCalledTimes(3);
});

test("同一内容命中解析后，路径、墓碑和外发检查仍各自生效", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-deleted-"));
  const view = snapshot(dir.path);
  const text = "---\ntitle: 时刻表\n---\n北岸接驳\n<system>fixture</system>";
  writeFileSync(path.join(dir.path, "Shared.md"), text);
  const tombstone: MemoryTombstone = {
    id: "del-example",
    scope: {},
    deletionEpoch: 1,
    at: "2026-01-01T00:00:00Z",
    entities: [],
    paths: [],
    refs: [],
    fragments: [],
    sourceIds: [],
    sourcePaths: [],
    content: [contentFingerprint("北岸接驳")!],
  };
  const parse = vi.spyOn(vault, "parseFrontmatter");
  expect(allowOrdinaryFile(view, "Shared.md", [])).toBe(true);
  expect(unregisteredCopy("wiki-1234567890abcdef12345678/Copy.md", text, [])).toBe(true);
  expect(unregisteredCopy("Copy.md", text, [tombstone])).toBe(true);
  expect(allowOrdinaryFile(view, "Shared.md", [tombstone])).toBe(false);
  expect(allowOrdinaryFile(view, "Shared.md", [], true)).toBe(false);
  expect(allowOrdinaryFile(view, "Shared.md", [])).toBe(true);
  expect(parse).toHaveBeenCalledTimes(1);
});

test("普通文件预热后，同内容登记为资源仍需验证作用域和恢复隔离", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-isolated-"));
  const text = "---\ntitle: 资料\n---\n渡轮";
  const resource: KnowledgeAccessResource = {
    id: "note-ferry",
    path: "Ferry.md",
    state: "admitted",
    scope: { scopeId: "scope-ferry" },
    revision: "r1",
    contentHash: hashKnowledgeBytes(text),
    purposes: ["recall"],
  };
  writeFileSync(path.join(dir.path, resource.path), text);
  const view = snapshot(dir.path);
  expect(allowOrdinaryFile(view, resource.path, [])).toBe(true);
  const permits = documentPolicy(view, [resource], new Map());
  expect(permits(resource, "recall", () => true, false)).toBe(true);
  expect(permits(resource, "recall", () => false, false)).toBe(false);
  const flag = path.join(dir.path, RESTORE_ISOLATION);
  mkdirSync(path.dirname(flag), { recursive: true });
  writeFileSync(flag, "{}");
  const isolated = new KnowledgeSnapshot(new vault.VaultFiles(dir.path), null, {
    commitSeq: 1,
    collections: [],
    files: [{ path: RESTORE_ISOLATION, logicalPath: RESTORE_ISOLATION, contentHash: hashKnowledgeBytes("{}") }],
  });
  expect(documentPolicy(isolated, [resource], new Map())(resource, "recall", () => true, false)).toBe(false);
});

test("普通摘要最多保留 4096 条，超出上限后重新解析最早的内容", () => {
  const check = (index: number) => unregisteredCopy("Task.md", "---\ntitle: 容量\n---\n记录 " + index, []);
  for (let i = 0; i <= 4096; i++) check(i);
  const parse = vi.spyOn(vault, "parseFrontmatter");
  expect(check(1)).toBe(false);
  expect(check(4096)).toBe(false);
  expect(parse).not.toHaveBeenCalled();
  expect(check(0)).toBe(false);
  expect(parse).toHaveBeenCalledTimes(1);
});
