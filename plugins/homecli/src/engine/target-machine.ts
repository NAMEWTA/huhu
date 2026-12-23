import path from "node:path";
import { HuhuError } from "@huhu/contracts";
import { HerdrError, verifyCoreHello, type HerdrCore } from "@huhu/herdr-client";
import { z } from "zod";
import type { GitDirectoryRead } from "./project-worktrees.js";

export const targetPlatform = z.enum(["linux", "darwin", "win32"]);
export type TargetPlatform = z.infer<typeof targetPlatform>;
const machineList = z.object({
  machines: z.array(z.object({ id: z.string(), name: z.string(), state: z.string(), why: z.string().optional() })),
});
const execResult = z.object({
  code: z.int().nullish(),
  stdout: z.string(),
  stderr: z.string(),
  truncated: z.boolean(),
  timed_out: z.boolean(),
});
const textFile = z.object({ text: z.string() });

export async function selectTargetMachine(core: HerdrCore, machineId: string, signal?: AbortSignal) {
  const client = await core.peek(signal);
  if (!client || client === "absent") throw new HuhuError("HERDR_UNAVAILABLE", "目标机所在 Core 未连接");
  const hello = verifyCoreHello(await client.call("hello", { generation: 1 }, signal), [
    "machine.list",
    "machine.exec",
    "file.read",
  ]);
  if (machineId === hello.core.id || machineId === hello.core.name)
    throw new HuhuError("HERDR_UNAVAILABLE", "目标机标识与 Engine Core 冲突");
  const { machines } = machineList.parse(await client.call("machine.list", {}, signal));
  const machine = machines.find(({ id }) => id === machineId);
  if (!machine || machine.state !== "connected") {
    throw new HuhuError(
      "HERDR_UNAVAILABLE",
      `目标机 ${machine?.name ?? machineId} 无法连接${machine?.why ? `：${machine.why}` : ""}`,
    );
  }
  return { client, coreId: hello.core.id, machine };
}

export class TargetMachine {
  constructor(
    readonly binding: Awaited<ReturnType<typeof selectTargetMachine>>,
    private readonly signal?: AbortSignal,
  ) {}

  get machineId() {
    return this.binding.machine.id;
  }

  async run(argv: string[], cwd?: string, timeout = 8, input?: string, env?: Readonly<Record<string, string>>) {
    const { client, machine } = this.binding;
    const result = execResult.parse(
      await client.call(
        "machine.exec",
        {
          on: machine.id,
          argv,
          ...(cwd && { cwd }),
          ...(env && { env }),
          ...(input !== undefined && { input: Buffer.from(input).toString("base64") }),
          timeout,
        },
        this.signal,
      ),
    );
    if (result.timed_out) throw new HuhuError("HERDR_UNAVAILABLE", `目标机 ${machine.name} 执行超时`);
    if (result.truncated) throw new HuhuError("INVALID_INPUT", "目标机返回的数据超出工作区读取上限");
    return {
      code: result.code,
      stdout: Buffer.from(result.stdout, "base64").toString("utf8"),
      stderr: Buffer.from(result.stderr, "base64").toString("utf8"),
    };
  }

  async expect(argv: string[], cwd?: string, timeout?: number, input?: string) {
    const result = await this.run(argv, cwd, timeout, input);
    if (result.code !== 0)
      throw new HuhuError(
        "INVALID_INPUT",
        result.stderr.trim().slice(0, 700) || `目标机 ${this.binding.machine.name} 未完成 ${argv[0]}`,
      );
    return result.stdout;
  }

  async platform(): Promise<{ os: TargetPlatform; arch: string }> {
    const unix = await this.run(["uname", "-s", "-m"]).catch((error: unknown) => {
      if (!(error instanceof HerdrError) || (error.kind !== "spawn_failed" && error.kind !== "not_found")) throw error;
      return null;
    });
    const match = /^(Linux|Darwin)\s+(\S+)$/u.exec(unix?.stdout.trim() ?? "");
    if (match) return { os: match[1] === "Darwin" ? "darwin" : "linux", arch: match[2]! };
    const arch = await this.expect(["cmd.exe", "/d", "/c", "echo %PROCESSOR_ARCHITECTURE%"]);
    return { os: "win32", arch: arch.trim() };
  }

