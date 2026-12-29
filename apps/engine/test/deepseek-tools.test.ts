import { CapabilityResultSchema, errors } from "@huhu/contracts";
import { randomUUID } from "node:crypto";
import { copyFileSync, mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { boot, type RunningEngine } from "../src/boot.js";
import { seedPluginPreferences } from "./fixtures/plugin-preferences.js";

const local = globalThis.fetch;
const read = "tools.deepseek.read";
const configure = "tools.deepseek.configure";
const scope = expect.stringMatching(/^[a-zA-Z0-9_-]{43}$/);
const empty = { revision: null, state: "unconfigured", writable: true, receiptScope: scope };
async function invoke(
  engine: RunningEngine,
  capability: string,
  input: unknown,
  token = engine.rendererToken,
  key = randomUUID(),
  intentKey?: string,
) {
  const response = await local("http://127.0.0.1:" + engine.port + "/api/v1/call", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: key, intentKey }),
  });
  expect(response.status).toBe(200);
  return CapabilityResultSchema.parse(await response.json());
}

async function receipt(engine: RunningEngine, intentKey: string) {
  const query = new URLSearchParams({ capability: configure, intentKey });
  const response = await local("http://127.0.0.1:" + engine.port + "/api/v1/operations?" + query, {
    headers: { authorization: "Bearer " + engine.rendererToken },
  });
  expect(response.status).toBe(200);
  return CapabilityResultSchema.parse(await response.json());
}

