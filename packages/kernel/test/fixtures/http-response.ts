import { request as httpRequest, type IncomingMessage, type RequestOptions } from "node:http";

export async function ipv6LoopbackText(port: number, skip: (reason: string) => never) {
  try {
    return await (await fetch(`http://[::1]:${port}`, { signal: AbortSignal.timeout(3_000) })).text();
  } catch (error) {
    const cause =
      error instanceof TypeError
        ? (error.cause as (NodeJS.ErrnoException & { address?: string }) | undefined)
        : undefined;
    if (
      process.platform === "win32" &&
      cause?.code === "EACCES" &&
      cause.syscall === "connect" &&
      cause.address === "::1"
    )
      skip("Windows 拒绝本机 IPv6 回环连接");
    throw error;
  }
}

export function httpResponse(
  url: string,
  options: RequestOptions,
): Promise<{ status: number | undefined; headers: IncomingMessage["headers"]; body: string }> {
  return new Promise((resolve, reject) => {
    const request = httpRequest(url, { ...options, agent: false, signal: AbortSignal.timeout(3_000) }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        body += chunk;
      });
      response.once("end", () => resolve({ status: response.statusCode, headers: response.headers, body }));
      response.once("error", reject);
    });
    request.once("error", reject);
    request.end();
  });
}
