// @vitest-environment jsdom
import { EngineClient, EngineProvider, EventStream } from "@huhu/workbench";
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

async function mount(call: (name: string, input: unknown) => Promise<unknown>) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(EngineClient.prototype, "call").mockImplementation(call as EngineClient["call"]);
  vi.spyOn(EventStream.prototype, "start").mockImplementation(() => {});
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root.render(
      <EngineProvider endpoint={endpoint}>
        <ToolsModule />
      </EngineProvider>,
    ),
  );
}

afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.replaceChildren();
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
  expect(call.mock.calls[1]?.slice(0, 2)).toEqual([
    "tools.ocr.recognize",
    expect.objectContaining({ apiKey: "test-key", fileName: "demo.pdf", purpose: "text_recognition" }),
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
      apiKey: "test-key",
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
  await click("清除密钥");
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