test("DeepSeek 凭据随原资料库重开，按原意图核对和清除，旧版本不能调用或覆盖", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-tools-credentials-"));
  using other = mkdtempDisposableSync(path.join(tmpdir(), "huhu-tools-other-"));
  seedPluginPreferences(dir.path, { tools: true });
  let engine = await boot({ vaultPath: dir.path, create: true });
  const apiKey = "fixture-saved-deepseek";
  const change = { expectedRevision: null, key: { action: "replace", value: apiKey } };
  const intent = randomUUID();
  const provider = vi.fn<typeof fetch>();
  try {
    const initial = await invoke(engine, read, {});
    if (!initial.ok) throw new Error(initial.error.message);
    expect(initial.data).toEqual(empty);
    const { receiptScope } = initial.data as { receiptScope: string };
    const vaultId = engine.vault.id;
    expect(await invoke(engine, configure, change)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
    const saved = await invoke(engine, configure, change, engine.rendererToken, intent, intent);
    if (!saved.ok) throw new Error(saved.error.message);
    const status = { revision: expect.any(String), state: "configured", writable: true };
    expect(saved.data).toEqual(status);
    expect(saved.opId).toEqual(expect.any(String));
    expect(JSON.stringify(saved)).not.toContain(apiKey);
    const { revision } = saved.data as { revision: string };
    const ledger = path.join(engine.vault.runtimeDir, "invocation-intents.ndjson");
    expect(readFileSync(ledger, "utf8")).not.toContain(apiKey);
    await engine.shutdown();

    seedPluginPreferences(other.path, { tools: true });
    copyFileSync(path.join(dir.path, ".huhu", "vault.json"), path.join(other.path, ".huhu", "vault.json"));
    engine = await boot({ vaultPath: other.path, create: true });
    expect(engine.vault.id).toBe(vaultId);
    vi.stubGlobal("fetch", provider);
    const web = { credential: { source: "vault", revision }, query: "fixture", count: 1, need_content: false };
    const replica = await invoke(engine, read, {});
    if (!replica.ok) throw new Error(replica.error.message);
    expect(replica.data).toEqual(empty);
    expect((replica.data as { receiptScope: string }).receiptScope).not.toBe(receiptScope);
    expect(await receipt(engine, intent)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await invoke(engine, "tools.webSearch.query", web)).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT" },
    });
    expect(provider).not.toHaveBeenCalled();
    await engine.shutdown();

    engine = await boot({ vaultPath: dir.path });
    expect(await invoke(engine, read, {})).toEqual({ ok: true, data: { ...status, revision, receiptScope } });
    expect(await receipt(engine, intent)).toMatchObject({
      ok: true,
      data: { operationId: saved.opId, state: "completed", capability: configure, result: saved },
    });
    expect(await invoke(engine, configure, change, engine.rendererToken, intent, intent)).toEqual(saved);
    const clear = { expectedRevision: revision, key: { action: "clear" } };
    expect(await invoke(engine, configure, clear, engine.rendererToken, intent, intent)).toMatchObject({
      ok: false,
      error: { code: "IDEMPOTENCY_MISMATCH" },
    });
    const save = (input: unknown) => {
      const key = randomUUID();
      return invoke(engine, configure, input, engine.rendererToken, key, key);
    };
    const stale = randomUUID();
    expect(await invoke(engine, configure, change, engine.rendererToken, stale, stale)).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT" },
    });
    expect(await receipt(engine, stale)).toMatchObject({
      ok: true,
      data: { capability: configure, state: "failed", result: { ok: false, error: { code: "VERSION_CONFLICT" } } },
    });

    function revoked() {
      let authorized = true;
      return {
        signal: new AbortController().signal,
        caller: "desktop",
        requestId: randomUUID(),
        intentKey: randomUUID(),
        assertCapabilityCurrent() {
          if (!authorized) throw errors.permissionDenied("tools");
          authorized = false;
        },
      };
    }
    const denied = { code: "PERMISSION_DENIED" };
    await expect(engine.registry.get(configure)!.handler(revoked(), clear)).rejects.toMatchObject(denied);
    expect(await invoke(engine, read, {})).toEqual({ ok: true, data: { ...status, revision, receiptScope } });
    await expect(engine.registry.get("tools.webSearch.query")!.handler(revoked(), web)).rejects.toMatchObject(denied);
    expect(provider).not.toHaveBeenCalled();

    provider.mockResolvedValueOnce(Response.json({ type: "text", results: [] }));
    expect(await invoke(engine, "tools.webSearch.query", web)).toMatchObject({ ok: true });
    expect(provider.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: "Bearer " + apiKey });
    provider.mockResolvedValueOnce(Response.json({ error: { message: apiKey } }, { status: 401 }));
    const failure = await invoke(engine, "tools.webSearch.query", web);
    expect(failure).toMatchObject({ ok: false, error: { message: expect.stringContaining("API Key") } });
    expect(JSON.stringify(failure)).not.toContain(apiKey);
    const uploadId = randomUUID();
    const input = {
      uploadId,
      fileName: "文档.pdf",
      credential: web.credential,
      purpose: "text_recognition",
      size: 1,
    };
    const stage = { uploadId, offset: 0, data: "YQ==" };
    expect(await invoke(engine, "tools.ocr.stage", stage)).toMatchObject({ ok: true });
    provider.mockResolvedValueOnce(
      Response.json({
        id: "ocr-test",
        object: "ocr.result",
        purpose: input.purpose,
        page_count: 1,
        pages: [{ index: 0, text: "示例", finish_reason: "stop" }],
      }),
    );
    expect(await invoke(engine, "tools.ocr.recognize", input)).toMatchObject({ ok: true });
    expect(provider.mock.calls[2]?.[1]?.headers).toMatchObject({ Authorization: "Bearer " + apiKey });
    const cleared = await save(clear);
    if (!cleared.ok) throw new Error(cleared.error.message);
    expect(cleared.data).toEqual({ revision: expect.any(String), state: "unconfigured", writable: true });
    expect(await invoke(engine, configure, change, engine.rendererToken, intent, intent)).toEqual(saved);
    expect(await invoke(engine, read, {})).toEqual({ ok: true, data: { ...(cleared.data as object), receiptScope } });
    expect(await invoke(engine, "tools.webSearch.query", web)).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT" },
    });
    expect(provider).toHaveBeenCalledTimes(3);
    expect(await invoke(engine, "plugins.setEnabled", { id: "tools", enabled: false })).toMatchObject({ ok: true });
    const refused = randomUUID();
    const rejection = await invoke(
      engine,
      configure,
      { expectedRevision: revision, key: { action: "clear" } },
      engine.rendererToken,
      refused,
      refused,
    );
    expect(rejection).toMatchObject({ ok: false, error: { code: "PLUGIN_DISABLED" } });
    expect(await invoke(engine, "plugins.setEnabled", { id: "tools", enabled: true })).toMatchObject({ ok: true });
    expect(await receipt(engine, intent)).toMatchObject({
      ok: true,
      data: { operationId: saved.opId, state: "completed" },
    });
    expect(await receipt(engine, refused)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  } finally {
    vi.unstubAllGlobals();
    await engine.shutdown();
  }
}, 30_000);

