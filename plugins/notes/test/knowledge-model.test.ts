import { once } from "node:events";
import { createServer, type ServerResponse } from "node:http";
import { expect, test } from "vitest";
import { z } from "zod";
import { modelEndpoint } from "@huhu/kernel";
import { KnowledgeModel, type KnowledgeModelBudget } from "../src/engine/knowledge/model.js";

const budget: KnowledgeModelBudget = { maxInputTokens: 1200, maxOutputTokens: 60, maxTotalTokens: 3000, maxCalls: 2, maxRetries: 1, maxMs: 3000, timeoutMs: 1200, maxResponseBytes: 4096 };
const messages = [{ role: "user" as const, content: "synthetic fixture" }];
const shape = z.strictObject({ chosen: z.literal(true) });
const usage = { prompt_tokens: 6, completion_tokens: 6, total_tokens: 12 };
const response = (content: string, finish_reason = "stop", counts = usage) => ({ choices: [{ finish_reason, message: { content } }], usage: counts });

async function fixture(handler: (req: { path: string; body: Record<string, unknown> }, response: ServerResponse) => void) {
  const requests: Array<{ path: string; body: Record<string, unknown> }> = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = { path: req.url ?? "", body: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
    requests.push(request);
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

test("completion and embeddings use bounded independent requests, validate usage and share a call limit", async () => {
  const f = await fixture((req, res) => {
    if (req.path.endsWith("embeddings")) json(res, { data: [{ index: 0, embedding: [0.2, 0.8] }], usage: { prompt_tokens: 3, total_tokens: 3 } });
    else json(res, response('{"chosen":true}'));
  });
  try {
    expect(modelEndpoint("http://127.example.invalid", "embeddings")).toBeUndefined();
    expect(modelEndpoint("https://name:pass@example.invalid/v1", "chat/completions")).toBeUndefined();
    const model = new KnowledgeModel({ endpoint: f.endpoint, model: "fake-chat", embeddingModel: "fake-embed" }, undefined, budget, new AbortController().signal);
    expect(await model.complete(messages, shape)).toEqual({ chosen: true });
    expect(await model.embed(["abcd"], 2)).toEqual([[0.2, 0.8]]);
    expect(f.requests).toMatchObject([
      { path: "/v1/chat/completions", body: { model: "fake-chat", stream: false, max_tokens: 60 } },
      { path: "/v1/embeddings", body: { model: "fake-embed", input: ["abcd"], dimensions: 2 } },
    ]);
    await expect(model.complete(messages, shape)).rejects.toMatchObject({ reason: "budget" });
  } finally {
    await f.close();
  }
});

test.each([
  ["finish", (res: ServerResponse) => json(res, response('{"chosen":true}', "length"))],
  ["schema", (res: ServerResponse) => json(res, response('{"other":true}'))],
  ["budget", (res: ServerResponse) => json(res, response('{"chosen":true}', "stop", { prompt_tokens: 6, completion_tokens: 61, total_tokens: 67 }))],
  ["redirect", (res: ServerResponse) => res.writeHead(302, { location: "/never" }).end()],
  ["size", (res: ServerResponse) => res.writeHead(200).end("x".repeat(4600))],
  ["finish", (res: ServerResponse) => json(res, response('{"chosen":true}', "content_filter"))],
  ["budget", (res: ServerResponse) => json(res, response('{"chosen":true}' + " ".repeat(61)))],
] as const)("rejects provider response with %s", async (reason, send) => {
  const f = await fixture((_req, res) => send(res));
  try {
    const model = new KnowledgeModel({ endpoint: f.endpoint, model: "fake" }, undefined, budget, new AbortController().signal);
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
    const model = new KnowledgeModel({ endpoint: f.endpoint, model: "fake" }, undefined, { ...budget, maxMs: 120 }, new AbortController().signal);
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
