import { execFile, spawn } from "node:child_process";
import { access, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { HuhuError } from "@huhu/contracts";
import { runnable, verifyCoreHello, type HerdrClient, type HerdrCore } from "@huhu/herdr-client";
import { withHostMaintenance } from "@huhu/vault";

const releases = "https://releases.herdr.dev/core";
const requiredMethods = [
  "terminal.run",
  "terminal.get",
  "terminal.attach",
  "terminal.list",
  "doc.get",
  "doc.set",
  "events.subscribe",
  "machine.list",
  "machine.add",
  "machine.exec",
  "file.read",
];
const unavailable = (message: string) => new HuhuError("HERDR_UNAVAILABLE", message, { retryable: true });
export const parseHcVersion = (output: string) => versionPattern.exec(output.trim())?.[1];
const versionPattern = /^hc (\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?)$/u;
export type HcExecutable = {
  path: string;
  version: string;
  source: "configured" | "path" | "install" | "login";
  manager: string | null;
};
export type HcPreparation =
  | "idle"
  | "checking"
  | "waiting"
  | "download"
  | "install"
  | "handshake"
  | "ready"
  | "failed"
  | "cancelled";

function output(
  file: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
  timeout = 10_000,
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { env, signal, timeout, windowsHide: true, maxBuffer: 32 * 1024 }, (error, stdout) => {
      if (signal.aborted) reject(signal.reason);
      else if (error) reject(error);
      else resolve(stdout.trim());
    });
  });
}

