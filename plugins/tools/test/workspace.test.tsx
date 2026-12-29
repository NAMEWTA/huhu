// @vitest-environment jsdom
import { CapabilityError, EngineClient, EngineProvider, EventStream } from "@huhu/workbench";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { ToolsModule } from "../src/ui/index.js";

let root: Root;
const endpoint = {
  baseUrl: "http://127.0.0.1:1",
  host: { kind: "desktop" as const, token: "fixture" },
  vaultId: "tools-test",
};

const empty = { state: "unconfigured", revision: null, writable: true };
const saved = { state: "configured", revision: "c5e9ebe1-506a-41cd-9652-75491a20f715", writable: true };
const read = "tools.deepseek.read";
const configure = "tools.deepseek.configure";
const password = "input[type=password]";
async function mount(
  call: (name: string, input: unknown, options?: Parameters<EngineClient["call"]>[2]) => Promise<unknown>,
  status: () => Promise<object> = async () => empty,
) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const invoke: typeof call = (name, input, opts) =>
    name === read ? status().then((data) => ({ receiptScope: "a".repeat(43), ...data })) : call(name, input, opts);
  vi.spyOn(EngineClient.prototype, "call").mockImplementation(invoke as EngineClient["call"]);
  vi.spyOn(EventStream.prototype, "start").mockImplementation(() => {});
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root.render(
      <EngineProvider endpoint={endpoint}>
        <ToolsModule />
      </EngineProvider>,
    ),
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.replaceChildren();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const get = (selector: string) => document.querySelector<HTMLInputElement>(selector)!;
async function click(text: string) {
  const button = Array.from(document.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === text || b.getAttribute("aria-label") === text,
  );
  expect(button, text).toBeTruthy();
  await act(async () => button!.click());
}
async function fill(selector: string, text: string) {
  const field = get(selector);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function choose(name: string) {
  const input = get("input[type=file]");
  Object.defineProperty(input, "files", { configurable: true, value: [new File(["test"], name)] });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

test("选文件不上传，密钥在两工具间共用，支持分页和截断提示，网页结果按文本展示", async () => {
  const call = vi.fn(async (name: string, _input: unknown) => {
    if (name === "tools.ocr.stage") return { received: 4 };
    if (name === "tools.ocr.recognize")
      return {
        id: "ocr-123",
        page_count: 2,
        pages: [
          { index: 0, text: "第一页文字", finish_reason: "stop" },
          { index: 1, text: "第二页文字", finish_reason: "length" },
        ],
      };
    if (name === "tools.webSearch.query")
      return {
        results: [
          {
            title: "<img src=bad>",
            url: "javascript:bad()",
            content: "网页正文内容",
            snippet: "匹配摘要",
            summary: "更多",
          },
          { title: "可信链接", url: "https://example.test/", content: "", snippet: "", summary: "" },
        ],
      };
    throw new Error(name);
  });
  await mount(call);
  await choose("bad.exe");
  expect(document.body.textContent).toContain("请选择 PDF");
  await choose("demo.pdf");
  await click("上传并识别");
  expect(document.activeElement).toBe(get("input[type=password]"));
  expect(call).not.toHaveBeenCalled();
  await fill("input[type=password]", "test-key");
  expect(get("input[type=password]").value).toBe("test-key");
  expect(document.body.textContent).toContain("demo.pdf");
  await click("上传并识别");
  expect(document.querySelector('[role="alert"]')?.textContent).toBeUndefined();
  await act(async () => {
    await vi.waitFor(() => expect(call).toHaveBeenCalledTimes(2));
  });
  expect(call.mock.calls[0]?.slice(0, 2)).toEqual([
    "tools.ocr.stage",
    expect.objectContaining({ offset: 0, data: "dGVzdA==" }),
  ]);
  expect(call.mock.calls[0]![1]).not.toHaveProperty("apiKey");
  expect(call.mock.calls[0]![1]).not.toHaveProperty("credential");
  expect(call.mock.calls[1]?.slice(0, 2)).toEqual([
    "tools.ocr.recognize",
    expect.objectContaining({
      credential: { source: "input", apiKey: "test-key" },
      fileName: "demo.pdf",
      purpose: "text_recognition",
    }),
  ]);
  expect(document.body.textContent).toContain("截断");
  await click("下一页");
  expect(document.querySelector("pre")?.textContent).toBe("第二页文字");
  await click("WebSearch");
  await fill("input[type=search]", "site:example.test 中文");
  await fill("input[type=number]", "7");
  await click("获取网页正文");
  await click("搜索网页");
  expect(call.mock.calls[2]?.slice(0, 2)).toEqual([
    "tools.webSearch.query",
    {
      credential: { source: "input", apiKey: "test-key" },
      query: "site:example.test 中文",
      count: 7,
      need_content: true,
    },
  ]);
  expect(document.querySelector("article img")).toBeNull();
  expect(document.querySelectorAll("article a")).toHaveLength(1);
  expect(document.querySelector("article a")?.getAttribute("href")).toBe("https://example.test/");
  await click("网页正文");
  expect(document.body.textContent).toContain("网页正文内容");
  await click("清空输入");
  expect(get("input[type=password]").value).toBe("");
  await click("OCR 文字识别");
  expect(get("input[type=password]").value).toBe("");
  await click("移除");
  expect(document.querySelector("pre")).toBeNull();
  expect(localStorage.length).toBe(0);
});

test("正在执行时拦截重复提交，断开后不自动重试", async () => {
  let reject!: () => void;
  const call = vi.fn(
    () =>
      new Promise((_resolve, fail) => {
        reject = () => fail(new Error("connection closed"));
      }),
  );
  await mount(call);
  await fill("input[type=password]", "test-key");
  await click("WebSearch");
  await fill("input[type=search]", "keyword");
  await click("搜索网页");
  await act(async () => {
    document.querySelector("form")!.requestSubmit();
  });
  expect(call).toHaveBeenCalledTimes(1);
  await click("停止等待");
  await act(async () => reject());
  expect(document.body.textContent).toContain("可能仍在处理并计费");
  expect(call).toHaveBeenCalledTimes(1);
});

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 15));
  });
}
test("保存后留空复用资料库版本，显式移除需确认，暂存文件不携带凭据", async () => {
  let status: typeof saved | typeof empty = empty;
  const call = vi.fn(async (name: string, input: unknown, _opts?: Parameters<EngineClient["call"]>[2]) => {
    if (name === configure)
      return (status = (input as { key: { action: string } }).key.action === "replace" ? saved : empty);
    if (name === "tools.ocr.stage") return { received: 4 };
    if (name === "tools.ocr.recognize")
      return { id: "ocr-123", page_count: 1, pages: [{ index: 0, text: "文字", finish_reason: "stop" }] };
    if (name === "tools.webSearch.query") return { results: [] };
    throw new Error(name);
  });
  await mount(call, async () => status);
  await fill(password, "demo-api-key");
  await click("保存到资料库");
  await settle();
  const intent = call.mock.calls[0]?.[2]?.intentKey;
  expect(intent).toBeTruthy();
  expect(call.mock.calls[0]).toEqual([
    configure,
    { expectedRevision: null, key: { action: "replace", value: "demo-api-key" } },
    expect.objectContaining({ write: true, intentKey: intent, idempotencyKey: intent }),
  ]);
  expect(get(password).value).toBe("");
  expect(document.body.textContent).toContain("已保存");
  const credential = { source: "vault", revision: saved.revision };
  await choose("demo.pdf");
  await click("上传并识别");
  await act(async () => vi.waitFor(() => expect(call).toHaveBeenCalledTimes(3)));
  expect(call.mock.calls[1]?.[1]).not.toHaveProperty("credential");
  expect(call.mock.calls[2]?.[1]).toMatchObject({ credential });
  await click("WebSearch");
  await fill("input[type=search]", "keyword");
  await click("搜索网页");
  expect(call.mock.calls[3]?.[1]).toMatchObject({ credential });
  expect(JSON.stringify(call.mock.calls.slice(1))).not.toContain("demo-api-key");
  await click("移除已保存密钥");
  await click("取消");
  expect(call).toHaveBeenCalledTimes(4);
  await click("移除已保存密钥");
  await click("确认移除");
  await settle();
  expect(call.mock.calls[4]?.[1]).toEqual({ expectedRevision: saved.revision, key: { action: "clear" } });
  await click("搜索网页");
  expect(call).toHaveBeenCalledTimes(5);
  expect(document.activeElement).toBe(get(password));
  expect(localStorage.length).toBe(0);
});

