import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { HerdrCore } from "@huhu/herdr-client";
import { expect, test, vi } from "vitest";
import { discoverHc, HcHostRuntime } from "../src/engine/hc-host-runtime.js";

async function fixture() {
  const home = await mkdtemp(path.join(os.tmpdir(), "huhu-hc-host-"));
  const bin = path.join(home, ".local", "bin");
  await mkdir(bin, { recursive: true });
  const host = { home, platform: "linux" as const, env: { PATH: path.join(home, "empty"), SHELL: "/nonexistent" } };
  const writeHc = (folder = bin, version = "hc 0.1.22") =>
    writeFile(path.join(folder, "hc"), `#!/bin/sh\nprintf '%s\\n' '${version}'\n`, { mode: 0o700 });
  return { host, bin, writeHc, dispose: () => rm(home, { recursive: true, force: true }) };
}

test.skipIf(process.platform !== "linux")(
  "discovery skips an unrelated PATH executable, diagnoses an explicit path and falls back to the user installation",
  async () => {
    const f = await fixture();
    try {
      const pathDir = path.join(f.host.home, "path");
      await mkdir(pathDir);
      await f.writeHc(pathDir, "window-manager 2.0");
      await f.writeHc();
      const input = { ...f.host, env: { PATH: pathDir }, signal: new AbortController().signal };
      expect(await discoverHc(input)).toMatchObject({
        path: path.join(f.bin, "hc"),
        source: "install",
        version: "0.1.22",
      });
      await expect(discoverHc({ ...input, configured: path.join(pathDir, "hc") })).rejects.toThrow(
        "HUHU_HOMECLI_HC_BIN",
      );
      const host = { ...f.host, env: { PATH: pathDir } };
      const download = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
      const runtime = new HcHostRuntime(undefined, input.signal, host, download);
      expect(await runtime.prepare()).toMatchObject({ version: "0.1.22" });
      expect(download).not.toHaveBeenCalled();
    } finally {
      await f.dispose();
    }
  },
);

test.skipIf(process.platform !== "linux")(
  "two Engines share one installation and each resumes after rediscovery",
  async () => {
    const f = await fixture();
    try {
      const fetch = vi
        .fn<typeof globalThis.fetch>()
        .mockImplementation(async (url) =>
          String(url).endsWith("latest.json")
            ? Response.json({ version: "0.1.22", generation: 1 })
            : new Response("# official installer fixture"),
        );
      const run = vi.fn(async () => f.writeHc());
      const signal = new AbortController().signal;
      const first = new HcHostRuntime(undefined, signal, f.host, fetch, run);
      const second = new HcHostRuntime(undefined, signal, f.host, fetch, run);
      await expect(Promise.all([first.prepare(), first.prepare(), second.prepare()])).resolves.toMatchObject([
        { version: "0.1.22" },
        { version: "0.1.22" },
        { version: "0.1.22" },
      ]);
      expect(run).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      await f.dispose();
    }
  },
);

