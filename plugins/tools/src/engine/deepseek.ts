import { HuhuError } from "@huhu/contracts";
import { type z } from "zod";
import { descriptors, recognition, searchResults } from "./descriptors.js";

type Recognize = Omit<z.infer<typeof descriptors.recognize.input>, "credential">;
type Search = Omit<z.infer<typeof descriptors.search.input>, "credential">;
export const toolsEndpoint = "https://api.deepseek.com/v1/tools/";

const messages: Record<number, string> = {
  400: "请求参数或文件格式不受支持。",
  401: "API Key 无效，请更换后再试。",
  402: "DeepSeek 账户余额不足。",
  403: "当前 API Key 无权使用此工具。",
  408: "上传超时，请检查网络或缩小文件。",
  413: "文件超过 100 MiB，请拆分后再试。",
  422: "参数不符合要求，请检查后再试。",
  429: "请求过于频繁，请稍后再试。",
  500: "服务暂时出现错误。",
  503: "服务繁忙，请稍后再试。",
  504: "处理超时，请稍后核对用量。",
};

function failed(message: string) {
  return new HuhuError("INTERNAL", "DeepSeek " + message, { retryable: false });
}

const uncertain = "未返回完整结果，可能已计费。请先核对用量，再决定是否重新提交。";

function providerError(status: number, body: unknown) {
  // Only return local diagnostics. The provider might echo the document, query or credentials.
  const detail = body && typeof body === "object" && "error" in body ? body.error : undefined;
  if (detail && typeof detail === "object") {
    if ("type" in detail && detail.type === "gateway_timeout_error") return failed(messages[504]!);
    if ("message" in detail && typeof detail.message === "string") {
      if (detail.message.includes("password-protected")) return failed("无法识别带密码的文件，请先移除打开密码。");
      if (detail.message.includes("1000 pages")) return failed("单个文件最多 1,000 页，请拆分后再试。");
      if (detail.message.includes("Failed to recognize")) return failed("无法解析文件，请检查格式或转换后再试。");
    }
  }
  return failed(
    messages[status] ?? (status === 200 ? "处理失败，请检查输入和服务状态。" : `请求失败（HTTP ${status}）。`),
  );
}

async function post<T>(
  tool: "ocr" | "search",
  apiKey: string,
  body: FormData | string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  let response: Response;
  let data: unknown;
  try {
    response = await fetch(toolsEndpoint + tool, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(tool === "ocr" ? 185_000 : 60_000)]),
      headers: {
        Authorization: "Bearer " + apiKey,
        ...(typeof body === "string" ? { "Content-Type": "application/json" } : {}),
      },
      body,
    });
    // OCR sends keep-alive newlines before its single JSON value, even for late failures.
    data = await response.json().catch(() => undefined);
  } catch {
    throw failed(uncertain);
  }
  if (!response.ok || (data && typeof data === "object" && "error" in data)) throw providerError(response.status, data);
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw failed(uncertain);
  return parsed.data;
}

export async function recognize(input: Recognize, file: Blob, apiKey: string, signal: AbortSignal) {
  const form = new FormData();
  form.set("purpose", input.purpose);
  form.set("file", file, input.fileName);
  const result = await post("ocr", apiKey, form, recognition, signal);
  if (
    result.purpose !== input.purpose ||
    result.pages.length !== result.page_count ||
    result.pages.some((page, i) => page.index !== i)
  )
    throw failed(uncertain);
  return result;
}

export function search({ query, count, need_content }: Search, apiKey: string, signal: AbortSignal) {
  return post("search", apiKey, JSON.stringify({ type: "text", query, count, need_content }), searchResults, signal);
}
