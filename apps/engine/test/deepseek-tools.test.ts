import { CapabilityResultSchema } from "@huhu/contracts";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { boot, type RunningEngine } from "../src/boot.js";
import { seedPluginPreferences } from "./fixtures/plugin-preferences.js";

const local = globalThis.fetch;
async function invoke(
  engine: RunningEngine,
  capability: string,
  input: unknown,
  token = engine.rendererToken,
  key = randomUUID(),
) {
  const response = await local("http://127.0.0.1:" + engine.port + "/api/v1/call", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: key }),
  });
  expect(response.status).toBe(200);
  return CapabilityResultSchema.parse(await response.json());
}

test("工具仅供工作台使用，转发分页 OCR 和网页搜索请求，拦截重复执行", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-tools-"));
  const apiKey = "fixture-key";
  let engine: RunningEngine | undefined;
  const web = { apiKey, query: 'site:example.test "原始单据" after:2025', count: 3, need_content: true };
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
    for (const name of ["tools.ocr.stage", "tools.ocr.discard", "tools.ocr.recognize", "tools.webSearch.query"]) {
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
    const input = { uploadId, fileName: "文档.pdf", apiKey, purpose, size: 4 };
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
  } finally {
    vi.unstubAllGlobals();
    await engine?.shutdown();
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
