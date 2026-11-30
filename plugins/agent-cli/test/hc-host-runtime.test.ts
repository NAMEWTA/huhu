import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { discoverHc, HcHostRuntime } from "../src/engine/hc-host-runtime.js";

async function fixture() {
  const home = await mkdtemp(path.join(os.tmpdir(), "huhu-hc-host-"));
  const bin = path.join(home, ".local", "bin");
  await mkdir(bin, { recursive: true });
  const host = { home, platform: "linux" as const, env: { PATH: path.join(home, "empty"), SHELL: "/nonexistent" } };
  const writeHc = (folder = bin, version = "hc 0.1.22") => writeFile(path.join(folder, "hc"), `#!/bin/sh\nprintf '%s\\n' '${version}'\n`, { mode: 0o700 });
  return { host, bin, writeHc, dispose: () => rm(home, { recursive: true, force: true }) };
}

test.skipIf(process.platform !== "linux")("discovery skips an unrelated PATH executable, diagnoses an explicit path and falls back to the user installation", async () => {
  const f = await fixture();
  try {
    const pathDir = path.join(f.host.home, "path");
    await mkdir(pathDir);
    await f.writeHc(pathDir, "window-manager 2.0");
    await f.writeHc();
    const input = { ...f.host, env: { PATH: pathDir }, signal: new AbortController().signal };
    expect(await discoverHc(input)).toMatchObject({ path: path.join(f.bin, "hc"), source: "install", version: "0.1.22" });
    await expect(discoverHc({ ...input, configured: path.join(pathDir, "hc") })).rejects.toThrow("HUHU_HOMECLI_HC_BIN");
    const host = { ...f.host, env: { PATH: pathDir } };
    const download = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    const runtime = new HcHostRuntime(undefined, input.signal, host, download);
    expect(await runtime.prepare()).toMatchObject({ version: "0.1.22" });
    expect(download).not.toHaveBeenCalled();
  } finally {
    await f.dispose();
  }
});

test.skipIf(process.platform !== "linux")("two Engines share one installation and each resumes after rediscovery", async () => {
  const f = await fixture();
  try {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async (url) => String(url).endsWith("latest.json")
      ? Response.json({ version: "0.1.22", generation: 1 })
      : new Response("# official installer fixture"));
    const run = vi.fn(async () => f.writeHc());
    const signal = new AbortController().signal;
    const first = new HcHostRuntime(undefined, signal, f.host, fetch, run);
    const second = new HcHostRuntime(undefined, signal, f.host, fetch, run);
    await expect(Promise.all([first.prepare(), first.prepare(), second.prepare()])).resolves.toMatchObject([
      { version: "0.1.22" }, { version: "0.1.22" }, { version: "0.1.22" },
    ]);
    expect(run).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    await f.dispose();
  }
});

test.skipIf(process.platform !== "linux")("cancellation releases preparation, and newer release metadata does not run an installer", async () => {
  const f = await fixture();
  try {
    const signal = new AbortController().signal;
    const remote = vi.fn<typeof fetch>().mockImplementation(async (_url, options) => new Promise<Response>((_resolve, reject) => {
      options?.signal?.addEventListener("abort", () => reject(options.signal?.reason), { once: true });
    }));
    const run = vi.fn();
    const runtime = new HcHostRuntime(undefined, signal, f.host, remote, run);
    const pending = expect(runtime.prepare()).rejects.toThrow("取消");
    await expect.poll(() => runtime.phase).toBe("download");
    runtime.cancel();
    await pending;
    expect(runtime.phase).toBe("cancelled");
    remote.mockResolvedValueOnce(Response.json({ version: "1.0.0", generation: 2 }));
    await expect(runtime.prepare()).rejects.toThrow("先更新 Huhu");
    expect(run).not.toHaveBeenCalled();
  } finally {
    await f.dispose();
  }
});

test("daemon negotiation diagnoses generation separately from the installed binary", async () => {
  const runtime = new HcHostRuntime(undefined, new AbortController().signal);
  await expect(runtime.handshake({ call: async () => ({ generation: 2 }) } as never)).rejects.toThrow("协议过新");
  await expect(runtime.handshake({ call: async () => ({ generation: 0 }) } as never)).rejects.toThrow("协议过旧");
  expect(runtime.phase).toBe("failed");
});

test.runIf(process.platform === "linux" && process.env["HUHU_TEST_OFFICIAL_HC_INSTALL"] === "1")("official Linux installation in isolated HOME joins two first-use requests", async () => {
  const f = await fixture();
  try {
    const { home } = f.host;
    const env = { PATH: "/usr/bin:/bin", SHELL: "/nonexistent", HOME: home, HC_INSTALL_DIR: f.bin, XDG_CONFIG_HOME: path.join(home, "config"), XDG_STATE_HOME: path.join(home, "state") };
    const lifetime = new AbortController().signal;
    const first = new HcHostRuntime(undefined, lifetime, { ...f.host, env });
    const second = new HcHostRuntime(undefined, lifetime, { ...f.host, env });
    const started = performance.now();
    const binaries = await Promise.all([first.prepare(), second.prepare()]);
    console.info("official-hc-install", { versions: binaries.map(({ version }) => version), elapsedMs: Math.round(performance.now() - started) });
    expect(binaries[0]).toEqual(binaries[1]);
    expect(binaries[0]?.path.startsWith(home)).toBe(true);
  } finally {
    await f.dispose();
  }
}, 120_000);