  command(os: TargetPlatform, unix: string, windows: string, args: string[], cwd?: string, input?: string) {
    return this.expect(
      os === "win32"
        ? [
            "powershell.exe",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            `& { $ErrorActionPreference='Stop'; ${windows} }`,
            ...args.map((value) => "'" + value.replaceAll("'", "''") + "'"),
          ]
        : ["/bin/sh", "-c", unix, "homecli", ...args],
      cwd,
      undefined,
      input,
    );
  }

  async directory(os: TargetPlatform, requested: string, base?: string): Promise<string> {
    const result = await this.command(
      os,
      'CDPATH= cd -P -- "$1" && pwd -P',
      'Set-Location -LiteralPath $args[0]; $d=Get-Item -LiteralPath .; $root=$d.FullName; while($d){if($d.Attributes -band [IO.FileAttributes]::ReparsePoint){throw "Directory contains a reparse point"}; $d=$d.Parent}; $root',
      [requested],
      base,
    );
    const actual = result.replace(/\r?\n$/u, "");
    if (!targetPath(os).isAbsolute(actual) || /[\r\n\0]/u.test(actual))
      throw new HuhuError("INVALID_INPUT", "目标机未返回可用的工作目录");
    return actual;
  }

  async readFile(os: TargetPlatform, root: string, relative: string) {
    const style = targetPath(os);
    const parent = style.dirname(relative);
    const actual = await this.directory(os, parent, root);
    assertInside(os, root, actual);
    const name = style.basename(relative);
    const size = await this.command(
      os,
      '[ ! -L "$1" ] && [ -f "$1" ] && wc -c < "$1"',
      '$f=Get-Item -LiteralPath $args[0]; if($f.PSIsContainer -or ($f.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Not a plain file"}; $f.Length',
      [name],
      actual,
    );
    const bytes = Number(size.trim());
    if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > 256 * 1024)
      return { kind: "unsupported" as const, reason: "size" as const };
    try {
      const reply = textFile.parse(
        await this.binding.client.call("file.read", { on: this.machineId, cwd: actual, path: name }, this.signal),
      );
      if (reply.text.includes("\0")) return { kind: "unsupported" as const, reason: "encoding" as const };
      if (Buffer.byteLength(reply.text) > 256 * 1024) return { kind: "unsupported" as const, reason: "size" as const };
      return { kind: "text" as const, text: reply.text };
    } catch (error) {
      if (error instanceof HerdrError && error.kind === "not_text")
        return { kind: "unsupported" as const, reason: "encoding" as const };
      throw error;
    }
  }
}

export const targetPath = (os: TargetPlatform) => (os === "win32" ? path.win32 : path.posix);
export function assertInside(os: TargetPlatform, root: string, candidate: string) {
  const style = targetPath(os);
  const rel = style.relative(root, candidate);
  if (style.isAbsolute(rel) || rel === ".." || rel.startsWith(`..${style.sep}`))
    throw new HuhuError("PERMISSION_DENIED", "路径超出选定机器的工作区");
}

export function targetRelative(value: string) {
  const parts = value.split("/");
  if (!value || parts.some((part) => !part || part === "." || part === ".." || /[\\:\p{Cc}]/u.test(part)))
    throw new HuhuError("INVALID_INPUT", "请选择工作区内的相对路径");
  return parts.join("/");
}

export function targetGit(target: TargetMachine): GitDirectoryRead {
  return async (cwd, args) => {
    try {
      return await target.run(
        ["git", "--no-optional-locks", "--literal-pathspecs", "-c", "core.fsmonitor=false", ...args],
        cwd,
      );
    } catch (error) {
      if (
        error instanceof HerdrError &&
        error.kind === "spawn_failed" &&
        /^cannot start git: .+\(os error 2\)$/u.test(error.message)
      )
        return { code: 127, stdout: "", stderr: "" };
      throw error;
    }
  };
}
