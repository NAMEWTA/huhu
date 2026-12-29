import { type CapabilityContext, type CapabilityDefinition } from "@huhu/kernel";
import { createToolsPlugin } from "../src/engine/index.js";
import { afterEach, expect, test, vi } from "vitest";
import { recognize, search } from "../src/engine/deepseek.js";
import { descriptors } from "../src/engine/descriptors.js";
import { Uploads } from "../src/engine/uploads.js";
import { BLOCK_SIZE, MAX_FILE, fileProblem, validQuery, website } from "../src/shared.js";

const signal = new AbortController().signal;
const request = {
  credential: { source: "input", apiKey: "synthetic" },
  purpose: "text_recognition",
  uploadId: crypto.randomUUID(),
  fileName: "example.pdf",
  size: 1,
} as const;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("工作台会话不能消费他人文件，外部调用与内置插件转调均被拒绝", async () => {
  const provider = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", provider);
  const handlers = new Map<string, CapabilityDefinition["handler"]>();
  const plugin = createToolsPlugin(undefined);
  const dispose: Array<() => void> = [];
  type Inputs = Parameters<typeof plugin.apply>;
  await plugin.apply(
    {
      effect: (setup: () => () => void) => {
        dispose.push(setup());
      },
    } as unknown as Inputs[0],
    {
      defineCapability: (definition: CapabilityDefinition) => handlers.set(definition.name, definition.handler),
    } as unknown as Inputs[1],
  );
  const run = async (
    name: string,
    caller: string,
    subject: string,
    data: unknown,
    extra?: Partial<CapabilityContext>,
  ) => handlers.get(name)!({ signal, caller, subject, requestId: crypto.randomUUID(), ...extra }, data);
  const stage = { uploadId: request.uploadId, data: "YQ==", offset: 0 };
  try {
    for (const caller of ["cli", "http", "mcp", "plugin:ledger", "plugin:notes", "plugin:automations"]) {
      for (const name of plugin.manifest.contributes.capabilities) {
        await expect(run(name, caller, "A", stage)).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
      }
    }
    for (const name of plugin.manifest.contributes.capabilities) {
      const delegatedBy = {
        pluginId: "automations",
        command: "test",
        caller: "desktop",
        subject: "A",
        vaultInstance: "B",
      };
      await expect(run(name, "desktop", "A", stage, { delegatedBy })).rejects.toMatchObject({
        code: "PERMISSION_DENIED",
      });
    }
    await expect(run("tools.deepseek.read", "web:client", "A", {})).resolves.toEqual({
      revision: null,
      state: "temporarily-unavailable",
      writable: false,
      receiptScope: expect.stringMatching(/^[a-zA-Z0-9_-]{43}$/),
    });
    await expect(run("tools.ocr.stage", "web:client", "A", stage)).resolves.toEqual({ received: 1 });
    await expect(run("tools.ocr.recognize", "web:client", "B", request)).rejects.toThrow("文件不完整");
    await expect(run("tools.ocr.discard", "web:client", "B", stage)).resolves.toEqual({ discarded: false });
    await expect(run("tools.ocr.discard", "web:client", "A", stage)).resolves.toEqual({ discarded: true });
    expect(provider).not.toHaveBeenCalled();
  } finally {
    for (const stop of dispose) stop();
  }
});

test("按序拼接并一次性消费文件，拒绝损坏、缺段和超时的会话", async () => {
  vi.useFakeTimers();
  const stage = new Uploads();
  const data = Buffer.alloc(BLOCK_SIZE, 40).toString("base64");
  expect(() => stage.append("bad", 0, "!!!!")).toThrow();
  expect(() => stage.append("bad", 1, "YQ==")).toThrow();
  expect(stage.append("a", 0, data)).toEqual({ received: BLOCK_SIZE });
  expect(() => stage.append("a", 0, data)).toThrow();
  expect(() => stage.take("a", BLOCK_SIZE + 1)).toThrow();
  expect(stage.append("a", BLOCK_SIZE, "YQ==")).toEqual({ received: BLOCK_SIZE + 1 });
  expect(
    await stage
      .take("a", BLOCK_SIZE + 1)
      .slice(-1)
      .text(),
  ).toBe("a");
  expect(() => stage.take("a", BLOCK_SIZE + 1)).toThrow();
  stage.append("b", 0, "YQ==");
  vi.advanceTimersByTime(120_000);
  expect(() => stage.take("b", 1)).toThrow();
  stage.append("c", 0, "YQ==");
  stage.clear();
  expect(stage.discard("c")).toBe(false);
});

