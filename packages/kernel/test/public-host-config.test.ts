import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { endpointRootBinding, Vault } from "@huhu/vault";
import { expect, onTestFinished, test } from "vitest";
import { writeWebFixture, writeWebManifest } from "./fixtures/web-assets.js";
import { ipv6LoopbackText } from "./fixtures/http-response.js";
import { closeHttp, listenHttp } from "../src/server/listen-http.js";
import {
  PublicHostConfigService,
  type PublicHostOptions,
  type PublicHostStatus,
} from "../src/server/public-host-config.js";

const configured = { enabled: true, bind: "127.0.0.1", port: 0 } as const;

function running(status: PublicHostStatus) {
  if (status.state !== "running") throw new Error(`Expected a live public listener: ${JSON.stringify(status)}`);
  return status;
}

function url(port: number) {
  return `http://127.0.0.1:${port}`;
}

const get = (origin: string) => fetch(origin, { signal: AbortSignal.timeout(3_000) });

async function fixture(options: Partial<PublicHostOptions> = {}) {
  const directory = mkdtempSync(path.join(tmpdir(), "huhu-public-host-"));
  const root = path.join(directory, "vault");
  const assetRoot = path.join(directory, "web");
  mkdirSync(root);
  mkdirSync(assetRoot);
  writeWebFixture(assetRoot);
  const opened: (() => Promise<void>)[] = [];
  onTestFinished(async () => {
    try {
      for (const close of opened.reverse()) await close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  async function open(vaultRoot = root, config: { create?: boolean; readOnly?: boolean } = {}) {
    const vault = await Vault.open(vaultRoot, config);
    const service = new PublicHostConfigService(vault, {
      assetRoot,
      handler: (_req, res) => res.end("public workbench"),
      ...options,
    });
    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      try {
        await service.close();
      } finally {
        await vault.close();
      }
    };
    opened.push(close);
    return { vault, service, close, settings: path.join(vault.runtimeDir, "public-host.json") };
  }

  return { ...(await open(root, { create: true })), open, root, assetRoot, directory };
}

test("保存私有原子配置并与实际临时端口区分，重开仍按原请求绑定", async () => {
  const { root, vault, service, settings, open, close } = await fixture();
  expect(await service.start("optional")).toEqual({ requested: null, state: "stopped", reason: "not-configured" });
  await expect(service.start("required")).rejects.toMatchObject({
    code: "INVALID_INPUT",
    details: { reason: "not-configured" },
  });
  const first = running(await service.configure({ ...configured, publicOrigin: "https://Example.COM:443/" }));
  const wanted = { ...configured, publicOrigin: "https://example.com" };
  expect(first).toMatchObject({
    requested: wanted,
    bind: "127.0.0.1",
    publicOrigin: wanted.publicOrigin,
    addresses: [{ url: url(first.port), interfaceName: null }],
  });
  expect(first.port).toBeGreaterThan(0);
  expect(await (await get(url(first.port))).text()).toBe("public workbench");
  expect(JSON.parse(readFileSync(settings, "utf8"))).toEqual({
    format: 1,
    vaultId: vault.id,
    rootBinding: endpointRootBinding(root),
    config: wanted,
  });
  if (process.getuid) expect(statSync(settings).mode & 0o777).toBe(0o600);
  expect(readdirSync(vault.runtimeDir)).toEqual(["public-host.json"]);
  expect(await service.configure(wanted)).toEqual(first);
  await expect(service.configure({ ...wanted, port: 10080 })).rejects.toMatchObject({
    code: "INVALID_INPUT",
    details: { issues: [expect.objectContaining({ path: ["port"] })] },
  });
  expect(service.status()).toEqual(first);
  await expect(Vault.open(root)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });

  await close();
  await expect(get(url(first.port))).rejects.toThrow();
  const reopened = await open();
  const second = running(await reopened.service.start("required"));
  expect(second.requested).toEqual(wanted);
  expect(second.generation).not.toBe(first.generation);
  expect(await (await get(url(second.port))).text()).toBe("public workbench");
});

test("前台参数仅覆盖指定字段，重启保留原监听和 HTTPS 反代设置", async () => {
  const { service, close, open } = await fixture();
  const first = running(
    await service.configure({ ...configured, bind: "0.0.0.0", publicOrigin: "https://first.example" }),
  );
  await close();
  const next = await open();
  const second = running(await next.service.start("required", { publicOrigin: "https://second.example" }));
  expect(second.requested).toEqual({ ...first.requested, publicOrigin: "https://second.example" });
  const third = running(await next.service.start("required", { enabled: true, bind: "127.0.0.1", port: 0 }));
  expect(third.requested).toEqual({ ...configured, publicOrigin: "https://second.example" });
  await expect(next.service.start("required", { port: 22 })).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(next.service.status()).toEqual(third);
});

test("真实端口冲突不改分配目标，关闭公开代次保留其他监听器", async () => {
  const { service, settings } = await fixture();
  const other = createServer((_req, res) => res.end("private listener"));
  const { port } = await listenHttp(other, "127.0.0.1", 0);
  onTestFinished(() => closeHttp(other));
  const original = running(await service.start("required", configured));
  const conflict = { ...configured, port };
  expect(await service.configure(conflict)).toMatchObject({
    requested: conflict,
    state: "error",
    reason: "port-in-use",
  });
  expect(JSON.parse(readFileSync(settings, "utf8")).config).toEqual(conflict);
  await expect(get(url(original.port))).rejects.toThrow();
  await expect(service.start("required")).rejects.toMatchObject({ details: { reason: "port-in-use" } });
  expect(await (await get(url(port))).text()).toBe("private listener");
  expect((await service.configure(configured)).state).toBe("running");
  await service.close();
  expect(await (await get(url(port))).text()).toBe("private listener");
});

test("只接受配置的 IP，不回退到其他地址", async () => {
  const { service } = await fixture();
  const unavailable = { ...configured, bind: "192.0.2.170" };
  expect(await service.start("optional", unavailable)).toMatchObject({
    requested: unavailable,
    state: "error",
    reason: "address-unavailable",
  });
});

test("IPv6 实际绑定不报告 IPv4 地址", async ({ skip }) => {
  const { service } = await fixture();
  const local6 = await service.configure({ ...configured, bind: "::1" });
  if (local6.state === "error") {
    expect(local6.reason).toBe("address-unavailable");
  } else {
    const active = running(local6);
    expect(active.addresses).toEqual([{ url: `http://[::1]:${active.port}`, interfaceName: null }]);
    expect(await ipv6LoopbackText(active.port, skip)).toBe("public workbench");
  }
});

test("已保存请求在资源缺失时进入失败状态，资源恢复后重新启动", async () => {
  const { service, assetRoot } = await fixture();
  const first = running(await service.configure(configured));
  const index = path.join(assetRoot, "web.html");
  renameSync(index, `${index}.saved`);
  expect(await service.start("optional")).toMatchObject({
    requested: configured,
    state: "error",
    reason: "assets-unavailable",
  });
  await expect(get(url(first.port))).rejects.toThrow();
  await expect(service.start("required")).rejects.toMatchObject({ details: { reason: "assets-unavailable" } });
  renameSync(`${index}.saved`, index);
  const restored = running(await service.start("required"));
  expect(restored.generation).not.toBe(first.generation);
  const disabled = { ...configured, enabled: false };
  expect(await service.configure(disabled)).toMatchObject({
    requested: disabled,
    state: "stopped",
    reason: "disabled",
  });
  await expect(service.start("required")).rejects.toMatchObject({ details: { reason: "disabled" } });
});

test.each(["index-Workshop7.js", "workbench-Run91.css", "preload-only.js", "favicon.svg", "lazy.js"])(
  "保留 Vite index 但缺少直接引用的 %s 时，optional 和 required 启动均失败直到恢复",
  async (missing) => {
    const { service, assetRoot } = await fixture();
    const index = path.join(assetRoot, "web.html");
    const assets = path.join(assetRoot, "assets");
    mkdirSync(assets, { recursive: true });
    writeFileSync(
      index,
      `<!doctype html>
    <script src="/appearance-init.js"></script>
    <script type="module" crossorigin src="/assets/index-Workshop7.js"></script>
    <link href='./assets/workbench-Run91.css?rev=1' crossorigin rel="stylesheet">
    <link rel="modulepreload" href="/assets/preload-only.js">
    <link rel="icon" href="/assets/favicon.svg">
    <!-- <script src="/assets/commented.js"></script> -->`,
    );
    writeFileSync(path.join(assets, "index-Workshop7.js"), "export {};");
    writeFileSync(path.join(assets, "workbench-Run91.css"), "body {} ");
    writeFileSync(path.join(assets, "preload-only.js"), "export {};");
    writeFileSync(path.join(assets, "favicon.svg"), "<svg/>");
    writeFileSync(path.join(assets, "lazy.js"), "export {};");
    const required = [
      "web.html",
      "appearance-init.js",
      "assets/index-Workshop7.js",
      "assets/workbench-Run91.css",
      "assets/preload-only.js",
      "assets/favicon.svg",
    ];
    writeWebManifest(assetRoot, [...required, "assets/lazy.js"], required);
    const first = running(await service.configure(configured));
    const file = path.join(assets, missing);
    renameSync(file, `${file}.saved`);
    expect(statSync(index).isFile()).toBe(true);

    expect(await service.start("optional")).toMatchObject({
      requested: configured,
      state: "error",
      reason: "assets-unavailable",
    });
    await expect(service.start("required")).rejects.toMatchObject({ details: { reason: "assets-unavailable" } });
    await expect(get(url(first.port))).rejects.toThrow();

    renameSync(`${file}.saved`, file);
    const restored = running(await service.start("required"));
    expect(restored.generation).not.toBe(first.generation);
    expect(await (await get(url(restored.port))).text()).toBe("public workbench");
  },
);

test("绑定回调失败释放真实端口，清退回调失败也释放连接", async () => {
  let port = 0;
  let failOnBound = true;
  const { service } = await fixture({
    onBound(server) {
      port = (server.address() as AddressInfo).port;
      if (failOnBound) throw new Error("generation registration failed");
      return () => {
        throw new Error("generation cleanup failed");
      };
    },
  });
  await expect(service.start("required", configured)).rejects.toMatchObject({ details: { reason: "bind-failed" } });
  expect(port).toBeGreaterThan(0);
  await expect(get(url(port))).rejects.toThrow();
  failOnBound = false;
  const active = running(await service.configure({ ...configured, port }));
  expect(active.port).toBe(port);
  expect(await service.close()).toMatchObject({ state: "error", reason: "close-failed" });
  await expect(get(url(port))).rejects.toThrow();
});

test("重配和关闭串行，同一监听参数下来源变化也清退上一代", async () => {
  const events: ["bound" | "closed", string][] = [];
  const origins: (string | undefined)[] = [];
  const { service, settings } = await fixture({
    onBound(_server, generation, config) {
      events.push(["bound", generation]);
      origins.push(config.publicOrigin);
      return () => events.push(["closed", generation]);
    },
  });
  const one = service.configure({ ...configured, publicOrigin: "https://one.example" });
  const next = { ...configured, publicOrigin: "https://two.example" };
  const two = service.configure(next);
  const closing = service.close();
  expect(service.close()).toBe(closing);
  await expect(service.configure(configured)).rejects.toMatchObject({ code: "ENGINE_CLOSING" });
  await expect(service.start("optional")).rejects.toMatchObject({ code: "ENGINE_CLOSING" });
  const first = running(await one);
  const second = running(await two);
  expect(second.generation).not.toBe(first.generation);
  expect(await closing).toEqual({ requested: next, state: "stopped", reason: "closed" });
  expect(origins).toEqual(["https://one.example", "https://two.example"]);
  expect(events).toEqual([
    ["bound", first.generation],
    ["closed", first.generation],
    ["bound", second.generation],
    ["closed", second.generation],
  ]);
  expect(JSON.parse(readFileSync(settings, "utf8")).config).toEqual(next);
  await expect(get(url(second.port))).rejects.toThrow();
});

test("只读实例报告保存的请求和不可用原因，不能改写配置", async () => {
  const { root, service, settings, open, close } = await fixture();
  await service.configure(configured);
  const saved = readFileSync(settings);
  await close();
  const readOnly = await open(root, { readOnly: true });
  expect(await readOnly.service.start("optional")).toMatchObject({
    requested: configured,
    state: "error",
    reason: "read-only",
  });
  await expect(readOnly.service.start("required")).rejects.toMatchObject({
    code: "READ_ONLY_VAULT",
    details: { reason: "read-only" },
  });
  await expect(readOnly.service.configure({ ...configured, enabled: false })).rejects.toMatchObject({
    code: "READ_ONLY_VAULT",
  });
  expect(readFileSync(settings)).toEqual(saved);
});

test.skipIf(process.getuid === undefined || process.getuid() === 0)(
  "私有运行目录不可写时，已保存的 Host 配置也不能启动",
  async () => {
    const { root, service, settings, open, close } = await fixture();
    await service.configure(configured);
    const saved = readFileSync(settings);
    await close();
    const reopened = await open(root);
    const directory = reopened.vault.runtimeDir;
    const originalMode = statSync(directory).mode & 0o777;
    chmodSync(directory, 0o500);
    try {
      expect(await reopened.service.start("optional")).toMatchObject({
        requested: configured,
        state: "error",
        reason: "settings-unavailable",
      });
      await expect(reopened.service.start("required")).rejects.toMatchObject({
        details: { reason: "settings-unavailable" },
      });
      expect(readFileSync(settings)).toEqual(saved);
    } finally {
      chmodSync(directory, originalMode);
    }
  },
);

test("同 ID 的物理副本不得沿用公开端口，显式配置只写副本", async () => {
  const { directory, root, vault, service, settings, open, close } = await fixture();
  await service.configure(configured);
  const original = readFileSync(settings);
  await close();
  const copiedRoot = path.join(directory, "copied-vault");
  cpSync(root, copiedRoot, { recursive: true });
  const copy = await open(copiedRoot);
  expect(copy.vault.id).toBe(vault.id);
  expect(await copy.service.start("optional")).toMatchObject({
    requested: null,
    state: "error",
    reason: "vault-mismatch",
  });
  await expect(copy.service.start("required")).rejects.toMatchObject({ details: { reason: "vault-mismatch" } });
  expect(readFileSync(copy.settings)).toEqual(original);
  expect((await copy.service.configure(configured)).state).toBe("running");
  expect(JSON.parse(readFileSync(copy.settings, "utf8")).rootBinding).toBe(endpointRootBinding(copiedRoot));
  expect(readFileSync(settings)).toEqual(original);
});

test("保存失败保留当前监听，损坏或权限过宽的配置不能启动", async () => {
  const { service, settings } = await fixture();
  const active = running(await service.configure(configured));
  renameSync(settings, `${settings}.saved`);
  mkdirSync(settings);
  await expect(service.configure({ ...configured, enabled: false })).rejects.toMatchObject({
    details: { reason: "settings-unavailable" },
  });
  expect(service.status()).toEqual(active);
  expect(await (await get(url(active.port))).text()).toBe("public workbench");
  rmSync(settings, { recursive: true });
  renameSync(`${settings}.saved`, settings);
  const saved = readFileSync(settings);
  if (process.getuid) {
    chmodSync(settings, 0o644);
    expect(await service.start("optional")).toMatchObject({
      requested: null,
      state: "error",
      reason: "settings-unavailable",
    });
    expect(readFileSync(settings)).toEqual(saved);
    chmodSync(settings, 0o600);
  }
  const unknownFormat = JSON.stringify({ ...JSON.parse(saved.toString("utf8")), format: 2 });
  for (const broken of [unknownFormat, "{broken\n"]) {
    writeFileSync(settings, broken);
    expect(await service.start("optional")).toMatchObject({
      requested: null,
      state: "error",
      reason: "settings-invalid",
    });
    expect(readFileSync(settings, "utf8")).toBe(broken);
  }
  await expect(get(url(active.port))).rejects.toThrow();
});
