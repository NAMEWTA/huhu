import type { ElectronApplication } from "@playwright/test";
import { closeSync, fstatSync, lstatSync, openSync, readFileSync, realpathSync } from "node:fs";
import { createConnection } from "node:net";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { HerdrClient } from "../../../packages/herdr-client/src/client.js";
import { HerdrCore } from "../../../packages/herdr-client/src/herdr-core.js";
import { machineId, VaultJsonSchema } from "../../../packages/vault/src/vault-metadata.js";
import { fixtureProcessRunning } from "../../../plugins/homecli/test/fixtures/core-cli.js";
import { call } from "../knowledge/session-slow-bridge.js";
import { coreSockets } from "./core-cleanup.js";

function unverified(): never {
  throw new Error("截图夹具的私有 Core 身份或空闲状态未核验，保留现场");
}

// Only probe the exact derived pipe. In particular, a busy pipe is not proof of absence.
async function assertAbsent(endpoint: string) {
  if (process.platform !== "win32") {
    if (coreSockets(endpoint).length) unverified();
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const socket = createConnection(endpoint);
    function failed() {
      socket.destroy();
      reject(new Error("截图夹具无法确认私有管道空闲"));
    }
    socket.once("connect", failed);
    socket.setTimeout(1000, failed);
    socket.once("error", (error: NodeJS.ErrnoException) => {
      socket.destroy();
      if (error.code === "ENOENT") resolve();
      else failed();
    });
  });
}

interface Status {
  pid: number;
  core: { id: string };
  holders: unknown[];
  holder?: unknown;
  live?: number;
  finished?: number;
}

/** Only the fresh screenshot Vault. Keep one connection through normal app close.
 * No HC CLI, process discovery, re-attachment or stop on an unbound endpoint. */
export async function reserveScreenshotCore(vault: string, runtime: string | undefined, verifyRoot: () => void) {
  const machine = machineId();
  if (!/^[a-f0-9]{12}$/u.test(machine) || process.platform === "linux") unverified();
  const metadata = path.join(vault, ".huhu");
  const runtimeDir = path.join(metadata, "runtime", machine, "herdr");
  const identities = new Map<string, { dev: bigint; ino: bigint }>();
  function bind(file: string, kind: "file" | "directory" | "socket") {
    const stat = lstatSync(file, { bigint: true });
    const prior = identities.get(file);
    if (
      stat.ino <= 0n ||
      stat.isSymbolicLink() ||
      realpathSync.native(file) !== file ||
      (prior && (prior.dev !== stat.dev || prior.ino !== stat.ino)) ||
      (kind === "directory" && !stat.isDirectory()) ||
      (kind === "file" && (!stat.isFile() || stat.nlink !== 1n)) ||
      (kind === "socket" && (!stat.isSocket() || Number(stat.uid) !== process.getuid?.()))
    )
      unverified();
    identities.set(file, stat);
    return stat;
  }
  function read(file: string) {
    const expected = bind(file, "file");
    const fd = openSync(file, "r");
    try {
      const actual = fstatSync(fd, { bigint: true });
      if (actual.dev !== expected.dev || actual.ino !== expected.ino || actual.nlink !== 1n) unverified();
      return JSON.parse(readFileSync(fd, "utf8"));
    } finally {
      closeSync(fd);
    }
  }
  function vaultId() {
    verifyRoot();
    bind(metadata, "directory");
    return VaultJsonSchema.parse(read(path.join(metadata, "vault.json"))).id;
  }
  const id = vaultId();
  if (!/^vault-[a-z0-9]{12}$/u.test(id) || lstatSync(path.join(metadata, "runtime"), { throwIfNoEntry: false }))
    unverified();
  const core = new HerdrCore({ bin: "hc", vaultId: id, machineId: machine, runtimeDir, isolated: true });
  const endpoint = runtime ? path.join(runtime, path.basename(core.endpoint)) : core.endpoint;
  await assertAbsent(endpoint);

  function localId() {
    if (vaultId() !== id) unverified();
    let current = metadata;
    for (const part of ["runtime", machine, "herdr", "state", "herdr-core", "huhu"]) {
      current = path.join(current, part);
      if (!lstatSync(current, { throwIfNoEntry: false })) {
        if (identities.has(current) || identities.has(runtimeDir)) unverified();
        return null;
      }
      bind(current, "directory");
    }
    const record = read(path.join(current, "core.json"));
    if (
      typeof record?.id !== "string" ||
      !record.id ||
      typeof record.name !== "string" ||
      typeof record.machine_id !== "string"
    )
      unverified();
    return record.id as string;
  }

  let closed = false;
  const client = new HerdrClient({
    endpoint,
    onClose() {
      closed = true;
    },
  });
  let owned: { pid: number; id: string } | null | undefined;
  async function status(expected: string, deadline: AbortSignal) {
    const state = await client.call<Status>("server.status", {}, deadline);
    if (
      state.core?.id !== expected ||
      !Number.isSafeInteger(state.pid) ||
      state.pid <= 0 ||
      state.pid === process.pid ||
      !Array.isArray(state.holders) ||
      state.holders.length ||
      state.holder != null ||
      (state.live !== undefined && state.live !== 0) ||
      (state.finished !== undefined && state.finished !== 0)
    )
      unverified();
    return state.pid;
  }
  return {
    async capture(app: ElectronApplication) {
      const current = localId();
      if (!current) {
        await assertAbsent(endpoint);
        owned = null;
        return;
      }
      const isolated = await app.evaluate(
        (_, root) => process.env["HUHU_VAULT"] === root && process.env["HUHU_HOMECLI_ISOLATED_CORE"] === "1",
        vault,
      );
      if (!isolated) unverified();
      const page = app.windows()[0];
      if (!page || (await page.evaluate(async () => (await window.huhuHost?.engine())?.vaultId)) !== id) unverified();
      const host = await call<{ ownership: string; daemon: { version: string } | null }>(
        page,
        "homecli.runtime.status",
        {},
        undefined,
        5000,
      );
      if (host.ownership !== "owned" || !host.daemon?.version) unverified();
      if (runtime) bind(endpoint, "socket");
      const deadline = AbortSignal.timeout(8_000);
      await client.connect(deadline);
      const pid = await status(current, deadline);
      if (localId() !== current || closed) unverified();
      owned = { pid, id: current };
    },
    async finish() {
      if (owned === undefined || localId() !== (owned?.id ?? null)) unverified();
      if (!owned) return assertAbsent(endpoint);
      const deadline = AbortSignal.timeout(8_000);
      if (!closed) {
        const { terminals } = await client.call<{ terminals: unknown[] }>("terminal.list", { all: true }, deadline);
        if (!Array.isArray(terminals) || terminals.length) unverified();
        if ((await status(owned.id, deadline)) !== owned.pid || localId() !== owned.id) unverified();
        if (runtime) bind(endpoint, "socket");
        const result = await client.call<{ stopped: boolean }>("server.stop", {}, deadline);
        if (result.stopped !== true) throw new Error("截图夹具 Core 未确认关闭");
        client.close();
      }
      while (!closed || fixtureProcessRunning(owned.pid)) await delay(50, undefined, { signal: deadline });
      if (localId() !== owned.id) unverified();
      await assertAbsent(endpoint);
    },
    release: () => client.close(),
  };
}
