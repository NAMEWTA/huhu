import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import {
  graphHistoryReader,
  initGraphRepository,
  seedCommitGraph,
  seedLargeCommitGraph,
} from "./commit-graph-fixture.js";

const execute = vi.hoisted(() =>
  vi.fn((_file: string, _args: string[], _options: { env?: NodeJS.ProcessEnv; windowsHide?: boolean }) => "revision\n"),
);
const read = vi.hoisted(() =>
  vi.fn((..._args: Parameters<typeof execute>) => ({ status: 0, stdout: "history", stderr: "" })),
);
vi.mock("node:child_process", () => ({ execFileSync: execute, spawnSync: read }));

test("图谱建库、分支合并、回读与大历史导入全部隔离父 Git 环境和钩子", async () => {
  using directory = mkdtempDisposableSync(join(tmpdir(), "huhu-graph-env-"));
  const inherited = {
    Path: "fixture-path",
    GIT_DIR: "external-git-dir",
    git_work_tree: "external-worktree",
    Git_Common_Dir: "external-common",
    Git_Index_File: "external-index",
    GIT_OBJECT_DIRECTORY: "external-objects",
    git_alternate_object_directories: "external-alternates",
    GIT_CONFIG_GLOBAL: "external-global",
    git_config_count: "1",
    git_config_key_0: "core.hooksPath",
    GIT_CONFIG_VALUE_0: "external-hooks",
    GIT_CONFIG_PARAMETERS: "external-parameters",
    GIT_TEMPLATE_DIR: "external-template",
    GIT_EXEC_PATH: "external-programs",
    GIT_TRACE2_EVENT: "external-trace",
  };
  // Shadow only this test's global. No native process environment is changed
  // and no child process can run against the deliberately invalid settings.
  vi.stubGlobal("process", Object.create(process, { env: { value: inherited } }));
  try {
    const git = initGraphRepository(directory.path);
    seedCommitGraph(directory.path, git);
    git("show", "HEAD:main.md");
    seedLargeCommitGraph(directory.path, 8);
    await expect(graphHistoryReader(directory.path)(["log", "-1"])).resolves.toMatchObject({
      code: 0,
      stdout: "history",
    });
    expect(read).toHaveBeenCalledOnce();
    expect(read.mock.calls[0]![2].env?.GIT_NO_LAZY_FETCH).toBe("1");
    for (const command of ["init", "commit", "tag", "merge", "show", "fast-import"])
      expect(execute.mock.calls.some(([, args]) => args.includes(command))).toBe(true);
    for (const [program, args, options] of [...execute.mock.calls, ...read.mock.calls]) {
      expect(program).toBe("git");
      expect(args[args.indexOf("-C") + 1]).toBe(directory.path);
      expect(args).toContain("core.symlinks=false");
      expect(args.some((arg) => arg.startsWith("core.hooksPath="))).toBe(true);
      expect(options.windowsHide).toBe(true);
      expect(options.env).toMatchObject({
        Path: "fixture-path",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_COUNT: "0",
        GIT_ATTR_NOSYSTEM: "1",
        GIT_ALLOW_PROTOCOL: args.includes("log") ? "" : "file",
        GIT_TERMINAL_PROMPT: "0",
      });
      for (const key of Object.keys(inherited))
        if (key !== "Path" && key !== "GIT_CONFIG_GLOBAL") expect(options.env?.[key]).toBeUndefined();
    }
    expect(inherited.GIT_DIR).toBe("external-git-dir");
    expect(inherited.GIT_CONFIG_GLOBAL).toBe("external-global");
  } finally {
    vi.unstubAllGlobals();
  }
});
