import { request as httpRequest, type IncomingMessage, type RequestOptions } from "node:http";

export function httpResponse(url: string, options: RequestOptions): Promise<{ status: number | undefined; headers: IncomingMessage["headers"]; body: string }> {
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
