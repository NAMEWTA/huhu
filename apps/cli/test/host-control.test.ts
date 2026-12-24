import { fixtureEntry, writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { GatewayTokens, PublicHostConfigService, TokenTable } from "@huhu/kernel";
import {
  engineEndpointPath,
  engineHostControl,
  endpointRootBinding,
  Vault,
  type EngineEndpointRecord,
} from "@huhu/vault";
import { expect, test } from "vitest";
import { startLocalControl } from "../../engine/src/local-control.js";
import { run } from "../src/main.js";

test.skipIf(!process.getuid)("本机 CLI 在同一写者管理真实监听、签发与撤销两种 Key", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "huhu-cli-control-"));
  const root = path.join(directory, "vault");
  const assets = path.join(directory, "web");
  mkdirSync(root);
  mkdirSync(assets);
  writeWebFixture(assets, fixtureEntry("Workbench"));
  const vault = await Vault.open(root, { create: true });
  const host = new PublicHostConfigService(vault, {
    assetRoot: assets,
    handler: (_req, res) => res.writeHead(404).end(),
  });
  const table = new TokenTable();
  const keys = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), table);
  const record: EngineEndpointRecord = {
    pid: process.pid,
    port: 31234,
    vaultId: vault.id,
    rootBinding: endpointRootBinding(root),
    instance: randomUUID(),
    cliToken: randomUUID(),
    startedAt: new Date().toISOString(),
    mode: "resident",
  };
  let close: (() => Promise<void>) | undefined;
  async function command(...args: string[]) {
    const output: string[] = [];
    const diagnostic: string[] = [];
    const code = await run([...args, "--vault", root, "--json"], {
      out: (line) => output.push(line),
      err: (line) => diagnostic.push(line),
    });
    return { code, value: JSON.parse(output[0] ?? "null"), diagnostic: diagnostic.join("\n") };
  }
  try {
    await host.start("optional");
    mkdirSync(vault.runtimeDir, { recursive: true, mode: 0o700 });
    writeFileSync(engineEndpointPath(root), JSON.stringify(record), { mode: 0o600 });
    close = await startLocalControl(
      record,
      randomUUID(),
      () => {},
      async () => {},
      { keys, host },
    );
    expect(await command("host", "status")).toMatchObject({ code: 0, value: { state: "stopped", requested: null } });
    const bound = await command("host", "configure", "--listen", "127.0.0.1:0");
    expect(bound).toMatchObject({ code: 0, value: { state: "running", bind: "127.0.0.1", requested: { port: 0 } } });
    const current = await command("host", "status");
    expect(current.value.generation).toBe(bound.value.generation);
    const origin = `http://127.0.0.1:${bound.value.port}`;
    const web = await command("access", "create", "--name", "phone", "--purpose", "web");
    const tool = await command("access", "create", "--name", "scripts", "--purpose", "tool");
    expect(web.value.url).toBe(`${origin}/#key=${web.value.token}`);
    expect(keys.authenticateKey(web.value.token)?.id).toBe(web.value.id);
    expect(tool.value).not.toHaveProperty("url");
    expect(keys.authenticateKey(tool.value.token)).toBeNull();
    const listed = await command("access", "list");
    expect(listed.value.map((entry: { purpose: string }) => entry.purpose)).toEqual(["web", "tool"]);
    expect(JSON.stringify(listed)).not.toContain(web.value.token);
    expect(JSON.stringify(current)).not.toContain(record.cliToken);
    const other = engineHostControl({ ...record, instance: randomUUID() });
    await expect(other.revoke(web.value.id)).rejects.toThrow();
    await expect(engineHostControl({ ...record, cliToken: randomUUID() }).list()).rejects.toThrow();
    expect(keys.list()).toHaveLength(2);
    expect((await fetch(origin + "/access/keys")).status).toBe(404);
    expect(await command("access", "revoke", web.value.id)).toMatchObject({ code: 0, value: { revoked: true } });
    expect(keys.authenticateKey(web.value.token)).toBeNull();
    expect(await command("host", "configure", "--disable")).toMatchObject({
      code: 0,
      value: { state: "stopped", reason: "disabled" },
    });
  } finally {
    await close?.();
    await host.close();
    await vault.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
