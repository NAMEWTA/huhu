import { spawnSync } from "node:child_process";
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { startHcMachineCore } from "./hc-machine-core.js";

const shared = "/srv/app";
const hostIds = ["host-box", "host-lab"] as const;

function execResult(code: number | null, stdout: string, stderr = "") {
  return { result: { code, stdout: Buffer.from(stdout).toString("base64"), stderr: Buffer.from(stderr).toString("base64"), truncated: false, timed_out: false } };
}

export async function startHcTargetWorkspaces() {
  const base = realpathSync(await mkdtemp(path.join(tmpdir(), "huhu-target-machine-")));
  const hostname = (id: string) => path.join(base, id);
  const git = (cwd: string, args: string[]) => spawnSync("git", args, {
    cwd, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
  });
  const write = (id: string, relative: string, contents: string) => writeFileSync(path.join(hostname(id), relative), contents);
  const runGit = (id: string, args: string[], directory = "app") => {
    const result = git(path.join(hostname(id), directory), args);
    if (result.status !== 0) throw new Error(result.stderr || result.error?.message);
    return result.stdout;
  };
  try {
    for (const id of hostIds) {
      mkdirSync(path.join(hostname(id), "app"), { recursive: true });
      write(id, "app/readme.txt", `${id} content\n`);
      write(id, "app/staged.txt", "original\n");
      runGit(id, ["init", "-b", "main"]);
      runGit(id, ["config", "user.name", "Fixture"]);
      runGit(id, ["config", "user.email", "fixture@example.invalid"]);
      runGit(id, ["add", "--", "readme.txt", "staged.txt"]);
      runGit(id, ["commit", "-m", "initial"]);
      runGit(id, ["update-ref", "refs/remotes/origin/main", "HEAD"]);
    }
    const fake = await startHcMachineCore(({ method, params }) => {
      if (method === "terminal.read") {
        const address = String(params.terminal);
        return { result: { text: `原终端屏幕 ${address}`, complete: true, how: "screen" } };
      }
      if (method !== "machine.exec" && method !== "file.read") return undefined;
      const id = String(params.on);
      if (!hostIds.some((candidate) => candidate === id)) return { error: { kind: "unavailable", message: "fixture requires an explicit target machine" } };
      const machine = hostname(id);
      const translate = (value: string) => value.startsWith("/srv/") ? path.join(machine, value.slice(5)) : value;
      const back = (value: string) => value.replaceAll(machine, "/srv");
      const cwd = translate(String(params.cwd ?? shared));
      try {
        if (method === "file.read") return { result: { text: readFileSync(path.join(cwd, String(params.path)), "utf8") } };
        const argv = params.argv as string[];
        if (argv[0] === "uname") return execResult(0, id === "host-box" ? "Linux x86_64\n" : "Linux aarch64\n");
        if (argv[0] === "git") {
          const result = git(cwd, argv.slice(1).map(translate));
          return execResult(result.status, back(result.stdout), back(result.stderr));
        }
        const script = argv[2] ?? "";
        if (argv[0] === "/bin/sh" && script.startsWith("CDPATH=")) {
          const root = realpathSync(path.resolve(cwd, translate(argv[4]!)));
          return lstatSync(root).isDirectory() ? execResult(0, `${back(root)}\n`) : execResult(1, "", "not a directory");
        }
        if (script.includes("command -v")) return execResult(0, id === "host-box" ? "/opt/box/codex\n\n\n" : "\n/opt/lab/claude\n\n");
        if (argv[0] === "/bin/sh" && script.startsWith("total=0\nfor file do")) {
          const result = spawnSync(argv[0], argv.slice(1), { cwd, encoding: "utf8" });
          return execResult(result.status, result.stdout, result.stderr);
        }
        if (script.includes("wc -c")) return execResult(0, `${lstatSync(path.join(cwd, argv[4]!)).size}\n`);
        if (script.includes("for f in")) return execResult(0, readdirSync(cwd, { withFileTypes: true }).map((entry) => `${entry.isDirectory() ? "d" : "f"}\0${entry.name}\0`).join(""));
        return execResult(1, "", "unexpected fixture command");
      } catch (error) {
        return { error: { kind: "io", message: String(error) } };
      }
    });
    return { ...fake, write, runGit, close: async () => { try { await fake.close(); } finally { await rm(base, { recursive: true, force: true }); } } };
  } catch (error) {
    await rm(base, { recursive: true, force: true });
    throw error;
  }
}
