import { setTimeout as wait } from "node:timers/promises";
import { modelEndpoint, postModelJson, type ModelOperation, type ModelTransportResult } from "@huhu/kernel";
import { z } from "zod";
import { safeKnowledgeText } from "./memory.js";

const count = z.int().nonnegative();
const usageSchema = z.object({ prompt_tokens: count, completion_tokens: count.optional(), total_tokens: count });
const completion = z.object({
  choices: z.tuple([
    z.object({
      finish_reason: z.string(),
      message: z.object({ content: z.string().min(1), refusal: z.string().nullable().optional() }),
    }),
  ]),
  usage: usageSchema,
});
const embedding = z.object({
  data: z.array(z.object({ index: count, embedding: z.array(z.number().finite()) })),
  usage: usageSchema,
});
type Usage = z.infer<typeof usageSchema>;
type ModelMessage = { role: "system" | "user"; content: string };
export type KnowledgeModelDefinition = { endpoint: string; model: string; embeddingModel?: string | undefined };
export type KnowledgeModelBudget = { maxInputTokens: number; maxOutputTokens: number; maxTotalTokens: number; maxCalls: number; maxRetries: number; maxMs: number; timeoutMs: number; maxResponseBytes: number };
export type ModelFailure = Exclude<ModelTransportResult, { ok: true }>["reason"] | "budget" | "configuration" | "schema" | "finish";

export class KnowledgeModelError extends Error {
  constructor(readonly reason: ModelFailure) {
    super(reason);
  }
}

/** Per occurrence, across completion and embedding calls including retries. */
export class KnowledgeModel {
  private attempts = 0;
  private charged = 0;
  private reserved = 0;
  private readonly deadline: number;
  private readonly lifetime: AbortSignal;

  constructor(
    private readonly config: KnowledgeModelDefinition,
    private readonly key: string | undefined,
    private readonly budget: KnowledgeModelBudget,
    private readonly signal: AbortSignal,
    private readonly now: () => number = Date.now,
  ) {
    this.deadline = now() + budget.maxMs;
    this.lifetime = AbortSignal.any([signal, AbortSignal.timeout(budget.maxMs)]);
  }

  private async request(operation: ModelOperation, body: unknown, input: number, output: number) {
    const endpoint = modelEndpoint(this.config.endpoint, operation);
    if (!endpoint || (endpoint.startsWith("https:") && !this.key)) throw new KnowledgeModelError("configuration");
    for (let retry = 0; ; retry++) {
      if (this.lifetime.aborted) throw new KnowledgeModelError(this.signal.aborted ? "cancelled" : "timeout");
      if (input > this.budget.maxInputTokens || output > this.budget.maxOutputTokens || this.attempts >= this.budget.maxCalls || this.charged + this.reserved + input + output > this.budget.maxTotalTokens) {
        throw new KnowledgeModelError("budget");
      }
      const remaining = this.deadline - this.now();
      if (remaining < 1) throw new KnowledgeModelError("timeout");
      this.attempts++;
      const reservation = input + output;
      this.reserved += reservation;
      const response = await postModelJson({
        endpoint,
        key: this.key,
        body,
        signal: this.lifetime,
        timeoutMs: Math.min(remaining, this.budget.timeoutMs),
        maxResponseBytes: this.budget.maxResponseBytes,
      });
      this.reserved -= reservation;
      // A provider can bill a failed attempt; keep its full budget reservation in that case.
      this.charged += reservation;
      if (this.lifetime.aborted) throw new KnowledgeModelError(this.signal.aborted ? "cancelled" : "timeout");
      if (response.ok) return { value: response.value, reservation, input, output };
      if (!response.retryable || retry >= this.budget.maxRetries) throw new KnowledgeModelError(response.reason);
      try {
        await wait(Math.min(500, 50 * 2 ** retry), undefined, { signal: this.lifetime });
      } catch {
        throw new KnowledgeModelError(this.signal.aborted ? "cancelled" : "timeout");
      }
    }
  }

  private reconcile(usage: Usage, request: { input: number; output: number; reservation: number }) {
    const completion = usage.completion_tokens ?? 0;
    if (usage.prompt_tokens > request.input || completion > request.output || usage.total_tokens !== usage.prompt_tokens + completion) {
      throw new KnowledgeModelError("budget");
    }
    this.charged -= request.reservation - usage.total_tokens;
  }

  usage() {
    return { calls: this.attempts, chargedTokens: this.charged };
  }

  async complete<T>(messages: ModelMessage[], schema: z.ZodType<T>, output = this.budget.maxOutputTokens): Promise<T> {
    const input = messages.reduce((sum, message) => sum + Buffer.byteLength(message.content) + 12, 8);
    const request = await this.request("chat/completions", { model: this.config.model, messages, stream: false, max_tokens: output, response_format: { type: "json_object" } }, input, output);
    const parsed = completion.safeParse(request.value);
    if (!parsed.success || parsed.data.usage.completion_tokens === undefined) throw new KnowledgeModelError("schema");
    this.reconcile(parsed.data.usage, request);
    const { finish_reason, message } = parsed.data.choices[0];
    if (finish_reason !== "stop" || message.refusal) throw new KnowledgeModelError("finish");
    if (Buffer.byteLength(message.content) > request.output) throw new KnowledgeModelError("budget");
    if (!safeKnowledgeText(message.content) || (this.key && message.content.includes(this.key))) throw new KnowledgeModelError("schema");
    try {
      return schema.parse(JSON.parse(message.content));
    } catch {
      throw new KnowledgeModelError("schema");
    }
  }

  async embed(input: string[], dimension: number): Promise<number[][]> {
    if (!this.config.embeddingModel || !input.length || !Number.isSafeInteger(dimension) || dimension < 1) throw new KnowledgeModelError("configuration");
    const estimated = input.reduce((sum, value) => sum + Buffer.byteLength(value) + 1, 0);
    const request = await this.request("embeddings", { model: this.config.embeddingModel, input, dimensions: dimension, encoding_format: "float" }, estimated, 0);
    const parsed = embedding.safeParse(request.value);
    if (!parsed.success || parsed.data.data.length !== input.length) throw new KnowledgeModelError("schema");
    this.reconcile(parsed.data.usage, request);
    const rows = parsed.data.data.sort((left, right) => left.index - right.index);
    if (rows.some((row, index) => row.index !== index || row.embedding.length !== dimension)) throw new KnowledgeModelError("schema");
    return rows.map((row) => row.embedding);
  }
}
