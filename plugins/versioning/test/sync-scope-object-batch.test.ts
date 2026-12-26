import { createHash } from "node:crypto";
import { expect, test, vi } from "vitest";
import { GitRunner } from "../src/engine/git.js";
import { SCOPE_MANIFEST_PATH, scopeSnapshotRef, validateScopeSnapshot } from "../src/engine/sync-scope-snapshot.js";
import { DEFAULT_SYNC_SCOPE } from "../src/shared/sync-scope.js";

const commit = "c".repeat(40);
const ref = scopeSnapshotRef("main");
const meta = "a".repeat(40);
const book = "11111111-1111-4111-8111-111111111111";
const files = [".huhu/ledger/books.json", ".huhu/ledger/books/" + book + "/state.json"];
const bytes = [Buffer.from("含换行\n的内容\0"), Buffer.from([0xff, 0x0a, 0])];
const objects = ["b".repeat(40), "e".repeat(40)];

function fixture(sizes = bytes.map((b) => b.length)) {
  const git = new GitRunner({ workTree: "unused" });
  const manifest = {
    format: 1,
    kind: "huhu-explicit-scope",
    ref,
    selection: { ...DEFAULT_SYNC_SCOPE, includeLedgerRecords: true },
    sourceRevisions: { ledger: "f".repeat(64), mcp: null },
    entries: files.map((path, i) => ({
      path,
      category: "ledger-records",
      size: sizes[i],
      sha256: createHash("sha256").update(bytes[i]!).digest("hex"),
    })),
  };
  const metadata = Buffer.from(JSON.stringify(manifest));
  const tree = [
    "100644 blob " + meta + "     " + metadata.length + "\t" + SCOPE_MANIFEST_PATH + "\0",
    ...files.map((file, i) => "100644 blob " + objects[i] + "   " + sizes[i] + "\t" + file + "\0"),
  ].join("");
  const frames = Buffer.concat(
    bytes.flatMap((value, i) => [Buffer.from(objects[i] + " blob " + value.length + "\n"), value, Buffer.from("\n")]),
  );
  const response = { tree: Buffer.from(tree), frames };
  const run = vi.spyOn(git, "run").mockRejectedValue(new Error("unexpected text command"));
  const read = vi.spyOn(git, "runBuffer").mockImplementation(async (args, opts) => {
    if (args[0] === "ls-tree") return response.tree;
    if (args[0] === "cat-file" && args[1] === "blob" && args[2] === meta) return metadata;
    if (args[0] === "cat-file" && args[1] === "--batch" && opts?.input?.toString() === objects.join("\n") + "\n")
      return response.frames;
    throw new Error("unexpected binary command");
  });
  const consume = vi.fn();
  const controller = new AbortController();
  return {
    run,
    read,
    response,
    consume,
    controller,
    validate: () => validateScopeSnapshot(git, commit, ref, controller.signal, consume),
  };
}

test("一次读取索引与清单后批量按字节边界读取多个对象，不按文件重复启动 Git", async () => {
  const f = fixture();
  await f.validate();
  expect(f.run).not.toHaveBeenCalled();
  expect(f.read).toHaveBeenCalledTimes(3);
  expect(f.consume.mock.calls.map(([, value]) => value)).toEqual(bytes);
});

test.each(["missing", "oid", "type", "length", "truncated", "delimiter", "trailing", "hash", "exit"])(
  "批读取对象损坏时拒绝整份快照，%s",
  async (cause) => {
    const f = fixture();
    const raw = f.response.frames;
    switch (cause) {
      case "missing":
        f.response.frames = Buffer.from(objects[0] + " missing\n");
        break;
      case "oid":
        raw[0] = 97;
        break;
      case "type":
        raw[41] = 116;
        break;
      case "length":
        raw[46] = 57;
        break;
      case "truncated":
        f.response.frames = raw.subarray(0, raw.length - 2);
        break;
      case "delimiter":
        raw[raw.length - 1] = 0;
        break;
      case "trailing":
        f.response.frames = Buffer.concat([raw, Buffer.from("\n")]);
        break;
      case "hash":
        raw[raw.length - 2] = 1;
        break;
      case "exit":
        f.read.mockRejectedValue(new Error("git exited"));
        break;
    }
    await expect(f.validate()).rejects.toThrow();
  },
);

test.each([".huhu/ledger/books.json\n附加路径", ".huhu/ledger/书籍.json", files[1]!])(
  "拒绝未审批的完整路径或重复路径 %s",
  async (name) => {
    const f = fixture();
    f.response.tree = Buffer.from(f.response.tree.toString().replace(files[0]!, name));
    await expect(f.validate()).rejects.toThrow();
    expect(f.consume).not.toHaveBeenCalled();
  },
);

test.each([
  [64 * 1024 * 1024 + 1, 0],
  [64 * 1024 * 1024, 1],
])("对象上限或总量超限在读正文前阻断 %d + %d", async (a, b) => {
  const f = fixture([a, b]);
  await expect(f.validate()).rejects.toThrow();
  expect(f.read.mock.calls.some(([args]) => args.includes("--batch"))).toBe(false);
  expect(f.consume).not.toHaveBeenCalled();
});

test("清单读取后取消时不继续提取正文", async () => {
  const f = fixture();
  const read = f.read.getMockImplementation()!;
  f.read.mockImplementation(async (args, opts) => {
    const data = await read(args, opts);
    if (args[2] === meta) f.controller.abort();
    return data;
  });
  await expect(f.validate()).rejects.toThrow();
  expect(f.read).toHaveBeenCalledTimes(2);
  expect(f.consume).not.toHaveBeenCalled();
});