function usualDirs(home: string, env: NodeJS.ProcessEnv, platform: NodeJS.Platform) {
  if (platform === "win32")
    return [
      env["HC_INSTALL_DIR"],
      path.join(env["LOCALAPPDATA"] ?? path.join(home, "AppData", "Local"), "Programs", "herdr-core"),
      path.join(home, ".cargo", "bin"),
    ];
  return [
    env["HC_INSTALL_DIR"],
    path.join(home, ".local", "bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    path.join(home, ".local", "share", "mise", "shims"),
    path.join(home, ".nix-profile", "bin"),
    "/run/current-system/sw/bin",
    path.join(home, ".cargo", "bin"),
    ...(platform === "darwin"
      ? [path.join(home, ".local", "share", "herdr-core", "current", "Contents", "MacOS")]
      : []),
  ];
}

function managerOf(file: string, candidate: string): string | null {
  const physical = file.replaceAll("\\", "/");
  const requested = candidate.replaceAll("\\", "/");
  if (physical.includes("/Cellar/")) return "Homebrew";
  if (physical.startsWith("/nix/store/")) return "Nix";
  if (physical.includes("/mise/installs/") || requested.includes("/mise/shims/")) return "mise";
  if (physical.startsWith("/usr/bin/") || /\/(?:WindowsApps|Scoop|chocolatey)\//iu.test(physical))
    return "系统包管理器";
  return null;
}

export async function discoverHc(input: {
  configured?: string;
  home: string;
  env: NodeJS.ProcessEnv;
  platform: NodeJS.Platform;
  signal: AbortSignal;
}): Promise<HcExecutable | null> {
  const { configured, home, env, platform, signal } = input;
  const checked = new Set<string>();
  const suffix = platform === "win32" ? ".exe" : "";
  const paths = (value: string | undefined) =>
    (value ?? "")
      .split(platform === "win32" ? ";" : ":")
      .filter((dir) => path.isAbsolute(dir))
      .slice(0, 128);
  async function find(candidates: string[], source: HcExecutable["source"]) {
    for (const candidate of candidates) {
      signal.throwIfAborted();
      if (checked.has(candidate) || !runnable(candidate, platform)) continue;
      checked.add(candidate);
      try {
        const version = parseHcVersion(await output(candidate, ["--version"], env, signal));
        if (!version) continue;
        const physical = await realpath(candidate);
        let manager = managerOf(physical, candidate);
        if (!manager) {
          try {
            await access(path.dirname(physical), 2);
          } catch {
            manager = "系统包管理器";
          }
        }
        return { path: candidate, version, source, manager };
      } catch {
        signal.throwIfAborted();
      }
    }
    return null;
  }
  const candidates = (directories: (string | undefined)[]) =>
    directories.flatMap((dir) =>
      dir && path.isAbsolute(dir) ? [path.join(dir, `hc${suffix}`), path.join(dir, `herdr-core${suffix}`)] : [],
    );
  if (configured) {
    const absolute = configured.startsWith("~/") ? path.join(home, configured.slice(2)) : configured;
    const result = path.isAbsolute(absolute) ? await find([absolute], "configured") : null;
    if (!result)
      throw unavailable(`配置的终端服务程序无法运行或版本标识无效，请修改 HUHU_HOMECLI_HC_BIN：${configured}`);
    return result;
  }
  const quick =
    (await find(candidates(paths(env["PATH"] ?? env["Path"])), "path")) ??
    (await find(candidates(usualDirs(home, env, platform)), "install"));
  if (quick || platform === "win32") return quick;
  let login: string;
  try {
    login = await output(
      env["SHELL"] || "/bin/sh",
      ["-lc", 'printf "huhu-path[%s]huhu-path" "$PATH"'],
      env,
      signal,
      3_000,
    );
  } catch {
    signal.throwIfAborted();
    return null;
  }
  const value = /huhu-path\[([^\r\n]*)\]huhu-path/u.exec(login)?.[1];
  return find(candidates(paths(value)), "login");
}

async function child(command: string, args: string[], env: NodeJS.ProcessEnv, signal: AbortSignal) {
  signal.throwIfAborted();
  await new Promise<void>((resolve, reject) => {
    const group = process.platform !== "win32";
    const processHandle = spawn(command, args, {
      env,
      detached: group,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let summary = "";
    const collect = (chunk: Buffer) => {
      summary = (summary + chunk.toString("utf8")).slice(-4096);
    };
    processHandle.stdout.on("data", collect);
    processHandle.stderr.on("data", collect);
    const cancel = () => {
      if (group && processHandle.pid) {
        try {
          process.kill(-processHandle.pid, "SIGTERM");
        } catch {
          /* Child already exited. */
        }
      } else if (processHandle.pid) {
        const stop = spawn("taskkill.exe", ["/pid", String(processHandle.pid), "/t", "/f"], {
          windowsHide: true,
          stdio: "ignore",
        });
        stop.once("error", () => processHandle.kill());
      }
    };
    signal.addEventListener("abort", cancel, { once: true });
    processHandle.once("error", (error) => {
      signal.removeEventListener("abort", cancel);
      reject(error);
    });
    processHandle.once("close", (code) => {
      signal.removeEventListener("abort", cancel);
      if (signal.aborted) reject(signal.reason);
      else if (code) reject(unavailable(summary.trim() || `终端服务命令退出（${code}）`));
      else if (code === 0) resolve();
      else reject(unavailable("终端服务命令中断"));
    });
  });
}

export class HcHostRuntime {
  executable: HcExecutable | null = null;
  phase: HcPreparation = "idle";
  reason: string | undefined;
  private attempt: AbortController | undefined;
  private pending: { kind: "prepare" | "update"; result: Promise<HcExecutable> } | undefined;

  constructor(
    private readonly configured: string | undefined,
    private readonly lifetime: AbortSignal,
    private readonly host = { home: os.homedir(), env: process.env, platform: process.platform },
    private readonly download: typeof fetch = fetch,
    private readonly execute = child,
  ) {}

  cancel() {
    this.attempt?.abort(unavailable("终端服务准备已取消。重试将先检查当前安装。"));
  }

  private discover(signal: AbortSignal) {
    this.phase = "checking";
    return discoverHc({ ...this.host, ...(this.configured !== undefined && { configured: this.configured }), signal });
  }

  private within(
    kind: "prepare" | "update",
    action: (signal: AbortSignal) => Promise<HcExecutable>,
  ): Promise<HcExecutable> {
    const pending = this.pending;
    if (pending?.kind === kind) return pending.result;
    if (pending) return pending.result.catch(() => undefined).then(() => this.within(kind, action));
    const attempt = new AbortController();
    this.attempt = attempt;
    this.reason = undefined;
    const result = action(AbortSignal.any([attempt.signal, this.lifetime, AbortSignal.timeout(180_000)]))
      .catch((error: unknown) => {
        this.phase = attempt.signal.aborted ? "cancelled" : "failed";
        this.reason = error instanceof Error ? error.message : String(error);
        throw unavailable(this.reason);
      })
      .finally(() => {
        this.attempt = undefined;
        this.pending = undefined;
      });
    this.pending = { kind, result };
    return result;
  }

  prepare() {
    return this.within("prepare", async (signal) => {
      const found = await this.discover(signal);
      if (found) return this.selected(found);
      this.phase = "waiting";
      return withHostMaintenance(path.join(this.host.home, ".huhu", "hc-maintenance"), signal, async (lease) => {
        const next = await this.discover(lease);
        if (next) return this.selected(next);
        await this.install(lease);
        const installed = await this.discover(lease);
        if (!installed) throw unavailable("安装器已退出，请重新检测终端服务或检查安装目录");
        return this.selected(installed);
      });
    });
  }

  private selected(executable: HcExecutable) {
    this.executable = executable;
    this.phase = "handshake";
    return executable;
  }

  async latestRelease(signal: AbortSignal) {
    const manifest = await this.download(`${releases}/latest.json`, { signal, redirect: "error" });
    if (!manifest.ok) throw unavailable("无法读取终端服务的稳定版本，请检查运行 Huhu 的机器能否连接网络");
    const release = (await manifest.json()) as { generation?: number; version?: string };
    if (release.generation !== 1 || !release.version || !/^\d+\.\d+\.\d+$/u.test(release.version))
      throw unavailable("官方稳定版的协议代次超出 Huhu 支持范围，请先更新 Huhu");
    return release.version;
  }

  inspectExecutable(signal: AbortSignal) {
    return discoverHc({ ...this.host, ...(this.configured !== undefined && { configured: this.configured }), signal });
  }

  private async install(signal: AbortSignal) {
    this.phase = "download";
    const platform = this.host.platform;
    if (platform !== "linux" && platform !== "darwin" && platform !== "win32")
      throw unavailable("此系统没有官方终端服务安装器");
    const version = await this.latestRelease(signal);
    const file = platform === "win32" ? "install.ps1" : "install.sh";
    const response = await this.download(`${releases}/${file}`, { signal, redirect: "error" });
    if (!response.ok) throw unavailable("无法下载终端服务安装器，请重试");
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > 256 * 1024) throw unavailable("官方安装器内容无效");
    const temporary = await mkdtemp(path.join(os.tmpdir(), "huhu-hc-installer-"));
    try {
      const script = path.join(temporary, file);
      await writeFile(script, bytes, { flag: "wx", mode: 0o600 });
      this.phase = "install";
      const env = { ...this.host.env, HOME: this.host.home, HC_VERSION: version };
      delete (env as NodeJS.ProcessEnv)["HERDR_RELEASES_URL"];
      delete (env as NodeJS.ProcessEnv)["HC_SOCKET"];
      delete (env as NodeJS.ProcessEnv)["HC_SESSION"];
      if (platform === "win32")
        await this.execute(
          "powershell.exe",
          ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script],
          env,
          signal,
        );
      else await this.execute("/bin/sh", [script], env, signal);
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  }

  async handshake(client: HerdrClient, signal?: AbortSignal) {
    try {
      const response = await client.call<{ generation?: number }>("hello", {}, signal);
      if (typeof response.generation !== "number" || response.generation < 1)
        throw unavailable("运行中的终端服务协议过旧，请先更新正在运行的终端服务");
      if (response.generation > 1) throw unavailable("运行中的终端服务协议过新，请更新 Huhu");
      const hello = verifyCoreHello(response, requiredMethods, ["framed", "attach", "events"]);
      this.phase = "ready";
      this.reason = undefined;
      return { version: hello.version, generation: hello.generation, features: hello.features };
    } catch (error) {
      this.phase = "failed";
      this.reason = error instanceof Error ? error.message : String(error);
      throw error;
    }
  }

  update(core: HerdrCore, version?: string) {
    return this.within("update", async (signal) =>
      withHostMaintenance(path.join(this.host.home, ".huhu", "hc-maintenance"), signal, async (lease) => {
        const found = await this.discover(lease);
        if (!found) throw unavailable("请先准备终端服务");
        if (found.manager) throw unavailable(`此安装由 ${found.manager} 管理，请使用对应包管理器更新后重新检测`);
        this.phase = "install";
        const env = { ...this.host.env, ...core.commandEnvironment() };
        delete env["HERDR_RELEASES_URL"];
        await this.execute(found.path, ["update", "--json", ...(version ? ["--version", version] : [])], env, lease);
        const updated = await this.discover(lease);
        if (!updated) throw unavailable("更新命令已退出，请检查终端服务的安装情况后重新检测");
        return this.selected(updated);
      }),
    );
  }
}
