import { spawnSync } from "node:child_process";
import { cpSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { gitHistoryEnvironment } from "@huhu/contracts/git-history";
import { graphGitOverrides, runGraphGit } from "../../../../packages/ui/test/commit-graph-fixture.js";
import { fixtureHcTemplates, startHcMachineCore } from "./hc-machine-core.js";

const shared = "/srv/app";
const shell = process.platform === "win32" ? "sh.exe" : "/bin/sh";
const transferRoot = "/srv/temp";
const hostIds = ["host-box", "host-lab"] as const;

function execResult(code: number | null, stdout: string, stderr = "") {
  return {
    result: {
      code,
      stdout: Buffer.from(stdout).toString("base64"),
      stderr: Buffer.from(stderr).toString("base64"),
      truncated: false,
      timed_out: false,
    },
  };
}

export function seedTargetRepositories(base: string) {
  for (const id of hostIds) {
    const root = path.join(base, id, "app");
    mkdirSync(root, { recursive: true });
    mkdirSync(path.join(base, id, "temp"));
    writeFileSync(path.join(root, "readme.txt"), `${id} content\n`);
    writeFileSync(path.join(root, "staged.txt"), "original\n");
    runGraphGit(root, ["init", "-b", "main", "--template="]);
    runGraphGit(root, ["config", "user.name", "Fixture"]);
    runGraphGit(root, ["config", "user.email", "fixture@example.invalid"]);
    runGraphGit(root, ["add", "--", "readme.txt", "staged.txt"]);
    runGraphGit(root, ["commit", "-m", "initial"]);
    runGraphGit(root, ["update-ref", "refs/remotes/origin/main", "HEAD"]);
  }
}

export async function startHcTargetWorkspaces(projectRoot = shared, seed?: string) {
  const base = realpathSync(await mkdtemp(path.join(tmpdir(), "huhu-target-machine-")));
  const hostname = (id: string) => path.join(base, id);
  const temp = (id: string) => path.join(hostname(id), "temp");
  // Both fixture setup and machine.exec run in the test worker, outside Electron's isolated environment.
  const git = (cwd: string, args: string[], input?: Buffer, history = false) =>
    spawnSync("git", ["-c", "core.symlinks=false", "-c", "core.hooksPath=/dev/null", ...args], {
      ...(input && { input }),
      cwd,
      encoding: "utf8",
      windowsHide: true,
      env: { ...process.env, ...graphGitOverrides(base), ...(history && gitHistoryEnvironment) },
    });
  const write = (id: string, relative: string, contents: string) =>
    writeFileSync(path.join(hostname(id), relative), contents);
  const runGit = (id: string, args: string[], directory = "app") => {
    const result = git(path.join(hostname(id), directory), args);
    if (result.status !== 0) throw new Error(result.stderr || result.error?.message);
    return result.stdout;
  };
  try {
    if (seed) cpSync(seed, base, { recursive: true, errorOnExist: true, force: false });
    else seedTargetRepositories(base);
    const fake = await startHcMachineCore(({ method, params }) => {
      if (method === "terminal.read") {
        const address = String(params.terminal);
        return { result: { text: `原终端屏幕 ${address}`, complete: true, how: "screen" } };
      }
      if (method !== "machine.exec" && method !== "file.read" && method !== "file.write") return undefined;
      const id = String(params.on);
      if (!hostIds.some((candidate) => candidate === id))
        return { error: { kind: "unavailable", message: "fixture requires an explicit target machine" } };
      const machine = hostname(id);
      const translate = (value: string) => {
        if (value === projectRoot || value.startsWith(projectRoot + "/"))
          return path.join(machine, "app", value.slice(projectRoot.length));
        return value.startsWith("/srv/") ? path.join(machine, value.slice(5)) : value;
      };
      // Git for Windows prints forward slashes, while realpath returns native separators.
      const gitRoot = machine.split(path.sep).join("/");
      const back = (value: string) => value.replaceAll(gitRoot, "/srv");
      const cwd = translate(String(params.cwd ?? shared));
      try {
        if (method === "file.read")
          return { result: { text: readFileSync(path.join(cwd, String(params.path)), "utf8") } };
        if (method === "file.write") {
          const file = String(params.path);
          if (!file.startsWith(temp(id) + path.sep)) throw new Error("unexpected transfer path");
          const bytes = Buffer.from(String(params.data), "base64");
          writeFileSync(file, bytes);
          return { result: { path: file, bytes: bytes.length } };
        }
        const argv = params.argv as string[];
        if (argv[0] === "hc" && argv[1] === "templates")
          return execResult(0, JSON.stringify({ templates: fixtureHcTemplates }));
        if (argv[0] === "uname") return execResult(0, id === "host-box" ? "Linux x86_64\n" : "Linux aarch64\n");
        if (argv[0] === "git") {
          // Only carry over the history reader's stricter no-fetch policy, never arbitrary RPC variables.
          const env = params.env as Record<string, unknown> | undefined;
          const result = git(
            cwd,
            argv.slice(1).map(translate),
            typeof params.input === "string" ? Buffer.from(params.input, "base64") : undefined,
            env?.GIT_ALLOW_PROTOCOL === "" && env.GIT_NO_LAZY_FETCH === "1",
          );
          return execResult(result.status, back(result.stdout), back(result.stderr));
        }
        const script = argv[2] ?? "";
        if (argv[0] === "/bin/sh" && script.startsWith("CDPATH=")) {
          const root = realpathSync(path.resolve(cwd, translate(argv[4]!)));
          const result = root === path.join(machine, "app") ? projectRoot : back(root.split(path.sep).join("/"));
          return lstatSync(root).isDirectory() ? execResult(0, `${result}\n`) : execResult(1, "", "not a directory");
        }
        if (argv[0] === "/bin/sh" && script.includes("TMPDIR")) return execResult(0, transferRoot + "\n");
        if (argv[0] === "/bin/sh" && argv[4]?.startsWith(transferRoot + "/")) {
          // The target reports POSIX paths. Execute the original script in the fixture's sandbox.
          const args = argv
            .slice(1)
            .map((arg) => (arg.startsWith(transferRoot + "/") ? translate(arg).split(path.sep).join("/") : arg));
          const result = spawnSync(shell, args, {
            cwd,
            encoding: "utf8",
            ...(typeof params.input === "string" && { input: Buffer.from(params.input, "base64") }),
          });
          return execResult(result.status, result.stdout, result.stderr);
        }
        if (script.includes("command -v"))
          return execResult(0, id === "host-box" ? "/opt/box/codex\n\n\n" : "\n/opt/lab/claude\n\n");
        if (argv[0] === "/bin/sh" && script.startsWith("total=0\nfor file do")) {
          const result = spawnSync(shell, argv.slice(1), { cwd, encoding: "utf8" });
          return execResult(result.status, result.stdout, result.stderr);
        }
        if (script.includes("wc -c")) return execResult(0, `${lstatSync(path.join(cwd, argv[4]!)).size}\n`);
        if (script.includes("for f in"))
          return execResult(
            0,
            readdirSync(cwd, { withFileTypes: true })
              .map((entry) => `${entry.isDirectory() ? "d" : "f"}\0${entry.name}\0`)
              .join(""),
          );
        return execResult(1, "", "unexpected fixture command");
      } catch (error) {
        return { error: { kind: "io", message: String(error) } };
      }
    });
    return {
      ...fake,
      write,
      makeDirectory: (id: string, relative: string) =>
        mkdirSync(path.join(hostname(id), relative), { recursive: true }),
      runGit,
      temp,
      readTransfer(id: string, file: string) {
        if (!file.startsWith(transferRoot + "/")) throw new Error("unexpected transfer path");
        return readFileSync(path.join(temp(id), file.slice(transferRoot.length)));
      },
      close: async () => {
        try {
          await fake.close();
        } finally {
          await rm(base, { recursive: true, force: true });
        }
      },
    };
  } catch (error) {
    await rm(base, { recursive: true, force: true });
    throw error;
  }
}