test("文件格式、字符数及结果链接按边界校验", () => {
  for (const name of ["图像.TIFF", "测试.doc", "演示.Pptx", "文档.pdf", "a.webp"])
    expect(fileProblem(name, MAX_FILE)).toBeUndefined();
  for (const name of ["s.exe", "../name.pdf", "a.ofd", "x/2.jpg"]) expect(fileProblem(name, 12)).toBeTruthy();
  expect(fileProblem("a.jpg", MAX_FILE + 1)).toBeTruthy();
  expect(fileProblem("a.jpg", 0)).toBeTruthy();
  expect(validQuery("🔎".repeat(10000))).toBe(true);
  expect(validQuery("🔎".repeat(10001))).toBe(false);
  expect(validQuery("  ")).toBe(false);
  expect(website("https://example.test/x")?.hostname).toBe("example.test");
  for (const value of ["javascript:bad()", "file:///tmp/x", "http://user@localhost", "text"])
    expect(website(value)).toBeUndefined();
  for (const descriptor of Object.values(descriptors)) {
    expect(descriptor).toMatchObject({ exposable: false, defaultExposed: false });
    if (descriptor.scope === "execute") expect(descriptor.idempotency).toBe("handler");
  }
  expect(descriptors.read.scope).toBe("read");
  expect(descriptors.configure).toMatchObject({ scope: "write", idempotency: "durable" });
  const invalid = { expectedRevision: null, key: { action: "clear", value: "x" } };
  expect(descriptors.configure.input.safeParse(invalid).success).toBe(false);
  expect(descriptors.recognize.input.safeParse({ ...request, apiKey: "extra" }).success).toBe(false);
  expect(
    descriptors.recognize.input.safeParse({
      ...request,
      credential: { source: "vault", revision: crypto.randomUUID(), apiKey: "extra" },
    }).success,
  ).toBe(false);
});

test("拒绝 HTTP 200 内嵌错误、页数不一致、异常响应和网络中断，不回显凭据或自动重发", async () => {
  const provider = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({ error: { type: "gateway_timeout_error", message: request.credential.apiKey } }),
    )
    .mockResolvedValueOnce(
      Response.json({
        id: "ocr-1",
        object: "ocr.result",
        purpose: request.purpose,
        page_count: 2,
        pages: [{ index: 0, text: "第一页", finish_reason: "stop" }],
      }),
    )
    .mockResolvedValueOnce(new Response("bad evidence"))
    .mockRejectedValueOnce(new Error(request.credential.apiKey));
  vi.stubGlobal("fetch", provider);
  const submit = () => recognize(request, new Blob(["a"]), request.credential.apiKey, signal);
  await expect(submit()).rejects.toThrow(/超时/);
  for (let i = 0; i < 3; i++) await expect(submit()).rejects.toThrow(/请先核对用量/);
  expect(provider).toHaveBeenCalledTimes(4);
});

test("网页摘要和正文保留纯文本，忽略额外字段，不另行抓取来源", async () => {
  const hit = {
    title: "<b>标题</b>",
    snippet: "短摘要",
    summary: "摘要",
    content: "原文",
    url: "https://example.test",
    date: null,
  };
  const provider = vi.fn<typeof fetch>().mockResolvedValueOnce(
    Response.json({
      type: "text",
      results: [{ ...hit, site_icon: "https://example.test/image" }],
    }),
  );
  vi.stubGlobal("fetch", provider);
  const result = await search({ query: "hello", count: 50, need_content: true }, request.credential.apiKey, signal);
  expect(result.results).toEqual([hit]);
  expect(provider).toHaveBeenCalledOnce();
});