test.skipIf(process.platform !== "linux")(
  "cancellation releases preparation, and newer release metadata does not run an installer",
  async () => {
    const f = await fixture();
    try {
      const signal = new AbortController().signal;
      const remote = vi.fn<typeof fetch>().mockImplementation(
        async (_url, options) =>
          new Promise<Response>((_resolve, reject) => {
            options?.signal?.addEventListener("abort", () => reject(options.signal?.reason), { once: true });
          }),
      );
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
  },
);

test("daemon negotiation diagnoses generation separately from the installed binary", async () => {
  const runtime = new HcHostRuntime(undefined, new AbortController().signal);
  await expect(runtime.handshake({ call: async () => ({ generation: 2 }) } as never)).rejects.toThrow("协议过新");
  await expect(runtime.handshake({ call: async () => ({ generation: 0 }) } as never)).rejects.toThrow("协议过旧");
  expect(runtime.phase).toBe("failed");
});

test.skipIf(process.platform !== "linux")(
  "a package manager's hc is left intact and an official update targets the selected Core",
  async () => {
    const f = await fixture();
    try {
      const shims = path.join(f.host.home, ".local", "share", "mise", "shims");
      await mkdir(shims, { recursive: true });
      await f.writeHc(shims);
      const run = vi.fn(async () => f.writeHc(f.bin, "hc 0.1.23"));
      const download = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
      const life = new AbortController().signal;
      const managed = new HcHostRuntime(
        undefined,
        life,
        { ...f.host, env: { ...f.host.env, PATH: shims } },
        download,
        run,
      );
      const privateEnv = { HC_SESSION: "fixture-private", HC_SOCKET: path.join(f.host.home, "fixture.sock") };
      const core = new HerdrCore({
        bin: path.join(f.bin, "hc"),
        vaultId: "fixture-vault",
        machineId: "fixture-machine",
        runtimeDir: f.host.home,
        borrowedEndpoint: privateEnv.HC_SOCKET,
        session: privateEnv.HC_SESSION,
      });
      await expect(managed.update(core)).rejects.toThrow("mise");
      expect(run).not.toHaveBeenCalled();
      await f.writeHc();
      const official = new HcHostRuntime(undefined, life, f.host, download, run);
      await expect(official.update(core)).resolves.toMatchObject({ version: "0.1.23" });
      expect(run).toHaveBeenCalledExactlyOnceWith(
        path.join(f.bin, "hc"),
        ["update", "--json"],
        expect.objectContaining(privateEnv),
        expect.any(AbortSignal),
      );
      expect(download).not.toHaveBeenCalled();
    } finally {
      await f.dispose();
    }
  },
);

test.runIf(process.platform === "linux" && process.env["HUHU_TEST_OFFICIAL_HC_INSTALL"] === "1")(
  "official Linux installation in isolated HOME joins two first-use requests",
  async () => {
    const f = await fixture();
    try {
      const { home } = f.host;
      const env = {
        PATH: "/usr/bin:/bin",
        SHELL: "/nonexistent",
        HOME: home,
        HC_INSTALL_DIR: f.bin,
        XDG_CONFIG_HOME: path.join(home, "config"),
        XDG_STATE_HOME: path.join(home, "state"),
      };
      const lifetime = new AbortController().signal;
      const first = new HcHostRuntime(undefined, lifetime, { ...f.host, env });
      const second = new HcHostRuntime(undefined, lifetime, { ...f.host, env });
      const started = performance.now();
      const binaries = await Promise.all([first.prepare(), second.prepare()]);
      console.info("official-hc-install", {
        versions: binaries.map(({ version }) => version),
        elapsedMs: Math.round(performance.now() - started),
      });
      expect(binaries[0]).toEqual(binaries[1]);
      expect(binaries[0]?.path.startsWith(home)).toBe(true);
    } finally {
      await f.dispose();
    }
  },
  120_000,
);

test.skipIf(process.platform !== "linux")(
  "update waits for a different preparation intent and runs the official command once",
  async () => {
    const f = await fixture();
    try {
      let finishInstall: () => void = () => undefined;
      const blocked = new Promise<void>((resolve) => {
        finishInstall = resolve;
      });
      const fetch = vi
        .fn<typeof globalThis.fetch>()
        .mockImplementation(async (url) =>
          String(url).endsWith("latest.json")
            ? Response.json({ version: "0.1.22", generation: 1 })
            : new Response("# official installer fixture"),
        );
      const run = vi.fn(async (_program: string, args: string[]) => {
        if (args[0] === "update") await f.writeHc(f.bin, "hc 0.1.23");
        else {
          await blocked;
          await f.writeHc();
        }
      });
      const runtime = new HcHostRuntime(undefined, new AbortController().signal, f.host, fetch, run);
      const core = new HerdrCore({
        bin: path.join(f.bin, "hc"),
        vaultId: "fixture-vault",
        machineId: "fixture-machine",
        runtimeDir: f.host.home,
      });
      const preparing = runtime.prepare();
      await expect.poll(() => runtime.phase).toBe("install");
      const updates = [runtime.update(core), runtime.update(core)];
      expect(run).toHaveBeenCalledTimes(1);
      finishInstall();
      expect(await preparing).toMatchObject({ version: "0.1.22" });
      await expect(Promise.all(updates)).resolves.toMatchObject([{ version: "0.1.23" }, { version: "0.1.23" }]);
      expect(run.mock.calls.filter(([, args]) => args[0] === "update")).toHaveLength(1);
      expect(run.mock.calls.at(-1)?.[1]).toEqual(["update", "--json"]);
    } finally {
      await f.dispose();
    }
  },
);