test("更换密钥会中止旧版本请求，手输密钥仅用于本次请求", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-tools-replace-"));
  seedPluginPreferences(dir.path, { tools: true });
  const engine = await boot({ vaultPath: dir.path, create: true });
  async function replace(expectedRevision: string | null, value: string) {
    const key = randomUUID();
    const edit = { expectedRevision, key: { action: "replace", value } };
    const saved = await invoke(engine, configure, edit, engine.rendererToken, key, key);
    if (!saved.ok) throw new Error(saved.error.message);
    return (saved.data as { revision: string }).revision;
  }
  const query = (credential: unknown) =>
    invoke(engine, "tools.webSearch.query", { credential, query: "fixture", count: 1, need_content: false });
  const provider = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", provider);
  try {
    const original = { source: "vault", revision: await replace(null, "fixture-first") };
    const result = () => Response.json({ type: "text", results: [] });
    let revision: string | undefined;
    provider.mockImplementationOnce(async () => {
      revision = await replace(original.revision, "fixture-second");
      return result();
    });
    expect(await query(original)).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
    expect(provider.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(await query(original)).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
    expect(provider).toHaveBeenCalledOnce();
    provider.mockResolvedValueOnce(result()).mockResolvedValueOnce(result());
    expect(await query({ source: "input", apiKey: "fixture-once" })).toMatchObject({ ok: true });
    expect(provider.mock.calls[1]?.[1]?.headers).toMatchObject({ Authorization: "Bearer fixture-once" });
    expect(await invoke(engine, read, {})).toEqual({
      ok: true,
      data: { revision, state: "configured", writable: true, receiptScope: scope },
    });
    expect(await query({ source: "vault", revision })).toMatchObject({ ok: true });
    expect(provider.mock.calls[2]?.[1]?.headers).toMatchObject({ Authorization: "Bearer fixture-second" });
    expect(provider).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
    await engine.shutdown();
  }
}, 30_000);

test("工具仅供工作台使用，转发分页 OCR 和网页搜索请求，拦截重复执行", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-tools-"));
  const root = dir.path;
  const apiKey = "fixture-key";
  let engine: RunningEngine | undefined;
  const credential = { source: "input", apiKey };
  const web = { credential, query: 'site:example.test "原始单据" after:2025', count: 3, need_content: true };
  const purpose = "rich_layout_recognition";
  const document = {
    id: "ocr-document",
    object: "ocr.result",
    purpose,
    page_count: 2,
    pages: [
      { index: 0, text: "<｜ref｜>标题", finish_reason: "stop" },
      { index: 1, text: "正文", finish_reason: "length" },
    ],
  };
  const provider = vi.fn<typeof fetch>();
  try {
    seedPluginPreferences(root, { tools: true });
    engine = await boot({ vaultPath: root, create: true });
    vi.stubGlobal("fetch", provider);
    const names = [
      read,
      configure,
      "tools.ocr.stage",
      "tools.ocr.discard",
      "tools.ocr.recognize",
      "tools.webSearch.query",
    ];
    for (const name of names) {
      expect(await invoke(engine, "gateway.update", { capability: name, exposed: true })).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
      expect(await invoke(engine, name, {}, engine.cliToken)).toMatchObject({
        ok: false,
        error: { code: "CAPABILITY_NOT_EXPOSED" },
      });
    }
    expect(await invoke(engine, "tools.webSearch.query", { ...web, count: 51 })).toMatchObject({ ok: false });
    expect(provider).not.toHaveBeenCalled();
    const uploadId = randomUUID();
    const input = { uploadId, fileName: "文档.pdf", credential, purpose, size: 4 };
    expect(await invoke(engine, "tools.ocr.stage", { uploadId, offset: 0, data: "dGVzdA==" })).toEqual({
      ok: true,
      data: { received: 4 },
    });
    expect(provider).not.toHaveBeenCalled();
    provider.mockResolvedValueOnce(new Response("\n\n" + JSON.stringify(document)));
    expect(await invoke(engine, "tools.ocr.recognize", input)).toEqual({ ok: true, data: document });
    const [url, init] = provider.mock.calls[0]!;
    expect(url).toBe("https://api.deepseek.com/v1/tools/ocr");
    expect(init).toMatchObject({ redirect: "error", method: "POST", headers: { Authorization: "Bearer " + apiKey } });
    const form = init?.body as FormData;
    expect([...form.keys()]).toEqual(["purpose", "file"]);
    expect(form.get("purpose")).toBe(purpose);
    const file = form.get("file") as File;
    expect(file.name).toBe(input.fileName);
    expect(await file.text()).toBe("test");
    expect(await invoke(engine, "tools.ocr.recognize", input)).toMatchObject({ ok: false });
    provider.mockResolvedValueOnce(Response.json({ type: "text", results: [] }));
    const intent = randomUUID();
    const query = () => invoke(engine!, "tools.webSearch.query", web, engine!.rendererToken, intent);
    expect(await query()).toEqual({ ok: true, data: { type: "text", results: [] } });
    expect(await query()).toMatchObject({ ok: false });
    const [endpoint, request] = provider.mock.calls[1]!;
    expect(endpoint).toBe("https://api.deepseek.com/v1/tools/search");
    expect(request).toMatchObject({
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    });
    expect(JSON.parse(String(request?.body))).toEqual({ type: "text", query: web.query, count: 3, need_content: true });
    expect(provider).toHaveBeenCalledTimes(2);
    provider.mockResolvedValueOnce(Response.json({ error: { message: apiKey } }, { status: 401 }));
    const failed = await invoke(engine, "tools.webSearch.query", web);
    expect(failed).toMatchObject({
      ok: false,
      error: { retryable: false, message: expect.stringContaining("API Key") },
    });
    expect(JSON.stringify(failed)).not.toContain(apiKey);
    expect(provider).toHaveBeenCalledTimes(3);
    expect(await invoke(engine, read, {})).toEqual({ ok: true, data: empty });
  } finally {
    vi.unstubAllGlobals();
    await engine?.shutdown();
  }
}, 30_000);