test("保存断线只核对原操作，未确认前不换键写入或使用可能变更的密钥", async () => {
  const readOperation = vi
    .spyOn(EngineClient.prototype, "readOperation")
    .mockResolvedValueOnce({ capability: configure, operationId: "op-1", state: "pending" })
    .mockResolvedValueOnce({
      capability: configure,
      operationId: "op-1",
      state: "completed",
      result: { ok: true, data: saved },
    });
  const call = vi.fn(async (_name: string, _input: unknown, _options?: Parameters<EngineClient["call"]>[2]) => {
    throw new Error("connection lost");
  });
  let status: typeof saved | typeof empty = empty;
  await mount(call, async () => status);
  await fill(password, "draft-key");
  await click("保存到资料库");
  await settle();
  const intentKey = call.mock.calls[0]?.[2]?.intentKey;
  expect(intentKey).toBeTruthy();
  expect(readOperation).toHaveBeenCalledTimes(1);
  expect(get(password).value).toBe("draft-key");
  status = saved;
  await click("核对保存结果");
  await settle();
  expect(readOperation.mock.calls.map((args) => args[0])).toEqual(Array(2).fill({ capability: configure, intentKey }));
  expect(get(password).value).toBe("");
  expect(call).toHaveBeenCalledTimes(1);
});
test.each(["rejected", "not-accepted"])("保存 %s 保留草稿，不回显输入或提交付费请求", async (outcome) => {
  const call = vi.fn(async () => {
    throw new CapabilityError("VERSION_CONFLICT", "draft-key", { outcome });
  });
  const lookup = vi.spyOn(EngineClient.prototype, "readOperation");
  await mount(call, async () => saved);
  await fill(password, "draft-key");
  await click("替换已保存密钥");
  await settle();
  expect(get(password).value).toBe("draft-key");
  expect(document.body.textContent).not.toContain("draft-key");
  expect(document.querySelector("[role=alert]")?.textContent).toContain("未能更新");
  expect(call).toHaveBeenCalledTimes(1);
  expect(lookup).not.toHaveBeenCalled();
});
test("已有密钥时仍可手输，空白输入不会切换到已保存的密钥", async () => {
  const call = vi.fn(async (_name: string, _input: unknown) => ({ results: [] }));
  await mount(call, async () => saved);
  await click("WebSearch");
  await fill("input[type=search]", "keyword");
  await fill(password, "   ");
  await click("搜索网页");
  expect(call).not.toHaveBeenCalled();
  await fill(password, "manual-key");
  await click("搜索网页");
  expect(call.mock.calls[0]?.[1]).toMatchObject({ credential: { source: "input", apiKey: "manual-key" } });
});

