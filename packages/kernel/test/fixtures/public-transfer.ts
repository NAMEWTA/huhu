import { fixtureEntry, writeWebFixture } from "./web-assets.js";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { endpointRootBinding, Vault } from "@huhu/vault";
import { onTestFinished } from "vitest";
import { GatewayTokens } from "../../src/gateway-tokens.js";
import { PublicHostConfigService } from "../../src/server/public-host-config.js";
import { createPublicHostHttpHandler } from "../../src/server/public-host-http.js";
import { createPublicWebSessionHttp } from "../../src/server/public-web-session-http.js";
import { TokenTable } from "../../src/server/tokens.js";
import { TransferHandles } from "../../src/server/transfer-handles.js";
import { createTransferHttpHandler } from "../../src/server/transfer-http.js";
import { WebSessions, type WebSessionGeneration } from "../../src/server/web-sessions.js";

export async function publicTransferFixture(ttlMs?: number) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-public-transfer-"));
  const assetRoot = path.join(root, "web");
  const stagingRoot = path.join(root, "staging");
  const vaultRoot = path.join(root, "vault");
  for (const directory of [assetRoot, stagingRoot, vaultRoot]) mkdirSync(directory);
  writeWebFixture(assetRoot, fixtureEntry("Transfer fixture"));
  const vault = await Vault.open(vaultRoot, { create: true });
  const vaultInstance = JSON.stringify([vault.id, endpointRootBinding(vault.root)]);
  const handles = new TransferHandles(vaultInstance, ttlMs);
  const keys = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), new TokenTable());
  const accessKey = keys.create({ name: "Transfer fixture", purpose: "web" });
  const sessions = new WebSessions({
    vaultId: vault.id,
    vaultInstance,
    authenticateKey: (bearer) => keys.authenticateKey(bearer),
    policy: {
      ttlMs: 30 * 60_000,
      maxSessionsPerKey: 4,
      maxSessions: 8,
      failuresPerAddress: { attempts: 10, windowMs: 10_000 },
      failuresGlobal: { attempts: 10, windowMs: 10_000 },
    },
  });
  let current: WebSessionGeneration | undefined;
  const webSessions = createPublicWebSessionHttp({
    vaultInstance,
    generation: (id) => (current?.generation === id ? current : undefined),
    dispatcher: { discover: () => [] },
    hostVersion: "fixture-host",
    webVersion: "fixture-web",
  });
  const handler = createPublicHostHttpHandler({
    assetRoot,
    hostStatus: () => service.status(),
    enginePhase: () => "ready",
    webSessions,
    handlers: { transfer: createTransferHttpHandler({ handles, webSessions, stagingRoot }) },
  });
  const service = new PublicHostConfigService(vault, {
    assetRoot,
    handler,
    onBound(_server, generation) {
      const running = sessions.openGeneration(generation);
      current = running;
      return () => {
        running.close();
        current = undefined;
      };
    },
  });
  onTestFinished(async () => {
    try {
      await service.close();
    } finally {
      sessions.close();
      await vault.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
  const running = await service.start("required", { enabled: true, bind: "127.0.0.1", port: 0 });
  if (running.state !== "running") throw new Error("Transfer fixture failed to bind");
  const origin = `http://127.0.0.1:${running.port}`;
  const request = (pathname: string, init?: RequestInit) =>
    fetch(origin + pathname, { signal: AbortSignal.timeout(15_000), ...init });
  const login = async () => {
    const res = await request("/api/v1/session", {
      method: "POST",
      headers: { origin, authorization: `Bearer ${accessKey.token}` },
    });
    const cookie = res.headers.get("set-cookie")?.split(";", 1)[0];
    const admitted = webSessions.authenticate(cookie, { origin, via: "direct", generation: running.generation });
    if (res.status !== 204 || !cookie || !admitted) throw new Error("Transfer fixture failed to log in");
    const principal = current?.principal(admitted.caller, admitted.subject);
    if (principal !== admitted)
      throw new Error("Domain authorization and HTTP authentication must use the same live principal");
    return { cookie, principal };
  };
  return { root, vault, stagingRoot, origin, handles, login, request, revokeKey: () => keys.revoke(accessKey.id) };
}
