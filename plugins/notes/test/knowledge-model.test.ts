import { once } from "node:events";
import { createServer, Server, type ServerResponse } from "node:http";
import { expect, test, vi } from "vitest";
import { z } from "zod";
import { modelEndpoint } from "@huhu/kernel";
import { KnowledgeModel, type KnowledgeModelBudget } from "../src/engine/knowledge/model.js";

const budget: KnowledgeModelBudget = {
  maxInputTokens: 1200,
  maxOutputTokens: 60,
  maxTotalTokens: 3000,
  maxCalls: 2,
  maxRetries: 1,
  maxMs: 3000,
  timeoutMs: 1200,
  maxResponseBytes: 4096,
};
const messages = [{ role: "user" as const, content: "synthetic fixture" }];
const shape = z.strictObject({ chosen: z.literal(true) });
const usage = { prompt_tokens: 6, completion_tokens: 6, total_tokens: 12 };
const response = (content: string, finish_reason = "stop", counts = usage) => ({
  choices: [{ finish_reason, message: { content } }],
  usage: counts,
});

async function fixture(
  handler: (req: { path: string; body: Record<string, unknown> }, response: ServerResponse) => void,
) {
  const requests: Array<{ path: string; body: Record<string, unknown>; authenticated: boolean }> = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = { path: req.url ?? "", body: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
    requests.push({ ...request, authenticated: !!req.headers.authorization });
    handler(request, res);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("fake model did not bind");
  return {
    endpoint: `http://127.0.0.1:${address.port}`,
    requests,
    close: () =>
      new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}

function json(res: ServerResponse, data: unknown, status = 200) {
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));
}

test("completion requests use the approved endpoint, validate usage and share a call limit", async () => {
  const f = await fixture((_req, res) => json(res, response('{"chosen":true}')));
  try {
    expect(modelEndpoint("http://127.example.invalid")).toBeUndefined();
    expect(modelEndpoint("https://name:pass@example.invalid/v1")).toBeUndefined();
    expect(modelEndpoint("https://example.invalid/v1?key=hidden")).toBeUndefined();
    expect(modelEndpoint("https://example.invalid/proxy/chat/completions/")).toBe(
      "https://example.invalid/proxy/chat/completions",
    );
    const signal = new AbortController().signal;
    const missingKey = new KnowledgeModel(
      { endpoint: "https://example.invalid", model: "fake-chat" },
      undefined,
      budget,
      signal,
    );
    await expect(missingKey.complete(messages, shape)).rejects.toMatchObject({ reason: "configuration" });
    expect(missingKey.usage().calls).toBe(0);
    const model = new KnowledgeModel({ endpoint: f.endpoint, model: "fake-chat" }, "fixture-key", budget, signal);
    expect(await model.complete(messages, shape)).toEqual({ chosen: true });
    expect(await model.complete(messages, shape, 32)).toEqual({ chosen: true });
    await expect(model.complete(messages, shape)).rejects.toMatchObject({ reason: "budget" });
    expect(model.usage()).toEqual({ calls: 2, chargedTokens: 24 });
    expect(f.requests).toMatchObject([
      {
        path: "/v1/chat/completions",
        authenticated: false,
        body: { model: "fake-chat", stream: false, max_tokens: 60 },
      },
      {
        path: "/v1/chat/completions",
        authenticated: false,
        body: { model: "fake-chat", stream: false, max_tokens: 32 },
      },
    ]);
  } finally {
    await f.close();
  }
});

test("模型夹具遇到 Fetch 禁用的系统端口后重绑，原请求仍按响应结构拒绝", async () => {
  const address = vi
    .spyOn(Server.prototype, "address")
    .mockReturnValueOnce({ address: "127.0.0.1", family: "IPv4", port: 10080 });
  try {
    const f = await fixture((_req, res) => json(res, response('{"other":true}')));
    try {
      const model = new KnowledgeModel(
        { endpoint: f.endpoint, model: "fake" },
        undefined,
        budget,
        new AbortController().signal,
      );
      await expect(model.complete(messages, shape)).rejects.toMatchObject({ reason: "schema" });
      expect(f.requests).toHaveLength(1);
      expect(model.usage().calls).toBe(1);
      expect(address.mock.calls.length).toBeGreaterThanOrEqual(2);
      expect(address.mock.contexts[0]).toBe(address.mock.contexts[1]);
    } finally {
      await f.close();
    }
  } finally {
    address.mockRestore();
  }
});

test.each([
  ["finish", (res: ServerResponse) => json(res, response('{"chosen":true}', "length"))],
  ["schema", (res: ServerResponse) => json(res, response('{"other":true}'))],
  [
    "budget",
    (res: ServerResponse) =>
      json(res, response('{"chosen":true}', "stop", { prompt_tokens: 6, completion_tokens: 61, total_tokens: 67 })),
  ],
  ["redirect", (res: ServerResponse) => res.writeHead(302, { location: "/never" }).end()],
  ["size", (res: ServerResponse) => res.writeHead(200).end("x".repeat(4600))],
  ["finish", (res: ServerResponse) => json(res, response('{"chosen":true}', "content_filter"))],
  ["budget", (res: ServerResponse) => json(res, response('{"chosen":true}' + " ".repeat(61)))],
] as const)("rejects provider response with %s", async (reason, send) => {
  const f = await fixture((_req, res) => send(res));
  try {
    const model = new KnowledgeModel(
      { endpoint: f.endpoint, model: "fake" },
      undefined,
      budget,
      new AbortController().signal,
    );
    await expect(model.complete(messages, shape)).rejects.toMatchObject({ reason });
    expect(f.requests).toHaveLength(1);
  } finally {
    await f.close();
  }
});

test("a stage deadline terminates an in-flight request without retrying", async () => {
  const f = await fixture((_request, response) => {
    response.writeHead(200);
    response.write("{");
  });
  try {
    const model = new KnowledgeModel(
      { endpoint: f.endpoint, model: "fake" },
      undefined,
      { ...budget, maxMs: 120 },
      new AbortController().signal,
    );
    await expect(model.complete(messages, shape)).rejects.toMatchObject({ reason: "timeout" });
    expect(f.requests).toHaveLength(1);
  } finally {
    await f.close();
  }
});

test("transient retry consumes an attempt and cancellation releases the provider stream", async () => {
  let acknowledge!: () => void;
  const entered = new Promise<void>((resolve) => {
    acknowledge = resolve;
  });
  let release!: () => void;
  const closed = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const f = await fixture((_req, res) => {
    if (++calls === 1) return json(res, {}, 503);
    res.once("close", release);
    acknowledge();
  });
  const controller = new AbortController();
  try {
    const model = new KnowledgeModel({ endpoint: f.endpoint, model: "fake" }, undefined, budget, controller.signal);
    const request = model.complete(messages, shape);
    const result = expect(request).rejects.toMatchObject({ reason: "cancelled" });
    await entered;
    controller.abort();
    await result;
    await closed;
    expect(f.requests).toHaveLength(2);
  } finally {
    await f.close();
  }
});
