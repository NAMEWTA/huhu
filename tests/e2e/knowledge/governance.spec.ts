import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { createHash, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { chromium, expect, test, type BrowserContext } from "@playwright/test";
import type { CapabilityResult } from "../../../packages/contracts/src/index.js";
import { OperationLog, VaultFiles } from "../../../packages/vault/src/index.js";
import { knowledgeAccessResourceStep } from "../../../plugins/notes/src/engine/knowledge/access.js";
import { KnowledgeWriter } from "../../../plugins/notes/src/engine/knowledge/publication.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call } from "./session-slow-bridge.js";

const scopeA = { scopeId: "scope-examplea", projectId: "atlas" };
const scopeB = { scopeId: "scope-exampleb", projectId: "boreal" };
const resources = { "knowledge.scopes": [scopeA.scopeId, scopeB.scopeId] };
const atlas = "Projects/Atlas.md";
const boreal = "Projects/Boreal.md";
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

async function webCall(
  context: BrowserContext,
  origin: string,
  capability: string,
  input: object,
): Promise<CapabilityResult<unknown>> {
  const response = await context.request.post(origin + "/api/v1/call", {
    headers: { origin },
    data: { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
  });
  expect(response.ok()).toBe(true);
  return response.json();
}

test("M03 Desktop、网页访问密钥、CLI 和 MCP 共用授权与撤回", async () => {
  test.setTimeout(60_000);
  const seed = mkdtempSync(path.join(tmpdir(), "huhu-m03-seed-"));
  mkdirSync(path.join(seed, ".huhu"), { recursive: true });
  mkdirSync(path.join(seed, "Projects"));
  const records = [
    { id: "note-examplea", path: atlas, scope: scopeA, revision: "r1", text: "M03AtlasCanary" },
    { id: "note-exampleb", path: boreal, scope: scopeB, revision: "r1", text: "M03BorealCanary" },
  ];
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    for (const item of records) writeFileSync(path.join(seed, item.path), item.text);
    const files = new VaultFiles(seed);
    const writer = new KnowledgeWriter(files, new OperationLog(files, path.join(seed, ".huhu", "operations")));
    const snapshot = writer.snapshot();
    await writer.commit({
      expectedCommitSeq: 0,
      intentKey: "m03-seed",
      fingerprint: digest("m03 seed"),
      writes: records.map(({ text, ...record }) =>
        knowledgeAccessResourceStep(
          {
            ...record,
            contentHash: digest(text),
            purposes: ["recall"],
            state: "admitted",
          },
          snapshot,
        ),
      ),
    });
    desktop = await openApp(
      {},
      withPluginChoices({ mcp: true }, (root) => cpSync(seed, root, { recursive: true })),
    );
    const { page } = desktop;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const owner = await call<{ text: string }>(page, "notes.read", { path: boreal });
    expect(owner.text).toBe("M03BorealCanary");
    const listener = await startLocalHost(page);
    const accessA = await createWebAccess(page, listener, "Atlas 知识治理");
    const accessB = await createWebAccess(page, listener, "Boreal 知识治理");
    expect(accessA.id).not.toBe(accessB.id);
    browser = await chromium.launch();
    const a = await browser.newContext();
    const b = await browser.newContext();
    const webA = await a.newPage();
    const webB = await b.newPage();
    const origin = accessA.origin;
    await Promise.all([connectWebWorkbench(webA, accessA.link), connectWebWorkbench(webB, accessB.link)]);
    await expect(webA.getByTestId("home-dashboard")).toBeVisible();
    await expect(webB.getByTestId("home-dashboard")).toBeVisible();
    const grantA = { subject: accessA.id, scope: scopeA, purposes: ["recall"] };
    const grantB = { subject: accessB.id, scope: scopeB, purposes: ["recall"] };
    const credential = await call<{ token: string; id: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "M03 fixture",
    });
    await call(page, "gateway.mcp.update", { enabled: true });
    await call(page, "gateway.update", { capability: "vault.readFile", exposed: true });
    const mcpUrl = await page.evaluate(async () => {
      const endpoint = await window.huhuHost?.engine();
      if (!endpoint) throw new Error("桌面引擎未连接");
      return endpoint.baseUrl + "/mcp";
    });
    const session = await openMcpSession(mcpUrl, credential.token);
    const mcpRead = async () => {
      const response = await mcpRequest(
        mcpUrl,
        credential.token,
        mcpRpc("tools/call", { name: "vault_readFile", arguments: { path: atlas } }),
        session,
      );
      expect(response.ok).toBe(true);
      return (await response.json()).result as {
        isError?: boolean;
        structuredContent?: { data: { text: string } };
        content?: { text: string }[];
      };
    };
    const cliRead = async () => {
      const script = path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
      const args = [
        script,
        "call",
        "vault.readFile",
        "--vault",
        desktop!.vault,
        "--json",
        "--input-json",
        JSON.stringify({ path: atlas }),
      ];
      const { stdout } = await promisify(execFile)(process.execPath, args).catch((error: { stdout?: string }) => {
        if (!error.stdout) throw error;
        return { stdout: error.stdout };
      });
      return JSON.parse(stdout) as CapabilityResult<unknown>;
    };
    const initial = await call<{ revision: string }>(page, "knowledge.policy.read", {});
    const policy = await call<{ revision: string }>(page, "knowledge.policy.update", {
      expectedRevision: initial.revision,
      grants: [
        grantA,
        grantB,
        { subject: "cli", scope: scopeA, purposes: ["recall"] },
        { subject: `mcp:${credential.id}`, scope: scopeA, purposes: ["recall"] },
      ],
    });
    const preview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
      resources,
    });
    await call(page, "gateway.policy.update", {
      resources,
      expectedRevision: preview.revision,
      catalogRevision: preview.catalogRevision,
    });
    const hidden = await webCall(a, origin, "notes.read", { path: "Projects/never-existed.md" });
    expect(await webCall(a, origin, "notes.read", { path: boreal })).toEqual(hidden);
    expect(await webCall(b, origin, "notes.read", { path: atlas })).toEqual(hidden);
    expect(await webCall(a, origin, "vault.list", { dir: "Projects" })).toMatchObject({
      ok: true,
      data: { total: 1, entries: [{ path: atlas }] },
    });
    expect(await webCall(b, origin, "vault.list", { dir: "Projects" })).toMatchObject({
      ok: true,
      data: { total: 1, entries: [{ path: boreal }] },
    });
    expect(await webCall(a, origin, "vault.readRange", { path: atlas, offset: 0, length: 31 })).toMatchObject({
      ok: true,
    });
    expect(await cliRead()).toMatchObject({ ok: true, data: { text: "M03AtlasCanary" } });
    expect(await mcpRead()).toMatchObject({ structuredContent: { data: { text: "M03AtlasCanary" } } });

    // Capture the actual browser event frames to verify same-session policy invalidation.
    const ready = webA
      .waitForEvent("websocket", { predicate: (socket) => new URL(socket.url()).pathname === "/ws/events" })
      .then(async (socket) => {
        await socket.waitForEvent("framereceived", {
          predicate: (frame) => JSON.parse(String(frame.payload)).type === "hello",
        });
        return socket;
      });
    const [stream] = await Promise.all([ready, webA.reload()]);
    const reset = stream.waitForEvent("framereceived", {
      predicate: (frame) => JSON.parse(String(frame.payload)).type === "resync",
    });
    await call(page, "knowledge.policy.update", { expectedRevision: policy.revision, grants: [grantB] });
    await reset;
    expect(await webCall(a, origin, "notes.read", { path: atlas })).toEqual(hidden);
    expect(await cliRead()).toEqual(hidden);
    const mcpDenied = await mcpRead();
    expect(mcpDenied.isError).toBe(true);
    expect(JSON.parse(mcpDenied.content![0]!.text)).toMatchObject({ code: "NOT_FOUND" });
    expect(await webCall(b, origin, "vault.readFile", { path: boreal })).toMatchObject({
      ok: true,
      data: { text: "M03BorealCanary" },
    });
    await webA.reload();
    expect(await webCall(a, origin, "vault.list", { dir: "Projects" })).toMatchObject({
      ok: true,
      data: { total: 0, entries: [] },
    });
  } finally {
    await browser?.close();
    await desktop?.close();
    rmSync(seed, { recursive: true, force: true });
  }
});