test("回执暂缺时可以手输，重连后仅原资料库按原键核对，保留后输入的草稿", async () => {
  const lookup = vi
    .spyOn(EngineClient.prototype, "readOperation")
    .mockRejectedValueOnce(new CapabilityError("NOT_FOUND", "暂未收到"))
    .mockResolvedValueOnce({
      capability: configure,
      operationId: "op-1",
      state: "completed",
      result: { ok: true, data: saved },
    });
  const call = vi.fn(async (name: string, _input: unknown, _options?: Parameters<EngineClient["call"]>[2]) => {
    if (name === configure) throw new CapabilityError("INTERNAL", "offline", { outcome: "unknown" });
    return { results: [] };
  });
  let current: typeof saved | typeof empty = empty;
  let receiptScope = "a".repeat(43);
  await mount(call, async () => ({ ...current, receiptScope }));
  await fill(password, "pending-key");
  await click("保存到资料库");
  await settle();
  const intentKey = call.mock.calls[0]?.[2]?.intentKey;
  expect(intentKey).toBeTruthy();
  await click("清空输入");
  expect(get(password).value).toBe("");
  expect(JSON.stringify(sessionStorage)).not.toContain("pending-key");
  const reopen = async (vaultId: string) => {
    await act(async () =>
      root.render(
        <EngineProvider endpoint={{ ...endpoint, vaultId }}>
          <ToolsModule />
        </EngineProvider>,
      ),
    );
    await settle();
  };
  receiptScope = "b".repeat(43);
  await reopen(endpoint.vaultId);
  expect(document.body.textContent).not.toContain("核对保存结果");
  receiptScope = "a".repeat(43);
  await reopen("other-vault");
  expect(document.body.textContent).not.toContain("核对保存结果");
  await reopen(endpoint.vaultId);
  expect(document.body.textContent).toContain("核对保存结果");
  await fill(password, "second-key");
  await click("WebSearch");
  await fill("input[type=search]", "keyword");
  await click("搜索网页");
  expect(call.mock.calls[1]?.[1]).toMatchObject({ credential: { source: "input", apiKey: "second-key" } });
  current = saved;
  await click("核对保存结果");
  await settle();
  expect(lookup.mock.calls.map((args) => args[0])).toEqual(Array(2).fill({ capability: configure, intentKey }));
  expect(call.mock.calls.filter(([name]) => name === configure)).toHaveLength(1);
  expect(get(password).value).toBe("second-key");
  expect(document.body.textContent).toContain("确认使用新版本");
});
test("付费操作发生版本冲突只刷新密钥状态，保留查询且不重发", async () => {
  let status: typeof saved | typeof empty = saved;
  const call = vi.fn(async () => {
    status = empty;
    throw new CapabilityError("VERSION_CONFLICT", "请重读");
  });
  await mount(call, async () => status);
  await click("WebSearch");
  await fill("input[type=search]", "keyword");
  await click("搜索网页");
  await settle();
  expect(document.body.textContent).toContain("未保存密钥");
  expect(get("input[type=search]").value).toBe("keyword");
  expect(call).toHaveBeenCalledTimes(1);
});

