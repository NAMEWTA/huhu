import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createHash, randomBytes, randomUUID, X509Certificate } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { createInterface } from "node:readline";
import { chromium, expect, test, type BrowserContext } from "@playwright/test";
import { z } from "zod";
import { PublicHostStatusSchema } from "../../../packages/contracts/src/index.js";
import { closeHttp, listenHttp } from "../../../packages/kernel/src/server/listen-http.js";
import { call } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

function command(bin: string, args: string[], env: NodeJS.ProcessEnv, timeout = 30_000) {
  const result = spawnSync(bin, args, { env, encoding: "utf8", timeout, killSignal: "SIGKILL" });
  if (result.status !== 0)
    throw new Error(`${path.basename(bin)} ${args[0]} failed (${result.status ?? result.signal ?? "spawn"})`);
  return result.stdout.trim();
}

async function stop(child: ChildProcess | undefined) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  const exit = new Promise<void>((done) => child.once("exit", () => done()));
  child.kill("SIGTERM");
  const deadline = setTimeout(() => child.kill("SIGKILL"), 20_000);
  try {
    await exit;
  } finally {
    clearTimeout(deadline);
  }
}

test("发行包 Nginx HTTPS 根路径、WSS 和授权流式下载", async () => {
  test.skip(
    process.platform !== "linux" || process.arch !== "x64" || process.env.HUHU_SERVER_REVERSE_PROXY !== "1",
    "Linux amd64 独立反代验收",
  );
  test.setTimeout(240_000);
  const root = path.resolve(import.meta.dirname, "../../..");
  const version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
  const name = `HUHU-${version}-server-linux-amd64`;
  const archive = process.env.HUHU_SERVER_ARCHIVE ?? path.join(root, "apps/server/dist", name + ".tar.gz");
  const scratch = mkdtempSync("/tmp/hh-proxy-");
  const share = path.join(scratch, "nginx");
  const vault = path.join(scratch, "vault");
  const env = { HOME: scratch, PATH: "/usr/bin:/bin", LANG: "C.UTF-8", HUHU_STATE_DIR: path.join(scratch, "state") };
  const bin = path.join(scratch, name, "bin/huhu");
  const cli = (...args: string[]) => command(bin, args, env);
  const proxy = "hh-proxy-" + randomUUID();
  const dockerEnv = {
    ...env,
    PATH: process.env.PATH,
    DOCKER_HOST: process.env.DOCKER_HOST ?? "unix:///var/run/docker.sock",
  };
  const reserved = createServer();
  let engine: ChildProcess | undefined;
  let context: BrowserContext | undefined;
  let containerId: string | undefined;
  try {
    if (!dockerEnv.DOCKER_HOST.startsWith("unix:///")) throw new Error("需要本机 Docker Unix socket");
    command("tar", ["-xzf", archive, "-C", scratch], env);
    mkdirSync(vault, { mode: 0o700 });
    mkdirSync(share, { mode: 0o700 });
    writeFileSync(path.join(vault, "proxy-sample.md"), randomBytes(256 * 1024).toString("hex"));
    cli("host", "init-credentials");
    const { port } = await listenHttp(reserved, "127.0.0.1", 0);
    const origin = `https://127.0.0.1:${port}`;
    engine = spawn(bin, ["serve", "--vault", vault, "--listen", "127.0.0.1:0", "--public-origin", origin], {
      env,
      cwd: scratch,
      stdio: ["ignore", "pipe", "ignore"],
    });
    const lines = createInterface({ input: engine.stdout! });
    const readyMessage = new Promise<string>((resolve, reject) => {
      lines.on("line", (line) => {
        if (line.startsWith('{"type":"ready",')) resolve(line);
      });
      engine!.once("error", reject);
      lines.once("close", () => reject(new Error("服务包未报告 ready")));
    });
    const deadline = setTimeout(() => engine?.kill("SIGKILL"), 40_000);
    let ready;
    try {
      ready = z
        .object({ pid: z.number(), vaultId: z.string(), addresses: z.array(z.string()) })
        .parse(JSON.parse(await readyMessage));
    } finally {
      clearTimeout(deadline);
      lines.close();
    }
    expect(ready.pid).toBe(engine.pid);
    expect(ready.addresses).toContain(origin);
    const status = PublicHostStatusSchema.parse(JSON.parse(cli("host", "status", "--vault", vault, "--json")));
    if (status.state !== "running" || status.publicOrigin !== origin || status.bind !== "127.0.0.1")
      throw new Error("服务包的公开地址与测试监听配置不符");

    command(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=127.0.0.1",
        "-addext",
        "subjectAltName=IP:127.0.0.1",
        "-keyout",
        path.join(share, "key.pem"),
        "-out",
        path.join(share, "cert.pem"),
      ],
      env,
    );
    const cert = new X509Certificate(readFileSync(path.join(share, "cert.pem")));
    const pin = createHash("sha256")
      .update(cert.publicKey.export({ format: "der", type: "spki" }))
      .digest("base64");
    const template = readFileSync(path.join(scratch, name, "deploy/nginx.conf"), "utf8");
    expect(template).toContain("listen 443 ssl;");
    const site = template
      .replace("listen 443 ssl;", `listen 127.0.0.1:${port} ssl;`)
      .replace("/etc/letsencrypt/live/workbench.example.org/fullchain.pem", "/fixture/cert.pem")
      .replace("/etc/letsencrypt/live/workbench.example.org/privkey.pem", "/fixture/key.pem")
      .replace("server_name workbench.example.org;", "server_name 127.0.0.1;")
      .replace("127.0.0.1:8080", `127.0.0.1:${status.port}`)
      .replace("location / {", 'location = /log-control { return 200 "ok"; }\n    location / {');
    for (const setting of [
      "access_log off;",
      "proxy_buffering off;",
      "proxy_request_buffering off;",
      "proxy_cache off;",
      "proxy_read_timeout 1h;",
      "proxy_send_timeout 1h;",
      "client_max_body_size 1g;",
    ])
      expect(site).toContain(setting);
    writeFileSync(
      path.join(share, "nginx.conf"),
      `pid /tmp/nginx.pid;
error_log stderr crit;
events {}
http {
  client_body_temp_path /tmp/body;
  proxy_temp_path /tmp/proxy;
  fastcgi_temp_path /tmp/fastcgi;
  uwsgi_temp_path /tmp/uwsgi;
  scgi_temp_path /tmp/scgi;
  log_format status_only '$status';
  access_log /fixture/access.log status_only;
  ${site}
}
`,
    );
    await closeHttp(reserved);
    containerId = command(
      "docker",
      [
        "create",
        "--name",
        proxy,
        "--network",
        "host",
        "--log-driver",
        "none",
        "--user",
        `${process.getuid!()}:${process.getgid!()}`,
        "-v",
        `${share}:/fixture`,
        "--entrypoint",
        "nginx",
        process.env.HUHU_NGINX_IMAGE ?? "nginx:stable-alpine",
        "-e",
        "stderr",
        "-c",
        "/fixture/nginx.conf",
        "-g",
        "daemon off;",
      ],
      dockerEnv,
      100_000,
    );
    command("docker", ["start", containerId], dockerEnv);
    context = await chromium.launchPersistentContext(path.join(scratch, "browser"), {
      args: ["--no-proxy-server", "--ignore-certificate-errors-spki-list=" + pin],
    });
    const page = await context.newPage();
    await expect
      .poll(
        async () => {
          try {
            return (await page.goto(origin + "/log-control"))?.status();
          } catch {
            return undefined;
          }
        },
        { timeout: 15_000 },
      )
      .toBe(200);
    const access = () => readFileSync(path.join(share, "access.log"), "utf8").trim();
    expect(access()).toBe("200");

    const rootPage = await page.goto(origin);
    expect(rootPage?.status()).toBe(200);
    expect(await rootPage!.headerValue("cache-control")).toBe("no-store");
    const rootHtml = await rootPage!.text();
    const key = JSON.parse(
      cli("access", "create", "--purpose", "web", "--name", "proxy-fixture", "--vault", vault, "--json"),
    );
    expect(new URL(key.url).origin).toBe(origin);
    // Bootstrap the product's fragment login without passing a credential-bearing URL to browser navigation logs.
    await page.addInitScript(
      ({ token, origin }) => {
        if (location.origin === origin && !sessionStorage.getItem("proxy-login-started")) {
          sessionStorage.setItem("proxy-login-started", "1");
          history.replaceState(null, "", "#key=" + encodeURIComponent(token));
        }
      },
      { token: key.token as string, origin },
    );
    await page.reload();
    await expect(page.getByRole("button", { name: "退出登录", exact: true })).toBeVisible();
    expect(await page.evaluate(() => location.hash.length)).toBe(0);
    expect((await context.cookies(origin)).some((cookie) => cookie.secure && cookie.httpOnly)).toBe(true);
    const bootstrap = await page.evaluate(async () => (await (await fetch("/api/v1/bootstrap")).json()).vaultId);
    expect(bootstrap).toBe(ready.vaultId);
    const deep = await page.goto(origin + "/notes/proxy-sample.md");
    expect(deep?.status()).toBe(200);
    expect(await (await page.reload())?.text()).toBe(rootHtml);
    expect(
      await page.evaluate(
        () =>
          new Promise<boolean>((done) => {
            const ws = new WebSocket("wss://" + location.host + "/ws/events");
            ws.onopen = () => {
              ws.close();
              done(true);
            };
            ws.onerror = () => done(false);
          }),
      ),
    ).toBe(true);

    const grant = await call<{ handle: string; size: number; sha256: string }>(page, "vault.browserPackage.download", {
      filename: "proxy.zip",
      includeAttachments: true,
    });
    expect(grant.size).toBeGreaterThan(128 * 1024);
    const file = await page.evaluate(async ({ handle, size }) => {
      if (size <= 0 || size > 8 * 1024 * 1024) throw new Error("意外的数据包大小");
      const url = "/api/v1/transfers/" + handle;
      const res = await fetch(url);
      const stream = res.body!.getReader();
      const payload = new Uint8Array(size);
      let received = 0;
      for (;;) {
        const chunk = await stream.read();
        if (chunk.done) break;
        payload.set(chunk.value, received);
        received += chunk.value.length;
      }
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", payload)), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      return {
        status: res.status,
        type: res.headers.get("content-type"),
        cache: res.headers.get("cache-control"),
        disposition: res.headers.get("content-disposition"),
        length: Number(res.headers.get("content-length")),
        received,
        digest,
        replay: (await fetch(url)).status,
      };
    }, grant);
    expect(file).toMatchObject({
      status: 200,
      type: "application/zip",
      cache: "no-store",
      disposition: expect.stringContaining("proxy.zip"),
      length: grant.size,
      received: grant.size,
      digest: grant.sha256,
      replay: 404,
    });
    await context.close();
    context = undefined;
    command("docker", ["stop", containerId], dockerEnv);
    expect(access()).toBe("200");
  } finally {
    try {
      await context?.close();
    } finally {
      try {
        if (containerId) command("docker", ["rm", "-f", containerId], dockerEnv);
      } finally {
        await stop(engine);
        if (reserved.listening) await closeHttp(reserved);
        rmSync(scratch, { recursive: true, force: true });
      }
    }
  }
});
