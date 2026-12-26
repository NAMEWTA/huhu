import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { get } from "node:http";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { z } from "zod";
import { PublicHostStatusSchema } from "../../../packages/contracts/src/index.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.skip(
  process.platform !== "linux" || process.arch !== "x64" || process.env.HUHU_SERVER_DEPLOYMENT !== "1",
  "Linux amd64 实包部署专用验收",
);

const repo = path.resolve(import.meta.dirname, "../../..");
const version = JSON.parse(readFileSync(path.join(repo, "package.json"), "utf8")).version;
const name = `HUHU-${version}-server-linux-amd64`;
const Ready = z.object({
  type: z.literal("ready"),
  pid: z.int().positive(),
  vaultId: z.string().min(1),
  addresses: z.array(z.url()).nonempty(),
});

function run(bin: string, args: string[], env: NodeJS.ProcessEnv, { timeout = 45_000, status = 0 } = {}) {
  const result = spawnSync(bin, args, {
    env,
    encoding: "utf8",
    timeout,
    killSignal: "SIGKILL",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (bin === "docker" && args.includes("build")) {
    const output = (result.stdout ?? "") + (result.stderr ?? "");
    const digest = output.match(/debian:bookworm-slim@(sha256:[0-9a-f]{64})/i)?.[1];
    console.info("Compose build debian:bookworm-slim", digest ?? "(digest not reported)", "exit", result.status);
  }
  if (result.error || result.status !== status) {
    // Build failures distinguish registry access from later package/build steps without publishing command output.
    const build = args.includes("build") && bin === "docker";
    const phase =
      build &&
      /failed to (?:resolve source metadata|fetch anonymous token)|pull access denied|toomanyrequests/i.test(
        result.stderr ?? "",
      )
        ? " (base image pull)"
        : "";
    throw new Error(
      `${path.basename(bin)} ${args.filter((arg) => ["compose", "build", "up", "stop", "exec", "down", "start", "serve", "show"].includes(arg)).join(" ")}${phase}: ${(result.error as NodeJS.ErrnoException | undefined)?.code ?? result.signal ?? result.status}`,
    );
  }
  return status === 0 ? result.stdout.trim() : result.stderr.trim();
}

function unpack(scratch: string) {
  const archive = path.resolve(
    process.env.HUHU_SERVER_ARCHIVE ?? path.join(repo, "apps/server/dist", name + ".tar.gz"),
  );
  run("tar", ["-xzf", archive, "-C", scratch], { PATH: "/usr/bin:/bin" });
  return path.join(scratch, name);
}

async function readReady(log: () => string, count: number) {
  let records: z.infer<typeof Ready>[] = [];
  await expect
    .poll(
      () => {
        records = [];
        for (const line of log().split("\n")) {
          if (!line.startsWith('{"type":"ready",') || !line.endsWith("}")) continue;
          let message: unknown;
          try {
            message = JSON.parse(line);
          } catch {
            throw new Error("服务的 ready 消息不是有效 JSON");
          }
          const parsed = Ready.safeParse(message);
          if (parsed.success) records.push(parsed.data);
        }
        return records.length;
      },
      { timeout: 40_000 },
    )
    .toBe(count);
  return records[count - 1]!;
}

function containerReadyLog(id: string, env: NodeJS.ProcessEnv) {
  const state = run("docker", ["inspect", "-f", "{{.State.Status}} {{.State.ExitCode}}", id], env);
  if (state === "running 0") return run("docker", ["logs", id], env);
  const ended = /^(exited|dead|restarting|removing) (\d+)$/.exec(state);
  if (!ended) return "";
  const logs = spawnSync("docker", ["logs", "--tail", "50", id], { env, encoding: "utf8", timeout: 5000 });
  const output = [logs.stdout, logs.stderr].join("\n");
  // Only emit fixed categories. CLI diagnostics can include paths and private state.
  const reasons: [RegExp, string][] = [
    [/error while loading shared libraries/, "missing-runtime-library"],
    [/uv_os_get_passwd|getpwuid/, "uid-lookup-failed"],
    [/EACCES|permission denied|没有写权限|只允许该用户写入/i, "directory-permission"],
    [/ENOENT|no such file or directory|目录不存在/i, "missing-file-or-directory"],
    [/EROFS|read-only file system/i, "read-only-filesystem"],
  ];
  const reason = reasons.find(([pattern]) => pattern.test(output))?.[1] ?? "unclassified";
  throw new Error(`Compose 在 ready 前停止：state=${ended[1]} exitCode=${ended[2]} reason=${reason}`);
}

function http(base: string, route: string, host: string) {
  return new Promise<{ status: number | undefined; body: string }>((resolve, reject) => {
    const req = get(base + route, { headers: { host }, signal: AbortSignal.timeout(5000) }, (res) => {
      let body = "";
      res.setEncoding("utf8").on("data", (part) => {
        body += part;
      });
      res.on("end", () => resolve({ status: res.statusCode, body }));
      res.on("error", reject);
    });
    req.on("error", reject);
  });
}

async function verifyWriter(
  vault: string,
  base: string,
  ready: z.infer<typeof Ready>,
  cli: (args: string[], status?: number) => string,
) {
  const owner = () => Number(readFileSync(path.join(vault, ".huhu/writer.pid"), "utf8"));
  expect(owner()).toBe(ready.pid);
  expect(JSON.parse(readFileSync(path.join(vault, ".huhu/vault.json"), "utf8")).id).toBe(ready.vaultId);
  const status = PublicHostStatusSchema.parse(JSON.parse(cli(["host", "status", "--json"])));
  if (status.state !== "running") throw new Error("host status 未报告运行中的监听");
  const address = ready.addresses[0]!;
  expect(status.addresses.map((entry) => entry.url)).toContain(address);
  // The published Compose port differs from the listener's own HTTP authority.
  const host = new URL(address).host;
  expect(await http(base, "/readyz", host)).toEqual({ status: 200, body: "ready" });
  expect((await http(base, "/api/v1/bootstrap", host)).status).toBe(401);
  const rejection = cli(["serve", "--listen", "127.0.0.1:0"], 1);
  expect(rejection.includes("Vault 正被另一个 HUHU 实例使用")).toBe(true);
  expect(owner()).toBe(ready.pid);
  expect(await http(base, "/healthz", host)).toEqual({ status: 200, body: "ok" });
}

async function verifyStopped(vault: string, base: string) {
  for (const file of ["writer.lock", "writer.pid"]) expect(existsSync(path.join(vault, ".huhu", file))).toBe(false);
  await expect
    .poll(async () => {
      try {
        await http(base, "/healthz", new URL(base).host);
        return false;
      } catch (error) {
        return ["ECONNREFUSED", "ECONNRESET"].includes((error as NodeJS.ErrnoException).code ?? "");
      }
    })
    .toBe(true);
}

test("Compose 服务包启动、SIGTERM 与同 Vault 重启", async () => {
  test.setTimeout(15 * 60_000);
  const scratch = mkdtempSync("/tmp/hh-compose-");
  const project = "huhu-e2e-" + randomUUID();
  const vault = path.join(scratch, "vault");
  const state = path.join(scratch, "state");
  let removable = true;
  const socket = process.env.DOCKER_HOST ?? "unix:///var/run/docker.sock";
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: scratch,
    DOCKER_CONFIG: path.join(scratch, "docker-config"),
    BUILDKIT_PROGRESS: "plain",
    DOCKER_HOST: socket,
    HUHU_VAULT: vault,
    HUHU_STATE_DIR: state,
    HUHU_UID: String(process.getuid!()),
    HUHU_GID: String(process.getgid!()),
    HUHU_BIND_IP: "127.0.0.1",
  };
  try {
    if (!socket.startsWith("unix:///")) throw new Error("需要当前主机的 Docker Unix socket");
    const prefix = unpack(scratch);
    mkdirSync(vault, { mode: 0o700 });
    mkdirSync(state, { mode: 0o700 });
    const override = path.join(scratch, "ports.yaml");
    writeFileSync(override, 'services:\n  huhu:\n    ports: !override ["127.0.0.1::8080"]\n');
    const compose = (args: string[], status = 0, timeout = 45_000) =>
      run(
        "docker",
        [
          "compose",
          "--env-file",
          "/dev/null",
          "-p",
          project,
          "-f",
          path.join(prefix, "deploy/compose.yaml"),
          "-f",
          override,
          ...args,
        ],
        env,
        { status, timeout },
      );
    const cli = (args: string[], status = 0) =>
      compose(["exec", "-T", "huhu", "/opt/huhu/bin/huhu", ...args, "--vault", "/vault"], status);
    compose(["build"], 0, 8 * 60_000);
    removable = false;
    try {
      compose(["up", "-d", "--no-build"]);
      const id = compose(["ps", "--all", "-q", "huhu"]);
      const inspect = (field: string) => run("docker", ["inspect", "-f", field, id], env);
      let vaultId: string | undefined;
      for (const count of [1, 2]) {
        if (count === 2) compose(["start", "huhu"]);
        const ready = await readReady(() => containerReadyLog(id, env), count);
        const port = compose(["port", "huhu", "8080"]);
        expect(port).toMatch(/^127\.0\.0\.1:\d+$/);
        const base = "http://" + port;
        await verifyWriter(vault, base, ready, cli);
        if (count === 1) vaultId = ready.vaultId;
        else expect(ready.vaultId).toBe(vaultId);
        compose(["stop", "huhu"]);
        expect(inspect("{{.State.Status}} {{.State.ExitCode}}")).toBe("exited 0");
        await verifyStopped(vault, base);
      }
    } finally {
      compose(["down", "--rmi", "local"]);
      removable = true;
    }
  } finally {
    if (removable) rmSync(scratch, { recursive: true, force: true });
    else console.error("清理未完成，保留部署目录", scratch);
  }
});

test("systemd 用户服务包启动、SIGTERM 与同 Vault 重启", async () => {
  test.setTimeout(180_000);
  const runtime = process.env.XDG_RUNTIME_DIR;
  if (!runtime || !path.isAbsolute(runtime)) throw new Error("需要活动的 systemd 用户管理器和 XDG_RUNTIME_DIR");
  const scratch = mkdtempSync("/tmp/hh-unit-");
  const unit = "huhu-e2e-" + randomUUID() + ".service";
  let removable = true;
  const runtimeUnits = path.join(runtime, "systemd/user");
  const link = path.join(runtimeUnits, unit);
  const ctl = (...args: string[]) => run("systemctl", ["--user", ...args], process.env);
  try {
    const prefix = unpack(scratch);
    const vault = path.join(scratch, "HuhuVault");
    const state = path.join(scratch, ".local/state/huhu");
    const opt = path.join(scratch, ".local/opt");
    const env = { HOME: scratch, PATH: "/usr/bin:/bin", HUHU_STATE_DIR: state };
    const bin = path.join(prefix, "bin/huhu");
    mkdirSync(opt, { recursive: true });
    symlinkSync(prefix, path.join(opt, "huhu"));
    mkdirSync(vault, { mode: 0o700 });
    expect(existsSync(state)).toBe(false);
    const readyLog = path.join(scratch, "ready.log");
    const source = readFileSync(path.join(prefix, "deploy/huhu.service"), "utf8");
    const config = source
      .replaceAll("%h", scratch)
      .replace(
        /^ExecStart=(.+)$/m,
        (_, command: string) =>
          `ExecStart=/usr/bin/env -i HOME=${scratch} PATH=/usr/bin:/bin HUHU_STATE_DIR=\${HUHU_STATE_DIR} ${command} --listen 127.0.0.1:0\nStandardOutput=append:${readyLog}`,
      );
    const unitFile = path.join(scratch, unit);
    writeFileSync(unitFile, config);
    mkdirSync(runtimeUnits, { recursive: true });
    symlinkSync(unitFile, link);
    removable = false;
    try {
      ctl("daemon-reload");
      let vaultId: string | undefined;
      for (const count of [1, 2]) {
        ctl("start", unit);
        const ready = await readReady(() => (existsSync(readyLog) ? readFileSync(readyLog, "utf8") : ""), count);
        expect(statSync(state).mode & 0o777).toBe(0o700);
        expect(Number(ctl("show", "-p", "MainPID", "--value", unit))).toBe(ready.pid);
        const base = ready.addresses[0]!;
        expect(new URL(base).hostname).toBe("127.0.0.1");
        await verifyWriter(vault, base, ready, (args, status = 0) =>
          run(bin, [...args, "--vault", vault], env, { status }),
        );
        if (count === 1) vaultId = ready.vaultId;
        else expect(ready.vaultId).toBe(vaultId);
        ctl("stop", unit);
        expect(ctl("show", "-p", "ExecMainStatus", "--value", unit)).toBe("0");
        await verifyStopped(vault, base);
      }
    } finally {
      ctl("stop", unit);
      rmSync(link);
      ctl("daemon-reload");
      removable = true;
    }
  } finally {
    if (removable) rmSync(scratch, { recursive: true, force: true });
    else console.error("清理未完成，保留部署目录", scratch);
  }
});