test("只读资料库不能使用或修改库内密钥，保留手输能力", async () => {
  const call = vi.fn(async (_name: string, _input: unknown) => ({ results: [] }));
  await mount(call, async () => ({ ...saved, state: "temporarily-unavailable", writable: false }));
  expect(document.body.textContent).toContain("只读");
  expect(get(password).disabled).toBe(false);
  await click("WebSearch");
  await fill("input[type=search]", "keyword");
  await click("搜索网页");
  expect(call).not.toHaveBeenCalled();
  await fill(password, "manual");
  expect(document.body.textContent).not.toContain("保存到资料库");
  await click("搜索网页");
  expect(call.mock.calls[0]?.[1]).toMatchObject({ credential: { source: "input", apiKey: "manual" } });
});
test("可写库暂时无法读取密钥时允许独立输入，不能保存覆盖", async () => {
  const call = vi.fn(async (_name: string, _input: unknown) => ({ results: [] }));
  await mount(call, async () => ({ ...empty, state: "temporarily-unavailable" }));
  await fill(password, "manual");
  expect(document.body.textContent).not.toContain("保存到资料库");
  await click("WebSearch");
  await fill("input[type=search]", "keyword");
  await click("搜索网页");
  expect(call.mock.calls[0]?.[1]).toMatchObject({ credential: { source: "input", apiKey: "manual" } });
});

test.each(["PLUGIN_DISABLED", "ENGINE_CLOSING"])("引擎在受理前返回 %s 时恢复输入，无回执可查", async (code) => {
  const call = vi.fn(async () => {
    throw new CapabilityError(code, "fixture");
  });
  const lookup = vi.spyOn(EngineClient.prototype, "readOperation");
  await mount(call);
  await fill(password, "fixture-preserved");
  await click("保存到资料库");
  await settle();
  expect(get(password).value).toBe("fixture-preserved");
  expect(document.body.textContent).not.toContain("核对保存结果");
  expect(lookup).not.toHaveBeenCalled();
  expect(call).toHaveBeenCalledOnce();
});

test.each(["PLUGIN_DISABLED", "ENGINE_CLOSING", "not-accepted"])(
  "受理前拒绝 %s 后，刷新阻塞时关闭工具再重开无待查请求",
  async (code) => {
    const lookup = vi.spyOn(EngineClient.prototype, "readOperation");
    const call = vi.fn(async () => {
      if (code === "not-accepted") throw new CapabilityError("VERSION_CONFLICT", "fixture", { outcome: code });
      throw new CapabilityError(code, "fixture");
    });
    const refresh = Promise.withResolvers<typeof empty>();
    const status = vi
      .fn(async () => empty)
      .mockResolvedValueOnce(empty)
      .mockReturnValueOnce(refresh.promise);
    await mount(call, status);
    await fill(password, "draft-key");
    await click("保存到资料库");
    expect(status).toHaveBeenCalledTimes(2);
    await act(async () => root.unmount());
    refresh.resolve(empty);
    await mount(call);
    await settle();
    await fill(password, "new-draft");
    expect(document.body.textContent).not.toContain("核对保存结果");
    expect(document.body.textContent).toContain("保存到资料库");
    expect(lookup).not.toHaveBeenCalled();
    expect(call).toHaveBeenCalledOnce();
  },
);
