import { expect, test, vi } from "vitest";
import { readHistoryBlob, type GitHistoryRunner } from "@huhu/contracts/git-history";

const revision = "a".repeat(40);
const object = "b".repeat(40);

test("路径未获授权时不读取对象元数据或内容", async () => {
  const git = vi.fn<GitHistoryRunner>();
  await expect(readHistoryBlob(git, revision, "a.txt", () => false)).resolves.toEqual({ kind: "restricted" });
  expect(git).not.toHaveBeenCalled();
});

test("新增文件预览只查询一次单路径元数据，再按完整对象 ID 读取正文", async () => {
  const calls: string[][] = [];
  const git: GitHistoryRunner = async (args) => {
    calls.push(args);
    if (args[0] === "ls-tree") {
      const size = args[1] === "-zl" ? "      13" : "";
      return { code: 0, stdout: `100644 blob ${object}${size}\ta.txt\0` };
    }
    if (args[1] === "-s") return { code: 0, stdout: "13\n" };
    return { code: 0, stdout: "对照文件\n" };
  };
  await expect(readHistoryBlob(git, revision, "a.txt", () => true)).resolves.toEqual({
    kind: "text",
    text: "对照文件\n",
  });
  expect(calls).toEqual([
    ["ls-tree", "-zl", revision, "--", "a.txt"],
    ["cat-file", "blob", object],
  ]);
});

test("可执行文件保留完整的子目录、制表符和换行，允许刚好 96 KiB 的正文", async () => {
  const name = "子目录/a\tb\nc.txt";
  const id = "c".repeat(64);
  const text = "x".repeat(96 * 1024);
  const git = vi
    .fn<GitHistoryRunner>()
    .mockResolvedValueOnce({ code: 0, stdout: `100755 blob ${id}   98304\t${name}\0` })
    .mockResolvedValueOnce({ code: 0, stdout: text });
  await expect(readHistoryBlob(git, "d".repeat(64), name, () => true)).resolves.toEqual({ kind: "text", text });
  expect(git).toHaveBeenLastCalledWith(["cat-file", "blob", id]);
});

test.each([
  ["路径不存在", "", "absent"],
  ["超过上限", `100644 blob ${object}   98305\ta.txt\0`, "truncated"],
  ["符号链接", `120000 blob ${object}       3\ta.txt\0`, "unavailable"],
  ["对象尺寸缺失", `100644 blob ${object}     BAD\ta.txt\0`, "unavailable"],
  ["同名子路径", `100644 blob ${object}       3\tdir/a.txt\0`, "unavailable"],
  ["额外条目", `100644 blob ${object}       3\ta.txt\0` + `100644 blob ${object}       3\tb.txt\0`, "unavailable"],
  ["路径未终止", `100644 blob ${object}       3\ta.txt`, "unavailable"],
] as const)("%s 时不读取任何正文", async (_, stdout, kind) => {
  const git = vi.fn<GitHistoryRunner>().mockResolvedValue({ code: 0, stdout });
  await expect(readHistoryBlob(git, revision, "a.txt", () => true)).resolves.toEqual({ kind });
  expect(git).toHaveBeenCalledTimes(1);
});

test("Git 返回缩写对象 ID 时仍拒绝解析，不读取可能歧义的正文", async () => {
  const git = vi.fn<GitHistoryRunner>().mockResolvedValue({ code: 0, stdout: "100644 blob abcdef0       3\ta.txt\0" });
  await expect(readHistoryBlob(git, revision, "a.txt", () => true)).rejects.toThrow();
  expect(git).toHaveBeenCalledTimes(1);
});
