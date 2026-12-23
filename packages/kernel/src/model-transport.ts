export type ModelTransportResult =
  | { ok: true; value: unknown }
  | {
      ok: false;
      reason: "cancelled" | "timeout" | "auth" | "redirect" | "response" | "size" | "network";
      retryable?: boolean;
    };

/** Only loopback may use plain HTTP. A key is sent only to the exact configured HTTPS endpoint. */
export function modelEndpoint(input: string): string | undefined {
  if (!/^https?:\/\/[^/]/i.test(input) || /[\s\\?#]/u.test(input) || /^https?:\/\/[^/]*@/i.test(input)) return;
  const url = URL.parse(input);
  if (!url || url.username || url.password) return;
  if (url.protocol === "http:") {
    if (url.hostname === "localhost") url.hostname = "127.0.0.1";
    if (url.hostname !== "[::1]" && !/^127(?:\.\d{1,3}){3}$/.test(url.hostname)) return;
  }
  const base = url.pathname.replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
  url.pathname = `${base || "/v1"}/chat/completions`;
  return url.href;
}

export async function postModelJson(options: {
  endpoint: string;
  key?: string | undefined;
  body: unknown;
  signal: AbortSignal;
  timeoutMs: number;
  maxResponseBytes: number;
}): Promise<ModelTransportResult> {
  const { endpoint, key, body, signal, timeoutMs, maxResponseBytes } = options;
  const timeout = AbortSignal.timeout(timeoutMs);
  const requestSignal = AbortSignal.any([signal, timeout]);
  try {
    requestSignal.throwIfAborted();
    if (
      process.env.NODE_USE_ENV_PROXY === "1" ||
      /(?:^|\s)--use-env-proxy(?:\s|$)/.test(process.env.NODE_OPTIONS ?? "") ||
      process.execArgv.includes("--use-env-proxy")
    ) {
      return { ok: false, reason: "network" };
    }
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "manual",
      headers: {
        "content-type": "application/json",
        ...(endpoint.startsWith("https:") && key && { authorization: `Bearer ${key}` }),
      },
      body: JSON.stringify(body),
      signal: requestSignal,
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status >= 300 && response.status < 400) return { ok: false, reason: "redirect" };
      if (response.status === 401 || response.status === 403) return { ok: false, reason: "auth" };
      return {
        ok: false,
        reason: "response",
        retryable: response.status === 408 || response.status === 429 || response.status >= 500,
      };
    }
    if (!response.body) return { ok: false, reason: "response" };
    if (Number(response.headers.get("content-length")) > maxResponseBytes) {
      await response.body.cancel();
      return { ok: false, reason: "size" };
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maxResponseBytes) {
          await reader.cancel();
          return { ok: false, reason: "size" };
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    requestSignal.throwIfAborted();
    return { ok: true, value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))) };
  } catch (error) {
    if (signal.aborted) return { ok: false, reason: "cancelled" };
    if (timeout.aborted) return { ok: false, reason: "timeout", retryable: true };
    if (
      error instanceof SyntaxError ||
      (error instanceof TypeError && "code" in error && error.code === "ERR_ENCODING_INVALID_ENCODED_DATA")
    ) {
      return { ok: false, reason: "response" };
    }
    return { ok: false, reason: "network", retryable: true };
  }
}