test("只读引擎保留手输路径，不能修改或使用库内密钥", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-tools-readonly-"));
  seedPluginPreferences(dir.path, { tools: true });
  let engine = await boot({ vaultPath: dir.path, create: true });
  const provider = vi.fn<typeof fetch>();
  try {
    const id = randomUUID();
    const change = { expectedRevision: null, key: { action: "replace", value: "fixture-readonly" } };
    const saved = await invoke(engine, configure, change, engine.rendererToken, id, id);
    if (!saved.ok) throw new Error(saved.error.message);
    const { revision } = saved.data as { revision: string };
    await engine.shutdown();
    engine = await boot({ vaultPath: dir.path, readOnly: true });
    vi.stubGlobal("fetch", provider);
    expect(await invoke(engine, read, {})).toEqual({
      ok: true,
      data: { revision, state: "temporarily-unavailable", writable: false, receiptScope: scope },
    });
    const rejected = { ok: false, error: { code: "READ_ONLY_VAULT" } };
    const clear = randomUUID();
    expect(
      await invoke(
        engine,
        configure,
        { expectedRevision: revision, key: { action: "clear" } },
        engine.rendererToken,
        clear,
        clear,
      ),
    ).toMatchObject(rejected);
    const web = { query: "fixture", count: 1, need_content: false };
    expect(
      await invoke(engine, "tools.webSearch.query", { ...web, credential: { source: "vault", revision } }),
    ).toMatchObject(rejected);
    expect(provider).not.toHaveBeenCalled();
    provider.mockResolvedValueOnce(Response.json({ type: "text", results: [] }));
    const manual = { source: "input", apiKey: "fixture-input" };
    expect(await invoke(engine, "tools.webSearch.query", { ...web, credential: manual })).toMatchObject({ ok: true });
    expect(provider).toHaveBeenCalledOnce();
    expect(provider.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: "Bearer " + manual.apiKey });
    expect(await invoke(engine, read, {})).toEqual({
      ok: true,
      data: { revision, state: "temporarily-unavailable", writable: false, receiptScope: scope },
    });
  } finally {
    vi.unstubAllGlobals();
    await engine.shutdown();
  }
}, 60_000);
